import type {
  RuntimeAdminModeStatus,
  RuntimePersistence,
  RuntimeSnapshot,
  RuntimeWarning,
} from "./types";

export const LINUX_NETWORK_WARNING = "collector.linux_network_attribution";

export type DiagnosticAction = "enable" | "retry";
export type DiagnosticPollState = "starting" | "native" | "fixture" | "error";
export type DiagnosticOverviewLabel = "Healthy" | "Limited" | "Stale" | "Waiting" | "Recovering";

export interface NativeLifecycleDiagnosticLabels {
  standardFallback: "Current" | "Paused" | "Stale" | "No sample" | "Not active";
  protectedSample: "Current" | "Paused" | "Stale" | "No sample" | "Unavailable";
  fallbackProcessEtw: "Disabled" | "Not active" | "Not verified";
}

export interface DiagnosticIssue {
  key: string;
  title: string;
  impact: string;
  action: DiagnosticAction | null;
  actionLabel: string | null;
  raw: string;
  occurredAtMs: number;
}

export function suppressedDiagnosticsLabel(persistence: RuntimePersistence | null): string {
  return persistence ? String(persistence.suppressed_diagnostic_events) : "Not reported";
}

export function nativeLifecycleDiagnosticLabels(
  snapshot: RuntimeSnapshot,
  pollState: DiagnosticPollState,
): NativeLifecycleDiagnosticLabels {
  const service = snapshot.admin_mode.collector_service;
  const active =
    snapshot.admin_mode.state === "active" &&
    snapshot.admin_mode.source === "collector_service" &&
    service?.state === "active";
  const fallback = snapshot.standard_fallback_process_etw_disabled && !active;
  const freshness = currentSampleLabel(snapshot, pollState);

  return {
    standardFallback: fallback ? freshness : "Not active",
    protectedSample: active ? freshness : "Unavailable",
    fallbackProcessEtw: active
      ? "Not active"
      : snapshot.standard_fallback_process_etw_disabled
        ? "Disabled"
        : "Not verified",
  };
}

export function windowsLifecycleDiagnosticsVisible(snapshot: RuntimeSnapshot): boolean {
  return snapshot.environment.platform === "windows";
}

export function diagnosticOverviewLabel(
  pollState: DiagnosticPollState,
  adminState: RuntimeAdminModeStatus["state"],
  healthDegraded: boolean,
  activeIssueCount: number,
  qualityGuidanceCount: number,
): DiagnosticOverviewLabel {
  if (pollState === "error") return "Stale";
  if (adminState === "requesting") return "Waiting";
  if (adminState === "recovering") return "Recovering";
  return healthDegraded || activeIssueCount > 0 || qualityGuidanceCount > 0 ? "Limited" : "Healthy";
}

export function currentDiagnosticIssues(
  warnings: RuntimeWarning[],
  adminMode: RuntimeAdminModeStatus,
  adminAvailable: boolean,
): DiagnosticIssue[] {
  const unique = new Map(warnings.map((warning) => [warning.key, warning]));
  return [...unique.values()]
    .reverse()
    .map((warning) => toDiagnosticIssue(warning, adminMode, adminAvailable));
}

export function uniqueWarningCount(warnings: RuntimeWarning[]): number {
  return new Set(warnings.map((warning) => warning.key)).size;
}

function currentSampleLabel(
  snapshot: RuntimeSnapshot,
  pollState: DiagnosticPollState,
): "Current" | "Paused" | "Stale" | "No sample" {
  if (snapshot.sampled_at_ms === null) return "No sample";
  if (pollState === "error") return "Stale";
  if (snapshot.settings.paused) return "Paused";
  return pollState === "native" ? "Current" : "Stale";
}

function linuxNetworkImpact(message: string): string {
  if (
    /permission[ _]denied|operation not permitted|access denied|as root|root user/i.test(message)
  ) {
    return "Linux denied permission to trace network traffic. Ask an administrator to allow bpftrace.";
  }
  if (message.includes("bpftrace_not_found")) {
    return "BatCave could not find bpftrace. Install bpftrace 0.22.0 or newer to see traffic by app.";
  }
  if (message.includes("bpftrace_version_unsupported")) {
    return "Update bpftrace to 0.22.0 or newer to see traffic by app.";
  }
  if (
    message.includes("bpftrace_unavailable") ||
    message.includes("bpftrace_version_unrecognized")
  ) {
    return "BatCave could not verify bpftrace. Check that version 0.22.0 or newer is installed.";
  }
  return "The Linux network probe stopped or failed to start. Check the error details for the cause.";
}

export function fedoraNetworkSetupFailure(error: unknown): string {
  switch (error) {
    case "cancelled":
      return "Setup cancelled. You can try again at any time.";
    case "restricted_launch":
      return "This launch blocks administrator approval. Reopen BatCave from the Fedora desktop and try again.";
    case "kernel_unsupported":
      return "This kernel did not expose working send and receive probes. System network totals are still available.";
    case "permission_denied":
      return "Fedora blocked administrator approval. Check that this session allows system prompts.";
    case "paused":
      return "Resume monitoring in Settings before trying again.";
    case "install_failed":
      return "Fedora could not install or update bpftrace. Check your connection and try again.";
    case "probe_failed":
      return "BatCave could not verify live readings. Check whether this system allows bpftrace.";
    case "unsupported":
      return "Automatic setup is unavailable on this system.";
    case "busy":
      return "Network setup is already running. Wait for it to finish.";
    case "timeout":
      return "Network setup timed out. Check for a Fedora approval prompt and try again.";
    default:
      return "Network setup failed. Try again.";
  }
}

function toDiagnosticIssue(
  warning: RuntimeWarning,
  adminMode: RuntimeAdminModeStatus,
  adminAvailable: boolean,
): DiagnosticIssue {
  const value = `${warning.key} ${warning.category} ${warning.message}`.toLocaleLowerCase();
  const action = adminAction(adminMode, adminAvailable);

  if (warning.key === LINUX_NETWORK_WARNING) {
    return {
      ...baseIssue(warning),
      title: "Per-app network activity is unavailable",
      impact: linuxNetworkImpact(warning.message),
      action: null,
      actionLabel: null,
    };
  }

  if (value.includes("collector_service")) {
    return {
      ...baseIssue(warning),
      title: "Collector service needs attention",
      impact:
        "Standard monitoring remains current while service-only process fields may be unavailable.",
      action: null,
      actionLabel: null,
    };
  }

  if (warning.key === "admin_mode" || value.includes("admin_mode") || value.includes("elevat")) {
    return {
      ...baseIssue(warning),
      title:
        adminMode.state === "failed"
          ? "Privileged collection stopped"
          : "Privileged access needs attention",
      impact:
        "Standard monitoring remains current while restricted process fields may be unavailable.",
      ...action,
    };
  }

  if (
    value.includes("network_attribution") ||
    value.includes("etw") ||
    value.includes("ebpf") ||
    value.includes("nstat")
  ) {
    return {
      ...baseIssue(warning),
      title: "App network activity is unavailable",
      impact: "System network totals remain current, but app-level network values may be missing.",
      ...action,
    };
  }

  if (warning.category === "persistence" || value.includes("persistence_")) {
    return {
      ...baseIssue(warning),
      title: "Local data needs attention",
      impact:
        "Monitoring continues, but settings, warm cache, or diagnostics may remain session-only.",
      action: null,
      actionLabel: null,
    };
  }

  if (value.includes("permission") || value.includes("access") || value.includes("denied")) {
    return {
      ...baseIssue(warning),
      title: "Some process details are blocked",
      impact: "BatCave cannot read every field for protected processes.",
      ...action,
    };
  }

  return {
    ...baseIssue(warning),
    title: titleCase(warning.category || "Collector limitation"),
    impact: "A collector reported a limitation. Available telemetry continues to update.",
    action: null,
    actionLabel: null,
  };
}

function baseIssue(warning: RuntimeWarning) {
  return {
    key: warning.key,
    raw: warning.message,
    occurredAtMs: warning.occurred_at_ms,
  };
}

function adminAction(
  adminMode: RuntimeAdminModeStatus,
  adminAvailable: boolean,
): Pick<DiagnosticIssue, "action" | "actionLabel"> {
  if (
    !adminAvailable ||
    adminMode.collector_service != null ||
    adminMode.state === "unavailable" ||
    adminMode.state === "active" ||
    adminMode.state === "recovering"
  ) {
    return { action: null, actionLabel: null };
  }

  if (adminMode.state === "requesting") {
    return { action: null, actionLabel: null };
  }

  if (adminMode.state === "failed") {
    return { action: "retry", actionLabel: "Retry privileged access" };
  }

  return { action: "enable", actionLabel: "Enable privileged access" };
}

function titleCase(value: string): string {
  return value.replaceAll("_", " ").replace(/\b\w/g, (character) => character.toLocaleUpperCase());
}
