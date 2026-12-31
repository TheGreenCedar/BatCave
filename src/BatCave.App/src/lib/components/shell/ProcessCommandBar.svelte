<script lang="ts">
  import ArrowClockwise from "phosphor-svelte/lib/ArrowClockwise";
  import ArrowDown from "phosphor-svelte/lib/ArrowDown";
  import ArrowUp from "phosphor-svelte/lib/ArrowUp";
  import {
    sortDirectionButtonLabel,
    type FocusMode,
    type FocusOption,
    type SortOption,
    type SortKey,
  } from "../../process";
  import type { SortDirection } from "../../types";
  import SegmentedControl from "../ui/SegmentedControl.svelte";
  import SortSelect from "../ui/SortSelect.svelte";

  export let focusMode: FocusMode;
  export let sortKey: SortKey;
  export let sortDirection: SortDirection;
  export let commandError: string;
  export let rankingUpdateAvailable: boolean;
  export let focusOptions: FocusOption[];
  export let sortOptions: SortOption[];
  export let mutationsDisabled = false;
  export let onFocus: (mode: FocusMode) => void;
  export let onSort: (key: SortKey) => void;
  export let onToggleDirection: () => void;
  // oxlint-disable-next-line no-unassigned-vars -- Svelte assigns this required component prop.
  export let onApplyRanking: () => void;

  $: segmentedOptions = focusOptions.map((option) => ({
    value: option.value,
    label: option.label,
    title: option.description,
  }));

  function applyRanking(event: MouseEvent & { currentTarget: HTMLButtonElement }): void {
    const sortSelect = event.currentTarget
      .closest(".process-command-bar")
      ?.querySelector<HTMLSelectElement>(".sort-select");
    sortSelect?.focus({ preventScroll: true });
    onApplyRanking();
  }
</script>

<section class="process-command-bar" aria-label="Workload controls">
  <div class="ranking-slot">
    <button
      class="ui-btn-accent ranking-update"
      class:ranking-update-idle={!rankingUpdateAvailable}
      type="button"
      aria-label="New ranking available. Order is held while you browse — click to update."
      title="New ranking available. Order is held while you browse — click to update."
      aria-hidden={!rankingUpdateAvailable}
      tabindex={rankingUpdateAvailable ? 0 : -1}
      disabled={mutationsDisabled || !rankingUpdateAvailable}
      onclick={applyRanking}
    >
      <ArrowClockwise size={14} weight="bold" aria-hidden="true" />
      <span>Update order</span>
    </button>
  </div>

  <SegmentedControl
    options={segmentedOptions}
    value={focusMode}
    ariaLabel="Workload view"
    disabled={mutationsDisabled}
    onChange={(value) => onFocus(value as FocusMode)}
  />

  <div class="sort-control" role="group" aria-label="Workload sort">
    <label>
      <span>Sort by</span>
      <SortSelect
        options={sortOptions}
        value={sortKey}
        disabled={mutationsDisabled}
        onChange={onSort}
      />
    </label>
    <button
      class="ui-btn sort-direction-toggle"
      type="button"
      aria-label={sortDirectionButtonLabel(sortDirection)}
      title={sortDirectionButtonLabel(sortDirection)}
      disabled={mutationsDisabled}
      onclick={onToggleDirection}
    >
      {#if sortDirection === "asc"}
        <ArrowUp size={14} weight="bold" aria-hidden="true" />
        <span>Asc</span>
      {:else}
        <ArrowDown size={14} weight="bold" aria-hidden="true" />
        <span>Desc</span>
      {/if}
    </button>
  </div>

  {#if commandError}
    <p class="command-error command-bar-error" role="alert">{commandError}</p>
  {/if}
</section>
