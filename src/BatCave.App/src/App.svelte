<script lang="ts">
  import {
    FixtureInspectionArchive,
    refreshOpenInspection,
    InspectionRequestGate,
    getWorkloadInspection,
    type WorkloadInspection,
  } from "./lib/workloadInspection";
  import { invoke } from "@tauri-apps/api/core";
  import { check, type Update } from "@tauri-apps/plugin-updater";
  import CaretLeft from "phosphor-svelte/lib/CaretLeft";
  import CaretRight from "phosphor-svelte/lib/CaretRight";
  import { onMount, tick } from "svelte";
  import fixtureProcessIcon from "../src-tauri/icons/64x64.png";
  import DetailPane from "./lib/components/context/DetailPane.svelte";
  import type { DetailMode, ResourceSummaryOption } from "./lib/components/metrics/types";
  import MachineHistory from "./lib/components/metrics/MachineHistory.svelte";
  import SearchInput from "./lib/components/ui/SearchInput.svelte";
  import {
    trends,
    retainSamples,
    type AppView,
    type MachineInfo,
    type ProcessAtSample,
  } from "./lib/monitor";
  import type { SystemHistoryPoint } from "./lib/types";
  import Overview from "./lib/components/overview/Overview.svelte";
  import AttentionQueue from "./lib/components/processes/AttentionQueue.svelte";
  import AppHeader from "./lib/components/shell/AppHeader.svelte";
  import AppShell from "./lib/components/shell/AppShell.svelte";
  import DiagnosticsDrawer from "./lib/components/shell/DiagnosticsDrawer.svelte";
  import ProcessCommandBar from "./lib/components/shell/ProcessCommandBar.svelte";
  import SettingsDrawer from "./lib/components/shell/SettingsDrawer.svelte";
  import {
    resolveAccessibilityFixtureState,
    type AccessibilityFixtureState,
  } from "./lib/accessibilityFixtures";
  import { buildOverviewContributor, type CollectionState } from "./lib/cockpit";
  import { uniqueWarningCount } from "./lib/diagnostics";
  import {
    privilegedCollectionLabel,
    privilegedCollectionNote,
    processElevationLabel,
  } from "./lib/environmentPresentation";
  import {
    accessLabel,
    displayGroupMetricValue,
    displayProcessMetricValue,
    formatBytes,
    formatOptionalRate,
    formatPercent,
    formatRate,
    logicalCpuMetricQuality,
    metricQualityLabel,
    processMemoryQuality,
  } from "./lib/format";
  import { makeFixtureSnapshot } from "./lib/fixtures";
  import { buildOverviewStatus, leadingOverviewRows } from "./lib/overview";
  import {
    applyCollectionHysteresis,
    buildTelemetryPresentation,
    createCollectionHysteresis,
    isCollectionLimited,
    metricPresentation,
  } from "./lib/telemetryPresentation";
  import {
    platformPresentation,
    privateMemoryValue,
    residentMemoryValue,
  } from "./lib/platformPresentation";
  import {
    defaultSortDirection,
    focusOptions,
    individualRows,
    advanceProcessRanking,
    nextSortDirection,
    processColumns,
    processCountLabel,
    countWorkloadRows,
    selectedGroupKey,
    processNeedsAttention,
    processSelectionKey,
    processViewRowKey,
    sortColumnForKey,
    sortKeyForColumn,
    sortOptions,
    shouldHoldProcessOrder,
    rankingWindowNote,
    type FocusMode,
    type SortKey,
  } from "./lib/process";
  import {
    buildResolvedProcessIconCatalog,
    processIconFamily,
    processIconKey,
    resolvedProcessIcon,
    type ResolvedProcessIcon,
    type ResolvedProcessIconCatalog,
  } from "./lib/processIcons";
  import {
    hasNewRuntimeSample,
    makeDefaultRuntimeQuery,
    makeEmptySnapshot,
    shouldApplyRuntimePublication,
    shouldPollRuntime,
  } from "./lib/runtimeSnapshot";
  import { documentVisibility, startRuntimePolling } from "./lib/runtimePolling";
  import { observeDesktopPublication } from "./lib/desktopProbe";
  import {
    boundedPercent,
    combineSeries,
    maxRate,
    historyGapPoints,
    percentage,
  } from "./lib/telemetryHistory";
  import { AcceptedRuntimeControls } from "./lib/runtimeControls";
  import {
    dispatchAutomaticRuntimeHydration,
    planAutomaticRuntimeFocusHydration,
  } from "./lib/runtimeHydration";
  import { runtimeSurfaceMode } from "./lib/runtimeMode";
  import {
    chartPalettes,
    defaultThemePreference,
    parseThemePreference,
    resolveThemePreference,
    serializeResolvedTheme,
    serializeThemePreference,
    themeFamilyOptions,
    themeModeOptions,
    themeStorageKey,
    type ResolvedThemeMode,
    type ResolvedThemeName,
    type ThemeFamily,
    type ThemeModePreference,
    type ThemePreference,
  } from "./lib/themes";
  import {
    commandErrorMessage,
    enableFedoraNetwork,
    fedoraNetworkSetupAvailable,
    getRuntimeProcessIcons,
    observeAcceptedRuntimePublication,
    ProtocolMismatchError,
    readNativeSnapshot,
    readSystemHistory,
    refreshRuntime,
    runtimeMutationAllowed,
    setRuntimePaused,
    setRuntimeProcessQuery,
    setRuntimeSampleInterval,
    setRuntimeUiPreferences,
    syncRuntimeAppearance,
    type RuntimeQueryWriteIntent,
  } from "./lib/tauriBridge";
  import type {
    MetricQualityInfo,
    ProcessSample,
    ProcessViewRow,
    RuntimeQuery,
    RuntimeSnapshot,
    SortDirection,
    WorkloadDetail,
  } from "./lib/types";
  import { UiPreferencePersistenceSequence } from "./lib/uiPreferencePersistence";
  import { StableUpdateController, type StableUpdateState } from "./lib/stableUpdate";
  import { RUNTIME_PROTOCOL_VERSION } from "./lib/generated/runtime-protocol-v4";
  import type { ProtocolMismatchView } from "./lib/protocol/runtimeProtocol";

  const historyPointOptions = [30, 72, 180, 360] as const;
  type HistoryPointLimit = (typeof historyPointOptions)[number];
  type CommandErrorSurface = "global" | "settings" | "workload";

  const pollIntervals = [500, 1000, 2000] as const;
  const historyStorageKey = "batcave.monitor.history-points";
  const uiPreferencePersistence = new UiPreferencePersistenceSequence();
  const acceptedRuntimeControls = new AcceptedRuntimeControls(makeDefaultRuntimeQuery(), 1000);
  const stableUpdateController = new StableUpdateController<Update>(() =>
    check({ timeout: 15_000 }),
  );
  const browserFixturePlatform = "macos" as const;
  const accessibilityFixtureState = resolveAccessibilityFixtureState(
    typeof window === "undefined" ? "" : window.location.search,
    import.meta.env.DEV,
    hasTauriRuntime(),
  );

  let fixtureTick = 0;
  let snapshot: RuntimeSnapshot = makeEmptySnapshot();
  let selectedWorkloadId = "";
  let hasAutoSelectedWorkload = false;
  let activeView: AppView = "overview";
  let detailSubject: "process" | "system" = "system";
  let pollState: "starting" | "native" | "fixture" | "error" = "starting";
  let lastError = "";
  let commandError = "";
  let commandErrorSurface: CommandErrorSurface = "global";
  let protocolMismatch: ProtocolMismatchView | null = null;
  let copyStatus = "";
  let isPaused = false;
  let hasNativeSnapshot = false;
  let hasHydratedRuntimeSettings = false;
  let pollIntervalMs: (typeof pollIntervals)[number] = 1000;
  let searchText = "";
  let focusMode: FocusMode = "all";
  let sortKey: SortKey = "attention";
  let sortDirection: SortDirection = "desc";
  let detailMode: DetailMode = "cpu";
  let themePreference: ThemePreference = defaultThemePreference;
  let systemThemeMode: ResolvedThemeMode = "dark";
  let synchronizedThemeName: ResolvedThemeName | null = null;
  let historyPointLimit: HistoryPointLimit = 72;
  let samples: SystemHistoryPoint[] = [];
  let machine: MachineInfo | null = null;
  let initialSample: number | null = null;
  let returnGroup: WorkloadInspection | null = null;
  $: visibleSamples = samples.slice(-historyPointLimit);
  $: history = trends(visibleSamples, pollIntervalMs);
  let lastHistorySampleSeq = 0;
  let historyRevision = 0;
  let inspection: WorkloadInspection | null = null;
  let inspectionLoading = false;
  let inspectionError = "";
  const inspectionGate = new InspectionRequestGate();
  const fixtureInspection = new FixtureInspectionArchive();
  let nativeProcessIcons: Record<string, string> = {};
  let processIcons: ResolvedProcessIconCatalog = {};
  let requestedProcessIcons = new Set<string>();
  let resourceSummaries: ResourceSummaryOption[] = [];
  let ranking = advanceProcessRanking([], [], false);
  let queueInteracting = false;
  let settingsOpen = false;
  let diagnosticsOpen = false;
  let networkSetupAvailable = false;
  let detailOpen = false;
  let detailOpener: HTMLElement | null = null;
  let detailFocusFrame: number | undefined;
  let viewNavigationRevision = 0;
  let viewNavigationPending = false;
  let healthTone: "healthy" | "warning" | "danger" = "healthy";
  let collectionState: CollectionState = "live";
  let runtimeQueryRequestSeq = 0;
  let runtimeCadenceRequestSeq = 0;
  let pendingCadenceRequestSeq = 0;
  let searchDebounceId: number | undefined;
  let updateStatus: StableUpdateState["status"] = "idle";
  let updateMessage = "Checks only when you ask.";

  $: resolvedTheme = resolveThemePreference(themePreference, systemThemeMode);
  $: resolvedThemeName = serializeResolvedTheme(resolvedTheme);
  $: if (resolvedThemeName !== synchronizedThemeName) {
    synchronizedThemeName = resolvedThemeName;
    if (hasTauriRuntime()) {
      void syncRuntimeAppearance(invoke, resolvedThemeName, (message) => console.warn(message));
    }
  }
  $: activeTheme = chartPalettes[resolvedThemeName];
  $: presentation = platformPresentation(snapshot.environment);
  $: checkNetworkSetup =
    diagnosticsOpen &&
    pollState === "native" &&
    snapshot.environment.platform === "linux" &&
    runtimeMutationAllowed(protocolMismatch);
  $: if (checkNetworkSetup) {
    void fedoraNetworkSetupAvailable(invoke).then((available) => {
      networkSetupAvailable = available;
    });
  } else {
    networkSetupAvailable = false;
  }
  $: memoryPercent = percentage(
    snapshot.system.memory_used_bytes,
    snapshot.system.memory_total_bytes,
  );
  $: processViewRows = ranking.rows;
  $: rankingUpdateAvailable = ranking.updateAvailable;
  $: totalProcessCount = snapshot.total_process_count || snapshot.system.process_count;
  const pageSize = 48;
  let page = 0;
  let grouped = true;
  let matchedWorkloadCount = 0;
  $: pages = Math.max(1, Math.ceil(matchedWorkloadCount / pageSize));
  $: displaySort = grouped || sortKey !== "attention" ? sortKey : "cpu";
  $: exploreCountLabel = !grouped
    ? `${matchedWorkloadCount} processes`
    : processCountLabel(
        matchedWorkloadCount,
        totalProcessCount,
        focusMode,
        searchText,
        countWorkloadRows(processViewRows, ranking.staleKeys),
      );
  $: iconProcesses = snapshot.overview_rows.flatMap((row) =>
    row.kind === "process" ? [row.detail.process] : [],
  );
  $: processIcons = buildResolvedProcessIconCatalog(
    activeView === "history" && !detailOpen
      ? []
      : [...iconProcesses, ...filteredProcesses, ...(selectedProcess ? [selectedProcess] : [])],
    nativeProcessIcons,
  );
  $: filteredProcesses = processViewRows.flatMap((row) =>
    row.kind === "process" ? [row.detail.process] : [],
  );
  $: selectedRow = inspection?.stable_id === selectedWorkloadId ? inspection.row : null;
  // A background refresh of the same workload must not flip the pane to
  // "last recorded" for the one tick the inspection lags the snapshot.
  $: inspectionCurrent =
    inspection?.stable_id === selectedWorkloadId &&
    inspection.status === "current" &&
    inspection.sample_seq + 1 >= snapshot.sample_seq &&
    collectionState === "live" &&
    !inspectionError;
  // Only a first load for a newly selected workload shows the loading notice.
  $: inspectionFirstLoad = inspectionLoading && inspection?.stable_id !== selectedWorkloadId;
  $: void refreshInspection(
    selectedWorkloadId,
    initialSample === null ? historyPointLimit : 360,
    snapshot.publication_seq,
    detailSubject === "process" && detailOpen,
  );
  $: selectedWorkload = selectedRow?.detail ?? null;
  $: selectedProcess = selectedWorkload?.kind === "process" ? selectedWorkload.process : null;
  $: selectedWorkloadIconKind = (selectedRow?.icon_kind ??
    "process") as import("./lib/process").ProcessIconKind;
  $: selectedWorkloadIcon =
    selectedRow?.kind === "group" && selectedRow.icon_source
      ? resolvedProcessIcon(processIcons, selectedRow.icon_source)
      : selectedProcess
        ? resolvedProcessIcon(processIcons, selectedProcess.exe || selectedProcess.name)
        : ({ origin: "fallback" } satisfies ResolvedProcessIcon);
  $: selectedWorkloadIconSrc = selectedWorkloadIcon.src;
  $: selectedWorkloadIconMatched = selectedWorkloadIcon.origin === "name_match";
  $: sourceLabel =
    snapshot.source === "batcave_runtime" ||
    snapshot.source === "tauri_runtime" ||
    snapshot.source === "tauri_sysinfo"
      ? "Native telemetry"
      : "Fixture demo";
  $: systemQuality = snapshot.system.quality ?? {};
  $: rankingNote = grouped
    ? rankingWindowNote
    : "CPU, I/O and network average available readings from the last five samples.";
  $: visibleProcessColumns = processColumns.map((column) => {
    const base = column.key === "memory" ? presentation.memoryLabel : (column.description ?? "");
    const smoothed = column.key === "cpu" || column.key === "io" || column.key === "network";
    return { ...column, description: smoothed ? `${base} ${rankingNote}` : base };
  });
  $: rankedSortOptions = sortOptions
    .filter((option) => grouped || option.value !== "attention")
    .map((option) =>
      option.value === "cpu" || option.value === "io" || option.value === "network"
        ? { ...option, description: `${option.description} ${rankingNote}` }
        : option,
    );
  $: memoryAccounting = snapshot.system.memory_accounting;
  $: blockedProcessCount =
    memoryAccounting?.denied_process_count ??
    snapshot.processes.filter((process) => process.access_state === "denied").length;
  $: adminStatus = privilegedCollectionLabel(snapshot.admin_mode, blockedProcessCount);
  $: diskReadRate = snapshot.system.disk_read_bps;
  $: diskWriteRate = snapshot.system.disk_write_bps;
  $: networkDownRate = snapshot.system.network_received_bps;
  $: networkUpRate = snapshot.system.network_transmitted_bps;
  $: diskTotalHistory = combineSeries(history.diskRead, history.diskWrite);
  $: networkTotalHistory = combineSeries(history.netRx, history.netTx);
  $: diskScaleMax = maxRate(diskTotalHistory, 1_000_000);
  $: networkScaleMax = maxRate(networkTotalHistory, 750_000);
  $: processReadRate = selectedProcess?.io_read_bps ?? 0;
  $: processWriteRate = selectedProcess?.io_write_bps ?? 0;
  $: void hydrateProcessIcons(
    activeView === "overview" ? overviewRows : activeView === "explore" ? processViewRows : [],
    activeView === "overview" ? iconProcesses : filteredProcesses,
    activeView === "overview" ? overviewPrimaryProcess : selectedProcess,
  );
  $: coreLoads = history.cores.flatMap((core, index) =>
    core.length > 0 ? [{ index, load: currentCoreLoad(core) }] : [],
  );
  $: corePeak = Math.max(...coreLoads.map((core) => core.load), 0);
  const collectionHysteresis = createCollectionHysteresis();
  let limitedLatched = false;
  let transportState: CollectionState = "starting";
  $: transportState =
    pollState === "starting"
      ? "starting"
      : pollState === "error"
        ? "stale"
        : isPaused
          ? "paused"
          : "live";
  $: telemetry = applyCollectionHysteresis(
    buildTelemetryPresentation(snapshot, transportState),
    limitedLatched,
  );
  $: collectionState = telemetry.state;
  $: limitationCount =
    uniqueWarningCount(snapshot.warnings) || snapshot.health.collector_warning_count;
  $: overviewStatus = buildOverviewStatus(
    snapshot,
    pollState === "starting" ? "starting" : collectionState,
    limitationCount,
    detailMode,
  );
  $: overviewRows = leadingOverviewRows(snapshot.overview_rows, detailMode, 5);
  $: overviewPrimaryContributor = buildOverviewContributor(
    snapshot,
    detailMode,
    collectionState,
    overviewRows[0] ?? null,
  );
  $: overviewPrimaryProcess =
    overviewPrimaryContributor.row?.kind === "process"
      ? overviewPrimaryContributor.row.detail.process
      : null;
  $: healthTone = telemetry.tone;
  $: healthLabel = telemetry.label;
  $: liveStatus = rankingUpdateAvailable
    ? `${healthLabel}. A new workload ranking is available.`
    : healthLabel;
  $: resourceSummaries = [
    {
      mode: "cpu",
      ariaLabel: "Open CPU logical core detail",
      label: "Machine CPU",
      value: metricValueLabel(snapshot.system.cpu_percent, systemQuality.cpu, formatPercent),
      supportingMetrics: [
        {
          label: "Busiest core",
          value: metricValueLabel(corePeak, logicalCpuMetricQuality(systemQuality), formatPercent),
        },
        {
          label: "Idle",
          value: metricValueLabel(
            100 - Math.round(snapshot.system.cpu_percent),
            systemQuality.cpu,
            formatPercent,
          ),
        },
      ],
      statusLabel: resourceQualityStatus(systemQuality.cpu, collectionState),
      shortStatusLabel: resourceQualityStatus(systemQuality.cpu, collectionState),
      max: 100,
      stroke: activeTheme.cpuStroke,
      fill: activeTheme.cpuFill,
    },
    {
      mode: "memory",
      ariaLabel: "Open memory detail",
      label: "Memory",
      value: metricValueLabel(memoryPercent, systemQuality.memory, formatPercent),
      supportingMetrics: [
        {
          label: "Used",
          value: metricValueLabel(
            snapshot.system.memory_used_bytes,
            systemQuality.memory,
            formatBytes,
          ),
        },
        {
          label: "Total",
          value: metricValueLabel(
            snapshot.system.memory_total_bytes,
            systemQuality.memory,
            formatBytes,
          ),
        },
      ],
      statusLabel: resourceQualityStatus(systemQuality.memory, collectionState),
      shortStatusLabel: resourceQualityStatus(systemQuality.memory, collectionState),
      max: 100,
      stroke: activeTheme.memoryStroke,
      fill: activeTheme.memoryFill,
    },
    {
      mode: "disk",
      ariaLabel: "Open disk throughput detail",
      label: "Disk",
      value: metricValueLabel(diskReadRate + diskWriteRate, systemQuality.disk, formatRate),
      supportingMetrics: [
        { label: "Read", value: metricValueLabel(diskReadRate, systemQuality.disk, formatRate) },
        { label: "Write", value: metricValueLabel(diskWriteRate, systemQuality.disk, formatRate) },
      ],
      statusLabel: resourceQualityStatus(systemQuality.disk, collectionState),
      shortStatusLabel: resourceQualityStatus(systemQuality.disk, collectionState),
      max: diskScaleMax,
      stroke: activeTheme.diskWriteStroke,
      fill: activeTheme.diskWriteFill,
    },
    {
      mode: "network",
      ariaLabel: "Open network throughput detail",
      label: "Network",
      value: metricValueLabel(networkDownRate + networkUpRate, systemQuality.network, formatRate),
      supportingMetrics: [
        {
          label: "Down",
          value: metricValueLabel(networkDownRate, systemQuality.network, formatRate),
        },
        { label: "Up", value: metricValueLabel(networkUpRate, systemQuality.network, formatRate) },
      ],
      statusLabel: resourceQualityStatus(systemQuality.network, collectionState),
      shortStatusLabel: resourceQualityStatus(systemQuality.network, collectionState),
      max: networkScaleMax,
      stroke: activeTheme.networkDownStroke,
      fill: activeTheme.networkDownFill,
    },
  ];

  onMount(() => {
    if (hasTauriRuntime()) {
      void invoke<MachineInfo>("get_machine_info")
        .then((info) => (machine = info))
        .catch(() => (machine = null));
    }
    let stopPolling: (() => void) | undefined;
    const systemThemeQuery = window.matchMedia("(prefers-color-scheme: light)");
    const savedTheme = window.localStorage.getItem(themeStorageKey);
    const savedHistoryPointLimit = Number(window.localStorage.getItem(historyStorageKey));

    systemThemeMode = systemThemeQuery.matches ? "light" : "dark";

    const savedThemePreference = parseThemePreference(savedTheme);
    if (savedThemePreference) {
      themePreference = savedThemePreference;
    } else if (savedTheme !== null) {
      window.localStorage.removeItem(themeStorageKey);
    }

    if (isHistoryPointLimit(savedHistoryPointLimit)) {
      historyPointLimit = savedHistoryPointLimit;
    } else if (window.localStorage.getItem(historyStorageKey) !== null) {
      window.localStorage.removeItem(historyStorageKey);
    }

    if (runtimeMode() === "fixture") {
      if (accessibilityFixtureState) {
        fixtureTick = 8;
        const next = makeFixtureSnapshot(
          fixtureTick,
          currentRuntimeQuery(),
          accessibilityFixtureState === "group" || accessibilityFixtureState === "diagnostics"
            ? "windows"
            : browserFixturePlatform,
          "compact",
        );
        prepareAccessibilityFixture(next, accessibilityFixtureState);
        ingest(next);
        applyAccessibilityFixtureSelection(next, accessibilityFixtureState);
        if (accessibilityFixtureState === "exited") {
          const exited = structuredClone(next);
          exited.publication_seq += 1;
          exited.sample_seq += 1;
          exited.sampled_at_ms = (exited.sampled_at_ms ?? exited.published_at_ms) + 1000;
          exited.published_at_ms = exited.sampled_at_ms;
          exited.processes = [];
          exited.process_view_rows = [];
          exited.overview_rows = [];
          ingest(exited);
        }
        activeView = ["process", "group", "compact", "exited"].includes(accessibilityFixtureState)
          ? "explore"
          : "overview";
      } else {
        ingest(
          makeFixtureSnapshot(
            fixtureTick,
            currentRuntimeQuery(),
            browserFixturePlatform,
            accessibilityFixtureState ? "compact" : "dense",
          ),
        );
      }
    } else if (runtimeMode() === "unavailable") {
      lastError = "BatCave telemetry requires the native desktop runtime.";
      pollState = "error";
      ingest(makeEmptySnapshot(lastError));
    }

    if (!accessibilityFixtureState) {
      stopPolling = startRuntimePolling({
        initialDelayMs: 120,
        intervalMs: () => pollIntervalMs,
        poll: async () => {
          if (shouldPollRuntime(isPaused, hasTauriRuntime())) {
            const next = await readSnapshot();
            await backfillHistoryGap(next);
            ingest(next);
          }
        },
        scheduler: {
          setTimeout: (callback, delayMs) => window.setTimeout(callback, delayMs),
          clearTimeout: (timeoutId) => window.clearTimeout(timeoutId),
          setInterval: (callback, intervalMs) => window.setInterval(callback, intervalMs),
          clearInterval: (intervalId) => window.clearInterval(intervalId),
        },
        visibility: documentVisibility(),
      });
    }

    const handleSystemThemeChange = (event: MediaQueryListEvent) => {
      systemThemeMode = event.matches ? "light" : "dark";
    };

    systemThemeQuery.addEventListener("change", handleSystemThemeChange);

    return () => {
      viewNavigationRevision += 1;
      viewNavigationPending = false;
      systemThemeQuery.removeEventListener("change", handleSystemThemeChange);
      stopPolling?.();
      inspectionGate.clear();
      if (searchDebounceId !== undefined) {
        window.clearTimeout(searchDebounceId);
      }
      if (detailFocusFrame !== undefined) {
        window.cancelAnimationFrame(detailFocusFrame);
      }
    };
  });

  async function readSnapshot(): Promise<RuntimeSnapshot> {
    const mode = runtimeMode();
    if (mode === "fixture") {
      fixtureTick += 1;
      pollState = "fixture";
      lastError = "";
      protocolMismatch = null;
      return makeFixtureSnapshot(
        fixtureTick,
        currentRuntimeQuery(),
        browserFixturePlatform,
        accessibilityFixtureState ? "compact" : "dense",
      );
    }
    if (mode === "unavailable") {
      const message = "BatCave telemetry requires the native desktop runtime.";
      pollState = "error";
      lastError = message;
      return makeEmptySnapshot(message);
    }

    const next = await readNativeSnapshot(invoke, {
      currentSnapshot: snapshot,
      emptySnapshot: makeEmptySnapshot,
      hasNativeSnapshot,
    });
    pollState = next.ok ? "native" : "error";
    lastError = next.error;
    if (next.mismatch) {
      enterProtocolMismatch(next.mismatch, next.snapshot);
    } else if (next.ok) {
      protocolMismatch = null;
    }
    hasNativeSnapshot = next.ok || hasNativeSnapshot;
    return next.snapshot;
  }

  function hasTauriRuntime(): boolean {
    return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
  }

  function prepareAccessibilityFixture(
    next: RuntimeSnapshot,
    state: AccessibilityFixtureState,
  ): void {
    pollState = state === "stale" ? "error" : "fixture";
    lastError = state === "stale" ? "Fixture collector stopped after the last trusted sample." : "";

    if (state === "degraded") {
      next.health.degraded = true;
      next.health.app_cpu_percent = 3.2;
      next.health.status_summary = "Fixture app resource budget is exceeded.";
    }

    if (state === "diagnostics") {
      next.environment.process_elevation = "standard";
      next.admin_mode = {
        state: "active",
        source: "collector_service",
        detail: null,
        last_success_at_ms: next.sampled_at_ms,
        collector_service: {
          state: "active",
          release_identity: { ...next.environment.release_identity },
          service_version: next.environment.release_identity.app_version,
          negotiated_protocol_version: 3,
          minimum_desktop_version: null,
          instance_id: "accessibility-fixture-service",
          last_connected_at_ms: next.published_at_ms,
          detail: null,
        },
      };
    }

    seedAccessibilityProcessIcon(next);
  }

  function seedAccessibilityProcessIcon(next: RuntimeSnapshot): void {
    const donor = next.overview_rows
      .flatMap((row) => (row.kind === "process" ? [row.detail.process] : []))
      .find((process) => processIconFamily(process.name) === "fixtureworker");
    if (donor) nativeProcessIcons = { [processIconKey(donor)]: fixtureProcessIcon };
  }

  function applyAccessibilityFixtureSelection(
    next: RuntimeSnapshot,
    state: AccessibilityFixtureState,
  ): void {
    settingsOpen = state === "settings";
    diagnosticsOpen = state === "diagnostics";
    detailOpen = false;

    if (state === "process" || state === "compact" || state === "exited") {
      const processRow = next.process_view_rows.find(
        (row) =>
          row.kind === "process" &&
          !row.is_grouped &&
          processIconFamily(row.detail.process.name) === "fixtureworker" &&
          !nativeProcessIcons[processIconKey(row.detail.process)],
      );
      if (processRow) {
        selectedWorkloadId = processViewRowKey(processRow);
        detailSubject = "process";
        detailOpen = true;
      }
      return;
    }

    if (state === "group") {
      const groupRow = next.process_view_rows.find((row) => row.kind === "group");
      if (groupRow) {
        selectedWorkloadId = processViewRowKey(groupRow);
        detailSubject = "process";
        detailOpen = true;
      }
      return;
    }

    selectedWorkloadId = "";
    detailSubject = "system";
  }

  function runtimeMode() {
    return runtimeSurfaceMode(hasTauriRuntime(), import.meta.env.DEV);
  }

  function isHistoryPointLimit(value: number): value is HistoryPointLimit {
    return historyPointOptions.some((option) => option === value);
  }

  function setTheme(preference: ThemePreference): void {
    themePreference = preference;
    const serialized = serializeThemePreference(preference);
    if (runtimeMode() === "native" && runtimeMutationAllowed(protocolMismatch)) {
      persistUiPreferences(preference, historyPointLimit);
    } else {
      window.localStorage.setItem(themeStorageKey, serialized);
    }
  }

  function setThemeFamily(family: ThemeFamily): void {
    setTheme({ ...themePreference, family });
  }

  function setThemeMode(mode: ThemeModePreference): void {
    setTheme({ ...themePreference, mode });
  }

  function setHistoryPointLimit(limit: number): void {
    if (!isHistoryPointLimit(limit)) {
      return;
    }

    historyPointLimit = limit;
    if (runtimeMode() === "native" && runtimeMutationAllowed(protocolMismatch)) {
      persistUiPreferences(themePreference, limit);
    } else {
      window.localStorage.setItem(historyStorageKey, String(limit));
    }
  }

  function persistUiPreferences(preference: ThemePreference, limit: HistoryPointLimit): void {
    const serializedTheme = serializeThemePreference(preference);
    window.localStorage.setItem(themeStorageKey, serializedTheme);
    window.localStorage.setItem(historyStorageKey, String(limit));
    const save = uiPreferencePersistence.begin({
      theme: serializedTheme,
      history_point_limit: limit,
    });
    void (async () => {
      try {
        const next = await setRuntimeUiPreferences(invoke, {
          theme: serializedTheme,
          history_point_limit: limit,
        });
        if (!uiPreferencePersistence.isLatest(save)) return;
        applyNativeSnapshot(next);
        if (uiPreferencePersistence.isLatestDurable(save, next)) {
          clearMigratedUiPreferences(next, save.preferences);
        }
      } catch (error) {
        if (uiPreferencePersistence.isLatest(save)) {
          commandErrorSurface = "settings";
          commandError = runtimeCommandError(error, "Unable to save interface preferences.");
        }
      }
    })();
  }

  function clearMigratedUiPreferences(
    next: RuntimeSnapshot,
    expected = next.settings.ui_preferences,
  ): void {
    if (
      !expected ||
      window.localStorage.getItem(themeStorageKey) !== expected.theme ||
      Number(window.localStorage.getItem(historyStorageKey)) !== expected.history_point_limit
    ) {
      return;
    }
    const settingsPersistence = next.persistence?.components.find(
      (component) => component.owner === "current_user" && component.kind === "settings",
    );
    if (
      settingsPersistence?.state === "healthy" &&
      settingsPersistence.durability === "durable" &&
      settingsPersistence.active_failure === null
    ) {
      window.localStorage.removeItem(themeStorageKey);
      window.localStorage.removeItem(historyStorageKey);
    }
  }

  async function setPaused(nextPaused: boolean): Promise<void> {
    if (!runtimeMutationAllowed(protocolMismatch)) return;
    if (runtimeMode() === "unavailable") {
      commandError = "BatCave telemetry requires the native desktop runtime.";
      return;
    }
    const previousPaused = isPaused;
    isPaused = nextPaused;
    if (runtimeMode() === "fixture") {
      return;
    }

    try {
      const next = await setRuntimePaused(invoke, nextPaused);
      applyNativeSnapshot(next);
    } catch (error) {
      isPaused = previousPaused;
      commandErrorSurface = "global";
      commandError = runtimeCommandError(error, "Unable to change runtime pause state.");
    }
  }

  async function refreshNow(): Promise<void> {
    const mode = runtimeMode();
    if (mode === "fixture") {
      fixtureTick += 1;
      ingest(
        makeFixtureSnapshot(
          fixtureTick,
          currentRuntimeQuery(),
          browserFixturePlatform,
          accessibilityFixtureState ? "compact" : "dense",
        ),
      );
      applyPendingRanking();
      return;
    }
    if (mode === "unavailable") {
      commandError = "BatCave telemetry requires the native desktop runtime.";
      return;
    }

    try {
      const next = await refreshRuntime(invoke);
      applyNativeSnapshot(next);
      applyPendingRanking();
    } catch (error) {
      commandErrorSurface = "global";
      commandError = runtimeCommandError(error, "Unable to refresh runtime.");
    }
  }

  async function setPollInterval(interval: number): Promise<void> {
    if (!runtimeMutationAllowed(protocolMismatch)) return;
    pollIntervalMs = interval as (typeof pollIntervals)[number];
    if (runtimeMode() !== "native") return;

    const requestSeq = (runtimeCadenceRequestSeq += 1);
    pendingCadenceRequestSeq = requestSeq;
    try {
      const next = await setRuntimeSampleInterval(invoke, interval);
      acceptedRuntimeControls.observe(next);
      if (requestSeq !== runtimeCadenceRequestSeq) return;
      pendingCadenceRequestSeq = 0;
      applyNativeSnapshot(next);
    } catch (error) {
      if (requestSeq !== runtimeCadenceRequestSeq) return;
      pendingCadenceRequestSeq = 0;
      const acceptedInterval = acceptedRuntimeControls.acceptedSampleIntervalMs();
      if (pollIntervals.includes(acceptedInterval as (typeof pollIntervals)[number])) {
        pollIntervalMs = acceptedInterval as (typeof pollIntervals)[number];
      }
      commandErrorSurface = "settings";
      commandError = runtimeCommandError(error, "Unable to change sampling cadence.");
    }
  }

  async function checkForStableUpdate(): Promise<void> {
    await stableUpdateController.check(snapshot.environment.install_kind, applyStableUpdateState);
  }

  async function installStableUpdate(): Promise<void> {
    await stableUpdateController.install(applyStableUpdateState);
  }

  function applyStableUpdateState(state: StableUpdateState): void {
    updateStatus = state.status;
    updateMessage = state.message;
  }

  function setSortKey(key: SortKey): void {
    sortKey = key;
    sortDirection = defaultSortDirection(key);
    page = 0;
    flushRuntimeQuery();
  }

  function toggleSortKey(key: SortKey): void {
    if (displaySort === key) {
      sortKey = key;
      sortDirection = nextSortDirection(sortDirection);
    } else {
      sortKey = key;
      sortDirection = defaultSortDirection(key);
    }

    page = 0;
    flushRuntimeQuery();
  }

  function toggleSortDirection(): void {
    sortDirection = nextSortDirection(sortDirection);
    page = 0;
    flushRuntimeQuery();
  }

  function setSearchText(value: string): void {
    searchText = value;
    page = 0;
    if (searchDebounceId !== undefined) {
      window.clearTimeout(searchDebounceId);
    }
    searchDebounceId = window.setTimeout(() => {
      searchDebounceId = undefined;
      void syncRuntimeQuery();
    }, 200);
  }

  function setFocusMode(mode: FocusMode): void {
    focusMode = mode;
    page = 0;
    flushRuntimeQuery();
  }

  function flushRuntimeQuery(): void {
    if (searchDebounceId !== undefined) {
      window.clearTimeout(searchDebounceId);
      searchDebounceId = undefined;
    }
    void syncRuntimeQuery();
  }

  function currentRuntimeQuery(): RuntimeQuery {
    return {
      ...makeDefaultRuntimeQuery(),
      filter_text: searchText,
      focus_mode: focusMode,
      sort_column: sortColumnForKey(sortKey),
      sort_direction: sortDirection,
    };
  }

  async function syncRuntimeQuery(
    query: RuntimeQuery = currentRuntimeQuery(),
    intent: RuntimeQueryWriteIntent = "user_mutation",
    onApplied?: () => void,
  ): Promise<void> {
    if (!runtimeMutationAllowed(protocolMismatch)) return;

    const mode = runtimeMode();
    if (mode === "fixture") {
      runtimeQueryRequestSeq += 1;
      ingest(
        makeFixtureSnapshot(
          fixtureTick,
          query,
          browserFixturePlatform,
          accessibilityFixtureState ? "compact" : "dense",
        ),
      );
      onApplied?.();
      applyPendingRanking();
      return;
    }
    if (mode === "unavailable") return;

    const requestSeq = (runtimeQueryRequestSeq += 1);
    try {
      const next = await setRuntimeProcessQuery(invoke, query, intent);
      acceptedRuntimeControls.observe(next);
      if (requestSeq !== runtimeQueryRequestSeq) {
        return;
      }
      onApplied?.();
      applyNativeSnapshot(next);
      applyPendingRanking();
    } catch (error) {
      if (requestSeq !== runtimeQueryRequestSeq) {
        return;
      }
      restoreRuntimeQueryControls(acceptedRuntimeControls.acceptedQuery());
      commandErrorSurface = "workload";
      commandError = runtimeCommandError(error, "Unable to update runtime query.");
    }
  }

  function restoreRuntimeQueryControls(query: RuntimeQuery): void {
    searchText = query.filter_text;
    focusMode = query.focus_mode;
    sortKey = sortKeyForColumn(query.sort_column);
    sortDirection = query.sort_direction;
    updateProcessRows(snapshot.process_view_rows, true);
  }

  function runtimeCommandError(error: unknown, fallback: string): string {
    if (error instanceof ProtocolMismatchError) {
      enterProtocolMismatch(error.mismatch, makeEmptySnapshot(error.mismatch.message));
    }
    return commandErrorMessage(error, fallback);
  }

  function enterProtocolMismatch(
    mismatch: ProtocolMismatchView,
    emptySnapshot: RuntimeSnapshot,
  ): void {
    protocolMismatch = mismatch;
    snapshot = emptySnapshot;
    selectedWorkloadId = "";
    hasAutoSelectedWorkload = false;
    resetHistory();
    inspection = null;
    inspectionGate.clear();
    resourceSummaries = [];
    ranking = advanceProcessRanking([], [], false);
    matchedWorkloadCount = 0;
    runtimeQueryRequestSeq += 1;
    if (searchDebounceId !== undefined) {
      window.clearTimeout(searchDebounceId);
      searchDebounceId = undefined;
    }
  }

  function applyNativeSnapshot(next: RuntimeSnapshot): void {
    pollState = "native";
    lastError = "";
    commandError = "";
    commandErrorSurface = "global";
    protocolMismatch = null;
    copyStatus = "";
    hasNativeSnapshot = true;
    ingest(next);
  }

  function ingest(next: RuntimeSnapshot): void {
    if (!shouldApplyRuntimePublication(snapshot, next)) {
      return;
    }

    acceptedRuntimeControls.observe(next);
    const previous = snapshot;
    hydrateRuntimeControls(next);
    const hasNewSample = hasNewRuntimeSample(previous, next);
    isPaused = next.settings.paused;
    if (
      pendingCadenceRequestSeq === 0 &&
      pollIntervals.includes(next.settings.sample_interval_ms as (typeof pollIntervals)[number])
    ) {
      pollIntervalMs = next.settings.sample_interval_ms as (typeof pollIntervals)[number];
    }
    if (runtimeMode() === "fixture") fixtureInspection.observe(next);
    snapshot = next;
    updateProcessRows(next.process_view_rows);
    observeAcceptedRuntimePublication(previous, next, observeDesktopPublication);
    if (!selectedWorkloadId && !hasAutoSelectedWorkload) {
      const firstWorkload = next.process_view_rows.find(
        (row) => row.kind === "group" || !row.is_grouped,
      );
      if (firstWorkload) {
        selectedWorkloadId = processViewRowKey(firstWorkload);
        hasAutoSelectedWorkload = true;
        detailSubject = "process";
      }
    }

    if (!hasNewSample) {
      return;
    }

    limitedLatched = collectionHysteresis(
      isCollectionLimited(
        buildTelemetryPresentation(
          next,
          pollState === "error" ? "stale" : next.settings.paused ? "paused" : "live",
        ),
      ),
    );

    samples = retainSamples(samples, [next]);
    lastHistorySampleSeq = next.sample_seq;
  }

  async function backfillHistoryGap(next: RuntimeSnapshot): Promise<void> {
    if (runtimeMode() !== "native") return;
    const revision = historyRevision;
    const last = lastHistorySampleSeq;
    if (next.sample_seq <= last + 1) return;
    try {
      const points = await readSystemHistory(invoke, last);
      if (revision !== historyRevision) return;
      const retained = historyGapPoints(points, lastHistorySampleSeq, next.sample_seq);
      if (!retained.length) return;
      samples = retainSamples(samples, retained);
      lastHistorySampleSeq = Math.max(
        lastHistorySampleSeq,
        retained[retained.length - 1].sample_seq,
      );
    } catch {
      // Backfill is best-effort; the live snapshot still appends on its own.
    }
  }

  function hydrateRuntimeControls(next: RuntimeSnapshot): void {
    if (
      next.source === "fixture" ||
      hasHydratedRuntimeSettings ||
      (!hasNativeSnapshot && pollState === "error")
    ) {
      return;
    }

    const useAttentionByDefault =
      next.settings.query.focus_mode === "all" &&
      !next.settings.query.filter_text.trim() &&
      hasHighResourceUtilization(next) &&
      next.processes.some(processNeedsAttention);
    const focusHydration = planAutomaticRuntimeFocusHydration(next, useAttentionByDefault);
    searchText = next.settings.query.filter_text;
    sortKey = sortKeyForColumn(next.settings.query.sort_column);
    sortDirection = next.settings.query.sort_direction;
    focusMode = focusHydration.visible;
    isPaused = next.settings.paused;
    const pendingTheme = parseThemePreference(window.localStorage.getItem(themeStorageKey));
    const pendingHistory = Number(window.localStorage.getItem(historyStorageKey));
    const hasPendingUiMigration = pendingTheme !== null || isHistoryPointLimit(pendingHistory);
    let shouldPersistUiPreferences = false;
    if (hasPendingUiMigration) {
      if (pendingTheme !== null) themePreference = pendingTheme;
      if (isHistoryPointLimit(pendingHistory)) historyPointLimit = pendingHistory;
      shouldPersistUiPreferences = true;
    } else if (
      next.settings.ui_preferences &&
      parseThemePreference(next.settings.ui_preferences.theme) &&
      isHistoryPointLimit(next.settings.ui_preferences.history_point_limit)
    ) {
      themePreference =
        parseThemePreference(next.settings.ui_preferences.theme) ?? defaultThemePreference;
      historyPointLimit = next.settings.ui_preferences.history_point_limit;
      clearMigratedUiPreferences(next);
    } else {
      shouldPersistUiPreferences = true;
    }
    hasHydratedRuntimeSettings = true;
    dispatchAutomaticRuntimeHydration(
      next,
      {
        persistUiPreferences: shouldPersistUiPreferences,
        syncRuntimeQuery: focusHydration.requiresSync,
      },
      {
        persistUiPreferences: () =>
          window.setTimeout(() => persistUiPreferences(themePreference, historyPointLimit), 0),
        syncRuntimeQuery: () =>
          void syncRuntimeQuery(
            { ...currentRuntimeQuery(), focus_mode: focusHydration.desired },
            "runtime_only",
            () => {
              focusMode = focusHydration.desired;
            },
          ),
      },
    );
  }

  function hasHighResourceUtilization(next: RuntimeSnapshot): boolean {
    return (
      next.system.cpu_percent >= 75 ||
      percentage(next.system.memory_used_bytes, next.system.memory_total_bytes) >= 85
    );
  }

  async function processesAt(sampleSeq: number): Promise<ProcessAtSample[]> {
    return runtimeMode() === "native"
      ? invoke<ProcessAtSample[]>("get_processes_at_sample", { sampleSeq })
      : fixtureInspection.processesAt(sampleSeq);
  }

  function selectProcess(
    selection: string,
    sample: number | null = null,
    parent: WorkloadInspection | null = null,
  ): void {
    if (activeView !== "history") activateView("explore");
    initialSample = sample;
    const returning = returnGroup?.stable_id === selection ? returnGroup : null;
    returnGroup = parent;
    const changedSelection = selectedWorkloadId !== selection;
    selectedWorkloadId = selection;
    detailSubject = "process";
    copyStatus = "";
    openDetail();
    if (changedSelection) {
      inspection = returning;
      inspectionError = "";
      inspectionGate.clear();
    }
  }

  async function hydrateProcessIcons(
    rows: RuntimeSnapshot["process_view_rows"],
    processes: ProcessSample[],
    selected: ProcessSample | null,
  ): Promise<void> {
    if (!hasNativeSnapshot) {
      return;
    }

    const visibleRowProcesses = rows.flatMap((row) => {
      if (row.kind === "group") {
        const iconProcess = row.icon_source
          ? processes.find((process) => process.exe === row.icon_source)
          : undefined;
        return iconProcess ? [iconProcess] : [];
      }
      return !row.is_grouped ? [row.detail.process] : [];
    });
    const iconCandidates = uniqueIconCandidates(
      selected ? [selected, ...visibleRowProcesses] : visibleRowProcesses,
    ).slice(0, 120);
    const pending = iconCandidates.filter((process) => {
      const key = processIconKey(process);
      if (!process.exe || nativeProcessIcons[key] || requestedProcessIcons.has(key)) {
        return false;
      }
      requestedProcessIcons.add(key);
      return true;
    });
    if (!pending.length) return;

    let iconError = "";
    const icons = await getRuntimeProcessIcons(
      invoke,
      pending.map((process) => process.exe),
      (message) => (iconError = message),
    );
    for (const process of pending) {
      const key = processIconKey(process);
      const icon = icons[process.exe];
      if (icon) {
        nativeProcessIcons = { ...nativeProcessIcons, [key]: icon };
      } else if (iconError === "process_icon_untrusted_exe") {
        requestedProcessIcons.delete(key);
      }
    }
    const cached = Object.entries(nativeProcessIcons);
    if (cached.length > 256) {
      nativeProcessIcons = Object.fromEntries(cached.slice(-256));
    }
    requestedProcessIcons = new Set(iconCandidates.map(processIconKey));
  }

  function uniqueIconCandidates(processes: ProcessSample[]): ProcessSample[] {
    const seen = new Set<string>();
    return processes.filter((process) => {
      const key = processIconKey(process);
      if (seen.has(key)) {
        return false;
      }

      seen.add(key);
      return true;
    });
  }

  function showSystemDetail(): void {
    if (activeView !== "history") activateView("explore");
    detailSubject = "system";
    selectedWorkloadId = "";
    returnGroup = null;
    openDetail();
  }

  function focusCurrentDetailControl(): void {
    const candidates =
      detailSubject === "process" && selectedWorkloadId
        ? document.querySelectorAll<HTMLElement>("[data-workload-id]")
        : document.querySelectorAll<HTMLElement>("[data-resource-mode]");
    const target = [...candidates].find((candidate) => {
      const matchesIdentity =
        detailSubject === "process" && selectedWorkloadId
          ? candidate.dataset.workloadId === selectedWorkloadId
          : candidate.dataset.resourceMode === detailMode;
      return matchesIdentity && candidate.getClientRects().length > 0;
    });
    target?.focus({ preventScroll: true });
    if (!target) {
      document
        .querySelector<HTMLElement>(`[data-view="${activeView}"]`)
        ?.focus({ preventScroll: true });
    }
  }

  function activateView(view: AppView, destination: "view" | "search" = "view"): void {
    if (activeView === view && destination === "view" && !viewNavigationPending) return;
    const revision = ++viewNavigationRevision;
    activeView = view;
    viewNavigationPending = true;
    void tick().then(() => {
      if (revision !== viewNavigationRevision || activeView !== view) return;
      viewNavigationPending = false;
      // Compact views share the document scroller. A removed Overview can leave
      // Explore below its retained offset, with only the shell background visible.
      window.scrollTo(0, 0);
      if (detailOpen || settingsOpen || diagnosticsOpen) return;
      if (destination === "search") {
        const search = document.querySelector<HTMLInputElement>("#process-search");
        search?.focus({ preventScroll: true });
        search?.select();
      } else {
        document.querySelector<HTMLElement>(`.${view}-view`)?.focus({ preventScroll: true });
      }
    });
  }

  function navigateTo(view: AppView): void {
    activateView(view);
    if (view !== "explore") {
      setQueueInteraction(false);
      detailOpen = false;
      initialSample = null;
    }
  }

  function openDetail(): void {
    if (detailFocusFrame !== undefined) {
      window.cancelAnimationFrame(detailFocusFrame);
      detailFocusFrame = undefined;
    }
    if (!detailOpen) {
      detailOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    detailOpen = true;
  }

  function closeDetail(): void {
    detailOpen = false;
    initialSample = null;
    returnGroup = inspection = null;
    if (detailFocusFrame !== undefined) window.cancelAnimationFrame(detailFocusFrame);
    detailFocusFrame = window.requestAnimationFrame(() => {
      detailFocusFrame = undefined;
      const opener = detailOpener;
      detailOpener = null;
      if (opener?.isConnected && opener.tabIndex >= 0 && opener.getClientRects().length > 0) {
        opener.focus({ preventScroll: true });
      } else {
        focusCurrentDetailControl();
      }
    });
  }

  function handleAppKeydown(event: KeyboardEvent): void {
    const target = event.target;
    if (
      event.key === "Enter" &&
      target instanceof HTMLInputElement &&
      target.id === "process-search"
    ) {
      flushRuntimeQuery();
      return;
    }

    const navigable =
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      !settingsOpen &&
      !diagnosticsOpen &&
      !detailOpen &&
      !(target instanceof HTMLInputElement) &&
      !(target instanceof HTMLTextAreaElement) &&
      !(target instanceof HTMLSelectElement) &&
      !(target instanceof HTMLElement && target.isContentEditable);

    if (!navigable) return;
    if (event.key === "1" || event.key === "2" || event.key === "3") {
      event.preventDefault();
      navigateTo(event.key === "1" ? "overview" : event.key === "2" ? "explore" : "history");
    } else if (event.key === "/") {
      event.preventDefault();
      activateView("explore", "search");
    }
  }

  function changePage(next: number): void {
    page = next;
    updateProcessRows(snapshot.process_view_rows, true);
    document.querySelector(".attention-table-wrap, .mobile-process-list")?.scrollTo(0, 0);
  }

  function updateProcessRows(incoming: ProcessViewRow[], refreshOrder = false): void {
    if (!grouped) incoming = individualRows(incoming, sortKey, sortDirection, searchText);
    matchedWorkloadCount = countWorkloadRows(incoming);
    const held =
      !refreshOrder && shouldHoldProcessOrder({ view: activeView, interacting: queueInteracting });
    const lastPage = Math.max(0, Math.ceil(matchedWorkloadCount / pageSize) - 1);
    page = Math.min(page, lastPage);
    ranking = advanceProcessRanking(ranking.rows, incoming, held, pageSize, page * pageSize);
  }

  function applyPendingRanking(): void {
    if (!ranking.updateAvailable) return;
    updateProcessRows(snapshot.process_view_rows, true);
  }

  function setQueueInteraction(active: boolean): void {
    queueInteracting = active;
    if (!active) applyPendingRanking();
  }

  function resetHistory(): void {
    historyRevision += 1;
    samples = [];
    // Keep tracking the newest accepted sample so the next poll does not
    // backfill points the user just cleared.
    lastHistorySampleSeq = snapshot.sample_seq;
  }

  async function refreshInspection(
    stableId: string,
    pointLimit: HistoryPointLimit,
    publication: number,
    visible: boolean,
  ): Promise<void> {
    const ticket = inspectionGate.beginForVisiblePane(
      stableId,
      pointLimit,
      publication,
      visible && !!stableId && !protocolMismatch,
    );
    if (!stableId || protocolMismatch) {
      inspection = null;
      inspectionLoading = false;
      return;
    }
    if (!ticket) {
      inspectionLoading = false;
      return;
    }
    inspectionLoading = true;
    inspectionError = "";
    try {
      const result =
        runtimeMode() === "native"
          ? await getWorkloadInspection(invoke, stableId, pointLimit)
          : await Promise.resolve(fixtureInspection.read(stableId, pointLimit));
      if (!inspectionGate.accept(ticket, result)) return;
      inspection = refreshOpenInspection(inspection, result);
      inspectionLoading = false;
    } catch (error) {
      if (!inspectionGate.accept(ticket, { stable_id: stableId, publication_seq: publication }))
        return;
      inspectionLoading = false;
      const message = commandErrorMessage(error, "Unable to load this workload.");
      if (message !== "workload_inspection_publication_pending") inspectionError = message;
    }
  }

  function metricValueLabel(
    value: number,
    quality: MetricQualityInfo | undefined,
    formatter: (value: number) => string,
  ): string {
    const metric = metricPresentation(quality, collectionState, snapshot.sampled_at_ms !== null);
    return metric.canDisplay ? formatter(value) : metric.emptyLabel;
  }

  function resourceQualityStatus(
    quality: MetricQualityInfo | undefined,
    state: CollectionState,
  ): string {
    return metricPresentation(quality, state, snapshot.sampled_at_ms !== null).label;
  }

  function currentCoreLoad(points: number[]): number {
    return boundedPercent(points.at(-1) ?? 0);
  }

  function processNetworkLabel(process: ProcessSample): string {
    const quality = process.quality?.network;
    const rate = (process.network_received_bps ?? 0) + (process.network_transmitted_bps ?? 0);
    return displayProcessMetricValue(rate, quality, formatRate);
  }

  function processSummary(process: ProcessSample): string {
    return [
      "BatCave process snapshot",
      `Name: ${process.name}`,
      `PID: ${process.pid}`,
      `Parent PID: ${process.parent_pid ?? "—"}`,
      `Status: ${process.status}`,
      `CPU (one-core-equivalent): ${displayProcessMetricValue(process.cpu_percent, process.quality?.cpu, formatPercent)}`,
      `${presentation.memoryLabel}: ${residentMemoryValue(process, snapshot.environment.platform)}`,
      `${presentation.privateMemoryLabel}: ${privateMemoryValue(process, snapshot.environment.platform)}`,
      `Read/write I/O rate: ${displayProcessMetricValue(process.io_read_bps + process.io_write_bps, process.quality?.io, formatRate)}`,
      `Other I/O rate: ${displayProcessMetricValue(process.other_io_bps, process.quality?.other_io, formatOptionalRate)}`,
      `Network: ${processNetworkLabel(process)}`,
      `Access: ${accessLabel(process.access_state)}`,
      `Memory quality: ${metricQualityLabel(processMemoryQuality(process) as MetricQualityInfo | undefined, "Measured")}`,
      `Path: ${process.exe || "Path unavailable"}`,
      `Inspection publication seq: ${inspection?.publication_seq ?? "Unavailable"}`,
      `Sample seq: ${inspection?.catalog?.sample_seq ?? "Unavailable"}`,
      `Snapshot source: ${snapshot.source}`,
    ].join("\n");
  }

  function groupSummary(group: Extract<WorkloadDetail, { kind: "group" }>): string {
    return [
      "BatCave workload group snapshot",
      `Name: ${group.label}`,
      `Category: ${group.category}`,
      `Processes: ${group.process_count}`,
      `CPU (one-core-equivalent aggregate): ${displayGroupMetricValue(group.cpu_percent, group.quality.cpu, group.coverage.cpu, formatPercent)}`,
      `Memory: ${displayGroupMetricValue(group.memory_bytes, group.quality.memory, group.coverage.memory, formatBytes)}`,
      `Read/write I/O rate: ${displayGroupMetricValue(group.io_bps, group.quality.io, group.coverage.io, formatRate)}`,
      `Other I/O rate: ${displayGroupMetricValue(group.other_io_bps ?? 0, group.quality.other_io, group.coverage.other_io, formatRate)}`,
      `Network: ${displayGroupMetricValue(group.network_bps, group.quality.network, group.coverage.network, formatRate)}`,
      `Threads: ${displayGroupMetricValue(group.threads, group.quality.threads, group.coverage.threads, String)}`,
      `CPU coverage: ${group.coverage.cpu.available}/${group.coverage.cpu.total}`,
      `Memory coverage: ${group.coverage.memory.available}/${group.coverage.memory.total}`,
      `Read/write I/O coverage: ${group.coverage.io.available}/${group.coverage.io.total}`,
      `Other I/O coverage: ${group.coverage.other_io.available}/${group.coverage.other_io.total}`,
      `Network coverage: ${group.coverage.network.available}/${group.coverage.network.total}`,
      `Thread coverage: ${group.coverage.threads.available}/${group.coverage.threads.total}`,
      `Inspection publication seq: ${inspection?.publication_seq ?? "Unavailable"}`,
      `Sample seq: ${inspection?.catalog?.sample_seq ?? "Unavailable"}`,
      `Snapshot source: ${snapshot.source}`,
    ].join("\n");
  }

  function workloadSummary(workload: WorkloadDetail): string {
    return workload.kind === "group" ? groupSummary(workload) : processSummary(workload.process);
  }

  async function copySelectedWorkloadSummary(): Promise<void> {
    if (!selectedWorkload) {
      copyStatus = "No selected workload to copy.";
      return;
    }

    try {
      await navigator.clipboard.writeText(
        inspectionCurrent
          ? workloadSummary(selectedWorkload)
          : `Last recorded sample (${inspection?.catalog?.sampled_at_ms ? new Date(inspection.catalog.sampled_at_ms).toISOString() : "time unavailable"})\n${workloadSummary(selectedWorkload)}`,
      );
      copyStatus = "Workload summary copied.";
      commandError = "";
    } catch (error) {
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const textarea = document.createElement("textarea");
      textarea.value = inspectionCurrent
        ? workloadSummary(selectedWorkload)
        : `Last recorded sample (${inspection?.catalog?.sampled_at_ms ? new Date(inspection.catalog.sampled_at_ms).toISOString() : "time unavailable"})\n${workloadSummary(selectedWorkload)}`;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      let copied = false;
      try {
        document.body.append(textarea);
        textarea.select();
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      } finally {
        textarea.remove();
        active?.focus();
      }
      copyStatus = copied
        ? "Workload summary copied."
        : commandErrorMessage(error, "Unable to copy workload summary.");
      commandError = "";
    }
  }
</script>

<svelte:head>
  <title>BatCave Monitor</title>
</svelte:head>

<svelte:window onkeydown={handleAppKeydown} />

<AppShell theme={resolvedTheme} {accessibilityFixtureState}>
  <p class="visually-hidden" role="status" aria-live="polite" aria-atomic="true">{liveStatus}</p>
  {#if protocolMismatch}
    <section class="protocol-mismatch" role="alert" aria-live="assertive">
      <strong>Telemetry protocol mismatch</strong>
      <span>{protocolMismatch.message}</span>
      <small>
        Reader v{RUNTIME_PROTOCOL_VERSION} · writer {protocolMismatch.writerVersion ?? "unknown"} ·
        minimum reader
        {protocolMismatch.minimumReaderVersion ?? "unknown"}
      </small>
    </section>
  {/if}
  <AppHeader
    {activeView}
    {pollState}
    {healthLabel}
    {healthTone}
    onNavigate={navigateTo}
    onOpenSettings={() => (settingsOpen = true)}
    onOpenDiagnostics={() => (diagnosticsOpen = true)}
  />
  {#if commandError && commandErrorSurface === "global"}
    <p class="command-error global-command-error" role="alert">{commandError}</p>
  {/if}
  {#if activeView === "overview"}
    <Overview
      {machine}
      {visibleSamples}
      {pollIntervalMs}
      {snapshot}
      status={overviewStatus}
      resources={resourceSummaries}
      leadingRows={overviewRows}
      {processIcons}
      leadingValue={overviewPrimaryContributor.statusLabel}
      onSelectResource={(mode) => (detailMode = mode)}
      onInspectResource={showSystemDetail}
      onOpenDiagnostics={() => (diagnosticsOpen = true)}
      onSelectWorkload={selectProcess}
      onOpenExplore={() => activateView("explore")}
    />
  {:else if activeView === "history"}
    {#key historyRevision}
      <MachineHistory
        {samples}
        liveCollection={collectionState === "live"}
        {pollIntervalMs}
        {historyPointOptions}
        {historyPointLimit}
        onHistoryLimit={setHistoryPointLimit}
        {activeTheme}
        {processesAt}
        onInspect={selectProcess}
      />
    {/key}
  {:else}
    <main class="explore-view" aria-labelledby="explore-heading" tabindex="-1">
      <header class="explore-heading">
        <div>
          <h2 id="explore-heading">Workloads</h2>
          <p class="explore-count" role="status">{exploreCountLabel}</p>
        </div>
        <div class="browse-controls">
          <label class="group-toggle">
            <input
              type="checkbox"
              checked={grouped}
              onchange={() => {
                grouped = !grouped;
                changePage(0);
              }}
            />
            <span>Group processes</span>
          </label>
          {#if pages > 1}
            <div class="pager-controls">
              <button
                class="ui-btn-icon-sm"
                type="button"
                aria-label="Previous page"
                disabled={page === 0}
                onclick={() => changePage(page - 1)}
              >
                <CaretLeft size={14} weight="bold" aria-hidden="true" />
              </button>
              <span class="pager-status">{page + 1} / {pages}</span>
              <button
                class="ui-btn-icon-sm"
                type="button"
                aria-label="Next page"
                disabled={page + 1 >= pages}
                onclick={() => changePage(page + 1)}
              >
                <CaretRight size={14} weight="bold" aria-hidden="true" />
              </button>
            </div>
          {/if}
        </div>
      </header>
      <div class="explore-toolbar">
        <SearchInput
          id="process-search"
          value={searchText}
          onInput={setSearchText}
          ariaLabel="Search apps and processes"
          title="Search (/)"
          placeholder="Name, path or PID"
          shortcut="/"
          disabled={protocolMismatch !== null}
          extraClass="explore-search"
        />
        <ProcessCommandBar
          {focusMode}
          sortKey={displaySort}
          {sortDirection}
          commandError={commandErrorSurface === "workload" ? commandError : ""}
          {rankingUpdateAvailable}
          {focusOptions}
          sortOptions={rankedSortOptions}
          mutationsDisabled={protocolMismatch !== null}
          onFocus={setFocusMode}
          onSort={setSortKey}
          onToggleDirection={toggleSortDirection}
          onApplyRanking={applyPendingRanking}
        />
      </div>
      <section class="explore-workspace">
        <div class="explore-queue">
          <AttentionQueue
            processRows={processViewRows}
            selectedGroup={selectedGroupKey(snapshot.process_view_rows, selectedWorkloadId)}
            staleKeys={ranking.staleKeys}
            columns={visibleProcessColumns}
            {selectedWorkloadId}
            sortKey={displaySort}
            {sortDirection}
            {processIcons}
            {rankingUpdateAvailable}
            platform={snapshot.environment.platform}
            onSelect={selectProcess}
            onToggleSort={toggleSortKey}
            onInteractionChange={setQueueInteraction}
          />
        </div>
      </section>
    </main>
  {/if}

  {#if detailOpen}
    <DetailPane
      subject={detailSubject}
      telemetryStatus={telemetry}
      onClose={closeDetail}
      onShowSystem={showSystemDetail}
      {initialSample}
      onInspectMember={(id) => selectProcess(id, null, inspection)}
      onBackToGroup={returnGroup ? () => returnGroup && selectProcess(returnGroup.stable_id) : null}
      {selectedWorkload}
      {selectedWorkloadIconKind}
      {selectedWorkloadIconSrc}
      {selectedWorkloadIconMatched}
      {inspection}
      inspectionLoading={inspectionFirstLoad}
      {inspectionError}
      {inspectionCurrent}
      {processReadRate}
      {processWriteRate}
      selectedSystemTool={selectedWorkloadIcon.systemTool ?? false}
      {copyStatus}
      {activeTheme}
      {presentation}
      onCopy={() => void copySelectedWorkloadSummary()}
      {detailMode}
      {snapshot}
      points={activeView === "history" ? samples : visibleSamples}
      {pollIntervalMs}
    />
  {/if}

  <DiagnosticsDrawer
    {snapshot}
    {sourceLabel}
    {systemQuality}
    {pollState}
    {lastError}
    {adminStatus}
    open={diagnosticsOpen}
    onEnableFedoraNetwork={
      checkNetworkSetup && networkSetupAvailable ? () => enableFedoraNetwork(invoke) : null
    }
    onClose={() => (diagnosticsOpen = false)}
  />

  <SettingsDrawer
    open={settingsOpen}
    {themeFamilyOptions}
    {themeModeOptions}
    {themePreference}
    {pollIntervals}
    {pollIntervalMs}
    {historyPointOptions}
    {historyPointLimit}
    {isPaused}
    commandError={commandErrorSurface === "settings" ? commandError : ""}
    adminAvailable={snapshot.environment.admin_mode_available}
    runtimeMutationsDisabled={protocolMismatch !== null}
    processStatus={processElevationLabel(snapshot.environment)}
    {adminStatus}
    adminNote={privilegedCollectionNote(snapshot.admin_mode)}
    dataDirectory={snapshot.environment.data_directory}
    {presentation}
    onClose={() => (settingsOpen = false)}
    onThemeFamily={setThemeFamily}
    onThemeMode={setThemeMode}
    onPollInterval={(interval) => void setPollInterval(interval)}
    onHistoryLimit={setHistoryPointLimit}
    onPaused={() => void setPaused(!isPaused)}
    onRefresh={() => void refreshNow()}
    onOpenDiagnostics={() => {
      settingsOpen = false;
      diagnosticsOpen = true;
    }}
    {updateStatus}
    {updateMessage}
    onCheckForUpdates={() => void checkForStableUpdate()}
    onInstallUpdate={() => void installStableUpdate()}
    onResetHistory={resetHistory}
  />
</AppShell>
