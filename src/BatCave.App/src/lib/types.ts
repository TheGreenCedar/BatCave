import type {
  CollectorServiceStateV4,
  CollectorServiceStatusV4,
} from "./generated/runtime-protocol-v4.ts";

export interface RuntimeSnapshot {
  event_kind: "runtime_snapshot";
  publication_seq: number;
  published_at_ms: number;
  sample_seq: number;
  sampled_at_ms: number | null;
  source: RuntimeTelemetrySource;
  environment: RuntimeEnvironment;
  admin_mode: RuntimeAdminModeStatus;
  standard_fallback_process_etw_disabled: boolean;
  settings: RuntimeSettings;
  health: RuntimeHealth;
  persistence: RuntimePersistence | null;
  system: SystemMetricsSnapshot;
  process_contributors: ProcessContributorSummary;
  processes: ProcessSample[];
  process_view_rows: ProcessViewRow[];
  overview_rows: ProcessViewRow[];
  total_process_count: number;
  warnings: RuntimeWarning[];
}

export interface ProcessContributorSummary {
  cpu: string | null;
  cpu_process_id: string | null;
  cpu_coverage: MetricCoverage;
  cpu_quality?: MetricQualityInfo;
  cpu_name_ambiguous: boolean;
  memory: string | null;
  memory_process_id: string | null;
  memory_coverage: MetricCoverage;
  memory_quality?: MetricQualityInfo;
  memory_name_ambiguous: boolean;
  io: string | null;
  io_process_id: string | null;
  io_coverage: MetricCoverage;
  io_quality?: MetricQualityInfo;
  io_name_ambiguous: boolean;
  network: string | null;
  network_process_id: string | null;
  network_coverage: MetricCoverage;
  network_quality?: MetricQualityInfo;
  network_name_ambiguous: boolean;
}

export interface RuntimeEnvironment {
  platform: RuntimePlatform;
  architecture: RuntimeArchitecture;
  admin_mode_available: boolean;
  process_elevation: RuntimeProcessElevation;
  install_kind: RuntimeInstallKind;
  data_directory: string | null;
  release_identity: RuntimeReleaseIdentity;
}

export interface RuntimeReleaseIdentity {
  app_version: string;
  source_commit_sha: string | null;
}

export type RuntimeArchitecture = "x86_64" | "aarch64" | "x86" | "unknown";

export type RuntimePlatform = "windows" | "linux" | "macos" | "fixture";
export type RuntimeProcessElevation = "unknown" | "standard" | "elevated" | "not_applicable";
export type RuntimeInstallKind =
  | "unknown"
  | "nsis"
  | "appimage"
  | "deb"
  | "rpm"
  | "dmg"
  | "app_bundle"
  | "portable"
  | "development";

export type RuntimeAdminModeState =
  | "unavailable"
  | "off"
  | "requesting"
  | "active"
  | "recovering"
  | "failed";

export interface RuntimeAdminModeStatus {
  state: RuntimeAdminModeState;
  source: RuntimePrivilegedSource;
  detail: string | null;
  last_success_at_ms: number | null;
  collector_service: RuntimeCollectorServiceStatus | null;
}

export type RuntimeCollectorServiceState = CollectorServiceStateV4;
export type RuntimeCollectorServiceStatus = CollectorServiceStatusV4;

export type RuntimePrivilegedSource = "none" | "current_process" | "collector_service";

export type RuntimeTelemetrySource =
  | "tauri_runtime"
  | "tauri_sysinfo"
  | "batcave_runtime"
  | "fixture";

export type MetricQuality = "native" | "estimated" | "held" | "partial" | "unavailable";
export type MetricLimitationCode =
  | "unsupported_metric"
  | "access_denied"
  | "authorization_scope"
  | "partial_coverage"
  | "pending_baseline"
  | "held_value"
  | "collector_failure"
  | "data_loss"
  | "missing_metadata"
  | "group_partial_coverage"
  | "numeric_range";
export type MetricSource =
  | "unknown"
  | "direct_api"
  | "libproc"
  | "iokit"
  | "pdh"
  | "interface_aggregate"
  | "process_aggregate"
  | "sysinfo"
  | "runtime"
  | "etw"
  | "nstat"
  | "procfs"
  | "ebpf"
  | "fixture";

export interface MetricQualityInfo {
  quality: MetricQuality;
  source?: MetricSource;
  updated_at_ms?: number;
  age_ms?: number;
  limitation_code?: MetricLimitationCode;
  message?: string;
}

export type RuntimeFreshness = "starting" | "live" | "paused" | "stale";
export type RuntimeHealthReason =
  | "collector_unavailable"
  | "collector_limited"
  | "collector_warning"
  | "persistence_unavailable"
  | "persistence_degraded"
  | "cadence_missed"
  | "runtime_cpu_budget"
  | "runtime_memory_budget"
  | "engine_fatal"
  | "heartbeat_stale"
  | "publication_stale"
  | "sample_stale";

export interface RuntimeHealth {
  freshness: RuntimeFreshness;
  reason_codes: RuntimeHealthReason[];
  engine_state: "starting" | "running" | "paused" | "fatal" | null;
  collector_state: "healthy" | "limited" | "unavailable" | null;
  degraded: boolean;
  status_summary: string;
  evaluated_at_ms: number;
  last_heartbeat_at_ms: number | null;
  heartbeat_age_ms: number | null;
  publication_age_ms: number;
  sample_age_ms: number | null;
  deadline_misses: number | null;
  deadline_lateness_p95_ms: number | null;
  collection_latency_ms: number | null;
  collection_p95_ms: number | null;
  publication_latency_ms: number | null;
  publication_p95_ms: number | null;
  collector_warning_count: number;
  app_cpu_percent: number;
  app_rss_bytes: number;
  last_warning: string | null;
  fatal_error: { code: string; message: string; occurred_at_ms: number } | null;
}

export interface SystemMetricsSnapshot {
  cpu_percent: number;
  kernel_cpu_percent: number;
  logical_cpu_percent: number[];
  memory_used_bytes: number;
  memory_total_bytes: number;
  memory_available_bytes?: number;
  swap_used_bytes?: number;
  swap_total_bytes?: number;
  process_count: number;
  disk_read_total_bytes: number;
  disk_write_total_bytes: number;
  disk_read_bps: number;
  disk_write_bps: number;
  network_received_total_bytes: number;
  network_transmitted_total_bytes: number;
  network_received_bps: number;
  network_transmitted_bps: number;
  memory_accounting?: SystemMemoryAccounting;
  quality?: SystemMetricQuality;
}

export interface SystemHistoryPoint {
  sample_seq: number;
  sampled_at_ms: number;
  system: SystemMetricsSnapshot;
}

export interface SystemMemoryAccounting {
  process_working_set_bytes: number | null;
  process_private_bytes: number | null;
  denied_process_count: number | null;
  partial_process_count: number | null;
  commit_used_bytes?: number | null;
  commit_limit_bytes?: number | null;
  system_cache_bytes?: number | null;
  kernel_total_bytes?: number | null;
  kernel_paged_pool_bytes?: number | null;
  kernel_nonpaged_pool_bytes?: number | null;
  quality?: Partial<Record<SystemMemoryAccountingMetric, MetricQualityInfo>>;
  kernel_pool_tags?: KernelPoolTag[];
}

export type SystemMemoryAccountingMetric =
  | "process_working_set_bytes"
  | "process_private_bytes"
  | "denied_process_count"
  | "partial_process_count"
  | "commit_used_bytes"
  | "commit_limit_bytes"
  | "system_cache_bytes"
  | "kernel_total_bytes"
  | "kernel_paged_pool_bytes"
  | "kernel_nonpaged_pool_bytes";

export type KernelPoolKind = "paged" | "nonpaged";

export interface KernelPoolTag {
  tag: string;
  kind: KernelPoolKind;
  bytes: number | null;
  allocations: number | null;
  frees: number | null;
  quality?: Partial<Record<KernelPoolTagMetric, MetricQualityInfo>>;
  driver_candidates: string[];
  driver_candidates_pending?: boolean;
}

export type KernelPoolTagMetric = "bytes" | "allocations" | "frees";

export interface SystemMetricQuality {
  cpu?: MetricQualityInfo;
  kernel_cpu?: MetricQualityInfo;
  logical_cpu?: MetricQualityInfo;
  memory?: MetricQualityInfo;
  swap?: MetricQualityInfo;
  disk?: MetricQualityInfo;
  network?: MetricQualityInfo;
}

export interface ProcessSample {
  pid: string;
  parent_pid: string | null;
  start_time_ms: number;
  name: string;
  exe: string;
  status: string;
  cpu_percent: number;
  kernel_cpu_percent?: number;
  memory_bytes: number;
  private_bytes: number;
  virtual_memory_bytes?: number;
  io_read_total_bytes: number;
  io_write_total_bytes: number;
  other_io_total_bytes?: number;
  io_read_bps: number;
  io_write_bps: number;
  other_io_bps?: number;
  network_received_bps?: number;
  network_transmitted_bps?: number;
  threads: number;
  handles: number;
  access_state: AccessState;
  quality?: ProcessMetricQuality;
}

export type ProcessViewRow = ProcessViewProcessRow | ProcessViewGroupRow;

export interface ProcessViewProcessRow {
  kind: "process";
  detail: ProcessDetail;
  group_key: string;
  group_label: string;
  group_category: string;
  group_count: number;
  icon_kind: string;
  is_child: boolean;
  is_grouped: boolean;
  attention_label: string;
}

export interface ProcessViewGroupRow {
  /** Shown only when multiple groups share this display name. */
  root_pid?: string;
  kind: "group";
  detail: GroupDetail;
  icon_kind: string;
  icon_source?: string;
  example_label?: string;
  attention_label: string;
}

export interface ProcessDetail {
  kind: "process";
  workload_id: string;
  process: ProcessSample;
  io_bps: number;
  network_bps: number;
}

export interface GroupDetail {
  kind: "group";
  workload_id: string;
  group_key: string;
  label: string;
  category: string;
  process_count: number;
  cpu_percent: number;
  memory_bytes: number;
  io_bps: number;
  other_io_bps?: number;
  network_bps: number;
  threads: number;
  quality: GroupMetricQuality;
  coverage: GroupMetricCoverage;
}

export type WorkloadDetail = ProcessDetail | GroupDetail;

export interface GroupMetricQuality {
  cpu: MetricQualityInfo;
  memory: MetricQualityInfo;
  io: MetricQualityInfo;
  other_io: MetricQualityInfo;
  network: MetricQualityInfo;
  threads: MetricQualityInfo;
}

export interface GroupMetricCoverage {
  cpu: MetricCoverage;
  memory: MetricCoverage;
  io: MetricCoverage;
  other_io: MetricCoverage;
  network: MetricCoverage;
  threads: MetricCoverage;
}

export interface MetricCoverage {
  available: number;
  total: number;
}

export interface ProcessMetricQuality {
  cpu?: MetricQualityInfo;
  memory?: MetricQualityInfo;
  io?: MetricQualityInfo;
  other_io?: MetricQualityInfo;
  network?: MetricQualityInfo;
  threads?: MetricQualityInfo;
  handles?: MetricQualityInfo;
}

export type AccessState = "full" | "partial" | "denied";
export type ProcessFocusMode = "all" | "attention" | "io";
export type SortColumn =
  | "attention"
  | "name"
  | "pid"
  | "cpu_pct"
  | "memory_bytes"
  | "io_bps"
  | "network_bps"
  | "threads"
  | "handles"
  | "start_time_ms";
export type SortDirection = "asc" | "desc";

export interface RuntimeQuery {
  filter_text: string;
  focus_mode: ProcessFocusMode;
  sort_column: SortColumn;
  sort_direction: SortDirection;
  limit: number;
}

export interface RuntimeSettings {
  query: RuntimeQuery;
  metric_window_seconds: number;
  sample_interval_ms: number;
  paused: boolean;
  ui_preferences: RuntimeUiPreferences | null;
}

export interface RuntimeUiPreferences {
  theme: string;
  history_point_limit: number;
}

export interface RuntimePersistence {
  state: "healthy" | "degraded" | "unavailable";
  roots: RuntimePersistenceRoot[];
  components: RuntimePersistenceComponent[];
  suppressed_diagnostic_events: number;
}

export interface RuntimePersistenceRoot {
  owner: "current_user" | "collector_service";
  directory: string | null;
  permission_state: "verified" | "invalid" | "unavailable";
}

export interface RuntimePersistenceComponent {
  owner: "current_user" | "collector_service";
  kind: "settings" | "warm_cache" | "diagnostics" | "service_state";
  state: "healthy" | "degraded" | "unavailable";
  durability: "durable" | "not_written" | "session_only" | "not_applicable";
  last_success_at_ms: number | null;
  active_failure: RuntimePersistenceFailure | null;
}

export interface RuntimePersistenceFailure {
  code: string;
  operation:
    | "resolve_root"
    | "create"
    | "load"
    | "parse"
    | "migrate"
    | "serialize"
    | "write"
    | "sync"
    | "replace"
    | "rotate"
    | "remove"
    | "permissions";
  occurred_at_ms: number;
  retryable: boolean;
  summary: string;
}

export interface RuntimeWarning {
  key: string;
  publication_seq: number;
  occurred_at_ms: number;
  category: string;
  message: string;
}

export interface TrendState {
  cpu: number[];
  memory: number[];
  swap: number[];
  diskRead: number[];
  diskWrite: number[];
  netRx: number[];
  netTx: number[];
  cores: number[][];
}
