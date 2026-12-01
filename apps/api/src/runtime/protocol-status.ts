import {
  ProtocolStatusSnapshotSchema,
  type ProtocolSeverity,
  type ProtocolStatusCheck,
  type ProtocolStatusSnapshot,
  type ServiceHealth,
} from "@plaud-mirror/shared";

export const PLAUD_MIRROR_SYNC_JOB_ID = "plaud-mirror-recordings-sync";

const severityRank: Record<ProtocolSeverity, number> = {
  none: 0,
  info: 1,
  watch: 2,
  warning: 3,
  critical: 4,
};

export function buildPlaudMirrorProtocolStatus(
  health: ServiceHealth,
  nowIso = new Date().toISOString(),
): ProtocolStatusSnapshot {
  const plaudTotal = health.coverage.remoteTotal;
  const missingCount = health.coverage.missing;
  const observedAt = health.activeRun?.startedAt
    ?? health.coverage.observedAt
    ?? health.lastSync?.finishedAt
    ?? health.auth.lastValidatedAt
    ?? nowIso;

  const checks: ProtocolStatusCheck[] = [
    buildAuthCheck(health),
    buildSyncCheck(health),
    buildCoverageCheck(
      plaudTotal,
      health.coverage.mirrored,
      health.coverage.dismissed,
      missingCount,
      health.coverage.upstreamDeleted,
    ),
    buildUpstreamInventoryCheck(plaudTotal, health.coverage.mirrored, health.coverage.localOnly),
    buildFreshnessCheck(health, nowIso),
    buildConsecutiveFailureCheck(health),
    buildSchedulerCheck(health),
    buildOutboxCheck(health),
  ];

  const severity = maxSeverity(checks);
  const condition = severityRank[severity] >= severityRank.watch ? "degraded" : "ok";
  // The worst critical check speaks first: "sync ok" must never headline a
  // critical snapshot (2026-12-01, the 0-listing case still read "ok").
  // Auth problems keep their established headline.
  const worst = health.auth.state === "healthy" ? checks.find((check) => check.severity === "critical") : undefined;
  const summary = worst
    ? `Plaud Mirror sync critical: ${worst.summary}`
    : buildSummary(health, plaudTotal, missingCount);

  return ProtocolStatusSnapshotSchema.parse({
    observed_at: observedAt,
    ...(health.scheduler.nextTickAt
      ? { next_run_at: health.scheduler.nextTickAt }
      : {}),
    condition,
    severity,
    summary,
    project: "plaud-mirror",
    job_id: PLAUD_MIRROR_SYNC_JOB_ID,
    version: health.version,
    source: {
      kind: "plaud",
      authority: "external",
    },
    counts: {
      plaud_total: plaudTotal,
      mirrored: health.coverage.mirrored,
      dismissed: health.coverage.dismissed,
      missing: missingCount,
      local_only: health.coverage.localOnly,
      upstream_deleted: health.coverage.upstreamDeleted,
    },
    latest_sync: health.lastSync
      ? {
          id: health.lastSync.id,
          mode: health.lastSync.mode,
          status: health.lastSync.status,
          started_at: health.lastSync.startedAt,
          finished_at: health.lastSync.finishedAt,
          examined: health.lastSync.examined,
          matched: health.lastSync.matched,
          downloaded: health.lastSync.downloaded,
          enqueued: health.lastSync.enqueued,
          skipped: health.lastSync.skipped,
          error_present: Boolean(health.lastSync.error),
        }
      : null,
    active_sync: health.activeRun
      ? {
          id: health.activeRun.id,
          mode: health.activeRun.mode,
          started_at: health.activeRun.startedAt,
          examined: health.activeRun.examined,
          matched: health.activeRun.matched,
          downloaded: health.activeRun.downloaded,
        }
      : null,
    scheduler: {
      enabled: health.scheduler.enabled,
      interval_ms: health.scheduler.intervalMs,
      next_tick_at: health.scheduler.nextTickAt,
      last_tick_at: health.scheduler.lastTickAt,
      last_tick_status: health.scheduler.lastTickStatus,
      last_tick_error_present: Boolean(health.scheduler.lastTickError),
    },
    outbox: {
      webhook_configured: health.webhookConfigured,
      pending: health.outbox.pending,
      retry_waiting: health.outbox.retryWaiting,
      permanently_failed: health.outbox.permanentlyFailed,
      oldest_pending_age_ms: health.outbox.oldestPendingAgeMs,
    },
    checks,
  });
}

function buildAuthCheck(health: ServiceHealth): ProtocolStatusCheck {
  if (health.auth.state === "healthy") {
    return {
      name: "plaud-auth",
      condition: "ok",
      severity: "none",
      summary: "Plaud bearer is configured and validates successfully.",
    };
  }

  return {
    name: "plaud-auth",
    condition: health.auth.configured ? "degraded" : "down",
    severity: health.auth.configured ? "warning" : "critical",
    summary: health.auth.configured
      ? `Plaud auth is ${health.auth.state}; sync cannot be trusted until re-auth succeeds.`
      : "No Plaud bearer is configured; sync cannot run.",
  };
}

function buildSyncCheck(health: ServiceHealth): ProtocolStatusCheck {
  if (health.activeRun) {
    return {
      name: "latest-sync",
      condition: "ok",
      severity: "none",
      summary: `Sync ${health.activeRun.id} is running; downloaded ${health.activeRun.downloaded}/${health.activeRun.matched}.`,
    };
  }

  if (!health.lastSync) {
    return {
      name: "latest-sync",
      condition: "degraded",
      severity: "watch",
      summary: "No completed Plaud sync run has been recorded yet.",
    };
  }

  if (health.lastSync.status === "failed") {
    return {
      name: "latest-sync",
      condition: "degraded",
      severity: "warning",
      summary: "Latest Plaud sync failed; see the authenticated operator panel for details.",
    };
  }

  return {
    name: "latest-sync",
    condition: "ok",
    severity: "none",
    summary: `Latest Plaud sync completed; downloaded ${health.lastSync.downloaded}/${health.lastSync.matched}.`,
  };
}

function buildCoverageCheck(
  plaudTotal: number | null,
  mirrored: number,
  dismissed: number,
  missing: number | null,
  upstreamDeleted: number,
): ProtocolStatusCheck {
  if (plaudTotal === null || missing === null) {
    return {
      name: "coverage",
      condition: "degraded",
      severity: "watch",
      summary: "Plaud total is unknown until a sync or refresh has completed.",
    };
  }

  if (missing > 0) {
    return {
      name: "coverage",
      condition: "degraded",
      severity: "watch",
      summary: `${missing} Plaud recording(s) are not mirrored locally.`,
    };
  }

  const tombstoneSuffix = upstreamDeleted > 0
    ? ` ${upstreamDeleted} confirmed upstream deletion(s) remain as local tombstones.`
    : "";
  return {
    name: "coverage",
    condition: "ok",
    severity: "none",
    summary: `Local mirror covers ${mirrored}/${plaudTotal} Plaud recording(s), with ${dismissed} still dismissed in Plaud.${tombstoneSuffix}`,
  };
}

// A listing that suddenly reports nothing (or loses a large share of what is
// mirrored) is an upstream/API failure until proven otherwise, not "0/0 ok".
// 2026-11-26..12-01: Plaud's 4.0 migration made the legacy listing answer an
// error envelope that read as an empty account, and this status stayed ok.
export const LOCAL_ONLY_ALERT_MIN = 25;
export const LOCAL_ONLY_ALERT_RATIO = 0.1;

export function buildUpstreamInventoryCheck(
  plaudTotal: number | null,
  mirrored: number,
  localOnly: number,
): ProtocolStatusCheck {
  const localKnown = mirrored + localOnly;
  if (plaudTotal === 0 && localKnown > 0) {
    return {
      name: "upstream-inventory",
      condition: "degraded",
      severity: "critical",
      summary: `Plaud reports 0 recordings while ${localKnown} are mirrored locally; the Plaud listing is not trustworthy.`,
    };
  }
  if (plaudTotal !== null && localOnly > Math.max(LOCAL_ONLY_ALERT_MIN, plaudTotal * LOCAL_ONLY_ALERT_RATIO)) {
    return {
      name: "upstream-inventory",
      condition: "degraded",
      severity: "warning",
      summary: `${localOnly} locally mirrored recording(s) are absent from Plaud's listing of ${plaudTotal}; check for an upstream API change before trusting coverage.`,
    };
  }
  return {
    name: "upstream-inventory",
    condition: "ok",
    severity: "none",
    summary: `Plaud listing is consistent with the local mirror (${localOnly} local-only).`,
  };
}

// A scheduler that stopped finishing runs (process stuck, container down
// behind a cached endpoint, run never closing) must surface even when the
// last finished run was fine. Three intervals, never less than 45 minutes.
export const FRESHNESS_INTERVALS = 3;
export const FRESHNESS_MIN_MS = 45 * 60 * 1000;

export function buildFreshnessCheck(health: ServiceHealth, nowIso: string): ProtocolStatusCheck {
  if (!health.scheduler.enabled) {
    return {
      name: "sync-freshness",
      condition: "ok",
      severity: "none",
      summary: "Scheduler is disabled; freshness is operator-driven.",
    };
  }
  const limitMs = Math.max(FRESHNESS_MIN_MS, FRESHNESS_INTERVALS * health.scheduler.intervalMs);
  if (health.activeRun) {
    // A running sync is fresh only while it is younger than the limit; a run
    // stuck for hours must not hide behind "running".
    const runAgeMs = Date.parse(nowIso) - Date.parse(health.activeRun.startedAt);
    return !Number.isFinite(runAgeMs) || runAgeMs > limitMs
      ? {
          name: "sync-freshness",
          condition: "degraded",
          severity: "critical",
          summary: `A Plaud sync has been running for ${Math.round(runAgeMs / 60000)} minute(s) (limit ${Math.round(limitMs / 60000)}).`,
        }
      : { name: "sync-freshness", condition: "ok", severity: "none", summary: "A sync is running." };
  }
  const finishedAt = health.lastSync?.finishedAt ? Date.parse(health.lastSync.finishedAt) : Number.NaN;
  const ageMs = Date.parse(nowIso) - finishedAt;
  if (!Number.isFinite(finishedAt) || ageMs > limitMs) {
    return {
      name: "sync-freshness",
      condition: "degraded",
      severity: "critical",
      summary: Number.isFinite(finishedAt)
        ? `No Plaud sync has finished for ${Math.round(ageMs / 60000)} minute(s) (limit ${Math.round(limitMs / 60000)}).`
        : "No finished Plaud sync is recorded while the scheduler is enabled.",
    };
  }
  return {
    name: "sync-freshness",
    condition: "ok",
    severity: "none",
    summary: `Latest sync finished ${Math.round(ageMs / 60000)} minute(s) ago.`,
  };
}

// One failed run is often transient (network, Plaud hiccup) and stays a
// warning on `latest-sync`. Two finished runs in a row failing is a broken
// sync: critical, so external monitoring (Sentinel) alerts on it.
export const CONSECUTIVE_FAILURE_CRITICAL = 2;

export function buildConsecutiveFailureCheck(health: ServiceHealth): ProtocolStatusCheck {
  let failures = 0;
  for (const run of health.recentSyncRuns) {
    if (run.status !== "failed") {
      break;
    }
    failures += 1;
  }
  if (failures >= CONSECUTIVE_FAILURE_CRITICAL) {
    return {
      name: "sync-failures",
      condition: "degraded",
      severity: "critical",
      summary: `The last ${failures} Plaud sync runs failed in a row; see the authenticated operator panel.`,
    };
  }
  return {
    name: "sync-failures",
    condition: "ok",
    severity: "none",
    summary: failures === 1 ? "The latest Plaud sync failed once; the next run will retry." : "No consecutive Plaud sync failures.",
  };
}

function buildSchedulerCheck(health: ServiceHealth): ProtocolStatusCheck {
  if (!health.scheduler.enabled) {
    return {
      name: "scheduler",
      condition: "ok",
      severity: "none",
      summary: "Scheduler is disabled; the protocol job currently reflects manual/operator-triggered sync.",
    };
  }

  if (health.scheduler.lastTickStatus === "failed") {
    return {
      name: "scheduler",
      condition: "degraded",
      severity: "warning",
      summary: "Scheduler tick failed; see the authenticated operator panel for details.",
    };
  }

  return {
    name: "scheduler",
    condition: "ok",
    severity: "none",
    summary: `Scheduler is enabled every ${Math.round(health.scheduler.intervalMs / 60_000)} minute(s).`,
  };
}

function buildOutboxCheck(health: ServiceHealth): ProtocolStatusCheck {
  if (health.outbox.permanentlyFailed > 0) {
    return {
      name: "webhook-outbox",
      condition: "degraded",
      severity: "warning",
      summary: `${health.outbox.permanentlyFailed} webhook outbox item(s) are permanently failed.`,
    };
  }

  if (!health.webhookConfigured) {
    return {
      name: "webhook-outbox",
      condition: "ok",
      severity: "none",
      summary: "Webhook is not configured; mirrored recordings stay local and no downstream delivery is expected.",
    };
  }

  return {
    name: "webhook-outbox",
    condition: "ok",
    severity: "none",
    summary: `Webhook outbox has ${health.outbox.pending} pending, ${health.outbox.delivering} delivering, and ${health.outbox.retryWaiting} retry-waiting item(s).`,
  };
}

function maxSeverity(checks: ProtocolStatusCheck[]): ProtocolSeverity {
  return checks.reduce<ProtocolSeverity>((current, check) => {
    const next = check.severity ?? "none";
    return severityRank[next] > severityRank[current] ? next : current;
  }, "none");
}

function buildSummary(
  health: ServiceHealth,
  plaudTotal: number | null,
  missing: number | null,
): string {
  if (health.auth.state !== "healthy") {
    return `Plaud Mirror sync degraded: Plaud auth is ${health.auth.state}.`;
  }

  if (health.activeRun) {
    return `Plaud Mirror sync running: downloaded ${health.activeRun.downloaded}/${health.activeRun.matched}.`;
  }

  if (!health.lastSync) {
    return "Plaud Mirror sync has not completed a run yet.";
  }

  if (health.lastSync.status === "failed") {
    return "Plaud Mirror latest sync failed; operator details are available in the authenticated panel.";
  }

  if (missing !== null && missing > 0) {
    return `Plaud Mirror sync completed, but ${missing} recording(s) are still missing locally.`;
  }

  const denominator = plaudTotal ?? health.coverage.mirrored;
  return `Plaud Mirror sync ok: ${health.coverage.mirrored}/${denominator} recording(s) mirrored.`;
}
