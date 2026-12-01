// Test-only adapter: serves Plaud 4.0 requests from legacy `/file/...`
// fixtures so the existing behavioural tests keep exercising the 4.0 client.
// Native 4.0 wire tests live in client.test.ts; this adapter is never used by
// runtime code.

function json(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
}

async function readJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    return await response.json() as Record<string, unknown>;
  } catch {
    return null;
  }
}

function toV4FileId(id: string): string {
  return id.startsWith("f_") || id.startsWith("of_") ? id : `of_${id}`;
}

export function adaptLegacyPlaudFixture(inner: typeof fetch): typeof fetch {
  return async (input, init) => {
    const url = new URL(String(input));
    const path = url.pathname;
    if (path === "/file-app/v4/recordings/all") {
      const size = Number(url.searchParams.get("page_size") ?? 200);
      const skip = Number(url.searchParams.get("cursor") || 0);
      const legacy = new URL(url);
      legacy.pathname = "/file/simple/web";
      legacy.search = new URLSearchParams({
        skip: String(skip), limit: String(size), is_trash: "2", sort_by: "start_time", is_desc: "true",
      }).toString();
      const response = await inner(legacy.toString(), init);
      const body = await readJson(response);
      if (!response.ok || !body || Number(body.status) !== 0) {
        return json(body, response.status);
      }
      const list = (body.data_file_list ?? []) as Array<Record<string, unknown>>;
      return json({
        status: 0,
        data: {
          items: list.map((item) => ({
            file_id: toV4FileId(String(item.id)),
            // 4.0 `name` is the display title (legacy `fullname`).
            name: item.fullname ?? item.filename ?? "",
            duration_ms: item.duration ?? 0,
            created_at_show_ms: item.start_time,
            updated_at_show_ms: item.edit_time ?? item.start_time,
            version_ms: item.version_ms ?? null,
            status: 1,
          })),
          next_cursor: list.length === size ? String(skip + size) : "",
        },
      });
    }
    if (path.startsWith("/file-app/v4/files/detail/")) {
      const fileId = decodeURIComponent(path.slice("/file-app/v4/files/detail/".length));
      const legacyId = fileId.startsWith("of_") ? fileId.slice(3) : fileId;
      const detailUrl = new URL(url);
      detailUrl.pathname = `/file/detail/${legacyId}`;
      detailUrl.search = "";
      const response = await inner(detailUrl.toString(), init);
      const body = await readJson(response);
      if (!response.ok || !body || Number(body.status) !== 0) {
        return json(body, response.status);
      }
      const detail = (body.data ?? {}) as Record<string, unknown>;
      const tempUrl = new URL(url);
      tempUrl.pathname = `/file/temp-url/${legacyId}`;
      tempUrl.search = "";
      let contentUrl: string | null = null;
      try {
        const tempResponse = await inner(tempUrl.toString(), init);
        const tempBody = await readJson(tempResponse);
        if (tempResponse.ok && tempBody && Number(tempBody.status) === 0) {
          const data = (tempBody.data ?? {}) as Record<string, unknown>;
          contentUrl = (tempBody.temp_url ?? data.temp_url ?? null) as string | null;
        }
      } catch {
        contentUrl = null;
      }
      return json({
        status: 0,
        data: {
          meta: {
            file_id: fileId,
            duration: detail.duration ?? 0,
            start_time: detail.start_time ?? 0,
            serial_number: detail.serial_number ?? "",
          },
          objects: contentUrl ? [{ object_type: "AUDIO", content_url: contentUrl }] : [],
        },
      });
    }
    return inner(input, init);
  };
}
