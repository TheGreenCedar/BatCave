<script lang="ts">
  import ArrowClockwise from "phosphor-svelte/lib/ArrowClockwise";
  import Pause from "phosphor-svelte/lib/Pause";
  import Play from "phosphor-svelte/lib/Play";
  import { formatInterval, formatHistoryDuration } from "../../format";
  import { platformPresentation, type PlatformPresentation } from "../../platformPresentation";
  import type { StableUpdateState } from "../../stableUpdate";
  import type {
    ThemeFamily,
    ThemeFamilyOption,
    ThemeModeOption,
    ThemeModePreference,
    ThemePreference,
  } from "../../themes";
  import DrawerShell from "../ui/DrawerShell.svelte";
  import SegmentedControl from "../ui/SegmentedControl.svelte";

  export let open = false;
  export let themeFamilyOptions: ThemeFamilyOption[];
  export let themeModeOptions: ThemeModeOption[];
  export let themePreference: ThemePreference;
  export let pollIntervals: readonly number[];
  export let pollIntervalMs: number;
  export let historyPointOptions: readonly number[];
  export let historyPointLimit: number;
  export let isPaused = false;
  export let commandError = "";
  export let adminAvailable = true;
  export let runtimeMutationsDisabled = false;
  export let processStatus = "Standard token";
  export let adminStatus = "Off";
  export let adminNote =
    "Protected fields require the installed collector service or an elevated current process.";
  export let dataDirectory: string | null = null;
  export let presentation: PlatformPresentation = platformPresentation({ platform: "fixture" });
  export let updateStatus: StableUpdateState["status"] = "idle";
  export let updateMessage = "Checks only when you ask.";
  export let onClose: () => void = () => {};
  export let onThemeFamily: (family: ThemeFamily) => void;
  export let onThemeMode: (mode: ThemeModePreference) => void;
  export let onPollInterval: (interval: number) => void;
  export let onHistoryLimit: (limit: number) => void;
  export let onPaused: () => void = () => {};
  export let onRefresh: () => void = () => {};
  export let onOpenDiagnostics: () => void = () => {};
  export let onCheckForUpdates: () => void = () => {};
  export let onInstallUpdate: () => void = () => {};
  export let onResetHistory: () => void = () => {};

  let resetConfirm = false;

  $: if (!open) resetConfirm = false;
  $: modeSegmentedOptions = themeModeOptions.map((option) => ({
    value: option.mode,
    label: option.label,
    ariaLabel: option.ariaLabel,
  }));

  function handleClose(): void {
    resetConfirm = false;
    onClose();
  }

  function requestReset(): void {
    if (!resetConfirm) {
      resetConfirm = true;
      return;
    }

    onResetHistory();
    resetConfirm = false;
  }
</script>

<DrawerShell
  {open}
  size="sm"
  dialogClass="drawer-layer settings-drawer"
  scrollClass="drawer-scroll"
  ariaLabelledBy="settings-title"
  closeLabel="Close settings"
  onClose={handleClose}
>
  <svelte:fragment slot="heading">
    <h2 id="settings-title">Settings</h2>
  </svelte:fragment>

  <section class="settings-section">
    <div class="settings-section-heading">
      <h3 title="Pause or refresh live collection.">Monitoring</h3>
    </div>
    <div class="sampling-actions">
      <button class="ui-btn" type="button" disabled={runtimeMutationsDisabled} onclick={onPaused}>
        {#if isPaused}
          <Play size={16} weight="fill" aria-hidden="true" />
        {:else}
          <Pause size={16} weight="fill" aria-hidden="true" />
        {/if}
        <span>{isPaused ? "Resume monitoring" : "Pause monitoring"}</span>
      </button>
      <button class="ui-btn" type="button" onclick={onRefresh}>
        <ArrowClockwise size={16} weight="bold" aria-hidden="true" />
        <span>Refresh now</span>
      </button>
    </div>
    {#if commandError}
      <p class="command-error" role="alert">{commandError}</p>
    {/if}
  </section>

  <section class="settings-section">
    <div class="settings-section-heading">
      <h3 title="Choose a color family and how it follows the system.">Appearance</h3>
    </div>
    <div class="theme-family-grid" aria-label="Theme family">
      {#each themeFamilyOptions as option}
        <button
          class:active={themePreference.family === option.family}
          type="button"
          aria-label={option.ariaLabel}
          aria-pressed={themePreference.family === option.family}
          onclick={() => onThemeFamily(option.family)}
        >
          <span
            class={`theme-family-swatch theme-family-${option.family}`}
            aria-hidden="true"
          ></span>
          <span>{option.label}</span>
        </button>
      {/each}
    </div>
    <SegmentedControl
      options={modeSegmentedOptions}
      value={themePreference.mode}
      ariaLabel="Appearance mode"
      fullWidth={true}
      extraClass="theme-mode-options"
      onChange={(value) => onThemeMode(value as ThemeModePreference)}
    />
  </section>

  <section class="settings-section">
    <div class="settings-section-heading">
      <h3 title="Adjust sampling cadence and chart history length.">Sampling &amp; history</h3>
    </div>
    <label class="setting-row">
      <span>Refresh cadence</span>
      <select
        class="ui-select"
        disabled={runtimeMutationsDisabled}
        value={pollIntervalMs}
        onchange={(event) => onPollInterval(Number(event.currentTarget.value))}
      >
        {#each pollIntervals as interval}
          <option value={interval}>{formatInterval(interval)}</option>
        {/each}
      </select>
    </label>
    <label class="setting-row">
      <span>Chart history</span>
      <select
        class="ui-select"
        value={historyPointLimit}
        onchange={(event) => onHistoryLimit(Number(event.currentTarget.value))}
      >
        {#each historyPointOptions as option}
          <option value={option}>{formatHistoryDuration(option, pollIntervalMs)}</option>
        {/each}
      </select>
    </label>
  </section>

  <section class="settings-section">
    <div class="settings-section-heading">
      <h3
        title="Checks contact github.com only when you ask. Prereleases and downgrades are not offered; downloads must pass signature verification."
      >
        Updates
      </h3>
    </div>
    <div class="privileged-card">
      <div>
        <strong>Stable channel</strong>
        <span aria-live="polite">{updateMessage}</span>
      </div>
      <button
        class="ui-btn"
        type="button"
        disabled={
          updateStatus === "checking" ||
          updateStatus === "installing" ||
          updateStatus === "restart_required"
        }
        onclick={updateStatus === "available" ? onInstallUpdate : onCheckForUpdates}
      >
        {updateStatus === "checking"
          ? "Checking…"
          : updateStatus === "installing"
            ? "Installing…"
            : updateStatus === "restart_required"
              ? "Restart required"
              : updateStatus === "available"
                ? "Download and install"
                : updateStatus === "error"
                  ? "Retry"
                  : "Check now"}
      </button>
    </div>
  </section>

  <section class="settings-section">
    <div class="settings-section-heading">
      <h3 title="Runtime state stays local on this machine.">Local data</h3>
    </div>
    <div class="local-data-summary">
      <span>Data directory</span>
      <code class="data-directory">{dataDirectory || "Not available"}</code>
    </div>
    {#if adminAvailable}
      <details class="ui-disclosure technical-disclosure settings-technical">
        <summary>{presentation.privilegedAccessLabel}</summary>
        <div class="privileged-card">
          <div><strong>Current process</strong><span>{processStatus}</span></div>
        </div>
        <div class="privileged-card">
          <div><strong>Privileged collection</strong><span>{adminStatus}</span></div>
        </div>
        <p class="setting-note">{adminNote}</p>
      </details>
    {/if}
    <button class="ui-btn diagnostics-action" type="button" onclick={onOpenDiagnostics}>
      Open diagnostics
    </button>
  </section>

  <section class="settings-section settings-section-last">
    <div class="settings-section-heading">
      <h3 title="Clears machine chart history. Process history stays available.">Reset</h3>
    </div>
    <div class="history-reset-actions">
      <button class="ui-btn-danger danger-outline" type="button" onclick={requestReset}>
        {resetConfirm ? "Confirm reset history" : "Reset chart history"}
      </button>
      {#if resetConfirm}
        <button
          class="ui-btn-ghost text-action"
          type="button"
          onclick={() => (resetConfirm = false)}
        >
          Cancel
        </button>
      {/if}
    </div>
  </section>
</DrawerShell>
