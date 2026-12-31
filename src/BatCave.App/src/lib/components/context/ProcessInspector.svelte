<script lang="ts">
  import { displayProcessMetricValue, formatRate, formatTimestamp } from "../../format";
  import { platformPresentation, type PlatformPresentation } from "../../platformPresentation";
  import type { WorkloadInspection } from "../../workloadInspection";
  import type { ProcessDetail } from "../../types";

  // oxlint-disable-next-line no-unassigned-vars -- Svelte assigns this required component prop.
  export let detail: ProcessDetail;
  export let processReadRate = detail.process.io_read_bps;
  export let processWriteRate = detail.process.io_write_bps;
  export let presentation: PlatformPresentation = platformPresentation({ platform: "fixture" });
  export let inspection: WorkloadInspection | null = null;
  $: selectedProcess = detail.process;
</script>

<details class="ui-disclosure technical-disclosure inspector-technical">
  <summary>Technical details</summary>
  {#if inspection?.catalog?.sampled_at_ms != null}
    <small class="inspector-sample-time">
      Latest sample · {formatTimestamp(inspection.catalog.sampled_at_ms)}
    </small>
  {/if}
  <dl class="key-value-grid technical-grid">
    <div>
      <dt>Parent PID</dt>
      <dd>{selectedProcess.parent_pid ?? "Unavailable"}</dd>
    </div>
    <div>
      <dt>Started</dt>
      <dd>
        {selectedProcess.start_time_ms
          ? formatTimestamp(selectedProcess.start_time_ms)
          : "Unavailable"}
      </dd>
    </div>
    <div>
      <dt>Threads</dt>
      <dd>
        {displayProcessMetricValue(
          selectedProcess.threads,
          selectedProcess.quality?.threads,
          String,
        )}
      </dd>
    </div>
    <div>
      <dt>{presentation.handlesLabel}</dt>
      <dd>
        {displayProcessMetricValue(
          selectedProcess.handles,
          selectedProcess.quality?.handles,
          String,
        )}
      </dd>
    </div>
    <div>
      <dt>Read</dt>
      <dd>{displayProcessMetricValue(processReadRate, selectedProcess.quality?.io, formatRate)}</dd>
    </div>
    <div>
      <dt>Write</dt>
      <dd>
        {displayProcessMetricValue(processWriteRate, selectedProcess.quality?.io, formatRate)}
      </dd>
    </div>
  </dl>
  <div class="technical-path">
    <span>Executable path</span>
    <code>{selectedProcess.exe || "Path unavailable"}</code>
  </div>
</details>

<style>
  .inspector-sample-time {
    display: block;
    margin-bottom: var(--space-2);
    color: var(--text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .technical-grid > div {
    grid-template-columns: 1fr;
  }

  .technical-grid dd {
    white-space: normal;
    overflow-wrap: anywhere;
    font-family: var(--font-ui);
    font-weight: var(--weight-medium);
  }
</style>
