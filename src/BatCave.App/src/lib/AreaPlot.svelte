<script lang="ts">
  type Series = { line: string; area: string; stroke: string; dashed?: boolean; y?: number | null };
  let { series, cursor = null }: { series: Series[]; cursor?: number | null } = $props();
  const id = $props.id();
</script>

<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
  {#each series as plot, i}
    <defs>
      <linearGradient id={id + i} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="100">
        <stop stop-color={plot.stroke} stop-opacity=".32" />
        <stop offset="1" stop-color={plot.stroke} stop-opacity=".09" />
      </linearGradient>
    </defs>
    <path class="area" d={plot.area} fill={"url(#" + id + i + ")"} />
  {/each}
  {#each series as plot}
    <path
      class="trace"
      d={plot.line}
      fill="none"
      stroke={plot.stroke}
      stroke-width="1.9"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-dasharray={plot.dashed ? "6 4" : undefined}
      vector-effect="non-scaling-stroke"
    />
  {/each}
</svg>
{#if cursor !== null}
  <span class="guide" style:left={cursor / 10 + "%"}>
    {#each series as plot}
      {#if plot.y != null}<i style:top={plot.y + "%"} style:background={plot.stroke}></i>{/if}
    {/each}
  </span>
{/if}

<style>
  svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .guide {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 1px;
    background: var(--text-muted);
    pointer-events: none;
  }
  i {
    position: absolute;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    transform: translate(-45%, -50%);
    box-shadow: 0 0 0 1.5px var(--surface-1);
  }
</style>
