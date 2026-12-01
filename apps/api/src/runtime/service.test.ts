import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { adaptLegacyPlaudFixture } from "../plaud/legacy-fixture-adapter.js";

import { SecretStore } from "./secrets.js";
import { PlaudMirrorService } from "./service.js";
import { RuntimeStore } from "./store.js";
import type { ServerEnvironment } from "./environment.js";

function createJsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json",
    },
  });
}

// Tracks every promise the scheduler has spawned. After kicking off a sync
// the test calls `await sched.settled()` to wait for all background work to
// finish, then queries the store for the final sync_runs row.
function createDeterministicScheduler() {
  const inflight: Promise<unknown>[] = [];
  return {
    scheduler: (work: () => Promise<unknown>) => {
      inflight.push(work().catch((error) => error));
    },
    settled: () => Promise.all(inflight),
  };
}

function createEnvironment(root: string): ServerEnvironment {
  return {
    port: 3040,
    host: "127.0.0.1",
    apiBase: "https://api.plaud.ai",
    dataDir: join(root, "data"),
    recordingsDir: join(root, "recordings"),
    masterKey: "local-test-master-key",
    webDistDir: join(root, "web-dist"),
    defaultSyncLimit: 100,
    requestTimeoutMs: 5_000,
    syncMaxRuntimeMs: 60 * 60_000,
    schedulerIntervalMs: 0,
  };
}

function remoteRecording(id: string, startTime: number) {
  return {
    id,
    filename: `${id}.mp3`,
    fullname: id,
    filesize: 5,
    start_time: startTime,
    end_time: startTime + 5_000,
    duration: 5_000,
    edit_time: startTime + 5_001,
    is_trash: false,
    is_trans: true,
    is_summary: false,
    serial_number: "PLAUD-1",
  };
}

test("PlaudMirrorService saves a validated token into encrypted storage", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const service = new PlaudMirrorService(environment, store, secrets, {
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input) => {
      assert.match(String(input), /\/user\/me$/);
      return createJsonResponse({
        status: 0,
        data: {
          uid: "user-1",
          region: "eu",
        },
      });
    }),
  });

  await service.initialize();

  const auth = await service.saveAccessToken({
    accessToken: " token-value ",
  });

  assert.equal(auth.state, "healthy");
  assert.equal((await secrets.load()).accessToken, "token-value");
  assert.equal((await service.getAuthStatus()).configured, true);

  service.close();
});

test("isolated development cannot gain Plaud authority or enable its scheduler", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-isolated-development-"));
  const environment: ServerEnvironment = {
    ...createEnvironment(root),
    deploymentEnvironment: "development",
    statePolicy: "isolated",
  };
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  let plaudFetchCalls = 0;
  const service = new PlaudMirrorService(environment, store, secrets, {
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async () => {
      plaudFetchCalls += 1;
      return createJsonResponse({ status: 0, data: {} });
    }),
  });
  await service.initialize();

  await assert.rejects(
    service.saveAccessToken({ accessToken: "candidate-token" }),
    /isolated development runtime cannot store Plaud credentials/,
  );
  await assert.rejects(
    service.updateConfig({ schedulerIntervalMs: 60_000 }),
    /isolated development runtime cannot enable Plaud scheduling/,
  );
  await assert.rejects(
    service.runSync(),
    /isolated development runtime cannot run Plaud synchronization/,
  );
  assert.equal((await secrets.load()).accessToken, null);
  assert.equal((await service.getConfig()).schedulerIntervalMs, 0);
  assert.equal(plaudFetchCalls, 0);

  service.close();
  await rm(root, { recursive: true, force: true });
});

test("isolated development forces a persisted positive scheduler interval to zero", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-isolated-scheduler-"));
  const environment: ServerEnvironment = {
    ...createEnvironment(root),
    schedulerIntervalMs: 900_000,
    deploymentEnvironment: "development",
    statePolicy: "isolated",
  };
  await mkdir(environment.dataDir, { recursive: true });
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  store.saveConfig({ schedulerIntervalMs: 600_000 });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const service = new PlaudMirrorService(environment, store, secrets, {
    plaudFetchImpl: async () => createJsonResponse({ status: 0, data: {} }),
  });
  await service.initialize();

  assert.equal((await service.getConfig()).schedulerIntervalMs, 0);

  service.close();
  await rm(root, { recursive: true, force: true });
});

test("PlaudMirrorService updateConfig persists schedulerIntervalMs and dispatches the reconfigure hook", async () => {
  // Regression test for v0.5.2: the panel-driven scheduler config has to
  // (a) validate the floor server-side, (b) persist to SQLite via
  // store.saveConfig, and (c) call the reconfigure hook so the live
  // SchedulerManager can start/stop without a container restart.
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-sched-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const reconfigureCalls: number[] = [];
  const service = new PlaudMirrorService(environment, store, secrets, {});
  await service.initialize();
  service.setSchedulerReconfigureHook((ms) => {
    reconfigureCalls.push(ms);
  });

  // Sub-floor positive value rejected with HTTP 400 — the panel sees the
  // error synchronously rather than the operator wondering why nothing
  // happened.
  await assert.rejects(
    () => service.updateConfig({ schedulerIntervalMs: 1_000 }),
    /below the 60_000ms floor/,
  );

  // Valid enable: persisted + hook fired with the new value.
  const enabled = await service.updateConfig({ schedulerIntervalMs: 600_000 });
  assert.equal(enabled.schedulerIntervalMs, 600_000);
  assert.deepEqual(reconfigureCalls, [600_000]);
  // Round-trips through SQLite.
  assert.equal((await service.getConfig()).schedulerIntervalMs, 600_000);

  // Disable: persisted as 0 + hook fired with 0.
  const disabled = await service.updateConfig({ schedulerIntervalMs: 0 });
  assert.equal(disabled.schedulerIntervalMs, 0);
  assert.deepEqual(reconfigureCalls, [600_000, 0]);

  // Updating webhook only must NOT touch the scheduler hook.
  await service.updateConfig({ webhookUrl: "https://hooks.example/plaud" });
  assert.deepEqual(
    reconfigureCalls,
    [600_000, 0],
    "the reconfigure hook must not fire when schedulerIntervalMs is omitted",
  );

  service.close();
});

test("PlaudMirrorService anti-overlap: concurrent runSync / runScheduledSync reuse the active run instead of creating a new one", async () => {
  // Regression test for the v0.5.0 documentation/code mismatch: the
  // CHANGELOG and AUTH_AND_SYNC promised that runSync serialises via
  // getActiveSyncRun, but startMirror inserted a new sync_runs row on
  // every call. v0.5.1 introduces startOrReuseMirror to honour the
  // documented contract.
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);

  // Scheduler that captures work but never awaits it: the first run stays
  // `running` in SQLite for the duration of the test, simulating a
  // long-running manual sync.
  const queued: Array<() => Promise<unknown>> = [];
  const service = new PlaudMirrorService(environment, store, secrets, {
    scheduler: (work) => {
      queued.push(work);
    },
  });

  const first = await service.runSync({ limit: 5 });
  const second = await service.runSync({ limit: 5 });
  const tick = await service.runScheduledSync();

  assert.equal(second.id, first.id, "second runSync must reuse the active run id");
  assert.equal(tick.id, first.id, "scheduler tick must reuse the active run id");
  assert.equal(tick.started, false, "scheduler tick must report started=false when a run is active");
  // Only the first call dispatched background work.
  assert.equal(queued.length, 1, "no second executeMirror should have been queued");

  // Finishing the first run unblocks subsequent calls again.
  const activeRow = store.getSyncRun(first.id);
  assert.ok(activeRow, "active row should exist mid-test");
  store.finishSyncRun({
    ...activeRow,
    status: "completed",
    finishedAt: new Date().toISOString(),
    error: null,
  });

  const afterFinish = await service.runSync({ limit: 5 });
  assert.notEqual(afterFinish.id, first.id, "after finish, runSync must start a fresh run");
  assert.equal(queued.length, 2, "the post-finish runSync must dispatch new background work");

  // Drain both captured callbacks so their one-hour runtime timers do not
  // outlive the test process. Both fail deterministically because this guard
  // test intentionally configures no Plaud token.
  await assert.rejects(() => queued[0]!(), /No Plaud bearer token/);
  await assert.rejects(() => queued[1]!(), /No Plaud bearer token/);

  service.close();
});

test("PlaudMirrorService scheduled ticks settle only after the underlying sync finishes", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-scheduled-await-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const queued: Array<() => Promise<unknown>> = [];
  const service = new PlaudMirrorService(environment, store, secrets, {
    scheduler: (work) => queued.push(work),
  });
  await service.initialize();

  let settled = false;
  const tick = service.runScheduledSync().finally(() => {
    settled = true;
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(settled, false, "dispatching background work must not complete the scheduler tick");
  assert.equal(queued.length, 1);

  await assert.rejects(() => queued[0]!(), /No Plaud bearer token/);
  await assert.rejects(() => tick, /No Plaud bearer token/);
  assert.equal(store.getLastSyncRun()?.status, "failed");
  service.close();
});

test("PlaudMirrorService aborts a scheduled sync at the whole-run runtime ceiling", async () => {
  // The production max-runtime timer is intentionally unref'ed. Keep the
  // isolated Node 20 test process alive until that timer aborts the fetch.
  const keepAlive = setTimeout(() => undefined, 250);
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-max-runtime-"));
  const environment = { ...createEnvironment(root), syncMaxRuntimeMs: 25 };
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  await secrets.update({ accessToken: "token" });
  const service = new PlaudMirrorService(environment, store, secrets, {
    plaudFetchImpl: async (_input, init) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
    }),
  });
  await service.initialize();

  try {
    await assert.rejects(
      () => service.runScheduledSync(),
      /exceeded maximum runtime of 25ms/,
    );
    assert.equal(store.getLastSyncRun()?.status, "failed");
    assert.match(store.getLastSyncRun()?.error ?? "", /maximum runtime/);
  } finally {
    clearTimeout(keepAlive);
    service.close();
  }
});

test("PlaudMirrorService shutdown aborts active network work before closing SQLite", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-shutdown-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  await secrets.update({ accessToken: "token" });
  let requestStarted!: () => void;
  const started = new Promise<void>((resolve) => {
    requestStarted = resolve;
  });
  let aborted = false;
  const service = new PlaudMirrorService(environment, store, secrets, {
    scheduler: (work) => void work().catch(() => undefined),
    plaudFetchImpl: async (_input, init) => new Promise<Response>((_resolve, reject) => {
      requestStarted();
      init?.signal?.addEventListener("abort", () => {
        aborted = true;
        reject(init.signal?.reason);
      }, { once: true });
    }),
  });
  await service.initialize();

  await service.runSync({ limit: 1 });
  await started;
  assert.equal(await service.shutdown(1_000), true);
  assert.equal(aborted, true);
});

test("PlaudMirrorService backfill downloads audio and enqueues the webhook payload to the outbox (delivery is async from v0.5.3)", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const webhookCalls: Array<{ headers: Headers; body: string }> = [];
  const sched = createDeterministicScheduler();

  const service = new PlaudMirrorService(environment, store, secrets, {
    scheduler: sched.scheduler,
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input) => {
      const url = String(input);
      if (url.endsWith("/user/me")) {
        return createJsonResponse({
          status: 0,
          data: {
            uid: "user-1",
          },
        });
      }
      if (url.includes("/file/simple/web")) {
        return createJsonResponse({
          status: 0,
          data_file_total: 1,
          data_file_list: [
            {
              id: "rec-1",
              filename: "Weekly sync",
              fullname: "Weekly sync",
              filesize: 5,
              start_time: 1713780000000,
              end_time: 1713780300000,
              duration: 5000,
              edit_time: 1713780310000,
              is_trash: false,
              is_trans: true,
              is_summary: false,
              serial_number: "PLAUD-1",
              scene: 7,
            },
          ],
        });
      }
      if (url.endsWith("/file/detail/rec-1")) {
        return createJsonResponse({
          status: 0,
          data: {
            file_id: "rec-1",
            file_name: "Weekly sync",
            duration: 5000,
            serial_number: "PLAUD-1",
            scene: 7,
          },
        });
      }
      if (url.endsWith("/file/temp-url/rec-1")) {
        return createJsonResponse({
          status: 0,
          temp_url: "https://storage.example.com/audio/rec-1.mp3",
        });
      }

      throw new Error(`Unexpected Plaud fetch: ${url}`);
    }),
    artifactFetchImpl: async (input) => {
      assert.equal(String(input), "https://storage.example.com/audio/rec-1.mp3");
      return new Response("hello", {
        status: 200,
        headers: {
          "content-type": "audio/mpeg",
        },
      });
    },
    webhookFetchImpl: async (_input, init) => {
      // From v0.5.3 the sync run path enqueues to the outbox instead of
      // POSTing directly. Any HTTP call here would mean the service
      // regressed to synchronous delivery — keep recording so the test
      // can fail loudly if that happens.
      webhookCalls.push({
        headers: new Headers(init?.headers),
        body: String(init?.body ?? ""),
      });
      return new Response(null, { status: 204 });
    },
  });

  await service.initialize();
  await service.updateConfig({
    webhookUrl: "https://hooks.example/plaud",
    webhookSecret: "top-secret",
  });
  await service.saveAccessToken({
    accessToken: "token-value",
  });

  const handle = await service.runBackfill({
    limit: 100,
    from: "2024-04-01",
    to: "2024-04-30",
  });
  assert.equal(handle.status, "running", "POST returns immediately with status=running");
  await sched.settled();
  const summary = store.getSyncRun(handle.id)!;

  assert.equal(summary.status, "completed");
  assert.equal(summary.downloaded, 1);
  assert.equal(summary.delivered, 0, "delivered stays 0 — the sync run no longer POSTs synchronously (v0.5.3)");
  assert.equal(summary.enqueued, 1, "the run pushed exactly one payload into the outbox");
  assert.equal(summary.skipped, 0, "queued webhook delivery is not a skipped sync candidate");
  assert.equal(summary.plaudTotal, 1, "sync summary should carry Plaud's data_file_total");
  const coverage = (await service.getHealth()).coverage;
  assert.ok(coverage.observedAt);
  assert.equal(coverage.remoteTotal, 1);
  assert.equal(coverage.mirrored, 1);
  assert.equal(coverage.dismissed, 0);
  assert.equal(coverage.missing, 0);

  const recordings = await service.listRecordings(10);
  assert.equal(recordings.recordings.length, 1);
  assert.equal(recordings.recordings[0]?.bytesWritten, 5);
  assert.equal(
    recordings.recordings[0]?.lastWebhookStatus,
    "queued",
    "recording row reflects the new in-queue state",
  );

  // The sync run itself made zero HTTP calls to the webhook — delivery
  // is the outbox worker's job.
  assert.equal(webhookCalls.length, 0, "backfill must NOT call the webhook synchronously");

  // The outbox now holds exactly one pending payload for rec-1.
  const outboxHealth = store.getOutboxHealth();
  assert.equal(outboxHealth.pending, 1);
  assert.equal(outboxHealth.retryWaiting, 0);
  assert.equal(outboxHealth.permanentlyFailed, 0);

  service.close();
});

test("PlaudMirrorService runSync skips already-mirrored rows and pulls the first missing one (Mode B)", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-modeb-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);

  const plaudCalls: string[] = [];
  const artifactCalls: string[] = [];
  const sched = createDeterministicScheduler();
  const service = new PlaudMirrorService(environment, store, secrets, {
    scheduler: sched.scheduler,
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input) => {
      const url = String(input);
      plaudCalls.push(url);
      if (url.endsWith("/user/me")) {
        return createJsonResponse({ status: 0, data: { uid: "user-1" } });
      }
      if (url.includes("/file/simple/web")) {
        // Three recordings in Plaud. The listing fits in one page so
        // listEverything returns them all and reports total=3.
        return createJsonResponse({
          status: 0,
          data_file_total: 3,
          data_file_list: [
            {
              id: "rec-new-1",
              filename: "brand new recording",
              filesize: 5,
              start_time: 1713780200000,
              end_time: 1713780500000,
              duration: 300,
              edit_time: 1713780510000,
              is_trash: false,
              is_trans: true,
              is_summary: false,
              serial_number: "PLAUD-1",
            },
            {
              id: "rec-already-mirrored",
              filename: "already local",
              filesize: 5,
              start_time: 1713780100000,
              end_time: 1713780400000,
              duration: 300,
              edit_time: 1713780410000,
              is_trash: false,
              is_trans: true,
              is_summary: false,
              serial_number: "PLAUD-1",
            },
            {
              id: "rec-dismissed",
              filename: "operator rejected",
              filesize: 5,
              start_time: 1713780000000,
              end_time: 1713780300000,
              duration: 300,
              edit_time: 1713780310000,
              is_trash: false,
              is_trans: true,
              is_summary: false,
              serial_number: "PLAUD-1",
            },
          ],
        });
      }
      if (url.endsWith("/file/detail/rec-new-1")) {
        return createJsonResponse({
          status: 0,
          data: { file_id: "rec-new-1", file_name: "brand new recording", duration: 300, serial_number: "PLAUD-1" },
        });
      }
      if (url.endsWith("/file/temp-url/rec-new-1")) {
        return createJsonResponse({
          status: 0,
          temp_url: "https://storage.example.com/audio/rec-new-1.mp3",
        });
      }
      throw new Error(`Unexpected Plaud fetch: ${url}`);
    }),
    artifactFetchImpl: async (input) => {
      artifactCalls.push(String(input));
      return new Response("bytes", {
        status: 200,
        headers: { "content-type": "audio/mpeg" },
      });
    },
  });

  await service.initialize();
  await service.saveAccessToken({ accessToken: "token-value" });

  // Seed: one already-mirrored row whose webhook was SKIPPED (no webhook
  // configured). Earlier versions of Mode B incorrectly admitted this row as
  // a candidate because the filter only skipped rows with status="success",
  // which masked any genuinely-missing recording further down the list.
  store.upsertRecording({
    id: "rec-already-mirrored",
    title: "already local",
    createdAt: new Date(1713780100000).toISOString(),
    durationSeconds: 300,
    serialNumber: "PLAUD-1",
    scene: null,
    localPath: join(environment.recordingsDir, "rec-already-mirrored", "audio.mp3"),
    contentType: "audio/mpeg",
    bytesWritten: 5,
    mirroredAt: new Date().toISOString(),
    lastWebhookStatus: "skipped",
    lastWebhookAttemptAt: new Date().toISOString(),
    dismissed: false,
    dismissedAt: null,
    sequenceNumber: null,
  });
  // And make sure the file exists so hasLocalArtifact() is true.
  const { mkdir, writeFile } = await import("node:fs/promises");
  await mkdir(join(environment.recordingsDir, "rec-already-mirrored"), { recursive: true });
  await writeFile(join(environment.recordingsDir, "rec-already-mirrored", "audio.mp3"), "bytes");

  store.upsertRecording({
    id: "rec-dismissed",
    title: "operator rejected",
    createdAt: new Date(1713780000000).toISOString(),
    durationSeconds: 300,
    serialNumber: "PLAUD-1",
    scene: null,
    localPath: null,
    contentType: null,
    bytesWritten: 0,
    mirroredAt: null,
    lastWebhookStatus: null,
    lastWebhookAttemptAt: null,
    dismissed: true,
    dismissedAt: new Date().toISOString(),
    sequenceNumber: null,
  });

  // Ask for 1 recording: Mode B must pick `rec-new-1` (the only genuinely
  // missing one), exclude `rec-already-mirrored` (already on disk, regardless
  // of webhook state), and exclude `rec-dismissed` (operator rejected).
  const handle = await service.runSync({ limit: 1 });
  assert.equal(handle.status, "running");
  await sched.settled();
  const summary = store.getSyncRun(handle.id)!;

  assert.equal(summary.status, "completed");
  assert.equal(summary.examined, 3, "examined = every recording Plaud returned");
  assert.equal(summary.matched, 1, "matched = 1 candidate after skipping mirrored + dismissed");
  assert.equal(summary.downloaded, 1);
  assert.equal(summary.skipped, 0, "disabled webhook status must not be counted as skipped sync work");
  assert.equal(summary.plaudTotal, 3, "plaudTotal = Plaud's real total (from listEverything)");
  assert.equal(artifactCalls.length, 1, "only the missing recording should be downloaded");
  assert.match(artifactCalls[0] ?? "", /rec-new-1/);

  const recordings = await service.listRecordings(10);
  assert.equal(
    recordings.recordings.find((recording) => recording.id === "rec-new-1")?.lastWebhookStatus,
    "skipped",
    "recording-level webhook state still records that no webhook was configured",
  );

  service.close();
});

test("PlaudMirrorService re-downloads a database row whose audio size does not match", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-repair-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const sched = createDeterministicScheduler();
  const artifactCalls: string[] = [];
  const service = new PlaudMirrorService(environment, store, secrets, {
    scheduler: sched.scheduler,
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input) => {
      const url = String(input);
      if (url.endsWith("/user/me")) return createJsonResponse({ status: 0, data: { uid: "user-1" } });
      if (url.includes("/file/simple/web")) {
        return createJsonResponse({
          status: 0,
          data_file_total: 1,
          data_file_list: [remoteRecording("rec-missing-file", 1713780000000)],
        });
      }
      if (url.endsWith("/file/detail/rec-missing-file")) {
        return createJsonResponse({ status: 0, data: { file_id: "rec-missing-file", file_name: "Recovered", duration: 5_000, serial_number: "PLAUD-1" } });
      }
      if (url.endsWith("/file/temp-url/rec-missing-file")) {
        return createJsonResponse({ status: 0, temp_url: "https://storage.example.com/audio/rec-missing-file.mp3" });
      }
      throw new Error(`Unexpected Plaud fetch: ${url}`);
    }),
    artifactFetchImpl: async (input) => {
      artifactCalls.push(String(input));
      return new Response("fresh", { status: 200, headers: { "content-type": "audio/mpeg" } });
    },
  });

  await service.initialize();
  await service.saveAccessToken({ accessToken: "token-value" });
  store.upsertRecording({
    id: "rec-missing-file",
    title: "Stale database row",
    createdAt: new Date(1713780000000).toISOString(),
    durationSeconds: 5,
    serialNumber: "PLAUD-1",
    scene: null,
    localPath: join(environment.recordingsDir, "rec-missing-file", "audio.mp3"),
    contentType: "audio/mpeg",
    bytesWritten: 5,
    mirroredAt: new Date().toISOString(),
    lastWebhookStatus: "skipped",
    lastWebhookAttemptAt: new Date().toISOString(),
    dismissed: false,
    dismissedAt: null,
    sequenceNumber: 1,
  });
  await mkdir(join(environment.recordingsDir, "rec-missing-file"), { recursive: true });
  await writeFile(join(environment.recordingsDir, "rec-missing-file", "audio.mp3"), "bad");

  const handle = await service.runSync({ limit: 1 });
  await sched.settled();
  const summary = store.getSyncRun(handle.id)!;
  assert.equal(summary.status, "completed");
  assert.equal(summary.matched, 1, "wrong-sized physical audio must re-enter candidate selection");
  assert.equal(summary.downloaded, 1);
  assert.equal(summary.failed, 0);
  assert.equal(artifactCalls.length, 1);

  service.close();
});

test("PlaudMirrorService continues after one poisoned recording and closes the run as failed", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-poisoned-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const sched = createDeterministicScheduler();
  const service = new PlaudMirrorService(environment, store, secrets, {
    scheduler: sched.scheduler,
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input) => {
      const url = String(input);
      if (url.endsWith("/user/me")) return createJsonResponse({ status: 0, data: { uid: "user-1" } });
      if (url.includes("/file/simple/web")) {
        return createJsonResponse({
          status: 0,
          data_file_total: 2,
          data_file_list: [
            remoteRecording("rec-poisoned", 1713780100000),
            remoteRecording("rec-good", 1713780000000),
          ],
        });
      }
      if (url.includes("/file/detail/")) {
        const id = url.endsWith("rec-poisoned") ? "rec-poisoned" : "rec-good";
        return createJsonResponse({ status: 0, data: { file_id: id, file_name: id, duration: 5_000, serial_number: "PLAUD-1" } });
      }
      if (url.endsWith("/file/temp-url/rec-poisoned")) {
        return createJsonResponse({ status: 0, temp_url: "https://storage.example.com/audio/rec-poisoned.mp3" });
      }
      if (url.endsWith("/file/temp-url/rec-good")) {
        return createJsonResponse({ status: 0, temp_url: "https://storage.example.com/audio/rec-good.mp3" });
      }
      throw new Error(`Unexpected Plaud fetch: ${url}`);
    }),
    artifactFetchImpl: async (input) => String(input).includes("rec-poisoned")
      ? new Response("gone", { status: 404 })
      : new Response("audio", { status: 200, headers: { "content-type": "audio/mpeg" } }),
  });

  await service.initialize();
  await service.saveAccessToken({ accessToken: "token-value" });

  const handle = await service.runSync({ limit: 2 });
  await sched.settled();
  const summary = store.getSyncRun(handle.id)!;
  assert.equal(summary.status, "failed", "partial success must not be reported completed");
  assert.equal(summary.matched, 2);
  assert.equal(summary.downloaded, 1, "the candidate after the poisoned row still downloads");
  assert.equal(summary.failed, 1);
  assert.match(summary.error ?? "", /rec-poisoned/);
  assert.equal(store.getRecording("rec-good")?.bytesWritten, 5);
  assert.equal(store.getRecording("rec-poisoned"), null);

  const health = await service.getHealth();
  assert.ok(health.lastErrors.some((entry) => entry.context.recordingId === "rec-poisoned"));

  service.close();
});

test("PlaudMirrorService runSync with limit=0 only refreshes ranks and downloads nothing", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-refresh-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);

  const artifactCalls: string[] = [];
  const sched = createDeterministicScheduler();
  const service = new PlaudMirrorService(environment, store, secrets, {
    scheduler: sched.scheduler,
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input) => {
      const url = String(input);
      if (url.endsWith("/user/me")) {
        return createJsonResponse({ status: 0, data: { uid: "user-1" } });
      }
      if (url.includes("/file/simple/web")) {
        return createJsonResponse({
          status: 0,
          data_file_total: 2,
          data_file_list: [
            {
              id: "rec-newest",
              filename: "newest",
              filesize: 5,
              start_time: 1713780200000,
              end_time: 1713780500000,
              duration: 300,
              edit_time: 1713780510000,
              is_trash: false,
              is_trans: true,
              is_summary: false,
              serial_number: "PLAUD-1",
            },
            {
              id: "rec-oldest",
              filename: "oldest",
              filesize: 5,
              start_time: 1713780000000,
              end_time: 1713780300000,
              duration: 300,
              edit_time: 1713780310000,
              is_trash: false,
              is_trans: true,
              is_summary: false,
              serial_number: "PLAUD-1",
            },
          ],
        });
      }
      throw new Error(`Unexpected Plaud fetch: ${url}`);
    }),
    artifactFetchImpl: async (input) => {
      artifactCalls.push(String(input));
      return new Response("bytes", { status: 200, headers: { "content-type": "audio/mpeg" } });
    },
  });

  await service.initialize();
  await service.saveAccessToken({ accessToken: "token-value" });

  const handle = await service.runSync({ limit: 0 });
  assert.equal(handle.status, "running");
  await sched.settled();
  const summary = store.getSyncRun(handle.id)!;

  assert.equal(summary.status, "completed");
  assert.equal(summary.examined, 2, "examined still reflects the full Plaud listing");
  assert.equal(summary.matched, 0, "matched=0 because limit=0 short-circuits the candidate loop");
  assert.equal(summary.downloaded, 0, "no audio is downloaded");
  assert.equal(summary.plaudTotal, 2, "plaudTotal is still captured");
  assert.equal(artifactCalls.length, 0, "no artifact fetch happened");

  // Sequence numbers should still be applied even though no audio downloaded —
  // the row exists in SQLite (created by upsertRecording), and the bulk update
  // should have set the rank. Recording the rows requires a candidate path, so
  // for refresh-only we instead trust that the next non-zero sync will rank
  // them. Validate by querying the store: rows are absent until something
  // creates them.
  assert.equal(store.countRecordings(), 0, "limit=0 does not insert new rows; download path is what creates them");

  service.close();
});

test("PlaudMirrorService previewBackfillCandidates annotates each recording with its local state and respects filters", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-preview-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const service = new PlaudMirrorService(environment, store, secrets, {
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input) => {
      const url = String(input);
      if (url.endsWith("/user/me")) {
        return createJsonResponse({ status: 0, data: { uid: "user-1" } });
      }
      if (url.includes("/file/simple/web")) {
        return createJsonResponse({
          status: 0,
          data_file_total: 3,
          data_file_list: [
            {
              id: "rec-newest",
              filename: "newest.mp3",
              fullname: "Newest meeting",
              filesize: 1000,
              start_time: 1713780300000, // 2024-04-22
              end_time: 1713780600000,
              duration: 300,
              edit_time: 1713780610000,
              is_trash: false,
              is_trans: true,
              is_summary: false,
              serial_number: "PLAUD-A",
              scene: 1,
            },
            {
              id: "rec-middle",
              filename: "middle.mp3",
              fullname: "Middle talk",
              filesize: 500,
              start_time: 1713693900000, // 2024-04-21
              end_time: 1713694200000,
              duration: 300,
              edit_time: 1713694210000,
              is_trash: false,
              is_trans: true,
              is_summary: false,
              serial_number: "PLAUD-B",
              scene: 2,
            },
            {
              id: "rec-oldest",
              filename: "oldest.mp3",
              fullname: "Oldest recording",
              filesize: 500,
              start_time: 1713607500000, // 2024-04-20
              end_time: 1713607800000,
              duration: 300,
              edit_time: 1713607810000,
              is_trash: false,
              is_trans: true,
              is_summary: false,
              serial_number: "PLAUD-A",
              scene: 1,
            },
          ],
        });
      }
      throw new Error(`Unexpected Plaud fetch: ${url}`);
    }),
  });

  await service.initialize();
  await service.saveAccessToken({ accessToken: "token-value" });

  // Seed: rec-middle already mirrored, rec-oldest dismissed.
  store.upsertRecording({
    id: "rec-middle",
    title: "Middle talk",
    createdAt: "2024-04-21T00:05:00.000Z",
    durationSeconds: 300,
    serialNumber: "PLAUD-B",
    scene: 2,
    localPath: join(environment.recordingsDir, "rec-middle", "audio.mp3"),
    contentType: "audio/mpeg",
    bytesWritten: 500,
    mirroredAt: "2024-04-21T00:10:00.000Z",
    lastWebhookStatus: "skipped",
    lastWebhookAttemptAt: "2024-04-21T00:10:02.000Z",
    dismissed: false,
    dismissedAt: null,
    sequenceNumber: 2,
  });
  await mkdir(join(environment.recordingsDir, "rec-middle"), { recursive: true });
  await writeFile(join(environment.recordingsDir, "rec-middle", "audio.mp3"), Buffer.alloc(500));
  store.upsertRecording({
    id: "rec-oldest",
    title: "Oldest recording",
    createdAt: "2024-04-20T00:05:00.000Z",
    durationSeconds: 300,
    serialNumber: "PLAUD-A",
    scene: 1,
    localPath: null,
    contentType: null,
    bytesWritten: 0,
    mirroredAt: null,
    lastWebhookStatus: null,
    lastWebhookAttemptAt: null,
    dismissed: true,
    dismissedAt: "2024-04-20T00:06:00.000Z",
    sequenceNumber: 1,
  });

  // No filters: all three recordings come back, state annotated.
  const allPreview = await service.previewBackfillCandidates({ previewLimit: 200 });
  assert.equal(allPreview.plaudTotal, 3);
  assert.equal(allPreview.matched, 3);
  assert.equal(allPreview.missing, 1, "only rec-newest is missing");
  assert.equal(allPreview.recordings.length, 3);
  const newest = allPreview.recordings.find((r) => r.id === "rec-newest");
  assert.equal(newest?.state, "missing");
  assert.equal(newest?.sequenceNumber, 3, "stable rank anchored to full timeline");
  assert.equal(newest?.title, "Newest meeting");
  assert.equal(allPreview.recordings.find((r) => r.id === "rec-middle")?.state, "mirrored");
  assert.equal(allPreview.recordings.find((r) => r.id === "rec-oldest")?.state, "dismissed");

  await unlink(join(environment.recordingsDir, "rec-middle", "audio.mp3"));
  const repairedPreview = await service.previewBackfillCandidates({ previewLimit: 200 });
  assert.equal(repairedPreview.missing, 2, "preview treats a missing physical artifact as downloadable");
  assert.equal(repairedPreview.recordings.find((r) => r.id === "rec-middle")?.state, "missing");

  // The Plaud 4.0 listing has no device serial: a device filter is refused
  // explicitly instead of silently matching nothing.
  await assert.rejects(
    service.previewBackfillCandidates({ serialNumber: "PLAUD-A", previewLimit: 200 }),
    (error: Error & { statusCode?: number }) => error.statusCode === 400,
  );

  // previewLimit caps the response array but `matched` stays truthful.
  const capped = await service.previewBackfillCandidates({ previewLimit: 1 });
  assert.equal(capped.matched, 3, "matched is the pre-truncation count");
  assert.equal(capped.recordings.length, 1);
  assert.equal(capped.previewLimit, 1);

  service.close();
});

test("PlaudMirrorService refreshes the device catalog during a sync and exposes it read-only", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-devices-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const sched = createDeterministicScheduler();

  const deviceListCalls: string[] = [];
  const service = new PlaudMirrorService(environment, store, secrets, {
    scheduler: sched.scheduler,
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input) => {
      const url = String(input);
      if (url.endsWith("/user/me")) {
        return createJsonResponse({ status: 0, data: { uid: "user-1" } });
      }
      if (url.endsWith("/device/list")) {
        deviceListCalls.push(url);
        return createJsonResponse({
          status: 0,
          data_devices: [
            { sn: "PLAUD-ABC", name: "Office", model: "888", version_number: 131400 },
            { sn: "PLAUD-XYZ", name: "", model: "888", version_number: 131339 },
          ],
        });
      }
      if (url.includes("/file/simple/web")) {
        return createJsonResponse({ status: 0, data_file_total: 0, data_file_list: [] });
      }
      throw new Error(`Unexpected Plaud fetch: ${url}`);
    }),
  });

  await service.initialize();
  await service.saveAccessToken({ accessToken: "token-value" });

  // Empty list pre-sync so we can prove the refresh writes into the store.
  assert.equal(service.listDevices().length, 0);

  const handle = await service.runSync({ limit: 0 });
  await sched.settled();
  const summary = store.getSyncRun(handle.id);
  assert.equal(summary?.status, "completed");
  assert.equal(deviceListCalls.length, 1, "sync triggers exactly one /device/list refresh");

  const devices = service.listDevices();
  assert.equal(devices.length, 2);
  // Both rows written with a lastSeenAt in the same refresh, so secondary sort
  // (serial asc) wins: PLAUD-ABC before PLAUD-XYZ.
  assert.equal(devices[0]?.serialNumber, "PLAUD-ABC");
  assert.equal(devices[0]?.displayName, "Office");
  assert.equal(devices[0]?.firmwareVersion, 131400);
  assert.equal(devices[1]?.serialNumber, "PLAUD-XYZ");
  assert.equal(devices[1]?.displayName, "");

  service.close();
});

test("PlaudMirrorService sync completes even when /device/list fails", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-devices-fail-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const sched = createDeterministicScheduler();

  const service = new PlaudMirrorService(environment, store, secrets, {
    scheduler: sched.scheduler,
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input) => {
      const url = String(input);
      if (url.endsWith("/user/me")) {
        return createJsonResponse({ status: 0, data: { uid: "user-1" } });
      }
      if (url.endsWith("/device/list")) {
        // Simulate a 500 from Plaud for the device endpoint. Sync must keep
        // going because device metadata is a UX convenience, not a hard gate.
        return new Response("plaud exploded", { status: 500 });
      }
      if (url.includes("/file/simple/web")) {
        return createJsonResponse({ status: 0, data_file_total: 0, data_file_list: [] });
      }
      throw new Error(`Unexpected Plaud fetch: ${url}`);
    }),
  });

  await service.initialize();
  await service.saveAccessToken({ accessToken: "token-value" });

  const handle = await service.runSync({ limit: 0 });
  await sched.settled();
  const summary = store.getSyncRun(handle.id);
  assert.equal(summary?.status, "completed", "device listing failure does not fail the sync");

  // Device table stays empty; no partial write from a broken response.
  assert.equal(service.listDevices().length, 0);

  service.close();
});

test("PlaudMirrorService getHealth pins lastSync to the last completed run while a new run is active", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-health-split-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const service = new PlaudMirrorService(environment, store, secrets, {
    plaudFetchImpl: async () => createJsonResponse({ status: 0, data: { uid: "user-1" } }),
  });

  await service.initialize();
  await service.saveAccessToken({ accessToken: "token-value" });

  // Seed a completed run so lastSync has something to pin.
  const completed = store.startSyncRun("sync", { limit: 5, forceDownload: false });
  store.finishSyncRun({
    id: completed.id,
    mode: "sync",
    status: "completed",
    startedAt: completed.startedAt,
    finishedAt: "2026-04-24T10:00:00.000Z",
    examined: 308,
    matched: 5,
    downloaded: 5,
    delivered: 0,
    enqueued: 0,
    skipped: 0,
    failed: 0,
    plaudTotal: 308,
    filters: { limit: 5, forceDownload: false },
    error: null,
  });

  // Simulate an in-flight run without actually executing it: just register the
  // row. This mirrors what startMirror does before the scheduler runs.
  const running = store.startSyncRun("sync", { limit: 25, forceDownload: false });

  const health = await service.getHealth();

  assert.equal(
    health.lastSync?.id,
    completed.id,
    "lastSync must stay pinned to the last COMPLETED run so stats do not flicker to zeros mid-run",
  );
  assert.equal(health.lastSync?.plaudTotal, 308);
  assert.equal(
    health.activeRun?.id,
    running.id,
    "activeRun must expose the in-flight run so the UI can drive its progress banner",
  );
  assert.equal(health.activeRun?.status, "running");
  assert.equal(health.activeRun?.finishedAt, null);

  service.close();
});

test("PlaudMirrorService deleteRecording removes the audio file and marks the row dismissed", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-delete-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const service = new PlaudMirrorService(environment, store, secrets);
  await service.initialize();

  const { mkdir, writeFile, access } = await import("node:fs/promises");
  const recordingDir = join(environment.recordingsDir, "rec-delete");
  await mkdir(recordingDir, { recursive: true });
  const audioPath = join(recordingDir, "audio.mp3");
  await writeFile(audioPath, "fake-audio-bytes");

  store.upsertRecording({
    id: "rec-delete",
    title: "Weekend memo",
    createdAt: "2026-04-22T10:00:00.000Z",
    durationSeconds: 12,
    serialNumber: "PLAUD-1",
    scene: null,
    localPath: audioPath,
    contentType: "audio/mpeg",
    bytesWritten: 16,
    mirroredAt: "2026-04-22T10:05:00.000Z",
    lastWebhookStatus: "success",
    lastWebhookAttemptAt: "2026-04-22T10:05:02.000Z",
    dismissed: false,
    dismissedAt: null,
    sequenceNumber: null,
  });

  const result = await service.deleteRecording("rec-delete");
  assert.equal(result.dismissed, true);
  assert.equal(result.localFileRemoved, true);

  await assert.rejects(access(audioPath), /ENOENT/);
  const stored = store.getRecording("rec-delete");
  assert.equal(stored?.dismissed, true);
  assert.equal(stored?.localPath, null);
  assert.equal(stored?.bytesWritten, 0);

  const visible = await service.listRecordings(10);
  assert.equal(visible.recordings.length, 0);
  const all = await service.listRecordings(10, { includeDismissed: true });
  assert.equal(all.recordings.length, 1);
  assert.equal(all.recordings[0]?.dismissed, true);

  service.close();
});

test("PlaudMirrorService restoreRecording re-downloads the audio and clears the dismissed flag", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-restore-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const service = new PlaudMirrorService(environment, store, secrets, {
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input) => {
      const url = String(input);
      if (url.endsWith("/user/me")) {
        return createJsonResponse({ status: 0, data: { uid: "user-1" } });
      }
      if (url.endsWith("/file/detail/rec-restore")) {
        return createJsonResponse({
          status: 0,
          data: {
            file_id: "rec-restore",
            file_name: "Previously dismissed",
            duration: 12000,
            serial_number: "PLAUD-1",
            scene: 3,
          },
        });
      }
      if (url.endsWith("/file/temp-url/rec-restore")) {
        return createJsonResponse({
          status: 0,
          temp_url: "https://storage.example.com/audio/rec-restore.mp3",
        });
      }
      throw new Error(`Unexpected Plaud fetch: ${url}`);
    }),
    artifactFetchImpl: async () => new Response("restored-bytes", {
      status: 200,
      headers: { "content-type": "audio/mpeg" },
    }),
  });
  await service.initialize();
  await service.saveAccessToken({ accessToken: "token-value" });

  store.upsertRecording({
    id: "rec-restore",
    title: "Previously dismissed",
    createdAt: "2026-04-22T10:00:00.000Z",
    durationSeconds: 12,
    serialNumber: "PLAUD-1",
    scene: 3,
    localPath: null,
    contentType: null,
    bytesWritten: 0,
    mirroredAt: null,
    lastWebhookStatus: null,
    lastWebhookAttemptAt: null,
    dismissed: true,
    dismissedAt: "2026-04-22T10:06:00.000Z",
    sequenceNumber: null,
  });

  const result = await service.restoreRecording("rec-restore");
  assert.equal(result.dismissed, false);

  const stored = store.getRecording("rec-restore");
  assert.equal(stored?.dismissed, false);
  assert.equal(stored?.dismissedAt, null);
  assert.ok(stored?.localPath, "restore should repopulate localPath");
  assert.equal(stored?.contentType, "audio/mpeg");
  assert.ok(stored?.bytesWritten && stored.bytesWritten > 0, "restore should record actual bytes written");
  assert.ok(stored?.mirroredAt, "restore should refresh mirroredAt");

  await assert.rejects(service.restoreRecording("rec-restore"), /not dismissed/);

  service.close();
});

test("PlaudMirrorService restoreRecording without a token clears the flag but surfaces the auth error", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-restore-notoken-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const service = new PlaudMirrorService(environment, store, secrets);
  await service.initialize();

  store.upsertRecording({
    id: "rec-no-token",
    title: "Previously dismissed",
    createdAt: "2026-04-22T10:00:00.000Z",
    durationSeconds: 12,
    serialNumber: "PLAUD-1",
    scene: null,
    localPath: null,
    contentType: null,
    bytesWritten: 0,
    mirroredAt: null,
    lastWebhookStatus: null,
    lastWebhookAttemptAt: null,
    dismissed: true,
    dismissedAt: "2026-04-22T10:06:00.000Z",
    sequenceNumber: null,
  });

  await assert.rejects(service.restoreRecording("rec-no-token"), /bearer token/i);

  // The dismissed flag is cleared regardless — operator's intent is respected and
  // a later sync can retry the download once the token is back.
  const stored = store.getRecording("rec-no-token");
  assert.equal(stored?.dismissed, false);
  assert.equal(stored?.localPath, null);

  service.close();
});

// Retired with the legacy Plaud delete API (Plaud 4.0 migration, 2026-12-01):
// upstream deletion now answers 501 before any operation state. Kept for the
// day a 4.0 delete path is implemented.
test.skip("PlaudMirrorService permanently deletes only a dismissed recording and keeps an audit tombstone", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-upstream-delete-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const mutationCalls: Array<{ url: string; method: string; body: string }> = [];
  const service = new PlaudMirrorService(environment, store, secrets, {
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/user/me")) {
        return createJsonResponse({ status: 0, data: { uid: "user-1" } });
      }
      if (url.endsWith("/file/detail/rec-upstream-delete")) {
        return createJsonResponse({
          status: 0,
          data: {
            file_id: "rec-upstream-delete",
            file_name: "Delete me",
            duration: 12,
            is_trash: false,
            start_time: 1713780000000,
            scene: 3,
            serial_number: "PLAUD-1",
          },
        });
      }
      if (url.endsWith("/file/trash/") || url.endsWith("/file/")) {
        mutationCalls.push({
          url,
          method: init?.method ?? "GET",
          body: String(init?.body ?? ""),
        });
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected Plaud fetch: ${url}`);
    }),
  });
  await service.initialize();
  await service.saveAccessToken({ accessToken: "token-value" });

  store.upsertRecording({
    id: "rec-upstream-delete",
    title: "Delete me",
    createdAt: "2026-04-22T10:00:00.000Z",
    durationSeconds: 12,
    serialNumber: "PLAUD-1",
    scene: 3,
    localPath: null,
    contentType: null,
    bytesWritten: 0,
    mirroredAt: null,
    lastWebhookStatus: null,
    lastWebhookAttemptAt: null,
    dismissed: true,
    dismissedAt: "2026-07-14T17:00:00.000Z",
    sequenceNumber: null,
  });

  const result = await service.permanentlyDeleteRecordingFromPlaud("rec-upstream-delete");
  assert.equal(result.dismissed, true);
  assert.ok(result.upstreamDeletedAt);
  assert.match(result.operationId, /^[0-9a-f-]{36}$/);
  assert.deepEqual(mutationCalls, [
    {
      url: "https://api.plaud.ai/file/trash/",
      method: "POST",
      body: '["rec-upstream-delete"]',
    },
    {
      url: "https://api.plaud.ai/file/",
      method: "DELETE",
      body: '["rec-upstream-delete"]',
    },
  ]);

  const stored = store.getRecording("rec-upstream-delete");
  assert.equal(stored?.dismissed, true);
  assert.equal(stored?.upstreamDeletedAt, result.upstreamDeletedAt);
  assert.equal(stored?.upstreamDeletion?.stage, "confirmed");
  await assert.rejects(
    service.restoreRecording("rec-upstream-delete"),
    /permanently deleted from Plaud/,
  );

  const repeated = await service.permanentlyDeleteRecordingFromPlaud("rec-upstream-delete");
  assert.equal(repeated.upstreamDeletedAt, result.upstreamDeletedAt);
  assert.equal(repeated.operationId, result.operationId);
  assert.equal(mutationCalls.length, 2, "a persisted tombstone makes retries idempotent");

  service.close();
});

// Retired with the legacy Plaud delete API (Plaud 4.0 migration, 2026-12-01):
// upstream deletion now answers 501 before any operation state. Kept for the
// day a 4.0 delete path is implemented.
test.skip("PlaudMirrorService does not create a deletion operation when authentication fails before Plaud mutation", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-upstream-delete-no-auth-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const service = new PlaudMirrorService(environment, store, secrets);
  await service.initialize();
  store.upsertRecording({
    id: "rec-delete-no-auth",
    title: "Keep deletion intent clean",
    createdAt: null,
    durationSeconds: 12,
    serialNumber: "PLAUD-1",
    scene: 3,
    localPath: null,
    contentType: null,
    bytesWritten: 0,
    mirroredAt: null,
    lastWebhookStatus: null,
    lastWebhookAttemptAt: null,
    dismissed: true,
    dismissedAt: "2026-07-16T12:00:00.000Z",
    sequenceNumber: null,
  });

  await assert.rejects(
    service.permanentlyDeleteRecordingFromPlaud("rec-delete-no-auth"),
    /Plaud authentication failed/,
  );
  assert.equal(store.getUpstreamDeletionOperation("rec-delete-no-auth"), null);
  assert.deepEqual(store.listUpstreamDeletionEvents("rec-delete-no-auth"), []);
  service.close();
});

// Retired with the legacy Plaud delete API (Plaud 4.0 migration, 2026-12-01):
// upstream deletion now answers 501 before any operation state. Kept for the
// day a 4.0 delete path is implemented.
test.skip("PlaudMirrorService serializes concurrent upstream deletion for one recording", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-upstream-delete-concurrent-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  let releaseTrash!: () => void;
  let markTrashStarted!: () => void;
  const trashStarted = new Promise<void>((resolve) => {
    markTrashStarted = resolve;
  });
  let trashCalls = 0;
  let deleteCalls = 0;
  const service = new PlaudMirrorService(environment, store, secrets, {
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input) => {
      const url = String(input);
      if (url.endsWith("/user/me")) {
        return createJsonResponse({ status: 0, data: { uid: "user-1" } });
      }
      if (url.endsWith("/file/detail/rec-delete-concurrent")) {
        return createJsonResponse({
          status: 0,
          data: {
            file_id: "rec-delete-concurrent",
            file_name: "Concurrent delete",
            duration: 12,
            is_trash: false,
            start_time: 1713780000000,
            scene: 3,
            serial_number: "PLAUD-1",
          },
        });
      }
      if (url.endsWith("/file/trash/")) {
        trashCalls += 1;
        markTrashStarted();
        await new Promise<void>((resolve) => {
          releaseTrash = resolve;
        });
        return new Response(null, { status: 204 });
      }
      if (url.endsWith("/file/")) {
        deleteCalls += 1;
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected Plaud fetch: ${url}`);
    }),
  });
  await service.initialize();
  await service.saveAccessToken({ accessToken: "token-value" });
  store.upsertRecording({
    id: "rec-delete-concurrent",
    title: "Concurrent delete",
    createdAt: null,
    durationSeconds: 12,
    serialNumber: "PLAUD-1",
    scene: 3,
    localPath: null,
    contentType: null,
    bytesWritten: 0,
    mirroredAt: null,
    lastWebhookStatus: null,
    lastWebhookAttemptAt: null,
    dismissed: true,
    dismissedAt: "2026-07-16T12:00:00.000Z",
    sequenceNumber: null,
  });

  const first = service.permanentlyDeleteRecordingFromPlaud("rec-delete-concurrent");
  await trashStarted;
  await assert.rejects(
    service.permanentlyDeleteRecordingFromPlaud("rec-delete-concurrent"),
    /already has a Plaud deletion in progress/,
  );
  await assert.rejects(
    service.restoreRecording("rec-delete-concurrent"),
    /Plaud deletion in progress and cannot be restored/,
  );
  releaseTrash();
  await first;
  assert.equal(trashCalls, 1);
  assert.equal(deleteCalls, 1);
  service.close();
});

// Retired with the legacy Plaud delete API (Plaud 4.0 migration, 2026-12-01):
// upstream deletion now answers 501 before any operation state. Kept for the
// day a 4.0 delete path is implemented.
test.skip("PlaudMirrorService reconciles upstream absence after any durable deletion intent", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-upstream-delete-absent-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  let mutationCalls = 0;
  const service = new PlaudMirrorService(environment, store, secrets, {
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input) => {
      const url = String(input);
      if (url.endsWith("/user/me")) {
        return createJsonResponse({ status: 0, data: { uid: "user-1" } });
      }
      if (url.endsWith("/file/detail/rec-delete-absent")) {
        return createJsonResponse({ status: 404, msg: "not found" }, 404);
      }
      mutationCalls += 1;
      return new Response(null, { status: 204 });
    }),
  });
  await service.initialize();
  await service.saveAccessToken({ accessToken: "token-value" });
  store.upsertRecording({
    id: "rec-delete-absent",
    title: "Already absent",
    createdAt: null,
    durationSeconds: 12,
    serialNumber: "PLAUD-1",
    scene: 3,
    localPath: null,
    contentType: null,
    bytesWritten: 0,
    mirroredAt: null,
    lastWebhookStatus: null,
    lastWebhookAttemptAt: null,
    dismissed: true,
    dismissedAt: "2026-07-16T12:00:00.000Z",
    sequenceNumber: null,
  });
  store.beginUpstreamDeletion("rec-delete-absent");
  store.advanceUpstreamDeletion("rec-delete-absent", "trash_attempted");

  const result = await service.permanentlyDeleteRecordingFromPlaud("rec-delete-absent");
  assert.ok(result.upstreamDeletedAt);
  assert.equal(mutationCalls, 0, "reconciliation must not issue a second destructive request");
  assert.equal(store.getUpstreamDeletionOperation("rec-delete-absent")?.stage, "confirmed");
  service.close();
});

// Retired with the legacy Plaud delete API (Plaud 4.0 migration, 2026-12-01):
// upstream deletion now answers 501 before any operation state. Kept for the
// day a 4.0 delete path is implemented.
test.skip("PlaudMirrorService retries from an already-trashed recording after an uncertain delete", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-upstream-delete-retry-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  let trashed = false;
  let deleteCalls = 0;
  let trashCalls = 0;
  const service = new PlaudMirrorService(environment, store, secrets, {
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input) => {
      const url = String(input);
      if (url.endsWith("/user/me")) {
        return createJsonResponse({ status: 0, data: { uid: "user-1" } });
      }
      if (url.endsWith("/file/detail/rec-delete-retry")) {
        return createJsonResponse({
          status: 0,
          data: {
            file_id: "rec-delete-retry",
            file_name: "Retry delete",
            duration: 12,
            is_trash: trashed,
            start_time: 1713780000000,
            scene: 3,
            serial_number: "PLAUD-1",
          },
        });
      }
      if (url.endsWith("/file/trash/")) {
        trashCalls += 1;
        trashed = true;
        return new Response(null, { status: 204 });
      }
      if (url.endsWith("/file/")) {
        deleteCalls += 1;
        return deleteCalls === 1
          ? createJsonResponse({ status: 7, msg: "temporary failure" })
          : new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected Plaud fetch: ${url}`);
    }),
  });
  await service.initialize();
  await service.saveAccessToken({ accessToken: "token-value" });
  store.upsertRecording({
    id: "rec-delete-retry",
    title: "Retry delete",
    createdAt: null,
    durationSeconds: 12,
    serialNumber: "PLAUD-1",
    scene: 3,
    localPath: null,
    contentType: null,
    bytesWritten: 0,
    mirroredAt: null,
    lastWebhookStatus: null,
    lastWebhookAttemptAt: null,
    dismissed: true,
    dismissedAt: "2026-07-16T12:00:00.000Z",
    sequenceNumber: null,
  });

  await assert.rejects(
    service.permanentlyDeleteRecordingFromPlaud("rec-delete-retry"),
    /not confirmed; retry will reconcile/,
  );
  assert.equal(store.getUpstreamDeletionOperation("rec-delete-retry")?.stage, "delete_attempted");
  assert.equal(store.getUpstreamDeletionOperation("rec-delete-retry")?.lastError?.includes("status 7"), true);
  await assert.rejects(
    service.restoreRecording("rec-delete-retry"),
    /unresolved Plaud deletion; retry deletion before restoring/,
  );

  const result = await service.permanentlyDeleteRecordingFromPlaud("rec-delete-retry");
  assert.ok(result.upstreamDeletedAt);
  assert.equal(trashCalls, 1, "retry must not trash a recording that detail already reports in trash");
  assert.equal(deleteCalls, 2);
  assert.equal(store.getUpstreamDeletionOperation("rec-delete-retry")?.attemptCount, 2);
  service.close();
});

// Retired with the legacy Plaud delete API (Plaud 4.0 migration, 2026-12-01):
// upstream deletion now answers 501 before any operation state. Kept for the
// day a 4.0 delete path is implemented.
test.skip("PlaudMirrorService reconciles a lost delete response after local confirmation fails", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-upstream-delete-reconcile-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  let remotelyDeleted = false;
  let deleteCalls = 0;
  const service = new PlaudMirrorService(environment, store, secrets, {
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input) => {
      const url = String(input);
      if (url.endsWith("/user/me")) {
        return createJsonResponse({ status: 0, data: { uid: "user-1" } });
      }
      if (url.endsWith("/file/detail/rec-delete-reconcile")) {
        return remotelyDeleted
          ? createJsonResponse({ status: 404, msg: "not found" }, 404)
          : createJsonResponse({
              status: 0,
              data: {
                file_id: "rec-delete-reconcile",
                file_name: "Reconcile delete",
                duration: 12,
                is_trash: true,
                start_time: 1713780000000,
                scene: 3,
                serial_number: "PLAUD-1",
              },
            });
      }
      if (url.endsWith("/file/")) {
        deleteCalls += 1;
        remotelyDeleted = true;
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected Plaud fetch: ${url}`);
    }),
  });
  await service.initialize();
  await service.saveAccessToken({ accessToken: "token-value" });
  store.upsertRecording({
    id: "rec-delete-reconcile",
    title: "Reconcile delete",
    createdAt: null,
    durationSeconds: 12,
    serialNumber: "PLAUD-1",
    scene: 3,
    localPath: null,
    contentType: null,
    bytesWritten: 0,
    mirroredAt: null,
    lastWebhookStatus: null,
    lastWebhookAttemptAt: null,
    dismissed: true,
    dismissedAt: "2026-07-16T13:00:00.000Z",
    sequenceNumber: null,
  });

  const confirm = store.confirmUpstreamDeletion.bind(store);
  let failConfirmation = true;
  Object.defineProperty(store, "confirmUpstreamDeletion", {
    configurable: true,
    value: (recordingId: string, upstreamDeletedAt: string) => {
      if (failConfirmation) {
        failConfirmation = false;
        throw new Error("simulated SQLite write failure");
      }
      return confirm(recordingId, upstreamDeletedAt);
    },
  });

  await assert.rejects(
    service.permanentlyDeleteRecordingFromPlaud("rec-delete-reconcile"),
    /local confirmation failed; retry to reconcile/,
  );
  assert.equal(store.getUpstreamDeletionOperation("rec-delete-reconcile")?.stage, "delete_attempted");
  assert.equal(store.getRecording("rec-delete-reconcile")?.upstreamDeletedAt, null);

  const reconciled = await service.permanentlyDeleteRecordingFromPlaud("rec-delete-reconcile");
  assert.ok(reconciled.upstreamDeletedAt);
  assert.equal(deleteCalls, 1, "404 after a durable prior attempt confirms without a second destructive call");
  assert.equal(store.getUpstreamDeletionOperation("rec-delete-reconcile")?.stage, "confirmed");
  service.close();
});

// Retired with the legacy Plaud delete API (Plaud 4.0 migration, 2026-12-01):
// upstream deletion now answers 501 before any operation state. Kept for the
// day a 4.0 delete path is implemented.
test.skip("PlaudMirrorService rejects upstream deletion before local dismissal", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-upstream-delete-guard-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const service = new PlaudMirrorService(environment, store, secrets);
  await service.initialize();
  store.upsertRecording({
    id: "rec-not-dismissed",
    title: "Keep me",
    createdAt: null,
    durationSeconds: 12,
    serialNumber: null,
    scene: null,
    localPath: "recordings/rec-not-dismissed/audio.mp3",
    contentType: "audio/mpeg",
    bytesWritten: 10,
    mirroredAt: null,
    lastWebhookStatus: null,
    lastWebhookAttemptAt: null,
    dismissed: false,
    dismissedAt: null,
    sequenceNumber: null,
  });

  await assert.rejects(
    service.permanentlyDeleteRecordingFromPlaud("rec-not-dismissed"),
    /must be dismissed locally/,
  );
  service.close();
});

test("PlaudMirrorService recordError feeds the lastErrors ring buffer (D-014 full)", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-last-errors-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const service = new PlaudMirrorService(environment, store, secrets);
  await service.initialize();

  // Empty on a fresh service.
  let health = await service.getHealth();
  assert.deepEqual(health.lastErrors, []);

  // Each recordError call lands at the front (most-recent-first). Cross-subsystem
  // mixing is allowed — the ring buffer is intentionally untyped beyond the
  // subsystem enum so operators see the actual chronology.
  service.recordError("scheduler", "tick failed: ETIMEDOUT", { tickAt: "t0" });
  service.recordError("outbox", "delivery 503", { outboxId: "ob-1", attempt: "3", escalation: "retry" });
  service.recordError("sync", "auth degraded mid-run", { runId: "run-x", mode: "sync" });

  health = await service.getHealth();
  assert.equal(health.lastErrors.length, 3);
  assert.equal(health.lastErrors[0]!.subsystem, "sync");
  assert.equal(health.lastErrors[1]!.subsystem, "outbox");
  assert.equal(health.lastErrors[2]!.subsystem, "scheduler");
  assert.equal(health.lastErrors[1]!.context.attempt, "3");

  // Cap at 20: pushing 25 more should leave exactly 20 entries, all with the
  // newest 20 messages, oldest dropped.
  for (let i = 0; i < 25; i += 1) {
    service.recordError("sync", `flood-${i}`);
  }
  health = await service.getHealth();
  assert.equal(health.lastErrors.length, 20);
  assert.equal(health.lastErrors[0]!.message, "flood-24");
  assert.equal(health.lastErrors[19]!.message, "flood-5");

  service.close();
});

test("PlaudMirrorService runSync failure path records into lastErrors and lastSync", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-sync-error-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const det = createDeterministicScheduler();
  // /user/me succeeds (token validation), but the sync-listing endpoint 403s
  // to force the failure path. The catch in service.runSync calls recordError.
  const plaudFetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/user/me")) {
      return createJsonResponse({ status: 0, data: { uid: "user-1" } });
    }
    return new Response("forbidden", { status: 403, headers: { "content-type": "text/plain" } });
  };
  const service = new PlaudMirrorService(environment, store, secrets, {
    plaudFetchImpl,
    scheduler: det.scheduler,
  });
  await service.initialize();
  await service.saveAccessToken({ accessToken: "test-token" });

  await service.runSync({});
  await det.settled();

  const health = await service.getHealth();
  assert.equal(health.lastSync?.status, "failed");
  // The catch path in service.runSync calls recordError("sync", ...).
  const syncEntries = health.lastErrors.filter((e) => e.subsystem === "sync");
  assert.ok(syncEntries.length >= 1, "expected at least one sync entry in lastErrors");
  assert.ok(typeof syncEntries[0]!.context.runId === "string");
  assert.equal(syncEntries[0]!.context.mode, "sync");

  service.close();
});

test("PlaudMirrorService getHealth.recentSyncRuns surfaces the last 5 completed runs (D-014 full)", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-recent-runs-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const service = new PlaudMirrorService(environment, store, secrets);
  await service.initialize();

  // Start + finish 7 sync runs sequentially. SQLite's monotonic finished_at
  // ordering means recentSyncRuns surfaces the last 5 inserted, most-recent-first.
  // We capture the IDs as we go because startSyncRun generates them.
  const ids: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    const { id, startedAt } = store.startSyncRun("sync", { limit: 100, forceDownload: false });
    ids.push(id);
    // Finished slightly after the next one started: the only ordering signal
    // recentSyncRuns relies on is `finished_at DESC`, so as long as each
    // finish lands after the previous one the test is deterministic.
    const finishedAt = new Date(Date.parse(startedAt) + 1000 + i).toISOString();
    store.finishSyncRun({
      id,
      mode: "sync",
      status: "completed",
      startedAt,
      finishedAt,
      examined: 0,
      matched: 0,
      downloaded: 0,
      delivered: 0,
      enqueued: 0,
      skipped: 0,
      failed: 0,
      plaudTotal: null,
      filters: { limit: 100, forceDownload: false },
      error: null,
    });
  }

  const health = await service.getHealth();
  assert.equal(health.recentSyncRuns.length, 5);
  // Most-recent-first: run 6, run 5, ..., run 2.
  assert.equal(health.recentSyncRuns[0]!.id, ids[6]);
  assert.equal(health.recentSyncRuns[4]!.id, ids[2]);
  // lastSync is the same as recentSyncRuns[0] (single most-recent FINISHED).
  assert.equal(health.lastSync?.id, ids[6]);

  service.close();
});

test("PlaudMirrorService rejects audio requests for unsafe recording ids", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-unsafe-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const service = new PlaudMirrorService(environment, store, secrets);
  await service.initialize();

  await assert.rejects(service.getRecordingAudio("../etc/passwd"), /unsupported characters/);
  await assert.rejects(service.deleteRecording("../etc/passwd"), /unsupported characters/);

  service.close();
});

test("PlaudMirrorService.initialize recovers orphans and surfaces them in lastErrors", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-recovery-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });

  // A previous process died mid-sync and mid-delivery.
  store.startSyncRun("sync", { limit: 1, forceDownload: false });
  store.enqueueOutboxItem({
    recordingId: "rec-1",
    payload: {
      event: "recording.synced",
      source: "plaud-mirror",
      recording: {
        id: "rec-1",
        title: "Orphan",
        createdAt: null,
        localPath: "recordings/rec-1/audio.mp3",
        format: "mp3",
        contentType: "audio/mpeg",
        bytesWritten: 10,
      },
      sync: { syncedAt: "2026-06-10T08:00:01.000Z", deliveryAttempt: 1, mode: "sync" },
    },
  });
  store.claimOutboxItem();

  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const sched = createDeterministicScheduler();
  const service = new PlaudMirrorService(environment, store, secrets, {
    scheduler: sched.scheduler,
  });
  await service.initialize();

  assert.equal(store.getActiveSyncRun(), null, "a fresh boot must never inherit an active run");

  const health = await service.getHealth();
  const subsystems = health.lastErrors.map((entry) => entry.subsystem);
  assert.ok(subsystems.includes("sync"), "sync-run recovery lands in the ring buffer");
  assert.ok(subsystems.includes("outbox"), "outbox recovery lands in the ring buffer");
  // A new sync can start immediately after recovery (it will fail on the
  // missing token, but the anti-overlap guard no longer blocks it).
  const handle = await service.runSync({ limit: 0 });
  assert.equal(handle.status, "running");
  await sched.settled();

  service.close();
});

test("PlaudMirrorService.saveAccessToken normalizes a messy paste (quotes + bearer prefix)", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-normalize-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  let sentAuthHeader: string | null = null;
  const service = new PlaudMirrorService(environment, store, secrets, {
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async (input, init) => {
      assert.match(String(input), /\/user\/me$/);
      const headers = new Headers(init?.headers);
      sentAuthHeader = headers.get("authorization");
      return createJsonResponse({ status: 0, data: { uid: "user-1" } });
    }),
  });
  await service.initialize();

  // Operator pastes the raw localStorage value: JSON quotes + a "bearer " prefix.
  const auth = await service.saveAccessToken({ accessToken: '"bearer eyJabc.def.ghi"' });

  assert.equal(auth.state, "healthy");
  // Stored clean (no quotes, no prefix) ...
  assert.equal((await secrets.load()).accessToken, "eyJabc.def.ghi");
  // ... and sent to Plaud as a single, correct Bearer header.
  assert.equal(sentAuthHeader, "Bearer eyJabc.def.ghi");

  service.close();
});

test("saveAccessToken keeps auth.lastError generic (public health) but enriches the thrown error (authenticated)", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-leak-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const service = new PlaudMirrorService(environment, store, secrets, {
    // /user/me rejects with a 403 whose body carries a sensitive-looking reason.
    plaudFetchImpl: async () => createJsonResponse({ status: -3, msg: "SECRET-REASON-XYZ" }, 403),
  });
  await service.initialize();

  // The authenticated caller (token-save) SEES the reason ...
  await assert.rejects(
    service.saveAccessToken({ accessToken: "some-token" }),
    (error: unknown) => error instanceof Error && error.message.includes("SECRET-REASON-XYZ"),
  );

  // ... but the stored auth.lastError (exposed on the PUBLIC /api/health) does NOT.
  const auth = await service.getAuthStatus();
  assert.ok(auth.lastError, "lastError should be set");
  assert.ok(!auth.lastError!.includes("SECRET-REASON-XYZ"), "public health must not leak Plaud's response body");
  assert.match(auth.lastError!, /HTTP 403/);

  service.close();
});

test("saveAccessToken rejects masked token bullets before building the Authorization header", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-service-masked-token-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  let plaudFetchCalls = 0;
  const service = new PlaudMirrorService(environment, store, secrets, {
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: adaptLegacyPlaudFixture(async () => {
      plaudFetchCalls += 1;
      return createJsonResponse({ status: 0, data: { uid: "user-1" } });
    }),
  });
  await service.initialize();

  await assert.rejects(
    service.saveAccessToken({ accessToken: "Bearer ●●●●●●" }),
    (error: unknown) =>
      error instanceof Error &&
      "statusCode" in error &&
      error.statusCode === 400 &&
      error.message.includes("mask characters"),
  );
  assert.equal(plaudFetchCalls, 0, "masked token must be rejected before any Plaud request is built");

  service.close();
});

test("PlaudMirrorService refuses upstream deletion after the Plaud 4.0 migration without recording an operation", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-delete-501-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  let plaudCalls = 0;
  const service = new PlaudMirrorService(environment, store, secrets, {
    plaudFetchImpl: async () => {
      plaudCalls += 1;
      return createJsonResponse({ status: 0, data: {} });
    },
  });
  await service.initialize();

  try {
    await assert.rejects(
      service.permanentlyDeleteRecordingFromPlaud("rec-1"),
      (error: Error & { statusCode?: number }) => error.statusCode === 501,
    );
    assert.equal(plaudCalls, 0);
    assert.equal(store.getUpstreamDeletionOperation("rec-1"), null);
  } finally {
    await service.shutdown();
    store.close();
    await rm(root, { recursive: true, force: true });
  }
});

// First sync after the Plaud 4.0 migration, against native 4.0 wire shapes:
// pre-migration recordings (`of_<legacyId>`) already on disk must not be
// downloaded again, a dismissed one stays dismissed, and a new `f_` recording
// is the only download.
test("PlaudMirrorService first Plaud 4.0 sync downloads only genuinely new recordings", async () => {
  const root = await mkdtemp(join(tmpdir(), "plaud-mirror-v4-first-sync-"));
  const environment = createEnvironment(root);
  const store = new RuntimeStore({
    dbPath: join(environment.dataDir, "app.db"),
    dataDir: environment.dataDir,
    recordingsDir: environment.recordingsDir,
    defaultSyncLimit: environment.defaultSyncLimit,
  });
  const secrets = new SecretStore(join(environment.dataDir, "secrets.enc"), environment.masterKey);
  const sched = createDeterministicScheduler();
  const legacyId = "0123456789abcdef0123456789abcdef";
  const dismissedId = "fedcba9876543210fedcba9876543210";
  const newId = "f_0newrecording";
  const unmirroredLegacyId = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  const requested: string[] = [];
  const downloaded: string[] = [];
  const service = new PlaudMirrorService(environment, store, secrets, {
    scheduler: sched.scheduler,
    downloadHostSuffixes: [".example.com"],
    plaudFetchImpl: async (input, init) => {
      const url = new URL(String(input));
      requested.push(`${init?.method ?? "GET"} ${url.pathname}`);
      if (url.pathname === "/user/me") {
        return createJsonResponse({ status: 0, data: { uid: "user-1" } });
      }
      if (url.pathname === "/device/list") {
        return createJsonResponse({ status: 0, data_devices: [] });
      }
      if (url.pathname === "/file-app/v4/recordings/all") {
        return createJsonResponse({
          status: 0,
          data: {
            items: [
              { file_id: newId, name: "New meeting", duration_ms: 5000, created_at_show_ms: 1764000000000, status: 1 },
              { file_id: `of_${legacyId}`, name: "Old meeting", duration_ms: 3000, created_at_show_ms: 1763000000000, status: 1 },
              { file_id: `of_${dismissedId}`, name: "Dismissed", duration_ms: 1000, created_at_show_ms: 1762000000000, status: 1 },
              { file_id: `of_${unmirroredLegacyId}`, name: "Recorded before the outage", duration_ms: 2000, created_at_show_ms: 1763500000000, status: 1 },
            ],
            next_cursor: "",
          },
        });
      }
      if (url.pathname === `/file-app/v4/files/detail/${newId}`) {
        return createJsonResponse({
          status: 0,
          data: {
            meta: { file_id: newId, duration: 5000, start_time: 1764000000000, serial_number: "PLAUD-NEW" },
            objects: [{ object_type: "AUDIO", content_url: "https://storage.example.com/new.opus", object_size: 5, mime_type: "audio/opus" }],
          },
        });
      }
      if (url.pathname === `/file-app/v4/files/detail/of_${unmirroredLegacyId}`) {
        return createJsonResponse({
          status: 0,
          data: {
            meta: { file_id: `of_${unmirroredLegacyId}`, duration: 2000, start_time: 1763500000000, serial_number: "PLAUD-OLD" },
            objects: [
              { object_type: "AUDIO_TRANSCODED", content_url: "https://storage.example.com/old.opus", object_size: 0 },
              { object_type: "AUDIO", content_url: "https://storage.example.com/old.mp3", object_size: 5, mime_type: "audio/mpeg" },
            ],
          },
        });
      }
      throw new Error(`Unexpected Plaud fetch: ${url.pathname}`);
    },
    artifactFetchImpl: async (input) => {
      downloaded.push(String(input));
      return new Response("hello", { status: 200, headers: { "content-type": String(input).endsWith(".mp3") ? "audio/mpeg" : "audio/opus" } });
    },
  });

  try {
    await service.initialize();
    await service.saveAccessToken({ accessToken: "token-value" });
    await mkdir(join(environment.recordingsDir, legacyId), { recursive: true });
    await writeFile(join(environment.recordingsDir, legacyId, "audio.mp3"), Buffer.alloc(7));
    store.upsertRecording({
      id: legacyId, title: "Old meeting", createdAt: "2025-11-13T00:00:00.000Z", durationSeconds: 3,
      serialNumber: "PLAUD-OLD", scene: 4, localPath: join(environment.recordingsDir, legacyId, "audio.mp3"),
      contentType: "audio/mpeg", bytesWritten: 7, mirroredAt: "2025-11-13T00:01:00.000Z",
      lastWebhookStatus: "skipped", lastWebhookAttemptAt: null, dismissed: false, dismissedAt: null, sequenceNumber: 2,
    });
    store.upsertRecording({
      id: dismissedId, title: "Dismissed", createdAt: "2025-11-01T00:00:00.000Z", durationSeconds: 1,
      serialNumber: "PLAUD-OLD", scene: null, localPath: null, contentType: null, bytesWritten: 0, mirroredAt: null,
      lastWebhookStatus: null, lastWebhookAttemptAt: null, dismissed: true, dismissedAt: "2025-11-02T00:00:00.000Z", sequenceNumber: 1,
    });

    const { id } = await service.runSync({ limit: 100 });
    await sched.settled();
    const run = store.getSyncRun(id);

    assert.equal(run?.status, "completed");
    assert.equal(run?.plaudTotal, 4);
    assert.equal(run?.downloaded, 2);
    assert.deepEqual(downloaded.sort(), ["https://storage.example.com/new.opus", "https://storage.example.com/old.mp3"]);
    const recovered = store.getRecording(unmirroredLegacyId);
    assert.ok(recovered?.localPath?.endsWith(join(unmirroredLegacyId, "audio.mp3")), "an of_ recording is stored under its unprefixed legacy id");
    assert.equal(store.getRecording(`of_${unmirroredLegacyId}`), null);
    assert.ok(!requested.some((call) => call.includes(legacyId)), "the mirrored legacy recording is not re-fetched");
    assert.ok(!requested.some((call) => call.startsWith("GET /file/")), "no legacy endpoint is called");
    const fresh = store.getRecording(newId);
    assert.equal(fresh?.serialNumber, "PLAUD-NEW");
    assert.equal(fresh?.bytesWritten, 5);
    assert.ok(fresh?.localPath?.endsWith(join(newId, "audio.opus")));
    const old = store.getRecording(legacyId);
    assert.equal(old?.serialNumber, "PLAUD-OLD", "known metadata is preserved");
    assert.equal(old?.scene, 4);
    assert.equal(old?.bytesWritten, 7);
    assert.equal(store.getRecording(dismissedId)?.dismissed, true);
    assert.equal((await service.getHealth()).coverage.remoteTotal, 4);

    // A second sync downloads nothing.
    downloaded.length = 0;
    const second = await service.runSync({ limit: 100 });
    await sched.settled();
    assert.equal(store.getSyncRun(second.id)?.downloaded, 0);
    assert.deepEqual(downloaded, []);
  } finally {
    service.close();
    store.close();
    await rm(root, { recursive: true, force: true });
  }
});
