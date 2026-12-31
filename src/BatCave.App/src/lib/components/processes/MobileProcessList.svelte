<script lang="ts">
  import { displayProcessName } from "../../cockpit";
  import { ProcessInteraction, processStatusLabel } from "../../process";
  import CaretRight from "phosphor-svelte/lib/CaretRight";
  import {
    processRowSecondaryLabel,
    processViewRowKey,
    workloadReading,
    processCountText,
    inspectionLabel,
    workloadSelectionMatchesRow,
    type ProcessIconKind,
  } from "../../process";
  import { platformPresentation } from "../../platformPresentation";
  import {
    resolvedProcessIcon,
    type ResolvedProcessIcon,
    type ResolvedProcessIconCatalog,
  } from "../../processIcons";
  import type { ProcessSample, ProcessViewRow, RuntimePlatform } from "../../types";
  import ProcessIcon from "./ProcessIcon.svelte";

  export let processRows: ProcessViewRow[] = [];
  export let selectedWorkloadId = "";
  export let selectedGroup: string | undefined;
  export let processIcons: ResolvedProcessIconCatalog = {};
  export let expandedGroups: Record<string, boolean> = {};
  export let onSelect: (pid: string) => void = () => {};
  export let onToggleGroup: (key: string) => void = () => {};
  export let onInteractionChange: (active: boolean) => void = () => {};
  export let platform: RuntimePlatform = "fixture";
  export let staleKeys: Set<string> = new Set();

  $: cardRows = processRows.filter(
    (row) => row.kind === "group" || !row.is_grouped || !!expandedGroups[row.group_key],
  );
  $: labels = {
    cpu: "CPU / core",
    memory: platformPresentation({ platform }).memoryLabel,
    io: "I/O",
    network: "Network",
  };
  const metrics = ["cpu", "memory", "io", "network"] as const;

  function processForRow(row: ProcessViewRow): ProcessSample | undefined {
    return row.kind === "process" ? row.detail.process : undefined;
  }

  function rowIcon(row: ProcessViewRow, process: ProcessSample | undefined): ResolvedProcessIcon {
    return resolvedProcessIcon(
      processIcons,
      row.kind === "group" ? row.icon_source : process ? process.exe || process.name : undefined,
    );
  }

  function iconKind(row: ProcessViewRow): ProcessIconKind {
    return (row.icon_kind as ProcessIconKind) || "process";
  }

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

{#snippet metricValue(value: string, title: string)}
  <b {title}>
    {#if value === "Unavailable"}
      <span aria-hidden="true">—</span>
      <span class="visually-hidden">Unavailable{title ? `. ${title}` : ""}</span>
    {:else}
      {value}
    {/if}
  </b>
{/snippet}

<div
  class="mobile-process-list"
  role="region"
  aria-label="Attention queue cards"
  onpointerenter={() => setInteraction("pointer", true)}
  onpointerleave={() => setInteraction("pointer", false)}
  onfocusin={() => setInteraction("focus", true)}
  onfocusout={handleFocusOut}
>
  {#each cardRows as row (processViewRowKey(row))}
    {@const process = processForRow(row)}
    {@const resolvedIcon = rowIcon(row, process)}
    {@const actionSelected = workloadSelectionMatchesRow(row, selectedWorkloadId)}
    {@const expanded = row.kind === "group" ? !!expandedGroups[row.detail.group_key] : false}
    {@const secondaryLabel = processRowSecondaryLabel(row)}
    {@const cardSubtitle =
      row.kind === "group"
        ? null
        : secondaryLabel && secondaryLabel !== `PID ${process?.pid}`
          ? secondaryLabel
          : null}
    {@const missing = staleKeys.has(processViewRowKey(row))}
    <article
      class="mobile-process-card"
      class:selected={
        actionSelected || (row.kind === "group" && row.detail.group_key === selectedGroup)
      }
      class:child-card={row.kind === "process" && row.is_grouped}
    >
      <button
        class="mobile-card-select"
        type="button"
        aria-pressed={actionSelected}
        aria-label={inspectionLabel(row, missing)}
        aria-describedby={`workload-metrics-${encodeURIComponent(row.detail.workload_id)}`}
        data-workload-id={row.detail.workload_id}
        onclick={() => onSelect(row.detail.workload_id)}
      >
        <span class="card-title-row">
          <span class="mobile-process-title">
            <ProcessIcon
              kind={iconKind(row)}
              child={row.kind === "process" && row.is_grouped}
              src={resolvedIcon.src}
              matched={resolvedIcon.origin === "name_match"}
              systemTool={resolvedIcon.systemTool ?? false}
            />
            <span>
              <strong
                title={row.kind === "group" ? row.detail.label : process?.exe || process?.name}
              >
                {displayProcessName(
                  row.kind === "group" ? row.detail.label : (process?.name ?? ""),
                )}
              </strong>
              {#if cardSubtitle}<small>{cardSubtitle}</small>{/if}
            </span>
          </span>
          {#if !missing && row.attention_label}
            <small class="card-status-tag" title={row.attention_label}>{row.attention_label}</small>
          {/if}
        </span>
        <span
          class="card-metrics"
          id={`workload-metrics-${encodeURIComponent(row.detail.workload_id)}`}
        >
          {#each metrics as metric}
            {@const cell = workloadReading(row, metric, missing)}
            <span>
              <em>{labels[metric]}</em>
              {@render metricValue(cell.label, cell.title)}
            </span>
          {/each}
        </span>
        <span class="card-foot">
          <span>
            {row.kind === "group"
              ? processCountText(row.detail.process_count)
              : `PID ${process?.pid}`}
          </span>
          <span>
            {missing
              ? ""
              : row.kind === "group"
                ? "Aggregate"
                : processStatusLabel(process?.status ?? "")}
          </span>
        </span>
      </button>
      {#if row.kind === "group"}
        <button
          class="mobile-group-expand"
          type="button"
          aria-expanded={expanded}
          data-workload-group-key={row.detail.group_key}
          onclick={() => onToggleGroup(row.detail.group_key)}
        >
          <CaretRight
            class={expanded ? "expanded" : ""}
            size={14}
            weight="bold"
            aria-hidden="true"
          />
          <span>
            {expanded ? "Collapse" : "Expand"} {processCountText(row.detail.process_count)}
          </span>
        </button>
      {/if}
    </article>
  {:else}
    <div class="mobile-empty-state">No app or process matches this view.</div>
  {/each}
</div>
