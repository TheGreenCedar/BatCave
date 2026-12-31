<script lang="ts">
  import { onMount, tick } from "svelte";
  import type { ProcessColumn, SortKey } from "../../process";
  import type { ResolvedProcessIconCatalog } from "../../processIcons";
  import type { ProcessViewRow, RuntimePlatform, SortDirection } from "../../types";
  import MobileProcessList from "./MobileProcessList.svelte";
  import ProcessTable from "./ProcessTable.svelte";

  export let processRows: ProcessViewRow[] = [];
  export let columns: ProcessColumn[] = [];
  export let selectedWorkloadId = "";
  export let selectedGroup: string | undefined;
  export let sortKey: SortKey = "attention";
  export let sortDirection: SortDirection;
  export let processIcons: ResolvedProcessIconCatalog = {};
  export let rankingUpdateAvailable = false;
  export let staleKeys: Set<string> = new Set();
  export let platform: RuntimePlatform = "fixture";
  export let onSelect: (pid: string) => void;
  export let onToggleSort: (key: SortKey) => void;
  // oxlint-disable-next-line no-unassigned-vars -- Svelte assigns this required component prop.
  export let onInteractionChange: (active: boolean) => void;

  let expandedGroups: Record<string, boolean> = {};
  let mobileLayout = false;
  // oxlint-disable-next-line no-unassigned-vars -- Svelte assigns this element binding before onMount.
  let queue: HTMLElement;

  onMount(() => {
    // Keep this boundary aligned with the cards layout in redesign.css.
    const media = window.matchMedia("(max-width: 899px)");
    let revision = 0;
    mobileLayout = media.matches;

    const changeLayout = async (event: MediaQueryListEvent) => {
      if (mobileLayout === event.matches) return;
      const active = document.activeElement;
      const restoreFocus = active instanceof HTMLElement && queue.contains(active);
      const attribute = active?.hasAttribute("data-workload-group-key")
        ? "data-workload-group-key"
        : "data-workload-id";
      const identity = active?.getAttribute(attribute);
      const current = ++revision;
      // Replacing a focused or hovered list must release its ranking hold.
      onInteractionChange(false);
      mobileLayout = event.matches;
      await tick();
      if (current !== revision || !restoreFocus) return;
      const replacement = identity
        ? queue.querySelector<HTMLElement>(`[${attribute}="${CSS.escape(identity)}"]`)
        : null;
      (replacement ?? queue).focus();
    };

    media.addEventListener("change", changeLayout);
    return () => {
      revision += 1;
      media.removeEventListener("change", changeLayout);
      onInteractionChange(false);
    };
  });

  $: visibleGroupKeys = new Set(
    processRows.flatMap((row) => (row.kind === "group" ? [row.detail.group_key] : [])),
  );
  $: pruneExpandedGroups(visibleGroupKeys);

  function toggleGroup(key: string): void {
    const next = { ...expandedGroups };
    if (next[key]) delete next[key];
    else next[key] = true;
    expandedGroups = next;
  }

  function pruneExpandedGroups(visibleKeys: Set<string>): void {
    const currentKeys = Object.keys(expandedGroups);
    if (!currentKeys.some((key) => !visibleKeys.has(key))) return;

    expandedGroups = Object.fromEntries(
      currentKeys.filter((key) => visibleKeys.has(key)).map((key) => [key, true]),
    );
  }
</script>

<section
  bind:this={queue}
  class="attention-queue"
  aria-labelledby="explore-heading"
  tabindex="-1"
  data-order-held={rankingUpdateAvailable || undefined}
>
  {#if mobileLayout}
    <MobileProcessList
      {processRows}
      {staleKeys}
      {selectedWorkloadId}
      {selectedGroup}
      {processIcons}
      {expandedGroups}
      {onSelect}
      onToggleGroup={toggleGroup}
      {onInteractionChange}
      {platform}
    />
  {:else}
    <ProcessTable
      {processRows}
      {staleKeys}
      {columns}
      {selectedWorkloadId}
      {selectedGroup}
      {sortKey}
      {sortDirection}
      {processIcons}
      {expandedGroups}
      {onSelect}
      {onToggleSort}
      onToggleGroup={toggleGroup}
      {onInteractionChange}
    />
  {/if}
</section>
