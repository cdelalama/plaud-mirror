import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { PlaudRawRecording } from "@plaud-mirror/shared";
import type { PlaudClient } from "../plaud/client.js";

import {
  applyLocalFilters,
  buildFilterRecommendations,
  buildRecordingStats,
  downloadAudioArtifact,
  loadSpikeEnvironment,
  resolveAudioExtension,
} from "./spike.js";

function createRecording(overrides: Partial<PlaudRawRecording> = {}): PlaudRawRecording {
  return {
    id: "rec-1",
    filename: "Weekly sync",
    fullname: "Weekly sync",
    filesize: 2048,
    file_md5: "",
    start_time: 1713780000000,
    end_time: 1713780300000,
    duration: 300000,
    version: 1,
    version_ms: 1,
    edit_time: 1713780400000,
    is_trash: false,
    is_trans: true,
    is_summary: false,
    serial_number: "PLAUD-1",
    filetype: "m4a",
    timezone: 0,
    zonemins: 0,
    scene: 7,
    filetag_id_list: [],
    is_markmemo: false,
    wait_pull: 0,
    ...overrides,
  };
}

test("loadSpikeEnvironment trims token and keeps optional api base", () => {
  const environment = loadSpikeEnvironment({
    PLAUD_MIRROR_ACCESS_TOKEN: "  token-value  ",
    PLAUD_MIRROR_API_BASE: " https://api-apne1.plaud.ai ",
  });

  assert.deepEqual(environment, {
    accessToken: "token-value",
    apiBase: "https://api-apne1.plaud.ai",
  });
});

test("loadSpikeEnvironment rejects missing tokens", () => {
  assert.throws(
    () => loadSpikeEnvironment({}),
    /PLAUD_MIRROR_ACCESS_TOKEN is required/,
  );
});

test("applyLocalFilters honors date range, serial number, and scene", () => {
  const recordings = [
    createRecording({
      id: "rec-1",
      start_time: 1713780000000,
      serial_number: "PLAUD-1",
      scene: 7,
    }),
    createRecording({
      id: "rec-2",
      start_time: 1713866400000,
      serial_number: "PLAUD-2",
      scene: 9,
    }),
  ];

  const filtered = applyLocalFilters(recordings, {
    limit: 100,
    from: 1713780000000,
    to: 1713800000000,
    serialNumber: "PLAUD-1",
    scene: 7,
    recordingsDir: "recordings",
    reportPath: ".state/phase1/latest-report.json",
  });

  assert.deepEqual(filtered.map((recording) => recording.id), ["rec-1"]);
});

test("buildRecordingStats handles empty filtered sets", () => {
  const stats = buildRecordingStats([createRecording()], []);

  assert.equal(stats.examined, 1);
  assert.equal(stats.matched, 0);
  assert.equal(stats.earliestStartTime, null);
  assert.equal(stats.latestStartTime, null);
  assert.equal(stats.averageDurationSeconds, 0);
  assert.equal(stats.totalFilesizeBytes, 0);
});

test("buildFilterRecommendations reflects sampled metadata availability", () => {
  const emptyRecommendations = buildFilterRecommendations([]);
  assert.equal(emptyRecommendations.find((entry) => entry.id === "date_range")?.supported, true);
  assert.match(
    emptyRecommendations.find((entry) => entry.id === "date_range")?.reason ?? "",
    /No recordings returned yet/,
  );

  const populatedRecommendations = buildFilterRecommendations([
    createRecording({ serial_number: "PLAUD-1", scene: 7 }),
    createRecording({ id: "rec-2", serial_number: "PLAUD-2", scene: 9, is_trash: true }),
  ]);

  assert.equal(populatedRecommendations.find((entry) => entry.id === "serial_number")?.supported, true);
  assert.match(
    populatedRecommendations.find((entry) => entry.id === "scene")?.reason ?? "",
    /scene values observed/,
  );
  assert.equal(populatedRecommendations.find((entry) => entry.id === "trash_state")?.supported, true);
});

test("resolveAudioExtension prefers the url suffix and falls back to content type", () => {
  assert.equal(
    resolveAudioExtension("https://storage.example.com/audio/file.MP3?signature=1", "audio/mpeg"),
    ".mp3",
  );
  assert.equal(
    resolveAudioExtension("https://storage.example.com/audio/file", "audio/x-m4a"),
    ".m4a",
  );
  assert.equal(
    resolveAudioExtension("https://storage.example.com/audio/file", null),
    ".bin",
  );
});

test("downloadAudioArtifact measures bytes from the written file instead of content-length", async () => {
  const recordingsDir = await mkdtemp(join(tmpdir(), "plaud-mirror-phase1-"));
  const client = {
    async resolveAudioDownload() {
      return { url: "https://storage.example.com/audio/test", expectedBytes: null, mimeType: null, objectType: "AUDIO" };
    },
  } as unknown as PlaudClient;

  const artifact = await downloadAudioArtifact(
    client,
    "rec-1",
    recordingsDir,
    { file_name: "test" },
    false,
    async () => new Response("hello", {
      status: 200,
      headers: {
        "content-type": "audio/mpeg",
        "transfer-encoding": "chunked",
      },
    }),
  );

  assert.ok(artifact);
  assert.equal(artifact.bytesWritten, 5);
  assert.equal(
    await readFile(join(recordingsDir, "rec-1", "audio.mp3"), "utf8"),
    "hello",
  );
});

test("downloadAudioArtifact passes an abort signal so a stalled download cannot hang forever", async () => {
  const recordingsDir = await mkdtemp(join(tmpdir(), "plaud-mirror-phase1-signal-"));
  const client = {
    async resolveAudioDownload() {
      return { url: "https://storage.example.com/audio/test", expectedBytes: null, mimeType: null, objectType: "AUDIO" };
    },
  } as unknown as PlaudClient;

  let receivedSignal: AbortSignal | null | undefined;
  const artifact = await downloadAudioArtifact(
    client,
    "rec-signal",
    recordingsDir,
    null,
    false,
    (async (_input: unknown, init?: RequestInit) => {
      receivedSignal = init?.signal;
      return new Response("audio", {
        status: 200,
        headers: { "content-type": "audio/mpeg" },
      });
    }) as typeof fetch,
  );

  assert.ok(artifact);
  assert.ok(receivedSignal instanceof AbortSignal, "the temp-URL fetch must carry a timeout signal");
});

test("downloadAudioArtifact preserves an existing file when a replacement stream fails", async () => {
  const recordingsDir = await mkdtemp(join(tmpdir(), "plaud-mirror-phase1-atomic-"));
  const recordingDir = join(recordingsDir, "rec-atomic");
  const destinationPath = join(recordingDir, "audio.mp3");
  await mkdir(recordingDir, { recursive: true });
  await writeFile(destinationPath, "ORIGINAL_AUDIO");

  const client = {
    async resolveAudioDownload() {
      return { url: "https://storage.example.com/audio/replacement.mp3", expectedBytes: null, mimeType: null, objectType: "AUDIO" };
    },
  } as unknown as PlaudClient;
  const brokenBody = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("PARTIAL"));
      controller.error(new Error("synthetic stream failure"));
    },
  });

  await assert.rejects(
    () => downloadAudioArtifact(
      client,
      "rec-atomic",
      recordingsDir,
      null,
      false,
      async () => new Response(brokenBody, {
        status: 200,
        headers: { "content-type": "audio/mpeg" },
      }),
    ),
    /synthetic stream failure/,
  );

  assert.equal(await readFile(destinationPath, "utf8"), "ORIGINAL_AUDIO");
  assert.deepEqual(
    (await readdir(recordingDir)).filter((name) => name.endsWith(".partial")),
    [],
    "failed temporary downloads must be cleaned up",
  );
});

test("downloadAudioArtifact rejects a body shorter than Plaud's declared object size", async () => {
  const recordingsDir = await mkdtemp(join(tmpdir(), "plaud-mirror-phase1-size-"));
  const client = {
    async resolveAudioDownload() {
      return { url: "https://storage.example.com/audio/rec.opus", expectedBytes: 10, mimeType: "audio/opus", objectType: "AUDIO" };
    },
  } as unknown as PlaudClient;

  await assert.rejects(
    () => downloadAudioArtifact(client, "rec-short", recordingsDir, null, false, async () => new Response("short", { status: 200, headers: { "content-type": "audio/mpeg" } })),
    /has 5 bytes; expected 10/,
  );
  assert.deepEqual(
    (await readdir(join(recordingsDir, "rec-short"))).filter((name) => !name.endsWith(".partial")),
    [],
    "a short download must not leave a mirrored file",
  );
});

test("downloadAudioArtifact refuses an empty body and keeps the existing audio", async () => {
  const recordingsDir = await mkdtemp(join(tmpdir(), "plaud-mirror-phase1-empty-"));
  await mkdir(join(recordingsDir, "rec-empty"), { recursive: true });
  await writeFile(join(recordingsDir, "rec-empty", "audio.mp3"), "ORIGINAL_AUDIO");
  const client = {
    async resolveAudioDownload() {
      return { url: "https://storage.example.com/audio/rec.mp3", expectedBytes: null, mimeType: "audio/mpeg", objectType: "AUDIO" };
    },
  } as unknown as PlaudClient;

  await assert.rejects(
    () => downloadAudioArtifact(client, "rec-empty", recordingsDir, null, false, async () => new Response("", { status: 200, headers: { "content-type": "audio/mpeg" } })),
    /arrived empty/,
  );
  assert.equal(await readFile(join(recordingsDir, "rec-empty", "audio.mp3"), "utf8"), "ORIGINAL_AUDIO");
});

test("downloadAudioArtifact refuses a partial 206 response and keeps the existing audio", async () => {
  const recordingsDir = await mkdtemp(join(tmpdir(), "plaud-mirror-phase1-206-"));
  await mkdir(join(recordingsDir, "rec-206"), { recursive: true });
  await writeFile(join(recordingsDir, "rec-206", "audio.mp3"), "ORIGINAL_AUDIO");
  const client = {
    async resolveAudioDownload() {
      return { url: "https://storage.example.com/audio/rec.mp3", expectedBytes: null, mimeType: "audio/mpeg", objectType: "AUDIO" };
    },
  } as unknown as PlaudClient;

  await assert.rejects(
    () => downloadAudioArtifact(client, "rec-206", recordingsDir, null, false, async () => new Response("FRAG", { status: 206 })),
    /HTTP 206/,
  );
  assert.equal(await readFile(join(recordingsDir, "rec-206", "audio.mp3"), "utf8"), "ORIGINAL_AUDIO");
});

test("downloadAudioArtifact never follows redirects and prefers Plaud's MIME type over octet-stream", async () => {
  const recordingsDir = await mkdtemp(join(tmpdir(), "plaud-mirror-phase1-redirect-"));
  const client = {
    async resolveAudioDownload() {
      return { url: "https://storage.example.com/audio/object", expectedBytes: 4, mimeType: "audio/opus", objectType: "AUDIO" };
    },
  } as unknown as PlaudClient;
  let redirect: RequestRedirect | undefined;
  const artifact = await downloadAudioArtifact(client, "rec-mime", recordingsDir, null, false, (async (_input: unknown, init?: RequestInit) => {
    redirect = init?.redirect;
    return new Response("OPUS", { status: 200, headers: { "content-type": "application/octet-stream" } });
  }) as typeof fetch);
  assert.equal(redirect, "error");
  assert.equal(artifact?.contentType, "audio/opus");
  assert.equal(artifact?.extension, ".opus");
});

test("downloadAudioArtifact refuses an HTML error page served with HTTP 200", async () => {
  const recordingsDir = await mkdtemp(join(tmpdir(), "plaud-mirror-phase1-html-"));
  await mkdir(join(recordingsDir, "rec-html"), { recursive: true });
  await writeFile(join(recordingsDir, "rec-html", "audio.mp3"), "ORIGINAL_AUDIO");
  const client = {
    async resolveAudioDownload() {
      return { url: "https://storage.example.com/audio/rec.mp3", expectedBytes: null, mimeType: "audio/mpeg", objectType: "AUDIO" };
    },
  } as unknown as PlaudClient;

  await assert.rejects(
    () => downloadAudioArtifact(client, "rec-html", recordingsDir, null, false, async () => new Response("<html>denied</html>", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } })),
    /text\/html, not audio/,
  );
  assert.equal(await readFile(join(recordingsDir, "rec-html", "audio.mp3"), "utf8"), "ORIGINAL_AUDIO");
});

test("downloadAudioArtifact replaces a previous audio file stored in another format", async () => {
  const recordingsDir = await mkdtemp(join(tmpdir(), "plaud-mirror-phase1-format-"));
  await mkdir(join(recordingsDir, "rec-format"), { recursive: true });
  await writeFile(join(recordingsDir, "rec-format", "audio.ogg"), "OLD_FORMAT");
  await writeFile(join(recordingsDir, "rec-format", "metadata.json"), "{}");
  const client = {
    async resolveAudioDownload() {
      return { url: "https://storage.example.com/audio/rec.m4a", expectedBytes: 3, mimeType: "audio/mp4", objectType: "AUDIO" };
    },
  } as unknown as PlaudClient;

  await downloadAudioArtifact(client, "rec-format", recordingsDir, null, false, async () => new Response("NEW", { status: 200, headers: { "content-type": "audio/mp4" } }));
  assert.deepEqual((await readdir(join(recordingsDir, "rec-format"))).sort(), ["audio.m4a", "metadata.json"]);
});

test("concurrent downloads of one recording in different formats leave exactly one audio file", async () => {
  const recordingsDir = await mkdtemp(join(tmpdir(), "plaud-mirror-phase1-concurrent-"));
  const formats = [["https://storage.example.com/a.ogg", "audio/ogg"], ["https://storage.example.com/a.m4a", "audio/mp4"]];
  let call = 0;
  const client = {
    async resolveAudioDownload() {
      const [url, mimeType] = formats[call++ % 2]!;
      return { url, expectedBytes: 4, mimeType, objectType: "AUDIO" };
    },
  } as unknown as PlaudClient;
  const fetchImpl = (async (input: unknown) => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    return new Response("DATA", { status: 200, headers: { "content-type": String(input).endsWith(".ogg") ? "audio/ogg" : "audio/mp4" } });
  }) as typeof fetch;

  await Promise.all([
    downloadAudioArtifact(client, "rec-race", recordingsDir, null, false, fetchImpl),
    downloadAudioArtifact(client, "rec-race", recordingsDir, null, false, fetchImpl),
  ]);
  const audio = (await readdir(join(recordingsDir, "rec-race"))).filter((name) => name.startsWith("audio."));
  assert.equal(audio.length, 1);
});
