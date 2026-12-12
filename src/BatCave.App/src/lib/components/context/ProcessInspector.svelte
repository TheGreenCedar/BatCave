<script lang="ts">
  import {
    displayProcessMetricValue,
    formatRate,
  } from "../../format";
  import {
    platformPresentation,
    type PlatformPresentation,
  } from "../../platformPresentation";
  import type { WorkloadInspection } from "../../workloadInspection";
  import type { ProcessDetail } from "../../types";

  // oxlint-disable-next-line no-unassigned-vars -- Svelte assigns this required component prop.
  export let detail: ProcessDetail;
  export let processReadRate = detail.process.io_read_bps;
  export let processWriteRate = detail.process.io_write_bps;
  export let initialSample: number | null = null;
  export let presentation: PlatformPresentation = platformPresentation({ platform: "fixture" });
  export let insightNarrative: string | null = null;
  export let insightNarrativeGenerated = false;
  export let inspection: WorkloadInspection | null = null;
  $: selectedProcess = detail.process;
</script>

{#if initialSample === null && insightNarrative && insightNarrativeGenerated}
  <div class="insight-block">
    <p class="insight-copy">{insightNarrative}</p>
    <small class="narrative-origin">Locally generated explanation</small>
  </div>
{/if}

<details class="technical-disclosure inspector-technical">
  <summary>Technical details</summary>
  {#if inspection?.catalog?.sampled_at_ms != null}<small>Latest sample · {new Date(inspection.catalog.sampled_at_ms).toLocaleString()}</small>{/if}
  <dl class="key-value-grid technical-grid">
    <div><dt>Parent PID</dt><dd>{selectedProcess.parent_pid ?? "Unavailable"}</dd></div>
    <div><dt>Started</dt><dd>{selectedProcess.start_time_ms ? new Date(selectedProcess.start_time_ms).toLocaleString() : "Unavailable"}</dd></div>
    <div><dt>Threads</dt><dd>{displayProcessMetricValue(selectedProcess.threads, selectedProcess.quality?.threads, String)}</dd></div>
    <div><dt>{presentation.handlesLabel}</dt><dd>{displayProcessMetricValue(selectedProcess.handles, selectedProcess.quality?.handles, String)}</dd></div>
    <div><dt>Read</dt><dd>{displayProcessMetricValue(processReadRate, selectedProcess.quality?.io, formatRate)}</dd></div>
    <div><dt>Write</dt><dd>{displayProcessMetricValue(processWriteRate, selectedProcess.quality?.io, formatRate)}</dd></div>
  </dl>
  <div class="technical-path">
    <span>Executable path</span>
    <code>{selectedProcess.exe || "Path unavailable"}</code>
  </div>
</details>

<style>
  .technical-grid > div {
    grid-template-columns: 1fr;
  }
  .technical-grid dd {
    white-space: normal;
    overflow-wrap: anywhere;
    font-family: var(--font-ui);
    font-weight: 500;
  }
</style>
