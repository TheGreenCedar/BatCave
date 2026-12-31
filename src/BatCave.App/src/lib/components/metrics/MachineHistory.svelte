<script lang="ts">
  import { formatBytes, formatHistoryDuration, formatPercent, formatRate } from "../../format";
  import AreaPlot from "../../AreaPlot.svelte";
  import {
    chartClock as clock,
    chartKey,
    chartY,
    machineCharts,
    nearestSample,
    sampleX,
    type ProcessAtSample,
  } from "../../monitor";
  import type { ChartPalette } from "../../themes";
  import type { SystemHistoryPoint } from "../../types";
  import type { HistoryMetric } from "../../workloadInspection";
  import SearchInput from "../ui/SearchInput.svelte";
  import SortIndicator from "../ui/SortIndicator.svelte";
  import StatusDot from "../ui/StatusDot.svelte";

  export let liveCollection: boolean;
  export let samples: SystemHistoryPoint[];
  export let pollIntervalMs: number;
  export let historyPointOptions: readonly number[];
  export let historyPointLimit: number;
  export let onHistoryLimit: (limit: number) => void;
  export let activeTheme: ChartPalette;
  export let processesAt: (seq: number) => Promise<ProcessAtSample[]>;
  export let onInspect: (id: string, seq: number) => void;

  const processLabels = { cpu: "CPU / core", memory: "Memory", io: "I/O", network: "Network" };
  const metrics = Object.keys(processLabels) as HistoryMetric[];
  const format = { cpu: formatPercent, memory: formatBytes, io: formatRate, network: formatRate };
  let frozen: SystemHistoryPoint[] | null = null;
  let selected = 0;
  let hover: number | null = null;
  let sort: HistoryMetric = "cpu";
  let filter = "";
  let limit = 40;
  let rows: ProcessAtSample[] = [];
  let reading = false;
  let error = false;
  let requested: number | null = null;

  $: points = frozen ?? samples.slice(-historyPointLimit);
  $: cursor = Math.min(frozen ? selected : (hover ?? points.length - 1), points.length - 1);
  $: current = points[cursor] ?? points.at(-1);
  $: charts = machineCharts(points, activeTheme, pollIntervalMs);
  $: columns = [sort, ...metrics.filter((key) => key !== sort)];
  $: query = filter.trim().toLowerCase();
  $: matches = rows
    .filter((row) => !query || row.name.toLowerCase().includes(query) || row.pid.includes(query))
    .sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1) || Number(a.pid) - Number(b.pid));
  $: axisTicks = (() => {
    if (points.length <= 1) return [];
    const start = points[0].sampled_at_ms;
    const end = points[points.length - 1].sampled_at_ms;
    const raw = [0, 1, 2, 3, 4].map((index) => clock.format(start + ((end - start) * index) / 4));
    return raw.map((label, index) => {
      if (index === 0) return label;
      if (index === raw.length - 1) return label === raw[0] ? "" : label;
      if (label === raw[index - 1] || label === raw[raw.length - 1]) return "";
      return label;
    });
  })();

  function duration(count: number): string {
    return formatHistoryDuration(count, pollIntervalMs);
  }

  function step(event: KeyboardEvent, metric: HistoryMetric): void {
    const next = chartKey(event, cursor, points.length);
    if (next !== null) void pin(next, metric);
  }

  function live(): void {
    frozen = null;
    requested = hover = null;
    rows = [];
    filter = "";
  }

  // Skip intermediate samples when stepping through history faster than the store responds.
  async function pin(index: number, metric = sort): Promise<void> {
    frozen ??= points;
    selected = index;
    sort = metric;
    const seq = frozen[index].sample_seq;
    if (requested === seq && !error) return;
    requested = seq;
    rows = [];
    limit = 40;
    error = false;
    if (reading) return;
    reading = true;
    while (requested !== null) {
      const target: number = requested;
      try {
        const result = await processesAt(target);
        if (target === requested) rows = result;
      } catch {
        if (target === requested) error = true;
      }
      if (target === requested) break;
    }
    reading = false;
  }
</script>

<main class="history-view" aria-labelledby="history-title" tabindex="-1">
  <header class="history-header">
    <h2 id="history-title">History</h2>
    <select
      class="ui-select"
      aria-label="History length"
      value={historyPointLimit}
      onchange={(event) => {
        live();
        onHistoryLimit(Number(event.currentTarget.value));
      }}
    >
      {#each historyPointOptions as count}
        <option value={count}>{duration(count)}</option>
      {/each}
    </select>
    {#if current}
      <time id="history-time" datetime={new Date(current.sampled_at_ms).toISOString()}>
        {clock.format(current.sampled_at_ms)}
      </time>
      <button
        class="ui-btn live"
        class:live-active={!frozen && liveCollection}
        class:live-paused={!frozen && !liveCollection}
        aria-pressed={!frozen}
        onclick={live}
        disabled={!frozen}
      >
        {#if !frozen}
          <StatusDot tone={liveCollection ? "healthy" : "warning"} />
        {/if}
        <span>
          {frozen ? (liveCollection ? "Go live" : "Latest") : liveCollection ? "Live" : "Paused"}
        </span>
      </button>
    {/if}
  </header>
  {#if current}
    <div class="graphs" class:pinned={frozen !== null}>
      {#each charts as track (track.metric)}
        <div class="strip">
          <div class="legend">
            <h3>{track.name}</h3>
            {#each track.lines as line}
              {@const value = line.valueAt(cursor)}
              <div class="reading" class:single={!line.label}>
                {#if line.label}
                  <span>
                    <i class:dash={line.dashed} style:color={line.stroke}></i>{line.label}
                  </span>
                {/if}
                <strong>{value === null ? "—" : track.scale(value)}</strong>
              </div>
            {/each}
          </div>
          <button
            type="button"
            class="history-track"
            aria-label={`Inspect ${track.name} history`}
            aria-describedby="history-time"
            onpointermove={(event) => {
              if (!frozen) hover = nearestSample(points, event);
            }}
            onpointerleave={() => (hover = null)}
            onkeydown={(event) => step(event, track.metric)}
            onclick={(event) =>
              pin(event.detail ? nearestSample(points, event) : cursor, track.metric)
            }
          >
            <AreaPlot
              series={track.lines.map((line) => {
                const value = line.valueAt(cursor);
                return { ...line, y: value === null ? null : chartY(value, track.maximum) };
              })}
              cursor={frozen || hover !== null ? sampleX(points, current) : null}
            />
          </button>
          <span class="scale">
            {track.lines.some((line) => line.line) ? track.scale(track.maximum) : ""}
          </span>
        </div>
      {/each}
      {#if axisTicks.length > 0}
        <div class="axis">
          {#each axisTicks as tick}
            <span>{tick}</span>
          {/each}
        </div>
      {/if}
    </div>
    {#if frozen}
      <section class="sample-processes" aria-label="Recorded processes">
        <header class="sample-processes-header">
          <h3>Processes</h3>
          <span role="status">
            {reading
              ? "Reading…"
              : error
                ? "Couldn’t read this sample."
                : `${rows.length} recorded`}
          </span>
          <SearchInput
            bind:value={filter}
            ariaLabel="Find recorded process"
            placeholder="Name or PID"
            extraClass="history-process-search"
          />
        </header>
        <div class="row labels">
          <span>Process</span>
          <span>PID</span>
          {#each columns as key (key)}
            <button
              type="button"
              title={
                key === "io"
                  ? "Process I/O can include cached data and can differ from physical disk totals."
                  : undefined
              }
              class="history-sort-btn"
              class:chosen={sort === key}
              aria-pressed={sort === key}
              onclick={() => (sort = key)}
            >
              <SortIndicator active={sort === key} direction="desc" />
              <span>{processLabels[key]}</span>
            </button>
          {/each}
        </div>
        {#each matches.slice(0, limit) as row (row.stable_id)}
          <button
            type="button"
            class="row"
            data-process-id={row.stable_id}
            onclick={() => onInspect(row.stable_id, current.sample_seq)}
          >
            <strong title={row.name}>{row.name}</strong>
            <span>{row.pid}</span>
            {#each columns as key (key)}
              {@const value = row[key]}
              {@const quality = row[`${key}_quality` as const]}
              <span class:chosen={sort === key} title={quality}>
                {value === null || quality === "held" || quality === "unavailable"
                  ? "—"
                  : (quality === "native" ? "" : "≈") + format[key](value)}
              </span>
            {/each}
          </button>
        {:else}
          {#if !reading && !error}
            <p class="history-empty-note">
              {query ? "No matching processes." : "No process readings retained for this time."}
            </p>
          {/if}
        {/each}
        {#if limit < matches.length}
          <button type="button" class="ui-btn more" onclick={() => (limit += 80)}>
            Show more · {matches.length - limit} remaining
          </button>
        {/if}
      </section>
    {/if}
  {:else}
    <p class="history-empty-note">
      {liveCollection
        ? "Waiting for a sample…"
        : "Monitoring paused. Resume monitoring in Settings to record history."}
    </p>
  {/if}
</main>

<style>
  main {
    position: relative;
    width: min(var(--container-max), 100%);
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
    margin-inline: auto;
    padding: var(--space-5) var(--page-gutter);
    font-variant-numeric: tabular-nums;
    color: var(--text);
    --side: 12rem;
    --scale: 6.5rem;
  }

  .history-header,
  .sample-processes-header,
  .reading,
  .reading span {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .history-header,
  .sample-processes-header {
    flex-wrap: wrap;
  }

  h2 {
    font-size: var(--text-lg);
    font-weight: var(--weight-semibold);
    line-height: var(--leading-none);
    letter-spacing: -0.02em;
    margin-right: auto;
  }

  h3 {
    font-size: var(--text-md);
    font-weight: var(--weight-semibold);
    line-height: var(--leading-tight);
  }

  .history-header time,
  .sample-processes-header > span,
  .reading,
  .scale,
  .row span,
  .history-empty-note {
    color: var(--text-muted);
    font-size: var(--text-sm);
    line-height: var(--leading-tight);
  }

  .history-header time {
    color: var(--text-soft);
    font-weight: var(--weight-medium);
  }

  .history-empty-note {
    margin: var(--space-4) 0;
    line-height: var(--leading-body);
  }

  .live {
    min-width: 5.5rem;
  }

  .live.live-active:disabled,
  .live.live-paused:disabled {
    border-color: transparent;
    background: transparent;
    opacity: 1;
    cursor: default;
  }

  .live.live-active:disabled {
    color: var(--accent);
  }

  .live.live-paused:disabled {
    color: var(--warning-text);
  }

  .graphs {
    margin-top: var(--space-4);
    border-top: 1px solid var(--border-soft);
  }

  .strip {
    display: grid;
    grid-template-columns: var(--side) minmax(0, 1fr) var(--scale);
    align-items: center;
    min-height: clamp(92px, calc((100dvh - 220px) / 4), 220px);
    border-bottom: 1px solid var(--border-soft);
  }

  .graphs.pinned .strip {
    min-height: clamp(76px, 10vh, 116px);
  }

  .legend {
    padding: var(--space-2) var(--space-4) var(--space-2) 0;
  }

  .reading {
    justify-content: space-between;
    margin-top: var(--space-1);
    gap: var(--space-1);
  }

  .reading.single {
    font-size: var(--text-lg);
    line-height: var(--leading-none);
  }

  .reading strong {
    color: var(--text);
    font-weight: var(--weight-semibold);
  }

  .reading span {
    gap: var(--space-2);
  }

  i {
    width: 16px;
    border-top: 2px solid currentColor;
  }

  i.dash {
    border-top-style: dashed;
  }

  .history-track {
    position: relative;
    align-self: stretch;
    padding: 0;
    margin-block: var(--space-3);
    cursor: crosshair;
    min-width: 0;
    background: transparent;
    background-image:
      linear-gradient(to right, var(--border-soft) 1px, transparent 1px),
      linear-gradient(var(--grid-line) 1px, transparent 1px);
    background-size: 25% 50%;
    border-bottom: 1px solid var(--border-soft);
    transition: background-color var(--duration-fast) var(--ease-standard);
  }

  .history-track:hover {
    background-color: var(--row-hover);
  }

  .scale {
    text-align: right;
    align-self: start;
    padding-top: var(--space-2);
    font-size: var(--text-xs);
  }

  .axis {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr)) 0;
    margin: var(--space-2) var(--scale) 0 var(--side);
    gap: 0;
    color: var(--text-muted);
    font-size: var(--text-xs);
    line-height: var(--leading-tight);
  }

  .axis span {
    white-space: nowrap;
    width: max-content;
  }

  .axis span:not(:first-child) {
    transform: translateX(-50%);
  }

  .axis span:last-child {
    transform: translateX(-100%);
  }

  @media (max-width: 44rem) {
    .axis span:nth-child(even) {
      visibility: hidden;
    }
  }

  @media (max-width: 32rem) {
    .axis span:nth-child(3) {
      visibility: hidden;
    }
  }

  .sample-processes {
    margin-top: var(--space-5);
  }

  .sample-processes-header :global(.history-process-search) {
    margin-left: auto;
    width: min(280px, 100%);
  }

  .row {
    display: grid;
    align-items: center;
    gap: var(--space-3);
    grid-template-columns: minmax(120px, 2fr) 4.5rem repeat(4, 1fr);
    text-align: right;
    width: 100%;
    border-bottom: 1px solid var(--border-soft);
    padding: var(--space-2) var(--space-1);
    background: transparent;
    color: var(--text-soft);
    transition: background-color var(--duration-fast) var(--ease-standard);
  }

  .row strong,
  .labels > span:first-child {
    text-align: left;
    color: var(--text);
    font-weight: var(--weight-medium);
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
  }

  .labels {
    color: var(--text-muted);
    font-size: var(--text-xs);
    font-weight: var(--weight-medium);
    margin-top: var(--space-2);
  }

  .labels > span:first-child {
    color: var(--text-muted);
  }

  .history-sort-btn {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-1);
    min-height: var(--control-sm);
    padding: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text-muted);
    font-size: var(--text-xs);
    font-weight: var(--weight-medium);
    white-space: nowrap;
    transition:
      background-color var(--duration-fast) var(--ease-standard),
      color var(--duration-fast) var(--ease-standard);
  }

  .history-sort-btn:hover {
    color: var(--text);
    background: var(--row-hover);
  }

  .history-sort-btn.chosen,
  .row .chosen {
    color: var(--accent);
    font-weight: var(--weight-semibold);
  }

  button.row:hover {
    background: var(--row-hover);
  }

  .more {
    margin-top: var(--space-3);
  }

  @media (max-width: 899px) {
    main {
      padding: var(--space-4) var(--page-gutter);
      --side: 10rem;
      --scale: 0rem;
    }

    .history-track {
      margin-right: var(--space-1);
    }

    .scale {
      display: none;
    }

    .legend {
      padding-right: var(--space-3);
    }

    .row {
      grid-template-columns: minmax(0, 1fr) 4rem repeat(2, 1fr);
    }

    .row span:nth-child(n + 5),
    .labels button:nth-child(n + 5) {
      display: none;
    }

    .sample-processes-header :global(.history-process-search) {
      margin-left: 0;
      width: 100%;
    }
  }

  @media (max-width: 639px) {
    main {
      --side: 7.5rem;
    }

    h2 {
      flex-basis: 100%;
    }

    .history-header {
      gap: var(--space-2);
    }

    .history-header time {
      margin-left: auto;
    }

    .reading {
      flex-wrap: wrap;
      gap: var(--space-1);
    }

    .reading span {
      font-size: var(--text-xs);
    }

    .row {
      grid-template-columns: minmax(0, 1fr) 3.75rem minmax(6.5rem, max-content);
    }

    .row span:nth-child(4),
    .labels button:nth-child(4) {
      display: none;
    }

    .sample-processes-header {
      display: grid;
      gap: var(--space-2);
    }
  }
</style>
