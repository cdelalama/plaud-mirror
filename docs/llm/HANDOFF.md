Last Updated: 2026-12-04 - Claude Code (claude-fable-5-2) (DocKit 4.30.0 adoption, source 0.18.3, tooling only; historical observations preserved).

<!-- doc-version: 0.18.3 -->

## LLM-DocKit 4.30.0 adopted in source - 2026-12-04

Publication receipt: d80316c is on origin/main (0.18.3). The validated Dossier
no_change assessment retained local L9 and shared revision 9. Media2Text owns
the STT implementation, published separately as 0.44.0 at 4bc6dfd. No NAS
installation occurred. Required private audit/rollback evidence is retained
with project ownership and a 2027-01-03 retention review.

Last Updated: 2026-12-04 - Claude Code (claude-fable-5-2), executor; the GPT
parent session audits and owns publication. Carlos asked first for the latest
LLM-DocKit. This checkout moved from 4.28.1 (cc8a3e8) to 4.30.0 (25b6282) by a
full sync without `--force`: new version-bump, validator and trace-check bytes
and the opt-in pre-push gate sources. No Git hook was installed, no project gate
was adopted and the local "DocKit 4.9.1" Trace wording is preserved. Source is
0.18.3, tooling and documentation only; the NAS keeps running 0.18.2 and nothing
was built or deployed. Receipt: `docs/llm/DOCKIT_ADOPTION.md`.

The same instruction asks for the new OpenAI transcription model and for key
rotation. Plaud Mirror holds no speech-to-text provider code or key; that work
belongs to Media2Text (`youtube2text`) and is recorded there. Nothing changes
in the Plaud Mirror product for it.

The reviewing parent session (Codex/GPT) ran the upstream LLM-DocKit self-test
in its own repository (160 passed) and publishes this adoption; the executor
did not commit. Validation here: version sync OK (27 targets), session
validator exit 0, idea check pass against the explicit baseline 5690306, and
`npm test` exit 0. Next step: none for this adoption; the open product work
recorded below keeps its own priority. Dossier assessment: no_change
(tooling-only adoption; no milestone, decision, priority or operator next
action changed).

## Sync stopped by the Plaud 4.0 account migration - 2026-12-01

Last Updated: 2026-12-01 - Claude Code (claude-opus-5-5). Carlos noticed sync had
stopped. Read-only diagnosis on the NAS: since the runtime restarted after the NAS
incident (2026-11-26 16:33 UTC) every 15-minute run reports 0 Plaud recordings.
Plaud migrated the account to 4.0; the legacy listing `/file/simple/web` answers
HTTP 200 with `status -1800907` ("Account migrated to 4.0"), which the client
parsed as an empty list, so health and the protocol status stayed "ok". The 4.0
listing works with the same token: 977 items, 963 already mirrored (`of_` +
legacy id), 14 new recordings from 2026-11-19..26 missing; 13 older local rows
are absent from the 4.0 listing and must not be inferred as upstream deletions.
0.17.3 adopts LLM-DocKit 4.28.1 (full sync). 0.18.0 (D-029) moves listing,
detail and downloads to the 4.0 file API, fails closed on any non-zero Plaud
status, verifies downloads (detail identity, HTTP 200, declared size, non-empty,
HTTPS storage host, no redirects), refuses upstream deletion (501) and device/
scene filters (400), and degrades the protocol status (`upstream-inventory`,
`sync-freshness`, `sync-failures`; severity `critical` is the alerting contract
for Sentinel SEN-MON-027). Audited by Codex gpt-6.2-astra and Gemini 4 Neon
XHigh.

Deployment receipt (2026-12-01): NAS runs 0.18.2
(`registry.lamanoriega.com/plaud-mirror:0.18.2@sha256:8b9788f8e8f1f7fb2655fe81c0c882aa0c223cbac20832eca714e0915d680e9b`,
Doppler `plaud-mirror/prd` PLAUD_MIRROR_IMAGE). Coherent pre-upgrade backup
`app.db.backup-20261201T121333Z-v0180-pre-upgrade` (integrity ok, 978 rows)
retained as the rollback point. On 0.18.0, before its first run, the protocol
status read degraded/critical ("Plaud reports 0 recordings while 977 are
mirrored locally") - the detection that was missing for five days. First 4.0
sync 12:29 UTC: Plaud 977, 14 recordings recovered (13 `f_` + 1 `of_`,
2026-11-19..26, 257.6 MB, files verified), 0 failed; status ok 977/977.
Validation: health/session auth required, operator login -> Range 206
audio/opus on a recovered recording -> logout. 0.18.1 was published with a
failing test and never deployed (0.18.2 fixes it). Rollback: 0.18.0 digest
`sha256:6695ffef...`; the 0.16.1 image cannot read a 4.0 account.

## Workspaces clean up behind themselves - 2026-11-23

Last Updated: 2026-11-23 - Claude Code (claude-opus-5-5). Carlos asked why this
repository had so many branches and wanted everything in `main` with the rest
deleted, and a protocol that never accumulates them again. All 11 branches were
already contained in `main` (the one unmerged commit, 61a1fc6, had been re-applied
as 4331dbc). Home Infra (agent-resource lifecycle decision, 2026-11-23) now requires work on the default branch and
retirement of every task workspace at closeout with ForgeOS 0.50.0
`task-workspace retire`. This release (0.17.2, tooling only) adopts the DocKit
4.22.0 `workspace-leftovers` check, accredits the three `dist/` build outputs in
`.forgeos/workspace.json`, and publishes closed records for the two legacy
checkouts. The attended retirement of the ten checkouts and their branches is
recorded below once executed. No application runtime changed.

## Agent development runtime published - 2026-11-12

Last Updated: 2026-11-12 - Claude Code (claude-opus-5-5).
Carlos confirmed he wants a development copy to work on the product. D-028's
isolated `dev-vm` runtime, staged unpublished since 2026-09-15, is re-applied
to current `main` as 0.17.0. After publication the dev-vm container is rebuilt
from this exact source and the rebuild receipt is recorded separately; NAS
production 0.16.1 is unchanged. Use
`npm run dev:agent:status` before live product work and
`docs/operations/AGENT_DEVELOPMENT.md` for the full contract. Direct URL only
(`http://dev.lamanoriega.com:3041/`); a private canonical hostname and an Infra
Portal Development tab remain optional later actions needing separate approval.

Rebuild receipt (2026-11-12 00:34 UTC): `npm run dev:agent` from the clean
`main` checkout at published `4331dbc` built image `plaud-mirror:0.17.0-development`
(`sha256:7f2637bbff09`) and recreated `plaud-mirror-development` with its existing
isolated state. Health reports 0.17.0, Plaud auth unconfigured, scheduler off and
three samples. Authenticated smoke: token save, scheduler enable and manual sync
return 403; three recordings list; a one-byte Range returns 206. NAS production
0.16.1 kept its start time, zero restarts and 952/952 coverage. The previous
image `plaud-mirror:0.16.4-development` is retained as the rollback source;
removing it is a separate decision.

## Idea continuity delivery receipt - 2026-10-07

This receipt supersedes preparation/publication-pending wording in earlier revisions.
Feature source 562ca96d57bd1b607ea897e14694c8325d7ba383 and witness 088a5eba159d5027c1dc7ae558fa5343374cd812 are published.
Existing shared Dossier 9 published and actual reader/history verified.

All four refreshed shared histories match exactly (DocKit S5, Home S16, Portal S4,
Plaud S9). All eight existing shared readers remain available; the other four
projects and every prior record are unchanged. Five Spanish views pass fifty
desktop/mobile section checks, including local Forge L6. Five Dossier histories
restore in isolation. 7 captured advisory/review rounds (49 files) also restore
from the private NAS copy with exact per-file and strict-manifest verification.
These are same-NAS recovery observations, not physical independence.

DEV global guidance and the pinned capture hook are installed; actual hook
capture passes with zero new recorded errors. Historical hook errors remain
unclassified. Seven clean primaries advance; dirty ForgeOS Live Now is preserved.
The new continuity CI passes in all eight repositories. Media2Text's two current
version prose fields are corrected; complete CI37643367525 passes. Portal's
general dependency audit still fails on unchanged dependency bytes; its owner
retains that separate application-release gate. No product runtime was deployed.

Home publication exceeded the standard client's 25-second acknowledgment deadline.
Direct status/read proved the exact publication and preserved history; no mutation
retry or duplicate was made. Shared backup used a bounded task read-only transport.
Plaud S9 exceeds the unchanged standard backup endpoint's 2MB pilot cap. A bounded
project-only read-only custody archive under the publisher flock restored exactly,
including every historical read; the installed transport/cap remains owner work.
No source allowlist, registry admission, security role or disclosure scope changed.

Independent actual-view/delivery review: exact Opus 5.5/high DELIVERY_GO,
session 3677ad88-e970-484d-aafb-648aeca229e5; actual model and native round retained.
This task closes only the implemented rule, scoped first recovery batch and bounded
delivery. All 18 initial index entries retain their original dispositions; recording
finance/Tesis requests does not implement them. The batch cursor/unknown corpus,
Windows/fleet, physical independence and existing product gates remain open.
Dossier assessment: no_change for these closing receipts; current approved captures
already represent the meaningful continuity adoption. No recursive snapshot.

Next: Apply the continuity rule in ordinary sessions and recover the next declared historical batch when relevant. Retain this checkout and private evidence; existing product priorities, physical recovery and Windows/fleet acceptance remain separately owned.

## Idea continuity publication witness - 2026-10-07

Source 562ca96d57bd1b607ea897e14694c8325d7ba383 (version 0.16.12) is published. The new idea-continuity
CI passes in all eight adopters. DEV guidance is installed for Codex, Claude and
the source root; the reviewed ForgeOS capture helper is installed at its pinned
version. A real completed advisor session was captured through the configured
hook and verified. Its new-error count is zero; the retained legacy error log
remains unclassified. Exact Opus 5.5/high returned CONSENSUS_GO and independent
SOURCE_GO. Sixteen idea tests, fourteen capture tests and ninety-six DocKit
regression tests pass. Coverage is the declared initial batch, not all history.

Seven clean primary checkouts were fast-forwarded; the dirty ForgeOS Live Now
primary is preserved. Windows/fleet installation and physically independent
recovery are not established. Required existing Dossier refresh/readback and the
bounded review-corpus restore are still being completed by this agent. Existing
product priorities and acceptance remain unchanged.

## Idea continuity adoption - 2026-10-07

Last Updated: 2026-10-07 - Codex.
Carlos authorized durable idea continuity across the eight reviewed projects.
Read `docs/llm/IDEA_INDEX.json` before relevant brainstorming and
`docs/llm/IDEA_CONTINUITY_2026-10-07.md` for scope, validation and delivery.
Requests/suggestions retain origins, owners and recall triggers; existing
decision registers keep sole lifecycle authority. The first historical batch is
bounded and remaining coverage stays explicit. Product priorities and runtime
remain as recorded below. Independent exact Opus 5.5/high SOURCE_GO and final eight-project checks pass.
Source publication and required Dossier readback remain separate delivery steps.

## M1 preparation - 2026-10-07

Last Updated: 2026-10-07 - Codex.
Carlos authorized M1 preparation with exact Opus consensus and independent audit.
Fresh read-only evidence proves a post-M0 recording (October 2, 14:39 Madrid,
6m11s) already completed through Plaud and Media2Text. Reuse its verified note:
incremental transcription cost USD 0. The separate one-note package and Spanish
LEEME are delivered to the private NAS folder and byte-verified. Exact Opus
consensus is GO with R1-R4 applied; independent SOURCE_GO/RENDER_GO/DELIVERED_GO
are recorded. Portal 0.34.2 serves verified L8/S8 with seven old revisions preserved. Package: Media2Text-private/M1-20261007/Prueba-M1-20261007.zip.
M0 remains done; M1 is in progress, not accepted on the two devices yet.
Carlos now opens the new note on computer and Android and confirms recognition,
reading, phrase search and offline use on both devices. The agent owns delivery
and documentation. M2 then owns daily reliability and note-update delivery;
M3, base phases and connection waves retain their separate obligations.

The already enabled Plaud path automatically processes new recordings; today's
preparation neither enabled it nor called a provider. A new requested paid test
needs prior recording/specification and cost approval; that is not a global
approval interlock on the existing automatic path. Do not ask Carlos to make
another recording before that scope is explicit. Current 30-day internal ledger:
USD 21.050780 of 25, 2,288.1286 of 3,000 minutes, zero unresolved reservations.
The chosen result has one completed October 2 reservation estimated USD 0.056970;
this is not a vendor invoice. No cap, provider, runtime or frozen contract changed.
See docs/operations/M1_PREPARATION_2026-10-07.md and
docs/operations/M1_DELIVERY_2026-10-07.md. Older dated observations below are retained history.

## Dossier closeout correction - 2026-10-01

Last Updated: 2026-10-01 - Codex.
Meaningful Dossier changes are an agent-owned delivery step, without an operator
reminder. Preserve source scope, review and immutable history; receipt-only
commits do not trigger another capture. Plaud M0 acceptance is delivered as L7/S7. M1 next
action is agent connection/provider/cost preparation, not paid processing.
Delivery, actual reader and complete backup/restore pass; see
docs/operations/DOSSIER_M0_CLOSEOUT_2026-10-02.md.
Other project priorities and runtime acceptance remain unchanged.


Historical delivery (2026-10-01): Portal 0.33.7 served Spanish Plaud L7/S7 with M0 accepted on
computer and Android and the agent-owned M1 preparation next. All six earlier
revisions remain exact. Reader headroom and complete archive/restore passed.
See docs/operations/DOSSIER_M0_CLOSEOUT_2026-10-02.md. The standard 2 MB backup
API limit and independent physical recovery remain separate follow-up.


## Operator clarity and roadmap continuity - 2026-10-01

Last Updated: 2026-10-01 - Codex.
Carlos requires actionable operator status across projects. The managed
operator-clarity rule is selectively adopted; author/reviewer must inspect
current usefulness, one named next action, observable completion and the fate
of earlier work after priority changes. Existing priorities and runtime gates
remain. Source and installed-policy review are tracked in REVIEWS.md.

M0 accepted by Carlos on 2026-10-01: notes work on computer and Android, in
response to the explicit reading/search/offline question. Receipt:
docs/operations/M0_ACCEPTANCE_2026-10-01.md. Next agent action: check the
connection and current cost limits before preparing one new-recording M1 test.
M0 is complete; M1-M3 are proposed next. Base phases and connection work remain
retained obligations, not completed or newly activated parallel execution.

# LLM Work Handoff

This file is the live operational snapshot. Durable rationale lives in `docs/llm/DECISIONS.md`. Phase boundaries live in `docs/ROADMAP.md`.

## Current Status

- Last Updated: 2026-12-01 - Claude Code.

Plaud 4.0 migration (2026-12-01): repaired. Production 0.16.1 had mirrored nothing since 2026-11-26 (legacy listing `status -1800907` read as empty). NAS now runs 0.18.2 (D-029); the 14 missing recordings (2026-11-19..26) were recovered on the first run and status is ok 977/977. Monitoring degrades to critical on an empty/stale/failing listing, and Sentinel SEN-MON-027 (0.40.0, active on the Pi since 2026-12-01) alerts by Telegram on critical, stale or unreachable status. DocKit 4.28.1 adopted in 0.17.3.

- Last Updated: 2026-11-23 - Claude Code (workspace clean-up only).

Workspace clean-up (2026-11-23): Home Infra agent-resource lifecycle decision (work on `main`; retire task workspaces at closeout). DocKit 4.22.0 `workspace-leftovers` adopted selectively; build outputs accredited in `.forgeos/workspace.json`; ten legacy task checkouts and their branches are retired with ForgeOS `task-workspace retire` after Carlos reviews the dry-run plans. No application runtime or roadmap change.

- Last Updated: 2026-11-20 - Codex (shared tooling only).

Shared tooling maintenance (2026-11-20): adopted reviewed LLM-DocKit aa04548 disposable-runtime lifecycle and advisory receipt checks. Undeclared runtime coverage is unproven. No application runtime or roadmap acceptance changed. See docs/RUNTIME_LIFECYCLE.md.

- Last Updated: 2026-10-01 - Codex
- Source 0.16.10 clarifies M0 and roadmap continuity under the shared policy;
  it adds no runtime behavior. The prior DocKit 4.18.1 adoption remains, with the
  selectively adopted 4.18.3 operator-clarity/closeout rule; this is not full template identity.
- Portal 0.33.7 serves Spanish Plaud L7/S7: M0 done, M1 proposed next; 28
  milestones, 30 decisions (29 accepted and one proposed), 24 changes and 35
  pinned sources. L1/S1 through L6/S6 remain immutable and readable. Receipt:
  docs/operations/DOSSIER_M0_CLOSEOUT_2026-10-02.md.
- Local capture submission: deferred and explicit shared publication are separate
  facts. Preserve native receipts; see docs/operations/DOSSIER.md.
- Plaud NAS runtime remains 0.16.1; Media2Text remains 0.39.3. Read-only Docker
  inspection on October 1 confirmed unchanged producer containers and September 19
  start times. The earlier Portal 0.33.7 deployment remains unchanged; this
  closeout changed only two Dossier CPU ceilings. No replay or provider call.
- September 29 counts (770 mirrored; 76 transcribed, 72 failed, 622 not sent)
  remain historical observations, not fresh production counts.
- D-004 records the September 30 watch-only review of OpenPlaud/Riffado and
  plaud-toolkit. D-019 cookie/session adaptation remains open; no upstream
  implementation is imported. Report CI and Upstream Watch separately.
- S7 capacity gate satisfied: seven-record read 10.259 seconds and complete
  archive restores all seven records exactly. Standard backup API limit remains;
  this does not establish recurring or independent disaster recovery.
- Scope and verification: docs/operations/DOSSIER_AUDIT_CLOSURE_2026-09-30.md.
  The historical partial-onboarding spot-check does not supply a current GO.
- Carlos supplied the subsequent full-onboarding audit at 21:18:27 UTC; it
  approves the prior closure. Architecture/unused password TTL wording is
  clarified without changing auth behavior or rewriting historical receipts.
- M0: Carlos chose both desktop and mobile. Media2Text owns the offline
  Markdown preparation and records its local delivery in
  docs/operations/M0_MARKDOWN_READING.md in that repository. September 30, 21:35 UTC
  read-only inventory: 76 v1 records, 75 eligible and one provenance exclusion.
  Existing web reading/download passed 1440/390 viewport checks. Separately,
  Carlos confirmed notes work on both actual devices on October 1; M0 is complete
  by operator acceptance, not by inferring success from viewport checks.
- Next: the agent checks the connection and current cost limits for one M1
  recording, then prepares that bounded test. Later proposals remain M2 daily
  reliability and M3 Cortex. Phase 3/5/6 acceptance and independent physical
  recovery remain open. No producer/runtime/provider change is included.


## Trace Anchor

- Role: executor
- Sent: 2026-10-07 12:45:42 CEST (10:45:42 UTC)
- Subject: prepare a verified post-M0 note with zero incremental transcription cost.
- Resulting state: version=0.16.11; M1 in progress; independent audit and Dossier pending.
- Repo state: isolated work/m1-preparation-20261007, task-scoped documentation changes.
- Validation: fresh read-only identity and economics; coherent 104-record collector; 75 old hashes preserved; repeat export identical; one-note ZIP NAS readback.
- Next gate: agent completes independent audit and Dossier, then Carlos reads the October 2 note on computer and Android.
- Dossier: existing Plaud L7/S7 retained; meaningful M1 refresh required, not yet published.

## Historical Trace Anchor

- Role: executor
- Sent: 2026-10-02 00:40:19 CEST (22:40:19 UTC)
- Subject: published source 42c080c and actual L7/S7 M0 closeout delivery.
- Resulting state: version=0.16.10; M0 visible as done; M1 preparation is next.
- Repo state: published source on main; bounded delivery receipt being recorded.
- Validation: exact Opus source/curation review, four owner validators, actual
  390/1440 px reader, complete seven-record archive/restore; runtimes unchanged.
- Next gate: agent checks the M1 connection/provider/cost; processing requires
  Carlos's recording and cost approval.
- Dossier: L7 local:9d8587c822942776c6add826b2f083bd1f51006b500d25ef96d70cbed5bb6e91;
  S7 shared:53b5fb0388ca2129d80585eedd1506dcb8b9e2aff3616c07036831c7db0dab2e, actual API/browser verified.

Previous operator-acceptance trace (before S7 publication):

- Role: executor
- Sent: 2026-10-01 22:24:08 CEST (20:24:08 UTC)
- Subject: Carlos accepts M0 reading on computer and Android.
- Resulting state: version=0.16.10; M0 accepted by operator; M1 preflight is next.
- Repo state: bounded receipt updates on clean main baseline 65ffa2a; Media2Text baseline 9d0d0f8.
- Validation: explicit operator reply to the reading/search/offline question; documentation checks pass.
- Next gate: agent checks one-recording connection and budget; no provider call is authorised by acceptance.
- Dossier: L6 and shared S6 remain the earlier immutable open-M0 snapshot; before S7 retain the reader/backup capacity gate.

Previous reader-delivery trace:

- Role: executor
- Sent: 2026-10-01 17:46:20 CEST (15:46:20 UTC)
- Subject: Shared operator clarity and verified Portal reader/Plaud S6 delivery.
- Resulting state: version=0.16.10; reader delivered; M0 device acceptance open.
- Repo state: source and receipt published; final current-status reconciliation on managed task branch.
- Validation: exact Opus source/curation/render GO; 195 tests, 32 browser checks, six-record archive restore and unchanged producers.
- Next gate: Carlos opens LEEME; ForgeOS/Portal resolve reader and backup capacity before S7.
- Dossier: local L6 local:9684b148e6d5062b80000b01832ad69579f6206b7d59f193b0df0b1fc6cd0e2e;
  shared S6 shared:04aee2be34e6815da046799f479d6804903497ec0d05efd9b4b7a1eefb965c59, exact API/browser verified.

Previous preparation trace:

- Role: executor
- Sent: 2026-09-30 23:35:27 CEST (21:35:27 UTC)
- Subject: Desktop/mobile M0 preparation and complete-audit acknowledgement.
- Resulting state: version=0.16.9; documentation follow-up; NAS unchanged.
- Repo state: managed work/m0-reading-followup-20260930 from published a577528.
- Validation: fresh Media2Text read-only inventory and browser viewport checks;
  exact source review and document validators recorded in REVIEWS.
- Next gate: Media2Text private transfer and real-device M0 acceptance.

## Historical Status - superseded by Current Status above

Historical scope: all sections below retain earlier session evidence and plans,
including Next Session, Testing Notes and Trace Anchor. Their dates, counts and
model preferences are not current instructions. The current synopsis and the
exact Opus 5.5 high review policy in LLM_START_HERE.md take precedence. Existing
safety boundaries and unresolved acceptance requirements remain in force.

- Last Updated: 2026-09-23 - Codex (DocKit fleet update).
- Source tooling: DocKit 4.16.3 adopted; see `docs/llm/DOCKIT_ADOPTION.md`.
  Existing project work and runtime acceptance remain authoritative below.


- Last Updated: 2026-09-14 - GPT-5 Codex
- Session Focus: **accepted NAS runtime and completed horizontal
  reconciliation.** Source/host patch `v0.16.2` is published at `9d6bce7` and
  CI run `34793046331` passed without an image. Its corrected verifier passed
  against the unchanged immutable `v0.16.1` NAS container. NAS `edge-caddy`
  now routes the canonical hostname to loopback; direct and canonical
  authenticated runtime/Range checks pass at 720/720. First NAS-owned PT15M
  run `16e03fb1-7b56-4854-81d1-6a8dfa85bfc4` completed with zero work and
  zero failures. The `dev-vm` writer was stopped with `restart=no` before
  cutover; its control state and quiesced SQLite backup are retained, but its
  recording tree, retired container, local Plaud image, and dependencies are
  now absent.
  `v0.16.3` changes only owner truth to `host_id: nas` and Doppler
  `prd` references so Home Infra/Portal can reconcile; it created no image,
  restart, copy, replay, Cortex delivery, provider spend, Home Infra Protocol
  change, or ForgeOS change. The same restricted exact Opus 5.1/high session
  first caught and then confirmed closure of two stale HANDOFF hazards; its
  remediated pass returned GO with no blocker, high, or medium finding and no
  subagent use. Published `v0.16.3` source `ffe28e9` passed CI run
  `34794162860`. Home Infra `0.34.18` commits `f82fb02` and `0519d45` now
  project Plaud Mirror as the canonical production service on NAS. The final
  input sync used backup
  `/share/Container/compose/infra-portal/input-backups/20260914T012258Z-before-0519d45`
  and did not restart Infra Portal, Plaud Mirror, or edge-caddy. Portal
  provenance reports catalog source `0519d45`, Plaud contract source
  `ffe28e9`, and no warnings; the service is up at HTTP 200 and the sync job is
  current on host `nas` with exact 720/720 coverage. The same restricted exact
  Opus 5.1/high session returned GO on the documentation closure with no
  blocker, high, or medium finding and no subagent use. On 2026-09-14 the
  operator explicitly authorized exact-target dev-vm audio cleanup after a
  fresh checksum dry run compared every 1,441 file and 12,209,691,055 bytes
  with zero created, transferred, missing, extra, or changed file. Exactly
  `/home/cdelalama/src/plaud-mirror/runtime/recordings` was emptied;
  `runtime/data` was untouched. Dev-vm root usage fell from 93% / 8.5 GB free
  to 83% / 20 GB free. NAS remained healthy at 720/720 with the same file
  count and bytes. No independent NAS backup was verified before cleanup, so
  NAS is now the sole verified audio copy. The same restricted exact Opus
  5.1/high session returned GO on this closure with two LOW completeness nits,
  both adopted, and no subagent use. A second explicit GO retired only
  `node_modules`, container `f48768df...`, and image `10df2649...`; Docker
  events show one container destroy, one image untag/delete, and no volume
  destroy. The checkout fell from 211 MiB to 55 MiB and root used bytes fell by
  515,215,360. All 15,594,388 bytes of `runtime/data`, `.env`, Git/source, and
  the empty recordings directory remain. The pre-NAS database backup and
  `secrets.enc` hashes are unchanged and match NAS copies. This is the only
  off-NAS Plaud custody pending a recoverable backup, not current state or a
  runnable rollback. Unrelated dev-vm growth left root at 91 percent; global
  Docker cleanup is not authorized here. Next: establish and restore-test a
  recoverable NAS backup, then continue observation and the generic-webhook
  drill.
- Previous Session Focus: **v0.13.1 shutdown hardening is deployed and reconciled.** The scheduler now
  makes `stop()` terminal for callbacks already queued in the event loop, and
  every HTTP app test registers unconditional cleanup. Production runs clean
  source `d00ca3e`. The protocol snapshot still maps
  the active scheduler's exact `nextTickAt` to optional
  Home Infra Protocol 0.10.0 `next_run_at`, omits it when no plan exists, and
  leaves freshness and severity unchanged. Home Infra 0.6.10 input `015d7ee`
  is synchronized, and Infra Portal 0.20.2 observes the current future
  `nextRunAt` with no provenance warnings.
  Final independent Fable audit returned GO with no blockers and reproduced all
  194 tests. Same-instance stop/start while an old callback is already queued
  remains a theoretical reuse hazard, but production always replaces the
  stopped scheduler instance; harden it only in a separate future patch.
- Previous Session Focus: **v0.12.0 integrity release is deployed and reconciled.** The operator's
  first real deletion on 2026-07-15 exposed that v0.11.2 accepted any HTTP 2xx
  as mutation success and mixed a historical tombstone into current Plaud
  coverage. v0.12.0 accepts only empty or explicit status-zero mutation
  responses, journals deletion operations/events around side effects,
  reconciles uncertain DELETE outcomes before any retry, and blocks Restore
  while an operation is unresolved. Full sync now commits a generation only
  after physical artifact checks, so current remote coverage partitions
  exactly while local-only rows and tombstones remain separately observable.
  The UI exposes a retry-only pending state and keeps destructive controls at
  full contrast. SQLite/API changes are additive and backward compatible.
  Runtime source `8df5c35` passed 190 tests (160 Node/integration + 30 web),
  build/typecheck, dependency audits, visual checks, DocKit, CI, and a
  consistent SQLite backup before Doppler-wrapped deployment. The live
  zero-download full sync reports 626/626 current Plaud rows mirrored, zero
  dismissed/missing/local-only, and one confirmed upstream deletion retained
  as a local tombstone; the legacy row was imported as a confirmed operation
  event. Docker, Plaud auth, PT15M scheduling, SQLite integrity, warnings,
  outbox, and the public protocol snapshot all pass. Home Infra 0.6.6 at
  external commit f161f39 is synchronized to NAS; Infra Portal provenance has
  no warnings and observes `ok/none`, not stale. Home Infra Protocol and Infra
  Portal required no code change. Plaud-first delivery to Media2Text is now
  operator-ratified, but the producer review of Media Intake v1 at Media2Text
  commit `c982ced` returned REQUEST CHANGES before implementation. D-022 and
  the formal review require collection-aware identity, authenticated artifact
  fetch, pinned artifact lifetime, and durable completion/status reconciliation
  back to Plaud Mirror so the product can show exact transcription coverage.
  No adapter, endpoint, canary, runtime change, or additional real deletion was
  invoked.
- Previous Session Focus (2026-07-10, v0.10.7 soak activation): Physical reconciliation examined
  all 619 Plaud recordings with zero candidates/failures. The contract now
  declares Home Infra Protocol 0.7.1, `internal-loop`, `cadence: PT15M`, and
  `stale_after: PT2H`. Runtime v0.10.7 is deployed Docker healthy and the first
  automatic tick completed at `2026-07-10T23:29:46.825Z` only after its sync
  run finished: 619 examined, 0 matched/downloaded/failed, producer `ok/none`,
  Portal `stale=false`. Both Node 20 timeout
  regressions now keep the event loop alive until their unref'ed abort timers
  fire; runtime behavior is unchanged from `v0.10.4`. Scheduled ticks now
  await their mirror run; whole-run cancellation defaults to one hour and
  reaches Plaud calls/audio streams; pagination is bounded; outbox setup errors
  requeue claims and all eight waits precede a ninth final attempt; SIGTERM
  drains work before SQLite closes; compose has a healthcheck; full and
  production dependency audits are clean. The 3-5 day soak is now running.
- Previous Session Focus (v0.10.3 patch): atomic audio replacement, physical
  artifact reconciliation, candidate failure isolation/accounting, and HTTP
  409 for backfills colliding with active sync.
- Previous Session Focus (v0.10.2 patch): evidence gate with Node 20 CI, web
  typechecking, automatic Node/integration test discovery, Docker-context
  hygiene, idle scheduler-run polling, and a timing-stable Library test.
- Previous Session Focus (v0.10.1 patch): sync progress no longer counts
  disabled-webhook delivery as skipped sync candidates. The deployed dev-vm
  runtime reports auth healthy and 606/606 mirrored; the latest corrected run
  records `downloaded=21` and `skipped=0`.
- Previous Session Focus (v0.10.0 minor): Plaud recording sync now publishes the Home Infra Protocol contract/status surface. This did **not** rewrite the Plaud sync engine: the existing scheduler/manual sync/backfill/outbox flow remains the producer. New `infra.contract.yml` declares `plaud-mirror-recordings-sync` as a `home-infra-protocol` `sync_jobs[]` entry; `packages/shared/src/protocol.ts` models the status snapshot; `apps/api/src/runtime/protocol-status.ts` maps existing `ServiceHealth` into protocol checks; and public routes `GET /api/protocol/sync-jobs/plaud-mirror-recordings-sync/status` plus alias `/api/protocol/status` return a sanitized snapshot for Infra Portal/Hermes consumers. Home Infra commit `5df02e3` registers the contract and the NAS portal input sync copied Plaud Mirror contract source `fcbb7d9`; Infra Portal `/api/sync-jobs` now includes `plaud-mirror-recordings-sync`.
- Previous Session Focus (v0.9.6 patch): LLM-DocKit 4.9.6 adopter sync, no runtime deployment. Applied the 4.9.6 sync from `~/src/LLM-DocKit` and kept the useful upstream guardrails: HISTORY format defaults to `any` with strict dash/no-dash opt-in, version tooling supports `json-version`, `yaml-info-version`, and `package-lock-version`, and Trace v1.3 requires seconds in chat `Sent` headers plus stale-read re-verification guidance. The raw sync again dropped Plaud Mirror's local validator checks (`handoff-start-here-sync`, `prose-drift`, `unabsorbed-artifact`) from the copied `scripts/dockit-validate-session.sh`; they were reinserted before commit. `scripts/test-validator.sh` reports 32 smoke cases, including the intentional upstream rule that HANDOFF Trace Anchor commit times may omit seconds while chat `Sent` headers must include seconds. `docs/version-sync-manifest.yml` tracks `package-lock.json` via `package-lock-version`, raising version-sync from 21 to 22 targets and clearing the stale lockfile version.
- Previous Session Focus (v0.9.5 patch): mobile operator shell made usable. The `v0.9.0` redesign and `v0.9.1` full-viewport shell still behaved too much like desktop on phones: the mobile rail hid labels and showed only icons, the status strip occupied too much vertical space, and Library row actions could fall to the lower-left of a mobile row. v0.9.5 keeps backend routes, auth, sync, storage, scheduler, webhook, secrets, and `.env` behavior unchanged while adding a labeled mobile view selector (`Vista` / `View`), replacing the large mobile status strip with one compact chip row, and pinning Library dismiss/restore actions to the top-right on narrow screens. Tests: 154 (127 Node/integration + 27 web). Runtime state after deploy: container and `/api/health` report `0.9.5`, auth healthy, EU API base, catalog complete at 580/580, operator lock armed.
- Previous Session Focus (v0.9.4 patch): Library playback and scrolling fixed in the redesigned panel. The `v0.9.0` Library had two operator-visible regressions in the full-viewport shell: Compact Play only toggled React state and did not start the native audio element, and the recordings list did not own a reliable scroll area. v0.9.4 keeps the backend and data contracts unchanged while making each playable row keep a real `<audio>` in the DOM, calling `audio.play()` inside the compact button's user gesture, pausing stale rows when another row starts, widening Full-mode player rows on desktop, and giving Library a table-owned scroll region under its fixed header/toolbar/pagebar. Tests: 153 (127 Node/integration + 26 web). Runtime state after deploy: auth healthy, EU API base, catalog complete at 517/517, operator lock armed.
- Previous Session Focus (v0.9.3 patch): DocKit trace protocol merged without losing local guardrails. A raw LLM-DocKit sync landed in the working tree after v0.9.2 and added trace-protocol scaffolding, but also removed Plaud Mirror's local governance protections: `handoff-start-here-sync`, `prose-drift`, `unabsorbed-artifact`, and `json-version` package-manifest handling. v0.9.3 keeps the useful upstream pieces (`LLM_START_HERE.md` Trace Protocol section, bootstrap Trace guidance, validator `trace-protocol` check, read-only skip refinement, and smoke tests) while restoring the local extensions. `scripts/check-version-sync.sh` again checks 21 targets, and `scripts/dockit-validate-session.sh --human` reports 12 checks: the previous 11 plus trace-protocol, skipped unless explicitly enabled in `.dockit-config.yml`. `scripts/test-validator.sh` passes 17/17.
- Previous Session Focus (v0.9.2 patch): Main sync action now downloads the displayed missing count. Live investigation showed the Main cockpit button was not broken by Plaud or auth: it inherited the Historical Backfill form's conservative draft `limit=1`, so a click could examine the full Plaud catalog while downloading only one missing recording. `apps/web/src/App.tsx` decouples Main from the Backfill draft: Main computes the displayed missing count from health, sends that count to `POST /api/sync/run` capped at the existing 1000-item backend ceiling, forces `forceDownload:false`, labels the button with the exact count (`Descargar N` / `Download N`), and asks for confirmation at 25+ downloads. Backfill keeps its own `limit=1` default because it is an advanced filtered tool. Tests: 151 (127 Node/integration + 24 web). Operational full sync run `5a970a84-3f44-4602-b727-3d1d12179349` completed with `examined=514`, `matched=165`, `downloaded=165`, `skipped=165` (webhook skipped because no webhook is configured), `enqueued=0`, and no error; health/SQLite show `recordingsCount=514`, `plaudTotal=514`, missing `0`.
- Previous Session Focus (v0.9.1 patch): full-viewport operator shell + documentation drift cleanup. The `v0.9.0` redesign copied the standalone reference frame too literally, rendering production as a centered 1240px card on a grey presentation canvas. `apps/web/src/styles.css` removed the outer card frame (`max-width`, page padding, border, radius, shadow), made the operator frame fill `100vh`/`100%`, kept the 212px rail pinned to the left edge on desktop, and let `.operator-content` own vertical scrolling. Existing screens, components, copy, endpoints, auth/reconnect flows, and mobile breakpoints stayed intact. Tests: 150 (127 Node/integration + 23 web). Follow-up drift cleanup made the docs consistently describe `v0.9.1` as current, left `v0.9.0` only as historical redesign context, and corrected live launch commands to the Doppler-wrapped compose form.
- Previous Session Focus (v0.9.0 minor): reference-driven operator panel redesign. Absorbed `docs/design/reference/plaud-mirror-panel-standalone.html` into the real React/Vite panel without backend API changes or secret/env edits. The panel now uses the dense light-console visual system from the reference (212px rail, Archivo/Space Grotesk/JetBrains Mono, green accent, state colors) and real five-screen navigation: Main, Library, Backfill, Configuration, Operations. Existing capabilities stay wired: operator login, health/status, Chrome-extension reconnect + manual token fallback, scheduler/webhook config, sync/backfill, recordings playback/dismiss/restore, outbox retry, and errors/runs. Added ES/EN operator chrome persisted in localStorage. Tests 148 -> 150 (127 Node + 23 web).
- Previous Session Focus (v0.8.1 patch): backend Plaud validation fingerprint aligned with Plaud Web. The operator proved the extension-captured EU user token is valid in the Plaud Web console, while the backend received an HTML `403` from Plaud/Cloudflare. Diagnosis: token and region were correct; the stale server-side Plaud request context was the mismatch (`Origin/Referer: https://app.plaud.ai` plus custom `plaud-mirror-phase1/...` user-agent). Fix: `PlaudClient` now sends `Origin/Referer: https://web.plaud.ai`, a browser-like Chrome UA, and browser `sec-fetch-*` headers. Extension flow unchanged. Tests 147 -> 148. Earlier v0.8.0 below.
- Previous Session Focus (v0.8.0 minor): definitive Phase 4 delivery path: local Chrome extension. Post-diagnosis confirmed the v0.7.x bookmarklet was not merely flaky: React-rendered `javascript:` hrefs are replaced with `javascript:throw new Error('React has blocked...')`, so Chrome can install a bookmark that contains no Plaud Mirror capture code. Product decision: stop patching draggable bookmarklets as the recommended path. v0.8.0 adds `apps/chrome-extension/` ("Plaud Mirror Connector"), a local unpacked Manifest V3 extension that reads the active Plaud tab's user bearer (`pld_tokenstr` first, storage scan fallback), injects in Chrome's `MAIN` world, stores only the mirror origin, and redirects to the existing `/connect#token=...` capture handshake. Panel UX is now extension-first; bookmarklet is copy-only fallback. Phase 4 spans `0.7.x`-`0.8.x` at that point. Tests 145 -> 147 (126 Node + 21 web). Earlier v0.7.6 below.
- Previous Session Focus (v0.7.6 patch): bookmarklet no longer fails silently. Operator tried the v0.7.5/v0.7.x flow and reported the installed "Reconectar Plaud Mirror" bookmarklet did nothing visible on app.plaud.ai ("no me copia nada"). Fix: `buildBookmarklet` is short (<2 KB), focuses on `pld_tokenstr`, scans storage as fallback, and shows a Plaud Mirror alert for every outcome. Tests 144 → 145. This is now fallback only; v0.8.0 supersedes it as the recommended path.
- Previous Session Focus (v0.7.5 patch): friendly rejection for masked/redacted token pastes. Operator hit `Cannot convert argument to a ByteString because the character at index 7 has a value of 9679` while trying to save a Plaud token. Diagnosis: `9679` is `●`; index 7 is the first character after `Bearer `, so the pasted value was a masked/redacted token (`Bearer ●●●...`), not the real bearer. Fix: `saveAccessToken` now rejects mask characters and other header-unsafe token characters before constructing `PlaudClient` / the `Authorization` header, returning a clear 400 that tells the operator to copy the real Plaud `localStorage` token instead of a hidden/redacted field. Deploy follow-up: the Docker build hung in `npm prune --omit=dev`, so the Dockerfile now uses a separate `prod-deps` stage (`npm ci --omit=dev`) and copies production dependencies into the runtime image. Tests 143 → 144. Live dev-vm verified: container and `/api/health` report `0.7.5`, operator auth is armed, and `PLAUD_MIRROR_API_BASE=https://api-euc1.plaud.ai`. Earlier v0.7.4 below.
- Previous Session Focus (v0.7.4 patch): closed the PII/info-leak that v0.7.3 introduced, fixed stale comments. v0.7.3 put a slice of Plaud's response body into `PlaudApiError.message`, which flows into `auth.lastError` / `lastSync.error` / `lastErrors` — all on the PUBLIC `/api/health`. Reverted the message to generic (`... failed with HTTP <code>`); the body stays in `bodySnippet` and is surfaced ONLY on the authenticated `POST /api/auth/token` / `/api/connect/complete` response (operator still sees why a token was rejected, in the panel, without public exposure). Also fixed `plaud-token.ts` comments that still said "workspace token first". Tests 142 → 143. Dated 2026-06-13 per explicit operator request (commit + docs). Earlier v0.7.3 below.
- Previous Session Focus (v0.7.3 patch): fixed the persistent 403 on token validation (root cause: wrong token type + region). After the bookmarklet was fixed (v0.7.2), validating a captured token still 403'd. Diagnosis with the operator: (1) the account is **EU** — set `PLAUD_MIRROR_API_BASE=https://api-euc1.plaud.ai` (in Doppler `plaud-mirror/dev`); a US base 403s and the `-302` retry doesn't catch it. (2) the captured token was the **per-workspace token**, but `/user/me` (the mirror's validation endpoint) wants the **global user token** (`pld_tokenstr`) — 403 otherwise. Fix: `extractPlaudToken`/bookmarklet now prefer `pld_tokenstr` first, workspace token only as fallback (deliberate divergence from iiAtlas, documented in UPSTREAMS). Also: `saveAccessToken` strips quotes + `Bearer ` prefix from messy pastes, and `PlaudApiError` now includes Plaud's response body so a 403 explains itself in the panel (no more console archaeology). Tests 141 → 142. **Operator still needs to re-run the reconnect (or paste the clean `pld_tokenstr`) to finally validate** — the stored token is still the old degraded one. Earlier v0.7.2 below.
- Previous Session Focus (v0.7.2 patch): fixed the bookmarklet that did nothing (it was percent-encoded → silent syntax error). Operator reported "arrastro el marcador, lo pulso en Plaud, no pasa nada": `buildBookmarklet` wrapped the whole body in `encodeURIComponent`, so the browser ran percent-encoded text (`%7B`/`%28`) and silently syntax-errored. Now emits raw executable `javascript:` (origin single-quoted, no whole-body encode; regression-guarded in `plaud-token.test.ts`). Also: `window.open` null-check on "Reconectar Plaud" (was reporting success even when blocked), and a rewritten reconnect card — numbered Paso 1 (instalar: desktop Ctrl+Shift+B + drag / mobile copy) vs Paso 2 (usar), clicking the link now shows "arrástrame, no me pulses" instead of Chrome's javascript:-blocked error. The operator's earlier confusion (didn't know the bookmarks bar; clicked instead of dragging) drove the rewrite. 141 tests green. Operator still needs to run the (now working) reconnect to fix the Plaud token (degraded since 2026-05-13). Earlier v0.7.1 below.
- Previous Session Focus (v0.7.1 patch): UX fixes to the v0.7.0 re-auth flow from the operator's post-release audit. (1) Popup-blocker (medium): "Reconectar Plaud" now opens the app.plaud.ai tab synchronously in the click handler and mints the captureId in parallel — opening after `await` lost the user-gesture context and mobile/popup blockers rejected it, killing the "from the phone" path. (2) Added a "Copiar marcador (móvil)" button (Clipboard API + window.prompt fallback) since dragging to a bookmarks bar is desktop-only. No security-model change; capture-session handshake unchanged. Tests still 141. The operator still needs to actually run the reconnect to fix the Plaud token (degraded/403 since 2026-05-13). Prior-release focus below.
- Previous Session Focus (2026-06-11, v0.7.0): **Phase 4 entered: browser-assisted Plaud re-auth (D-019).** The operator's Plaud account is Google SSO, so it has no password and Plaud forbids adding one (`forgot-password` → "Account not found"); credentials-login is off the table for this account. The official partner API is enterprise-only; the official CLI/MCP is OAuth/browser and deferred-watch (its docs mention `presigned_url`, NOT disproven — do not claim it can't do audio). Chosen path: capture the bearer the browser already holds. New: `POST /api/connect/start` mints a single-use `captureId` (`CaptureSessionStore`, TTL 10 min); panel "Reconectar Plaud" stashes it in mirror `localStorage` and opens app.plaud.ai; a bookmarklet (extraction adapted from MIT `iiAtlas`, attributed in `apps/web/src/plaud-token.ts` + UPSTREAMS Phase 4) reads `pld_tokenstr`/workspace-token and bounces to `/connect#token=`; `ConnectPlaud` strips the fragment, reads the captureId, and `POST /api/connect/complete` consumes it (token-fixation defence) then validates+stores via `service.saveAccessToken`. Bearer lasts ~300 days → ~once-a-year tap. Manual paste stays as fallback; Telegram explicitly NOT a capture channel. Tests 130 → 141 (121 backend + 20 web). NOTE for next session: this is *assisted* capture, not unattended auto-renewal — full auto-login for an SSO account needs the official OAuth/MCP (deferred). Previous-day work below.
- Previous Session Focus (2026-06-11, v0.6.3 patch): operator's post-release audit of `b5c0028` confirmed C1/H1/H3 closed with no blockers and one low finding: `scripts/set-admin-passphrase.sh` toggled `stty -echo` without a trap, so a Ctrl-C mid-prompt could leave the terminal without echo. Fixed by saving the state (`stty -g`) and restoring via `trap` on EXIT/INT/TERM. No runtime change. The residual remains operational, not code: until the operator runs the helper and restarts with `doppler run --project plaud-mirror --config dev -- docker compose up -d`, the deployment stays open by backward-compatible design (visible in `health.warnings`); verify arming with a 401 on `/api/config` without cookie. Previous day's work below.
- Previous Session Focus (2026-06-10 - Claude Fable 5): **v0.6.0 — Phase 3 hardening release** driven by a same-day full-code security review (operator-confirmed findings C1/H1/H3). (1) **Operator access control (D-018, new):** the panel/API were exposed at `https://plaud.lamanoriega.com/` with zero auth; now `PLAUD_MIRROR_ADMIN_PASSPHRASE` gates every `/api/*` route behind a signed HttpOnly session cookie (30-day TTL; key derived from master key + passphrase so rotating either kills all sessions), new `apps/api/src/runtime/operator-auth.ts`, session routes (`GET /api/session`, `POST /api/session/login` with 5/min throttle, `POST /api/session/logout`), `LoginGate` in the panel, `auth.userSummary` redacted on unauthenticated `/api/health`. Backward compatible: unset = open + loud warning. **The operator still needs to add `PLAUD_MIRROR_ADMIN_PASSPHRASE` to `.env` on dev-vm to activate it** (env policy: agents do not write secrets). (2) **Startup crash recovery (D-013 amendment):** `initialize()` fails orphaned `running` sync runs (they deadlocked the anti-overlap guard permanently) and re-queues orphaned `delivering` outbox rows (`retry_waiting`, due now, attempts preserved — at-least-once accepted). (3) **Plaud client timeouts:** `AbortSignal.timeout` on every API call (30 s) and audio download (10 min). ROADMAP re-cut: Phase 3 = `0.5.x`–`0.6.x`, Phase 4 → `0.7.x`, Phase 5 → `0.8.x`, Phase 6 → `0.9.x+` (new section "Why Phase 3 Was Extended Through 0.6.x"). Tests 116 → 130 (116 backend + 14 web). Same session, separate commit: home-infra catalog got `environment: development` + `exposure.canonical: false` per ADR-0019 (commit `70d0bf9`). Follow-ups queued in Open Work: observability UI, scrypt KDF, Phase 4 spike of Plaud credentials login. **Closed same session as v0.6.1 (patch):** dockit-sync to LLM-DocKit 4.8.2 — new `scripts/test-validator.sh` (smoke suite 9/9), DF-039 read-only-skip + orientation glob filter merged into `scripts/dockit-validate-session.sh` while restoring the local guardrails the raw sync clobbered (`json-version` in bump/check scripts, `handoff-start-here-sync`, `prose-drift`, `unabsorbed-artifact`). Second clobber-on-sync occurrence — DF candidate for LLM-DocKit (`merge` strategy for extended scripts).
- Previous Session Focus (2026-05-14 - Claude Opus 4.7): Closing the pending LLM-DocKit 4.8 sync and infra-exposure docs left uncommitted by the 2026-05-13 Codex session, shipped here as patch release **v0.5.6** (governance/sync; no runtime change). The infra-exposure side landed earlier today as `cdelalama/home-infra` commit `dec374f` (`docs: expose plaud-mirror in infra catalog`), which registered Plaud Mirror in the catalog at the then-current v0.5.5; a follow-up bump of `home-infra/docs/PROJECTS.md` from v0.5.5 to v0.5.6 is owed alongside this release. The v0.5.6 bump itself was triggered by the pre-commit hook, since the dockit-sync output touches `scripts/*` and `.claude/settings.json` (versioned governance surface, same pattern as v0.5.4 and v0.5.5). The 2026-05-13 dockit-sync output stays intact (SessionStart hook in `.claude/settings.json`, new `scripts/dockit-bootstrap-context.sh`, extended `scripts/dockit-validate-session.sh`, yaml-merged `docs/version-sync-manifest.yml`, section-merged `LLM_START_HERE.md`); project-specific guardrails (`json-version`, D-016 `prose-drift`, D-017 `unabsorbed-artifact`) preserved through the sync. Earlier session focus preserved below for continuity.
- Previous Session Focus (2026-05-13 - Codex): Infra exposure + DocKit sync hygiene. `home-infra` is registering Plaud Mirror as an operator-visible service at `https://plaud.lamanoriega.com/` through NAS `edge-caddy` to the dev-vm backend `http://10.0.0.110:3040`. Local runtime was verified alive on dev-vm: `/api/health` returns version `0.5.5`, auth `healthy`, scheduler disabled, `recordingsCount: 345`, `plaudTotal: 391`, last sync completed at `2026-05-13T17:56:16.859Z`. LLM-DocKit upstream is `4.8.0`; this repo now has the 4.8 SessionStart hook and `scripts/dockit-bootstrap-context.sh`, while preserving project-specific `json-version`, `prose-drift` (D-016), and `unabsorbed-artifact` (D-017) guardrails that the upstream template does not carry.
- Previous Session Focus (2026-04-28 calendar tick): Single Q&A turn confirming the project sits in Phase 3 (`0.5.x`). Phase 3 runtime is feature-complete as of `v0.5.5` (continuous sync scheduler D-012, durable webhook outbox D-013, full health observability D-014); the Phase 3 exit gate ("multi-day unattended run on dev-vm with predictable recovery behavior" per ROADMAP) is **pending** — until a soak validates it, the project remains *in* Phase 3, not *past* it. Phase 4 (`0.6.x`, optional auto re-login) is explicitly deferred and may close as "rejected with rationale" if Plaud has no non-browser refresh path.
- Previous Session Focus (2026-04-27 release): `v0.5.5` ships **D-014 full** (full health observability) plus the two governance pieces planned in the morning's cross-session audit. New schema fields on `ServiceHealthSchema`: `lastErrors` (cross-subsystem ring buffer, in-memory, capped at 20 via `LAST_ERRORS_CAP`, most-recent-first) and `recentSyncRuns` (last 5 finished runs from SQLite via new `RuntimeStore.getRecentSyncRuns(limit)`, `finished_at DESC`). New `service.recordError(subsystem, message, context?)` is wired from three sources: `SchedulerManager.onTick` callback (failed ticks), `OutboxWorker.onDeliveryError` callback (both `retry` and `permanent` escalations), and the `service.runSync` catch path. The Phase 3 runtime surface is now feature-complete. Plus governance: `prose-drift` validator wrapper hardened from `WARN` to `FAIL` (one calibration release was sufficient — operator workflow is rephrase-or-baseline). New `check_unabsorbed_artifact()` ninth validator check (D-017) detects local scripts in `scripts/` and rules in `.claude/rules/` not present in `~/src/LLM-DocKit/scripts/` or `.claude/rules/`; baseline file (`scripts/.unabsorbed-artifact-baseline.json`) ships with three entries: `check-prose-drift.sh` transient with `df_id: DF-028`, `check-upstreams.sh` permanent project-specific, `external-context-triggers.md` permanent project-specific. Symmetric `forge audit` CLI lives in ForgeOS, not here. Tests 113 → 116 (102 → 105 backend + 11 web): ring buffer cap+ordering+cross-subsystem, sync-error feeds lastErrors, recentSyncRuns surfaces last 5. POSIX-shell bugs caught during script implementation (per D-017 "Revisions"): `$'\t'` ANSI-C quoting is bash-only (use `TAB=$(printf '\t')`); `grep -c X || echo 0` concatenates two zeros (use `grep X | wc -l`); sed-based JSON templating breaks on `/` literals in path strings (use Python3 read-modify-write).
- Previous Session Focus (2026-04-27 morning planning): cross-session audit with the ForgeOS-context Claude session refined the v0.5.5 scope to the three pieces shipped above, plus a post-Codex prose-drift sweep that closed eight semantic-drift sites the regex did not catch (current==current-version short-circuit). Empirical confirmation that Layer-1 catches mechanical drift but misses "deferred-to-later-version after current-version-bump" — Layer 2 (Optional Enhancement B of HOOKS_ENFORCEMENT_PROPOSAL) remains the closure path.
- Previous Session Focus (2026-04-26 release): `v0.5.4` shipped the **Layer-1 doc-drift enforcement** (D-016) after the same prose-drift class hit plaud-mirror six times in `0.5.x` despite four extensions to a passive auto-memory rule. New `scripts/check-prose-drift.sh` (POSIX sh, four rules, `--strict` / `--review` / `--update-baseline` modes, auditable baseline file with `transient_until` enforcement) is wired as the eighth validator check (`prose-drift`), `WARN` during this release, `FAIL` from v0.5.5. New global meta-rule in `~/.claude/CLAUDE.md` plus `~/.claude/hooks/check-passive-rule.sh` (PostToolUse matcher) nudges whenever a write lands in any project's auto-memory. New D-016 documents the regex-paliativo / semantic-agent two-layer cascade per `~/src/LLM-DocKit/docs/HOOKS_ENFORCEMENT_PROPOSAL.md` (RFC, draft). DF-028 written upstream to LLM-DocKit framing this episode as the first empirical demand for CE_V2 P0 ("Manifest = intención, CI = evidencia"). The script paid for itself: first run caught two real drifts (D-012 and D-014 stale `Status:` lines) — fixed before commit. D-014 full pushed to v0.5.5. Earlier session focus preserved below for continuity.
- Previous Session Focus (2026-04-26 doc-only follow-up): post-`v0.5.3` review caught D-013 + DEPLOY_PLAYBOOK drift; same-day fifth recurrence of the prose-drift class. Trigger for v0.5.4's enforcement layer.
- Session Focus (v0.5.3 release, 2026-04-26): `v0.5.3` ships the **durable webhook outbox** (D-013). Webhook delivery is decoupled from sync: each successfully-mirrored recording pushes its payload into a new `webhook_outbox` SQLite table with an explicit FSM (`pending → delivering → delivered | retry_waiting → permanently_failed`), and a dedicated `OutboxWorker` retries with exponential backoff (30s → 8h, 8 attempts, ~16h cumulative window) before escalating. The HMAC signature is recomputed at delivery time so a rotated `webhookSecret` is honoured for items still in the queue. New routes `GET /api/outbox` (failed list) and `POST /api/outbox/:id/retry`. New `health.outbox` block. New `SyncRunSummary.enqueued` counter; `delivered` keeps its original semantic and structurally stays at 0 from now on. Panel gets a new "Webhook outbox" card (counters + permanently-failed list + Retry button per row). Test count: 102 → 113 (102 backend + 11 web). Earlier session focus preserved below for continuity.
- Previous Session Focus (2026-04-26 doc sweep): same-day prose drift fix after the post-`v0.5.2` review.
- Session Focus (v0.5.2 release, 2026-04-25): `v0.5.2` adds **panel-driven scheduler configuration**. The user explicitly asked for the scheduler to be configurable from the UI ("no me interesa que esté en el .env"), so the scheduler interval moves from "env-var only" to "persisted in SQLite, settable via `PUT /api/config`, hot-applied with no restart." The env var is downgraded to a one-time seed for fresh installs. Tercer roadmap shift en `0.5.x`: outbox (D-013) → `v0.5.3`, full health (D-014) → `v0.5.4`.
- Status: `v0.5.2` shipped. Code: new module `apps/api/src/runtime/scheduler-manager.ts` with `SchedulerManager.applyInterval(ms)` (start / stop / swap-cadence in place, idempotent for unchanged values, throws below the 60 000 ms floor); `RuntimeConfig.schedulerIntervalMs` and `UpdateRuntimeConfigRequest.schedulerIntervalMs?` added to the shared schema (`.default(0)` so older clients still parse); `RuntimeStore.seedSchedulerDefaults(ms)` writes the env-var bootstrap value only when the SQLite row is absent; `RuntimeStore.saveConfig` accepts the new field and persists via the existing `settings` key/value table; `service.updateConfig` validates the floor at the request boundary (HTTP 400 for sub-floor positives), persists, then calls a new reconfigure hook so the live `Scheduler` is started / stopped / swapped via the manager; `service.setSchedulerReconfigureHook(fn)` mirrors `setSchedulerStatusProvider`; `apps/api/src/server.ts` now constructs a `SchedulerManager` unconditionally, wires both hooks, and applies the persisted interval after `service.initialize()` (env-var seed runs first); the inline `Scheduler` instantiation in `createApp` is gone. Web: new "Continuous sync scheduler" card on the Configuration tab with a live status block (state, interval, next/last tick, last reason) and a form (`Interval (minutes, 0 disables)`); helpers `formatSchedulerInput` / `parseSchedulerInput` round-trip minutes ↔ ms; `handleSaveScheduler` posts to `PUT /api/config { schedulerIntervalMs }`. Tests: 9 new (1 store round-trip + seed-only-once, 7 in the new `scheduler-manager.test.ts`, 1 service `updateConfig`). Test totals: **102** (91 backend + 11 web), up from 93 at `v0.5.1`. Doc sweep: CHANGELOG `[0.5.2]` filled (Added/Changed/Notes); ROADMAP "Current target" → `v0.5.2` and entry note rewritten to mention panel-driven config + push outbox to `v0.5.3` and full-health to `v0.5.4`; PROJECT_CONTEXT current-status rewritten to lead with the panel UX win; ARCHITECTURE status header + "What Phase 3 Adds" / "Continuous sync scheduler" / "Next Architectural Step" all updated to describe the SchedulerManager + SQLite-as-source-of-truth flow + the env var as a one-time seed; AUTH_AND_SYNC env-var matrix replaced with a unified value matrix that applies regardless of source (panel or seed) plus an explicit "to take an existing install back to disabled, set the value to 0 in the panel — removing the env var no longer changes anything" warning; API_CONTRACT route table + `PUT /api/config` example + Phase Boundary Note all updated; HOW_TO_USE "Configuring the scheduler" rewritten to lead with panel steps and demote env-var to "Optional: bootstrap from the env var" subsection; test count bumped to 102 with breakdown. HANDOFF / LLM_START_HERE kept in sync. Next session: `v0.5.3` for the durable webhook outbox per D-013.

## What Landed

- `apps/api` now serves the admin API and the built web panel.
- `apps/web` now contains the product panel for token setup, webhook config, sync/backfill controls, and recordings visibility.
- Secrets now persist encrypted at rest via `PLAUD_MIRROR_MASTER_KEY`.
- Runtime state now persists in SQLite.
- Docker launch path now exists via `Dockerfile` and `compose.yml`.
- Docker supports build/runtime base-image overrides via `PLAUD_MIRROR_DOCKER_BUILD_IMAGE` and `PLAUD_MIRROR_DOCKER_RUNTIME_IMAGE`, so this `dev-vm` can substitute another locally cached official Node base when Docker Hub is flaky. The current default is `node:24-bookworm-slim`; pentesting distributions (e.g. `vxcontrol/kali-linux`) are explicitly not an acceptable substitute.
- The fallback Docker path now avoids `apt` entirely and builds with `corepack npm`, which removes the network dependency on distro package mirrors during image build.
- The Phase 2 container has now been built and started successfully on `dev-vm`; the service is reachable on port `3040` and reports the expected "missing token" health state.
- The Phase 1 spike now measures download byte count from the written file, not only `content-length`.
- `docs/ROADMAP.md` now defines the phases explicitly so Phase 2 and Phase 3 do not blur together again.
- The container now runs as non-root (`USER 1000:1000`); bind-mounted directories under `./runtime/` no longer end up root-owned on the host. `compose.yml` also pins `user: "1000:1000"` for explicitness.
- The previous Kali-based Docker fallback recommendation was removed from "Next Session". Kali was only cached on `dev-vm` because of an unrelated project; using a pentesting distribution as a Node runtime base inflates the attack surface and is not an appropriate posture for this service. Acceptable fallbacks are listed in "Next Session" below.
- **Local curation feature set (v0.4.0):** per the owner's request, the web panel now exposes an inline `<audio>` player per mirrored recording (streamed from `GET /api/recordings/:id/audio`), a "Delete local mirror" button with a confirmation dialog, and a "Show dismissed" toggle that reveals dismissed rows with a "Restore" action. Dismiss is **local-only by design** (per D-001 audio-first scope and the conservative posture on upstream mutation): it unlinks the local audio file, clears `localPath`/`bytesWritten`, and sets `dismissed=true` on the SQLite row so future sync/backfill runs skip it. Plaud itself is never called for deletion. Restore clears the flag. Recording ids are validated against a strict allowlist and the resolved audio path is confirmed to stay within the configured recordings directory, so the new streaming route is not a path-traversal vector. Migration is additive (pre-0.4.0 databases gain the `dismissed` and `dismissed_at` columns via `ALTER TABLE` at startup).

## Docker Incident Summary

The Docker failure on `dev-vm` was a chain, not a single bug:

1. The normal base image path (`node:20-bookworm-slim`) failed because Docker Hub blob pulls timed out.
2. A local-image fallback was added with `vxcontrol/kali-linux:latest`, but the first implementation still used `apt-get install npm ...` during the image build.
3. That meant the fallback still depended on network access, this time to Kali package mirrors, and those mirrors also timed out.
4. After removing the `apt` dependency, the build exposed a second problem: the fallback image already had `node` and `corepack`, but not a standalone `npm` binary on `PATH`.
5. Some build steps still invoked scripts that called `npm` internally, so the image build failed even though `corepack npm` itself worked.

The effective fix in [Dockerfile](../../Dockerfile) was:

- keep build/runtime base-image override support,
- stop installing `npm` through `apt`,
- use `corepack npm` directly in the container build,
- call runtime and web builds directly instead of routing through nested scripts that expect `npm` on `PATH`.

This is now verified on the actual `dev-vm`, not assumed.

## Verified Runtime State

- NAS container `plaud-mirror` is Docker healthy, OOM-free, restart count zero,
  and runs immutable Plaud Mirror `v0.16.1` digest
  `sha256:77e0872e829d24b3a711707d0df9a6f16585ad6376aa39f78e906a140acd0cbe`
  as UID:GID 1000:100. Port 3040 is loopback-only; `edge-caddy` serves the
  canonical HTTPS hostname.
- Direct and canonical session, static, authenticated health, protocol, and
  Range checks pass. Health reports operator and Plaud auth healthy, PT15M
  enabled, `warnings: []`, no active run, and exact coverage
  `{ remoteTotal: 720, mirrored: 720, dismissed: 0, missing: 0, localOnly: 0,
  upstreamDeleted: 1 }`.
- First NAS-owned automatic run `16e03fb1-7b56-4854-81d1-6a8dfa85bfc4`
  completed at `2026-09-14T00:24:22.870Z` after examining 720 records with
  zero candidates, downloads, enqueues, skips, or failures. The protocol
  returns runtime version `0.16.1`, a future scheduler-owned `next_run_at`,
  `condition: "ok"`, and `severity: "none"` at 720/720.
- SQLite contains 720 current physically referenced recording files plus one
  historical tombstone and passes `PRAGMA integrity_check`. The quiesced
  dev-vm backup `app.db.backup-20260913T235650Z-pre-nas` remains retained with
  SHA-256 `8e5870b2f57dd7d8f705c215905b47b74e1e77e1143985f498896f397b626b9a`.
- Destination `76fe2f64-61e0-402f-997c-e2a9aba7d921` is enabled and primary. Ninety-eight terminal deliveries are tracked: 61 `transcribed` and 37 retained `failed`; no delivery is non-terminal. The original D-025 operator review metadata remains only on the three rows reviewed in July (two resolved and one active), rather than being inferred for the later failures.
- The final provenance-correct OGG canary used recording `082298d30b32dfcfaa3fab312d9a36b7`, source SHA-256 `0f52872594aa61a3c4b522ad245d100ec7f95231750cdd98d9aa740bd8a778a9`, and transcript-record SHA-256 `d032644835480bfe174cd56940d3060341b91a269eca29a00fbd3849c087ec99`; both identities remain distinct and the delivery is terminal `transcribed`.
- The July Home Infra/Infra Portal projection is historical and still points
  at dev-vm. NAS direct/canonical and first-automatic-run gates have now passed;
  the remaining step is to ingest this project-owned v0.16.3 contract into
  Home Infra and synchronize Portal inputs.
- Bearer token saved via the web UI, auth validated with `/user/me`, encrypted at rest, survives restarts.
- Manual sync and filtered backfill exercised against live Plaud. Latest confirmed sync run `5a970a84-3f44-4602-b727-3d1d12179349` examined 514 Plaud recordings, matched/downloaded 165 missing local audio files, skipped webhook enqueue because no webhook is configured, and completed without error; `plaudTotal` + stable `#N` ranks populate correctly.
- Device catalog populates after sync via `/device/list`; the backfill selector renders operator nicknames.
- `GET /api/backfill/candidates` returns annotated dry-run results against the live account (`state: "missing" | "mirrored" | "dismissed"`).
- Inline audio playback via `<audio>` + HTTP Range works from the library.
- Async sync (`POST /api/sync/run` → `202 → GET /api/sync/runs/:id` polling) verified: the panel surfaces `downloaded X of Y` live while a run is in flight.
- Production persistent paths are
  `/share/Container/runtime/plaud-mirror/data` (SQLite + encrypted secrets) and
  `/share/ProjectsData/plaud-mirror/recordings` (audio artifacts). The old
  dev-vm `runtime/data` tree is retained stopped control state, while its
  recordings tree is empty; it is not current production or a complete
  rollback source.

## Historical Dev-VM Shutdown Checkpoint (2026-07-18)

This checkpoint is retained as recovery evidence and is superseded for current
runtime authority by the verified 2026-07-20 v0.15.0 rollout above.

- The v0.15.0 runtime-code release is published at `f829b8e`; this
  documentation-only continuity checkpoint adds no runtime behavior. The
  deployed container deliberately remains `v0.14.2` from `a993936`. Reboot is
  not a deployment authorization.
- Immediately before this checkpoint, Docker is healthy, Plaud auth is
  healthy, `warnings` is empty, `activeRun` is null, the generic webhook outbox
  is empty, and the last five PT15M runs completed with zero failures.
- Coverage is 629/629 current Plaud records with zero missing/dismissed/local-
  only rows and one historical upstream tombstone outside the remote total.
  SQLite read-only evidence shows seven transcription deliveries: four
  `transcribed`, three retained `failed`. Therefore historical replay remains
  exactly 622 items; the two new source recordings did not increase that
  backlog because they already produced delivery rows.
- Docker is enabled at host boot and the container restart policy is
  `unless-stopped`. Existing bind mounts persist DB, encrypted secrets, and
  recordings. A normal boot should restart the existing image automatically;
  do not rebuild or run a bare Compose recreate.
- Compose has no explicit `stop_grace_period`. The runtime handles SIGTERM,
  but a long in-flight drain is not guaranteed beyond Docker's stop timeout.
  This checkpoint has no active sync or generic outbox work, and startup
  recovery handles orphaned rows after a forced stop. Add an explicit grace
  period only in a separately versioned runtime/config patch.
- After boot, follow `docs/operations/DEPLOY_PLAYBOOK.md` "Host Reboot Without
  Deployment". Verify runtime `0.14.2`, `authRequired: true`, healthy Docker,
  PT15M scheduler, protocol status, and the first successful sync. The next
  tick is scheduled from process boot.
- The planned shutdown breaks uninterrupted soak continuity. Earlier runs stay
  valid historical evidence, but the 3-5 day continuous observation window
  starts again after the first successful post-boot sync. A temporary Portal
  stale state is truthful if downtime exceeds PT2H.
- The checkpoint's deploy/classification prohibition was lifted by the
  2026-07-20 Wave 1 GO and those two actions are complete. Starting the 622-item
  replay, spending provider budget, changing credentials, changing frozen wire
  schemas, configuring Cortex delivery, or implementing later roadmap waves
  remains separately gated.

## What Is Still Not Verified

- **Standalone live conformance probe.** The executable probe intentionally
  mutates a source item identity to verify conflict handling; running it against
  the production Plaud item would create an orphan callback identity. The real
  canaries plus automated tests covered capabilities, admission, duplicate and
  conflict semantics, push/pull status, and terminal release without invoking
  that unsafe production-only mutation.
- **Real webhook delivery against a live downstream receiver.** No webhook URL has been configured in this environment yet; all recordings carry `lastWebhookStatus: "skipped"` because the service short-circuits when no URL is set. Once a receiver exists, confirm HMAC signature verification and persisted delivery attempts end-to-end.
- **Final joint five-day stability window.** Earlier and current PT15M evidence remains useful, but the exit clock begins only after the last planned Plaud/Media2Text control-plane deploys, a successful joint canary, and Plaud's first subsequent automatic run. Then hold both runtimes deploy-free for five days except incidents and verify `recentSyncRuns`, Docker health, exact coverage, both outboxes, pull recovery, Portal freshness, and honest next-run advancement.
- **Durable webhook outbox.** Shipped in `v0.5.3` with 11 deterministic tests (FSM transitions, atomic claim, exponential backoff, monotonic `deliveryAttempt`, `MAX_ATTEMPTS` escalation, unconfigured-webhook escalation, HTTP shape including 400 / 404 / 409 guards). Pending: a live multi-day soak run that exercises a real downstream — every test path uses an injected `webhookFetchImpl`.
- **Full health observability — surfaced in v0.9.0.** `/api/health` returns `lastErrors` (cross-subsystem ring buffer, capped at 20) and `recentSyncRuns` (last 5 finished runs), and the redesigned panel now renders those signals in Main/Operations. Pending: a live multi-subsystem failure exercise to verify all three error sources (scheduler tick failure, outbox delivery escalation, sync run failure) feed the buffer in production.
- **Fully unattended SSO renewal.** Browser-assisted re-auth exists, but no background OAuth/MCP auto-renewal has been implemented.
- **Older pre-v0.10.1 sync rows may still carry the old webhook-skipped counter.** The operator-reported latest row was corrected from `skipped=21` to `skipped=0` after backup, but the broader historical table was not mass-migrated.
- **Authenticated operator-device visual smoke.** Automated desktop/mobile v0.12.0 captures verified the pending deletion row, retry-only action, normal Restore/Delete actions, contrast, wrapping, and no overlap. A human pass on the real authenticated monitor and phone remains useful for playback, scrolling, and device-specific interaction.
- **Multi-day stability.** The service has been restarted many times across sessions; no long uninterrupted run has been measured.

## Roadmap Boundary

- The project entered Phase 5 at `0.10.0` for protocol integration. The
  `v0.16.x` acceptance slice now closes its deferred NAS placement gap while
  Phase 6 product work remains additive and separately gated.
- Source assets alone do not prove migration. The evidence receipt in
  `docs/operations/NAS_MIGRATION_2026-09-13.md` is now complete: runtime
  authority is immutable `v0.16.1` on NAS, while v0.16.3 reconciles the owner
  declaration and produces no runtime image.
- Working-tree cleanliness and validator status are not asserted here — they age badly. Run `git status` and `scripts/dockit-validate-session.sh --human` for the current fact.

## Open Work

- **Historical transcription replay:** the provider conformance gate is closed
  for Media2Text 0.39.3. The remaining 622 recordings total 8,991,692,398 bytes
  and 608.0074 hours. USD 335.62 is a local estimate using the configured
  Deepgram rate as of 2026-07-18, not a Media2Text quotation. No batch starts
  without a fresh receiver quote plus separate operator budget and batch-size GO.
- **NAS post-cutover resilience:** owner, Home Infra, Portal reconciliation,
  full source/NAS checksum parity, and exact dev-vm audio cleanup are complete.
  NAS is the sole verified audio copy because no independent NAS backup was
  verified before the operator-authorized deletion. Establish and restore-test
  a recoverable NAS backup/snapshot. The retired dev-vm container and image no
  longer exist; never recreate dev-vm as a rollback writer or copy its retained
  control state over authoritative NAS state.
- **Adapt the D-019 capture path to Plaud's first-party token model (queued 2026-07-13; do NOT start mid-soak):** when `pld_tokenstr` is absent, the Chrome extension should capture the `pld_ut`/`pld_urt` cookie pair (via the `chrome.cookies` API) and the backend should learn the mint/refresh lifecycle (`POST /user-app/auth/workspace/token/{id}`, `POST /auth/refresh-user-token` — endpoint facts from MIT applaud v0.5.11; see the D-019 amendment). Storing a refresh token pulls the scrypt KDF upgrade (H2, below) into the same slice. Upside: first credible fully-unattended renewal path for the Google-SSO account.
- **D-018 ARMED (2026-06-11).** The original dev-vm activation used
  `doppler run --project plaud-mirror --config dev -- docker compose up -d` and
  verified authenticated local and canonical routes. That command is now
  historical/development-only: production recreation on NAS must use the
  audited `deploy/nas/start.sh` path with `plaud-mirror/prd`. Never run the
  old dev-vm instance merely to re-arm authentication.
- File downstream feedback to LLM-DocKit about the clobber-on-sync pattern: `dockit-sync --apply` overwrites scripts that carry local extensions (`copy` strategy), forcing a manual re-merge every sync (happened 2026-05-13, 2026-06-10 with v0.6.1, 2026-06-18 before v0.9.3, and again during the v0.9.6 sync on 2026-06-19). Proposal: a `merge`/`copy-with-markers` strategy for `scripts/dockit-validate-session.sh` and version scripts, or upstream absorption of the local checks (DF-028 already covers `scripts/check-prose-drift.sh`).
- Home Infra Protocol adoption is registered: `~/src/home-infra/catalog/project-contracts.yml` lists `plaud-mirror`, the NAS portal inputs include a bundled Plaud Mirror contract copy, and Infra Portal reads `plaud-mirror-recordings-sync` from `/api/sync-jobs`.
- Protocol status was freshly observed at 720/720 with `condition=ok`, zero
  missing, and one confirmed upstream tombstone outside the current remote
  total. Do not mass-backfill older `skipped` counters without a separate
  data-repair decision.
- Operator visual-smoke `v0.9.5+`: runtime is deployed and health-verified; open the panel in the operator browser and verify Main, Library, Backfill, Configuration, Operations, ES/EN switching, phone width, reconnect copy, Operations outbox/errors, especially that desktop still uses the full viewport, Main labels `Descargar N` / `Download N`, Compact Play starts audio, Full mode uses a wide player, Library pages scroll, mobile navigation has the labeled selector, mobile status uses one compact chip row, and Library mobile actions stay top-right.
- Scrypt KDF upgrade for `data/secrets.enc` (H2 from the 2026-06-10 review): replace `sha256(masterKey)` with scrypt + persisted salt. Deprioritized behind the items above while the master key is strong/random.
- Re-auth path status: the operator has already verified the Chrome extension path and the backend is healthy on the EU base after the v0.8.1 fingerprint fix. Re-test only after extension/auth code changes or after Plaud frontend/API drift.
- Phase 3 exit remains live evidence, not documentation: follow the joint five-day start/reset rule above and complete the separate generic-webhook drill before recording closure in `docs/llm/HISTORY.md`.

## Governance Cleanup Landed in 0.4.1

The six items GPT-5 flagged in the 2026-04-23 review are closed:

1. **Roadmap/phase boundary** — `docs/ROADMAP.md` now explicitly covers Phase 2 across `0.3.x` and `0.4.x`; every later phase shifts by one minor so Phase 3 is `0.5.x`, Phase 4 is `0.6.x`, Phase 5 is `0.7.x`, Phase 6 is `0.8.x+`. SemVer stays authoritative over phase labels and the "Why Phase 2 Was Extended Through 0.4.x" note captures the reasoning.
2. **README Kali recommendation** — removed. The README now lists only generic acceptable fallbacks (locally cached slim/alpine, `docker save`/`docker load`, or a pull-through registry mirror) and explicitly rejects `vxcontrol/kali-linux:latest` as a Node runtime base.
3. **CHANGELOG narratives** — `0.3.2` and `0.4.0` entries are now filled with real user-visible bullets instead of header-only skeletons.
4. **Stale drift claim** — the "Roadmap and Drift Status" block in this handoff was replaced with a shorter "Roadmap Boundary" block that does not assert working-tree cleanliness. `git status` and the validator are the source of truth for that.
5. **Stable docs prose refresh** — `docs/PROJECT_CONTEXT.md` and `docs/ARCHITECTURE.md` no longer cite `v0.3.0` in prose; both reflect the current `v0.4.1` state including local curation.
6. **Hero metric fix** — `apps/web/src/App.tsx` now reads `health?.recordingsCount` for the hero "Recordings" metric, falling back to the paginated array length only if health has not loaded yet. This is the only code change in `0.4.1`.

## Top Priorities

0. ~~Arm operator access control~~ — DONE 2026-06-11. ~~Re-validate the Plaud bearer token~~ — DONE 2026-06-16 after Chrome extension capture + EU base + Plaud Web request fingerprint; `/api/health` reported `auth.state: healthy`.
1. ~~Publish and deploy `v0.12.0` with a consistent SQLite backup and verify
   exact coverage plus legacy tombstone migration without another destructive
   call.~~ Done 2026-07-16 from clean source `8df5c35`; Home Infra 0.6.6 and
   live Portal provenance are reconciled.
2. ~~Reconcile the accepted `v0.16.1` NAS runtime through the v0.16.3 owner
   contract and Home Infra/Portal.~~ Done 2026-09-14: owner source `ffe28e9`,
   Home Infra `0.34.18` source `0519d45`, and warning-free Portal provenance
   agree on NAS. The operator subsequently authorized exact local audio
   cleanup after full checksum parity; the dev-vm recordings tree is empty and
   NAS is the sole verified audio copy.
3. Preserve current PT15M evidence, then start the final joint five-day window
   only at the D-026 roadmap's defined last-deploy/canary/automatic-run point;
   run the live generic-webhook drill before claiming the Phase 3 exit gate.
4. ~~Publish and deploy v0.14.2, then reconcile the Media2Text path through a
   terminal callback and lease release.~~ Done 2026-07-17 from `a993936`; MP3
   and final OGG canaries are terminal. Home Infra 0.7.11 was the synchronized
   catalog/provenance release for that historical milestone; current observer
   truth is Home Infra 0.34.18 at `0519d45`.
5. ~~Deploy `v0.15.0` and classify the three retained failures without
   rewriting terminal history.~~ Done 2026-07-20 from runtime source `e0aec3f`.
6. Execute only the separately authorized waves in
   `docs/design/CONNECTIONS_OPERATOR_EXPERIENCE.md`. Keep the 622-item replay
   behind a fresh receiver quotation and its separate duration/cost GO. Keep D-019
   cookie/refresh adaptation plus scrypt as the next auth hardening slice.

## Open Questions

- What retry and scheduler defaults are safe enough for Phase 3?
- Can fully unattended Google-SSO renewal be implemented through Plaud's official OAuth/MCP without losing audio-first local mirroring?
- If `scene` filtering turns out to be useful with real operator experience, how would we surface it? A smart dropdown of scene values observed in the account (via `SELECT DISTINCT scene FROM recordings`) is one option; another is discovering a Plaud-provided mapping of scene numbers to human labels.

## Confirmed Product Direction

- NAS is the confirmed production target from the `v0.16.x` acceptance slice;
  dev-vm remains a lean, cold development checkout with control-state custody
  only, not a runnable or complete audio rollback source.
- The first usable release must include a small product-style web panel.
- Manual bearer-token auth is acceptable first, but it must be encrypted at rest and survive restarts.
- Historical backfill is required from day 1.
- Generic notifications stay on the existing webhook; transcription admission
  is a separate optional destination type.
- Plaud recordings are the first live transcription source. Success means
  exact reconciliation from eligible Plaud artifact revisions through a
  conforming provider's terminal state, not merely successful HTTP delivery.
- Plaud Mirror remains independently useful and publishable. Media2Text is the
  first intended provider, not a runtime dependency; Cortex remains downstream
  of transcript-ready output.
- Fully unattended re-login stays on the roadmap, but the `0.7.x`-`0.9.x` Phase 4 line deliberately solved the operator-facing refresh path and cockpit through browser-assisted capture plus the redesigned panel.

## Roadmap Pointer

Use [docs/ROADMAP.md](../ROADMAP.md) as the source of truth. The important boundary is:

- **Phase 2:** usable manual slice with UI + Docker
- **Phase 3:** unattended operation and resilience

Do not collapse those phases casually.

## Next Session

- The active runtime is immutable v0.16.1 on NAS. The retired dev-vm container,
  its sole-tagged local Plaud image, and dependencies are absent. v0.16.3 owner
  truth and Home Infra/Portal reconciliation are complete. Do not recreate a
  local writer or recopy retained control state as recovery.
- Dev-vm recordings were removed after exact checksum parity and explicit
  operator authorization; only control state and the quiesced SQLite backup
  remain. Do not call dev-vm a complete rollback source. Create and
  restore-test a recoverable NAS audio backup as a separate resilience action.
- Do not start historical replay until the operator explicitly approves the
  622-item / 608.0074-hour scope, a fresh Media2Text quotation, and a bounded batch.
- LLM-DocKit 4.15.0 policy is already present. Use its exact Fable-preferred
  audit gate for the NAS candidate; do not sync the full template during this
  deployment slice.
- Do not extract the future neutral Content Intake protocol yet. D-024's live
  canary trigger is satisfied, but no second structurally different processing
  profile exists.
- If Docker Hub pulls time out on `dev-vm`, the Dockerfile still accepts `PLAUD_MIRROR_DOCKER_BUILD_IMAGE` and `PLAUD_MIRROR_DOCKER_RUNTIME_IMAGE` build-arg overrides. Valid fallbacks: a locally cached Node 24.15-or-newer slim/alpine image from another project, a home-infra-local registry mirror (see the open registry-mirror item in `~/src/home-infra/docs/PROJECTS.md`), or a side-loaded `node:24-bookworm-slim` via `docker save`/`docker load`. Do **not** substitute a pentesting distribution such as `vxcontrol/kali-linux:latest` — it inflates the attack surface, bloats the image, and ships tooling that has no place in a Plaud mirror's runtime.
- Verify the protocol status endpoint during the soak:
  `curl -fsS http://127.0.0.1:3040/api/protocol/sync-jobs/plaud-mirror-recordings-sync/status`
- Desktop and Android captures for the dismissed-only permanent-delete row are
  stored in `docs/visual-gates/0.11.0/`. Continue the broader human visual smoke
  when using the real operator devices. Re-auth through the Chrome extension
  only if Plaud auth drifts out of `healthy` (manual paste fallback).
- Run a filtered backfill from the panel.
- Inspect:
  - `/api/health`
  - `/share/ProjectsData/plaud-mirror/recordings/<recording-id>/metadata.json`
  - webhook receiver logs
- Record the live findings before closing Phase 3.

## Testing Notes

- `npm test` passes, including:
  - shared schema tests
  - Plaud client tests
  - Phase 1 spike tests
  - encrypted-secret/store/service/server tests
  - built API/web integration smoke tests
- Current `v0.16.3` source total is 215 tests (183 Node/integration + 32
  web), reproduced by the root suite. The new tests cover the NAS deployment
  invariants alongside the existing neutral contract, encrypted destination
  secrets, durable admission/status state,
  artifact auth and Range delivery, crash recovery, idempotency conflicts,
  exact coverage beyond 1,000 recordings, HTTP credential separation, and a
  provider-neutral panel. Governance checks report
  `scripts/dockit-validate-session.sh --human` passes all 12 checks,
  `scripts/check-version-sync.sh` 24 targets, and
  `scripts/test-validator.sh` 32/32 smoke cases.
- A read-only SHA-256 benchmark over 100 real audio artifacts processed
  1,411,854,536 bytes in 62.60 seconds (about 22.6 MB/s) with low I/O/CPU
  priority. The current 8,991,692,398-byte remaining corpus is therefore a bounded
  minutes-scale hash backfill; no Plaud re-download or runtime mutation is
  required. Automated browser gates at 1440x1000 and 390x844 verified the new
  configured/add-destination states, zero horizontal overflow, labelled form
  controls, keyboard tabs, and 44 px mobile integration targets.
- Docker packaging includes a local-base fallback for this `dev-vm`; always verify the live `/api/health.version` after a Doppler-wrapped compose rebuild instead of trusting an older handoff snapshot.
- Live Plaud re-auth through the Chrome extension still requires the operator's Chrome/Plaud session and cannot be completed by an agent without those browser credentials; the operator confirmed it healthy before this UI redesign.

## Historical Trace Anchor

- Role: executor
- Sent: 2026-09-14 23:13:15 CEST (21:13:15 UTC)
- Subject: Retire the rebuildable Plaud dev-vm runtime footprint while preserving off-NAS control custody
- Release target: Plaud Mirror 0.16.3 documentation follow-up only; runtime remains immutable 0.16.1 on NAS.
- Resulting state: HEAD=unchanged (`db31929273babcaece51b8f81d3eb0b7498db295`); version=0.16.3; gate=cleared for exact local retirement; NAS backup remains open.
- Repo state: main matched origin/main and was clean before this documentation-only retirement receipt.
- Validation: exact-target preflight and Opus GO; one container/image and no volume removed; dependencies absent; retained data hashes unchanged; checkout 55 MiB; root used bytes reduced by 515,215,360; NAS healthy 720/720 with 1,441 files / 12,209,691,055 bytes.
- Next gate: publish this receipt and reconcile Home Infra; separately establish a restore-tested NAS backup before deleting the retained 15 MiB control-state custody.

## Key Decisions (Links)

- D-001: audio-first mirror
- D-002: server-first with web UI
- D-003: manual token first, automatic re-login later
- D-004: upstream-watch is mandatory
- D-005: conservative license boundary
- D-006: recording ID is the canonical local key
- D-007: composite reuse strategy
- D-008: critical auth/download path stays auditable in-repo
- D-009: operator-only TOS posture
- D-010: roadmap phases are normative
- D-011: API facts discovered in AGPL upstreams may be adopted; AGPL code may not
- D-012: continuous sync scheduler runs in-process with anti-overlap protection
- D-013: webhook outbox is a separate SQLite table with explicit state transitions (amended v0.6.0: startup crash recovery, at-least-once)
- D-014: health endpoint surfaces operational state, not just configuration state
- D-015: UI tests use Vitest + jsdom + @testing-library/react
- D-016: doc-drift enforcement is layered (regex now, semantic agent later)
- D-017: unabsorbed-artifact detection is local; `forge audit` lives in ForgeOS
- D-018: operator access control is app-level (passphrase + signed session cookie)
- D-019: browser-assisted bearer capture is the Phase 4 re-auth provider
- D-020: Plaud recording sync publishes a Home Infra Protocol contract/status surface
- D-021: permanent Plaud deletion is an explicit post-dismiss operator command
- D-022: Plaud-first Media2Text integration requires closed-loop intake reconciliation
- D-023: Transcription Intake is provider-neutral and optional
- D-024: the current wire contract is a compatibility profile; neutral extraction waits for a second processing profile
- D-025: delivery failure review is local structured evidence, separate from protocol state
- D-026: connection setup is bilateral and separate from content transport
- D-027: NAS production uses split storage and a quiesced single-writer cutover

## Do Not Touch

- `config/upstreams.tsv` without documenting the baseline change
- `docs/UPSTREAMS.md` licensing boundaries without explicit user approval
- `.dockit-config.yml` external-context paths unless the infra-doc repo moved

## M1 delivered Trace - 2026-10-07

- Role: executor
- Sent: 2026-10-07 13:11:48 CEST (11:11:48 UTC)
- Subject: M1 private note preparation and L8/S8 delivered; actual-device acceptance pending
- Resulting state: version=0.16.11; gate=next-slice; preparation delivered, M1 still in progress.
- Repo state: managed task branch; receipt-only closure being published after reviewed source.
- Validation: exact Opus consensus and independent SOURCE_GO/RENDER_GO/DELIVERED_GO; identity/export/package/reader/restore/runtime checks PASS; Media patch CI 37612260162 PASS.
- Dossier: local L8 `local:03f81e818bf3dbec371530449d03610ab1f79ee21c93603cdd73159dc43a6903`; shared S8 `shared:2ed0e6383ccfd69d0196c2a3f786ca12d4fee829adab14deb8a3a276e9cf9afa`; exact reader https://infra.lamanoriega.com/dossier/shared/plaud-mirror?revision=shared%3A2ed0e6383ccfd69d0196c2a3f786ca12d4fee829adab14deb8a3a276e9cf9afa; HTTP 200 and real browser checked.
- Next gate: Carlos recognizes, reads, searches and opens the new note offline on both computer and Android. Then M2 reliability; existing upstream-watch/physical-recovery gates remain separate.

Continuity source receipt (2026-10-07 14:55:57 UTC): independent SOURCE_GO; explicit baseline and pinned helper verified. Required Dossier delivery remains open in the owning continuity note.
