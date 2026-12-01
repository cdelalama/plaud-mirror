import assert from "node:assert/strict";
import test from "node:test";

import { buildPlaudMirrorProtocolStatus, PLAUD_MIRROR_SYNC_JOB_ID } from "./protocol-status.js";
import type { ServiceHealth } from "@plaud-mirror/shared";

function createHealth(overrides: Partial<ServiceHealth> = {}): ServiceHealth {
  const base: ServiceHealth = {
    version: "0.10.0-test",
    phase: "Phase 2 - first usable slice",
    auth: {
      mode: "manual-token",
      configured: true,
      state: "healthy",
      resolvedApiBase: "https://api-euc1.plaud.ai",
      lastValidatedAt: "2026-06-21T10:00:00.000Z",
      lastError: null,
      userSummary: { email: "operator@example.com" },
    },
    lastSync: {
      id: "run-1",
      mode: "sync",
      status: "completed",
      startedAt: "2026-06-21T10:01:00.000Z",
      finishedAt: "2026-06-21T10:02:00.000Z",
      examined: 10,
      matched: 2,
      downloaded: 2,
      delivered: 0,
      enqueued: 0,
      skipped: 0,
      failed: 0,
      plaudTotal: 10,
      filters: { limit: 2, forceDownload: false },
      error: null,
    },
    activeRun: null,
    scheduler: {
      enabled: false,
      intervalMs: 0,
      nextTickAt: null,
      lastTickAt: null,
      lastTickStatus: null,
      lastTickError: null,
    },
    outbox: {
      pending: 0,
      delivering: 0,
      retryWaiting: 0,
      permanentlyFailed: 0,
      oldestPendingAgeMs: null,
    },
    lastErrors: [],
    recentSyncRuns: [],
    recordingsCount: 10,
    dismissedCount: 0,
    coverage: {
      observedAt: "2026-06-21T10:02:00.000Z",
      remoteTotal: 10,
      mirrored: 10,
      dismissed: 0,
      missing: 0,
      localOnly: 0,
      upstreamDeleted: 0,
    },
    webhookConfigured: false,
    warnings: [],
  };

  return { ...base, ...overrides };
}

test("buildPlaudMirrorProtocolStatus maps healthy complete sync to ok snapshot", () => {
  const snapshot = buildPlaudMirrorProtocolStatus(createHealth());

  assert.equal(snapshot.job_id, PLAUD_MIRROR_SYNC_JOB_ID);
  assert.equal(snapshot.observed_at, "2026-06-21T10:02:00.000Z");
  assert.equal(snapshot.condition, "ok");
  assert.equal(snapshot.severity, "none");
  assert.deepEqual(snapshot.counts, {
    plaud_total: 10,
    mirrored: 10,
    dismissed: 0,
    missing: 0,
    local_only: 0,
    upstream_deleted: 0,
  });
});

test("buildPlaudMirrorProtocolStatus publishes scheduler-owned next_run_at", () => {
  const snapshot = buildPlaudMirrorProtocolStatus(createHealth({
    scheduler: {
      enabled: true,
      intervalMs: 900_000,
      nextTickAt: "2026-06-21T10:17:00.000Z",
      lastTickAt: "2026-06-21T10:02:00.000Z",
      lastTickStatus: "completed",
      lastTickError: null,
    },
  }));

  assert.equal(snapshot.next_run_at, "2026-06-21T10:17:00.000Z");
});

test("buildPlaudMirrorProtocolStatus omits next_run_at when scheduler has no plan", () => {
  const snapshot = buildPlaudMirrorProtocolStatus(createHealth());

  assert.equal("next_run_at" in snapshot, false);
});

test("buildPlaudMirrorProtocolStatus excludes tombstones from remote coverage", () => {
  const snapshot = buildPlaudMirrorProtocolStatus(createHealth({
    recordingsCount: 10,
    dismissedCount: 1,
    coverage: {
      observedAt: "2026-06-21T10:02:00.000Z",
      remoteTotal: 11,
      mirrored: 10,
      dismissed: 0,
      missing: 1,
      localOnly: 0,
      upstreamDeleted: 1,
    },
  }));

  assert.equal(snapshot.condition, "degraded");
  assert.equal((snapshot.counts as { missing: number }).missing, 1);
  assert.equal((snapshot.counts as { upstream_deleted: number }).upstream_deleted, 1);
});

test("buildPlaudMirrorProtocolStatus degrades when Plaud auth is unhealthy", () => {
  const snapshot = buildPlaudMirrorProtocolStatus(createHealth({
    auth: {
      mode: "manual-token",
      configured: true,
      state: "invalid",
      resolvedApiBase: "https://api-euc1.plaud.ai",
      lastValidatedAt: "2026-06-21T10:00:00.000Z",
      lastError: "Plaud GET /user/me failed with HTTP 403",
      userSummary: null,
    },
  }));

  assert.equal(snapshot.condition, "degraded");
  assert.equal(snapshot.severity, "warning");
  assert.ok(snapshot.summary.includes("auth is invalid"));
});

test("buildPlaudMirrorProtocolStatus does not publish raw sync errors", () => {
  const snapshot = buildPlaudMirrorProtocolStatus(createHealth({
    lastSync: {
      id: "run-failed",
      mode: "sync",
      status: "failed",
      startedAt: "2026-06-21T10:01:00.000Z",
      finishedAt: "2026-06-21T10:02:00.000Z",
      examined: 10,
      matched: 2,
      downloaded: 1,
      delivered: 0,
      enqueued: 0,
      skipped: 0,
      failed: 1,
      plaudTotal: 10,
      filters: { limit: 2, forceDownload: false },
      error: "secret-bearing upstream body token=abc123",
    },
  }));

  const latestSync = snapshot.latest_sync as { error_present: boolean };
  assert.equal(snapshot.condition, "degraded");
  assert.equal(latestSync.error_present, true);
  assert.equal(JSON.stringify(snapshot).includes("abc123"), false);
});

test("buildPlaudMirrorProtocolStatus preserves active-run progress", () => {
  const snapshot = buildPlaudMirrorProtocolStatus(createHealth({
    activeRun: {
      id: "run-active",
      mode: "sync",
      status: "running",
      startedAt: "2026-06-21T10:05:00.000Z",
      finishedAt: null,
      examined: 100,
      matched: 25,
      downloaded: 4,
      delivered: 0,
      enqueued: 0,
      skipped: 0,
      failed: 0,
      plaudTotal: 100,
      filters: { limit: 25, forceDownload: false },
      error: null,
    },
  }));

  assert.equal(snapshot.observed_at, "2026-06-21T10:05:00.000Z");
  assert.deepEqual(snapshot.active_sync, {
    id: "run-active",
    mode: "sync",
    started_at: "2026-06-21T10:05:00.000Z",
    examined: 100,
    matched: 25,
    downloaded: 4,
  });
});

// 2026-11-26..12-01 incident: the legacy listing answered an error envelope
// that read as an empty account while 977 recordings were mirrored, and the
// status stayed "ok". These cases pin the degradation that would have alerted.
test("a Plaud listing of 0 while recordings are mirrored is critical, not ok", () => {
  const snapshot = buildPlaudMirrorProtocolStatus(createHealth({
    coverage: {
      observedAt: "2026-06-21T10:02:00.000Z",
      remoteTotal: 0,
      mirrored: 0,
      dismissed: 0,
      missing: 0,
      localOnly: 977,
      upstreamDeleted: 1,
    },
  }));

  assert.equal(snapshot.condition, "degraded");
  assert.equal(snapshot.severity, "critical");
  assert.match(snapshot.summary, /^Plaud Mirror sync critical: Plaud reports 0 recordings/);
  const check = snapshot.checks?.find((item) => item.name === "upstream-inventory");
  assert.equal(check?.severity, "critical");
  assert.match(check?.summary ?? "", /0 recordings while 977/);
});

test("a large share of mirrored recordings vanishing from Plaud degrades the status", () => {
  const snapshot = buildPlaudMirrorProtocolStatus(createHealth({
    coverage: {
      observedAt: "2026-06-21T10:02:00.000Z",
      remoteTotal: 500,
      mirrored: 500,
      dismissed: 0,
      missing: 0,
      localOnly: 60,
      upstreamDeleted: 0,
    },
  }));

  assert.equal(snapshot.condition, "degraded");
  assert.equal(snapshot.checks?.find((item) => item.name === "upstream-inventory")?.severity, "warning");
});

test("a few local-only recordings stay ok", () => {
  const snapshot = buildPlaudMirrorProtocolStatus(createHealth({
    coverage: {
      observedAt: "2026-06-21T10:02:00.000Z",
      remoteTotal: 977,
      mirrored: 977,
      dismissed: 0,
      missing: 0,
      localOnly: 15,
      upstreamDeleted: 1,
    },
  }));

  assert.equal(snapshot.checks?.find((item) => item.name === "upstream-inventory")?.condition, "ok");
  assert.equal(snapshot.condition, "ok");
});

test("an enabled scheduler without a recently finished sync degrades the status", () => {
  const scheduler = {
    enabled: true,
    intervalMs: 15 * 60 * 1000,
    nextTickAt: "2026-06-21T10:17:00.000Z",
    lastTickAt: "2026-06-21T10:02:00.000Z",
    lastTickStatus: "completed" as const,
    lastTickError: null,
  };
  const fresh = buildPlaudMirrorProtocolStatus(createHealth({ scheduler }), "2026-06-21T10:30:00.000Z");
  assert.equal(fresh.checks?.find((item) => item.name === "sync-freshness")?.condition, "ok");

  const stale = buildPlaudMirrorProtocolStatus(createHealth({ scheduler }), "2026-06-21T11:00:00.000Z");
  const check = stale.checks?.find((item) => item.name === "sync-freshness");
  assert.equal(check?.condition, "degraded");
  assert.equal(check?.severity, "critical");
  assert.equal(stale.condition, "degraded");
});

test("ten percent of a large inventory missing upstream already warns", () => {
  const snapshot = buildPlaudMirrorProtocolStatus(createHealth({
    coverage: { observedAt: "2026-06-21T10:02:00.000Z", remoteTotal: 977, mirrored: 977, dismissed: 0, missing: 0, localOnly: 98, upstreamDeleted: 0 },
  }));
  assert.equal(snapshot.checks?.find((item) => item.name === "upstream-inventory")?.severity, "warning");
});

test("a sync stuck in running beyond the freshness limit degrades the status", () => {
  const scheduler = {
    enabled: true,
    intervalMs: 15 * 60 * 1000,
    nextTickAt: "2026-06-21T10:17:00.000Z",
    lastTickAt: "2026-06-21T10:02:00.000Z",
    lastTickStatus: "completed" as const,
    lastTickError: null,
  };
  const activeRun = { ...createHealth().lastSync!, id: "run-stuck", status: "running" as const, startedAt: "2026-06-21T10:05:00.000Z", finishedAt: null };
  const recent = buildPlaudMirrorProtocolStatus(createHealth({ scheduler, activeRun }), "2026-06-21T10:20:00.000Z");
  assert.equal(recent.checks?.find((item) => item.name === "sync-freshness")?.condition, "ok");
  const stuck = buildPlaudMirrorProtocolStatus(createHealth({ scheduler, activeRun }), "2026-06-21T12:00:00.000Z");
  assert.equal(stuck.checks?.find((item) => item.name === "sync-freshness")?.condition, "degraded");
});

test("two consecutive failed runs are critical; one is only a warning", () => {
  const run = createHealth().lastSync!;
  const failed = { ...run, status: "failed" as const, error: "Plaud GET /file-app/v4/recordings/all returned application status 5" };
  const once = buildPlaudMirrorProtocolStatus(createHealth({ lastSync: failed, recentSyncRuns: [failed, run] }));
  assert.equal(once.checks?.find((item) => item.name === "sync-failures")?.severity, "none");
  assert.equal(once.severity, "warning");
  const twice = buildPlaudMirrorProtocolStatus(createHealth({ lastSync: failed, recentSyncRuns: [failed, failed, run] }));
  assert.equal(twice.checks?.find((item) => item.name === "sync-failures")?.severity, "critical");
  assert.equal(twice.severity, "critical");
});
