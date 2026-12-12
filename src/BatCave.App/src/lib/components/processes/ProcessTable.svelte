<script lang="ts">
  import { displayProcessName } from "../../cockpit";
  import { ProcessInteraction } from "../../process";
  import ArrowDown from "phosphor-svelte/lib/ArrowDown";
  import ArrowsDownUp from "phosphor-svelte/lib/ArrowsDownUp";
  import ArrowElbowDownRight from "phosphor-svelte/lib/ArrowElbowDownRight";
  import ArrowUp from "phosphor-svelte/lib/ArrowUp";
  import CaretRight from "phosphor-svelte/lib/CaretRight";
  import {
    sortAriaValue,
    sortButtonLabel,
    processRowSecondaryLabel,
    processViewRowKey,
    workloadReading,
    processCountText,
    inspectionLabel,
    workloadSelectionMatchesRow,
    type ProcessColumn,
    type ProcessIconKind,
    type SortKey,
  } from "../../process";
  import {
    resolvedProcessIcon,
    type ResolvedProcessIconCatalog,
  } from "../../processIcons";
  import type { ProcessViewRow, SortDirection } from "../../types";
  import ProcessIcon from "./ProcessIcon.svelte";

  export let processRows: ProcessViewRow[] = [];
  export let columns: ProcessColumn[] = [];
  export let selectedWorkloadId = "";
  export let selectedGroup: string | undefined;
  export let sortKey: SortKey;
  export let sortDirection: SortDirection;
  export let processIcons: ResolvedProcessIconCatalog = {};
  export let expandedGroups: Record<string, boolean> = {};
  export let onSelect: (pid: string) => void;
  export let onToggleSort: (key: SortKey) => void;
  export let onToggleGroup: (key: string) => void = () => {};
  export let onInteractionChange: (active: boolean) => void = () => {};
  export let staleKeys: Set<string> = new Set();

  const interaction = new ProcessInteraction();

  function setInteraction(source: "pointer" | "focus", active: boolean): void {
    onInteractionChange(interaction.set(source, active));
  }

  function handleFocusOut(event: FocusEvent & { currentTarget: HTMLDivElement }): void {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
      setInteraction("focus", false);
    }
  }
</script>

<div
  class="table-wrap attention-table-wrap"
  role="region"
  aria-label="Ranked apps and processes"
  onpointerenter={() => setInteraction("pointer", true)}
  onpointerleave={() => setInteraction("pointer", false)}
  onfocusin={(event) => {
    // Only keyboard focus holds the order; a clicked row keeps focus and would
    // otherwise freeze the ranking until focus moves elsewhere.
    if (event.target instanceof Element && event.target.matches(":focus-visible")) {
      setInteraction("focus", true);
    }
  }}
  onfocusout={handleFocusOut}
>
  <table class="attention-table">
    <thead>
      <tr>
        {#each columns as column}
          <th
            aria-sort={sortAriaValue(column.key, sortKey, sortDirection)}
            class:metric={column.metric}
            title={column.description}
          >
            <button
              class="sort-header"
              class:active={sortKey === column.key}
              type="button"
              aria-label={sortButtonLabel(column, sortKey, sortDirection)}
              aria-pressed={sortKey === column.key}
              onclick={() => onToggleSort(column.key)}
            >
              <span>{column.label}</span>
              {#if sortKey === column.key}
                <small class="sort-direction-icon" aria-hidden="true">
                  {#if sortDirection === "asc"}
                    <ArrowUp size={13} weight="bold" />
                  {:else}
                    <ArrowDown size={13} weight="bold" />
                  {/if}
                </small>
              {:else}
                <small class="sort-direction-icon sort-idle" aria-hidden="true">
                  <ArrowsDownUp size={13} weight="regular" />
                </small>
              {/if}
            </button>
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each processRows as row (processViewRowKey(row))}
        {#if row.kind === "group" || !row.is_grouped || expandedGroups[row.group_key]}
          {@const group = row.kind === "group" ? row.detail : null}
          {@const name = row.kind === "group" ? row.detail.label : row.detail.process.name}
          {@const source = row.kind === "group" ? row.icon_source : row.detail.process.exe || name}
          {@const icon = resolvedProcessIcon(processIcons, source)}
          {@const selected = workloadSelectionMatchesRow(row, selectedWorkloadId)}
          {@const child = row.kind === "process" && row.is_grouped}
          {@const expanded = !!group && !!expandedGroups[group.group_key]}
          {@const secondaryLabel = processRowSecondaryLabel(row)}
          {@const missing = staleKeys.has(processViewRowKey(row))}
          <tr
            class:group-selected={group && (selected || group.group_key === selectedGroup)}
            class:app-group-row={group}
            class:expanded
            class:selected={!group && selected}
            class:child-row={child}
          >
            {#each columns as column}
              {#if column.key === "name"}
                <td>
                  <div class="process-row-cell">
                    {#if group}
                      <button
                        class="group-expand"
                        class:expanded
                        type="button"
                        aria-expanded={expanded}
                        data-workload-group-key={group.group_key}
                        title={expanded ? "Collapse group" : "Expand group"}
                        aria-label={`${expanded ? "Collapse" : "Expand"} ${name} group, ${processCountText(group.process_count)}`}
                        onclick={() => onToggleGroup(group.group_key)}
                      >
                        <CaretRight size={16} weight="bold" aria-hidden="true" />
                      </button>
                    {:else}
                      <span class:child class="hierarchy-gutter" aria-hidden="true">
                        {#if child}<ArrowElbowDownRight size={14} weight="bold" />{/if}
                      </span>
                    {/if}
                    <button
                      class="process-button"
                      class:app-group-button={group}
                      class:selected
                      type="button"
                      aria-pressed={selected}
                      aria-label={inspectionLabel(row, missing)}
                      data-workload-id={row.detail.workload_id}
                      onclick={() => onSelect(row.detail.workload_id)}
                    >
                      <ProcessIcon
                        kind={(row.icon_kind as ProcessIconKind) || "process"}
                        src={icon.src}
                        matched={icon.origin === "name_match"}
                        systemTool={icon.systemTool ?? false}
                      />
                      <span class="process-name-stack">
                        <span title={group ? name : source}>{displayProcessName(name)}</span>
                        {#if secondaryLabel}<small>{secondaryLabel}</small>{/if}
                      </span>
                    </button>
                  </div>
                </td>
              {:else}
                {@const cell = workloadReading(row, column.key, missing)}
                {#if cell.label === "Unavailable"}
                  <td class="metric-unavailable" title={cell.title || "Unavailable"} aria-label={cell.title ? `Unavailable. ${cell.title}` : "Unavailable"}>—</td>
                {:else}
                  <td class:ghost-cell={missing} title={cell.title}>{cell.label}</td>
                {/if}
              {/if}
            {/each}
          </tr>
        {/if}
      {:else}
        <tr><td class="empty-state" colspan={columns.length}>No app or process matches this view.</td></tr>
      {/each}
    </tbody>
  </table>
</div>
