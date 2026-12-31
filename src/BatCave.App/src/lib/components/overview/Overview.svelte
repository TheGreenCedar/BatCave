<script lang="ts">
  import ArrowRight from "phosphor-svelte/lib/ArrowRight";
  import Cpu from "phosphor-svelte/lib/Cpu";
  import HardDrive from "phosphor-svelte/lib/HardDrive";
  import Memory from "phosphor-svelte/lib/Memory";
  import WifiHigh from "phosphor-svelte/lib/WifiHigh";
  import type { SystemHistoryPoint } from "../../types";
  import { displayProcessName } from "../../cockpit";
  import { OverviewRanking, overviewMetricValue, type OverviewStatus } from "../../overview";
  import {
    resolvedProcessIcon,
    type ResolvedProcessIcon,
    type ResolvedProcessIconCatalog,
  } from "../../processIcons";
  import {
    processCountText,
    processRowSecondaryLabel,
    processViewRowKey,
    type ProcessIconKind,
  } from "../../process";
  import { formatBytes } from "../../format";
  import MiniChart from "../../MiniChart.svelte";
  import { machineReading, type MachineInfo } from "../../monitor";
  import { metricPresentation } from "../../telemetryPresentation";
  import type { ProcessViewRow, RuntimeSnapshot } from "../../types";
  import type { DetailMode, ResourceSummaryOption } from "../metrics/types";
  import ProcessIcon from "../processes/ProcessIcon.svelte";
  import SortIndicator from "../ui/SortIndicator.svelte";

  export let visibleSamples: SystemHistoryPoint[];
  export let pollIntervalMs: number;
  export let machine: MachineInfo | null = null;
  export let snapshot: RuntimeSnapshot;
  export let status: OverviewStatus = {
    headline: "Waiting for measurements.",
    summary: "Waiting for the first local system sample.",
    tone: "neutral",
    attention: {
      title: "Starting up",
      detail: "Waiting for the first local system sample.",
      tone: "healthy",
    },
    primaryResource: "cpu",
  };
  export let resources: ResourceSummaryOption[] = [];
  export let leadingRows: ProcessViewRow[] = [];
  export let processIcons: ResolvedProcessIconCatalog = {};
  export let leadingValue: string | null = null;
  export let onInspectResource: () => void;
  export let onOpenDiagnostics: () => void;
  export let onSelectResource: (mode: DetailMode) => void;
  export let onSelectWorkload: (selection: string) => void;
  export let onOpenExplore: () => void;

  const resourcesByMode = {
    cpu: { label: "CPU / core", icon: Cpu },
    memory: { label: "Memory", icon: Memory },
    disk: { label: "I/O", icon: HardDrive },
    network: { label: "Network", icon: WifiHigh },
  } satisfies Record<DetailMode, { label: string; icon: typeof Cpu }>;
  const metrics = Object.keys(resourcesByMode) as DetailMode[];
  $: columns = [
    status.primaryResource,
    ...metrics.filter((metric) => metric !== status.primaryResource),
  ];

  $: sampled = snapshot.sampled_at_ms !== null;
  $: showStatus =
    status.attention.tone !== "healthy" ||
    !metricPresentation(snapshot.system.quality?.[status.primaryResource], "live", sampled)
      .canDisplay;
  $: memoryAvailable =
    snapshot.system.memory_total_bytes > 0 &&
    metricPresentation(snapshot.system.quality?.memory, "live", sampled).canDisplay;

  function uptime(bootSeconds: number | null | undefined, sampledMs: number | null): string {
    if (!bootSeconds || sampledMs === null || sampledMs < bootSeconds * 1000) return "—";
    const minutes = Math.floor((sampledMs / 1000 - bootSeconds) / 60);
    const hours = Math.floor(minutes / 60);
    if (hours >= 24) return `${Math.floor(hours / 24)} d ${hours % 24} h`;
    return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
  }

  const ranking = new OverviewRanking();
  let displayRows: ProcessViewRow[] = [];
  let orderUpdateAvailable = false;
  let staleKeys = new Set<string>();
  $: {
    displayRows = ranking.update(status.primaryResource, leadingRows);
    orderUpdateAvailable = ranking.updateAvailable;
    staleKeys = ranking.staleKeys;
  }

  function setInteraction(source: "pointer" | "focus", active: boolean): void {
    displayRows = ranking.setInteraction(source, active);
    orderUpdateAvailable = ranking.updateAvailable;
    staleKeys = ranking.staleKeys;
  }

  function applyOrderUpdate(): void {
    displayRows = ranking.applyUpdate();
    orderUpdateAvailable = ranking.updateAvailable;
    staleKeys = ranking.staleKeys;
  }

  function handleFocusOut(event: FocusEvent & { currentTarget: HTMLDivElement }): void {
    if (
      !(event.relatedTarget instanceof Node) ||
      !event.currentTarget.contains(event.relatedTarget)
    ) {
      setInteraction("focus", false);
    }
  }

  function resourceQualityVisible(resource: ResourceSummaryOption): boolean {
    return (
      resource.value !== resource.shortStatusLabel &&
      !["Measured", "Aggregate", "Native", "Current"].includes(resource.shortStatusLabel)
    );
  }

  function rowIcon(row: ProcessViewRow): ResolvedProcessIcon {
    if (row.kind === "group") {
      return resolvedProcessIcon(processIcons, row.icon_source);
    }
    const process = row.detail.process;
    return resolvedProcessIcon(processIcons, process.exe || process.name);
  }

  function iconKind(row: ProcessViewRow): ProcessIconKind {
    return (row.icon_kind as ProcessIconKind) || "process";
  }

  function rowLabel(row: ProcessViewRow): string {
    return displayProcessName(row.kind === "group" ? row.detail.label : row.detail.process.name);
  }

  function secondaryLabel(row: ProcessViewRow): string | null {
    if (row.kind === "group") {
      return (
        (row.root_pid ? `PID ${row.root_pid} · ` : "") + processCountText(row.detail.process_count)
      );
    }
    const label = row.detail.process.name;
    const repeated = displayRows.some(
      (other) => other !== row && rowLabel(other) === displayProcessName(label),
    );
    return repeated ? "PID " + row.detail.process.pid : processRowSecondaryLabel(row);
  }
</script>

<main class="overview-view" aria-label="Overview" tabindex="-1">
  <h2 class="visually-hidden" id="overview-heading">{status.headline}</h2>
  <section class="overview-resources" aria-label="System resources">
    {#each resources as resource (resource.mode)}
      {@const maximum = Math.max(
        resource.max,
        ...visibleSamples.map((point) => machineReading(point, resource.mode) ?? 0),
      )}
      {@const Icon = resourcesByMode[resource.mode].icon}
      {@const active = status.primaryResource === resource.mode}
      <button
        class="overview-resource-card"
        class:active
        type="button"
        data-resource-mode={resource.mode}
        aria-pressed={active}
        aria-describedby={active ? "overview-summary" : undefined}
        title={active ? status.summary : undefined}
        onclick={() => onSelectResource(resource.mode)}
      >
        <span class="resource-card-label">
          <span
            class={`resource-icon resource-icon-${resource.mode}`}
            style:color={resource.stroke}
          >
            <Icon size={16} aria-hidden="true" />
          </span>
          <span class="visually-hidden">Select</span>
          <span>{resource.label}</span>
        </span>
        <span class="resource-card-value">
          <strong class:unavailable={resource.value === resource.shortStatusLabel}>
            {resource.value}
          </strong>
          {#if resourceQualityVisible(resource)}
            <small>{resource.shortStatusLabel}</small>
          {:else if resource.value !== resource.statusLabel}
            <span class="visually-hidden">{resource.statusLabel}</span>
          {/if}
        </span>
        <span class="resource-card-chart">
          <MiniChart
            points={visibleSamples}
            {pollIntervalMs}
            metric={resource.mode}
            max={maximum}
            stroke={resource.stroke}
          />
        </span>
        <span class="resource-card-copy">
          {#each resource.supportingMetrics as metric (metric.label)}
            <span class="resource-card-reading">
              <span>{metric.label}</span>
              <span class="resource-card-reading-value">
                {metric.value === resource.shortStatusLabel && resource.value === metric.value
                  ? "—"
                  : metric.value}
              </span>
            </span>
          {/each}
        </span>
      </button>
    {/each}
  </section>

  <div class="overview-panels">
    <section class="overview-workloads" aria-labelledby="leading-workloads-heading">
      <header>
        <h3 id="leading-workloads-heading">Top processes</h3>
        <div class="overview-order">
          {#if orderUpdateAvailable}
            <span>Order paused</span>
            <button type="button" onclick={applyOrderUpdate}>Update</button>
          {/if}
        </div>
        <button type="button" onclick={onOpenExplore}>
          <span>View all in Explore</span>
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      </header>

      <div class="overview-columns" aria-hidden="true">
        <span>Name</span>
        {#each columns as metric, index (metric)}
          <span
            class="overview-col-label"
            data-column={index}
            title={
              metric === "cpu"
                ? "100% = one core. Average of the last five readings."
                : metric === "memory"
                  ? "Resident memory"
                  : "Average of the last five readings."
            }
          >
            {#if index === 0}<SortIndicator active={true} direction="desc" />{/if}
            <span>{resourcesByMode[metric].label}</span>
          </span>
        {/each}
      </div>
      <div
        class="overview-workload-list"
        role="group"
        aria-label="Leading workloads"
        onpointerenter={() => setInteraction("pointer", true)}
        onpointerleave={() => setInteraction("pointer", false)}
        onfocusin={() => setInteraction("focus", true)}
        onfocusout={handleFocusOut}
      >
        {#each displayRows as row (processViewRowKey(row))}
          {@const resolvedIcon = rowIcon(row)}
          {@const missing = staleKeys.has(processViewRowKey(row))}
          <button
            type="button"
            data-workload-id={processViewRowKey(row)}
            onclick={() => onSelectWorkload(processViewRowKey(row))}
          >
            <ProcessIcon
              kind={iconKind(row)}
              src={resolvedIcon.src}
              matched={resolvedIcon.origin === "name_match"}
              systemTool={resolvedIcon.systemTool ?? false}
            />
            <span class="overview-workload-name">
              <span class="visually-hidden">Open</span>
              <strong
                title={
                  row.kind === "process"
                    ? row.detail.process.exe || row.detail.process.name
                    : row.detail.label
                }
              >
                {rowLabel(row)}
              </strong>
              <span class="visually-hidden">in Explore</span>
              {#if missing}
                <small>No longer ranked</small>
              {:else if secondaryLabel(row)}
                <small>{secondaryLabel(row)}</small>
              {/if}
            </span>
            {#each columns as metric, index (metric)}
              {@const value = missing ? "—" : overviewMetricValue(row, metric)}
              <span
                class="workload-metric"
                data-column={index}
                title={value === "Unavailable" ? value : undefined}
              >
                <small class="visually-hidden">{resourcesByMode[metric].label}</small>
                {#if value === "Unavailable"}
                  <span aria-hidden="true">—</span>
                  <span class="visually-hidden">{value}</span>
                {:else}
                  {value}
                {/if}
              </span>
            {/each}
          </button>
        {:else}
          <p class="overview-empty">
            {status.primaryResource === "disk"
              ? "No process I/O readings."
              : leadingValue || "No readings."}
          </p>
        {/each}
      </div>
      <footer>
        {#if status.primaryResource === "disk"}
          <span class="overview-summary-note">{leadingValue}</span>
        {/if}
        <button type="button" onclick={onInspectResource}>
          <span>System details</span>
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      </footer>
    </section>

    <section class="overview-machine" aria-labelledby="machine-heading">
      <h3 id="machine-heading">This machine</h3>
      <dl>
        <div>
          <dt>OS</dt>
          <dd>{machine?.os || "—"}</dd>
        </div>
        <div>
          <dt>Processor</dt>
          <dd>{machine?.processor || "—"}</dd>
        </div>
        <div>
          <dt>Physical cores</dt>
          <dd>{machine?.physical_cores || "—"}</dd>
        </div>
        <div>
          <dt>Logical cores</dt>
          <dd>{machine?.logical_cores || "—"}</dd>
        </div>
        <div>
          <dt>Total memory</dt>
          <dd>{memoryAvailable ? formatBytes(snapshot.system.memory_total_bytes) : "—"}</dd>
        </div>
        <div>
          <dt>Uptime</dt>
          <dd>{uptime(machine?.boot_time_s, snapshot.sampled_at_ms)}</dd>
        </div>
        <div>
          <dt>Processes</dt>
          <dd>{sampled ? snapshot.total_process_count.toLocaleString() : "—"}</dd>
        </div>
      </dl>
      <footer>
        <button type="button" onclick={onOpenDiagnostics} aria-label="View diagnostics">
          <span>Diagnostics</span>
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      </footer>
    </section>
  </div>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Long collector notices must scroll by keyboard.) -->
  <div
    class="overview-status-copy"
    class:danger={status.attention.tone === "danger"}
    class:visually-hidden={!showStatus}
    role="region"
    aria-labelledby="overview-heading"
    tabindex={showStatus ? 0 : undefined}
  >
    {#if status.attention.tone !== "healthy"}
      <div class="overview-attention">
        <strong>{status.attention.title}</strong>
        {#if status.attention.detail}<p>{status.attention.detail}</p>{/if}
      </div>
      <p id="overview-summary" class="visually-hidden">{status.summary}</p>
    {:else if showStatus}
      <strong>{status.headline}</strong>
      <p id="overview-summary">{status.summary}</p>
    {:else}
      <p id="overview-summary">{status.summary}</p>
    {/if}
  </div>
</main>
