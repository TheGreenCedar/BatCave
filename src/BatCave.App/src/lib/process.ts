import {
  displayGroupMetricValue,
  displayProcessMetricValue,
  formatBytes,
  formatPercent,
  formatRate,
  processMemoryTitle,
} from "./format.ts";
import type {
  GroupDetail,
  MetricCoverage,
  MetricQualityInfo,
  ProcessFocusMode,
  ProcessSample,
  ProcessViewRow,
  WorkloadDetail,
  SortColumn,
  SortDirection,
} from "./types";

export type FocusMode = ProcessFocusMode;
export type SortKey =
  | "attention"
  | "name"
  | "pid"
  | "cpu"
  | "memory"
  | "io"
  | "network"
  | "read"
  | "write"
  | "status"
  | "threads";

type WorkloadMetric = "cpu" | "memory" | "io" | "network";

export interface ProcessColumn {
  key: "name" | WorkloadMetric;
  label: string;
  description?: string;
  metric?: boolean;
}

export interface ProcessRates {
  readRate: number;
  writeRate: number;
  otherRate?: number;
}

export interface WorkloadMetrics {
  cpuPercent: number;
  memoryBytes: number;
  ioBps: number;
  networkBps: number;
  threads: number;
}

export type ProcessIconKind =
  | "batcave"
  | "apple"
  | "browser"
  | "code"
  | "chat"
  | "container"
  | "database"
  | "gpu"
  | "media"
  | "node"
  | "process"
  | "sync"
  | "terminal"
  | "windows";

export interface ProcessIdentity {
  icon: ProcessIconKind;
  group: string;
  isChild: boolean;
}

export interface FocusOption {
  value: FocusMode;
  label: string;
  description: string;
}

export const focusOptions: FocusOption[] = [
  {
    value: "all",
    label: "All apps",
    description: "Every app and process in the latest sample",
  },
  {
    value: "attention",
    label: "Busy now",
    description: "Apps with notable CPU, memory, I/O, or network use",
  },
  {
    value: "io",
    label: "I/O active",
    description: "Apps reading or writing to disk right now",
  },
];

export interface SortOption {
  value: SortKey;
  label: string;
  description: string;
}

export const sortOptions: SortOption[] = [
  {
    value: "attention",
    label: "Activity",
    description:
      "Activity ranks workloads by combined CPU, memory, disk and network use, weighted toward CPU.",
  },
  { value: "cpu", label: "CPU", description: "CPU use, one logical core = 100%" },
  { value: "memory", label: "Memory", description: "Resident memory" },
  { value: "io", label: "I/O", description: "Disk read and write rate" },
  { value: "network", label: "Network", description: "Network send and receive rate" },
  { value: "name", label: "Name", description: "Alphabetical by workload name" },
];

/**
 * Ranking sorts by a 5-sample moving average computed in the runtime, and the
 * emitted rows display those same averages.
 */
export const rankingWindowNote =
  "CPU, I/O and network average available readings from the last five samples. Apps join ranked sorting after three samples.";

export const processColumns: ProcessColumn[] = [
  { key: "name", label: "Workload", description: "App or process name" },
  {
    key: "cpu",
    label: "CPU / core",
    description: "CPU use, one logical core = 100%",
    metric: true,
  },
  { key: "memory", label: "Memory", description: "Resident memory", metric: true },
  {
    key: "io",
    label: "I/O",
    description: "Process reads and writes per second, including cached data",
    metric: true,
  },
  {
    key: "network",
    label: "Network",
    description: "Network sent + received per second",
    metric: true,
  },
];

export function processCountText(count: number): string {
  return `${count} ${count === 1 ? "process" : "processes"}`;
}

export function workloadReading(row: ProcessViewRow, metric: WorkloadMetric, missing = false) {
  if (missing) return { label: metric === "cpu" ? "Previous" : "—", title: "" };
  const detail = row.detail;
  const values = row.kind === "group" ? row.detail : row.detail.process;
  const value = {
    cpu: values.cpu_percent,
    memory: values.memory_bytes,
    io: detail.io_bps,
    network: detail.network_bps,
  }[metric];
  const format = metric === "cpu" ? formatPercent : metric === "memory" ? formatBytes : formatRate;
  const quality = values.quality?.[metric];
  const label =
    row.kind === "group"
      ? displayGroupMetricValue(value, quality, row.detail.coverage[metric], format)
      : displayProcessMetricValue(value, quality, format);
  const title =
    metric === "memory" && row.kind === "process"
      ? processMemoryTitle(row.detail.process)
      : (quality?.message ?? "");
  return { label, title };
}

export function countWorkloadRows(rows: ProcessViewRow[], stale?: ReadonlySet<string>): number {
  return rows.filter(
    (row) => (row.kind === "group" || !row.is_grouped) && !stale?.has(processViewRowKey(row)),
  ).length;
}

export function processCountLabel(
  matches: number,
  totalCount: number,
  mode: ProcessFocusMode,
  filterText: string,
  displayed: number,
): string {
  const scope = filterText.trim()
    ? "matching "
    : mode === "attention"
      ? "active "
      : mode === "io"
        ? "I/O "
        : "";
  const count = displayed < matches ? `${displayed} of ${matches}` : matches;
  return `${count} ${scope}${matches === 1 ? "workload" : "workloads"}${totalCount > 0 ? ` · ${processCountText(totalCount)} sampled` : ""}`;
}

export function processStatusLabel(status: string): string {
  switch (status.toLocaleLowerCase().trim()) {
    case "run":
    case "running":
    case "runnable":
      return "Running";
    case "sleep":
    case "sleeping":
    case "s":
      return "Sleeping";
    case "disk_sleep":
      return "Waiting on disk";
    case "idle":
      return "Idle";
    case "stopped":
      return "Stopped";
    case "zombie":
      return "Zombie";
    case "dead":
      return "Exited";
    case "parked":
      return "Parked";
    case "paging":
      return "Paging";
    case "wakekill":
      return "Stopping";
    case "":
    case "unknown":
      return "Unknown";
    default: {
      const label = status.toLocaleLowerCase().replaceAll("_", " ").trim();
      return label.charAt(0).toLocaleUpperCase() + label.slice(1);
    }
  }
}

export function processViewRowKey(row: ProcessViewRow): string {
  return row.detail.workload_id;
}

export function processRowSecondaryLabel(row: ProcessViewRow): string | null {
  if (row.kind === "group") {
    return row.root_pid
      ? `PID ${row.root_pid} · ${row.detail.process_count}`
      : String(row.detail.process_count);
  }

  if (row.is_grouped) {
    return `PID ${row.detail.process.pid}`;
  }

  const category = row.group_category?.trim();
  return category && category.toLocaleLowerCase() !== "processes" ? category : null;
}

export function processViewRowMetrics(row: ProcessViewRow): WorkloadMetrics {
  if (row.kind === "group") {
    return {
      cpuPercent: row.detail.cpu_percent,
      memoryBytes: row.detail.memory_bytes,
      ioBps: row.detail.io_bps,
      networkBps: row.detail.network_bps,
      threads: row.detail.threads,
    };
  }

  return {
    cpuPercent: row.detail.process.cpu_percent,
    memoryBytes: row.detail.process.memory_bytes,
    ioBps: row.detail.io_bps,
    networkBps: row.detail.network_bps,
    threads: row.detail.process.threads,
  };
}

export function selectedWorkloadDetail(
  rows: ProcessViewRow[],
  selection: string,
): WorkloadDetail | null {
  return rows.find((row) => processViewRowKey(row) === selection)?.detail ?? null;
}

export function isProcessViewRow(value: unknown): value is ProcessViewRow {
  if (!isRecord(value) || !isRecord(value.detail) || typeof value.icon_kind !== "string") {
    return false;
  }
  const detail = value.detail;

  if (value.kind === "process") {
    return (
      detail.kind === "process" &&
      typeof detail.workload_id === "string" &&
      detail.workload_id.startsWith("process:") &&
      isRecord(detail.process) &&
      typeof detail.process.pid === "string" &&
      typeof detail.process.start_time_ms === "number" &&
      typeof detail.io_bps === "number" &&
      typeof detail.network_bps === "number" &&
      typeof value.group_key === "string" &&
      typeof value.group_label === "string" &&
      typeof value.group_category === "string" &&
      typeof value.group_count === "number" &&
      typeof value.is_child === "boolean" &&
      typeof value.is_grouped === "boolean"
    );
  }

  if (value.kind !== "group" || detail.kind !== "group") return false;
  if (
    ["pid", "parent_pid", "exe", "access_state", "process", "representative"].some(
      (key) => key in detail,
    )
  ) {
    return false;
  }
  if ("process" in value || "representative" in value) return false;

  return (
    typeof detail.workload_id === "string" &&
    detail.workload_id.startsWith("group:") &&
    typeof detail.group_key === "string" &&
    typeof detail.label === "string" &&
    typeof detail.category === "string" &&
    typeof detail.process_count === "number" &&
    typeof detail.cpu_percent === "number" &&
    typeof detail.memory_bytes === "number" &&
    typeof detail.io_bps === "number" &&
    typeof detail.network_bps === "number" &&
    typeof detail.threads === "number" &&
    isRecord(detail.quality) &&
    isRecord(detail.quality.other_io) &&
    isRecord(detail.coverage) &&
    isRecord(detail.coverage.other_io)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function processSelectionKey(process: Pick<ProcessSample, "pid" | "start_time_ms">): string {
  return `process:${process.pid}:${process.start_time_ms}`;
}

const attentionCpuPercent = 10;
const attentionMemoryBytes = 900 * 1024 * 1024;
const attentionIoBps = 500 * 1024;
const attentionNetworkBps = 1024 * 1024;

export function processNeedsAttention(process: ProcessSample): boolean {
  return (
    process.cpu_percent >= attentionCpuPercent ||
    process.memory_bytes >= attentionMemoryBytes ||
    rawProcessIoRate(process) >= attentionIoBps ||
    rawProcessNetworkRate(process) >= attentionNetworkBps
  );
}

function rawProcessIoRate(process: ProcessSample): number {
  return process.io_read_bps + process.io_write_bps;
}

function rawProcessNetworkRate(process: ProcessSample): number {
  return (process.network_received_bps ?? 0) + (process.network_transmitted_bps ?? 0);
}

type ProcessAttentionMetricState =
  | "native"
  | "estimated"
  | "partial"
  | "held"
  | "unavailable"
  | "missing";

interface ProcessAttentionMetric {
  thresholdReached: boolean;
  label: string;
  quality?: MetricQualityInfo;
  hasValue: boolean;
}

function processAttentionMetricState(metric: ProcessAttentionMetric): ProcessAttentionMetricState {
  if (!metric.quality) return "missing";
  if (metric.quality.quality === "held") return "held";
  if (metric.quality.quality === "unavailable" || !metric.hasValue) return "unavailable";
  return metric.quality.quality;
}

function processActivityAttentionLabel(
  metric: ProcessAttentionMetric,
  state: "native" | "estimated" | "partial",
  allMetricsComplete: boolean,
): string {
  const qualifiers: string[] = [];
  if (state === "partial") qualifiers.push("limited");
  if (!allMetricsComplete && state !== "partial") qualifiers.push("telemetry limited");
  return qualifiers.length > 0 ? `${metric.label} · ${qualifiers.join(" · ")}` : metric.label;
}

export function processAttentionLabel(process: ProcessSample): string {
  const metrics: ProcessAttentionMetric[] = [
    {
      thresholdReached: process.cpu_percent >= attentionCpuPercent,
      label: "CPU activity",
      quality: process.quality?.cpu,
      hasValue: true,
    },
    {
      thresholdReached: process.memory_bytes >= attentionMemoryBytes,
      label: "memory activity",
      quality: process.quality?.memory,
      hasValue: true,
    },
    {
      thresholdReached: rawProcessIoRate(process) >= attentionIoBps,
      label: "I/O activity",
      quality: process.quality?.io,
      hasValue: true,
    },
    {
      thresholdReached: rawProcessNetworkRate(process) >= attentionNetworkBps,
      label: "network activity",
      quality: process.quality?.network,
      hasValue:
        process.network_received_bps !== undefined || process.network_transmitted_bps !== undefined,
    },
  ];
  const states = metrics.map(processAttentionMetricState);
  const allMetricsComplete = states.every((state) => state === "native" || state === "estimated");

  for (let index = 0; index < metrics.length; index += 1) {
    const metric = metrics[index];
    const state = states[index];
    if (
      metric.thresholdReached &&
      (state === "native" || state === "estimated" || state === "partial")
    ) {
      return processActivityAttentionLabel(metric, state, allMetricsComplete);
    }
  }

  if (states.every((state) => state === "unavailable")) return "Unavailable";
  if (states.includes("held")) return "Pending";
  if (states.includes("missing") || states.includes("partial") || states.includes("unavailable")) {
    return "Limited";
  }
  if (process.access_state !== "full") return "access limited";
  return "steady";
}

function groupMetricCanDisplayForAttention(
  quality: MetricQualityInfo,
  coverage: MetricCoverage,
): boolean {
  return coverage.available > 0 && quality.quality !== "held" && quality.quality !== "unavailable";
}

function groupMetricIsCompleteForAttention(
  quality: MetricQualityInfo,
  coverage: MetricCoverage,
): boolean {
  return (
    groupMetricCanDisplayForAttention(quality, coverage) &&
    quality.quality !== "partial" &&
    coverage.available === coverage.total
  );
}

function groupActivityLabel(
  label: string,
  quality: MetricQualityInfo,
  coverage: MetricCoverage,
  allMetricsComplete: boolean,
): string {
  if (quality.quality === "partial" || coverage.available < coverage.total) {
    return `${label} · ${coverage.available}/${coverage.total} · limited`;
  }
  if (!allMetricsComplete) return `${label} · telemetry limited`;
  return label;
}

export function groupAttentionLabel(detail: GroupDetail, limitedAccess: boolean): string {
  const metrics = [
    [detail.quality.cpu, detail.coverage.cpu],
    [detail.quality.memory, detail.coverage.memory],
    [detail.quality.io, detail.coverage.io],
    [detail.quality.network, detail.coverage.network],
  ] as const;
  const allMetricsComplete = metrics.every(([quality, coverage]) =>
    groupMetricIsCompleteForAttention(quality, coverage),
  );
  const activities = [
    [detail.cpu_percent >= 10, "CPU activity", detail.quality.cpu, detail.coverage.cpu],
    [
      detail.memory_bytes >= 900 * 1024 * 1024,
      "memory activity",
      detail.quality.memory,
      detail.coverage.memory,
    ],
    [detail.io_bps >= 500 * 1024, "I/O activity", detail.quality.io, detail.coverage.io],
    [
      detail.network_bps >= 1024 * 1024,
      "network activity",
      detail.quality.network,
      detail.coverage.network,
    ],
  ] as const;

  for (const [thresholdReached, label, quality, coverage] of activities) {
    if (thresholdReached && groupMetricCanDisplayForAttention(quality, coverage)) {
      return groupActivityLabel(label, quality, coverage, allMetricsComplete);
    }
  }

  if (allMetricsComplete) return limitedAccess ? "access limited" : "steady";

  const state = metrics.every(([quality]) => quality.quality === "held")
    ? "Pending"
    : metrics.every(([quality]) => quality.quality === "unavailable")
      ? "Unavailable"
      : "Limited";
  const coverage = metrics.find(
    ([quality, metricCoverage]) => !groupMetricIsCompleteForAttention(quality, metricCoverage),
  )?.[1] ?? { available: 0, total: detail.process_count };
  return `${state} · ${coverage.available}/${coverage.total} coverage`;
}

export function hasSameProcessOrder(
  current: ProcessViewRow[],
  incoming: ProcessViewRow[],
): boolean {
  if (current.length !== incoming.length) {
    return false;
  }

  return current.every(
    (row, index) => processViewRowKey(row) === processViewRowKey(incoming[index]),
  );
}

export interface RankingSettle {
  rows: ProcessViewRow[];
  settledAt: number;
}

export function settleProcessRanking(
  current: ProcessViewRow[],
  incoming: ProcessViewRow[],
  now: number,
  lastSettledAt: number,
  settleIntervalMs: number,
  isNearTie: (a: ProcessViewRow, b: ProcessViewRow) => boolean,
): RankingSettle {
  const reset = { rows: incoming, settledAt: now };
  if (now - lastSettledAt >= settleIntervalMs) return reset;

  // Only Overview's five leaders settle. Keep surviving neighbors in their
  // old order if every pair that changed places is still near a tie.
  const oldPosition = new Map(current.map((row, i) => [processViewRowKey(row), i]));
  const common = incoming.filter((row) => oldPosition.has(processViewRowKey(row)));
  if (common.length === 0) return reset;
  const position = (row: ProcessViewRow) => oldPosition.get(processViewRowKey(row))!;
  for (const [i, row] of common.entries()) {
    for (const earlier of common.slice(0, i)) {
      if (position(earlier) > position(row) && !isNearTie(earlier, row)) return reset;
    }
  }

  common.sort((a, b) => position(a) - position(b));
  let next = 0;
  const rows = incoming.map((row) =>
    oldPosition.has(processViewRowKey(row)) ? common[next++] : row,
  );
  return { rows, settledAt: lastSettledAt };
}

/** Two ranked values count as a near-tie within an absolute floor or 15% of the larger value. */
export function rankingNearTie(floor: number): (a: number, b: number) => boolean {
  return (a, b) => Math.abs(a - b) <= Math.max(floor, 0.15 * Math.max(Math.abs(a), Math.abs(b)));
}

// A matching family includes every sibling. In individual mode, only matches
// appear, with their own readings and PID, irrespective of the parent's rank.
export function individualRows(
  rows: ProcessViewRow[],
  key: SortKey,
  direction: SortDirection,
  search: string,
): ProcessViewRow[] {
  const needle = search.trim().toLowerCase();
  const factor = direction === "asc" ? 1 : -1;
  const individuals = rows.flatMap((row) => {
    if (row.kind !== "process") return [];
    const p = row.detail.process;
    if (needle && ![p.name, p.pid, p.exe].some((value) => value.toLowerCase().includes(needle)))
      return [];
    const metric = key === "io" || key === "network" || key === "memory" ? key : "cpu";
    const quality = p.quality?.[metric]?.quality;
    const value =
      metric === "cpu"
        ? p.cpu_percent
        : metric === "memory"
          ? p.memory_bytes
          : metric === "io"
            ? row.detail.io_bps
            : row.detail.network_bps;
    return [
      { row, p, value: quality && quality !== "unavailable" && quality !== "held" ? value : null },
    ];
  });
  return individuals
    .sort((a, b) => {
      if (key === "name")
        return factor * a.p.name.localeCompare(b.p.name) || Number(a.p.pid) - Number(b.p.pid);
      if ((a.value === null) !== (b.value === null)) return a.value === null ? 1 : -1;
      return factor * ((a.value ?? 0) - (b.value ?? 0)) || Number(a.p.pid) - Number(b.p.pid);
    })
    .map(({ row, p }) => ({
      ...row,
      is_grouped: false,
      is_child: false,
      group_category: "PID " + p.pid,
    }));
}

export function windowProcessViewRows(
  rows: ProcessViewRow[],
  visibleRowLimit: number,
  offset = 0,
): ProcessViewRow[] {
  const windowed: ProcessViewRow[] = [];
  let visibleRowCount = 0;

  for (const row of rows) {
    const isVisibleByDefault = row.kind === "group" || !row.is_grouped;
    if (isVisibleByDefault) {
      if (visibleRowCount >= offset + Math.max(1, visibleRowLimit)) {
        break;
      }
      visibleRowCount += 1;
    }

    if (visibleRowCount > offset) windowed.push(row);
  }

  return windowed;
}

export function workloadSelectionMatchesRow(row: ProcessViewRow, selection: string): boolean {
  return row.detail.workload_id === selection;
}

export function selectedGroupKey(rows: ProcessViewRow[], selection: string): string | undefined {
  const row = rows.find((row) => workloadSelectionMatchesRow(row, selection));
  return row?.kind === "process" && row.is_grouped ? row.group_key : undefined;
}

export function inspectionLabel(row: ProcessViewRow, stale: boolean): string {
  const name =
    row.kind === "group"
      ? `${row.detail.label} group${row.root_pid ? ", PID " + row.root_pid : ""}`
      : `${row.detail.process.name}, PID ${row.detail.process.pid}`;
  return `Inspect ${name}${stale ? ". Previous listing" : ""}`;
}

export class ProcessInteraction {
  private pointer = false;
  private focus = false;

  set(source: "pointer" | "focus", active: boolean): boolean {
    this[source] = active;
    return this.pointer || this.focus;
  }
}

export function shouldHoldProcessOrder(interaction: {
  view: import("./monitor.ts").AppView;
  interacting: boolean;
}): boolean {
  return interaction.view === "explore" && interaction.interacting;
}

export interface RankedRows {
  rows: ProcessViewRow[];
  updateAvailable: boolean;
  /** No matching live row or membership. This does not establish an exit. */
  staleKeys: Set<string>;
}

export function advanceProcessRanking(
  current: ProcessViewRow[],
  incoming: ProcessViewRow[],
  held: boolean,
  limit?: number,
  offset = 0,
): RankedRows {
  const next = limit === undefined ? incoming : windowProcessViewRows(incoming, limit, offset);
  const staleKeys = new Set<string>();
  if (!held || current.length === 0) return { rows: next, updateAvailable: false, staleKeys };

  // Hold positions, never readings. A row below the display limit can still be live.
  const byId = new Map(incoming.map((row) => [processViewRowKey(row), row]));
  // Group IDs already include every member. A process may retain its own
  // identity when it moves, but its previous placement is no longer live.
  const rows = current.map((row) => {
    const key = processViewRowKey(row);
    const fresh = byId.get(key);
    if (
      fresh &&
      (row.kind === "group" ||
        (fresh.kind === "process" &&
          row.is_grouped === fresh.is_grouped &&
          (!row.is_grouped || row.group_key === fresh.group_key)))
    )
      return fresh;
    staleKeys.add(key);
    return row;
  });
  return {
    rows,
    updateAvailable: staleKeys.size > 0 || !hasSameProcessOrder(current, next),
    staleKeys,
  };
}

const sortColumnByKey: Record<SortKey, SortColumn> = {
  attention: "attention",
  name: "name",
  pid: "pid",
  cpu: "cpu_pct",
  memory: "memory_bytes",
  io: "io_bps",
  network: "network_bps",
  read: "io_bps",
  write: "io_bps",
  status: "name",
  threads: "threads",
};

const sortKeyByColumn: Partial<Record<SortColumn, SortKey>> = {
  attention: "attention",
  cpu_pct: "cpu",
  memory_bytes: "memory",
  io_bps: "io",
  network_bps: "network",
  name: "name",
  pid: "pid",
};

export function processIoRate(
  process: ProcessSample,
  processRates: Record<string, ProcessRates>,
): number {
  const rates = processRates[processSelectionKey(process)];
  return (rates?.readRate ?? process.io_read_bps) + (rates?.writeRate ?? process.io_write_bps);
}

export function processOtherIoRate(
  process: ProcessSample,
  processRates: Record<string, ProcessRates>,
): number | undefined {
  const rates = processRates[processSelectionKey(process)];
  return rates?.otherRate ?? process.other_io_bps;
}

export function defaultSortDirection(key: SortKey): SortDirection {
  return key === "attention" ||
    key === "cpu" ||
    key === "memory" ||
    key === "io" ||
    key === "network" ||
    key === "threads"
    ? "desc"
    : "asc";
}

export function nextSortDirection(direction: SortDirection): SortDirection {
  return direction === "asc" ? "desc" : "asc";
}

export function sortDirectionButtonLabel(direction: SortDirection): string {
  const current = direction === "asc" ? "ascending" : "descending";
  const next = direction === "asc" ? "descending" : "ascending";
  return `Sort direction: ${current}. Change to ${next}.`;
}

export function sortColumnForKey(key: SortKey): SortColumn {
  return sortColumnByKey[key];
}

export function sortKeyForColumn(column: SortColumn): SortKey {
  return sortKeyByColumn[column] ?? "attention";
}

export function sortAriaValue(
  key: SortKey,
  activeKey: SortKey,
  direction: SortDirection,
): "ascending" | "descending" | "none" {
  if (activeKey !== key) {
    return "none";
  }

  return direction === "asc" ? "ascending" : "descending";
}

export function sortButtonLabel(
  column: ProcessColumn,
  activeKey: SortKey,
  direction: SortDirection,
): string {
  if (activeKey === column.key) {
    const nextDirection = direction === "asc" ? "descending" : "ascending";
    return `${column.label}, sorted ${direction === "asc" ? "ascending" : "descending"}. Sort ${nextDirection}.`;
  }

  const defaultDirection = defaultSortDirection(column.key) === "asc" ? "ascending" : "descending";
  return `Sort by ${column.label} ${defaultDirection}.`;
}

export function processIdentity(process: ProcessSample): ProcessIdentity {
  const haystack = `${process.name} ${process.exe}`.toLocaleLowerCase();
  const name = process.name.toLocaleLowerCase();

  const isChild =
    name.startsWith("--") ||
    haystack.includes("--type=") ||
    haystack.includes("renderer") ||
    haystack.includes("gpu-process") ||
    haystack.includes("utility");

  if (haystack.includes("batcave")) {
    return { icon: "batcave", group: "BatCave", isChild };
  }

  if (matchesAny(haystack, ["chrome", "msedge", "firefox", "brave", "browser", "safari"])) {
    return { icon: "browser", group: "Browsers", isChild };
  }

  if (matchesAny(haystack, ["code.exe", "visual studio code", "\\code\\", "/code/"])) {
    return { icon: "code", group: "Developer tools", isChild };
  }

  if (matchesAny(haystack, ["node", "npm", "deno", "bun.exe"])) {
    return { icon: "node", group: "Runtimes", isChild };
  }

  if (matchesAny(haystack, ["iterm", "terminal.app", "windowsterminal", "kitty"])) {
    return { icon: "terminal", group: "Terminals", isChild };
  }

  if (haystack.includes("docker")) {
    return { icon: "container", group: "Containers", isChild };
  }

  if (matchesAny(haystack, ["postgres", "mysql", "redis", "sqlserver", "mariadb"])) {
    return { icon: "database", group: "Databases", isChild };
  }

  if (matchesAny(haystack, ["slack", "teams", "discord", "zoom"])) {
    return { icon: "chat", group: "Communication", isChild };
  }

  if (matchesAny(haystack, ["spotify", "vlc", "media player"])) {
    return { icon: "media", group: "Media", isChild };
  }

  if (matchesAny(haystack, ["dropbox", "onedrive", "googledrive"])) {
    return { icon: "sync", group: "Sync", isChild };
  }

  if (matchesAny(haystack, ["nvidia", "amd", "radeon", "intel graphics"])) {
    return { icon: "gpu", group: "GPU", isChild };
  }

  if (
    matchesAny(haystack, ["finder", "kernel_task", "windowserver", "controlcenter", "mds_stores"])
  ) {
    return { icon: "apple", group: "macOS", isChild };
  }

  if (
    matchesAny(haystack, [
      "applicationframehost",
      "conhost",
      "ctfmon",
      "dwm",
      "explorer.exe",
      "phoneexperiencehost",
      "searchindexer",
      "securityhealthservice",
      "shellexperiencehost",
      "sihost",
      "startmenuexperiencehost",
      "svchost",
      "textinputhost",
      "widgetservice",
      "windows",
    ])
  ) {
    return { icon: "windows", group: "Windows", isChild };
  }

  return { icon: "process", group: "Processes", isChild };
}

function matchesAny(value: string, needles: string[]): boolean {
  return needles.some((needle) => value.includes(needle));
}
