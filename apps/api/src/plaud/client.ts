import { randomUUID } from "node:crypto";

import {
  DeviceSchema,
  PlaudDeviceListResponseSchema,
  PlaudFileDetailDataSchema,
  PlaudListResponseSchema,
  PlaudUserResponseSchema,
  PlaudV4ContentUrlResponseSchema,
  PlaudV4FileDetailResponseSchema,
  PlaudV4RecordingsResponseSchema,
  PLAUD_ACCOUNT_MIGRATED_STATUS,
  type Device,
  type PlaudV4FileObject,
  type PlaudRawRecording,
  type PlaudFileDetailData,
  type PlaudListResponse,
  type PlaudTempUrlResponse,
  type PlaudUserResponse,
} from "@plaud-mirror/shared";

const DEFAULT_API_BASE = "https://api.plaud.ai";
const DEFAULT_WEB_ORIGIN = "https://web.plaud.ai";
const DEFAULT_BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

// Per-request ceiling for every Plaud API call (H3, v0.6.0). Without a
// signal, a hung connection leaves the sync run in 'running' forever and
// the anti-overlap guard then blocks every future sync. Matches the
// `PLAUD_MIRROR_REQUEST_TIMEOUT_MS` default in environment.ts.
export const DEFAULT_PLAUD_REQUEST_TIMEOUT_MS = 30_000;
export const MAX_LIST_EVERYTHING_PAGES = 100;
// Plaud 4.0 listing page size (the web app uses cursor pages); 200 keeps a
// ~1,000-recording account to five requests.
export const PLAUD_V4_PAGE_SIZE = 200;
// Audio objects in preference order: the original upload, then Plaud's
// transcoded copy. Objects with a zero size are not ready yet.
const PLAUD_V4_AUDIO_TYPES = ["AUDIO", "AUDIO_ORIGINAL", "AUDIO_TRANSCODED"] as const;
// Local ids: legacy Plaud ids (32 hex in production) never contain "_";
// Plaud 4.0 ids are `f_<id>` and stored verbatim. `of_<legacyId>` is how 4.0
// addresses a pre-migration recording. Anything else is rejected so the
// mapping stays a bijection.
const LEGACY_ID = /^[A-Za-z0-9-]{1,64}$/;
const V4_NATIVE_ID = /^f_[A-Za-z0-9-]{1,64}$/;
// Signed audio downloads must stay on Plaud's storage or API hosts over HTTPS.
export const DEFAULT_DOWNLOAD_HOST_SUFFIXES = [".amazonaws.com", ".plaud.ai"];

export interface PlaudAudioDownload {
  url: string;
  expectedBytes: number | null;
  mimeType: string | null;
  objectType: string;
}

export interface PlaudClientConfig {
  accessToken: string;
  apiBase?: string;
  fetchImpl?: typeof fetch;
  userAgent?: string;
  requestTimeoutMs?: number;
  signal?: AbortSignal;
  /** Allowed HTTPS host suffixes for signed audio downloads (tests override). */
  downloadHostSuffixes?: readonly string[];
}

export interface PlaudListOptions {
  skip?: number;
  limit?: number;
  sortBy?: "start_time" | "edit_time";
  isDesc?: boolean;
  isTrash?: 0 | 1 | 2;
}

interface PlaudResponseBundle {
  response: Response;
  payload: unknown;
  text: string;
}

/**
 * Map a mirror recording id to the Plaud 4.0 file id. Recordings created
 * before the 4.0 migration keep their legacy id locally; Plaud 4.0 addresses
 * them as `of_<legacyId>`. New 4.0 recordings (`f_...`) are stored verbatim.
 */
export function toPlaudV4FileId(recordingId: string): string {
  if (V4_NATIVE_ID.test(recordingId)) {
    return recordingId;
  }
  if (LEGACY_ID.test(recordingId)) {
    return `of_${recordingId}`;
  }
  throw new PlaudApiError("Refusing an unsafe recording id shape", 0, "");
}

/** Inverse of `toPlaudV4FileId`: the stable local id for a 4.0 file id. */
export function fromPlaudV4FileId(fileId: string): string {
  if (V4_NATIVE_ID.test(fileId)) {
    return fileId;
  }
  if (fileId.startsWith("of_") && LEGACY_ID.test(fileId.slice(3))) {
    return fileId.slice(3);
  }
  throw new PlaudApiError("Plaud returned an unsafe or unknown recording id shape", 200, "");
}

function assertAllowedDownloadUrl(candidate: string, hostSuffixes: readonly string[]): string {
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new PlaudApiError("Plaud returned an invalid audio download URL", 200, "");
  }
  const host = url.hostname.toLowerCase();
  const allowedHost = hostSuffixes.some((suffix) => host.endsWith(suffix) && host.length > suffix.length);
  if (url.protocol !== "https:" || !allowedHost || url.username || url.password || (url.port && url.port !== "443")) {
    throw new PlaudApiError(`Plaud audio download host ${host} is not an allowed storage host`, 200, "");
  }
  return url.toString();
}

export class PlaudAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlaudAuthError";
  }
}

export class PlaudApiError extends Error {
  public readonly status: number;
  public readonly bodySnippet: string;

  constructor(message: string, status: number, bodySnippet: string) {
    super(message);
    this.name = "PlaudApiError";
    this.status = status;
    this.bodySnippet = bodySnippet;
  }
}

/** Plaud answered a legacy endpoint for an account migrated to Plaud 4.0. */
export class PlaudAccountMigratedError extends PlaudApiError {
  constructor(path: string) {
    super(`Plaud ${path} is retired for this account (migrated to Plaud 4.0)`, 200, "");
    this.name = "PlaudAccountMigratedError";
  }
}

export class PlaudClient {
  private readonly accessToken: string;
  private readonly apiBase: string;
  private readonly deviceId: string;
  private readonly fetchImpl: typeof fetch;
  private readonly userAgent: string;
  private readonly requestTimeoutMs: number;
  private readonly externalSignal: AbortSignal | undefined;
  private preferredApiBase: string | null = null;
  private readonly downloadHostSuffixes: readonly string[];

  constructor(config: PlaudClientConfig) {
    this.accessToken = config.accessToken.trim();
    this.apiBase = normalizeApiBase(config.apiBase ?? DEFAULT_API_BASE) ?? DEFAULT_API_BASE;
    this.deviceId = randomUUID().replaceAll("-", "").slice(0, 16);
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.requestTimeoutMs = config.requestTimeoutMs ?? DEFAULT_PLAUD_REQUEST_TIMEOUT_MS;
    this.externalSignal = config.signal;
    this.userAgent = config.userAgent ?? DEFAULT_BROWSER_USER_AGENT;
    this.downloadHostSuffixes = config.downloadHostSuffixes ?? DEFAULT_DOWNLOAD_HOST_SUFFIXES;

    if (!this.accessToken) {
      throw new PlaudAuthError("PLAUD_MIRROR_ACCESS_TOKEN is empty");
    }
  }

  getResolvedApiBase(): string {
    return this.preferredApiBase ?? this.apiBase;
  }

  async getCurrentUser(): Promise<PlaudUserResponse> {
    return this.fetchJson("/user/me", PlaudUserResponseSchema);
  }

  async listRecordings(options: PlaudListOptions = {}): Promise<PlaudListResponse> {
    const query = new URLSearchParams({
      skip: String(options.skip ?? 0),
      limit: String(options.limit ?? 50),
      is_trash: String(options.isTrash ?? 2),
      sort_by: options.sortBy ?? "start_time",
      is_desc: String(options.isDesc ?? true),
    });

    return this.fetchJson(`/file/simple/web?${query.toString()}`, PlaudListResponseSchema);
  }

  // Full Plaud 4.0 listing by cursor. Returns every recording mapped onto the
  // legacy recording shape the sync pipeline uses, with the authoritative
  // total. Device serial and size are absent from the 4.0 listing; the file
  // detail fills them for recordings that are downloaded.
  async listEverything(
    pageSize = PLAUD_V4_PAGE_SIZE,
    maxPages = MAX_LIST_EVERYTHING_PAGES,
  ): Promise<{ recordings: PlaudRawRecording[]; total: number }> {
    if (!Number.isInteger(pageSize) || pageSize <= 0 || pageSize > 500) {
      throw new Error(`listEverything pageSize must be an integer between 1 and 500; received ${pageSize}`);
    }
    if (!Number.isInteger(maxPages) || maxPages <= 0) {
      throw new Error(`listEverything maxPages must be a positive integer; received ${maxPages}`);
    }
    const all: PlaudRawRecording[] = [];
    const seenIds = new Set<string>();
    const seenCursors = new Set<string>();
    let cursor: string | null = null;
    for (let pageNumber = 0; pageNumber < maxPages; pageNumber += 1) {
      const query = new URLSearchParams({
        page_size: String(pageSize),
        sort_by: "created",
        sort_order: "desc",
      });
      if (cursor) {
        query.set("cursor", cursor);
      }
      const page = await this.fetchJson(`/file-app/v4/recordings/all?${query.toString()}`, PlaudV4RecordingsResponseSchema);
      for (const item of page.data.items) {
        const id = fromPlaudV4FileId(item.file_id);
        if (seenIds.has(id)) {
          throw new Error(`Plaud 4.0 listing repeated recording ${id}; refusing an inconsistent inventory`);
        }
        seenIds.add(id);
        const startTime = Number(item.created_at_show_ms);
        const duration = Number(item.duration_ms ?? 0);
        all.push({
          id,
          filename: item.name ?? "",
          fullname: null,
          filesize: 0,
          file_md5: "",
          start_time: startTime,
          end_time: startTime + duration,
          duration,
          version: null,
          version_ms: item.version_ms === null || item.version_ms === undefined ? null : Number(item.version_ms),
          edit_time: Number(item.updated_at_show_ms ?? startTime),
          is_trash: false,
          is_trans: false,
          is_summary: false,
          serial_number: "",
          filetype: null,
          timezone: null,
          zonemins: null,
          scene: null,
          filetag_id_list: [],
          plaud_file_id: item.file_id,
        } as PlaudRawRecording);
      }
      // Plaud ends the listing with an empty (or null) cursor; an absent field
      // or an empty page that still points onward is an incoherent inventory.
      const next = page.data.next_cursor;
      if (next === undefined) {
        throw new Error("Plaud 4.0 listing omitted next_cursor; refusing a possibly partial inventory");
      }
      if (next === null || next === "") {
        return { recordings: all, total: all.length };
      }
      if (page.data.items.length === 0) {
        throw new Error("Plaud 4.0 listing returned an empty page with a continuation cursor");
      }
      if (seenCursors.has(next)) {
        throw new Error(`Plaud 4.0 pagination repeated a cursor; refusing an unbounded listing loop`);
      }
      seenCursors.add(next);
      cursor = next;
    }
    throw new Error(`Plaud pagination exceeded ${maxPages} pages (${all.length} recordings)`);
  }

  async listAllRecordings(
    pageSize = 100,
    totalLimit = 200,
  ): Promise<{ recordings: PlaudListResponse["data_file_list"]; totalAvailable: number }> {
    const recordings: PlaudListResponse["data_file_list"] = [];
    let totalAvailable = 0;
    let skip = 0;

    while (recordings.length < totalLimit) {
      const remaining = totalLimit - recordings.length;
      const page = await this.listRecordings({
        skip,
        limit: Math.min(pageSize, remaining),
      });

      // The first page reports how many recordings exist in the Plaud account
      // (irrespective of the page size or totalLimit we're using). Capture it
      // so callers can distinguish "how many we pulled" from "how many exist".
      if (skip === 0) {
        totalAvailable = Number(page.data_file_total) || 0;
      }

      if (page.data_file_list.length === 0) {
        break;
      }

      recordings.push(...page.data_file_list);

      if (page.data_file_list.length < Math.min(pageSize, remaining)) {
        break;
      }

      skip += page.data_file_list.length;
    }

    return { recordings, totalAvailable };
  }

  // Returns every hardware device bound to the account. The Plaud wire response
  // uses `sn`, `name`, `model`, `version_number`; we translate to the project's
  // domain type here so the service/store/UI only deal with `Device`. Devices
  // never seen before carry a fresh `lastSeenAt`; this is bumped on every
  // successful call so the store can distinguish "currently connected" from
  // "historical / retired".
  async listDevices(): Promise<Device[]> {
    const response = await this.fetchJson("/device/list", PlaudDeviceListResponseSchema);
    const now = new Date().toISOString();
    return response.data_devices
      .filter((raw) => typeof raw.sn === "string" && raw.sn.trim().length > 0)
      .map((raw) =>
        DeviceSchema.parse({
          serialNumber: raw.sn.trim(),
          displayName: (raw.name ?? "").trim(),
          model: (raw.model ?? "").trim(),
          firmwareVersion: typeof raw.version_number === "number" ? raw.version_number : null,
          lastSeenAt: now,
        }),
      );
  }

  /**
   * Plaud 4.0 file detail, expressed in the legacy detail shape the mirror
   * stores in metadata.json. `objects` keeps the 4.0 audio objects.
   */
  async getFileDetail(recordingId: string): Promise<PlaudFileDetailData> {
    const fileId = toPlaudV4FileId(recordingId);
    const response = await this.fetchJson(
      `/file-app/v4/files/detail/${encodeURIComponent(fileId)}`,
      PlaudV4FileDetailResponseSchema,
    );
    const meta = response.data.meta;
    if (meta.file_id !== fileId) {
      throw new PlaudApiError(`Plaud returned the detail of a different file for recording ${recordingId}`, 200, "");
    }
    return PlaudFileDetailDataSchema.parse({
      file_id: recordingId,
      file_name: "",
      duration: Number(meta.duration ?? 0),
      is_trash: false,
      start_time: Number(meta.start_time ?? 0),
      scene: null,
      serial_number: meta.serial_number ?? "",
      plaud_file_id: fileId,
      size_bytes: meta.size_bytes ?? null,
      timezone_iana: meta.timezone_iana ?? null,
      objects: response.data.objects.map((object) => ({
        object_type: object.object_type,
        mime_type: object.mime_type ?? null,
        object_size: object.object_size ?? null,
        content_id: object.content_id ?? null,
      })),
    });
  }

  /**
   * Resolve a signed download URL for the recording's audio from its 4.0
   * file detail: the original upload first, then Plaud's transcoded copy.
   * `opus` prefers the transcoded object when both are ready.
   */
  async resolveAudioDownload(recordingId: string, opus = false): Promise<PlaudAudioDownload> {
    const fileId = toPlaudV4FileId(recordingId);
    const detail = await this.fetchJson(
      `/file-app/v4/files/detail/${encodeURIComponent(fileId)}`,
      PlaudV4FileDetailResponseSchema,
    );
    if (detail.data.meta.file_id !== fileId) {
      throw new PlaudApiError(`Plaud returned the detail of a different file for recording ${recordingId}`, 200, "");
    }
    const order = opus ? [...PLAUD_V4_AUDIO_TYPES].reverse() : PLAUD_V4_AUDIO_TYPES;
    const candidates: PlaudV4FileObject[] = [];
    for (const type of order) {
      for (const object of detail.data.objects) {
        // A declared size of 0 means Plaud has not produced this object yet;
        // an absent size is unknown and the download is not size-checked.
        const declared = object.object_size === null || object.object_size === undefined ? null : Number(object.object_size);
        if (declared !== null && (!Number.isSafeInteger(declared) || declared < 0)) {
          throw new PlaudApiError(`Plaud declared an invalid audio size for recording ${recordingId}`, 200, "");
        }
        if (object.object_type === type && declared !== 0) {
          candidates.push(object);
        }
      }
    }
    for (const object of candidates) {
      let url = object.content_url ?? null;
      if (!url && object.content_id) {
        const resolved = await this.fetchJson("/file-app/v4/files/content/url", PlaudV4ContentUrlResponseSchema, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ content_ids: [object.content_id] }),
        });
        url = Object.hasOwn(resolved.data.url_map, object.content_id) ? resolved.data.url_map[object.content_id] ?? null : null;
      }
      if (url) {
        return {
          url: assertAllowedDownloadUrl(url, this.downloadHostSuffixes),
          expectedBytes: Number(object.object_size ?? 0) || null,
          mimeType: object.mime_type ?? null,
          objectType: object.object_type,
        };
      }
    }
    throw new PlaudApiError(`Plaud has no downloadable audio for recording ${recordingId} yet`, 200, "");
  }

  async getAudioTempUrl(recordingId: string, opus = false): Promise<string> {
    return (await this.resolveAudioDownload(recordingId, opus)).url;
  }

  async trashRecordings(recordingIds: string[]): Promise<void> {
    await this.mutateRecordings("/file/trash/", "POST", recordingIds);
  }

  async permanentlyDeleteRecordings(recordingIds: string[]): Promise<void> {
    await this.mutateRecordings("/file/", "DELETE", recordingIds);
  }

  private async fetchJson<T>(
    path: string,
    parser: { parse(input: unknown): T },
    options: RequestInit = {},
  ): Promise<T> {
    const initialBase = this.getResolvedApiBase();
    let bundle = await this.request(path, initialBase, options);

    const regionalApiBase = extractRegionalApiBase(bundle.payload);
    if (shouldRetryWithRegionalApi(bundle.payload, initialBase, regionalApiBase)) {
      this.preferredApiBase = regionalApiBase;
      bundle = await this.request(path, regionalApiBase!, options);
    }

    if (bundle.response.status === 401) {
      throw new PlaudAuthError("Plaud returned 401; the bearer token is invalid or expired");
    }

    // 4.0 file bodies carry signed storage URLs; never keep them in errors.
    const bodyForError = path.startsWith("/file-app/v4/files/") ? "" : snippet(bundle.text);

    if (!bundle.response.ok) {
      // Keep `message` GENERIC: it flows into auth.lastError / lastSync.error /
      // lastErrors, all exposed on the PUBLIC /api/health, so Plaud's raw
      // response body must not land there (PII / info-leak). The body is kept
      // in `bodySnippet` and surfaced only on the authenticated token-save
      // response by service.saveAccessToken (v0.7.4, reverting the v0.7.3 leak).
      throw new PlaudApiError(
        `Plaud ${options.method ?? "GET"} ${path} failed with HTTP ${bundle.response.status}`,
        bundle.response.status,
        bodyForError,
      );
    }

    if (bundle.payload === null) {
      throw new PlaudApiError(
        `Plaud ${options.method ?? "GET"} ${path} returned a non-JSON body`,
        bundle.response.status,
        bodyForError,
      );
    }

    // Fail closed on Plaud's application envelope: HTTP 200 with a non-zero
    // status is an error, never an empty result (2026-11-26: the legacy
    // listing answered status -1800907 and every sync reported 0 recordings).
    const applicationStatus = readApplicationStatus(bundle.payload);
    if (applicationStatus === PLAUD_ACCOUNT_MIGRATED_STATUS) {
      throw new PlaudAccountMigratedError(path.split("?")[0]!);
    }
    if (applicationStatus === null || applicationStatus !== 0) {
      throw new PlaudApiError(
        `Plaud ${options.method ?? "GET"} ${path.split("?")[0]} returned application status ${applicationStatus ?? "missing"}`,
        bundle.response.status,
        bodyForError,
      );
    }

    return parser.parse(bundle.payload);
  }

  private async mutateRecordings(
    path: string,
    method: "POST" | "DELETE",
    recordingIds: string[],
  ): Promise<void> {
    if (recordingIds.length === 0) {
      throw new Error("Recording IDs cannot be empty");
    }

    const options: RequestInit = {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(recordingIds),
    };
    const initialBase = this.getResolvedApiBase();
    let bundle = await this.request(path, initialBase, options);

    const regionalApiBase = extractRegionalApiBase(bundle.payload);
    if (shouldRetryWithRegionalApi(bundle.payload, initialBase, regionalApiBase)) {
      this.preferredApiBase = regionalApiBase;
      bundle = await this.request(path, regionalApiBase!, options);
    }

    if (bundle.response.status === 401) {
      throw new PlaudAuthError("Plaud returned 401; the bearer token is invalid or expired");
    }
    if (!bundle.response.ok) {
      throw new PlaudApiError(
        `Plaud ${method} ${path} failed with HTTP ${bundle.response.status}`,
        bundle.response.status,
        snippet(bundle.text),
      );
    }

    // These private mutation endpoints have only two recognized success
    // shapes: an empty body or Plaud's explicit { status: 0 } envelope. A 2xx
    // HTML page or an unknown JSON object must not authorize a tombstone.
    if (bundle.text.trim() === "") {
      return;
    }
    const applicationStatus = readApplicationStatus(bundle.payload);
    if (applicationStatus === 0) {
      return;
    }
    if (applicationStatus !== null) {
      throw new PlaudApiError(
        `Plaud ${method} ${path} returned application status ${applicationStatus}`,
        bundle.response.status,
        snippet(bundle.text),
      );
    }
    throw new PlaudApiError(
      `Plaud ${method} ${path} returned an unrecognized success response`,
      bundle.response.status,
      snippet(bundle.text),
    );
  }

  private async request(path: string, apiBase: string, options: RequestInit): Promise<PlaudResponseBundle> {
    try {
      // The signal covers the whole exchange: connection, headers, and the
      // body read below (fetch aborts in-flight body streams too).
      const timeoutSignal = AbortSignal.timeout(this.requestTimeoutMs);
      const signal = this.externalSignal
        ? AbortSignal.any([timeoutSignal, this.externalSignal])
        : timeoutSignal;
      const response = await this.fetchImpl(buildPlaudApiUrl(path, apiBase), {
        ...options,
        signal,
        headers: this.buildHeaders(options.headers),
      });
      const text = await response.text();

      return {
        response,
        payload: safeParseJson(text),
        text,
      };
    } catch (error) {
      if (this.externalSignal?.aborted) {
        throw this.externalSignal.reason;
      }
      if (isTimeoutLikeError(error)) {
        throw new PlaudApiError(
          `Plaud ${options.method ?? "GET"} ${path} timed out after ${this.requestTimeoutMs}ms`,
          0,
          "",
        );
      }
      throw error;
    }
  }

  private buildHeaders(input: HeadersInit | undefined): Record<string, string> {
    const headers = new Headers(input);

    headers.set("accept", "application/json, text/plain, */*");
    headers.set("accept-language", "en-US,en;q=0.9");
    headers.set("authorization", `Bearer ${this.accessToken}`);
    headers.set("user-agent", this.userAgent);
    headers.set("app-language", "en");
    headers.set("app-platform", "web");
    headers.set("edit-from", "web");
    // Plaud now accepts the same bearer from Plaud Web but rejects the old
    // app-origin/custom-UA server fingerprint with an HTML 403. Keep the
    // backend aligned with the browser context that minted the bearer.
    headers.set("origin", DEFAULT_WEB_ORIGIN);
    headers.set("referer", `${DEFAULT_WEB_ORIGIN}/`);
    headers.set("sec-fetch-dest", "empty");
    headers.set("sec-fetch-mode", "cors");
    headers.set("sec-fetch-site", "same-site");
    headers.set("x-request-id", randomUUID().replaceAll("-", "").slice(0, 10));
    headers.set("x-device-id", this.deviceId);
    headers.set("x-pld-tag", this.deviceId);

    return Object.fromEntries(headers.entries());
  }
}

export function buildPlaudApiUrl(path: string, apiBase: string): string {
  const normalizedBase = normalizeApiBase(apiBase) ?? DEFAULT_API_BASE;
  if (!path) {
    return normalizedBase;
  }

  return `${normalizedBase}${path.startsWith("/") ? path : `/${path}`}`;
}

function readApplicationStatus(payload: unknown): number | null {
  if (!payload || typeof payload !== "object" || !("status" in payload)) {
    return null;
  }
  const raw = (payload as { status?: unknown }).status;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw;
  }
  if (typeof raw === "string" && /^-?\d+$/.test(raw.trim())) {
    return Number(raw);
  }
  return null;
}

export function normalizeApiBase(candidate: string | null | undefined): string | null {
  if (!candidate) {
    return null;
  }

  const trimmed = candidate.trim();
  if (!trimmed) {
    return null;
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const url = new URL(withProtocol);
    // The bearer travels to this base: HTTPS on a Plaud host only.
    if (url.protocol !== "https:" || !url.hostname.endsWith(".plaud.ai") || url.username || url.password) {
      return null;
    }

    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
}

export function isRegionMismatchPayload(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") {
    return false;
  }

  const record = payload as Record<string, unknown>;
  if (Number(record.status) === -302) {
    return true;
  }

  const message = `${record.msg ?? record.message ?? ""}`.toLowerCase();
  return message.includes("region mismatch");
}

export function extractRegionalApiBase(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const nestedData = record.data;

  if (nestedData && typeof nestedData === "object") {
    const domains = (nestedData as Record<string, unknown>).domains;
    if (domains && typeof domains === "object") {
      return normalizeApiBase((domains as Record<string, unknown>).api as string | undefined);
    }
  }

  const domains = record.domains;
  if (domains && typeof domains === "object") {
    return normalizeApiBase((domains as Record<string, unknown>).api as string | undefined);
  }

  return null;
}

export function shouldRetryWithRegionalApi(
  payload: unknown,
  currentApiBase: string,
  regionalApiBase: string | null,
): boolean {
  if (!isRegionMismatchPayload(payload) || !regionalApiBase) {
    return false;
  }

  return normalizeApiBase(currentApiBase) !== normalizeApiBase(regionalApiBase);
}

export function extractTempUrl(response: PlaudTempUrlResponse, recordingId: string): string {
  const tempUrl = response.temp_url ?? response.data?.temp_url;
  if (!tempUrl) {
    throw new PlaudApiError(`Plaud returned no temp_url for recording ${recordingId}`, 200, "");
  }

  return tempUrl;
}

function isTimeoutLikeError(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

function safeParseJson(text: string): unknown {
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function snippet(text: string): string {
  return text.slice(0, 500);
}
