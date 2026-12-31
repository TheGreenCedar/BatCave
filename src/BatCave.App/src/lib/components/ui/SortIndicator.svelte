<script lang="ts">
  import ArrowDown from "phosphor-svelte/lib/ArrowDown";
  import ArrowUp from "phosphor-svelte/lib/ArrowUp";
  import ArrowsDownUp from "phosphor-svelte/lib/ArrowsDownUp";
  import type { SortDirection } from "../../types";

  export let active = false;
  export let direction: SortDirection = "desc";
</script>

<span class="sort-direction-icon" class:sort-idle={!active} aria-hidden="true">
  {#if active && direction === "asc"}
    <ArrowUp size={14} weight="bold" />
  {:else if active}
    <ArrowDown size={14} weight="bold" />
  {:else}
    <ArrowsDownUp size={14} weight="regular" />
  {/if}
</span>
