<script lang="ts">
  import { formatBytes, formatPercent, formatRate } from "../../format";
  import AreaPlot from "../../AreaPlot.svelte";
  import { chartClock as clock, chartKey, chartY, machineCharts, nearestSample, sampleX, type ProcessAtSample } from "../../monitor";
  import type { ChartPalette } from "../../themes";
  import type { SystemHistoryPoint } from "../../types";
  import type { HistoryMetric } from "../../workloadInspection";

  export let liveCollection: boolean;
  export let samples: SystemHistoryPoint[];
  export let pollIntervalMs: number;
  export let historyPointOptions: readonly number[];
  export let historyPointLimit: number;
  export let onHistoryLimit: (limit: number) => void;
  export let activeTheme: ChartPalette;
  export let processesAt: (seq: number) => Promise<ProcessAtSample[]>;
  export let onInspect: (id: string, seq: number) => void;

  const processLabels = {cpu:"CPU / core",memory:"Memory",io:"I/O",network:"Network"};
  const metrics = Object.keys(processLabels) as HistoryMetric[];
  const format = {cpu:formatPercent,memory:formatBytes,io:formatRate,network:formatRate};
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
  $: cursor = Math.min(frozen ? selected : hover ?? points.length - 1, points.length - 1);
  $: current = points[cursor] ?? points.at(-1);
  $: charts = machineCharts(points, activeTheme, pollIntervalMs);
  $: columns = [sort, ...metrics.filter(key => key !== sort)];
  $: query = filter.trim().toLowerCase();
  $: matches = rows.filter(row => !query || row.name.toLowerCase().includes(query) || row.pid.includes(query))
    .sort((a,b) => (b[sort] ?? -1) - (a[sort] ?? -1) || Number(a.pid)-Number(b.pid));

  function duration(count: number) {
    const seconds = count * pollIntervalMs / 1000;
    return seconds < 60 ? seconds + " s" : Math.floor(seconds/60) + " min" + (seconds % 60 ? " " + seconds%60 + " s" : "");
  }

  function step(event: KeyboardEvent, metric: HistoryMetric) {
    const next = chartKey(event, cursor, points.length);
    if (next !== null) void pin(next, metric);
  }

  function live() {
    frozen = null;
    requested = hover = null;
    rows = [];
    filter = "";
  }

  // Skip intermediate samples when stepping through history faster than the store responds.
  async function pin(index: number, metric = sort) {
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
    while(requested !== null) {
      const target: number = requested;
      try {
        const result = await processesAt(target);
        if (target === requested) rows = result;
      } catch {
        if (target === requested) error = true;
      }
      if(target === requested) break;
    }
    reading = false;
  }
</script>

<main class="history-view" aria-labelledby="history-title" tabindex="-1">
  <header>
    <h2 id="history-title">History</h2>
    <select aria-label="History length" value={historyPointLimit}
      onchange={(event) => {live();onHistoryLimit(Number(event.currentTarget.value));}}>
      {#each historyPointOptions as count}<option value={count}>{duration(count)}</option>{/each}
    </select>
    {#if current}
      <time id="history-time" datetime={new Date(current.sampled_at_ms).toISOString()}>{clock.format(current.sampled_at_ms)}</time>
      <button class="live" aria-pressed={!frozen} onclick={live} disabled={!frozen}
        aria-label={liveCollection ? "Live" : "Latest"}>{frozen ? (liveCollection ? "Go live" : "Latest") : liveCollection ? "Live" : "Paused"}</button>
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
                  <span><i class:dash={line.dashed} style:color={line.stroke}></i>{line.label}</span>
                {/if}
                <strong>{value === null ? "—" : track.scale(value)}</strong>
              </div>
            {/each}
          </div>
          <button type="button" class="history-track" aria-label={"Inspect "+track.name+" history"}
            aria-describedby="history-time"
            onpointermove={(event) => { if (!frozen) hover = nearestSample(points,event); }}
            onpointerleave={() => hover = null}
            onkeydown={(event) => step(event, track.metric)}
            onclick={(event) => pin(event.detail ? nearestSample(points,event) : cursor, track.metric)}>
            <AreaPlot series={track.lines.map(line => {
              const value = line.valueAt(cursor);
              return {...line, y:value === null ? null : chartY(value,track.maximum)};
            })} cursor={frozen || hover !== null ? sampleX(points,current) : null} />
          </button>
          <span class="scale">{track.lines.some(line => line.line) ? track.scale(track.maximum) : ""}</span>
        </div>
      {/each}
      {#if points.length > 1}
      <div class="axis">
          {#each [0,1,2,3,4] as index}
            <span>{clock.format(points[0].sampled_at_ms + (points[points.length-1].sampled_at_ms-points[0].sampled_at_ms)*index/4)}</span>
          {/each}
        </div>
      {/if}
    </div>
    {#if frozen}
      <section class="sample-processes" aria-label="Recorded processes">
        <header>
          <h3>Processes</h3>
          <span role="status">{reading ? "Reading…" : error ? "Couldn’t read this sample." : rows.length+" recorded"}</span>
          <input type="search" aria-label="Find recorded process" placeholder="Name or PID" bind:value={filter} />
        </header>
        <div class="row labels">
          <span>Process</span><span>PID</span>
          {#each columns as key (key)}
            <button title={key==="io" ? "Process I/O can include cached data and can differ from physical disk totals." : undefined} class:chosen={sort===key} aria-pressed={sort===key} onclick={() => sort=key}>{processLabels[key]}{sort===key ? " ↓" : ""}</button>
          {/each}
        </div>
        {#each matches.slice(0,limit) as row (row.stable_id)}
          <button class="row" data-process-id={row.stable_id} onclick={() => onInspect(row.stable_id,current.sample_seq)}>
            <strong title={row.name}>{row.name}</strong><span>{row.pid}</span>
            {#each columns as key (key)}
              {@const value = row[key]}
              {@const quality = row[`${key}_quality` as const]}
              <span class:chosen={sort===key} title={quality}>{value === null || quality === "held" || quality === "unavailable" ? "—" : (quality === "native" ? "" : "≈") + format[key](value)}</span>
            {/each}
          </button>
        {:else}
          {#if !reading && !error}<p>{query ? "No matching processes." : "No process readings retained for this time."}</p>{/if}
        {/each}
        {#if limit<matches.length}<button class="more" onclick={() => limit+=80}>Show more · {matches.length-limit} remaining</button>{/if}
      </section>
    {/if}
  {:else}
    <p>Waiting for a sample…</p>
  {/if}
</main>

<style>
  main {flex:1;min-height:0;overflow:auto;padding:22px clamp(16px,3.2vw,54px);font-variant-numeric:tabular-nums;color:var(--text);--side:12rem;--scale:6.8rem}
  header,.reading,.reading span,.axis{display:flex;align-items:center;gap:12px}
  header{flex-wrap:wrap}
  h2,h3,p{margin:0} h2{font-size:1.35rem;margin-right:auto} h3{font-size:1rem}
  p,header span,.axis,.reading,.scale,.labels button,.row span{color:var(--text-muted);font-size:var(--text-sm)}
  p{margin:16px 0}button{background:transparent;color:inherit}
  select,input[type=search],.live,.more{padding:7px 12px;color:var(--text);background:var(--surface-1);border:1px solid var(--border-soft);border-radius:8px}
  .live[aria-pressed=true],.row .chosen,.labels button.chosen {color:var(--accent)}
  .live { min-width:5.25rem; font-weight:550; }
  .live:disabled {background:transparent; border-color:transparent; opacity:1; cursor:default}
  .live:disabled::before {content:""; display:inline-block; width:7px; height:7px; border-radius:50%; background:currentColor; margin-right:6px}
  .graphs {margin-top:14px; border-top:1px solid var(--border-soft)}
  .strip {display:grid;grid-template-columns:var(--side) minmax(0,1fr) var(--scale);align-items:center;
    min-height:clamp(92px,calc((100dvh - 218px)/4),244px);border-bottom:1px solid var(--border-soft)}
  .graphs.pinned .strip{min-height:clamp(76px,10vh,120px)}
  .legend {padding:7px 18px 7px 0}
  .reading {justify-content:space-between;margin-top:4px;gap:4px}
  .reading.single { font-size:1.2rem; }
  .reading strong{color:var(--text);font-weight:575} .reading span{gap:6px}
  i {width:16px; border-top:3px solid currentColor}
  i.dash {border-top-style:dashed}
  .history-track{position:relative;align-self:stretch;padding:0;margin-block:11px;cursor:crosshair;min-width:0;
    background-image:linear-gradient(to right,var(--border-soft) 1px,transparent 1px),linear-gradient(color-mix(in srgb,var(--border-soft) 65%, transparent) 1px,transparent 1px);
    background-size:25% 50%;border-bottom:1px solid var(--border-soft)}
  .scale{text-align:right;align-self:start;padding-top:9px;font-size:var(--text-xs)}
  .axis {display:grid; grid-template-columns:repeat(4,minmax(0,1fr)) 0; margin:8px var(--scale) 0 var(--side);gap:0;font-size:var(--text-xs)}
  .axis span {white-space:nowrap; width:max-content}
  .axis span:not(:first-child){transform:translateX(-50%)}
  .axis span:last-child{transform:translateX(-100%)}
  @media(max-width:44rem){.axis span:nth-child(even){visibility:hidden}}
  @media(max-width:32rem){.axis span:nth-child(3){visibility:hidden}}
  .sample-processes{margin-top:20px}input[type=search]{margin-left:auto;min-width:0;max-width:100%}
  .row{display:grid;align-items:center;gap:10px;grid-template-columns:minmax(120px,2fr) 5em repeat(4,1fr);text-align:right;width:100%;border-bottom:1px solid var(--border-soft);padding:7px 4px}
  .row strong,.labels span:first-child{text-align:left;font-weight:590;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
  .labels{color:var(--text-muted);font-size:var(--text-sm);margin-top:8px}.labels button{text-align:right;padding:3px 0}
  button.row:hover,.more:hover,.live:hover{background:var(--surface-2)}
  .more{margin-top:12px}
  @media(max-width:60rem){
    main{--side:10rem;--scale:0rem} .history-track{margin-right:5px} .scale{display:none}.legend{padding-right:12px}
    .row{grid-template-columns:1fr 4.5em repeat(2,1fr)}
    .row span:nth-child(n+5),.labels button:nth-child(n+5){display:none}
    .sample-processes header input{margin-left:0}
  }
  @media(max-width:34rem){
    main{--side:7.8rem} h2{flex-basis:100%} time{margin-left:auto} main>header{gap:8px} select{padding:7px 4px} .reading{flex-wrap:wrap;gap:2px} .reading span{font-size:0.75rem}
    .row{grid-template-columns:1fr 4.5em 6.4em}
    .row span:nth-child(4),.labels button:nth-child(4){display:none}
    .sample-processes header{display:grid;gap:6px}
  }
</style>
