<script lang="ts">
  import Circle from "phosphor-svelte/lib/Circle";
  import GearSix from "phosphor-svelte/lib/GearSix";
  import brandIcon from "../../../../src-tauri/icons/64x64.png";

  import type { AppView } from "../../monitor";

  const views = [
    {id:"overview",label:"Overview",key:1},
    {id:"history",label:"History",key:3},
    {id:"explore",label:"Explore",key:2},
  ] as const;

  export let activeView: AppView = "overview";
  export let pollState: "starting" | "native" | "fixture" | "error" = "starting";
  export let healthLabel: string;
  export let healthTone: "healthy" | "warning" | "danger";
  export let onNavigate: (view: AppView) => void;
  export let onOpenSettings: () => void;
  export let onOpenDiagnostics: () => void;
</script>

<header class="app-header">
  <div class="brand-lockup">
    <img class="brand-mark" src={brandIcon} alt="" />
    <h1>BatCave</h1>
  </div>

  <nav class="view-navigation" aria-label="Primary navigation">
    {#each views as view (view.id)}
      <button
        type="button"
        data-view={view.id}
        title={`${view.label} (${view.key})`}
        class:active={activeView === view.id}
        aria-current={activeView === view.id ? "page" : undefined}
        onclick={() => onNavigate(view.id)}
      >{view.label}</button>
    {/each}
  </nav>

  <div class="header-status-actions">
    {#if healthTone === "healthy" && pollState !== "fixture"}
      <span class="monitoring-status" title="Monitoring" aria-label="Monitoring is active">
        <Circle size={10} weight="fill" aria-hidden="true" />
      </span>
    {:else}
      <button
        class="health-chip"
        class:warning={healthTone === "warning"}
        class:danger={healthTone === "danger"}
        type="button"
        title={`${pollState === "fixture" ? "Layout fixture" : healthLabel} — open diagnostics`}
        aria-label={`${pollState === "fixture" ? "Layout fixture" : healthLabel}. Open diagnostics.`}
        onclick={onOpenDiagnostics}
      >
        <Circle size={10} weight="fill" aria-hidden="true" />
        <span>{pollState === "fixture" ? "Layout fixture" : healthLabel}</span>
      </button>
    {/if}
    <span class="header-divider" aria-hidden="true"></span>
    <button
      class="settings-action"
      type="button"
      title="Settings"
      aria-label="Settings"
      onclick={onOpenSettings}
    >
      <GearSix size={20} weight="regular" aria-hidden="true" />
    </button>
  </div>
</header>
