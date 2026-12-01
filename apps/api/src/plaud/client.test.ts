import test from "node:test";
import assert from "node:assert/strict";

import {
  PlaudApiError,
  PlaudAuthError,
  PlaudClient,
  buildPlaudApiUrl,
  extractTempUrl,
  extractRegionalApiBase,
  isRegionMismatchPayload,
  normalizeApiBase,
  shouldRetryWithRegionalApi,
} from "./client.js";

function createJsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json",
    },
  });
}

function remoteRecording(id: string) {
  return {
    id,
    filename: `${id}.mp3`,
    filesize: 100,
    start_time: 1713780000000,
    end_time: 1713780300000,
    duration: 100,
    edit_time: 1713780310000,
    is_trash: false,
    is_trans: true,
    is_summary: false,
    serial_number: "PLAUD-1",
  };
}

test("normalizeApiBase only accepts plaud hosts", () => {
  assert.equal(normalizeApiBase("api.plaud.ai"), "https://api.plaud.ai");
  assert.equal(normalizeApiBase("https://api-apne1.plaud.ai/"), "https://api-apne1.plaud.ai");
  assert.equal(normalizeApiBase("https://example.com"), null);
});

test("region mismatch helpers detect alternate api hosts", () => {
  const payload = {
    status: -302,
    msg: "user region mismatch",
    data: {
      domains: {
        api: "https://api-apne1.plaud.ai",
      },
    },
  };

  assert.equal(isRegionMismatchPayload(payload), true);
  assert.equal(extractRegionalApiBase(payload), "https://api-apne1.plaud.ai");
  assert.equal(
    shouldRetryWithRegionalApi(payload, "https://api.plaud.ai", "https://api-apne1.plaud.ai"),
    true,
  );
});

test("buildPlaudApiUrl keeps slash handling stable", () => {
  assert.equal(
    buildPlaudApiUrl("/file/simple/web", "https://api.plaud.ai"),
    "https://api.plaud.ai/file/simple/web",
  );
  assert.equal(
    buildPlaudApiUrl("file/simple/web", "https://api.plaud.ai"),
    "https://api.plaud.ai/file/simple/web",
  );
});

test("PlaudClient sends Plaud Web browser-aligned headers", async () => {
  const capturedHeaders: Headers[] = [];
  const client = new PlaudClient({
    accessToken: "token-value",
    fetchImpl: async (_input, init) => {
      capturedHeaders.push(new Headers(init?.headers));
      return createJsonResponse({
        status: 0,
        data: {
          uid: "user-1",
          email: "operator@example.com",
        },
      });
    },
  });

  await client.getCurrentUser();

  const headers = capturedHeaders[0];
  assert.ok(headers);
  assert.equal(headers.get("authorization"), "Bearer token-value");
  assert.equal(headers.get("origin"), "https://web.plaud.ai");
  assert.equal(headers.get("referer"), "https://web.plaud.ai/");
  assert.match(headers.get("user-agent") ?? "", /^Mozilla\/5\.0 .*Chrome\//);
  assert.equal(headers.get("sec-fetch-dest"), "empty");
  assert.equal(headers.get("sec-fetch-mode"), "cors");
  assert.equal(headers.get("sec-fetch-site"), "same-site");
});

function v4Item(fileId: string, createdAt = 1713780000000) {
  return {
    file_id: fileId,
    name: `${fileId} title`,
    duration_ms: 1000,
    created_at_show_ms: createdAt,
    updated_at_show_ms: createdAt + 10,
    version_ms: createdAt + 10,
    status: 1,
  };
}

function v4Page(items: unknown[], nextCursor = "") {
  return { status: 0, data: { items, next_cursor: nextCursor } };
}

test("listEverything follows Plaud 4.0 cursors and keeps legacy ids for of_ files", async () => {
  const calls: string[] = [];
  const responses = [
    createJsonResponse(v4Page([v4Item("f_0new1"), v4Item("of_legacy1")], "c2")),
    createJsonResponse(v4Page([v4Item("of_legacy2")], "")),
  ];
  const client = new PlaudClient({
    accessToken: "token",
    fetchImpl: async (input) => {
      calls.push(String(input));
      const next = responses.shift();
      if (!next) {
        throw new Error("unexpected extra fetch");
      }
      return next;
    },
  });

  const { recordings, total } = await client.listEverything(2);
  assert.equal(total, 3);
  assert.deepEqual(recordings.map((recording) => recording.id), ["f_0new1", "legacy1", "legacy2"]);
  assert.equal(recordings[0]?.filename, "f_0new1 title");
  assert.equal(recordings[0]?.start_time, 1713780000000);
  assert.equal(recordings[0]?.duration, 1000);
  assert.equal(calls.length, 2);
  assert.ok(calls[0]?.includes("/file-app/v4/recordings/all?page_size=2"));
  assert.ok(!calls[0]?.includes("cursor="));
  assert.ok(calls[1]?.includes("cursor=c2"));
});

test("listEverything rejects a repeated cursor instead of looping forever", async () => {
  const client = new PlaudClient({
    accessToken: "token",
    fetchImpl: async () => createJsonResponse(v4Page([v4Item(`f_${Math.random().toString(36).slice(2)}`)], "same")),
  });

  await assert.rejects(() => client.listEverything(1), /repeated a cursor/);
});

test("listEverything rejects a recording repeated across pages", async () => {
  let page = 0;
  const client = new PlaudClient({
    accessToken: "token",
    fetchImpl: async () => createJsonResponse(v4Page([v4Item("of_dup")], `c${++page}`)),
  });

  await assert.rejects(() => client.listEverything(1), /repeated recording dup/);
});

test("listEverything enforces a configurable page ceiling", async () => {
  let page = 0;
  const client = new PlaudClient({
    accessToken: "token",
    fetchImpl: async () => {
      page += 1;
      return createJsonResponse(v4Page([v4Item(`f_${page}`)], `c${page}`));
    },
  });

  await assert.rejects(() => client.listEverything(1, 2), /exceeded 2 pages \(2 recordings\)/);
});

test("listEverything fails when the 4.0 listing lacks its item list", async () => {
  const client = new PlaudClient({
    accessToken: "token",
    fetchImpl: async () => createJsonResponse({ status: 0, data: {} }),
  });

  await assert.rejects(() => client.listEverything());
});

test("a migrated-account envelope is an error, never an empty listing", async () => {
  const client = new PlaudClient({
    accessToken: "token",
    fetchImpl: async () => createJsonResponse({ status: -1800907, msg: "Account migrated to 4.0. Please update and reinitialize." }),
  });

  await assert.rejects(() => client.listEverything(), (error: Error) => error.name === "PlaudAccountMigratedError");
  await assert.rejects(() => client.listRecordings(), (error: Error) => error.name === "PlaudAccountMigratedError");
});

test("any non-zero or missing application status fails the request", async () => {
  for (const payload of [{ status: -1, msg: "nope" }, { status: "7" }, { data: { items: [] } }]) {
    const client = new PlaudClient({ accessToken: "token", fetchImpl: async () => createJsonResponse(payload) });
    await assert.rejects(() => client.listEverything(), PlaudApiError);
  }
});

test("listEverything refuses an unsafe file id shape", async () => {
  const client = new PlaudClient({
    accessToken: "token",
    fetchImpl: async () => createJsonResponse(v4Page([v4Item("of_../escape")])),
  });

  await assert.rejects(() => client.listEverything(), /unknown recording id shape/);
});

function v4Detail(objects: unknown[], fileId = "of_legacy1") {
  return {
    status: 0,
    data: {
      meta: { file_id: fileId, duration: 4000, start_time: 1713780000000, serial_number: "PLAUD-1", size_bytes: 99 },
      objects,
    },
  };
}

test("resolveAudioDownload prefers the ready original audio and reports its size", async () => {
  const calls: string[] = [];
  const client = new PlaudClient({
    accessToken: "token",
    downloadHostSuffixes: [".example"],
    fetchImpl: async (input) => {
      calls.push(String(input));
      return createJsonResponse(v4Detail([
        { object_type: "AUDIO_TRANSCODED", content_url: "https://s3.example/t.opus", object_size: 50, mime_type: "audio/opus" },
        { object_type: "AUDIO", content_url: "https://s3.example/o.mp3", object_size: 99, mime_type: "audio/mpeg" },
      ]));
    },
  });

  const download = await client.resolveAudioDownload("legacy1");
  assert.equal(download.url, "https://s3.example/o.mp3");
  assert.equal(download.expectedBytes, 99);
  assert.equal(download.mimeType, "audio/mpeg");
  assert.ok(calls[0]?.endsWith("/file-app/v4/files/detail/of_legacy1"));
});

test("resolveAudioDownload skips an unready original and resolves the transcoded copy by content id", async () => {
  const calls: Array<{ url: string; body: string }> = [];
  const client = new PlaudClient({
    accessToken: "token",
    downloadHostSuffixes: [".example"],
    fetchImpl: async (input, init) => {
      calls.push({ url: String(input), body: String(init?.body ?? "") });
      if (String(input).includes("/files/detail/")) {
        return createJsonResponse(v4Detail([
          { object_type: "AUDIO", content_id: "c-orig", object_size: 0 },
          { object_type: "AUDIO_TRANSCODED", content_id: "c-trans", object_size: 42 },
        ], "f_0abc"));
      }
      return createJsonResponse({ status: 0, data: { url_map: { "c-trans": "https://s3.example/t.opus" } } });
    },
  });

  const download = await client.resolveAudioDownload("f_0abc");
  assert.equal(download.url, "https://s3.example/t.opus");
  assert.equal(download.expectedBytes, 42);
  assert.ok(calls[0]?.url.endsWith("/file-app/v4/files/detail/f_0abc"));
  assert.ok(calls[1]?.url.endsWith("/file-app/v4/files/content/url"));
  assert.deepEqual(JSON.parse(calls[1]!.body), { content_ids: ["c-trans"] });
});

test("resolveAudioDownload fails when no audio object is ready", async () => {
  const client = new PlaudClient({
    accessToken: "token",
    fetchImpl: async () => createJsonResponse(v4Detail([{ object_type: "AUDIO", object_size: 0 }, { object_type: "TRANSCRIPT", object_size: 5 }])),
  });

  await assert.rejects(() => client.resolveAudioDownload("legacy1"), /no downloadable audio/);
});

test("getFileDetail maps the 4.0 detail onto the stored detail shape", async () => {
  const client = new PlaudClient({
    accessToken: "token",
    fetchImpl: async () => createJsonResponse(v4Detail([{ object_type: "AUDIO", object_size: 99, content_id: "c1" }])),
  });

  const detail = await client.getFileDetail("legacy1");
  assert.equal(detail.file_id, "legacy1");
  assert.equal(detail.duration, 4000);
  assert.equal(detail.serial_number, "PLAUD-1");
  assert.equal(detail.is_trash, false);
});

test("PlaudClient retries with a regional host when Plaud requests it", async () => {
  const calls: string[] = [];
  const responses = [
    createJsonResponse({
      status: -302,
      msg: "user region mismatch",
      data: {
        domains: {
          api: "https://api-apne1.plaud.ai",
        },
      },
    }),
    createJsonResponse({
      status: 0,
      data_file_total: 1,
      data_file_list: [
        {
          id: "rec-1",
          filename: "Weekly sync",
          filesize: 2048,
          start_time: 1713780000000,
          end_time: 1713780300000,
          duration: 300000,
          edit_time: 1713780310000,
          is_trash: false,
          is_trans: true,
          is_summary: false,
          serial_number: "PLAUD-1",
        },
      ],
    }),
  ];

  const client = new PlaudClient({
    accessToken: "token-value",
    fetchImpl: async (input) => {
      calls.push(String(input));
      const next = responses.shift();
      if (!next) {
        throw new Error("unexpected extra fetch call");
      }
      return next;
    },
  });

  const response = await client.listRecordings({ limit: 1 });

  assert.equal(response.data_file_list.length, 1);
  assert.equal(calls[0], "https://api.plaud.ai/file/simple/web?skip=0&limit=1&is_trash=2&sort_by=start_time&is_desc=true");
  assert.equal(calls[1], "https://api-apne1.plaud.ai/file/simple/web?skip=0&limit=1&is_trash=2&sort_by=start_time&is_desc=true");
  assert.equal(client.getResolvedApiBase(), "https://api-apne1.plaud.ai");
});

test("PlaudClient throws PlaudAuthError on 401", async () => {
  const client = new PlaudClient({
    accessToken: "token-value",
    fetchImpl: async () => createJsonResponse({ status: 401, msg: "expired" }, 401),
  });

  await assert.rejects(
    () => client.getCurrentUser(),
    (error: unknown) => error instanceof PlaudAuthError && error.message.includes("401"),
  );
});

test("PlaudClient throws PlaudApiError on non-JSON success body", async () => {
  const client = new PlaudClient({
    accessToken: "token-value",
    fetchImpl: async () => new Response("not-json", { status: 200 }),
  });

  await assert.rejects(
    () => client.getCurrentUser(),
    (error: unknown) => error instanceof PlaudApiError && error.message.includes("non-JSON"),
  );
});

test("PlaudClient sends trash then permanent-delete mutations with JSON id arrays", async () => {
  const calls: Array<{ url: string; method: string; body: string; contentType: string | null }> = [];
  const client = new PlaudClient({
    accessToken: "token-value",
    fetchImpl: async (input, init) => {
      calls.push({
        url: String(input),
        method: init?.method ?? "GET",
        body: String(init?.body ?? ""),
        contentType: new Headers(init?.headers).get("content-type"),
      });
      return new Response(null, { status: 204 });
    },
  });

  await client.trashRecordings(["rec-delete"]);
  await client.permanentlyDeleteRecordings(["rec-delete"]);

  assert.deepEqual(calls, [
    {
      url: "https://api.plaud.ai/file/trash/",
      method: "POST",
      body: '["rec-delete"]',
      contentType: "application/json",
    },
    {
      url: "https://api.plaud.ai/file/",
      method: "DELETE",
      body: '["rec-delete"]',
      contentType: "application/json",
    },
  ]);
});

test("PlaudClient rejects an explicit failed application status from a mutation", async () => {
  const client = new PlaudClient({
    accessToken: "token-value",
    fetchImpl: async () => createJsonResponse({ status: 7, msg: "failed" }),
  });

  await assert.rejects(
    () => client.trashRecordings(["rec-delete"]),
    (error: unknown) => error instanceof PlaudApiError && error.message.includes("application status 7"),
  );
});

test("PlaudClient accepts an explicit successful mutation envelope", async () => {
  const client = new PlaudClient({
    accessToken: "token-value",
    fetchImpl: async () => createJsonResponse({ status: 0, msg: "success" }),
  });

  await client.trashRecordings(["rec-delete"]);
});

test("PlaudClient rejects 2xx HTML and unknown JSON mutation responses", async () => {
  for (const response of [
    new Response("<html>not deleted</html>", { status: 200 }),
    createJsonResponse({ msg: "failed" }),
  ]) {
    const client = new PlaudClient({
      accessToken: "token-value",
      fetchImpl: async () => response.clone(),
    });

    await assert.rejects(
      () => client.permanentlyDeleteRecordings(["rec-delete"]),
      (error: unknown) => error instanceof PlaudApiError
        && error.message.includes("unrecognized success response"),
    );
  }
});

test("listDevices translates Plaud wire fields to the domain Device type", async () => {
  const fetchImpl = (async () => {
    return createJsonResponse({
      status: 0,
      msg: "success",
      data_devices: [
        {
          sn: "PLAUD-ABC123",
          name: "Office recorder",
          model: "888",
          version_number: 131339,
        },
        {
          sn: "PLAUD-DEF456",
          name: "",
          model: "888",
          version_number: 131339,
        },
        {
          // Defensive: wire may omit name/model/version on new/edge devices.
          sn: "PLAUD-GHI789",
        },
      ],
    });
  }) as unknown as typeof fetch;

  const client = new PlaudClient({
    accessToken: "token",
    fetchImpl,
  });

  const devices = await client.listDevices();

  assert.equal(devices.length, 3);
  assert.equal(devices[0]?.serialNumber, "PLAUD-ABC123");
  assert.equal(devices[0]?.displayName, "Office recorder");
  assert.equal(devices[0]?.model, "888");
  assert.equal(devices[0]?.firmwareVersion, 131339);
  assert.equal(typeof devices[0]?.lastSeenAt, "string");

  // Missing display name is normalized to "" (not null/undefined) so the UI
  // can string-concat without optional chaining.
  assert.equal(devices[1]?.displayName, "");

  // Fully minimal device still parses with safe defaults.
  assert.equal(devices[2]?.serialNumber, "PLAUD-GHI789");
  assert.equal(devices[2]?.displayName, "");
  assert.equal(devices[2]?.model, "");
  assert.equal(devices[2]?.firmwareVersion, null);
});

test("listDevices skips entries with an empty serial number", async () => {
  const fetchImpl = (async () => {
    return createJsonResponse({
      status: 0,
      data_devices: [
        { sn: "", name: "broken", model: "888" },
        { sn: "PLAUD-VALID", name: "good", model: "888" },
      ],
    });
  }) as unknown as typeof fetch;

  const client = new PlaudClient({
    accessToken: "token",
    fetchImpl,
  });

  const devices = await client.listDevices();
  assert.equal(devices.length, 1);
  assert.equal(devices[0]?.serialNumber, "PLAUD-VALID");
});

test("extractTempUrl accepts nested data.temp_url and rejects missing temp urls", () => {
  assert.equal(
    extractTempUrl({
      status: 0,
      data: {
        temp_url: "https://storage.example.com/audio.m4a",
      },
    }, "rec-1"),
    "https://storage.example.com/audio.m4a",
  );

  assert.throws(
    () => extractTempUrl({ status: 0 }, "rec-1"),
    (error: unknown) => error instanceof PlaudApiError && error.message.includes("no temp_url"),
  );
});

test("PlaudClient aborts a hung request after requestTimeoutMs", async () => {
  // Node 20 implements AbortSignal.timeout with an unref'ed timer. Keep one
  // ordinary handle alive so node:test does not cancel this intentionally
  // pending mock before the abort event can fire.
  const keepAlive = setTimeout(() => undefined, 250);
  const client = new PlaudClient({
    accessToken: "token-value",
    requestTimeoutMs: 25,
    // A fetch that never resolves on its own — it only settles when the
    // abort signal fires, which is exactly what a hung connection looks
    // like to the caller.
    fetchImpl: ((_input: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      })) as typeof fetch,
  });

  try {
    await assert.rejects(
      client.getCurrentUser(),
      (error: unknown) =>
        error instanceof PlaudApiError && error.message.includes("timed out after 25ms"),
    );
  } finally {
    clearTimeout(keepAlive);
  }
});

test("the 4.0 id mapping is a bijection and rejects ambiguous or unknown shapes", async () => {
  for (const fileId of ["of_f_0abc", "of_of_x", "x_123", "f_", "of_", "of_a_b"]) {
    const client = new PlaudClient({ accessToken: "token", fetchImpl: async () => createJsonResponse(v4Page([v4Item(fileId)])) });
    await assert.rejects(() => client.listEverything(), /unknown recording id shape/, fileId);
  }
  const client = new PlaudClient({ accessToken: "token", fetchImpl: async () => createJsonResponse(v4Detail([], "of_x")) });
  await assert.rejects(() => client.getFileDetail("of_x"), /unsafe recording id/);
});

test("an omitted cursor or an empty page pointing onward fails the listing", async () => {
  const omitted = new PlaudClient({
    accessToken: "token",
    fetchImpl: async () => createJsonResponse({ status: 0, data: { items: [v4Item("f_1")] } }),
  });
  await assert.rejects(() => omitted.listEverything(), /omitted next_cursor/);

  const empty = new PlaudClient({
    accessToken: "token",
    fetchImpl: async () => createJsonResponse(v4Page([], "more")),
  });
  await assert.rejects(() => empty.listEverything(), /empty page with a continuation cursor/);

  const terminalNull = new PlaudClient({
    accessToken: "token",
    fetchImpl: async () => createJsonResponse({ status: 0, data: { items: [v4Item("f_1")], next_cursor: null } }),
  });
  assert.equal((await terminalNull.listEverything()).total, 1);
});

test("a detail for a different file is refused for metadata and audio", async () => {
  const client = new PlaudClient({
    accessToken: "token",
    downloadHostSuffixes: [".example"],
    fetchImpl: async () => createJsonResponse(v4Detail([{ object_type: "AUDIO", content_url: "https://s3.example/o.mp3", object_size: 9 }], "of_legacy1")),
  });

  await assert.rejects(() => client.resolveAudioDownload("f_0abc"), /different file/);
  await assert.rejects(() => client.getFileDetail("f_0abc"), /different file/);
});

test("signed download URLs must be HTTPS on an allowed storage host", async () => {
  for (const url of ["http://bucket.s3.amazonaws.com/a.mp3", "https://evil.example.net/a.mp3", "https://169.254.169.254/latest"]) {
    const client = new PlaudClient({
      accessToken: "token",
      fetchImpl: async () => createJsonResponse(v4Detail([{ object_type: "AUDIO", content_url: url, object_size: 9 }])),
    });
    await assert.rejects(() => client.resolveAudioDownload("legacy1"), /not an allowed storage host/, url);
  }
  const allowed = new PlaudClient({
    accessToken: "token",
    fetchImpl: async () => createJsonResponse(v4Detail([{ object_type: "AUDIO", content_url: "https://euc1-prod-plaud-content-storage.s3-accelerate.amazonaws.com/a.mp3", object_size: 9 }])),
  });
  assert.match((await allowed.resolveAudioDownload("legacy1")).url, /amazonaws\.com/);
});

test("errors from 4.0 file endpoints never retain the response body", async () => {
  const client = new PlaudClient({
    accessToken: "token",
    fetchImpl: async () => createJsonResponse({ status: 9, data: { url_map: { c: "https://signed.example/secret" } } }),
  });
  await assert.rejects(
    () => client.resolveAudioDownload("legacy1"),
    (error: PlaudApiError) => error instanceof PlaudApiError && error.bodySnippet === "",
  );
});

test("HTTP errors and non-JSON bodies from 4.0 file endpoints are redacted too", async () => {
  for (const response of [
    new Response(JSON.stringify({ url: "https://signed.example/secret" }), { status: 403 }),
    new Response("<html>https://signed.example/secret</html>", { status: 200 }),
  ]) {
    const client = new PlaudClient({ accessToken: "token", fetchImpl: async () => response });
    await assert.rejects(
      () => client.resolveAudioDownload("legacy1"),
      (error: PlaudApiError) => error instanceof PlaudApiError && error.bodySnippet === "" && !error.message.includes("signed"),
    );
  }
});

test("an invalid declared audio size is refused", async () => {
  const client = new PlaudClient({
    accessToken: "token",
    downloadHostSuffixes: [".example"],
    fetchImpl: async () => createJsonResponse(v4Detail([{ object_type: "AUDIO", content_url: "https://s3.example/o.mp3", object_size: -5 }])),
  });
  await assert.rejects(() => client.resolveAudioDownload("legacy1"), /invalid audio size/);
});

test("download URLs with credentials, odd ports or a bare suffix host are refused", async () => {
  for (const url of ["https://user:pw@bucket.s3.amazonaws.com/a", "https://bucket.s3.amazonaws.com:8443/a", "https://.amazonaws.com/a"]) {
    const client = new PlaudClient({
      accessToken: "token",
      fetchImpl: async () => createJsonResponse(v4Detail([{ object_type: "AUDIO", content_url: url, object_size: 9 }])),
    });
    await assert.rejects(() => client.resolveAudioDownload("legacy1"), PlaudApiError, url);
  }
});

test("a null url_map entry falls through to the next ready audio object", async () => {
  const client = new PlaudClient({
    accessToken: "token",
    downloadHostSuffixes: [".example"],
    fetchImpl: async (input, init) => {
      if (String(input).includes("/files/detail/")) {
        return createJsonResponse(v4Detail([
          { object_type: "AUDIO", content_id: "c-orig", object_size: 9 },
          { object_type: "AUDIO_TRANSCODED", content_id: "c-trans", object_size: 4 },
        ]));
      }
      const ids = JSON.parse(String(init?.body)).content_ids as string[];
      return createJsonResponse({ status: 0, data: { url_map: ids[0] === "c-orig" ? { "c-orig": null } : { "c-trans": "https://s3.example/t.opus" } } });
    },
  });
  assert.equal((await client.resolveAudioDownload("legacy1")).url, "https://s3.example/t.opus");
});

test("a regional API base must be HTTPS on a Plaud host", () => {
  assert.equal(normalizeApiBase("http://api-euc1.plaud.ai"), null);
  assert.equal(normalizeApiBase("https://user:pw@api-euc1.plaud.ai"), null);
  assert.equal(normalizeApiBase("api-euc1.plaud.ai"), "https://api-euc1.plaud.ai");
  assert.equal(normalizeApiBase("https://api-euc1.plaud.ai/x"), "https://api-euc1.plaud.ai");
});
