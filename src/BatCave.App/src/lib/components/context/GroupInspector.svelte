<script lang="ts">
  import { workloadReading } from "../../process";
  import { chartClock } from "../../monitor";
  import type { DetailMode } from "../metrics/types";
  import type { GroupDetail, ProcessViewProcessRow } from "../../types";
  import type { WorkloadInspection } from "../../workloadInspection";

  export let detail: GroupDetail;
  export let current: boolean;
  export let inspection: WorkloadInspection | null;
  export let detailMode: DetailMode;
  export let onInspectMember: (stableId: string) => void;

  const resources = [["cpu", "CPU"], ["memory", "Memory"], ["io", "I/O"], ["network", "Network"]] as const;

  function usage({detail: row}: ProcessViewProcessRow, mode: DetailMode) {
    switch (mode) {
      case "cpu": return row.process.cpu_percent;
      case "memory": return row.process.memory_bytes;
      case "disk": return row.io_bps;
      case "network": return row.network_bps;
    }
  }

  // Keep each row under the pointer as measurements change.
  let orderedGroup = "";
  let order = new Map<string, number>();
  $: members = inspection?.stable_id === detail.workload_id ? inspection.members : [];
  $: if (members.length && orderedGroup !== detail.workload_id) {
    orderedGroup = detail.workload_id;
    order = new Map([...members].sort((a,b) => usage(b,detailMode) - usage(a,detailMode))
      .map((m,index) => [m.detail.workload_id,index]));
  }
  $: rows = [...members].sort((a, b) => (order.get(a.detail.workload_id) ?? order.size) - (order.get(b.detail.workload_id) ?? order.size));
</script>

<section class="members" aria-labelledby="group-processes">
  <h3 id="group-processes">Processes
    {#if inspection?.catalog?.sampled_at_ms != null}
      <small title={chartClock.format(inspection.catalog.sampled_at_ms)}>{current ? "Latest" : "Recorded"}</small>
    {/if}
  </h3>
  <div class="columns" aria-hidden="true">
    <span>Name</span>
    {#each resources as [,label]}<span>{label}</span>{/each}
  </div>
  {#each rows as member, index (member.detail.workload_id)}
    {@const process = member.detail.process}
    <button type="button" class="member" data-member-id={member.detail.workload_id}
      aria-describedby={"member-metrics-"+index}
      onclick={() => onInspectMember(member.detail.workload_id)}>
      <span class="member-identity">
        <span class="visually-hidden">Inspect </span>
        <strong title={process.exe || process.name}>{process.name}</strong>
        <small>PID {process.pid}</small>
      </span>
      <span class="member-metrics" aria-hidden="true" id={"member-metrics-"+index}>
        {#each resources as [key, label] (key)}
          {@const reading = workloadReading(member, key)}
          {@const quality = process.quality?.[key]?.quality}
          <span title={reading.title}>
            <small>{label} </small>{quality === "estimated" ? "≈" : ""}{reading.label}{quality === "partial" ? " (partial)" : ""}
          </span>
        {/each}
      </span>
    </button>
  {:else}
    <p>No recorded members.</p>
  {/each}
</section>

<style>
  .members { container-type:inline-size; font-size:var(--text-xs); color:var(--text); font-variant-numeric:tabular-nums; }
  h3 {display:flex; flex-wrap:wrap; justify-content:space-between;align-items:baseline;gap:6px;font-size:var(--text-sm); margin:1.25rem 0 0.5rem}
  small,.columns {font-size:var(--text-xs); color:var(--text-muted);font-weight:400}
  .columns,.member {
    display:grid; align-items:center; grid-template-columns:minmax(0,1.7fr) .66fr 1fr 1fr 1fr;
    gap:6px; width:100%; padding:8px 0; text-align:right;
  }
  .member {font:inherit; background:transparent; color:inherit; border-top:1px solid var(--border-soft); overflow-wrap:anywhere;}
  .member:hover {background:var(--surface-2)}
  .member-identity,.columns span:first-child {display:grid; gap:2px; text-align:left}
  strong {min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .member-metrics {display:contents}
  .member-metrics small {position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
  @container (max-width:28rem) {
    .columns {display:none}
    .member {grid-template-columns:1fr; text-align:left}
    .member-identity {grid-template-columns:minmax(0,1fr) auto}
    .member-metrics {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 12px}
    .member-metrics small {position:static;clip-path:none;width:auto;height:auto}
    .member-metrics span {display:flex;justify-content:space-between;gap:4px;flex-wrap:wrap}
  }
</style>
