import type { RuntimeSnapshot, SystemHistoryPoint, MetricQuality, TrendState } from "./types.ts";
import { metricPresentation } from "./telemetryPresentation.ts";
import type { ChartPalette } from "./themes.ts";
import type { HistoryMetric, WorkloadHistoryPoint } from "./workloadInspection.ts";
import { formatBytes, formatPercent, formatRate, logicalCpuMetricQuality } from "./format.ts";

export type AppView = "overview" | "history" | "explore";
export interface MachineInfo {
  os: string | null;
  processor: string | null;
  physical_cores: number | null;
  logical_cores: number | null;
  boot_time_s: number | null;
}

export type ProcessAtSample = {
  stable_id: string;
  pid: string;
  name: string;
  cpu: number | null;
  memory: number | null;
  io: number | null;
  network: number | null;
} & Record<"cpu_quality" | "memory_quality" | "io_quality" | "network_quality", MetricQuality>;

type Sample = Pick<RuntimeSnapshot, "sample_seq" | "sampled_at_ms" | "system">;

export function retainSamples(
  previous: SystemHistoryPoint[],
  incoming: Sample[],
): SystemHistoryPoint[] {
  const samples = [...previous];
  for (const { sample_seq, sampled_at_ms, system } of incoming) {
    if (sampled_at_ms === null || sample_seq <= (samples.at(-1)?.sample_seq ?? -1)) continue;
    // Keep chart readings only, never a snapshot's process list or kernel tag catalog.
    const { memory_accounting: _accounting, ...metrics } = system;
    samples.push({ sample_seq, sampled_at_ms, system: metrics });
  }
  return samples.slice(-360);
}

export type MachineSeries =
  | "disk"
  | "network"
  | "cpu"
  | "memory"
  | "diskRead"
  | "diskWrite"
  | "netRx"
  | "netTx"
  | "swap";
export function machineReading(
  { system: s }: Pick<SystemHistoryPoint, "system">,
  key: MachineSeries,
): number | null {
  const metric =
    key === "diskRead" || key === "diskWrite"
      ? "disk"
      : key === "netRx" || key === "netTx"
        ? "network"
        : key;
  if (!metricPresentation(s.quality?.[metric], "live", true).canDisplay) return null;
  switch (key) {
    case "cpu":
      return s.cpu_percent;
    case "memory":
      return s.memory_total_bytes ? (100 * s.memory_used_bytes) / s.memory_total_bytes : null;
    case "disk":
      return s.disk_read_bps + s.disk_write_bps;
    case "network":
      return s.network_received_bps + s.network_transmitted_bps;
    case "diskRead":
      return s.disk_read_bps;
    case "diskWrite":
      return s.disk_write_bps;
    case "netRx":
      return s.network_received_bps;
    case "netTx":
      return s.network_transmitted_bps;
    case "swap":
      return s.swap_total_bytes && s.swap_used_bytes !== undefined
        ? (100 * s.swap_used_bytes) / s.swap_total_bytes
        : null;
  }
}

export function sampleGap(a: SystemHistoryPoint, b: SystemHistoryPoint, interval: number): boolean {
  const elapsed = b.sampled_at_ms - a.sampled_at_ms;
  return (
    b.sample_seq !== a.sample_seq + 1 || elapsed <= 0 || elapsed > Math.max(2500, interval * 2.5)
  );
}

type Timed = { sampled_at_ms: number };

export const chartClock = new Intl.DateTimeFormat(undefined, {
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export function sampleX(points: Timed[], point: Timed) {
  const first = points[0].sampled_at_ms;
  const span = points[points.length - 1].sampled_at_ms - first;
  return span > 0 ? (1000 * (point.sampled_at_ms - first)) / span : 1000;
}

export function nearestSample(points: Timed[], event: MouseEvent & { currentTarget: HTMLElement }) {
  const rect = event.currentTarget.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 1000;
  let best = 0;
  for (let i = 1; i < points.length; i++) {
    if (Math.abs(sampleX(points, points[i]) - x) < Math.abs(sampleX(points, points[best]) - x))
      best = i;
  }
  return best;
}

export function chartKey(event: KeyboardEvent, index: number, length: number): number | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null;
  let next: number;
  switch (event.key) {
    case "Home":
      next = 0;
      break;
    case "End":
      next = length - 1;
      break;
    case "ArrowLeft":
    case "ArrowDown":
      next = index - 1;
      break;
    case "ArrowRight":
    case "ArrowUp":
      next = index + 1;
      break;
    default:
      return null;
  }
  event.preventDefault();
  return Math.max(0, Math.min(length - 1, next));
}

export function chartY(value: number, maximum: number) {
  return 99 - 98 * Math.min(1, value / Math.max(1, maximum));
}

export function chartPaths<T extends Timed>(
  points: T[],
  maximum: number,
  read: (point: T) => number | null,
  gap: (a: T, b: T) => boolean,
) {
  let line = "",
    area = "",
    segment = "",
    first = "";
  // Close each run at its own baseline. A missing sample stays blank all the way down.
  function close() {
    if (!segment) return;
    line += segment;
    area += segment + "V100H" + first + "Z";
    segment = "";
  }
  for (const [index, point] of points.entries()) {
    const value = read(point);
    if (value === null || (index && gap(points[index - 1], point))) close();
    if (value === null) continue;
    const last = sampleX(points, point).toFixed(2);
    const y = chartY(value, maximum).toFixed(2);
    if (!segment) first = last;
    segment += (segment ? "L" : "M") + last + "," + y + (segment ? "" : "h0");
  }
  close();
  return { line, area };
}

export function machineTrace(
  points: SystemHistoryPoint[],
  key: MachineSeries,
  maximum: number,
  interval = 1000,
) {
  return chartPaths(
    points,
    maximum,
    (p) => machineReading(p, key),
    (a, b) => sampleGap(a, b, interval),
  );
}

export function machineCharts(points: SystemHistoryPoint[], theme: ChartPalette, interval: number) {
  const tracks = [
    { name: "CPU", metric: "cpu", lines: [["cpu", "", theme.cpuStroke]] },
    { name: "Memory", metric: "memory", lines: [["memory", "", theme.memoryStroke]] },
    {
      name: "Disk",
      metric: "io",
      lines: [
        ["diskRead", "Read", theme.diskReadStroke],
        ["diskWrite", "Write", theme.diskWriteStroke],
      ],
    },
    {
      name: "Network",
      metric: "network",
      lines: [
        ["netRx", "Down", theme.networkDownStroke],
        ["netTx", "Up", theme.networkUpStroke],
      ],
    },
  ] as const;
  return tracks.map((track) => {
    const percent = track.metric === "cpu" || track.metric === "memory";
    const maximum = percent
      ? 100
      : Math.max(
          1,
          ...track.lines.map(([key]) =>
            Math.max(...points.map((point) => machineReading(point, key) ?? 0)),
          ),
        );
    const lines = track.lines.map(([key, label, stroke], i) => ({
      label,
      stroke,
      dashed: i > 0,
      ...machineTrace(points, key, maximum, interval),
      valueAt: (index: number) => machineReading(points[index], key),
    }));
    return { ...track, scale: percent ? formatPercent : formatRate, maximum, lines };
  });
}

export function workloadCharts(points: WorkloadHistoryPoint[], theme: ChartPalette) {
  const tracks = [
    { metric: "cpu", name: "CPU", scale: formatPercent, stroke: theme.cpuStroke },
    { metric: "memory", name: "Memory", scale: formatBytes, stroke: theme.memoryStroke },
    { metric: "io", name: "I/O", scale: formatRate, stroke: theme.diskReadStroke },
    { metric: "network", name: "Network", scale: formatRate, stroke: theme.networkDownStroke },
  ] as const;
  return tracks.map(({ metric, name, scale, stroke }) => {
    const peak = points.reduce<WorkloadHistoryPoint[HistoryMetric] | undefined>(
      (best, point) => ((point[metric].value ?? -1) > (best?.value ?? -1) ? point[metric] : best),
      undefined,
    );
    const maximum = Math.max(metric === "cpu" ? 10 : 1, (peak?.value ?? 0) * 1.08);
    const paths = chartPaths(
      points,
      maximum,
      (point) => point[metric].value,
      (_, point) => point.gap_before,
    );
    const lines = [
      {
        ...paths,
        stroke,
        label: "",
        dashed: false,
        valueAt: (index: number) => points[index][metric].value,
      },
    ];
    return { metric, name, scale, maximum, lines, peak };
  });
}

export function trends(points: SystemHistoryPoint[], interval: number): TrendState {
  const state: TrendState = {
    cpu: [],
    memory: [],
    diskRead: [],
    diskWrite: [],
    netRx: [],
    netTx: [],
    swap: [],
    cores: [],
  };
  const keys = ["cpu", "memory", "diskRead", "diskWrite", "netRx", "netTx", "swap"] as const;
  let start = points.length - 1;
  while (start > 0 && !sampleGap(points[start - 1], points[start], interval)) start--;
  for (const point of points.slice(start)) {
    for (const key of keys) {
      const value = machineReading(point, key);
      if (value === null) state[key].length = 0;
      else state[key].push(value);
    }
    const s = point.system;
    if (metricPresentation(logicalCpuMetricQuality(s.quality ?? {}), "live", true).canDisplay) {
      state.cores.length = s.logical_cpu_percent.length;
      s.logical_cpu_percent.forEach((value, i) => (state.cores[i] ??= []).push(value));
    } else state.cores = [];
  }
  return state;
}
