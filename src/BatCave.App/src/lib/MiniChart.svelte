<script lang="ts">
  import AreaPlot from "./AreaPlot.svelte";
  import { machineTrace, type MachineSeries } from "./monitor";
  import type { SystemHistoryPoint } from "./types";

  export let points: SystemHistoryPoint[];
  export let pollIntervalMs: number;
  export let metric: MachineSeries;
  export let max: number;
  export let stroke: string;
</script>

<span class="chart-host" aria-hidden="true">
  <AreaPlot series={[{ ...machineTrace(points, metric, max, pollIntervalMs), stroke }]} />
</span>
