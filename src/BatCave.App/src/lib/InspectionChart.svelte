<script lang="ts">
  import ArrowsInSimple from "phosphor-svelte/lib/ArrowsInSimple";
  import ArrowsOutSimple from "phosphor-svelte/lib/ArrowsOutSimple";
  import AreaPlot from "./AreaPlot.svelte";
  import {
    chartClock,
    chartKey,
    chartY,
    machineCharts,
    nearestSample,
    sampleX,
    workloadCharts,
  } from "./monitor";
  import { formatMetricSource } from "./format";
  import type { ChartPalette } from "./themes";
  import type { SystemHistoryPoint } from "./types";
  import type { HistoryMetric, WorkloadHistoryPoint } from "./workloadInspection";

  type Source =
    | { kind: "machine"; points: SystemHistoryPoint[]; interval: number }
    | { kind: "workload"; points: WorkloadHistoryPoint[] };

  export let source: Source;
  export let activeTheme: ChartPalette;
  export let current: boolean;
  export let sequence: number | null = null;
  export let historyTruncated = false;
  export let onSelect: (metric: HistoryMetric) => void = () => {};

  let expanded: HistoryMetric | null = null;
  let preview: number | null = null;
  $: points = source.points;
  $: plots =
    source.kind === "machine"
      ? machineCharts(source.points, activeTheme, source.interval)
      : workloadCharts(source.points, activeTheme);
  $: pinned =
    sequence === null
      ? points.length - 1
      : points.findIndex((point) => point.sample_seq === sequence);
  $: index = preview !== null && points[preview] ? preview : pinned;
  $: selected = points[index];
  $: first = points[0]?.sampled_at_ms;
  $: last = points.at(-1)?.sampled_at_ms;
  $: axisLabels = (() => {
    if (first === undefined || last === undefined || last <= first) return null;
    const startLabel = chartClock.format(first);
    const midLabel = chartClock.format((first + last) / 2);
    const endLabel = chartClock.format(last);
    return {
      start: startLabel,
      mid: midLabel === startLabel || midLabel === endLabel ? "" : midLabel,
      end: endLabel === startLabel ? "" : endLabel,
    };
  })();

  function select(metric: HistoryMetric, next: number) {
    preview = null;
    sequence = points[next].sample_seq;
    expanded = metric;
    onSelect(metric);
  }

  function step(event: KeyboardEvent, metric: HistoryMetric) {
    const next = chartKey(event, index, points.length);
    if (next !== null) select(metric, next);
  }

  function toggle(metric: HistoryMetric) {
    expanded = expanded === metric ? null : metric;
    onSelect(metric);
  }

  function describe(point: SystemHistoryPoint | WorkloadHistoryPoint, metric: HistoryMetric) {
    const system = "system" in point;
    const info = system ? point.system.quality?.[metric === "io" ? "disk" : metric] : point[metric];
    const coverage =
      info && "available" in info && info.available < info.total && info.value !== null
        ? `${info.available}/${info.total} processes`
        : "";
    const quality =
      coverage ||
      (info?.quality === "partial" ? "Partial" : info?.quality === "estimated" ? "Estimated" : "");
    const unit = system
      ? ""
      : metric === "cpu"
        ? "100% = 1 core"
        : metric === "memory"
          ? "Resident memory"
          : metric === "io"
            ? "Read and write combined"
            : "Download and upload combined";
    const title = [unit, info?.source && formatMetricSource(info.source)]
      .filter(Boolean)
      .join(" · ");
    return { quality, title, missing: info?.quality === "held" ? "Pending" : "Unavailable" };
  }
</script>

<section
  class="inspection-history"
  aria-label={source.kind === "machine" ? "System history" : "Workload history"}
>
  {#if points.length}
    <div class="history-selection">
      {#if selected}
        <time
          datetime={new Date(selected.sampled_at_ms).toISOString()}
          title={new Date(selected.sampled_at_ms).toISOString()}
        >
          {sequence === null && preview === null
            ? current
              ? "Live · "
              : "Last recorded · "
            : ""}{chartClock.format(selected.sampled_at_ms)}
        </time>
      {:else}
        <span role="status">Selected reading expired.</span>
      {/if}
      {#if sequence !== null}
        <button
          class="history-latest-btn"
          type="button"
          onclick={() => {
            sequence = preview = null;
          }}
        >
          Show latest
        </button>
      {:else if historyTruncated}
        <span>Earlier readings expired</span>
      {/if}
    </div>
  {/if}
  {#if selected}
    {@const cursor = sampleX(points, selected)}
    {#each plots as plot (plot.metric)}
      {@const open = expanded === plot.metric}
      {@const name = plot.name === "I/O" ? "Read/write I/O" : plot.name}
      {@const info = describe(selected, plot.metric)}
      {@const series = plot.lines.map((line) => {
        const value = line.valueAt(index);
        return {
          ...line,
          text: value === null ? info.missing : plot.scale(value),
          y: value === null ? null : chartY(value, plot.maximum),
        };
      })}
      {@const peak = "peak" in plot ? plot.peak : undefined}
      <div class="track" class:open>
        <button
          type="button"
          class="history-row"
          aria-expanded={open}
          aria-describedby={`history-value-${plot.metric}`}
          title={info.title || name}
          onclick={() => toggle(plot.metric)}
        >
          <span class="metric">
            {#if open}
              <ArrowsInSimple size={14} aria-hidden="true" />
            {:else}
              <ArrowsOutSimple size={14} aria-hidden="true" />
            {/if}
            {#if plot.name === "I/O"}<span class="visually-hidden">Read/write</span>{/if}
            <span>{plot.name}<span class="visually-hidden">history</span></span>
            {#if plot.metric === "cpu" && source.kind === "workload"}
              <small>100% = 1 core</small>
            {/if}
          </span>
          <span class="readings" aria-hidden="true" id={`history-value-${plot.metric}`}>
            {#if open && peak?.value != null}
              <small>Peak {peak.quality === "native" ? "" : "≈"}{plot.scale(peak.value)}</small>
            {/if}
            {#if info.quality}<small>{info.quality}</small>{/if}
            {#each series as line}
              <span class="reading">
                {#if line.label}
                  <small>
                    <i class:dash={line.dashed} style:color={line.stroke}></i>{line.label}
                  </small>
                {/if}
                <strong class:missing={line.y === null}>{line.text}</strong>
              </span>
            {/each}
          </span>
        </button>
        <div class="plot">
          <AreaPlot
            {series}
            cursor={sequence !== null || preview !== null || points.length === 1 ? cursor : null}
          />
          <!-- Native range for assistive input. Pointer positions follow timestamps, which can be uneven. -->
          <input
            type="range"
            min="0"
            max={points.length - 1}
            value={index}
            aria-label={`${name} sample`}
            aria-valuetext={[
              chartClock.format(selected.sampled_at_ms),
              ...series.map((line) => `${line.label} ${line.text}`),
              info.quality,
            ].join(" ")}
            oninput={(event) => select(plot.metric, event.currentTarget.valueAsNumber)}
            onkeydown={(event) => step(event, plot.metric)}
            onpointerdown={(event) => {
              event.preventDefault();
              event.currentTarget.focus({ preventScroll: true });
            }}
            onpointermove={(event) => {
              if (event.pointerType === "mouse" && sequence === null)
                preview = nearestSample(points, event);
            }}
            onpointerleave={() => (preview = null)}
            onclick={(event) => {
              if (event.detail) select(plot.metric, nearestSample(points, event));
            }}
          />
        </div>
      </div>
    {/each}
    {#if axisLabels}
      <div class="axis" aria-hidden="true">
        <span>{axisLabels.start}</span>
        <span>{axisLabels.mid}</span>
        <span>{axisLabels.end}</span>
      </div>
    {/if}
  {:else if !points.length}
    <p class="inspection-empty">No readings available.</p>
  {/if}
</section>

<style>
  section {
    container-type: inline-size;
    color: var(--text);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    padding-bottom: var(--space-3);
  }

  button {
    font: inherit;
    color: inherit;
    background: transparent;
  }

  .history-selection,
  .axis,
  .history-row,
  .readings,
  .metric,
  .reading,
  small {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .history-selection,
  .axis,
  .history-row {
    justify-content: space-between;
  }

  .history-selection,
  .axis,
  small,
  .missing {
    color: var(--text-muted);
    font-size: var(--text-xs);
    font-weight: var(--weight-regular);
  }

  .history-selection,
  .history-row,
  .metric,
  .readings {
    flex-wrap: wrap;
  }

  .history-selection {
    min-height: var(--control-sm);
  }

  .history-latest-btn {
    min-height: var(--control-sm);
    display: inline-flex;
    align-items: center;
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    color: var(--accent);
    font-size: var(--text-xs);
    font-weight: var(--weight-medium);
    white-space: nowrap;
    transition: background-color var(--duration-fast) var(--ease-standard);
  }

  .history-latest-btn:hover {
    background: var(--accent-muted);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .track {
    padding-bottom: var(--space-2);
    border-top: 1px solid var(--border-soft);
  }

  .history-row {
    width: 100%;
    padding: var(--space-2) var(--space-1);
    min-height: var(--control-md);
    border-radius: var(--radius-sm);
    text-align: left;
    font-weight: var(--weight-medium);
    transition:
      background-color var(--duration-fast) var(--ease-standard),
      color var(--duration-fast) var(--ease-standard);
  }

  .history-row:hover {
    background: var(--row-hover);
    color: var(--accent);
  }

  .open .metric {
    color: var(--accent);
    font-weight: var(--weight-semibold);
  }

  .metric :global(svg) {
    color: var(--text-muted);
  }

  .readings {
    margin-left: auto;
    justify-content: flex-end;
    gap: var(--space-1) var(--space-3);
  }

  .reading,
  small {
    white-space: nowrap;
  }

  i {
    width: 16px;
    border-top: 2px solid currentColor;
  }

  i.dash {
    border-top-style: dashed;
  }

  .plot {
    position: relative;
    margin-inline: var(--space-1);
    height: clamp(52px, 8.6dvh, 100px);
    cursor: crosshair;
    background-color: transparent;
    background-image:
      linear-gradient(to right, var(--border-soft) 1px, transparent 1px),
      linear-gradient(var(--grid-line) 1px, transparent 1px);
    background-size: 25% 50%;
    border-bottom: 1px solid var(--border-soft);
    transition: background-color var(--duration-fast) var(--ease-standard);
  }

  .plot:hover {
    background-color: var(--row-hover);
  }

  .inspection-empty {
    padding: var(--space-3) 0;
    color: var(--text-muted);
    font-size: var(--text-sm);
    line-height: var(--leading-body);
  }

  .open .plot {
    height: clamp(100px, 17dvh, 184px);
  }

  .plot input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }

  .plot:has(input:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .axis {
    margin: var(--space-1) var(--space-1) 0;
  }

  @container (max-width: 23rem) {
    .metric small {
      display: none;
    }

    .readings {
      gap: var(--space-1) var(--space-2);
    }
  }

  @container (max-width: 15rem) {
    .axis span:nth-child(2) {
      display: none;
    }
  }
</style>
