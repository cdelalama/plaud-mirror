<!-- doc-version: 0.18.3 -->
# Repository Structure Guide

This document describes the actual Plaud Mirror repository layout as of the first usable Phase 2 slice.

## Top-Level Layout

```text
plaud-mirror/
+- .forgeos/dossier.json
+- .gitattributes
+- README.md
+- PRODUCT.md
+- DESIGN.md
+- LLM_START_HERE.md
+- VERSION
+- CHANGELOG.md
+- infra.contract.yml
+- Dockerfile
+- compose.yml
+- compose.development.yml
+- deploy/
|  +- nas/
|     +- docker-compose.yml
|     +- start.sh
|     +- verify-container.sh
|     +- verify-runtime.mjs
|     +- README.md
+- package.json
+- package-lock.json
+- .github/workflows/ci.yml
+- tsconfig.base.json
+- apps/
|  +- api/
|  |  +- package.json
|  |  +- tsconfig.json
|  |  +- src/
|  |     +- cli/
|  |     +- phase1/
|  |     +- plaud/
|  |     +- runtime/
|  |     +- server.ts
|  +- web/
|     +- package.json
|     +- index.html
|     +- src/
|  +- chrome-extension/
|     +- manifest.json
|     +- popup.html
|     +- popup.css
|     +- popup.js
+- packages/
|  +- shared/
+- docs/
|  +- PROJECT_CONTEXT.md
|  +- ROADMAP.md
|  +- ARCHITECTURE.md
|  +- STRUCTURE.md
|  +- VERSIONING_RULES.md
|  +- UPSTREAMS.md
|  +- contracts/
|  +- design/
|  +- reviews/
|  +- visual-gates/
|  |  +- 0.11.0/
|  +- llm/
|  +- operations/
+- scripts/
+- config/
|  +- upstreams.tsv
+- tests/
|  +- integration/
```

## Local project evidence

- `.forgeos/dossier.json`: registered project identity, shared offline tool pin
  and explicit curated-source allowlist; no credentials or executable paths.
- `docs/operations/DOSSIER.md`: local custody, capture, shared delivery and recovery.
- `docs/operations/DOSSIER_PLAUD_DELIVERY_2026-09-30.json`: verified Portal/card, exact history and logical restore receipt.
- `docs/llm/WORK_INDEX.md` and `docs/llm/work/`: portable ownership and disposition of retained task workspaces.
- `docs/reviews/2026-09-29-project-reassessment.md`: current ecosystem assessment.
- `scripts/dockit-trace-status.sh`: shared DocKit Trace helper.
- Private Dossier records and reviewed exports live outside Git; no runtime
  Dossier engine or reader is bundled into this application.

## Directory Descriptions

| Path | Purpose | Notes |
|------|---------|-------|
| `apps/api/` | Fastify API, Plaud adapter, encrypted secret handling, manual sync/backfill orchestration | Phase 2 runtime backend |
| `apps/web/` | React + Vite operator panel | Served by the API container; six-screen operator shell from v0.14.0: Main, Library, Backfill, Integrations, Configuration, Operations. |
| `PRODUCT.md` | Durable product brief | Single-operator audience, purpose, voice, and interaction principles |
| `DESIGN.md` | Current design system | Visual tokens, hierarchy, components, mobile rules, and destructive-action treatment |
| `.impeccable/design.json` | Machine-readable design sidecar | Mirrors the durable visual system for future frontend sessions |
| `apps/chrome-extension/` | Local Chrome companion extension for Plaud re-auth capture | Unpacked extension; sends the active Plaud tab's bearer through `/connect` |
| `packages/shared/` | Shared Zod schemas and TypeScript contracts | Source of truth for Plaud, runtime payloads, and protocol status snapshots |
| `infra.contract.yml` | Home Infra Protocol project contract | Declares `plaud-mirror-recordings-sync` for Home Infra / Infra Portal consumers |
| `docs/INFRA_CONTRACT.md` | Human explanation of `infra.contract.yml` | Explains producer/consumer boundary and status snapshot semantics |
| `docs/contracts/` | Plaud Mirror Transcription Intake v1 Compatibility Profile | Published JSON Schemas, byte-pinned manifest, lifecycle/auth semantics, and conformance gate; Media2Text is a prospective implementation, not an import |
| `docs/design/CONNECTIONS_OPERATOR_EXPERIENCE.md` | Ratified cross-service operator brief | Owns the bilateral setup model, two sensitive bundles, four state dimensions, four operator actions, cost authority, eight-wave roadmap, and joint soak rule; later implementations remain gated |
| `docs/design/reference/` | Visual reference artifacts | `plaud-mirror-panel-standalone.html` is the v0.9.0 operator-panel source reference |
| `docs/visual-gates/0.11.0/` | Deployed UI evidence | Desktop and Android captures of the dismissed-only permanent Plaud deletion action; no action was invoked during capture |
| `tests/integration/` | Post-build integration smoke tests | Exercises built API and web artifacts |
| `scripts/run-node-tests.mjs` | Automatic Node/integration test discovery | Recursively runs every compiled `*.test.js` and integration `*.test.mjs` file |
| `scripts/check-transcription-contract.mjs` | Local profile integrity check | Verifies every published schema byte against `docs/contracts/manifest.v1.json` |
| `scripts/check-transcription-provider.mjs` | Executable provider probe | Exercises capability, admission, duplicate, conflict, and pull conformance against a real configured provider |
| `.github/workflows/ci.yml` | Repository CI gate | Runs `npm test` on Node 24 for `main` and pull requests |
| `docs/ROADMAP.md` | Canonical phase boundary document | Use this when scope questions appear |
| `Dockerfile` | Single-container production image | Builds API and panel together |
| `compose.yml` | Safe default Compose entrypoint | Delegates to `compose.development.yml` so a plain local launch cannot revive retired production-like state |
| `compose.development.yml` | Agent development runtime | Separate container, image, port, external state root, development identity, and disabled scheduler |
| `deploy/nas/` | QNAP production launch surface | Immutable image, Doppler bootstrap, loopback ingress, split persistent storage, and migrated-state fail-closed gate |
| `scripts/agent-development.sh` | Stable agent lifecycle command | Prepares, builds, starts, stops, validates, refreshes bounded samples, and reveals development-only credentials |
| `scripts/select-development-samples.mjs` | Read-only NAS sample selector | Chooses bounded representative audio and emits a private SHA-256 manifest |

## Runtime Directories

These paths are expected at runtime and should remain uncommitted:

- `data/` - SQLite DB and encrypted secrets blob
- `recordings/` - mirrored Plaud artifacts
- `.state/` - spike reports and optional local state
- `${XDG_STATE_HOME:-$HOME/.local/state}/plaud-mirror-development/` - default
  private development state root, intentionally outside the repository
- `runtime/` - retired production-like dev-vm custody; not an active
  development mount and not a complete rollback source

## Key Runtime Modules

- `packages/shared/src/plaud.ts`
  Wire-level Zod schemas for Plaud's server responses (`sn`, `data_file_list`, `data_devices`, etc.). Only imported by the Plaud client.
- `packages/shared/src/runtime.ts`
  Domain-level Zod schemas (`RecordingMirror`, `Device`, `SyncRunSummary`, `BackfillCandidate`, `ServiceHealth`, ...) shared by API, store, and web panel.
- `packages/shared/src/protocol.ts`
  Minimal `home-infra-protocol` `status-snapshot` Zod schemas used by the Plaud Mirror protocol endpoint.
- `packages/shared/src/transcription.ts`
  Provider-neutral destination, intake, admission, status, capability,
  delivery, coverage, and replay schemas shared by API and panel.
- `apps/api/src/plaud/`
  Plaud API client: auth headers, region-retry on `-302`, `listEverything` pagination, `listDevices`, `getFileDetail`, `getAudioTempUrl`, and the observed trash/permanent-delete mutations. Wire-to-domain translation lives here.
- `apps/api/src/phase1/`
  The original spike utilities (probe CLI). `applyLocalFilters` is reused by both the real sync path and the backfill preview.
- `apps/api/src/cli/development-seed.ts` and `development-server.ts`
  Fail-closed development entrypoints: verify the isolated environment marker,
  validate sample bytes, seed fresh local rows, then start the normal API.
- `apps/api/src/runtime/`
  SQLite store (recordings, inventory generations, durable upstream deletion
  operations/events, devices, sync_runs, webhook_deliveries, webhook_outbox),
  encrypted secret storage, sync/backfill service with pluggable scheduler,
  scheduler + outbox worker, operator access control primitives, browser-assisted
  re-auth capture sessions; optional transcription destination service,
  content-addressed artifact pinning, authentication, worker/reconciliation;
  and runtime tests.
- `apps/api/src/runtime/protocol-status.ts`
  Maps `ServiceHealth` to the sanitized `home-infra-protocol` status snapshot for `plaud-mirror-recordings-sync`.
- `apps/api/src/server.ts`
  Fastify app factory: operator-session gate on `/api/*` (D-018) + session routes, public sanitized protocol status routes (`/api/protocol/status`, `/api/protocol/sync-jobs/plaud-mirror-recordings-sync/status`), browser-assisted re-auth routes (`/api/connect/start` + `/api/connect/complete`, D-019), auth, config, sync (`POST /api/sync/run` returns 202), backfill, `GET /api/sync/runs/:id`, `GET /api/devices`, `GET /api/backfill/candidates`, recordings listing + audio streaming with HTTP Range, local dismiss/restore, authenticated dismissed-only permanent Plaud deletion, and outbox admin.
- `apps/web/src/App.tsx`
  Product panel behind a session gate (`LoginGate` when operator auth is enabled) plus the `/connect` capture landing (`ConnectPlaud`, D-019). The full-viewport six-screen shell includes Main, Library, Backfill, Integrations, Configuration, Operations, ES/EN operator chrome, live sync progress, playback, local dismiss/restore, outbox retry, and local-storage UI preferences. Since v0.14.0, Main/Library optionally show primary transcription coverage/state and `TranscriptionIntegrations.tsx` owns provider setup, canary, replay, credentials, and delivery recovery. The Configuration screen starts the re-auth capture session and points the operator at the local Chrome extension; copy-only bookmarklet fallback + token extraction live in `apps/web/src/plaud-token.ts` (adapted from MIT iiAtlas).
- `apps/chrome-extension/`
  Manifest V3 local extension ("Plaud Mirror Connector"). It injects a storage reader into the active Plaud tab, extracts the user bearer, and redirects to the mirror's `/connect#token=...` page. It stores only the mirror origin, not the token.

## Onboarding Notes

Read in this order before changing runtime scope:

1. `README.md`
2. `LLM_START_HERE.md`
3. `docs/PROJECT_CONTEXT.md`
4. `docs/ROADMAP.md`
5. `docs/ARCHITECTURE.md`
6. `docs/operations/AUTH_AND_SYNC.md`

- `docs/reviews/2026-09-29-operational-consensus.md`: preserved agreed proposal.
- `docs/reviews/2026-09-30-dossier-retrospective.md`: source-grounded historical coverage.
- `scripts/dockit-workspace.py`: upstream portable task-record validation.
- `scripts/dockit-session-gate.sh`: session-aware Claude documentation gate.
- `docs/integrations/CODEX.md`: optional Codex hook integration.
- `docs/PRE_PUSH_GATES.md`, `scripts/pre-push-hook.sh`, `scripts/dockit-install-pre-push-hook.sh`: upstream opt-in default-branch pre-push gate (DocKit 4.29.0+); sources only, not installed or adopted here.

Dossier language correction and delivery: `docs/operations/DOSSIER_LANGUAGE_2026-09-30.md`.

Spanish Dossier delivery receipt: `docs/operations/DOSSIER_LANGUAGE_2026-09-30.json`.

Bounded Dossier audit closure and upstream review: `docs/operations/DOSSIER_AUDIT_CLOSURE_2026-09-30.md`.

## Operator clarity - 2026-10-01

The managed `operator-clarity` block in `LLM_START_HERE.md` governs visible status and roadmap changes.

Operator-clarity delivery evidence: `docs/operations/OPERATOR_CLARITY_2026-10-01.md`
and its sanitized JSON receipt.

- `docs/operations/M0_ACCEPTANCE_2026-10-01.md`: Carlos's acceptance of M0 on computer and Android, next M1 preflight and the retained Dossier publication gate.

- `docs/operations/DOSSIER_M0_CLOSEOUT_2026-10-02.md`: M0 acceptance in the shared reader, meaningful closeout protocol and complete recovery evidence.

M1 preparation: `docs/operations/M1_PREPARATION_2026-10-07.md`; task custody: `docs/llm/work/m1-preparation-20261007.json`.

- `docs/operations/M1_DELIVERY_2026-10-07.md`: package/reader/recovery receipt; device acceptance stays separate.

## Idea continuity

- `docs/IDEA_CONTINUITY.md`: shared capture, recall and closeout rules.
- `docs/llm/IDEA_INDEX.json`: project-owned references, untracked ideas and bounded coverage batches.
- `scripts/dockit-ideas.py`: pinned structural and baseline validation.
