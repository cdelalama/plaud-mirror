<!-- doc-version: 0.18.2 -->
# API Contract

This document describes the HTTP and webhook surface that now exists in-repo. The current implementation covers the full Phase 2 slice plus the Phase 3 scheduler, durable webhook outbox, and full health observability. `v0.10.0` adds the `home-infra-protocol` sync-job surface; `v0.10.3` adds physical artifact reconciliation and explicit candidate failures; `v0.10.4` makes scheduler completion end-to-end truthful, exposes `health.outbox.delivering`, and enforces the one-hour whole-run ceiling; `v0.14.0` adds optional provider-neutral transcription delivery; `v0.15.0` adds local structured review of terminal delivery failures without changing the wire contract. The six-screen UI consumes the app routes; protocol routes are for Infra Portal/Hermes style consumers.

## Admin API

**Access control (D-018, v0.6.0).** When the deployment sets `PLAUD_MIRROR_ADMIN_PASSPHRASE`, every route below returns `401` without a valid operator session cookie, EXCEPT the public allowlist: `GET /api/health` (status probes; `auth.userSummary` is redacted for unauthenticated callers), the sanitized protocol status routes (`/api/protocol/status`, `/api/protocol/sync-jobs/plaud-mirror-recordings-sync/status`), the `/api/session*` routes, and the v0.14.0 transcription artifact/status routes that enforce their own destination-scoped machine authentication. Obtain a session with `POST /api/session/login`; the cookie (`plaud_mirror_session`, HttpOnly, SameSite=Lax, 30-day TTL) is sent automatically by browsers. When the env var is unset, all normal routes stay open and `health.warnings` carries an explicit "access control is disabled" entry; transcription machine routes still require their own bearer/HMAC.

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/session` | Return `{ authRequired, authenticated }` for the calling client. Public. |
| `POST` | `/api/session/login` | Exchange `{ passphrase }` for a signed HttpOnly session cookie. `401` on a wrong passphrase; `429` after 5 failed attempts within a minute (in-memory throttle). Public. |
| `POST` | `/api/session/logout` | Clear the session cookie. Public. |
| `POST` | `/api/connect/start` | Browser-assisted re-auth (D-019). Mints a single-use `captureId` (TTL 10 min) → `{ captureId, expiresAt }`. Used by the panel before the Chrome extension or fallback bookmarklet returns a Plaud bearer. Operator-session-gated. |
| `POST` | `/api/connect/complete` | Complete a capture: body `{ token, captureId }`. Consumes the `captureId` (single-use; `409` if missing/expired/reused — token-fixation defence), then validates `token` against Plaud and stores it (same path as `/api/auth/token`). Returns the resulting `AuthStatus`; `400` if no token. Operator-session-gated. |
| `GET` | `/api/health` | Return version, phase string, auth summary, last completed sync, currently active run (if any), scheduler status, outbox counters, **lastErrors** ring buffer (cross-subsystem error history, capped at 20, most-recent-first), **recentSyncRuns** (last 5 finished runs from SQLite, `finished_at DESC`), recording counts, webhook configuration flag, warning list. D-014 full as of v0.5.5. |
| `GET` | `/api/protocol/sync-jobs/plaud-mirror-recordings-sync/status` | Return a public sanitized `home-infra-protocol` status snapshot for the Plaud recording sync job. Shape: `observed_at`, `condition`, `severity`, `summary`, `checks[]`, plus Plaud Mirror-specific `counts`, `latest_sync`, `active_sync`, `scheduler`, and `outbox` blocks. `Cache-Control: no-store`. |
| `GET` | `/api/protocol/status` | Alias for the Plaud recording sync status snapshot above. Public, sanitized, no-store. |
| `GET` | `/api/config` | Return sanitized runtime config: webhook URL + secret-presence flag, default sync limit, **and the persisted `schedulerIntervalMs`** (the panel reads this on load to populate the scheduler form). |
| `PUT` | `/api/config` | Update webhook URL, optional webhook secret, **and / or the scheduler interval**. All three fields are optional and independent — omit any to leave it unchanged. `schedulerIntervalMs` must be `0` (disable) or `≥ 60000`; sub-floor positives return HTTP 400. When this field changes, the live `Scheduler` is started / stopped / swapped to the new cadence in place via the `SchedulerManager` reconfigure hook. |
| `GET` | `/api/transcription` | Operator overview of optional provider-neutral transcription destinations plus exact eligible/not-sent/pending/accepted/processing/transcribed/failed/conflict coverage and local `requiresReview` / `resolvedFailures` counters. An empty destination list is healthy standalone operation. |
| `POST` | `/api/transcription/destinations` | Create a disabled Transcription Intake v1 destination. Stores provider intake/status credentials encrypted and returns a new artifact bearer once. HTTP 201. |
| `PATCH` | `/api/transcription/destinations/:id` | Rename, change exact origins/credentials, enable/disable, or make primary. Capability test is required before enable; provider origin or intake credential changes force disable/retest. Enabling while another destination is active requires `confirmAdditionalCost: true`. |
| `POST` | `/api/transcription/destinations/:id/test` | Probe provider `GET /v1/intake-capabilities` with the scoped intake bearer and persist provider identity/error. |
| `POST` | `/api/transcription/destinations/:id/rotate-artifact-token` | Revoke the old artifact bearer and reveal a replacement once. |
| `GET` | `/api/transcription/destinations/:id/replay-preview` | Count all current-generation, physically verified eligible audio and remaining bytes/duration without hashing, enqueueing, downloading, or applying a 1,000-row count cap. |
| `POST` | `/api/transcription/destinations/:id/enqueue` | Enqueue one canary or a bounded batch (`limit` 1–100, optional `recordingIds`). Returns 202 with selected/enqueued/skipped/failed counts. Requires an enabled destination. |
| `GET` | `/api/transcription/destinations/:id/deliveries` | List recent delivery state for one destination (`limit` max 500). |
| `GET` | `/api/transcription/recording-deliveries` | Batch latest delivery state for Library rows. Query: `destinationId` plus comma-separated `recordingIds` (max 100). |
| `POST` | `/api/transcription/deliveries/:id/retry` | Retry only a permanent producer admission failure/conflict. Downstream processing failure is deliberately not retryable here. |
| `PATCH` | `/api/transcription/deliveries/:id/failure-review` | Add or replace structured local review metadata on a terminal failed/conflict delivery. Accepts neutral category, active/resolved disposition, `providerInvoked`, and a policy-only limit. It never changes terminal state or wire payload. |
| `GET` | `/api/auth/status` | Return current auth state |
| `POST` | `/api/auth/token` | Validate and persist a Plaud bearer token |
| `POST` | `/api/sync/run` | Schedule a manual sync. Returns `202 Accepted` with `{ id, status: "running" }` immediately; the work runs in the background. Poll `GET /api/sync/runs/:id` or `GET /api/health` (`activeRun` carries progress while running, `lastSync` updates on completion). |
| `POST` | `/api/backfill/run` | Schedule a filtered historical backfill. Same async semantics as `/api/sync/run`: returns `202` with `{ id, status: "running" }`. Returns 409 when another sync is active so filters are never silently discarded. |
| `GET` | `/api/backfill/candidates` | Dry-run preview: same filter pipeline as `/api/backfill/run` (listEverything + local filters), but returns matching recordings annotated with their local state (`missing`/`mirrored`/`dismissed`) and downloads nothing. Query params: `from`, `to`, `previewLimit` (max 500, default 200). `serialNumber` and `scene` answer 400 since 0.18.0 because the Plaud 4.0 listing carries neither (D-029); the same applies to sync/backfill filters. |
| `GET` | `/api/sync/runs/:id` | Return the live `SyncRunSummary` for a specific run id. `status` is `"running"` until the background work finishes (`"completed"` or `"failed"`). `skipped` means skipped sync candidates only; `failed` counts candidate processing failures. A run with any failed candidate closes as `failed` even when later candidates downloaded successfully. Returns 404 for unknown ids. |
| `GET` | `/api/devices` | Return the cached device catalog (`{ devices: Device[] }`). Populated from Plaud's `/device/list` as a side effect of every sync. No network call on this route — reads from SQLite. Empty array is a valid response when no sync has run yet. |
| `GET` | `/api/recordings` | List recent mirrored recordings. Accepts `?limit=<n>` (max 200, default 50) and `?includeDismissed=true` to include locally dismissed rows (hidden by default). |
| `GET` | `/api/recordings/:id/audio` | Stream the locally mirrored audio file for a single recording. Returns 404 if the recording is not tracked or has no local file. Response body is the raw audio bytes with the stored `Content-Type`. Supports HTTP Range (RFC 7233 single-range): advertises `Accept-Ranges: bytes`, includes `Content-Length`, and honors `Range: bytes=start-end` (plus suffix `bytes=-N` and open-ended `bytes=start-`) with `206 Partial Content`. Unsatisfiable ranges return `416` with `Content-Range: bytes */size`. Multipart byteranges are intentionally unsupported. |
| `DELETE` | `/api/recordings/:id` | Local-only dismiss. Removes the audio file from disk, clears `localPath`/`bytesWritten`, and marks the row `dismissed=true`. Plaud is not touched. Subsequent sync/backfill runs skip dismissed rows. |
| `POST` | `/api/recordings/:id/restore` | Clear the dismissed flag **and immediately re-download the audio**. Returns 409 if the row is not dismissed or has any unresolved Plaud deletion operation, and 410 after confirmed permanent deletion. |
| `DELETE` | `/api/recordings/:id/plaud` | **Answers 501 since 0.18.0 (D-029):** the legacy trash/delete API is retired for accounts migrated to Plaud 4.0, so the route refuses before writing any operation state; dismiss locally instead. The journaled trash-then-delete flow below is retained for a future 4.0 deletion path. Operator-session-gated; never part of automated live validation. |
| `GET` | `/api/outbox` | Return `{ items: OutboxItem[] }` with **only `permanently_failed` rows** from the durable webhook outbox (D-013). Pending, delivering, and retry-waiting work is visible through `health.outbox` counters. Empty array when the queue has no failed items. |
| `POST` | `/api/outbox/:id/retry` | Reset a `permanently_failed` outbox row back to `pending` (clears `attempts` and `last_error`); the worker will re-attempt delivery on its next tick. Returns the updated `OutboxItem`. 400 on unsafe id shape, 404 on unknown id, 409 when the row is in any state other than `permanently_failed` (the FSM guard — the panel must not bypass `delivering` or restart `delivered` rows). |

## Transcription Machine API (v0.14.1)

These routes are intentionally exempt from the operator cookie because a
remote service calls them. They are never unauthenticated:

| Method | Path | Authentication | Purpose |
|---|---|---|---|
| `GET` | `/api/transcription/artifacts/:destinationId/:sha256` | `Authorization: Bearer <artifact token>` | Stream one active immutable delivery lease. Supports the same single-range semantics as local playback. Returns 404 after terminal release or for a destination/hash with no active lease. |
| `POST` | `/api/transcription/status/:destinationId` | `X-Transcription-Timestamp` + `X-Transcription-Signature` HMAC | Accept an at-least-once monotonic status event. Returns 202 with `{ accepted, deduplicated, delivery }`; 401 on signature failure, 404 on unknown intake, 409 on identity/transition/event conflict. |

The remote provider surface called by Plaud Mirror is:

| Method | Provider path | Authentication |
|---|---|---|
| `GET` | `/v1/intake-capabilities` | scoped intake bearer |
| `POST` | `/v1/intakes` | scoped intake bearer |
| `GET` | `/v1/intakes/:intakeId` | scoped intake bearer |

Schemas, idempotency semantics, credential separation, canonical HMAC input,
identity, artifact lifetime, and conformance are normative in
[`docs/contracts/README.md`](../contracts/README.md). The legacy
`recording.synced` webhook below is unchanged and is not a transcription API.
The exact profile bytes are pinned by `docs/contracts/manifest.v1.json` and
verified with `npm run contract:check`; `npm run contract:conformance` probes a
real provider before the live canary.

## Request Shapes

### `POST /api/session/login`

```json
{
  "passphrase": "<value of PLAUD_MIRROR_ADMIN_PASSPHRASE>"
}
```

Success response (`200`, plus a `set-cookie: plaud_mirror_session=...` header):

```json
{
  "authRequired": true,
  "authenticated": true
}
```

### `POST /api/auth/token`

```json
{
  "accessToken": "plaud-bearer-token"
}
```

### `PUT /api/config`

```json
{
  "webhookUrl": "https://example.internal/hooks/plaud",
  "webhookSecret": "optional-secret-to-store",
  "schedulerIntervalMs": 900000
}
```

All three fields are optional and independent.

- `webhookUrl`: full URL or `null` to clear. Omit to leave unchanged.
- `webhookSecret`: omit to leave unchanged. Send `null` to clear it.
- `schedulerIntervalMs`: omit to leave unchanged. Send `0` to disable the scheduler. Send any integer `≥ 60000` to enable / re-tune. Sub-floor positive values return `400`. Hot-applied via the `SchedulerManager` reconfigure hook — no container restart.

### `POST /api/sync/run`

```json
{
  "limit": 100,
  "forceDownload": false
}
```

`limit` accepts `0` (refresh-only: paginate the full Plaud listing, update `plaudTotal` and stable ranks, download nothing). Maximum `1000`.

Response is `202 Accepted`:

```json
{
  "id": "sync-run-id",
  "status": "running"
}
```

### `POST /api/backfill/run`

```json
{
  "from": "2026-04-01",
  "to": "2026-04-22",
  "serialNumber": "PLAUD-1",
  "scene": 7,
  "limit": 100,
  "forceDownload": false
}
```

All backfill filters are optional. Response is `202 Accepted` with the same `{ id, status: "running" }` shape as `/api/sync/run`.

### `GET /api/backfill/candidates`

Query parameters (all optional):

- `from`, `to`: `YYYY-MM-DD` ISO dates, inclusive.
- `serialNumber`: restrict to one device's recordings.
- `scene`: integer scene filter (retained for programmatic callers; the web UI no longer surfaces this).
- `previewLimit`: response-size cap (`1`–`500`, default `200`).

Response (200 OK):

```json
{
  "plaudTotal": 308,
  "matched": 45,
  "missing": 12,
  "previewLimit": 200,
  "recordings": [
    {
      "id": "plaud-recording-id",
      "title": "Weekly sync",
      "createdAt": "2026-04-22T10:00:00.000Z",
      "durationSeconds": 1820,
      "serialNumber": "PLAUD-XYZ",
      "scene": 1,
      "sequenceNumber": 301,
      "state": "missing"
    }
  ]
}
```

- `matched` is the count before response truncation (authoritative).
- `missing` is how many of `matched` would actually download right now (state `"missing"`).
- `state` is one of `"missing"` | `"mirrored"` | `"dismissed"`.
- `sequenceNumber` is the stable `#N` rank in the operator's full Plaud timeline, same as the library view.

### `GET /api/sync/runs/:id`

No request body. Returns the live `SyncRunSummary` for the run:

```json
{
  "id": "sync-run-id",
  "mode": "sync",
  "status": "running",
  "startedAt": "2026-04-24T10:25:00.000Z",
  "finishedAt": null,
  "examined": 308,
  "matched": 25,
  "downloaded": 7,
  "delivered": 0,
  "enqueued": 0,
  "skipped": 0,
  "failed": 0,
  "plaudTotal": 308,
  "error": null
}
```

`finishedAt` is `null` while the run is in flight and stamped once the background work resolves. `status` transitions from `"running"` to `"completed"` (or `"failed"` with `error` populated). Candidate-local failures increment `failed`, append durable recording-id context to `error`, and do not stop later candidates. Returns 404 for unknown ids.

### `DELETE /api/recordings/:id`

No request body. Response:

```json
{
  "id": "plaud-recording-id",
  "dismissed": true,
  "dismissedAt": "2026-04-22T10:10:00.000Z",
  "localFileRemoved": true
}
```

`localFileRemoved` is `false` if there was no local file on disk (e.g. download never happened or the file was already removed manually). The SQLite row is still marked as dismissed.

### `POST /api/recordings/:id/restore`

No request body. Response:

```json
{
  "id": "plaud-recording-id",
  "dismissed": false
}
```

Returns 409 when called on a recording whose `dismissed` is already `false`.
It also returns 409 while any Plaud deletion operation is unresolved; the
operator must retry deletion so the service can reconcile remote state first.
Returns 410 when `upstreamDeletedAt` proves the recording was permanently
deleted from Plaud.

### `DELETE /api/recordings/:id/plaud`

No request body. This route is available only for a locally dismissed row. It
uses the stored Plaud bearer to call the observed private mutation sequence:
`POST /file/trash/` with `[id]` when the recording is not already trashed, then
`DELETE /file/` with `[id]`.

Response:

```json
{
  "id": "plaud-recording-id",
  "dismissed": true,
  "upstreamDeletedAt": "2026-07-14T18:00:00.000Z",
  "operationId": "11111111-1111-4111-8111-111111111111"
}
```

`GET /api/recordings` exposes an optional `upstreamDeletion` object while an
operation exists: `operationId`, `stage`, `attemptCount`, `requestedAt`,
`updatedAt`, and `lastError`. Stages are
`requested`, `trash_attempted`, `trash_confirmed`, `delete_attempted`, and
`confirmed`.

Plaud mutation success is recognized only for an empty body or explicit
`{ "status": 0 }`; a 2xx HTML or unknown JSON response is an error. A durable
deletion operation plus a later detail 404 is reconciled as success without a
second destructive request. The SQLite row remains as an audit tombstone and a repeat call
returns the same result without another Plaud mutation. Errors: `403` when
operator access control is not configured, `401` without an operator session,
`404` when the local row is unknown, `409` when it is not dismissed or another
deletion for the same recording is in flight, and
`502`/upstream error when Plaud rejects or cannot confirm the mutation.
Because these are private Plaud endpoints, endpoint drift is an upstream-watch
event rather than a stable public API guarantee.

### `GET /api/health`

No request body. Response (200 OK):

```json
{
  "version": "0.5.3",
  "phase": "Phase 3 - unattended operation",
  "auth": {
    "mode": "manual-token",
    "configured": true,
    "state": "healthy",
    "resolvedApiBase": "https://api.plaud.ai",
    "lastValidatedAt": "2026-04-25T10:00:00.000Z",
    "lastError": null,
    "userSummary": null
  },
  "lastSync": { /* SyncRunSummary, or null before any run completes */ },
  "activeRun": { /* SyncRunSummary while a run is in flight, else null */ },
  "scheduler": {
    "enabled": true,
    "intervalMs": 900000,
    "nextTickAt": "2026-04-25T10:15:00.000Z",
    "lastTickAt": "2026-04-25T10:00:00.000Z",
    "lastTickStatus": "completed",
    "lastTickError": null
  },
  "outbox": {
    "pending": 0,
    "retryWaiting": 0,
    "permanentlyFailed": 0,
    "oldestPendingAgeMs": null
  },
  "recordingsCount": 215,
  "dismissedCount": 12,
  "coverage": {
    "observedAt": "2026-04-25T10:00:00.000Z",
    "remoteTotal": 227,
    "mirrored": 215,
    "dismissed": 12,
    "missing": 0,
    "localOnly": 1,
    "upstreamDeleted": 1
  },
  "webhookConfigured": true,
  "warnings": []
}
```

Fields:

- `phase` reads `"Phase 3 - unattended operation"` when the scheduler is enabled, `"Phase 2 - first usable slice"` otherwise. The exact string is for human consumption; do not key logic off it.
- `lastSync` holds the last **completed** run (`status` ∈ `"completed"` / `"failed"`). It stays pinned through subsequent runs so the panel's hero metric does not flicker to zero. `null` until any run finishes.
- `activeRun` holds the currently-running run (only when `status === "running"`); `null` otherwise. The panel polls `/api/health` every 2 s while `activeRun !== null` and stops once it clears.
- The example above shows the **enabled** shape; by default the scheduler is **disabled** (operators must opt in via `PLAUD_MIRROR_SCHEDULER_INTERVAL_MS`), in which case `scheduler` reads `{ enabled: false, intervalMs: 0, nextTickAt: null, lastTickAt: null, lastTickStatus: null, lastTickError: null }` and `phase` reads `"Phase 2 - first usable slice"`. The field is the partial D-014 surface introduced in `v0.5.0` and stabilized in `v0.5.1`. `lastTickStatus` is one of `"completed"` / `"failed"` / `"skipped"` or `null` (no tick yet in this process). A `"skipped"` tick has two possible meanings: either this scheduler's previous tick was still in flight (internal anti-overlap), or the service-level `getActiveSyncRun` reuse absorbed the tick because a manual sync was already running (external anti-overlap). In both skip cases, `lastTickError` carries an operator-readable reason rather than an actual error. `nextTickAt` and `lastTickAt` are ISO 8601 strings or `null`. For genuine `"failed"` ticks, `lastTickError` holds `Error.message`.
- `recordingsCount` excludes dismissed rows; `dismissedCount` includes every
  historical dismissed/tombstone row and is not a current-remote partition.
- `coverage` is the exact latest committed full-list generation. When
  `remoteTotal` is non-null, `mirrored + dismissed + missing = remoteTotal`.
  `localOnly` counts active SQLite rows with a local path that are absent from
  the current remote generation; `upstreamDeleted` counts confirmed
  tombstones. Both are separate historical/local facts. Before
  the first v0.12.0 sync, `observedAt`, `remoteTotal`, and `missing` are null.
- `warnings` is a free-form string array reserved for non-fatal operator-visible signals.

### `GET /api/protocol/sync-jobs/plaud-mirror-recordings-sync/status`

No request body. Public, sanitized, `Cache-Control: no-store`. Response
conforms to `home-infra-protocol`
`schemas/status-snapshot.schema.json`.

Example:

```json
{
  "observed_at": "2026-06-21T10:02:00.000Z",
  "condition": "ok",
  "severity": "none",
  "summary": "Plaud Mirror sync ok: 584/584 recording(s) mirrored.",
  "project": "plaud-mirror",
  "job_id": "plaud-mirror-recordings-sync",
  "version": "0.10.1",
  "source": {
    "kind": "plaud",
    "authority": "external"
  },
  "counts": {
    "plaud_total": 584,
    "mirrored": 584,
    "dismissed": 0,
    "missing": 0,
    "local_only": 1,
    "upstream_deleted": 1
  },
  "latest_sync": {
    "id": "sync-run-id",
    "mode": "sync",
    "status": "completed",
    "started_at": "2026-06-21T10:01:00.000Z",
    "finished_at": "2026-06-21T10:02:00.000Z",
    "examined": 584,
    "matched": 0,
    "downloaded": 0,
    "enqueued": 0,
    "skipped": 0,
    "error_present": false
  },
  "active_sync": null,
  "scheduler": {
    "enabled": false,
    "interval_ms": 0,
    "next_tick_at": null,
    "last_tick_at": null,
    "last_tick_status": null,
    "last_tick_error_present": false
  },
  "outbox": {
    "webhook_configured": false,
    "pending": 0,
    "retry_waiting": 0,
    "permanently_failed": 0,
    "oldest_pending_age_ms": null
  },
  "checks": [
    {
      "name": "plaud-auth",
      "condition": "ok",
      "severity": "none",
      "summary": "Plaud bearer is configured and validates successfully."
    }
  ]
}
```

Checks (0.18.0): `plaud-auth`, `latest-sync`, `coverage`, `upstream-inventory`,
`sync-freshness`, `sync-failures`, `scheduler`, `webhook-outbox`.
`upstream-inventory` is `critical` when Plaud lists 0 recordings while
recordings are mirrored and `warning` when local-only recordings exceed
max(25, 10% of the Plaud total): an empty or shrinking listing is an
upstream/API fault until proven otherwise (D-029, the 2026-11-26 outage).
`sync-freshness` is `critical` when an enabled scheduler has no finished run,
or a run has been active, for longer than max(45 minutes, 3 intervals).
`sync-failures` is `critical` after 2 consecutive failed runs; a single failure
stays a `latest-sync` warning. Any check at `watch` or above makes the snapshot
`degraded`; snapshot severity `critical` is the alerting contract consumed by
Sentinel (SEN-MON-027).

Raw sync or scheduler error messages are intentionally not included in this
public protocol response. The snapshot only exposes `error_present` /
`last_tick_error_present`; detailed operator troubleshooting remains behind
the authenticated panel and `/api/health`.

`observed_at` is not the HTTP request time. It is anchored to sync evidence
(active run `startedAt`, latest sync `finishedAt`, auth validation time, then
current time only as first-boot fallback) so consumers can derive freshness by
joining it with `infra.contract.yml` `stale_after`.

## Webhook Contract

Event name:

```text
recording.synced
```

Header:

```text
X-Plaud-Mirror-Signature-256: sha256=<hex-digest>
```

Payload:

```json
{
  "event": "recording.synced",
  "source": "plaud-mirror",
  "recording": {
    "id": "plaud-recording-id",
    "title": "Weekly sync",
    "createdAt": "2026-04-21T10:22:00.000Z",
    "localPath": "recordings/plaud-recording-id/audio.mp3",
    "format": "mp3",
    "contentType": "audio/mpeg",
    "bytesWritten": 123456
  },
  "sync": {
    "syncedAt": "2026-04-21T10:25:11.000Z",
    "deliveryAttempt": 1,
    "mode": "backfill"
  }
}
```

## Phase Boundary Note

Phase 2 delivers the manual route surface and immediate HMAC-signed webhook delivery with persisted attempt logging. Phase 3 is in progress and lands incrementally across `0.5.x`:

- `v0.5.0` introduced the in-process continuous sync scheduler and the `health.scheduler` subset of D-014, but with two regressions (default-on without opt-in, missing service-layer anti-overlap). It is broken and superseded — do not deploy it.
- `v0.5.1` is the stable Phase 3 entry point: scheduler is genuinely opt-in, service-layer reuse via `getActiveSyncRun` is implemented, and the scheduler tick honestly labels absorbed ticks `skipped`.
- `v0.5.2` makes the scheduler interval **operator-controllable from the panel**: `RuntimeConfig.schedulerIntervalMs` added to `GET /api/config`, optional `schedulerIntervalMs` accepted by `PUT /api/config`, hot-applied via the `SchedulerManager` reconfigure hook with no container restart.
- `v0.5.3` adds the durable webhook outbox (D-013): explicit FSM, exponential-backoff retry, the persisted queue replaces the immediate-only delivery path. New routes `GET /api/outbox` and `POST /api/outbox/:id/retry`. `v0.10.4` extends `health.outbox` with `delivering` (default 0 for older payloads) and corrects the retry ceiling to nine attempts separated by all eight documented waits. `SyncRunSummary.enqueued` counts queued payloads; `delivered` keeps its original semantic and structurally stays at 0.
- `v0.5.4` was governance-only: Layer-1 doc-drift enforcement (D-016) — `scripts/check-prose-drift.sh` + `prose-drift` validator check + global meta-rule. The HTTP/webhook contract did not change from `v0.5.3`.
- `v0.5.5` (this release) lands the full health observability surface (D-014, full): `/api/health` adds two new fields — `lastErrors` (array of `{occurredAt, subsystem, message, context}`, in-memory ring buffer capped at 20, cross-subsystem) and `recentSyncRuns` (array of `SyncRunSummary`, last 5 finished, `finished_at DESC`). Both fields default to `[]` for backwards-compat with older readers.
- `v0.9.0` lands the reference-driven operator panel redesign. No route shape, webhook payload, or shared runtime schema changes; Main, Library, Backfill, Configuration, and Operations are frontend organization over the existing API surface.
