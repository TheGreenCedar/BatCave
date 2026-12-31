<script lang="ts">
  import GearSix from "phosphor-svelte/lib/GearSix";
  import brandIcon from "../../../../src-tauri/icons/64x64.png";
  import StatusDot from "../ui/StatusDot.svelte";
  import type { AppView } from "../../monitor";

  const views = [
    { id: "overview", label: "Overview", key: 1 },
    { id: "history", label: "History", key: 3 },
    { id: "explore", label: "Explore", key: 2 },
  ] as const;

  export let activeView: AppView = "overview";
  export let pollState: "starting" | "native" | "fixture" | "error" = "starting";
  export let healthLabel: string;
  export let healthTone: "healthy" | "warning" | "danger";
  export let onNavigate: (view: AppView) => void;
  export let onOpenSettings: () => void;
  export let onOpenDiagnostics: () => void;

  $: chipLabel =
    pollState === "fixture" && healthTone === "healthy" ? "Layout fixture" : healthLabel;
</script>

<header class="app-header">
  <div class="app-header-inner">
    <div class="brand-lockup">
      <img class="brand-mark" src={brandIcon} alt="" />
      <h1>BatCave</h1>
    </div>

    <nav class="view-navigation" aria-label="Primary navigation">
      {#each views as view (view.id)}
        <button
          type="button"
          data-view={view.id}
          data-label={view.label}
          title={`${view.label} (${view.key})`}
          class:active={activeView === view.id}
          aria-current={activeView === view.id ? "page" : undefined}
          onclick={() => onNavigate(view.id)}
        >
          <span>{view.label}</span>
        </button>
      {/each}
    </nav>

    <div class="header-status-actions">
      {#if healthTone === "healthy" && pollState !== "fixture"}
        <span class="monitoring-status" title="Monitoring" aria-label="Monitoring is active">
          <StatusDot tone="healthy" />
        </span>
      {:else}
        <button
          class="health-chip"
          class:warning={healthTone === "warning"}
          class:danger={healthTone === "danger"}
          type="button"
          title={`${chipLabel} — open diagnostics`}
          aria-label={`${chipLabel}. Open diagnostics.`}
          onclick={onOpenDiagnostics}
        >
          <StatusDot tone={healthTone} />
          <span>{chipLabel}</span>
        </button>
      {/if}
      <span class="header-divider" aria-hidden="true"></span>
      <button
        class="ui-btn-icon settings-action"
        type="button"
        title="Settings"
        aria-label="Settings"
        onclick={onOpenSettings}
      >
        <GearSix size={16} weight="regular" aria-hidden="true" />
      </button>
    </div>
  </div>
</header>
