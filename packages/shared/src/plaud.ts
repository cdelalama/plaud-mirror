import { z } from "zod";

const numericValueSchema = z.union([
  z.number(),
  z.string().trim().regex(/^-?\d+(\.\d+)?$/).transform(Number),
]);

const booleanValueSchema = z.union([
  z.boolean(),
  z.number().transform((value) => value !== 0),
  z.string().trim().transform((value) => {
    const normalized = value.toLowerCase();
    return normalized === "1" || normalized === "true" || normalized === "yes";
  }),
]);

export const PlaudRawRecordingSchema = z.object({
  id: z.string(),
  filename: z.string().catch(""),
  fullname: z.string().optional().nullable(),
  filesize: numericValueSchema.catch(0),
  file_md5: z.string().optional().catch(""),
  start_time: numericValueSchema,
  end_time: numericValueSchema.catch(0),
  duration: numericValueSchema.catch(0),
  version: numericValueSchema.optional().nullable(),
  version_ms: numericValueSchema.optional().nullable(),
  edit_time: numericValueSchema.catch(0),
  is_trash: booleanValueSchema.catch(false),
  is_trans: booleanValueSchema.catch(false),
  is_summary: booleanValueSchema.catch(false),
  serial_number: z.string().catch(""),
  filetype: z.string().optional().nullable(),
  timezone: numericValueSchema.optional().nullable(),
  zonemins: numericValueSchema.optional().nullable(),
  scene: numericValueSchema.optional().nullable(),
  filetag_id_list: z.array(z.string()).optional().catch([]),
  is_markmemo: booleanValueSchema.optional().nullable(),
  wait_pull: numericValueSchema.optional().nullable(),
}).passthrough();

export const PlaudListResponseSchema = z.object({
  status: numericValueSchema,
  msg: z.string().optional().catch(""),
  request_id: z.string().optional(),
  data_file_total: numericValueSchema.catch(0),
  data_file_list: z.array(PlaudRawRecordingSchema).catch([]),
}).passthrough();

export const PlaudContentListItemSchema = z.object({
  data_id: z.string().optional().catch(""),
  data_type: z.string().optional().catch(""),
  task_status: numericValueSchema.optional().nullable(),
  err_code: z.string().optional().catch(""),
  err_msg: z.string().optional().catch(""),
  data_title: z.string().optional().catch(""),
  data_tab_name: z.string().optional().catch(""),
  data_link: z.string().optional().catch(""),
}).passthrough();

export const PlaudFileDetailDataSchema = z.object({
  file_id: z.string(),
  file_name: z.string().catch(""),
  file_version: numericValueSchema.optional().nullable(),
  duration: numericValueSchema.catch(0),
  is_trash: booleanValueSchema.catch(false),
  start_time: numericValueSchema.catch(0),
  scene: numericValueSchema.optional().nullable(),
  serial_number: z.string().catch(""),
  session_id: numericValueSchema.optional().nullable(),
  filetag_id_list: z.array(z.string()).optional().catch([]),
  content_list: z.array(PlaudContentListItemSchema).optional().catch([]),
}).passthrough();

export const PlaudFileDetailResponseSchema = z.object({
  status: numericValueSchema,
  msg: z.string().optional().catch(""),
  request_id: z.string().optional(),
  data: PlaudFileDetailDataSchema,
}).passthrough();

export const PlaudUserResponseSchema = z.object({
  status: numericValueSchema,
  msg: z.string().optional().catch(""),
  request_id: z.string().optional(),
  data: z.record(z.string(), z.unknown()).optional().catch({}),
}).passthrough();

// Wire schema for a single entry returned by `GET /device/list`. Field names
// follow Plaud's server response exactly; the Zod transform in the client maps
// them to the repo's domain type (`Device`) so downstream code only sees
// camelCase identifiers and never imports snake_case wire concerns.
export const PlaudRawDeviceSchema = z.object({
  sn: z.string(),
  name: z.string().optional().catch(""),
  model: z.string().optional().catch(""),
  version_number: numericValueSchema.optional().nullable(),
}).passthrough();

export const PlaudDeviceListResponseSchema = z.object({
  status: numericValueSchema,
  msg: z.string().optional().catch(""),
  request_id: z.string().optional(),
  data_devices: z.array(PlaudRawDeviceSchema).catch([]),
}).passthrough();

export const PlaudTempUrlResponseSchema = z.object({
  status: numericValueSchema,
  msg: z.string().optional().catch(""),
  request_id: z.string().optional(),
  temp_url: z.string().optional(),
  data: z.object({
    temp_url: z.string().optional(),
    domains: z.object({
      api: z.string().optional(),
    }).partial().optional(),
  }).partial().optional(),
}).passthrough();

export type PlaudRawRecording = z.infer<typeof PlaudRawRecordingSchema>;
export type PlaudListResponse = z.infer<typeof PlaudListResponseSchema>;
export type PlaudFileDetailData = z.infer<typeof PlaudFileDetailDataSchema>;
export type PlaudFileDetailResponse = z.infer<typeof PlaudFileDetailResponseSchema>;
export type PlaudUserResponse = z.infer<typeof PlaudUserResponseSchema>;
export type PlaudTempUrlResponse = z.infer<typeof PlaudTempUrlResponseSchema>;
export type PlaudRawDevice = z.infer<typeof PlaudRawDeviceSchema>;
export type PlaudDeviceListResponse = z.infer<typeof PlaudDeviceListResponseSchema>;

// --- Plaud 4.0 file API (accounts migrated to 4.0) -------------------------
// Legacy `/file/...` endpoints answer migrated accounts with HTTP 200 and
// status -1800907. These schemas are strict on the fields the mirror depends
// on: a missing list or cursor must fail the run, never read as "empty".

export const PLAUD_ACCOUNT_MIGRATED_STATUS = -1800907;

export const PlaudV4RecordingItemSchema = z.object({
  file_id: z.string().min(1),
  name: z.string().optional().nullable(),
  duration_ms: numericValueSchema.optional().nullable(),
  created_at_show_ms: numericValueSchema,
  updated_at_show_ms: numericValueSchema.optional().nullable(),
  version_ms: numericValueSchema.optional().nullable(),
  status: numericValueSchema.optional().nullable(),
}).passthrough();

export const PlaudV4RecordingsResponseSchema = z.object({
  status: numericValueSchema,
  msg: z.string().optional().catch(""),
  data: z.object({
    items: z.array(PlaudV4RecordingItemSchema),
    // Required: the client distinguishes an end-of-listing ("" or null) from
    // an omitted cursor, which would otherwise read as a complete inventory.
    next_cursor: z.string().nullable().optional(),
  }).passthrough(),
}).passthrough();

export const PlaudV4FileObjectSchema = z.object({
  object_type: z.string(),
  content_id: z.string().optional().nullable(),
  content_url: z.string().optional().nullable(),
  mime_type: z.string().optional().nullable(),
  object_size: numericValueSchema.optional().nullable(),
}).passthrough();

export const PlaudV4FileDetailResponseSchema = z.object({
  status: numericValueSchema,
  msg: z.string().optional().catch(""),
  data: z.object({
    meta: z.object({
      file_id: z.string(),
      duration: numericValueSchema.optional().nullable(),
      size_bytes: numericValueSchema.optional().nullable(),
      start_time: numericValueSchema.optional().nullable(),
      serial_number: z.string().optional().nullable(),
      timezone_iana: z.string().optional().nullable(),
    }).passthrough(),
    objects: z.array(PlaudV4FileObjectSchema),
  }).passthrough(),
}).passthrough();

export const PlaudV4ContentUrlResponseSchema = z.object({
  status: numericValueSchema,
  msg: z.string().optional().catch(""),
  data: z.object({
    // An unready object can map to null; the client then tries the next one.
    url_map: z.record(z.string(), z.string().nullable()),
  }).passthrough(),
}).passthrough();

export type PlaudV4RecordingItem = z.infer<typeof PlaudV4RecordingItemSchema>;
export type PlaudV4RecordingsResponse = z.infer<typeof PlaudV4RecordingsResponseSchema>;
export type PlaudV4FileObject = z.infer<typeof PlaudV4FileObjectSchema>;
export type PlaudV4FileDetailResponse = z.infer<typeof PlaudV4FileDetailResponseSchema>;
export type PlaudV4ContentUrlResponse = z.infer<typeof PlaudV4ContentUrlResponseSchema>;
