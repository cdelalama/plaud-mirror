# Decision Log (Stable Rationale)

This file captures durable "why" decisions for Plaud Mirror.

---

## D-001 - Plaud Mirror is audio-first

**Status:** accepted

### Decision
Plaud Mirror's core responsibility is downloading and storing the audio artifact, not providing transcription.

### Rationale
The user's downstream pipeline already owns speech-to-text. Expanding Plaud Mirror into transcript or summary generation would dilute the core problem: reliable mirroring and session durability.

### Implications

- Audio sync is the critical path for v1.
- Transcript and summary support are optional future extensions, not required for the first release.

---

## D-002 - Server-first architecture with web UI

**Status:** accepted

### Decision
Plaud Mirror is a server-side service with a local operational web UI, not a browser extension and not a one-shot CLI.

### Rationale
The primary use case is an always-on home server or similar self-hosted environment. The operator needs persistence, scheduling, visibility, and configuration more than interactive bulk export.

### Implications

- `apps/api/` and `apps/web/` are first-class planned modules.
- Docker deployment and on-disk durability matter from the start.

---

## D-003 - Phased auth strategy: manual token first, automatic re-login later

**Status:** accepted (amended 2026-04-22)

### Decision
Plaud Mirror's auth strategy is phased, not simultaneous:

1. **First usable release:** manual bearer-token mode only. Operator pastes a Plaud token in the UI; the service encrypts and persists it, monitors validity, and surfaces a clear degraded state when the token expires.
2. **Later (Phase 4):** introduce automatic re-login via a `SessionProvider` abstraction with `manual-token` and `credentials-relogin` as the intended modes. Implement the least brittle renewal path first; ship the feature only when it is genuinely reliable.
3. **Explicitly disfavored:** browser-assisted renewal (Puppeteer/Playwright). It is not part of the planned path and would require fresh user approval to revisit.

### Rationale
Automatic re-login is the single most fragile component of a third-party Plaud client: auth endpoints and token formats can change without notice, and debugging a broken renewal flow blocks every other feature. Shipping a useful mirror with manual-token-only auth is strictly better than not shipping because the renewal story isn't solid yet. The original version of this decision treated dual-mode as a v1 requirement; experience from the brainstorm and upstream review showed that framing was too ambitious and would stall the first release.

Browser automation is disfavored because it (a) adds a Chromium/Playwright dependency to a service that holds Plaud credentials, (b) enlarges the attack surface, and (c) is painful to operate on NAS-class hardware with QNAP Docker quirks. Keeping it off the planned path prevents it from quietly becoming the default.

### Implications

- Phase 2 (first usable release) only needs to persist and validate a bearer token. No credential storage, no renewal loop.
- Secrets storage layout must still anticipate future credential fields so Phase 4 does not require a destructive migration.
- UI must surface the current auth mode, token expiry (when known), and a clear operator action when the token becomes invalid.
- On `401` in Phase 2, the service transitions to a "degraded auth" state and requires operator intervention; it does not attempt automatic recovery.
- In Phase 4, if `credentials-relogin` proves too brittle to ship reliably, the correct response is to stop and redesign, not to fall back to browser automation.

---

## D-004 - Upstream-watch is mandatory

**Status:** accepted

### Decision
Changes in relevant upstream repos must be tracked explicitly through `config/upstreams.tsv`, `docs/UPSTREAMS.md`, and `scripts/check-upstreams.sh`.

### Rationale
Plaud integrations depend on unofficial and evolving behavior. Auth keys, region logic, and export endpoints can drift. Silent drift is a product risk.

### Implications

- Primary upstreams are treated as ongoing inputs, not one-time research.
- Baseline changes are governance changes and must be documented.

---

### D-004 amendment - 2026-09-30 reviewed watch baselines

Both detected changes are classified **watch**, with no imported code or
runtime adoption. OpenPlaud/Riffado advances v0.5.4 to v0.6.4; plaud-toolkit
advances 810c7ceb330693f39ec6078f0b794b18f068ba0f to
b9eade2a804843aa70e58e8c1a60eb352e916727. Review scope, licensing, exact
comparisons and implications are in docs/UPSTREAMS.md. Baselines acknowledge
this bounded review; they do not assert an exhaustive upstream security audit.
The two primary references are unchanged. Cookie/user/workspace-token changes
reinforce D-019's existing follow-up; toolkit password-login churn is not the
current Plaud browser-bearer path. No auth, sync, credential or provider action
is authorized by a green watch result. Report runtime CI and upstream vigilance
as separate checks. Keep the existing M0-M3 proposed sequence.

---

## D-005 - License boundary is conservative

**Status:** accepted

### Decision
MIT is the intended Plaud Mirror license. MIT upstreams may be reused with attribution. AGPL and no-license upstreams remain reference-only unless a future documented decision changes this.

### Rationale
The project is meant to be publishable as permissive OSS without accidental license contamination or ambiguity.

### Implications

- `openplaud/openplaud` is an idea source, not a copy source.
- Reuse from no-license repos is blocked until license clarity exists.

---

## D-006 - Canonical local layout uses Plaud recording ID

**Status:** accepted

### Decision
Local mirrored artifacts should be keyed by the Plaud recording ID, not only by title or date.

### Rationale
Titles can change and are not guaranteed unique. The remote ID is the most stable dedupe key.

### Implications

- Default path shape is `recordings/<recording-id>/...`
- Human-readable metadata belongs in filenames only as optional secondary detail

---

## D-007 - Reuse strategy is composite, not a single-upstream fork

**Status:** accepted

### Decision
Plaud Mirror will combine ideas from multiple upstreams instead of treating one existing project as the canonical base.

### Rationale
No single upstream matches the target product cleanly. `Applaud` is strongest on server shape and operator UX. `iiAtlas` is strongest on fast-moving auth and region heuristics. The Studer projects are strongest as direct endpoint/export references. A composite strategy gives better fit and lowers lock-in.

### Implications

- `Applaud` and `iiAtlas` remain the two highest-priority upstreams to watch.
- Plaud Mirror can evolve its own identity without inheriting another project's full product surface or constraints.

---

## D-008 - Core auth and download logic must stay auditable in-repo

**Status:** accepted

### Decision
Plaud Mirror should not hide its critical Plaud auth and audio download flow behind an opaque third-party runtime dependency.

### Rationale
Source review of third-party tools is useful but not equivalent to a full trust guarantee. Upstream inspection also surfaced at least one concrete credential-handling flaw in the ecosystem: `JamesStuder/Plaud_BulkDownloader` echoes the password to the console. That finding reinforces the value of keeping the critical path readable and reviewable inside Plaud Mirror itself.

### Implications

- Upstream code can be referenced, adapted, or vendored with review, but the auth/download path should remain understandable from this repository alone.
- Token-first auth remains the preferred operator mode where practical because it reduces password exposure.

---

## D-009 - Operator-only TOS posture

**Status:** accepted

### Decision
Plaud Mirror is published as open source for **personal/operator use against the operator's own Plaud account only**. It is not a hosted service, not a multi-tenant gateway, and does not redistribute Plaud-sourced audio to third parties. This posture is stated in the README and in operator-facing docs before the first usable release.

### Rationale
A third-party client that automates authenticated access to Plaud and stores the resulting audio locally occupies grey space relative to Plaud's terms of service. The project does not have legal clearance, and pursuing it is not in scope. What is in scope is being explicit about the intended use so the repository does not drift into presenting itself as a general-purpose hosted-mirror product — which would materially increase TOS exposure for both the maintainer and downstream users.

This decision is a **posture statement**, not a legal opinion. It does not claim the project is TOS-compliant; it narrows the claimed use so the reader understands what the project is and is not.

### Implications

- README and `LLM_START_HERE.md` must state the operator-only posture before the first usable release (Phase 2 exit gate).
- Docs and UI copy must not describe Plaud Mirror as a "service for others" or a "hosted mirror."
- Multi-tenant features (per-user tokens, account separation beyond a single operator) are out of scope without a new decision revisiting this posture.
- Redistribution of Plaud-sourced audio by Plaud Mirror itself (e.g. a public gallery, a re-publishing webhook target) is out of scope.
- If Plaud publishes terms or a program that changes this picture, this decision should be revisited explicitly rather than drifted through.
- A multi-tenant variant of the same product (hosted, multiple users) is incompatible with this posture **as currently stated**. If the operator wants that, three paths and their tradeoffs are documented in `docs/ROADMAP.md` ("Beyond Phase 6: Multi-tenant variant"). Path 1 (instance-per-tenant deployment, no code change) keeps D-009 intact. Path 2 (refactor plaud-mirror to be tenant-aware in-place) requires an explicit D-009 amend with new rationale. Path 3 (new sibling project) is the recommended path because it preserves D-009 cleanly and lets the multi-tenant variant carry its own TOS posture.

---

## D-010 - Roadmap phases are normative

**Status:** accepted

### Decision
The roadmap phases in `docs/ROADMAP.md` are the source of truth for what belongs in each delivery slice. In particular:

- **Phase 2** means the first usable **manual** vertical slice: UI, Docker, encrypted token persistence, manual sync/backfill, local mirroring, and immediate signed webhook delivery.
- **Phase 3** means unattended operation and resilience: scheduler, retry/outbox, resumable backfill, and stronger health behavior.

### Rationale
The project already hit a failure mode where the implementation drifted toward a CLI-heavy spike while the product discussion still assumed the first usable release included a web UI. The fix is not only "remember better"; the phase boundary itself needs to be explicit and treated as binding.

### Implications

- New work must be checked against `docs/ROADMAP.md` before claiming it belongs to the current phase.
- If scope moves across a phase boundary, update the roadmap and handoff before calling the work aligned.
- Phase 2 should not quietly absorb scheduler/outbox work unless the roadmap is deliberately re-cut.

## D-011 - API facts discovered in AGPL upstreams may be adopted; AGPL code may not

**Status:** accepted

### Decision
When a Plaud API endpoint is documented only in an AGPL-3.0 upstream (currently `openplaud/openplaud`), Plaud Mirror may adopt:

- the endpoint URL, HTTP method, and auth shape,
- the wire field names and types (e.g. `sn`, `name`, `model`, `version_number` on `/device/list`),
- factual response semantics (e.g. "status 0 means success").

Plaud Mirror must NOT adopt:

- copied code (TypeScript types, Zod schemas, client classes, DB schemas, React components) from the AGPL upstream verbatim or with superficial edits,
- project conventions, identifier names, or file structure that only make sense inside that upstream.

The MIT client, store, API, and UI for any such feature must be implemented from scratch in this codebase, traceable to an independent description of the endpoint (usually the research note from the session that discovered it).

### Rationale
An API endpoint URL and its JSON field names describe an external service's behavior — they are facts about Plaud's server, not copyrightable expression. Multiple clients can and do target the same API surface with independently-written code, which is the ordinary case for reverse-engineered private APIs. The AGPL copyleft obligation attaches to the upstream's **code**, not to the shape of the API they happen to have documented first.

The `/device/list` endpoint in `v0.4.11` is the first real exercise of this distinction: openplaud is the only upstream that calls it, and its TypeScript definitions match exactly what Plaud returns — but reusing their `PlaudClient.listDevices()` verbatim would be an AGPL code copy and is forbidden by D-005. Reimplementing against the same facts is fine and is what landed.

### Implications

- Every AGPL-sourced endpoint adoption must leave a trail in `docs/UPSTREAMS.md` (Phase 2 adoption bullet) pointing back to this decision.
- Reviews must check that the implementation is genuinely independent (different Zod schema names, different client method signatures, different storage layout) rather than an import-and-rename of the upstream.
- If an upstream under a restrictive license is the **only** source of *both* the endpoint facts and the meaningful product behavior (e.g. a whole auth dance), stop and ask before proceeding — that may be a case where the "facts, not expression" line is too thin to rely on.

## D-012 - Continuous sync scheduler runs in-process with anti-overlap protection

**Status:** accepted; **implemented across v0.5.0 → v0.5.2 and shutdown-hardened in v0.13.1** (`apps/api/src/runtime/scheduler.ts`, `apps/api/src/runtime/scheduler-manager.ts`, hot-reconfigure via `service.setSchedulerReconfigureHook`). v0.5.0 introduced the timer + tick path (regressed: default-on without opt-in, missing service-level anti-overlap); v0.5.1 fixed the regressions; v0.5.2 made the interval panel-driven via `RuntimeConfig.schedulerIntervalMs` persisted in SQLite. v0.13.1 makes stop terminal for already-queued callbacks and unrefs runtime timers.

### Decision

Phase 3's continuous-sync mechanism is implemented as an **in-process scheduler** inside the existing Fastify runtime. It does not introduce a separate worker process, an external job queue (BullMQ, Redis), or a cron daemon.

The scheduler:

- Reads its interval from a single configuration value (`PLAUD_MIRROR_SCHEDULER_INTERVAL_MS`, default `15 * 60 * 1000` = 15 minutes). Configurable via env var, optional override via `RuntimeConfig` if the operator wants runtime mutation.
- Runs `service.runSync()` (the same async pipeline manual sync uses) on every tick.
- **Holds an in-process lock** that prevents a tick from firing while a previous tick's `runSync` is still in flight. `service.getActiveSyncRun()` is the source of truth: if a run is `status="running"`, the next tick is skipped (logged, not stacked).
- Persists nothing of its own — its state lives entirely in the existing `sync_runs` table. A restart starts fresh; the next tick fires after `intervalMs` from process boot, not from when the previous tick was supposed to fire.
- Exposes its state via `/api/health` (next-tick estimate, last-tick result, scheduler enabled/disabled flag).
- Can be disabled with `PLAUD_MIRROR_SCHEDULER_INTERVAL_MS=0` (or a similar opt-out), in which case Phase 2's manual-only behavior is preserved.

### Rationale

The product is single-operator, single-process, single-host. An external job queue is over-engineered for this scale and adds operational dependencies (Redis, separate worker container) that conflict with the "single Docker container serves both API and panel" packaging at v0.4.18.

In-process scheduling with anti-overlap via the existing `getActiveSyncRun()` is the smallest change that satisfies Phase 3's exit gate ("multi-day unattended run on dev-vm with predictable recovery behavior"). If the project later needs cross-host scheduling or distributed locks, that's a Phase 5/6 concern when NAS rollout actually demands it.

The interval-from-boot semantics (rather than absolute-cadence wall-clock) is deliberate: a restart resetting the clock is acceptable for a service whose primary value is "eventually consistent with Plaud's account." Cron-like wall-clock cadence would require persisting the next-fire timestamp and recovery logic on boot — extra complexity for a guarantee the product doesn't need.

### Implications

- `RuntimeServiceDependencies` gains an optional `scheduler` injection point already (used by tests). Phase 3's scheduler implementation is a new module that consumes the service via dependency injection — it does not bake the timer into `service.runMirror`.
- The scheduler must be cancellable cleanly on process shutdown so SIGTERM does not leave a half-finished run. `stop()` marks the instance stopped before clearing its timer; a callback already queued by the event loop cannot rearm or execute work. A later explicit `start()` may activate the instance again.
- Anti-overlap protection means an unusually long sync (e.g. backfilling 1000 missing recordings) blocks subsequent ticks until it finishes. That is the correct behavior — overlapping runs would corrupt the `sync_runs` row that polling relies on.
- Test surface: a deterministic scheduler injection (similar to the one already in `service.test.ts`) lets tests fast-forward through ticks without real timers. HTTP app fixtures register `t.after(app.close)` immediately so failed assertions cannot strand background workers.

## D-013 - Webhook outbox is a separate SQLite table with explicit state transitions

**Status:** accepted; **implemented in v0.5.3** (`apps/api/src/runtime/outbox-worker.ts`, `apps/api/src/runtime/store.ts` `webhook_outbox` methods, `GET /api/outbox` + `POST /api/outbox/:id/retry` in `apps/api/src/server.ts`).

### Decision

The Phase 3 webhook outbox is a **new SQLite table** (`webhook_outbox`), not an extension of the existing `webhook_deliveries` table or of `sync_runs`. The new table tracks pending/in-flight delivery state; `webhook_deliveries` continues to log every attempt as an append-only audit trail.

Schema (additive migration, no destructive changes; final shipped form in `apps/api/src/runtime/store.ts`):

```sql
CREATE TABLE IF NOT EXISTS webhook_outbox (
  id              TEXT PRIMARY KEY,         -- UUID via crypto.randomUUID()
  recording_id    TEXT NOT NULL,            -- FK (logical) to recordings.id (per D-006)
  payload_json    TEXT NOT NULL,            -- payload captured at enqueue time; signature is NOT cached, see Implications
  state           TEXT NOT NULL CHECK (state IN ('pending','delivering','delivered','retry_waiting','permanently_failed')),
  attempts        INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT,                     -- ISO timestamp; null for delivered / permanently_failed / freshly-pending
  last_error      TEXT,                     -- last HTTP status / error message
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_webhook_outbox_state_next ON webhook_outbox (state, next_attempt_at);
CREATE INDEX IF NOT EXISTS idx_webhook_outbox_recording  ON webhook_outbox (recording_id);
```

(The original D-013 draft named the column `attempt_count`; the shipped column is `attempts`. Column name is internal; no contract impact.)

State machine (shipped):

```
       enqueue
         ↓
      pending ──(claim)──→ delivering ──(2xx)──→ delivered  [terminal]
         ▲                     │
         │                     ├──(failure, attempts < OUTBOX_MAX_ATTEMPTS)──→ retry_waiting ──(next_attempt_at reached, claim)──→ delivering
         │                     │
   force-retry from UI         └──(failure, attempts >= OUTBOX_MAX_ATTEMPTS)──→ permanently_failed  [terminal until force-retry]
         │
   permanently_failed
```

Retry policy (shipped, **revised from the original draft**):

```ts
// apps/api/src/runtime/outbox-worker.ts
export const OUTBOX_BACKOFF_SCHEDULE_MS = [
  30_000,            // after attempt 1
  2 * 60_000,        // after attempt 2
  10 * 60_000,       // after attempt 3
  30 * 60_000,       // after attempt 4
  60 * 60_000,       // after attempt 5
  2 * 60 * 60_000,   // after attempt 6
  4 * 60 * 60_000,   // after attempt 7
  8 * 60 * 60_000,   // after attempt 8
];
export const OUTBOX_MAX_ATTEMPTS = OUTBOX_BACKOFF_SCHEDULE_MS.length + 1; // 9
```

Cumulative wait before the ninth/final attempt: ~15 hours 42 minutes.

### Revisions from original draft

The original draft (pre-implementation) specified a 5-attempt schedule (`30s, 2m, 10m, 1h, 6h`) and the endpoint `POST /api/webhook-outbox/:id/retry`. During v0.5.3 implementation, both were updated based on review feedback:

- **Backoff schedule extended from 5 to 8 attempts (~7h cumulative → ~16h cumulative).** Reason: home-infra deployments typically experience overnight downstream outages (8–10 hours offline). A 7h window gave up too early — the operator would wake up to a queue full of `permanently_failed` rows that needed manual retry. 16h covers a full overnight window; the curve `30s, 2m, 10m, 30m, 1h, 2h, 4h, 8h` keeps early retries snappy for transient blips and lengthens later retries so a long outage doesn't hammer the downstream when it eventually comes back. Reviewer (GPT-5) explicitly recommended this; adopted without further changes.
- **Endpoint renamed from `/api/webhook-outbox/:id/retry` to `/api/outbox/:id/retry`.** Reason: the new GET-list route had to live somewhere too, and `/api/outbox` reads better as a resource root than `/api/webhook-outbox` (the table name leaks into the URL otherwise). No functional difference.
- **`GET /api/outbox` returns ONLY `permanently_failed` rows.** Pending, delivering, and retry-waiting items are visible as counters via `health.outbox` (`pending`, `delivering`, `retryWaiting`, `permanentlyFailed`, `oldestPendingAgeMs`). Decision driver: keep the panel focused on what needs operator attention, not turn it into a queue browser.

**v0.10.4 amendment — retry ceiling and hot claim recovery.** The original
implementation escalated when `newAttemptCount >= 8`, which made the eighth
8-hour backoff entry unreachable. The corrected policy is eight retry windows
and a ninth final delivery attempt. Secret loading and payload parsing are now
inside the worker failure boundary, so a post-claim setup error returns the row
to `retry_waiting` instead of leaving it in `delivering`; health exposes a
`delivering` counter for direct observability.

The original draft also implied that backoff could include "jitter" — the shipped implementation does NOT add jitter. Single-process, single-tenant home-infra deployment; no thundering-herd risk to mitigate.

**v0.6.0 amendment — startup crash recovery (at-least-once accepted).** The original FSM had a hole: a process that dies between `claimOutboxItem` (state → `delivering`) and the corresponding `markOutbox*` call leaves the row in `delivering` forever, because the claim query only selects `pending`/`retry_waiting` and no sweep existed. The symmetric hole existed on the sync side: a crash mid-run leaves `sync_runs.status = 'running'`, which `getActiveSyncRun()` keeps returning, so the anti-overlap guard blocks every future sync until manual SQLite surgery. From v0.6.0, `service.initialize()` runs two recovery sweeps at boot: `store.recoverOrphanedSyncRuns()` (running → failed, `error_message = 'recovered after process restart: ...'`) and `store.recoverOrphanedOutboxItems()` (delivering → `retry_waiting` with `next_attempt_at = now` and `attempts` UNCHANGED — the delivery outcome is unknown, so the row keeps its full backoff budget). This explicitly accepts **at-least-once** webhook delivery: if the POST landed right before the crash, the downstream sees a duplicate `recording.synced`. A recoverable duplicate beats a silently lost webhook; downstream consumers must treat `recording.id` as the idempotency key (they already should, per the payload contract). Both sweeps surface in `health.lastErrors` (subsystems `sync` / `outbox`) so the operator can see that a recovery happened.

### Rationale

Separate table because:

1. **`webhook_deliveries` is an append-only log** — every attempt creates a row. The outbox is mutable state with explicit transitions. Conflating them would force a schema change to a table whose current shape works.
2. **Different access patterns** — outbox rows are queried by `(state, next_attempt_at)` (worker scan); delivery rows are queried by `recording_id` for audit. Different indices, different read patterns.
3. **Different lifecycle** — delivered outbox rows can be archived or pruned after N days; delivery log rows must persist for audit (or until configured retention).

Explicit named states (rather than booleans like `delivered=true/false`) because the state machine has FIVE distinct positions, and naming them prevents the "what does `failed` mean exactly" drift that bit Mode B sync at v0.4.9.

Exponential backoff over linear because the failure modes we expect (downstream receiver down, network blip, signature mismatch) all benefit from rapid early retries followed by long pauses — linear would either hammer a down receiver or wait too long on a transient error.

### Implications

- `service.processRecording` no longer attempts immediate delivery. It calls `enqueueOrSkipWebhook(recording, mode)` which inserts into `webhook_outbox` with `state = pending` and stamps `lastWebhookStatus = "queued"` on the recording row. The legacy synchronous `deliverWebhook` method is **removed** (not preserved as a fallback).
- A new private `OutboxWorker` (`apps/api/src/runtime/outbox-worker.ts`) drives delivery. It runs an independent `Scheduler` (5-second cadence, reusing the D-012 `Scheduler` class for the timer abstraction) and is started unconditionally from `createApp` — no opt-in. When no webhook is configured, items short-circuit to `permanently_failed` inside the worker tick with `last_error = "webhook not configured"`.
- **HMAC signature is recomputed at delivery time, not cached at enqueue time.** This means the `webhookSecret` at the moment the worker POSTs is the secret used — rotating the secret from the panel takes effect on the next worker tick for items still in the queue. Trade-off accepted: a bad-secret window exists between rotation and the next claim, during which deliveries fail with HTTP 401/403; those failures retry through the normal backoff and eventually succeed once the new secret is fully propagated.
- **Payload IS captured at enqueue time, not recomputed**. The `payload_json` row carries the recording's state at T+0 (the moment of download). If the operator dismisses the recording between enqueue and delivery, the worker still delivers the original payload — the downstream's idempotency contract assumes that `recording.synced` describes "what happened," not "what is true now."
- `SyncRunSummary.delivered` keeps its pre-v0.5.3 semantic (synchronous deliveries inside this run). Because synchronous delivery no longer exists, it structurally stays at 0 from v0.5.3 onwards. A new `SyncRunSummary.enqueued` counter tracks "payloads pushed to the outbox during this run." Dashboards reading `delivered` should switch to `enqueued` plus `health.outbox.pending + retryWaiting` for the v0.5.3+ equivalent.
- `RecordingMirror.lastWebhookStatus` enum is extended with `"queued"` (the new normal state right after a sync). Legacy values `"success"` / `"failed"` still appear on rows that pre-date v0.5.3.
- `/api/health` exposes the outbox backlog (`pending` / `delivering` / `retryWaiting` / `permanentlyFailed` / `oldestPendingAgeMs`) per D-014's first slice and the v0.10.4 observability amendment.
- `POST /api/outbox/:id/retry` allows the operator to recover a `permanently_failed` row from the panel: resets `attempts = 0`, clears `last_error`, transitions back to `pending`. Returns 409 for any other state, 404 for unknown id, 400 for unsafe id shape.
- Atomic claim: the transition `pending|retry_waiting → delivering` is a guarded `UPDATE ... WHERE id = ? AND state = ?` that fails when a concurrent claim has already moved the row. Worker-tick + panel-triggered retry cannot pick the same row twice.
- Backfill at scale creates many outbox rows in one batch. The worker processes them serially (one per 5-second tick) — simplest correctness, no parallel delivery. A 100-recording backfill against a healthy downstream drains in ~8.5 minutes; against a flaky downstream, the queue persists and recovers without operator intervention.

## D-014 - Health endpoint surfaces operational state, not just configuration state

**Status:** accepted; **fully implemented in v0.5.5**, amended in v0.10.4 with the `outbox.delivering` counter. `/api/health.scheduler` shipped in v0.5.0, `/api/health.outbox` in v0.5.3, and `lastErrors` plus `recentSyncRuns` in v0.5.5.

### Decision

`GET /api/health` at Phase 3 returns operational state suitable for an operator to answer "is this thing running correctly right now?" without checking SQLite or container logs. Specifically the response gains:

- `scheduler`: `{ enabled: boolean, intervalMs: number, nextTickAt: string | null, lastTickAt: string | null, lastTickStatus: "completed" | "failed" | null }`
- `outbox`: `{ pendingCount: number, oldestPendingAgeMs: number | null, permanentlyFailedCount: number }`
- `lastErrors`: array of up to 5 most recent operational errors (sync failure, webhook failure, token validation failure) with timestamp + short message — circular buffer in memory, NOT persisted.

The existing `auth`, `lastSync`, `activeRun`, `recordingsCount`, `dismissedCount`, `webhookConfigured`, `warnings` fields stay unchanged. Backward-compatible additive change.

The web panel surfaces the new fields in a compact "Operational status" card on the Main tab (above Manual sync) — only the highlights, not the full payload. Detail goes in a dedicated `/api/health/detail` if it ever proves needed; v0.5.0 ships only `/api/health`.

### Rationale

Phase 2's `/api/health` answers "what is configured" (auth state, recordings count). Phase 3's exit gate is "multi-day unattended run with predictable recovery behavior" — the operator needs to know "is the scheduler ticking? are webhooks getting through? are there errors stacking up?" without SSH'ing into the host.

In-memory circular buffer for errors (not SQLite) because:

1. Operational errors are high-volume and ephemeral — persisting them costs disk and adds a retention question.
2. The buffer's purpose is "what just went wrong?" not audit. Audit lives in `sync_runs.error` and `webhook_deliveries.error_message`.
3. Survives the lifetime of one process — exactly the scope where "did the scheduler fire correctly in the last hour?" matters.

### Implications

- `ServiceHealthSchema` in `packages/shared/src/runtime.ts` gains the three new sub-objects with `.default(null)` semantics so older clients reading the response don't break.
- The web panel's hero status block can render a compact summary line ("Scheduler: every 15m, next in 8m. Outbox: 0 pending.") that updates on the existing 2s health poll.
- The "lastErrors" buffer is a service-internal concern; the service exposes a method `recordError(category, message)` that the scheduler/outbox/sync code calls.
- Test surface: extending `service.getHealth` test to assert the new fields are present (with sensible defaults when scheduler is disabled).

## D-015 - UI tests use Vitest + jsdom + @testing-library/react

**Status:** accepted (lands in v0.4.19 as Phase 3 prerequisite)

### Decision

Web-side component testing uses **Vitest** as the test runner, **jsdom** as the DOM environment, and **@testing-library/react** for component-level assertions. Tests live alongside source under `apps/web/src/**/*.test.{ts,tsx}` and are executed by `vitest run` invoked from `apps/web`. The root `npm test` script invokes both the existing `node --test` backend suite and a new `npm run test:web` workspace command.

### Rationale

Choices considered:

- **Vitest vs Jest:** Vitest because the web build is already Vite-based and Vitest reuses Vite's pipeline (no second TypeScript transformer config, no Jest-vs-Vite compatibility shims). Jest would be a parallel toolchain with a parallel config; the duplicated maintenance is not worth the marginal compatibility benefit.
- **jsdom vs happy-dom:** jsdom because it is the de facto reference DOM-in-Node implementation, has the broadest @testing-library compatibility, and is what 90% of community React-test examples target. happy-dom is faster and lighter (~20MB less in node_modules) but its edge-case behaviors diverge in places the library docs do not always cover; debugging "why does this test pass in browser but fail in happy-dom" is paid maintenance the project does not need to take on.
- **@testing-library/react vs Enzyme vs render-and-assert-by-hand:** @testing-library because it is the current React-team-recommended way and the assertion vocabulary (`getByRole`, `getByText`, `findByLabelText`) is what every newer guide uses. Enzyme is unmaintained for React 19. Hand-rolled rendering works but every project that takes that path eventually rebuilds @testing-library badly.

### Implications

- New devDependencies in `apps/web/package.json`: `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`. Adds ~80MB to `apps/web/node_modules`.
- New config: `apps/web/vitest.config.ts` (or block in `vite.config.ts`) with `environment: "jsdom"` and a setup file that imports `@testing-library/jest-dom/vitest` for the `toBeInTheDocument`-style matchers.
- New script: `apps/web/package.json#scripts.test` runs `vitest run` (non-watch). The root `npm test` chains to it.
- This decision is **scope-limited to plaud-mirror's web panel**. If a future sibling project (e.g. the multi-tenant variant per the ROADMAP "Beyond Phase 6" section) adopts a different stack (Next.js, Vite-React with different conventions), it can revisit this decision with its own D-NNN.
- Component testability becomes a visible concern: a component that cannot be rendered in jsdom without massive mocking (e.g. `App` in its current shape with mount-time fetches) signals the component should be decomposed. The tests in v0.4.19 deliberately target small extractable pieces (`StateBadge`, storage helpers) before tackling the larger ones; the bigger components are a future patch.


## D-016 - Doc-drift enforcement is layered: regex now (paliativo), semantic agent later (full closure)

**Status:** accepted; **partially implemented**. `scripts/check-prose-drift.sh` plus `check_prose_drift` wrapper landed in v0.5.4 (WARN-level during the calibration window) and the wrapper was hardened to FAIL in v0.5.5 after empirical confirmation that operator workflow rephrases or baselines false positives without operational pain. The semantic-check half of the layer is explicit deferred work, not hidden debt — it lands when LLM-DocKit's `LLM_DOCKIT_CE_V2_PROPOSAL.md` (currently draft, untracked in `~/src/LLM-DocKit/docs/`) provides the agent-based `Stop` hook framework described in `HOOKS_ENFORCEMENT_PROPOSAL.md` Optional Enhancement B (currently draft, untracked).

### Decision

Documentation drift in this project is enforced by a **two-layer cascade**, not by LLM discipline alone:

1. **Layer 1 (regex, in v0.5.4):** `scripts/check-prose-drift.sh` runs four rules against the documentation tree:
   - `R1-stale-version` — `vX.Y.Z` literals in primary docs that don't match `VERSION` and aren't baselined as historical.
   - `R2-phase-string-mismatch` — `"Phase N - <text>"` literals in docs that don't match the canonical strings emitted by `apps/api/src/runtime/service.ts`.
   - `R3-future-claim-already-shipped` — phrases like "still later", "lands during", "deferred to vX.Y.Z" in `docs/operations/` and `docs/llm/DECISIONS.md` that cite a version `<= VERSION` (i.e. a "this is future" claim about something already shipped).
   - `R4-decision-status-stale` — `D-XXX` entries with `Status: ... designed / lands during ...` in `DECISIONS.md` while `CHANGELOG.md` references that decision as shipped.
   The script ships three modes: `--strict` (default; exit 1 on drift, used by the validator wrapper), `--review` (JSON output of every finding including baselined entries — designed as input for the future agent-based check), and `--update-baseline --note "<reason>"` (deliberate human operation that records a finding as accepted with `id`, `literal`, `file`, `rule`, `reason`, `commit_sha`, `created_at`, optional `transient_until`). The baseline file `scripts/.prose-drift-baseline.json` is auditable: every entry carries the reason it was accepted and optionally a version after which it must disappear. When current `VERSION >= transient_until`, the entry is reported as expired with a remediation message naming the explicit recovery actions.

2. **Layer 2 (semantic, deferred):** a future agent-based `Stop` hook (or equivalent) reads code + docs and detects contradictions that no regex can. This is **Optional Enhancement B** of `HOOKS_ENFORCEMENT_PROPOSAL.md`. The on-ramp from Layer 1 to Layer 2 is the `--review` JSON output: it produces structured findings that an agent can consume directly, plus an exhaustive view of what the regex layer cannot see (false negatives). When the LLM-DocKit team firms up the agent hook framework, plaud-mirror adopts it with no rework on Layer 1 — they coexist (regex is fast and pre-commit; agent is thorough and at session-end).

The `prose-drift` check is wired into `scripts/dockit-validate-session.sh` as the eighth check, following the Layer-1/Layer-2 architecture proposed in the upstream RFC. It runs on every validator invocation; severity is `WARN` during the v0.5.4 calibration window, hardened to `FAIL` from v0.5.5 onwards once the baseline shape settles.

### Rationale

The project hit the same prose-drift class six times across `v0.4.x → v0.5.3` despite an `auto-memory` entry (`feedback_prose_version_drift`) that explicitly described the failure mode and listed the documents to sweep. The rule was extended four times. The pattern recurred each release. Diagnosis: **memory is advisory; the failure mode demanded enforcement.** This matches the principle stated in `HOOKS_ENFORCEMENT_PROPOSAL.md`: "compliance depends on LLM discipline, not on system enforcement."

Why regex first:

- Cheap to write (~250 lines of POSIX sh), zero new dependencies.
- Fast (no LLM round-trip; runs in pre-commit and at every validator invocation).
- Deterministic, machine-auditable, debuggable by the human reviewer.
- Catches the structural / literal subset of drift, which is empirically the majority of what hit this project.

Why regex is not enough:

- Each of the six recurrent drifts had a slightly different shape. Codifying past drifts in regex catches them — and only them. The next drift will be a new shape (current example: a `Status:` field that says "lands during Phase 3" while CHANGELOG mentions the decision as shipped — caught by R4, but only because R4 was written for it). Regex is reactive; the next failure mode will not match yet.
- Semantic contradictions ("we're still designing the ETL phase" when the ETL is implemented; "the worker uses backoff X" when it actually uses backoff Y) require comparing prose to code, which regex cannot do without exploding into thousands of bespoke rules.

Why a separate script with a thin validator wrapper, not a function inside the validator:

- `dockit-validate-session.sh` is intentionally portable POSIX sh with zero external deps and a stable shape (the upstream LLM-DocKit template ships it). Adding a 250-line check function would double its size and entangle the project-specific drift rules with the universal validator core.
- A separate script is reusable upstream: `scripts/check-prose-drift.sh` is exactly the kind of artifact that `~/src/LLM-DocKit/docs/DOWNSTREAM_FEEDBACK.md` `DF-028` proposes to upstream into the DocKit template once it has proven itself across a release cycle here. Keeping it standalone makes that propagation a copy operation, not a refactor.
- The `--review` and `--update-baseline` modes need their own argument parsing and output formats; folding them into the validator's CLI would compromise both surfaces.

Why `WARN` first, `FAIL` later:

- The first activation against an existing codebase is guaranteed to surface findings the project considers acceptable (historical `vX.Y.Z` mentions in legitimate "since vA.B.C" sentences, etc.). Hard-fail from day 1 either blocks the legitimate work or pushes the operator to weaken the regex. Soft-fail with a baseline file lets the project tame the noise deliberately. The rampa to hard-fail is `v0.5.5` once the baseline shape settles.
- The pattern matches industry norm (ESLint, mypy, Ruff): introducing a new linter into a legacy codebase always uses a baseline + advisory-then-strict ramp.

### Implications

- The `auto-memory` entry `feedback_prose_version_drift` no longer claims to enforce anything — it stays as an explanatory pointer to D-016 and to the script. The enforcement vector is the script + validator wrapper; memory is the rationale.
- The global rule **"Before adding a passive rule (auto-memory)"** in `~/.claude/CLAUDE.md` (added in v0.5.4) plus the `~/.claude/hooks/check-passive-rule.sh` `PostToolUse` hook are the meta-enforcement that prevent this project (and any other project sharing the same `~/.claude/`) from accumulating more passive rules without the heuristic check. That layer is global on purpose: `~/.claude/projects/*/memory/` is global infrastructure, so a project-local rule cannot reach it.
- Future projects adopting LLM-DocKit pick up `prose-drift` for free if `scripts/check-prose-drift.sh` is upstreamed via `DF-028`. Until then, plaud-mirror is the canonical reference implementation.
- The `--review` JSON output is the explicit handoff format for any future semantic-check layer (Optional Enhancement B). The schema is documented inside the script itself; do not rename fields without updating the consumer when it lands.
- Adding a new rule (R5+) to the script: function `rule_<name>()`, register it in the run section, write tests if/when the script gets a test harness (currently smoke-tested by running it against the live tree). Rules should be **structural**, not semantic — anything semantic belongs in Layer 2.

## D-017 - Unabsorbed-artifact detection is local in plaud-mirror, symmetric `forge audit` lives in ForgeOS

**Status:** accepted; **implemented in v0.5.5** (`scripts/check-unabsorbed-artifact.sh` + `scripts/.unabsorbed-artifact-baseline.json` + `check_unabsorbed_artifact` wrapper as the ninth `dockit-validate-session` check, WARN-level non-blocking).

### Decision

plaud-mirror grows a `check_unabsorbed_artifact` validator check that flags local artifacts in `scripts/` and `.claude/rules/` whose filename does not exist in the LLM-DocKit upstream template (`$HOME/src/LLM-DocKit/scripts/` and `~/.claude/rules/`). The check is WARN-level non-blocking. Project-specific artifacts (e.g. `scripts/check-upstreams.sh` watching plaud-specific upstreams) are baselined as `permanent: true` with a reason. In-flight absorption candidates (e.g. `scripts/check-prose-drift.sh` per `DF-028`) are baselined as `permanent: false` with a `df_id` link. Comparison is filename-only, not content match — content divergence is a different drift class and is intentionally out of scope for this check.

The symmetric companion (`forge audit` CLI that automates the cross-repo audit ForgeOS↔plaud-mirror↔LLM-DocKit) lives in `~/src/ForgeOS/` per the cross-session audit on 2026-04-27, and is explicitly **out of scope** for plaud-mirror. plaud-mirror builds the local termómetro; ForgeOS builds the motor.

### Revisions from original draft

The 2026-04-27 plan drafted by the ForgeOS-context Claude session proposed a single piece. During implementation the matiz **"day-one ignore-list"** was made mandatory: without baseline support the check would emit noise on every project-specific script, and operators would learn to ignore the WARN. The baseline file (`scripts/.unabsorbed-artifact-baseline.json`) is required from the first commit, mirroring the precedent of `scripts/.prose-drift-baseline.json` (D-016). Initial baseline ships with three entries: `scripts/check-upstreams.sh` (permanent), `.claude/rules/external-context-triggers.md` (permanent), `scripts/check-prose-drift.sh` (transient, `df_id: DF-028`).

Two POSIX-shell bugs were caught during implementation and worth noting for any future Layer-1 script:
1. `$'\t'` ANSI-C quoting is a bashism and silently fails under `#!/bin/sh`. Use `TAB=$(printf '\t')` and interpolate as `"${TAB}"`. The fix is the same one D-016 §"Empirical history" called out for `check-prose-drift.sh`.
2. `grep -c X file 2>/dev/null || echo 0` concatenates two zeros into a multi-line value when there are zero matches (grep prints "0" AND exits 1, so the fallback also runs). Use `grep X file 2>/dev/null | wc -l | tr -d ' '` instead.

JSON merge in `--update-baseline` mode is delegated to Python3 (already a documented dependency via `~/.claude/hooks/check-passive-rule.sh`). A sed-based templating attempt broke immediately on `/` literals in path strings — the same class of bug, this time in the rewriter rather than the scanner.

### Rationale

The ForgeOS-context session diagnosed (2026-04-27 cross-session audit) that the bucle de aprendizaje LLM-DocKit ↔ downstreams ↔ ForgeOS depends on manual cross-audits to detect deltas that should propagate upstream. With one downstream (plaud-mirror) accumulating artifacts and seven other `.dockit-enabled` downstreams parado, the failure mode is asymmetric: plaud-mirror generates lessons that never become template improvements because no one is watching the deltas systematically. Building the full inverse motor (`dockit-absorb`, template test-suite, automatic DF promotion, LLM-as-judge) on a single-downstream sample is exactly the modo-de-fallo the global rule "Before adding a passive rule" prohibits — design from data, not from speculation. Two minimal pieces generate the data: this check (local termómetro) plus `forge audit` in ForgeOS (cross-repo motor).

The check is intentionally non-blocking (WARN). The DF promotion is a human decision that depends on signals this check cannot evaluate: whether the artifact is generalizable, whether other downstreams will benefit, whether upstream maintainers will accept it. The check's job is to make those candidates **visible** at every `dockit-validate-session` run so the operator does not need to remember to look. Once the upstream framework matures (CE_V2 pilot completes, `forge audit` ships, ≥2 downstreams generate DF candidates), the WARN→FAIL transition becomes defensible. Today, FAIL would block legitimate project-specific artifacts behind a baseline ceremony that is not yet justified by the data.

Why filename-only comparison: content matching is a different problem. A local script may diverge from upstream because the local copy fixed a bug, customised behaviour, or simply ages. Detecting "your local copy is stale relative to upstream" is a `dockit-sync` concern, not an `unabsorbed-artifact` concern. The two checks are complementary; this one answers "do I have something upstream does not?", `dockit-sync` answers "is what we share still in sync?". Confusing the two would create a check that flags every minor edit, defeating the WARN-level signal.

### Implications

- DF-028 has a structural anchor in plaud-mirror's validator output now. Every `dockit-validate-session.sh --human` run on a plaud-mirror tree where DF-028 is still un-absorbed will emit a baseline-suppressed transient entry, reminding the operator that the upstream story is not closed. When LLM-DocKit absorbs the script, the local file gets deleted and the baseline entry removed in the same commit — the check then drops from 1 transient to 0 naturally.
- Future absorption events (DF-XXX upstream → script lands in `~/src/LLM-DocKit/scripts/`) follow the same protocol: delete local file + baseline entry in one commit. The check provides the empirical signal that the absorption is complete (no more "transient" entries for that path).
- `forge audit` in ForgeOS depends on the baseline file format. Treat `scripts/.unabsorbed-artifact-baseline.json` as a public interface for cross-repo tooling: schema changes require coordinated updates with `~/src/ForgeOS/`. Schema is intentionally minimal (`id`, `path`, `permanent`, `reason`, optional `df_id`, `created_at`) to keep both sides cheap to evolve.
- The check shares D-016's regex-paliativo posture: it catches mechanical drift (filename presence) but cannot detect semantic divergence (a local script that has drifted in content or intent from its upstream namesake). Layer 2 (Optional Enhancement B of `HOOKS_ENFORCEMENT_PROPOSAL`) is the closure path for the full picture; this check is a thermometer, not a thermostat.

## D-018 - Operator access control is app-level: passphrase plus signed session cookie

**Status:** accepted; **implemented in v0.6.0** (`apps/api/src/runtime/operator-auth.ts`, gate hook + session routes in `apps/api/src/server.ts`, login screen in `apps/web/src/App.tsx`).

### Decision

Plaud Mirror protects its own panel and API instead of relying solely on network position. The model is deliberately minimal for a single-operator service:

- One shared passphrase, supplied via `PLAUD_MIRROR_ADMIN_PASSPHRASE` (same deployment-secret channel as `PLAUD_MIRROR_MASTER_KEY`). No user table, no password hash at rest.
- `POST /api/session/login` exchanges the passphrase for a **stateless HMAC-signed session cookie** (`plaud_mirror_session`, value `<expiresAtMs>.<base64url HMAC-SHA256>`), HttpOnly, SameSite=Lax, 30-day TTL. The signing key is derived from master key + passphrase, so rotating either invalidates every outstanding session.
- An `onRequest` hook rejects every `/api/*` request without a valid cookie with 401, except a public allowlist: `/api/health` (status probes) and `/api/session*` (login itself). Static panel assets stay public — the login screen IS the panel; all data lives behind `/api/*`.
- `/api/health` is **redacted** for unauthenticated callers: `auth.userSummary` (Plaud account email/uid) is stripped.
- Failed logins are throttled in-memory (5 per minute, global window) with constant-time passphrase comparison over SHA-256 digests.
- **Backward compatible:** when the env var is unset, the API stays open exactly as pre-0.6.0, but `health.warnings` carries "Operator access control is disabled — set PLAUD_MIRROR_ADMIN_PASSPHRASE..." and the server logs the same at boot. The deployment cannot silently believe it is protected.

### Rationale

The 2026-06-10 review found the panel exposed at `https://plaud.lamanoriega.com/` (edge-caddy → dev-vm `:3040`) with zero authentication: any LAN device could download all mirrored audio, replace the Plaud token, or redirect the webhook (with attacker-chosen secret) via `PUT /api/config` — metadata exfiltration signed by the service itself. The single-operator trust model stopped holding the moment the panel left localhost.

App-level auth was chosen over proxy-only auth (basic auth / forward-auth in Caddy) because `compose.yml` publishes `3040:3040` directly on the LAN — a proxy gate would leave the direct port open, and the repo cannot enforce configuration that lives in another repo's Caddyfile. Proxy auth can still be layered on top later (e.g. ForgeOS's queued `local-auth-better-auth` module or Authentik forward-auth); this decision establishes the in-repo floor.

Cookie sessions were chosen over an API key header because the panel's `<audio>` elements and plain `fetch` calls send cookies automatically; a header scheme would need a token store in the browser and breaks native audio streaming. SameSite=Lax provides the CSRF boundary (cross-site POST/PUT/DELETE never carry the cookie). The `Secure` flag is intentionally NOT set: TLS terminates at edge-caddy and the LAN fallback (`http://10.0.0.110:3040`) must keep working; revisit if the direct-port path is ever closed.

The 30-day TTL is a product decision, not a security compromise: the primary re-auth surface is the operator's phone, and the kill switch is rotating the passphrase (which invalidates all sessions instantly because the signing key derives from it).

### Implications

- `compose.yml` passes `PLAUD_MIRROR_ADMIN_PASSPHRASE` through; the operator must add it to `.env` manually (env policy: agents do not write secrets).
- New shared schemas `SessionStatusSchema` / `SessionLoginRequestSchema`; new routes `GET /api/session`, `POST /api/session/login`, `POST /api/session/logout`.
- The web panel boots through a session gate: `GET /api/session` decides between the login screen and the panel; any 401 mid-session returns the operator to the gate (`UnauthorizedError` plumbing in `requestJson`).
- Phase 4's phone-friendly re-auth UX builds on this: protecting the panel is the precondition for making it MORE reachable (push notifications with deep links, etc.).
- The login throttle is per-process and global, not per-IP. Good enough for a LAN single-operator surface; revisit if the service is ever exposed beyond the LAN/WireGuard boundary (that would also demand `Secure` cookies and likely real identity, per the D-009 posture).
- `/api/health` stays consumable by infra-portal and Docker healthchecks without credentials, at the cost of exposing operational metadata (counts, scheduler state, error strings) to the LAN. Error messages must therefore keep honoring the "no secrets in logs/errors" rule (LLM_START_HERE Critical Rules) — they are now visible to unauthenticated LAN callers by design.

## D-019 - Phase 4 auth: browser-assisted bearer capture (provider selection)

**Status:** accepted; **implemented in v0.7.0**, with Chrome-extension delivery added in **v0.8.0** (`apps/web/src/plaud-token.ts`, `apps/api/src/runtime/capture-session.ts`, `/api/connect/start` + `/api/connect/complete` in `apps/api/src/server.ts`, `ConnectPlaud` + "Reconectar Plaud" card in `apps/web/src/App.tsx`, `apps/chrome-extension/`).

### Decision

Phase 4's re-auth UX is **browser-assisted capture of the existing Plaud bearer**, not credentials-login and not the official OAuth/MCP. The operator clicks "Reconectar Plaud" in the panel, logs into app.plaud.ai normally (Google SSO), then uses a local Chrome companion extension to read the bearer from the active Plaud tab's browser storage and return it to the mirror via a one-time, panel-initiated capture session. The bearer lasts ~300 days, so this is a roughly-once-a-year, no-DevTools, no-password interaction. The original v0.7.x bookmarklet remains copy-only fallback; it is no longer the recommended delivery mechanism.

This is framed as a **provider selection**, with the candidates evaluated as follows:

1. **Official partner/developer API** (`platform.plaud.ai`, `client_id`/`secret_key`): enterprise/partner only, not available to an individual account. Rejected.
2. **Official CLI/MCP** (`@plaud-ai/mcp`, OAuth browser sign-in): genuinely new in 2026 and *not disproven* — its docs mention `presigned_url`, so it may expose raw audio. **Deferred / watch**, NOT discarded on a transcript/proxy assumption. Not chosen now because: it routes through Plaud's MCP server (a different model than mirroring the original artifact to local disk), it is undocumented enough that adopting it would be a spike rather than a doc-read, and it would replace the working private-API client wholesale. Re-evaluate if the private API breaks or if unattended raw-audio export through MCP is confirmed.
3. **Private API email+password login** (`POST /auth/access-token`): a real endpoint (confirmed reachable from dev-vm; returns `access_token` + `refresh_token`, ~300-day TTL, rate limit 10 logins/hour). **Not applicable to this operator's account**: the account was created with Google SSO, Plaud does not allow adding a password to an SSO-origin account, and the password-reset flow returns "Account not found". For an email+password Plaud account this would be the cleanest auto-login path; it stays documented as the option for that case (and would make the scrypt KDF upgrade mandatory, since storing a password is more sensitive than storing a bearer).
4. **Browser-assisted capture** (chosen): works regardless of SSO (it captures whatever token the browser already holds), needs no password stored, reuses the entire existing private-API client, and is buildable today. The token-location logic is adapted from the MIT `iiAtlas/plaud-recording-downloader` extension (see `docs/UPSTREAMS.md` Phase 4 adoption + D-005/D-007). v0.8.0 adds Plaud Mirror's own minimal Chrome companion extension because a React-rendered draggable `javascript:` link proved unreliable as a bookmarklet distribution channel.

### Rationale

The operator's account is Google SSO, which removes credentials-login from the table for *this* deployment. Between "evaluate an undocumented official MCP" and "capture the bearer the browser already has", the latter is lower-risk, compatible with the audio-first private-API client already built and verified, and stores no new secret. The official MCP is the strategically cleaner long-term path *if* it can deliver unattended raw-audio export, so it is parked as watch rather than killed — avoiding the over-claim that it was "discarded".

### Capture-session design (token-fixation defence)

The naive flow (`/connect#token=...` → `POST /api/auth/token`) is safe against garbage tokens (the bearer is validated against Plaud `/user/me` before storing) but not against *token fixation*: a crafted `/connect#token=<attacker's-valid-token>` link opened by a logged-in operator would silently repoint the mirror at the attacker's account. So capture is a **panel-initiated handshake**:

1. Panel `POST /api/connect/start` → `CaptureSessionStore` mints a single-use `captureId` (in-memory, TTL 10 min). Panel stashes it in the mirror's own `localStorage` and opens app.plaud.ai.
2. Chrome extension (runs only after the operator presses it on app.plaud.ai / web.plaud.ai, carries NO captureId) reads the bearer and navigates to `<mirror>/connect#token=...`. Copy-only bookmarklet fallback uses the same redirect shape.
3. `/connect` strips the fragment immediately (`history.replaceState`), reads the `captureId` from mirror `localStorage`, and `POST /api/connect/complete { token, captureId }`.
4. Backend consumes the `captureId` (single-use, must be live), then validates the bearer against Plaud and stores it via the same path as the manual paste.

Both connect routes require the operator session (D-018); neither is in the public allowlist. The token only ever travels in a URL fragment (never sent to a server, never logged) and one same-origin authenticated POST.

### Implications

- The manual paste path (`POST /api/auth/token`) stays as the universal fallback.
- Telegram is explicitly NOT a capture channel (it cannot read browser storage); it remains a possible future notification/deep-link surface only.
- Storing a Plaud password is avoided entirely for this account, so the scrypt KDF debt (H2) stays "should do" rather than "must do for this feature".
- If Plaud changes its browser token shape, the Chrome extension and fallback bookmarklet extraction are the maintenance surface; the `iiAtlas` upstream is the reference to re-sync against.
- If Plaud changes the request context expected for browser-minted bearers, the backend Plaud client must follow Plaud Web's current fingerprint as well. `v0.8.1` is the first instance: the operator proved the captured EU `pld_tokenstr` was valid in Plaud Web, while the backend's old `app.plaud.ai` + custom-user-agent request got an HTML 403, so `PlaudClient` moved to Plaud Web origin/referer, browser-like UA, and browser `sec-fetch-*` headers.
- The extension does not overturn D-002's server-first architecture. It is a local capture adapter only: no syncing, storage, listing, or download logic moves into the browser.

### Upstream watch amendment (2026-07-13)

The 2026-07-13 baseline review (`docs/UPSTREAMS.md`) surfaced a material change
in Plaud's browser auth model, reported by MIT `rsteckler/applaud` v0.5.11
(PR #32, issue #31): **new/migrated Plaud accounts no longer expose the
long-lived `pld_tokenstr` JWT in localStorage.** The first-party model is a
short-lived cookie pair — `pld_ut` (user token) + `pld_urt` (refresh token,
~30 days) — plus two endpoint facts (adoptable per D-011; the source is MIT so
code may also be adapted with attribution per D-005):

- `POST /user-app/auth/workspace/token/{id}` mints the short-lived workspace
  token used as the API bearer.
- `POST /auth/refresh-user-token` rotates the user token off the refresh token.

Consequences for this decision:

1. The current capture path (extension reads `pld_tokenstr`) keeps working for
   accounts still on the legacy model — the operator's account captured
   successfully on 2026-06-16 and the stored bearer remains healthy — but it
   is living on borrowed time: when Plaud migrates the account, the next
   annual re-auth will find no `pld_tokenstr` to capture.
2. The new model is not only a threat; it is the first credible path to the
   originally-deferred **unattended renewal**: capturing the `pld_ut`/`pld_urt`
   pair once would let the server keep itself authenticated by refreshing the
   user token and re-minting workspace tokens (what applaud PR #32 implements
   server-side). Unlike applaud's on-disk Chromium cookie decryption, Plaud
   Mirror's Chrome extension can read the cookies directly via the
   `chrome.cookies` API — a far smaller change.
3. Queued follow-up (HANDOFF Open Work; deliberately not started mid-soak):
   extend the extension/`/connect` handshake to capture `pld_ut`/`pld_urt`
   when `pld_tokenstr` is absent, and teach the backend the mint/refresh
   lifecycle. Storing a refresh token raises the stakes of the secrets store,
   which pulls the scrypt KDF upgrade (H2) forward into the same slice.

This amendment records facts and intent only; the provider selection above is
unchanged until the adaptation ships.

### D-019 amendment - 2026-09-30 token lifetime and capture limits

The original approximately 300-day / yearly-renewal statement above is a
historical assumption, not a current guarantee. The September 30 upstream
review in docs/UPSTREAMS.md reports shorter-lived tokens and HttpOnly cookie
capture in other clients. It does not measure this account's bearer lifetime.
Current page-storage capture cannot read HttpOnly cookies; the Chrome extension
has no cookies permission. First-party cookie/refresh adaptation remains open,
with its own source review and regression coverage. Do not repeatedly call the
password endpoint, import watch-only code, or infer re-auth compatibility from
container health. This amendment changes guidance only, not deployed auth.

---

## D-020 - Plaud recording sync adopts Home Infra Protocol as a status contract

**Status:** accepted; **implemented in v0.10.0** (`infra.contract.yml`, `docs/INFRA_CONTRACT.md`, `packages/shared/src/protocol.ts`, `apps/api/src/runtime/protocol-status.ts`, public protocol status routes in `apps/api/src/server.ts`).

### Decision

Plaud Mirror's Plaud recording sync is declared as a `home-infra-protocol`
`sync_jobs[]` producer. The project contract lives in `infra.contract.yml` and
declares one job:

```yaml
id: plaud-mirror-recordings-sync
source:
  kind: plaud
  authority: external
schedule:
  mode: manual
stale_after: P1D
runtime:
  host_id: dev-vm
  service_id: plaud-mirror
```

The runtime publishes a sanitized protocol status snapshot at:

```text
GET /api/protocol/sync-jobs/plaud-mirror-recordings-sync/status
GET /api/protocol/status
```

The snapshot conforms to `home-infra-protocol`
`schemas/status-snapshot.schema.json`: `observed_at`, optional `next_run_at`,
`condition`, `severity`, `summary`, and optional shaped `checks[]`, with Plaud
Mirror-specific detail blocks allowed by the protocol's additive schema.

### Rationale

The operator wants Plaud Mirror sync to participate in the same infrastructure
language as other homelab synchronizers, so Infra Portal, Hermes, and future
agents can consume it without bespoke `/api/health` parsing. The right
integration point is a thin status/contract layer over the existing sync
engine, not a rewrite of the Plaud download pipeline.

Plaud Mirror already owns all runtime facts needed for the protocol:

- Plaud auth state.
- Latest and active sync runs.
- Plaud total, local mirrored count, dismissed count, and missing count.
- Scheduler state.
- Durable webhook outbox state.

The protocol layer normalizes those facts into the shared status vocabulary.
Consumers derive freshness and policy from `observed_at + stale_after`; Plaud
Mirror does not self-declare freshness and does not alert by itself.

From v0.13.0, Plaud Mirror also maps the live scheduler's existing
`nextTickAt` to protocol 0.10.0 `next_run_at`. It omits the field when no
authoritative plan exists. This timestamp is scheduling evidence only and does
not change the freshness or severity boundary above.

### Schedule mode

The contract started as `manual` while scheduler operation was not intended.
From `v0.10.7`, the Phase 3 soak makes the existing in-process scheduler normal
operation, so the contract declares `internal-loop`, `cadence: PT15M`, and
`stale_after: PT2H`. The budget exceeds cadence plus `max_runtime: PT1H`.

### Security and exposure

The protocol status route is public like `/api/health` because Infra Portal and
status probes need to read it without an operator session. It must therefore
remain sanitized:

- no Plaud account `userSummary`
- no bearer token
- no webhook secret
- no raw Plaud rejection body
- no filesystem paths beyond already-public mirror metadata semantics

### Implications

- `infra.contract.yml` is now part of the project contract surface and should be
  kept in sync with scheduler reality.
- `home-infra/catalog/project-contracts.yml` should register Plaud Mirror so
  Infra Portal can render `plaud-mirror-recordings-sync`.
- The generic `recording.synced` webhook remains the downstream event delivery
  mechanism; it is separate from the protocol status snapshot.
- YouTube2Text/Media2Text should consume webhook events for work creation and
  expose its own protocol job for transcription/archive state. It should not
  infer Plaud Mirror source freshness from webhook volume alone.

## D-021 - Permanent Plaud deletion is an explicit post-dismiss operator command

**Status:** accepted; implemented in `v0.11.0`

**Amendment (2026-07-14, `v0.11.1`):** The route-local authorization check is
fail closed. If `PLAUD_MIRROR_ADMIN_PASSPHRASE` is absent, permanent Plaud
deletion returns HTTP 403 before the service or Plaud client runs. The broader
API may retain its open-development compatibility mode, but an irreversible
upstream mutation may not inherit it.

**Amendment (2026-07-14, `v0.11.2`):** The fail-closed rule is implemented as a
named reusable destructive-route pre-handler. Regression coverage pins both
states: 403 before any Plaud call when access control is absent, and 401 for an
anonymous caller when it is configured.

**Amendment (2026-07-16, `v0.12.0`):** Destructive success requires more than
HTTP 2xx. Plaud Mirror accepts only an empty response body or explicit
`{ status: 0 }`, journals intent and transitions before remote side effects,
and treats any uncertain DELETE as a durable retry state. A retry first reads
Plaud detail; 404 after `delete_attempted` confirms the tombstone without a
second DELETE. Restore is blocked while any deletion operation is unresolved.

### Decision

Plaud Mirror may permanently delete a recording from the operator's Plaud
account only when all of these conditions hold:

1. the recording is already dismissed locally;
2. the request is authenticated by the existing operator session;
3. the panel presents one clear confirmation stating that the original will
   disappear from Plaud and cannot be restored;
4. the server performs the mutation and records a durable
   `upstream_deleted_at` tombstone after success.

The command is optional and separate from local dismiss. Local dismiss remains
reversible and still does not mutate Plaud. The permanent command uses the
observed private Plaud flow (`POST /file/trash/` then `DELETE /file/`, both with
an id array), implemented independently from endpoint facts documented by the
MIT-licensed `JamesStuder/Plaud_API` project.

### Rationale

The operator wants to curate locally first, then make a deliberate account-wide
decision only for items already judged disposable. Making the irreversible
action a second, text-labelled command preserves that review step without the
friction of a typed phrase. A normal confirmation is enough for this
single-operator console when its copy names the remote consequence precisely.

Keeping a local tombstone solves two integrity problems: the scheduler cannot
re-download a delayed upstream listing after deletion, and the interface keeps
an audit fact instead of silently losing the row. The tombstone is monotonic;
later UPSERTs cannot clear it, Restore returns 410, and repeating the deletion
returns the stored result without another upstream request.

### Implications

- The browser never calls Plaud directly; all mutation stays behind the
  operator-session-gated API.
- Missing operator access-control configuration blocks this route even when
  compatibility mode leaves non-destructive API routes open.
- Automated and deployment tests use mocks and must not delete a real Plaud
  recording.
- The private endpoint is an upstream risk tracked in `docs/UPSTREAMS.md` and
  `docs/operations/UPSTREAM_WATCH.md`.
- `home-infra-protocol` is unchanged. This is project-local operator behavior,
  not infrastructure status or cross-project policy.
- A failure before durable mutation intent leaves the row normally dismissed.
  Once an operation exists, failure leaves it dismissed in a retry-only state
  and never fabricates a tombstone. Restore cannot race an uncertain remote
  mutation.
- `upstream_deletion_operations` stores current recovery state;
  `upstream_deletion_events` is append-only evidence. Legacy tombstones are
  imported as confirmed operations by an additive migration.
- Current remote coverage is a separate generation-based fact. Historical
  tombstones remain auditable but do not count as dismissed remote rows after
  Plaud no longer lists them.

## D-022 - Plaud-first Media2Text integration requires closed-loop intake reconciliation

**Status:** accepted product direction and historical producer review.
Media Intake v1 at Media2Text commit `c982ced` returned REQUEST CHANGES.
The repository-SHA implementation gate was superseded by D-023 after the
operator required Plaud Mirror to remain independently publishable.

### Decision

Plaud recordings are the first live media source that must reach Media2Text.
YouTube channels are secondary. The integration is a network contract between
two independently deployed products:

- Plaud Mirror remains authoritative for Plaud inventory and mirrored audio.
- Media2Text owns admission, artifact verification, transcription, transcript
  storage, and completion state.
- Cortex consumes Media2Text's frozen Transcript Ready contract; it does not
  fetch audio from Plaud Mirror.
- Home Infra Protocol observes sanitized status. It does not transport audio or
  product events.

The product is not complete when Plaud Mirror merely receives HTTP 202. It is
complete when Plaud Mirror can reconcile every eligible artifact revision into
an explicit Media2Text state (`not_sent`, `accepted`, `processing`,
`transcribed`, or `failed`) and show exact source-to-transcript coverage.
Durable completion notification is the primary path; a producer-scoped status
read is the recovery path.

The frozen intake contract must therefore guarantee:

1. Identity is the tuple `source.authority + source.collectionId +
   source.itemId + source.artifactRevision`. For this producer, `itemId` is the
   Plaud recording id and `collectionId` is a stable, pseudonymous Plaud
   account/workspace namespace, never an email, local path, or device nickname.
2. `source.artifactRevision` is exactly `sha256:${artifact.sha256}`. Plaud
   Mirror hashes the verified local bytes before enqueue and persists the
   revision used by the event.
3. The artifact is served through an immutable HTTPS URL with a separately
   provisioned, least-privilege fetch credential. No bearer, secret, local
   path, shared volume, URL credential, query token, or fragment enters the
   event body.
4. A durable Plaud-side outbox sends the intake request at least once. Repeated
   delivery uses the same idempotency key and byte-identical request. HTTP 409
   is a permanent integrity conflict, not a transient retry.
5. Media2Text persists the obligation before 202, then reports terminal success
   or failure back to Plaud Mirror through a durable signed status event. Plaud
   Mirror can also read the admitted intake status using a credential limited
   to records created by that producer.
6. Plaud Mirror pins an immutable delivery copy from enqueue until Media2Text
   reaches a terminal state. Local dismiss or permanent Plaud deletion cannot
   make an accepted artifact disappear before Media2Text fetches it.
7. Historical replay hashes and enqueues current-generation, physically
   verified local audio. It does not re-download from Plaud. Dismissed rows,
   unresolved deletion operations, and confirmed tombstones are ineligible.

### Rationale

The existing Media Intake draft gets the main boundary right: 202 means a
durable obligation, transfer crosses hosts, bytes are verified by SHA-256 and
length, and duplicate admission is idempotent. The producer review found that
those guarantees are not yet enough for the operator's actual product goal.
Media2Text currently ignores `collectionId` in its uniqueness key, fetches the
artifact without a service credential, and exposes intake reads only through
the full operator API. Plaud Mirror would therefore be unable to prove that all
of its eligible recordings became transcripts, and a dismiss between 202 and
the asynchronous fetch could turn a green delivery into a permanent 404.

Closed-loop status is deliberately part of the product contract, not a Portal
metric bolted on later. It gives the operator one truthful answer to: "Are all
eligible Plaud recordings transcribed?"

### Implications

- The existing `recording.synced` webhook remains backward compatible. Media
  Intake is an additive destination/payload lane with its own least-privilege
  credential and per-revision identity; it must not serialize `localPath`.
- The existing outbox retry/crash-recovery machinery can be reused, but its
  current rigid payload and single `lastWebhookStatus` field are insufficient
  for both generic webhooks and Media2Text lifecycle state.
- A producer completion status event uses
  `schemaVersion = media2text.intake-status.v1` and
  `eventType = intake.status`, with `eventId`, `idempotencyKey`, `occurredAt`,
  `intakeId`, the full source identity tuple, terminal status `completed` or
  `failed`, optional `transcriptId`/`recordSha256`, and optional sanitized
  `error.code`. It is delivered at least once and HMAC signed; pull status
  remains available for reconciliation.
- An explicit re-transcription of an already completed artifact is a
  Media2Text operation. Reposting the same intake request only deduplicates;
  Plaud Mirror must not manufacture a different request under the same
  artifact revision.
- No adapter, artifact endpoint, receiver, canary, bulk replay, or deployment
  starts until Media2Text publishes the requested revision and the operator
  ratifies a frozen commit SHA.

The final implication above records the gate at the time of the review. D-023
supersedes it: Plaud Mirror now owns a neutral contract, while live traffic
still requires a conforming provider and a separately authorized canary.

## D-023 - Transcription Intake is provider-neutral and optional

**Status:** accepted by operator on 2026-07-16; implemented in `v0.14.0` source,
not deployed during the `v0.13.1` soak.

### Decision

Plaud Mirror must remain useful and publishable with no Media2Text, Cortex,
Home Infra, shared volume, or sibling repository present. Transcription is an
optional destination type named **Transcription Intake v1**. Plaud Mirror owns
and publishes that contract under `docs/contracts/`; any independently
deployed service may implement it. Media2Text is the first intended reference
provider, not a package, runtime, storage, schema-SHA, or deployment dependency.

The generic `recording.synced` webhook remains a separate notification
feature. It is not renamed, overloaded, or treated as transcription admission.
The transcription lane has its own destinations, secrets, durable outbox,
artifact leases, status journal, reconciliation worker, API, and Integrations
screen.

No configured destination is a healthy standalone state. Plaud sync,
backfill, playback, dismiss/restore, permanent deletion, Home Infra status,
and the generic webhook continue unchanged. A configured provider failure is
reported only on that provider's delivery state and does not make the Plaud
mirror incomplete or stop source synchronization.

### Contract

- A destination is one exact provider origin plus one exact public Plaud Mirror
  origin. Production requires HTTPS; HTTP is loopback-only.
- Capability discovery proves support for `transcription.intake.v1` and
  `transcription.intake-status.v1` before the destination can be enabled.
- Admission uses a provider-scoped bearer. Artifact fetch uses a different,
  producer-generated bearer revealed only at provisioning/rotation. Status
  callbacks use a third HMAC secret. Operator and Plaud credentials are not
  reused.
- Identity is `authority + collectionId + itemId + artifactRevision`, where
  Plaud Mirror publishes `authority=plaud-mirror` and
  `artifactRevision=sha256:<artifact.sha256>`.
- The producer pins content-addressed bytes before durable enqueue. Active
  leases survive local dismiss, source replacement, permanent Plaud deletion,
  and destination disable. Terminal state releases the pinned file.
- Admission is at least once and idempotent. HTTP 409 means conflicting content
  under an existing key/identity. Push status is HMAC signed and deduplicated;
  pull status is the recovery path. State transitions are monotonic.
- Historical replay selects only current-generation, physically verified local
  audio and never re-downloads from Plaud. Canary precedes bounded batches.
- Titles and filenames are intentional operator-data disclosure to the chosen
  provider. Events never contain credentials, Plaud bearers, local paths,
  shared-volume references, query tokens, or transcript content.

### Product Implications

The panel adds an **Integrations** screen rather than adding Media2Text fields
to Configuration. It supports multiple named destinations, one primary
destination, test-before-enable, one-audio canary, replay preview/batches,
credential rotation, exact state coverage, and only valid admission retries.
Main shows the primary pipeline only when configured; Library shows per-audio
state. Media2Text branding may appear as an operator-chosen destination name,
never as a hard dependency or protocol name.

Plaud Mirror does not deliver to Cortex. A compatible transcription provider
owns transcript storage and may emit its separate Transcript Ready contract to
Cortex. Home Infra continues to receive sanitized operational status only.

### Live Gate

`v0.14.0` source may be published while `v0.13.1` remains deployed for its
soak. No provider is enabled and no historical replay begins until a provider
passes capability discovery, one authenticated canary, hash/length
verification, signed terminal status, pull reconciliation, duplicate replay,
conflict handling, and terminal lease release. Media2Text must adapt to the
Plaud-owned contract or negotiate a versioned revision; Plaud Mirror does not
silently code against another repository's draft.

## D-024 - Treat Transcription Intake v1 as a compatibility profile and defer neutral extraction

**Status:** accepted by operator on 2026-07-17.

### Decision

The contract shipped in D-023 is named **Plaud Mirror Transcription Intake v1
Compatibility Profile**. It is provider-neutral at the transcriber boundary,
but it is not presented as a universal content standard before any real
provider canary has completed.

Its reusable core is immutable source identity, representation hash and byte
length, authenticated transfer, idempotent durable admission, monotonic
status, and pull reconciliation. Audio MIME constraints, transcription states,
and transcript result fields are profile-specific.

A future neutral Content Intake Protocol is the intended extraction direction.
Extraction occurs only after this profile passes a live canary and a second
structurally distinct processing profile, such as OCR, becomes real. A second
audio producer alone does not satisfy that trigger. Until then, Plaud Mirror
publishes a byte-pinned schema manifest and an executable provider conformance
probe; compatible transcribers implement the profile without changes to Plaud
Mirror's core.

### Implications

- No new protocol repository is created in this slice.
- Media2Text may preserve its internal intake domain and expose an additive
  compatibility facade for this profile.
- The eventual neutral protocol does not belong to Home Infra Protocol, whose
  responsibility remains infrastructure discovery, sync status, and sanitized
  operational telemetry rather than content transport.
- Activating a second transcription destination requires explicit operator
  confirmation because simultaneous destinations can duplicate paid work.

## D-025 - Keep delivery failure review local and separate from protocol state

**Status:** accepted and implemented in `v0.15.0` source on 2026-07-18; not
deployed in this slice.

### Decision

Plaud Mirror treats a transcriber's terminal error code as sanitized transport
evidence, not enough information to infer provider internals. A terminal
`failed` or `conflict` delivery may therefore receive a separate, structured
operator review with:

- category: dependency, incompatible artifact, policy, or provider;
- disposition: active or resolved;
- whether the paid provider was invoked;
- a policy-only per-audio limit; and
- an automatic review timestamp.

Review is local Plaud Mirror metadata. It never changes the frozen
Transcription Intake wire payload, the provider's terminal state, retryability,
artifact-lease lifecycle, or the historical delivery row. There is no free
text field: the review surface cannot become a path for copying credentials,
filesystem paths, provider responses, or operator content into logs/state.

### Rationale

The first live canaries produced three operationally different failures while
the status contract correctly exposed only `transcription_failed`: two
historical implementation incidents later corrected by the provider and one
211.51-minute item blocked by a 180-minute economic policy before provider
invocation. Hard-coding those recording ids, Media2Text versions, or private
error internals into an OSS Plaud Mirror build would violate D-023. Displaying
all three simply as `Failed` would discard known operator evidence.

A second local dimension keeps both truths. Transport history remains
immutable and auditable, while the product can distinguish active attention
from a resolved historical canary and can state the next action without
inventing a retry that Plaud does not own.

### Implications

- `media_deliveries` receives additive duration and review columns. Existing
  rows migrate with no inferred category; the operator classifies them only
  from external evidence after deployment.
- Coverage retains raw `failed` and `conflict` totals and adds
  `requiresReview` plus `resolvedFailures`. A resolved review remains a raw
  terminal failure.
- Integrations shows sanitized phase, cause, and next action. Library uses the
  same reviewed classification for its compact badge.
- Reprocessing downstream failures remains a provider-owned operation. This
  slice adds no replay action, credential change, backlog delivery, or wire
  contract revision.

## D-026 - Connection setup is bilateral and separate from content transport

**Status:** accepted by operator on 2026-07-20; architecture and V1 operator
mechanism ratified, implementation separately gated.

### Decision

Provisioning a transcription connection is a bilateral control-plane workflow,
not part of Transcription Intake v1 and not a Home Infra Protocol capability.
Plaud Mirror provisions its producer half; the transcriber provisions its
receiver profile. Plaud Mirror never provisions, observes, or reports Cortex.

V1 uses two sensitive portable bundles carried by the authenticated
single-operator user:

1. Plaud exports a `connection-request` containing producer/route/contract
   metadata and its generated artifact-access bearer.
2. Media2Text imports that request into a mutable runtime profile store and
   exports a `connection-grant` containing receiver/capability/limit metadata,
   its intake bearer, and its status-signing HMAC secret.
3. Plaud imports the grant, proves capabilities, and only then permits
   enablement and a bounded canary.

The three secrets retain one issuer and one direction: Plaud issues artifact
access; Media2Text issues admission access and status signing. Bundle schemas
must bind a unique id, request id, issue/expiry timestamps, and the exact
contract version/hashes. Importers persist consumed ids and reject expiry,
re-import, request mismatch, and contract mismatch.

V1 does not add a signing PKI. Its trust bootstrap is operator custody between
two already authenticated product surfaces. A canonical-content hash detects
accidental corruption but is not issuer authentication. Offline copied bytes
cannot honestly be described as strongly single-use, revocable, or single-view.
Those stronger guarantees require future online redemption.

Media2Text runtime provisioning is required from the first real implementation.
An authenticated UI/API backed by encrypted mutable storage is the primary
operator path. The existing environment JSON becomes a seed used only when the
store is empty; a CLI that writes Doppler and recreates the container may exist
only as break-glass tooling, not as the product workflow.

### Product Model

Connection state is four-dimensional rather than a linear stepper:

- configuration: absent, partial, or complete;
- policy: disabled, enabled, primary, or secondary;
- evidence: untested, capability-tested, or canary-proven; and
- health: unknown, healthy, degraded, or action required.

Canary evidence is stored on the delivery as a dispatch kind, not inferred from
a button or a recent success. The operator surface answers how to connect, how
to prove operation, what scope/cost applies, and how to pause/rotate/disconnect/
archive. Manual V1 disconnection is guided bilateral work, not a false atomic
claim. Cutting active work appends revocation evidence and produces a terminal
local projection so exact coverage has no permanently pending rows.

Cost also has two authorities. Plaud owns workload count, duration, bytes, and
duplicate-destination scope. Media2Text owns provider pricing, retry allowance,
and hard economic limits. Plaud-local currency estimates must name the
configured rate and date and must not be presented as provider quotations.

### Deferred Evolution

Online pairing, authenticated redemption, in-band artifact-access provisioning,
and per-lease artifact tokens are deferred together. Extraction of a reusable
pairing protocol waits for a second real service pair. Home Infra records only
deployed versions, digests, secret references, and sanitized health. ForgeOS
may discover the owning roadmap and handoffs but does not duplicate or own this
control plane.

The complete operator brief, negative cases, release splits, soak rule, and
eight-wave roadmap live in
`docs/design/CONNECTIONS_OPERATOR_EXPERIENCE.md`.

## D-027 - NAS production uses a single-writer quiesced migration and split storage

**Status:** accepted

### Decision

Plaud Mirror production moves from `dev-vm` to the QNAP NAS in `v0.16.0`.
Application behavior, database schema, HTTP API, transcription contract, and
public hostname remain unchanged. The deployment boundary changes as follows:

- images are built on dev-vm, published to the NAS-local registry, and pinned
  in production by release tag plus registry digest;
- NAS HTTP binds only to `127.0.0.1:3040`; `edge-caddy` is the sole operator
  ingress;
- SQLite and encrypted secrets live under
  `/share/Container/runtime/plaud-mirror/data`, while growing audio and active
  artifact leases live under `/share/ProjectsData/plaud-mirror/recordings`;
- production configuration uses `doppler://plaud-mirror/prd` through a
  read-only service token; the historical master key moves without rotation so
  the existing `secrets.enc` remains decryptable, while the full production
  environment is materialized only on NAS tmpfs for one launcher invocation;
  and
- dev-vm is stopped before NAS startup. The two instances are never active
  concurrently because the SQLite-backed in-process scheduler is a
  single-writer design, not a distributed lease.

Recordings may be pre-seeded while the source is live, but this copy has no
authority. Final `runtime/data` and recordings synchronization happens after
`activeRun` and claimed work are absent, the source container is stopped, its
WAL is checkpointed, and SQLite integrity passes. Direct NAS acceptance
precedes the backed-up single-vhost Caddy change. Home Infra records `host_id:
nas` only after the NAS serves; Home Infra Protocol gains no new schema, and
ForgeOS remains a discoverer rather than a deployment owner.

**2026-09-13 cutover amendment:** the first live cutover attempt proved that
QNAP's enforceable storage identity is `uid=1000(cdelalama),
gid=100(everyone)`. The audited generic image identity 1000:1000 required host
privilege that this deployment account does not possess, and Docker root is
remapped away from the dataset. The attempt stopped before NAS startup and
Caddy mutation, then restored the healthy dev-vm source. `v0.16.1` therefore
pins NAS to 1000:100 while preserving non-root execution, owner-only modes,
paths, data, and every application/wire contract. The image and dev-vm remain
1000:1000; this amendment is QNAP-placement-specific.

**2026-09-14 acceptance amendment:** Docker inspect reports the bind source as
the exact path declared to Docker (`/share/Container/...` or
`/share/ProjectsData/...`), while QNAP `readlink -f` resolves those aliases to
their backing ZFS dataset paths. Container acceptance therefore compares the
declared, already allowlisted sources and does not mix the two namespaces.
Destination, RW state, filesystem content, and host-path allowlists remain
independent checks.

The corrected `v0.16.2` host asset, direct and canonical checks, and the first
NAS-owned PT15M run passed on 2026-09-14. `v0.16.3` therefore changes the
project-owned contract from `host_id: dev-vm` to `host_id: nas` and its secret
references from Doppler `dev` to `prd`. This is declaration reconciliation,
not another runtime release: immutable `v0.16.1` continues without rebuild or
restart. Home Infra may now project the owner truth; Home Infra Protocol and
ForgeOS still require no schema or artifact change.

That observer projection completed on 2026-09-14: Home Infra `0.34.18`
source `0519d45` and live Infra Portal provenance agree on Plaud contract
source `ffe28e9`, canonical production placement on `nas`, and a current
720/720 sync job without warnings. This is separate evidence from owner
declaration and runtime acceptance; none substitutes for the others.

The original decision retained old dev-vm data as a stopped rollback source
until NAS serving, automatic-run evidence, observation, and recoverable backup
gates passed. On 2026-09-14 the operator explicitly authorized deleting only
the local recording tree after a fresh checksum comparison proved exact parity
for all 1,441 files / 12,209,691,055 bytes. Control state and the quiesced
SQLite backup remain, but dev-vm is no longer a complete rollback source. No
independent NAS backup had been verified, so NAS became the sole verified audio
copy; backup resilience remains an explicit open obligation.

**2026-09-14 lean-development amendment:** the operator subsequently approved
retiring the remaining runnable dev-vm footprint. Exact-target checks and an
independent review authorized deletion of only the rebuildable `node_modules`
tree, the stopped zero-restart Plaud container, and its sole-tagged local image.
The source checkout and `.env` remain so development can resume deliberately.
The 15 MiB `runtime/data` tree also remains in full: NAS contains matching
copies of the quiesced pre-cutover database and encrypted secret blob, but no
independent current NAS snapshot/backup or restore proof exists. Keeping that
small tree is the fail-closed consequence and the only Plaud custody outside
NAS; it is evidence/recovery seed, not authority or a runnable rollback.

### Context

On 2026-09-13 dev-vm's 117 GB root filesystem was 89% used with 13 GB free;
Plaud Mirror's source-owned runtime consumed 12 GB. The normal NAS Container
share had only 22.6 GB free, so copying all recordings there would merely move
the capacity problem. The existing `/share/ProjectsData` dataset had about
968 GB free and is the established large project-data surface.

The production `prd` Doppler config was empty, while the required 64-character
master key existed only in the running container environment. Moving hosts
without first escrowing that exact value would make the encrypted bearer and
destination credentials unrecoverable. Starting both instances would risk
duplicate automatic sync and delivery because the scheduler lock is local to
one SQLite database.

### Consequences

- `v0.16.x` is assigned to this deferred Phase 5 host-placement capability;
  D-026 connection-control implementation moves to `v0.17.x` without changing
  its product model or authorization gate.
- The minor version is deliberate under the pre-1.0 rule: physical placement
  changes, while the application schema, logical data, HTTP/wire contracts,
  and public hostname remain backward compatible. The original exact rollback
  source was later retired by the operator-authorized cleanup amendment above.
- Source assets, an image push, container health, canonical ingress, first
  automatic run, and Home Infra projection are recorded as separate evidence.
- SQLite integrity is checked on every launcher invocation, while the strict
  zero-active-work assertion is a one-time migration flag. Normal upgrades
  must allow persisted retry/processing work and application-owned crash
  recovery rather than abusing the empty-install override.
- NAS administrators and the storage host remain inside the trust boundary;
  mode 0700 leaves prevent accidental cross-service access but are not a
  cryptographic boundary.
- Historical transcription replay, new provider work, Cortex delivery,
  connection-control implementation, and paid processing remain out of scope.

## D-028 - Agent development is a persistent isolated environment, not a production clone

**Status:** accepted by operator on 2026-09-15; first staged as an unpublished
0.16.4 candidate whose exact audit was blocked by provider quota, then
re-applied to current `main` and published as v0.17.0 on 2026-11-12 after the
operator confirmed he wants the development environment.

### Decision

Unqualified agent work in the Plaud Mirror repository targets a first-class
development environment on `dev-vm`. NAS remains the only production authority.
The two runtimes may be live concurrently only because development has a fresh
database, generated local secrets, no Plaud bearer, a disabled scheduler, a
different port and hostname, and an explicit Home Infra
`state_policy: isolated` identity.

The supported lifecycle is `npm run dev:agent*`, backed by
`compose.development.yml` and a fail-closed development server entrypoint. The
default `compose.yml` delegates to this definition so a plain local Compose
invocation cannot remount the retired production-like `./runtime` tree.
Development state lives outside the repository and is never copied into NAS.

Development must contain useful product data. A read-only selector runs inside
the NAS production container, chooses up to three representative recordings
bounded by file size, and emits a private manifest. The local launcher copies
only those files and validates their byte size and SHA-256 before seeding fresh
rows. It never copies production SQLite, `secrets.enc`, Plaud credentials,
destination credentials, scheduler state, or the full audio corpus. Sample
identities and titles remain private and uncommitted.

Home Infra registers production and development as different service ids with
the same `project_id: plaud-mirror`. Home Infra Protocol already defines
`environment: development`, preview lifecycle, isolated state policy, and
parallel-environment grouping; it needs no schema change. Infra Portal owns the
explicit All/Production/Development navigation and must compute status only
from the runtimes visible in the selected environment. ForgeOS remains a
read-only discoverer of the owning project and Home Infra declarations.

### Consequences

- LLM-DocKit onboarding directs agents to check the development runtime and to
  start/rebuild it when live product evidence is needed.
- `npm run dev:agent:status` is the executable boundary: port 3041, scheduler
  off, Plaud auth absent, operator auth armed, and at least one sample.
- The environment loader rejects a partial `development + isolated` identity;
  the launcher refuses symlinked/escaping paths and unmarked non-empty roots;
  the seed importer rejects oversized or out-of-root sample material.
- Production actions retain their own explicit authorization gates. Starting
  development is not a production deploy or a second writer.
- Development has ordinary network reachability for deliberate integration
  testing. It is accurately described as isolated state with no automatic or
  production authority, not as air-gapped.
- Sample refresh and development-state deletion are separate lifecycle actions;
  refresh requires a stopped runtime, and deletion still needs exact-target
  authorization.

This decision narrows D-027's concurrency rule: two production-state writers
remain forbidden. A separately isolated development runtime is explicitly
permitted.

## D-029 - Plaud 4.0 file API and fail-closed upstream envelopes

**Status:** accepted by operator on 2026-12-01 ("haz todo lo que has dicho"),
after the 2026-11-26..12-01 silent outage.

### Context

Plaud migrated the operator's account to Plaud 4.0. Every legacy `/file/...`
endpoint (listing, detail, temp URL, trash, delete) answers HTTP 200 with
`{status: -1800907, msg: "Account migrated to 4.0..."}`. The client parsed the
listing with a permissive schema and never checked `status`, so each run
"completed" with 0 recordings and the protocol status stayed `ok` for days.

### Decision

1. Every Plaud JSON response must carry application status 0. `-1800907`
   raises `PlaudAccountMigratedError`; any other non-zero or missing status
   raises `PlaudApiError`. Required fields are parsed strictly; an absent list
   or cursor fails the run instead of reading as empty.
2. Recording discovery uses the 4.0 cursor listing
   `GET /file-app/v4/recordings/all`. Ids: `of_<legacyId>` maps to the existing
   local id (no re-download of the 963 mirrored recordings); new `f_...` ids are
   stored verbatim. Unsafe id shapes, repeated ids or cursors and the page
   ceiling fail the run.
3. Downloads use `GET /file-app/v4/files/detail/{fileId}` and, when needed,
   `POST /file-app/v4/files/content/url`: original audio first, Plaud's
   transcoded copy second, objects with declared size 0 skipped, and the
   declared size verified before the atomic rename.
4. Upstream permanent deletion (legacy trash/delete endpoints) answers 501 and
   writes no operation state until a 4.0 deletion path is designed; local
   dismiss/restore keep working. Device and scene filters answer 400 because
   the 4.0 listing has neither field.
5. The protocol status degrades on `upstream-inventory` (critical when Plaud
   lists 0 recordings while recordings are mirrored; warning when local-only
   recordings exceed max(25, 10% of the Plaud total)) and on `sync-freshness`
   (critical when an enabled scheduler has no finished run, or a run stays
   active, for max(45 min, 3 intervals)) and on `sync-failures` (critical after
   2 consecutive failed runs; one failure stays a warning). Snapshot severity
   `critical` is the alerting contract Sentinel consumes (SEN-MON-027).

### Consequences

The endpoint facts come from read-only probes of the operator's own account;
an AGPL project that solved the same migration was consulted as a
watch-only reference (D-004/D-011 discipline), and no code was copied. The 4.0
endpoints are private, like the legacy ones: any status change is now loud.
