<script lang="ts">
  import type { WorkloadInspection } from "../../workloadInspection";
  import InspectionChart from "../../InspectionChart.svelte";
  import ArrowLeft from "phosphor-svelte/lib/ArrowLeft";
  import Desktop from "phosphor-svelte/lib/Desktop";
  import Copy from "phosphor-svelte/lib/Copy";
  import ProcessIcon from "../processes/ProcessIcon.svelte";
  import { displayProcessName } from "../../cockpit";
  import { processCountText, processIdentity, processStatusLabel } from "../../process";
  import { accessLabel, displayGroupMetricValue } from "../../format";
  import X from "phosphor-svelte/lib/X";
  import { focusDialogStart, trapDialogFocus } from "../../dialogFocus";
  import type { TelemetryPresentation } from "../../telemetryPresentation";
  import type { DetailMode } from "../metrics/types";
  import type { ProcessIconKind } from "../../process";
  import type { PlatformPresentation } from "../../platformPresentation";
  import type { ChartPalette } from "../../themes";
  import type {
    RuntimeSnapshot,
    SystemHistoryPoint,
    WorkloadDetail,
  } from "../../types";
  import GroupInspector from "./GroupInspector.svelte";
  import ProcessInspector from "./ProcessInspector.svelte";
  import SystemDetail from "./SystemDetail.svelte";

  export let subject: "process" | "system";
  export let telemetryStatus: TelemetryPresentation;
  export let onClose: () => void = () => {};
  export let onShowSystem: () => void;
  export let selectedWorkload: WorkloadDetail | null;
  export let inspection: WorkloadInspection | null = null;
  export let inspectionLoading = false;
  export let inspectionError = "";
  export let inspectionCurrent = false;
  export let selectedWorkloadIconKind: ProcessIconKind = "process";
  export let selectedWorkloadIconSrc: string | undefined = undefined;
  export let selectedWorkloadIconMatched = false;
  export let processReadRate = 0;
  export let processWriteRate = 0;
  export let selectedSystemTool = false;
  export let copyStatus = "";
  export let activeTheme: ChartPalette;
  export let presentation: PlatformPresentation;
  export let insightNarrative: string | null = null;
  export let insightNarrativeGenerated = false;
  export let onCopy: () => void;
  export let detailMode: DetailMode;
  export let snapshot: RuntimeSnapshot;
  export let points: SystemHistoryPoint[];
  export let pollIntervalMs: number;
  export let initialSample: number | null = null;
  export let onInspectMember: (id: string) => void;
  export let onBackToGroup: (() => void) | null = null;

  let sequence: number | null = null;
  $: sequence = initialSample;
  $: mode = detailMode;

  function changeDetail(open: () => void, keepTime = false) {
    if (!keepTime) sequence = null;
    open();
    pane?.querySelector(".detail-pane-scroll")?.scrollTo(0, 0);
    if (pane) focusDialogStart(pane);
  }

  let pane: HTMLDialogElement | null = null;
  $: workload = subject === "process" ? selectedWorkload : null;
  $: process = workload?.kind === "process" ? workload.process : null;
  $: identity = process ? processIdentity(process) : null;
  $: group = workload?.kind === "group" ? workload : null;
  $: copyFailed = copyStatus !== "" && copyStatus !== "Workload summary copied.";

  $: if (pane && !pane.open) {
    pane.showModal();
    focusDialogStart(pane);
  }

  function requestClose(): void {
    pane?.close();
    onClose();
  }

  function handleBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget && event.currentTarget instanceof HTMLDialogElement) {
      requestClose();
    }
  }

  function handleCancel(event: Event): void {
    event.preventDefault();
    requestClose();
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      requestClose();
      return;
    }
    if (pane) {
      trapDialogFocus(event, pane);
    }
  }
</script>

<dialog
  bind:this={pane}
  id="detail-pane"
  class:detail-pane={true}
  class:is-drawer={true}
  class:process-detail={subject === "process"}
  tabindex="-1"
  aria-label="Resource detail"
  oncancel={handleCancel}
  onkeydown={handleKeydown}
  onclick={handleBackdropClick}
>
  <header class="detail-pane-heading" class:process-inspector={workload !== null}
    aria-label={process ? "Workload inspector" : group ? "Workload group inspector" : undefined}>
    {#if workload}
      <div class="inspector-title">
        <ProcessIcon kind={identity?.icon ?? selectedWorkloadIconKind} child={identity?.isChild}
          src={selectedWorkloadIconSrc} matched={selectedWorkloadIconMatched} systemTool={selectedSystemTool}/>
        <div>
          <h2 class="identity-title-row"><strong title={process?.exe || process?.name || group?.label}>
            {process ? displayProcessName(process.name) : group?.label}
          </strong></h2>
          <small>
            {#if process}
              PID {process.pid}{inspectionCurrent && sequence === null ? " · " + processStatusLabel(process.status) : ""}
              {#if process.access_state !== "full"} · {accessLabel(process.access_state)} access{/if}
            {:else if group}
              {processCountText(group.process_count)} · {displayGroupMetricValue(group.threads, group.quality.threads, group.coverage.threads, String)} threads
            {/if}
            {#if inspection?.status === "exited"} · {process ? "Exited" : "Inactive"}{/if}
          </small>
        </div>
      </div>
    {:else}
      <h2>{subject === "process" ? "Process" : "System details"}</h2>
    {/if}
    <div class="detail-pane-actions">
      {#if subject === "process"}
        {#if onBackToGroup}
          <button title="Back to group" aria-label="Back to group" type="button" onclick={() => onBackToGroup && changeDetail(onBackToGroup)}><ArrowLeft aria-hidden="true" size={19}/></button>
        {:else}
          <button title="System details" aria-label="System details" type="button" onclick={() => changeDetail(onShowSystem, true)}><Desktop aria-hidden="true" size={19}/></button>
        {/if}
        {#if workload}
          <button type="button" aria-label={group ? "Copy workload group summary" : "Copy workload summary"}
            title="Copy summary" onclick={onCopy}><Copy aria-hidden="true" size={18}/></button>
        {/if}
      {/if}
      <button
        class="detail-pane-close"
        type="button"
        aria-label="Close resource detail"
        data-dialog-initial-focus
        onclick={requestClose}
      >
        <X size={19} weight="bold" aria-hidden="true" />
      </button>
    </div>
  </header>

  <div class="detail-pane-scroll">
    {#if telemetryStatus.state !== "live"}
      <p class="detail-freshness" role="status">{telemetryStatus.label}. {telemetryStatus.detail}</p>
    {/if}
    {#if subject === "process"}
      {#if inspectionError}<p class="detail-freshness" role="alert">{inspectionError}</p>
      {:else if inspection?.status === "released"}<p class="detail-freshness" role="status">History expired. Showing the last reading.</p>{/if}
      {#if copyStatus}<p class="copy-status" role={copyFailed ? "alert" : "status"}>{copyStatus}</p>{/if}
      {#if workload && inspection}
        {#key inspection.stable_id}
          <InspectionChart
            source={{ kind: "workload", points: inspection.history }}
            bind:sequence
            historyTruncated={inspection.history_truncated && inspection.retained_points === inspection.history.length}
            current={inspectionCurrent}
            {activeTheme}
          />
        {/key}
      {/if}
      {#if selectedWorkload?.kind === "process"}
        <ProcessInspector
          initialSample={sequence}
          detail={selectedWorkload}
          {processReadRate}
          {processWriteRate}
          {presentation}
          {insightNarrative}
          {insightNarrativeGenerated}
          {inspection}
        />
      {:else if selectedWorkload?.kind === "group"}
        <GroupInspector
          onInspectMember={(id) => changeDetail(() => onInspectMember(id))}
          detail={selectedWorkload}
          {inspection}
          current={inspectionCurrent}
          {detailMode}
        />
      {:else if !inspectionError}
        <div class="empty-panel" role="status">
          {inspectionLoading ? "Loading…" : inspection?.status === "evicted" ? "History expired." : "No recorded details."}
        </div>
      {/if}
    {:else}
      <InspectionChart
        source={{ kind: "machine", points, interval: pollIntervalMs }}
        bind:sequence
        current={telemetryStatus.state === "live"}
        {activeTheme}
        onSelect={(metric) => mode = metric === "io" ? "disk" : metric}
      />
      <SystemDetail detailMode={mode} {snapshot} {points} {sequence} {pollIntervalMs} {activeTheme} {presentation} />
    {/if}
  </div>
</dialog>
