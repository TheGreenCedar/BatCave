import { metricPresentation } from "./telemetryPresentation.ts";
import type {
  AccessState,
  KernelPoolKind,
  KernelPoolTag,
  GroupDetail,
  MetricCoverage,
  MetricQuality,
  MetricQualityInfo,
  MetricSource,
  ProcessSample,
  RuntimePlatform,
  SystemMetricQuality,
} from "./types";

export function formatBytes(value: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let amount = Math.max(0, value);
  let unit = 0;

  while (amount >= 1024 && unit < units.length - 1) {
    amount /= 1024;
    unit += 1;
  }

  return `${amount >= 10 || unit === 0 ? amount.toFixed(0) : amount.toFixed(1)} ${units[unit]}`;
}

export function formatRate(value: number): string {
  return `${formatBytes(value)}/s`;
}

export function formatOptionalRate(value: number | undefined): string {
  return value === undefined ? "Unavailable" : formatRate(value);
}

export function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}

export function formatInterval(value: number): string {
  return value < 1000 ? `${value} ms` : `${value / 1000}s`;
}

export function metricQualityLabel(
  metric: MetricQualityInfo | undefined,
  fallback: string,
): string {
  if (!metric) {
    return fallback;
  }

  const quality = formatMetricQuality(metric.quality);
  const source = metric.source ? formatMetricSource(metric.source) : "";
  return source ? `${quality} / ${source}` : quality;
}

/**
 * Returns the compact quality vocabulary used in high-density summaries.
 * The detailed, source-aware label remains available through metricQualityLabel.
 */
export function metricQualityShortLabel(
  metric: MetricQualityInfo | undefined,
  fallback: string,
): string {
  if (!metric) {
    return fallback;
  }

  switch (metric.quality) {
    case "native":
    case "estimated":
      return "Native";
    case "partial":
      return "Partial";
    case "held":
      return "Held";
    case "unavailable":
      return "Unavailable";
    default:
      return fallback;
  }
}

export function displayMetricValue<T>(
  value: T,
  metric: MetricQualityInfo | undefined,
  sampledAtMs: number | null,
  formatter: (value: T) => string,
): string {
  const presentation = metricPresentation(metric, "live", sampledAtMs !== null);
  return presentation.canDisplay ? formatter(value) : presentation.emptyLabel;
}

export function displayAccountingMetricValue<T>(
  value: T | null | undefined,
  metric: MetricQualityInfo | undefined,
  formatter: (value: T) => string,
): string {
  if (value === null || value === undefined || metric?.quality === "unavailable") {
    return "Unavailable";
  }
  if (metric?.quality === "held") {
    return "Held";
  }
  return formatter(value);
}

export function logicalCpuMetricQuality(
  quality: SystemMetricQuality,
): MetricQualityInfo | undefined {
  if (quality.cpu?.quality === "held" || quality.cpu?.quality === "unavailable") {
    return quality.cpu;
  }
  return quality.logical_cpu ?? quality.cpu;
}

export function displayProcessMetricValue<T>(
  value: T,
  metric: MetricQualityInfo | undefined,
  formatter: (value: T) => string,
): string {
  const presentation = metricPresentation(metric, "live", true);
  return presentation.canDisplay ? formatter(value) : presentation.emptyLabel;
}

export function processMetricIsPublishable(metric: MetricQualityInfo | undefined): boolean {
  return metric !== undefined && metric.quality !== "unavailable" && metric.quality !== "held";
}

export function nextProcessMetricHistory(
  points: number[],
  value: number,
  quality: MetricQualityInfo | undefined,
  maxPoints: number,
): number[] {
  if (!processMetricIsPublishable(quality)) return [];
  const nextValue = Number.isFinite(value) ? value : 0;
  return [...points, nextValue].slice(-Math.max(1, maxPoints));
}

function observationQualifier(quality: MetricQualityInfo | undefined): string {
  return quality?.quality === "partial" ? " (partial: some sources didn't report)" : "";
}

export function processFindingLabel(
  process: ProcessSample,
  readWriteIoRate: number,
  networkRate: number,
  memoryLabel: string,
): string {
  if (processMetricIsPublishable(process.quality?.cpu) && process.cpu_percent >= 30) {
    return `CPU usage is ${formatPercent(process.cpu_percent)} of one logical core${observationQualifier(process.quality?.cpu)}.`;
  }
  if (
    processMetricIsPublishable(process.quality?.memory) &&
    process.memory_bytes >= 900 * 1024 * 1024
  ) {
    return `${memoryLabel} is ${formatBytes(process.memory_bytes)}${observationQualifier(process.quality?.memory)}.`;
  }
  if (processMetricIsPublishable(process.quality?.io) && readWriteIoRate >= 500 * 1024) {
    return `Read/write I/O is ${formatRate(readWriteIoRate)}${observationQualifier(process.quality?.io)}.`;
  }
  if (processMetricIsPublishable(process.quality?.network) && networkRate >= 1024 * 1024) {
    return `Process network traffic is ${formatRate(networkRate)}${observationQualifier(process.quality?.network)}.`;
  }
  const activityQuality = [
    process.quality?.cpu,
    process.quality?.memory,
    process.quality?.io,
    process.quality?.network,
  ];
  if (activityQuality.some((quality) => quality?.quality === "held")) {
    return "Activity metrics are pending for this workload.";
  }
  if (activityQuality.some((quality) => quality?.quality === "unavailable")) {
    return "Some activity metrics are unavailable for this workload.";
  }
  if (activityQuality.some((quality) => quality === undefined)) {
    return "Some activity metric quality was not reported for this workload.";
  }
  return "Activity measurements are available for this sample.";
}

export function processActivityLabel(
  process: ProcessSample,
  readWriteIoRate: number,
  networkRate: number,
): string {
  if (processMetricIsPublishable(process.quality?.cpu) && process.cpu_percent >= 30) return "CPU";
  if (
    processMetricIsPublishable(process.quality?.memory) &&
    process.memory_bytes >= 900 * 1024 * 1024
  ) {
    return "Memory";
  }
  if (processMetricIsPublishable(process.quality?.io) && readWriteIoRate >= 500 * 1024) {
    return "I/O";
  }
  if (processMetricIsPublishable(process.quality?.network) && networkRate >= 1024 * 1024) {
    return "Network";
  }
  const activityQuality = [
    process.quality?.cpu,
    process.quality?.memory,
    process.quality?.io,
    process.quality?.network,
  ];
  if (activityQuality.some((quality) => quality?.quality === "held")) return "Pending";
  if (activityQuality.some((quality) => quality === undefined)) return "Quality not reported";
  if (activityQuality.every((quality) => quality?.quality === "unavailable")) return "Unavailable";
  if (activityQuality.some((quality) => quality?.quality === "unavailable")) return "Partial";
  return "Sampled";
}

function joinActivitySummary(primary: string[], secondary: string[]): string {
  return [...(primary.length > 0 ? [primary.join(" and ")] : []), ...secondary].join("; ");
}

/** Plain-language activity sentence for the inspector lead, built only from displayable metrics. */
export function processActivitySummary(
  process: ProcessSample,
  readWriteIoRate: number,
  networkRate: number,
  platformName: string,
): string {
  const primary: string[] = [];
  const secondary: string[] = [];
  if (processMetricIsPublishable(process.quality?.cpu)) {
    primary.push(`${formatPercent(process.cpu_percent)} of one core`);
  }
  if (processMetricIsPublishable(process.quality?.memory)) {
    primary.push(`${formatBytes(process.memory_bytes)} of memory`);
  }
  if (processMetricIsPublishable(process.quality?.io) && readWriteIoRate > 0) {
    secondary.push(`disk ${formatRate(readWriteIoRate)}`);
  }
  if (processMetricIsPublishable(process.quality?.network) && networkRate > 0) {
    secondary.push(`network ${formatRate(networkRate)}`);
  }
  const summary = joinActivitySummary(primary, secondary);
  if (summary) return `Using ${summary}.`;

  const qualities = [
    process.quality?.cpu,
    process.quality?.memory,
    process.quality?.io,
    process.quality?.network,
  ];
  if (qualities.some((quality) => quality?.quality === "held")) {
    return "Measurements are pending for this workload.";
  }
  if (process.access_state === "denied") {
    return `${platformName} doesn't allow BatCave to read this process's activity.`;
  }
  return "Measurements are unavailable for this workload.";
}

/** Same lead sentence for a workload group. */
export function groupActivitySummary(detail: GroupDetail): string {
  const count = `${detail.process_count} ${detail.process_count === 1 ? "process" : "processes"}`;
  const primary: string[] = [];
  const secondary: string[] = [];
  if (groupMetricCanDisplay(detail.quality.cpu, detail.coverage.cpu)) {
    primary.push(`${formatPercent(detail.cpu_percent)} of one core`);
  }
  if (groupMetricCanDisplay(detail.quality.memory, detail.coverage.memory)) {
    primary.push(`${formatBytes(detail.memory_bytes)} of memory`);
  }
  if (groupMetricCanDisplay(detail.quality.io, detail.coverage.io) && detail.io_bps > 0) {
    secondary.push(`disk ${formatRate(detail.io_bps)}`);
  }
  if (
    groupMetricCanDisplay(detail.quality.network, detail.coverage.network) &&
    detail.network_bps > 0
  ) {
    secondary.push(`network ${formatRate(detail.network_bps)}`);
  }
  const summary = joinActivitySummary(primary, secondary);
  if (summary) return `${count} using ${summary}.`;

  const limitations = [
    groupMetricLimitation(detail.quality.cpu, detail.coverage.cpu),
    groupMetricLimitation(detail.quality.memory, detail.coverage.memory),
    groupMetricLimitation(detail.quality.io, detail.coverage.io),
    groupMetricLimitation(detail.quality.network, detail.coverage.network),
  ];
  if (limitations.some((limitation) => limitation === "pending")) {
    return "Measurements are pending for this workload group.";
  }
  return "Measurements are unavailable for this workload group.";
}

export function processTrustLabel(process: ProcessSample): string {
  const qualities = [
    process.quality?.cpu,
    process.quality?.memory,
    process.quality?.io,
    process.quality?.other_io,
    process.quality?.network,
    process.quality?.threads,
    process.quality?.handles,
  ];
  if (qualities.some((quality) => quality === undefined)) return "Quality not reported";
  const reported = qualities as MetricQualityInfo[];
  if (reported.some((quality) => quality.quality === "held")) return "Pending coverage";
  if (reported.every((quality) => quality.quality === "unavailable")) return "Unavailable";
  if (reported.every((quality) => quality.quality === "native")) return "Native";
  return "Partial coverage";
}

export function groupMetricCanDisplay(
  metric: MetricQualityInfo | undefined,
  coverage: MetricCoverage | undefined,
): boolean {
  return (
    !!metric &&
    !!coverage &&
    coverage.available > 0 &&
    metric.quality !== "held" &&
    metric.quality !== "unavailable"
  );
}

export function displayGroupMetricValue<T>(
  value: T,
  metric: MetricQualityInfo | undefined,
  coverage: MetricCoverage | undefined,
  formatter: (value: T) => string,
): string {
  if (!metric || !coverage || (metric.quality === "partial" && coverage.available === 0)) {
    return "Limited";
  }
  if (metric.quality === "held") {
    return "Pending";
  }
  if (metric.quality === "unavailable") {
    return "Unavailable";
  }
  if (coverage.available === 0) {
    return "Limited";
  }
  const formatted = formatter(value);
  if (coverage.available < coverage.total) {
    return `${formatted} · ${coverage.available}/${coverage.total}`;
  }
  return metric.quality === "partial" ? `${formatted} · limited` : formatted;
}

function groupMetricIsComplete(
  metric: MetricQualityInfo | undefined,
  coverage: MetricCoverage | undefined,
): boolean {
  return (
    groupMetricCanDisplay(metric, coverage) &&
    metric?.quality !== "partial" &&
    coverage?.available === coverage?.total
  );
}

function groupMetricLimitation(
  metric: MetricQualityInfo,
  coverage: MetricCoverage,
): "complete" | "pending" | "unavailable" | "limited" {
  if (groupMetricIsComplete(metric, coverage)) return "complete";
  if (metric.quality === "held") return "pending";
  if (metric.quality === "unavailable") return "unavailable";
  return "limited";
}

function groupHighFinding(
  message: string,
  metric: MetricQualityInfo,
  coverage: MetricCoverage,
): string {
  if (metric.quality === "partial" || coverage.available < coverage.total) {
    const trimmed = message.endsWith(".") ? message.slice(0, -1) : message;
    return `${trimmed} (partial: ${coverage.available} of ${coverage.total} processes reported).`;
  }
  return message;
}

export function groupFindingLabel(detail: GroupDetail): string {
  if (groupMetricCanDisplay(detail.quality.cpu, detail.coverage.cpu) && detail.cpu_percent >= 30) {
    return groupHighFinding(
      `Aggregate CPU usage is ${formatPercent(detail.cpu_percent)} of one logical core.`,
      detail.quality.cpu,
      detail.coverage.cpu,
    );
  }
  if (
    groupMetricCanDisplay(detail.quality.memory, detail.coverage.memory) &&
    detail.memory_bytes >= 900 * 1024 * 1024
  ) {
    return groupHighFinding(
      `Aggregate resident memory is ${formatBytes(detail.memory_bytes)}.`,
      detail.quality.memory,
      detail.coverage.memory,
    );
  }
  if (groupMetricCanDisplay(detail.quality.io, detail.coverage.io) && detail.io_bps >= 500 * 1024) {
    return groupHighFinding(
      `Aggregate read/write I/O is ${formatRate(detail.io_bps)}.`,
      detail.quality.io,
      detail.coverage.io,
    );
  }
  if (
    groupMetricCanDisplay(detail.quality.network, detail.coverage.network) &&
    detail.network_bps >= 1024 * 1024
  ) {
    return groupHighFinding(
      `Aggregate network traffic is ${formatRate(detail.network_bps)}.`,
      detail.quality.network,
      detail.coverage.network,
    );
  }

  const networkLimitation = groupMetricLimitation(detail.quality.network, detail.coverage.network);
  if (networkLimitation === "pending") {
    return "Network aggregate activity is pending for this group.";
  }
  if (networkLimitation === "unavailable") {
    return "Network aggregate activity is unavailable for this group.";
  }
  if (networkLimitation === "limited") {
    return "Network aggregate activity is partial — some processes didn't report.";
  }

  const otherLimitations = [
    groupMetricLimitation(detail.quality.cpu, detail.coverage.cpu),
    groupMetricLimitation(detail.quality.memory, detail.coverage.memory),
    groupMetricLimitation(detail.quality.io, detail.coverage.io),
    groupMetricLimitation(detail.quality.threads, detail.coverage.threads),
  ].filter((limitation) => limitation !== "complete");
  if (otherLimitations.length > 0) {
    if (otherLimitations.every((limitation) => limitation === "pending")) {
      return "Some aggregate activity is pending for this workload group.";
    }
    if (otherLimitations.every((limitation) => limitation === "unavailable")) {
      return "Some aggregate activity is unavailable for this workload group.";
    }
    return "Some aggregate activity is partial — some processes didn't report.";
  }

  return "Aggregate measurements are available for this sample.";
}

export function metricQualityAction(metric: MetricQualityInfo | undefined): string {
  if (!metric) {
    return "";
  }

  if (metric.message) {
    return metric.message;
  }

  if (metric.quality === "held") {
    return "waiting for sample";
  }

  if (metric.quality === "partial") {
    return "fallback/incomplete source";
  }

  if (metric.quality === "unavailable") {
    return "unavailable/permissions";
  }

  return "";
}

export interface QualityGuidanceEntry {
  metrics: string;
  message: string;
  consequence: string;
}

export function qualityGuidanceEntries(quality: SystemMetricQuality): QualityGuidanceEntry[] {
  const metrics: [string, MetricQualityInfo | undefined][] = [
    ["Machine CPU", quality.cpu],
    ["Kernel CPU", quality.kernel_cpu],
    ["Busiest core", quality.logical_cpu],
    ["Memory", quality.memory],
    ["Swap", quality.swap],
    ["Disk read/write", quality.disk],
    ["Network", quality.network],
  ];
  const entries: QualityGuidanceEntry[] = [];

  for (const [label, metric] of metrics) {
    const message = metricQualityAction(metric);
    if (!message) continue;
    const consequence =
      metric?.quality === "held"
        ? "Shown as Pending until a sample arrives."
        : metric?.quality === "partial"
          ? "Shown with a Limited badge."
          : metric?.quality === "unavailable"
            ? "Shown as Unavailable."
            : "";
    const existing = entries.find(
      (entry) => entry.message === message && entry.consequence === consequence,
    );
    if (existing) {
      existing.metrics = `${existing.metrics}, ${label}`;
    } else {
      entries.push({ metrics: label, message, consequence });
    }
  }

  return entries;
}

export function qualityGuidance(quality: SystemMetricQuality): string[] {
  return [
    quality.cpu,
    quality.kernel_cpu,
    quality.logical_cpu,
    quality.memory,
    quality.swap,
    quality.disk,
    quality.network,
  ].reduce<string[]>((guidance, metric) => {
    const action = metricQualityAction(metric);
    if (action && !guidance.includes(action)) guidance.push(action);
    return guidance;
  }, []);
}

export function formatMetricQuality(value: MetricQuality): string {
  switch (value) {
    case "native":
      return "Native";
    case "estimated":
      return "Estimated";
    case "held":
      return "Held";
    case "partial":
      return "Partial";
    case "unavailable":
      return "Unavailable";
    default:
      return value;
  }
}

export function formatMetricSource(value: MetricSource): string {
  switch (value) {
    case "direct_api":
      return "direct API";
    case "interface_aggregate":
      return "interface aggregate";
    case "process_aggregate":
      return "process aggregate";
    case "ebpf":
      return "eBPF";
    case "nstat":
      return "NStat";
    default:
      return value.replaceAll("_", " ");
  }
}

export function accessLabel(access: AccessState): string {
  if (access === "full") {
    return "Full";
  }

  return access === "partial" ? "Partial" : "Denied";
}

export function processMemoryQuality(process: ProcessSample): MetricQualityInfo | undefined {
  return process.quality?.memory;
}

export function processBytesLabel(process: ProcessSample, value: number): string {
  return displayProcessMetricValue(value, processMemoryQuality(process), formatBytes);
}

export function processPrivateMemoryValue(
  process: ProcessSample,
  platform: RuntimePlatform,
): string {
  if (platform === "macos") {
    const quality = processMemoryQuality(process);
    if (!processMetricIsPublishable(quality)) {
      return displayProcessMetricValue(process.private_bytes, quality, formatBytes);
    }
    return quality?.quality === "native" && process.private_bytes > 0
      ? formatBytes(process.private_bytes)
      : "Unavailable";
  }
  return processBytesLabel(process, process.private_bytes);
}

export function processMemoryTitle(process: ProcessSample): string {
  const quality = processMemoryQuality(process);
  if (quality?.message) {
    return quality.message;
  }

  return metricQualityLabel(quality, "Quality not reported");
}

export function optionalBytes(value: number | undefined): string {
  return value === undefined ? "--" : formatBytes(value);
}

export function poolKindLabel(kind: KernelPoolKind): string {
  return kind === "nonpaged" ? "Nonpaged" : "Paged";
}

export function driverCandidateLabel(tag: KernelPoolTag): string {
  if (tag.driver_candidates_pending) {
    return "Checking local drivers";
  }

  return tag.driver_candidates.length > 0 ? tag.driver_candidates.join(", ") : "No local candidate";
}

export function poolTagKey(tag: KernelPoolTag): string {
  return `${tag.tag}:${tag.kind}`;
}

export function poolTagBytesValue(tag: KernelPoolTag): string {
  return displayAccountingMetricValue(tag.bytes, tag.quality?.bytes, formatBytes);
}
