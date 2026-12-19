use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct RuntimeSnapshot {
    pub event_kind: String,
    pub publication_seq: u64,
    pub published_at_ms: u64,
    pub sample_seq: u64,
    pub sampled_at_ms: Option<u64>,
    pub source: String,
    pub environment: RuntimeEnvironment,
    pub admin_mode: RuntimeAdminModeStatus,
    #[serde(default)]
    pub standard_fallback_process_etw_disabled: bool,
    pub settings: RuntimeSettings,
    pub health: RuntimeHealth,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub persistence: Option<RuntimePersistence>,
    pub system: SystemMetricsSnapshot,
    pub process_contributors: ProcessContributorSummary,
    pub processes: Vec<ProcessSample>,
    pub process_view_rows: Vec<ProcessViewRow>,
    #[serde(default)]
    pub overview_rows: Vec<ProcessViewRow>,
    pub total_process_count: usize,
    pub warnings: Vec<RuntimeWarning>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct ProcessContributorSummary {
    pub cpu: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cpu_identity: Option<ProcessContributorIdentity>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cpu_coverage: Option<MetricCoverage>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cpu_quality: Option<MetricQualityInfo>,
    #[serde(default)]
    pub cpu_name_ambiguous: bool,
    pub memory: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub memory_identity: Option<ProcessContributorIdentity>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub memory_coverage: Option<MetricCoverage>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub memory_quality: Option<MetricQualityInfo>,
    #[serde(default)]
    pub memory_name_ambiguous: bool,
    #[serde(alias = "disk")]
    pub io: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub io_identity: Option<ProcessContributorIdentity>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub io_coverage: Option<MetricCoverage>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub io_quality: Option<MetricQualityInfo>,
    #[serde(default)]
    pub io_name_ambiguous: bool,
    pub network: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub network_identity: Option<ProcessContributorIdentity>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub network_coverage: Option<MetricCoverage>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub network_quality: Option<MetricQualityInfo>,
    #[serde(default)]
    pub network_name_ambiguous: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct ProcessContributorIdentity {
    pub pid: String,
    pub start_time_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct RuntimeEnvironment {
    pub platform: RuntimePlatform,
    pub admin_mode_available: bool,
    pub process_elevation: RuntimeProcessElevation,
    pub install_kind: RuntimeInstallKind,
    pub data_directory: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct RuntimeAdminModeStatus {
    pub state: RuntimeAdminModeState,
    pub source: RuntimePrivilegedSource,
    pub detail: Option<String>,
    pub last_success_at_ms: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub collector_service: Option<RuntimeCollectorServiceStatus>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct RuntimeReleaseIdentity {
    pub app_version: String,
    pub source_commit_sha: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct RuntimeCollectorServiceStatus {
    pub state: RuntimeCollectorServiceState,
    pub release_identity: Option<RuntimeReleaseIdentity>,
    pub service_version: Option<String>,
    pub negotiated_protocol_version: Option<u16>,
    pub minimum_desktop_version: Option<String>,
    pub instance_id: Option<String>,
    pub last_connected_at_ms: Option<u64>,
    pub detail: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuntimeCollectorServiceState {
    NotInstalled,
    Stopped,
    Connecting,
    Recovering,
    Active,
    Incompatible,
    Unauthorized,
    Failed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuntimeProcessElevation {
    Unknown,
    Standard,
    Elevated,
    NotApplicable,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuntimePrivilegedSource {
    None,
    CurrentProcess,
    CollectorService,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuntimeAdminModeState {
    Unavailable,
    Off,
    Requesting,
    Active,
    Recovering,
    Failed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuntimePlatform {
    Windows,
    Linux,
    Macos,
    Fixture,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuntimeInstallKind {
    Unknown,
    Nsis,
    Appimage,
    Deb,
    Rpm,
    Dmg,
    AppBundle,
    Portable,
    Development,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct RuntimeHealth {
    pub tick_count: u64,
    pub snapshot_latency_ms: u64,
    pub degraded: bool,
    #[serde(default)]
    pub freshness: RuntimeFreshness,
    #[serde(default)]
    pub reason_codes: Vec<RuntimeHealthReason>,
    pub collector_warnings: usize,
    pub runtime_loop_enabled: bool,
    pub runtime_loop_running: bool,
    pub status_summary: String,
    pub updated_at_ms: u64,
    pub tick_p95_ms: f64,
    pub sort_p95_ms: f64,
    pub jitter_p95_ms: f64,
    pub dropped_ticks: u64,
    pub app_cpu_percent: f64,
    pub app_rss_bytes: u64,
    pub last_warning: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub engine_state: Option<RuntimeEngineState>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub collector_state: Option<RuntimeCollectorState>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_heartbeat_at_ms: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub deadline_misses: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub deadline_lateness_p95_ms: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub collection_latency_ms: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub collection_p95_ms: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub publication_latency_ms: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub publication_p95_ms: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fatal_error: Option<RuntimeFatalError>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum RuntimeFreshness {
    #[default]
    Starting,
    Live,
    Paused,
    Stale,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum RuntimeHealthReason {
    CollectorUnavailable,
    CollectorLimited,
    CollectorWarning,
    PersistenceUnavailable,
    PersistenceDegraded,
    CadenceMissed,
    RuntimeCpuBudget,
    RuntimeMemoryBudget,
    EngineFatal,
    HeartbeatStale,
    PublicationStale,
    SampleStale,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuntimeEngineState {
    Starting,
    Running,
    Paused,
    Fatal,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuntimeCollectorState {
    Healthy,
    Limited,
    Unavailable,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct RuntimeFatalError {
    pub code: String,
    pub message: String,
    pub occurred_at_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct SystemMetricsSnapshot {
    pub cpu_percent: f64,
    pub kernel_cpu_percent: f64,
    pub logical_cpu_percent: Vec<f64>,
    pub memory_used_bytes: u64,
    pub memory_total_bytes: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub memory_available_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub swap_used_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub swap_total_bytes: Option<u64>,
    pub process_count: usize,
    pub disk_read_total_bytes: u64,
    pub disk_write_total_bytes: u64,
    pub disk_read_bps: u64,
    pub disk_write_bps: u64,
    pub network_received_total_bytes: u64,
    pub network_transmitted_total_bytes: u64,
    pub network_received_bps: u64,
    pub network_transmitted_bps: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub memory_accounting: Option<SystemMemoryAccounting>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quality: Option<SystemMetricQuality>,
}

/// One retained machine-history point; the bounded ring is published through
/// `get_system_history` so the frontend can backfill gaps without losing samples.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct SystemHistoryPoint {
    pub sample_seq: u64,
    pub sampled_at_ms: u64,
    pub system: SystemMetricsSnapshot,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct SystemMemoryAccounting {
    pub process_working_set_bytes: u64,
    pub process_private_bytes: u64,
    pub denied_process_count: usize,
    pub partial_process_count: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub commit_used_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub commit_limit_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub system_cache_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kernel_total_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kernel_paged_pool_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kernel_nonpaged_pool_bytes: Option<u64>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub kernel_pool_tags: Vec<KernelPoolTag>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct KernelPoolTag {
    pub tag: String,
    pub kind: KernelPoolKind,
    pub bytes: u64,
    pub allocations: u64,
    pub frees: u64,
    #[serde(default)]
    pub driver_candidates: Vec<String>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub driver_candidates_pending: bool,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum KernelPoolKind {
    #[default]
    Paged,
    Nonpaged,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct ProcessSample {
    pub pid: String,
    pub parent_pid: Option<String>,
    pub start_time_ms: u64,
    pub name: String,
    pub exe: String,
    pub status: String,
    pub cpu_percent: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kernel_cpu_percent: Option<f64>,
    pub memory_bytes: u64,
    pub private_bytes: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub virtual_memory_bytes: Option<u64>,
    #[serde(alias = "disk_read_total_bytes")]
    pub io_read_total_bytes: u64,
    #[serde(alias = "disk_write_total_bytes")]
    pub io_write_total_bytes: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub other_io_total_bytes: Option<u64>,
    #[serde(alias = "disk_read_bps")]
    pub io_read_bps: u64,
    #[serde(alias = "disk_write_bps")]
    pub io_write_bps: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub other_io_bps: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub network_received_bps: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub network_transmitted_bps: Option<u64>,
    pub threads: u32,
    pub handles: u32,
    pub access_state: AccessState,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quality: Option<ProcessMetricQuality>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum ProcessViewRow {
    Process {
        detail: Box<ProcessDetail>,
        group_key: String,
        group_label: String,
        group_category: String,
        group_count: usize,
        icon_kind: String,
        is_child: bool,
        is_grouped: bool,
        attention_label: String,
    },
    Group {
        detail: Box<GroupDetail>,
        icon_kind: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        icon_source: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        example_label: Option<String>,
        attention_label: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case", deny_unknown_fields)]
pub struct ProcessDetail {
    pub kind: ProcessDetailKind,
    pub workload_id: String,
    pub process: ProcessSample,
    pub io_bps: u64,
    pub network_bps: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case", deny_unknown_fields)]
pub struct GroupDetail {
    pub kind: GroupDetailKind,
    pub workload_id: String,
    pub group_key: String,
    pub label: String,
    pub category: String,
    pub process_count: usize,
    pub cpu_percent: f64,
    pub memory_bytes: u64,
    pub io_bps: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub other_io_bps: Option<u64>,
    pub network_bps: u64,
    pub threads: u64,
    pub quality: GroupMetricQuality,
    pub coverage: GroupMetricCoverage,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct GroupMetricQuality {
    pub cpu: MetricQualityInfo,
    pub memory: MetricQualityInfo,
    pub io: MetricQualityInfo,
    pub other_io: MetricQualityInfo,
    pub network: MetricQualityInfo,
    pub threads: MetricQualityInfo,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct GroupMetricCoverage {
    pub cpu: MetricCoverage,
    pub memory: MetricCoverage,
    pub io: MetricCoverage,
    pub other_io: MetricCoverage,
    pub network: MetricCoverage,
    pub threads: MetricCoverage,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct MetricCoverage {
    pub available: usize,
    pub total: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProcessDetailKind {
    Process,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GroupDetailKind {
    Group,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct MetricQualityInfo {
    pub quality: MetricQuality,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source: Option<MetricSource>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub updated_at_ms: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub age_ms: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub limitation_code: Option<MetricLimitationCode>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

impl MetricQualityInfo {
    pub fn new(quality: MetricQuality, source: MetricSource) -> Self {
        Self {
            quality,
            source: Some(source),
            updated_at_ms: None,
            age_ms: None,
            limitation_code: None,
            message: None,
        }
    }

    pub fn with_limitation(mut self, code: MetricLimitationCode, message: &str) -> Self {
        self.limitation_code = Some(code);
        self.message = Some(message.to_string());
        self
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MetricLimitationCode {
    UnsupportedMetric,
    AccessDenied,
    AuthorizationScope,
    PartialCoverage,
    PendingBaseline,
    HeldValue,
    CollectorFailure,
    DataLoss,
    MissingMetadata,
    GroupPartialCoverage,
    NumericRange,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub struct SystemMetricQuality {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cpu: Option<MetricQualityInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kernel_cpu: Option<MetricQualityInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub logical_cpu: Option<MetricQualityInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub memory: Option<MetricQualityInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub swap: Option<MetricQualityInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub disk: Option<MetricQualityInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub network: Option<MetricQualityInfo>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub struct ProcessMetricQuality {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cpu: Option<MetricQualityInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub memory: Option<MetricQualityInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[serde(alias = "disk")]
    pub io: Option<MetricQualityInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub other_io: Option<MetricQualityInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub network: Option<MetricQualityInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub threads: Option<MetricQualityInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub handles: Option<MetricQualityInfo>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MetricQuality {
    Native,
    Estimated,
    Held,
    Partial,
    Unavailable,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MetricSource {
    DirectApi,
    Libproc,
    Iokit,
    Pdh,
    InterfaceAggregate,
    ProcessAggregate,
    Sysinfo,
    Runtime,
    Etw,
    Nstat,
    Procfs,
    Ebpf,
    Fixture,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct RuntimeWarning {
    pub key: String,
    pub publication_seq: u64,
    pub occurred_at_ms: u64,
    pub category: String,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct RuntimeSettings {
    #[serde(default)]
    pub query: RuntimeQuery,
    #[serde(default = "default_metric_window_seconds")]
    pub metric_window_seconds: u32,
    #[serde(default = "default_sample_interval_ms")]
    pub sample_interval_ms: u32,
    #[serde(default)]
    pub paused: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ui_preferences: Option<RuntimeUiPreferences>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct RuntimeUiPreferences {
    pub theme: String,
    pub history_point_limit: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct RuntimePersistence {
    pub state: RuntimePersistenceState,
    pub roots: Vec<RuntimePersistenceRoot>,
    pub components: Vec<RuntimePersistenceComponent>,
    pub suppressed_diagnostic_events: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuntimePersistenceState {
    Healthy,
    Degraded,
    Unavailable,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct RuntimePersistenceRoot {
    pub owner: RuntimePersistenceOwner,
    pub directory: Option<String>,
    pub permission_state: RuntimePersistencePermissionState,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuntimePersistenceOwner {
    CurrentUser,
    CollectorService,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuntimePersistencePermissionState {
    Verified,
    Invalid,
    Unavailable,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct RuntimePersistenceComponent {
    pub owner: RuntimePersistenceOwner,
    pub kind: RuntimePersistenceKind,
    pub state: RuntimePersistenceState,
    pub durability: RuntimePersistenceDurability,
    pub last_success_at_ms: Option<u64>,
    pub active_failure: Option<RuntimePersistenceFailure>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuntimePersistenceKind {
    Settings,
    WarmCache,
    Diagnostics,
    ServiceState,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuntimePersistenceDurability {
    Durable,
    NotWritten,
    SessionOnly,
    NotApplicable,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct RuntimePersistenceFailure {
    pub code: String,
    pub operation: RuntimePersistenceOperation,
    pub occurred_at_ms: u64,
    pub retryable: bool,
    pub summary: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuntimePersistenceOperation {
    ResolveRoot,
    Create,
    Load,
    Parse,
    Migrate,
    Serialize,
    Write,
    Sync,
    Replace,
    Rotate,
    Remove,
    Permissions,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct RuntimeQuery {
    #[serde(default)]
    pub filter_text: String,
    #[serde(default)]
    pub focus_mode: ProcessFocusMode,
    #[serde(default)]
    pub sort_column: SortColumn,
    #[serde(default)]
    pub sort_direction: SortDirection,
    #[serde(default = "default_query_limit")]
    pub limit: usize,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProcessFocusMode {
    #[default]
    All,
    Attention,
    Io,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AccessState {
    Full,
    Partial,
    Denied,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SortColumn {
    #[default]
    Attention,
    Name,
    Pid,
    CpuPct,
    MemoryBytes,
    #[serde(alias = "disk_bps")]
    IoBps,
    NetworkBps,
    Threads,
    Handles,
    StartTimeMs,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SortDirection {
    Asc,
    #[default]
    Desc,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct WarmCache {
    pub seq: u64,
    #[serde(alias = "processes")]
    pub rows: Vec<ProcessSample>,
}

impl Default for RuntimeSettings {
    fn default() -> Self {
        Self {
            query: RuntimeQuery::default(),
            metric_window_seconds: default_metric_window_seconds(),
            sample_interval_ms: default_sample_interval_ms(),
            paused: false,
            ui_preferences: None,
        }
    }
}

impl Default for RuntimeQuery {
    fn default() -> Self {
        Self {
            filter_text: String::new(),
            focus_mode: ProcessFocusMode::All,
            sort_column: SortColumn::Attention,
            sort_direction: SortDirection::Desc,
            limit: default_query_limit(),
        }
    }
}

fn default_metric_window_seconds() -> u32 {
    60
}

fn default_sample_interval_ms() -> u32 {
    1_000
}

fn default_query_limit() -> usize {
    5000
}

fn is_false(value: &bool) -> bool {
    !*value
}

impl Default for RuntimeHealth {
    fn default() -> Self {
        Self {
            tick_count: 0,
            snapshot_latency_ms: 0,
            degraded: false,
            freshness: RuntimeFreshness::Starting,
            reason_codes: Vec::new(),
            collector_warnings: 0,
            runtime_loop_enabled: true,
            runtime_loop_running: false,
            status_summary: "Runtime starting.".to_string(),
            updated_at_ms: 0,
            tick_p95_ms: 0.0,
            sort_p95_ms: 0.0,
            jitter_p95_ms: 0.0,
            dropped_ticks: 0,
            app_cpu_percent: 0.0,
            app_rss_bytes: 0,
            last_warning: None,
            engine_state: None,
            collector_state: None,
            last_heartbeat_at_ms: None,
            deadline_misses: None,
            deadline_lateness_p95_ms: None,
            collection_latency_ms: None,
            collection_p95_ms: None,
            publication_latency_ms: None,
            publication_p95_ms: None,
            fatal_error: None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn macos_environment_enums_use_snake_case_wire_values() {
        assert_eq!(
            serde_json::to_value(RuntimePlatform::Macos).unwrap(),
            json!("macos")
        );
        assert_eq!(
            serde_json::to_value(RuntimeInstallKind::Dmg).unwrap(),
            json!("dmg")
        );
        assert_eq!(
            serde_json::from_value::<RuntimeInstallKind>(json!("appimage")).unwrap(),
            RuntimeInstallKind::Appimage
        );
        assert_eq!(
            serde_json::to_value(RuntimeInstallKind::Unknown).unwrap(),
            json!("unknown")
        );
        assert_eq!(
            serde_json::to_value(RuntimeProcessElevation::Standard).unwrap(),
            json!("standard")
        );
        assert_eq!(
            serde_json::to_value(RuntimePrivilegedSource::CollectorService).unwrap(),
            json!("collector_service")
        );
    }

    #[test]
    fn system_history_point_matches_the_typescript_wire_shape() {
        let point = SystemHistoryPoint {
            sample_seq: 7,
            sampled_at_ms: 1_700_000_000_000,
            system: SystemMetricsSnapshot {
                cpu_percent: 12.5,
                kernel_cpu_percent: 3.5,
                logical_cpu_percent: vec![10.0, 15.0],
                memory_used_bytes: 1_000,
                memory_total_bytes: 2_000,
                memory_available_bytes: None,
                swap_used_bytes: Some(10),
                swap_total_bytes: Some(20),
                process_count: 3,
                disk_read_total_bytes: 4,
                disk_write_total_bytes: 5,
                disk_read_bps: 6,
                disk_write_bps: 7,
                network_received_total_bytes: 8,
                network_transmitted_total_bytes: 9,
                network_received_bps: 10,
                network_transmitted_bps: 11,
                memory_accounting: None,
                quality: None,
            },
        };
        let value = serde_json::to_value(&point).unwrap();
        let object = value.as_object().unwrap();
        assert_eq!(
            object.keys().map(String::as_str).collect::<Vec<_>>(),
            ["sample_seq", "sampled_at_ms", "system"]
        );
        let system = value["system"].as_object().unwrap();
        for field in [
            "cpu_percent",
            "kernel_cpu_percent",
            "logical_cpu_percent",
            "memory_used_bytes",
            "memory_total_bytes",
            "swap_used_bytes",
            "swap_total_bytes",
            "process_count",
            "disk_read_total_bytes",
            "disk_write_total_bytes",
            "disk_read_bps",
            "disk_write_bps",
            "network_received_total_bytes",
            "network_transmitted_total_bytes",
            "network_received_bps",
            "network_transmitted_bps",
        ] {
            assert!(system.contains_key(field), "missing {field}");
        }
        assert!(!system.contains_key("memory_available_bytes"));
        assert!(!system.contains_key("memory_accounting"));
        assert!(!system.contains_key("quality"));
    }

    #[test]
    fn runtime_snapshot_serializes_current_snake_case_wire_shape() {
        let snapshot = RuntimeSnapshot {
            event_kind: "snapshot".to_string(),
            publication_seq: 42,
            published_at_ms: 1_700_000_000_123,
            sample_seq: 40,
            sampled_at_ms: Some(1_700_000_000_000),
            source: "rust_runtime".to_string(),
            environment: RuntimeEnvironment {
                platform: RuntimePlatform::Windows,
                admin_mode_available: true,
                process_elevation: RuntimeProcessElevation::Elevated,
                install_kind: RuntimeInstallKind::Nsis,
                data_directory: Some("C:\\Users\\test\\BatCaveMonitor".to_string()),
            },
            admin_mode: RuntimeAdminModeStatus {
                state: RuntimeAdminModeState::Active,
                source: RuntimePrivilegedSource::CurrentProcess,
                detail: None,
                last_success_at_ms: None,
                collector_service: None,
            },
            standard_fallback_process_etw_disabled: false,
            settings: RuntimeSettings {
                query: RuntimeQuery {
                    filter_text: "bat".to_string(),
                    focus_mode: ProcessFocusMode::Attention,
                    sort_column: SortColumn::MemoryBytes,
                    sort_direction: SortDirection::Asc,
                    limit: 25,
                },
                metric_window_seconds: 30,
                sample_interval_ms: 1_000,
                paused: true,
                ui_preferences: None,
            },
            overview_rows: Vec::new(),
            health: RuntimeHealth {
                tick_count: 7,
                snapshot_latency_ms: 11,
                degraded: true,
                freshness: RuntimeFreshness::Paused,
                reason_codes: vec![RuntimeHealthReason::CollectorWarning],
                collector_warnings: 2,
                runtime_loop_enabled: true,
                runtime_loop_running: true,
                status_summary: "Collecting with warnings.".to_string(),
                updated_at_ms: 1_700_000_000_456,
                tick_p95_ms: 12.5,
                sort_p95_ms: 3.25,
                jitter_p95_ms: 1.75,
                dropped_ticks: 1,
                app_cpu_percent: 4.5,
                app_rss_bytes: 123_456,
                last_warning: Some("partial process access".to_string()),
                engine_state: None,
                collector_state: None,
                last_heartbeat_at_ms: None,
                deadline_misses: None,
                deadline_lateness_p95_ms: None,
                collection_latency_ms: None,
                collection_p95_ms: None,
                publication_latency_ms: None,
                publication_p95_ms: None,
                fatal_error: None,
            },
            persistence: None,
            system: SystemMetricsSnapshot {
                cpu_percent: 13.5,
                kernel_cpu_percent: 2.5,
                logical_cpu_percent: vec![10.0, 17.0],
                memory_used_bytes: 8_000,
                memory_total_bytes: 16_000,
                memory_available_bytes: Some(8_000),
                swap_used_bytes: Some(1_000),
                swap_total_bytes: Some(2_000),
                process_count: 99,
                disk_read_total_bytes: 1_000_000,
                disk_write_total_bytes: 2_000_000,
                disk_read_bps: 300,
                disk_write_bps: 400,
                network_received_total_bytes: 3_000_000,
                network_transmitted_total_bytes: 4_000_000,
                network_received_bps: 500,
                network_transmitted_bps: 600,
                memory_accounting: Some(SystemMemoryAccounting {
                    process_working_set_bytes: 6_000,
                    process_private_bytes: 3_000,
                    denied_process_count: 2,
                    partial_process_count: 3,
                    commit_used_bytes: Some(11_000),
                    commit_limit_bytes: Some(32_000),
                    system_cache_bytes: Some(1_500),
                    kernel_total_bytes: Some(1_200),
                    kernel_paged_pool_bytes: Some(700),
                    kernel_nonpaged_pool_bytes: Some(500),
                    kernel_pool_tags: vec![KernelPoolTag {
                        tag: "Leak".to_string(),
                        kind: KernelPoolKind::Nonpaged,
                        bytes: 384,
                        allocations: 12,
                        frees: 2,
                        driver_candidates: vec!["leaky.sys".to_string()],
                        driver_candidates_pending: false,
                    }],
                }),
                quality: Some(SystemMetricQuality {
                    cpu: Some(MetricQualityInfo::new(
                        MetricQuality::Native,
                        MetricSource::DirectApi,
                    )),
                    kernel_cpu: Some(MetricQualityInfo::new(
                        MetricQuality::Native,
                        MetricSource::DirectApi,
                    )),
                    logical_cpu: Some(MetricQualityInfo::new(
                        MetricQuality::Estimated,
                        MetricSource::Sysinfo,
                    )),
                    memory: Some(MetricQualityInfo::new(
                        MetricQuality::Native,
                        MetricSource::DirectApi,
                    )),
                    swap: Some(MetricQualityInfo::new(
                        MetricQuality::Native,
                        MetricSource::DirectApi,
                    )),
                    disk: Some(MetricQualityInfo::new(
                        MetricQuality::Native,
                        MetricSource::Pdh,
                    )),
                    network: Some(MetricQualityInfo::new(
                        MetricQuality::Native,
                        MetricSource::InterfaceAggregate,
                    )),
                }),
            },
            process_contributors: ProcessContributorSummary {
                cpu: Some("BatCave.App".to_string()),
                cpu_quality: Some(MetricQualityInfo::new(
                    MetricQuality::Estimated,
                    MetricSource::Sysinfo,
                )),
                cpu_name_ambiguous: false,
                memory: Some("BatCave.App".to_string()),
                memory_quality: Some(MetricQualityInfo::new(
                    MetricQuality::Native,
                    MetricSource::DirectApi,
                )),
                memory_name_ambiguous: false,
                io: Some("BatCave.App".to_string()),
                io_quality: Some(MetricQualityInfo::new(
                    MetricQuality::Native,
                    MetricSource::DirectApi,
                )),
                io_name_ambiguous: false,
                network: None,
                network_quality: None,
                network_name_ambiguous: false,
                ..ProcessContributorSummary::default()
            },
            processes: vec![sample_process()],
            process_view_rows: vec![sample_process_view_row()],
            total_process_count: 1,
            warnings: vec![RuntimeWarning {
                key: "collector.network_attribution".to_string(),
                publication_seq: 41,
                occurred_at_ms: 1_700_000_000_100,
                category: "collector".to_string(),
                message: "partial process access".to_string(),
            }],
        };

        let actual = serde_json::to_value(snapshot).expect("snapshot serializes");

        let mut expected: serde_json::Value = serde_json::from_str(
            r#"{
                "event_kind": "snapshot",
                "publication_seq": 42,
                "published_at_ms": 1700000000123,
                "sample_seq": 40,
                "sampled_at_ms": 1700000000000,
                "source": "rust_runtime",
                "environment": {
                    "platform": "windows",
                    "admin_mode_available": true,
                    "process_elevation": "elevated",
                    "install_kind": "nsis",
                    "data_directory": "C:\\Users\\test\\BatCaveMonitor"
                },
                "admin_mode": {
                    "state": "active",
                    "source": "current_process",
                    "detail": null,
                    "last_success_at_ms": null
                },
                "standard_fallback_process_etw_disabled": false,
                "settings": {
                    "query": {
                        "filter_text": "bat",
                        "focus_mode": "attention",
                        "sort_column": "memory_bytes",
                        "sort_direction": "asc",
                        "limit": 25
                    },
                    "metric_window_seconds": 30,
                    "sample_interval_ms": 1000,
                    "paused": true
                },
                "health": {
                    "freshness": "paused",
                    "reason_codes": ["collector_warning"],
                    "tick_count": 7,
                    "snapshot_latency_ms": 11,
                    "degraded": true,
                    "collector_warnings": 2,
                    "runtime_loop_enabled": true,
                    "runtime_loop_running": true,
                    "status_summary": "Collecting with warnings.",
                    "updated_at_ms": 1700000000456,
                    "tick_p95_ms": 12.5,
                    "sort_p95_ms": 3.25,
                    "jitter_p95_ms": 1.75,
                    "dropped_ticks": 1,
                    "app_cpu_percent": 4.5,
                    "app_rss_bytes": 123456,
                    "last_warning": "partial process access"
                },
                "system": {
                    "cpu_percent": 13.5,
                    "kernel_cpu_percent": 2.5,
                    "logical_cpu_percent": [10.0, 17.0],
                    "memory_used_bytes": 8000,
                    "memory_total_bytes": 16000,
                    "memory_available_bytes": 8000,
                    "swap_used_bytes": 1000,
                    "swap_total_bytes": 2000,
                    "process_count": 99,
                    "disk_read_total_bytes": 1000000,
                    "disk_write_total_bytes": 2000000,
                    "disk_read_bps": 300,
                    "disk_write_bps": 400,
                    "network_received_total_bytes": 3000000,
                    "network_transmitted_total_bytes": 4000000,
                    "network_received_bps": 500,
                    "network_transmitted_bps": 600,
                    "memory_accounting": {
                        "process_working_set_bytes": 6000,
                        "process_private_bytes": 3000,
                        "denied_process_count": 2,
                        "partial_process_count": 3,
                        "commit_used_bytes": 11000,
                        "commit_limit_bytes": 32000,
                        "system_cache_bytes": 1500,
                        "kernel_total_bytes": 1200,
                        "kernel_paged_pool_bytes": 700,
                        "kernel_nonpaged_pool_bytes": 500,
                        "kernel_pool_tags": [{
                            "tag": "Leak",
                            "kind": "nonpaged",
                            "bytes": 384,
                            "allocations": 12,
                            "frees": 2,
                            "driver_candidates": ["leaky.sys"]
                        }]
                    },
                    "quality": {
                        "cpu": { "quality": "native", "source": "direct_api" },
                        "kernel_cpu": { "quality": "native", "source": "direct_api" },
                        "logical_cpu": { "quality": "estimated", "source": "sysinfo" },
                        "memory": { "quality": "native", "source": "direct_api" },
                        "swap": { "quality": "native", "source": "direct_api" },
                        "disk": { "quality": "native", "source": "pdh" },
                        "network": { "quality": "native", "source": "interface_aggregate" }
                    }
                },
                "process_contributors": {
                    "cpu": "BatCave.App",
                    "cpu_quality": { "quality": "estimated", "source": "sysinfo" },
                    "cpu_name_ambiguous": false,
                    "memory": "BatCave.App",
                    "memory_quality": { "quality": "native", "source": "direct_api" },
                    "memory_name_ambiguous": false,
                    "io": "BatCave.App",
                    "io_quality": { "quality": "native", "source": "direct_api" },
                    "io_name_ambiguous": false,
                    "network": null,
                    "network_name_ambiguous": false
                },
                "processes": [],
                "process_view_rows": [],
                "total_process_count": 1,
                "warnings": [{
                    "key": "collector.network_attribution",
                    "publication_seq": 41,
                    "occurred_at_ms": 1700000000100,
                    "category": "collector",
                    "message": "partial process access"
                }]
            }"#,
        )
        .expect("expected JSON parses");
        expected["processes"] = json!([sample_process_json()]);
        expected["process_view_rows"] = json!([sample_process_view_row_json()]);
        expected["overview_rows"] = json!([]);

        assert_eq!(actual, expected);
        assert!(actual.get("seq").is_none());
        assert!(actual.get("ts_ms").is_none());
    }

    #[test]
    fn kernel_pool_tag_always_serializes_driver_candidates() {
        let tag = KernelPoolTag {
            tag: "None".to_string(),
            kind: KernelPoolKind::Paged,
            bytes: 0,
            allocations: 0,
            frees: 0,
            driver_candidates: Vec::new(),
            driver_candidates_pending: false,
        };

        let actual = serde_json::to_value(tag).expect("tag serializes");

        assert_eq!(actual["driver_candidates"], json!([]));
    }

    #[test]
    fn shared_runtime_snapshot_fixture_round_trips_through_rust() {
        let mut expected: serde_json::Value = serde_json::from_str(include_str!(
            "../../scripts/fixtures/runtime-snapshot.v2.json"
        ))
        .expect("shared fixture parses");
        let snapshot: RuntimeSnapshot =
            serde_json::from_value(expected.clone()).expect("shared fixture matches Rust contract");

        // Legacy v2 payloads acquire the new runtime-owned fields on migration.
        expected["overview_rows"] = json!([]);
        expected["health"]["freshness"] = json!("starting");
        expected["health"]["reason_codes"] = json!([]);

        assert_eq!(
            serde_json::to_value(snapshot).expect("snapshot serializes"),
            expected
        );
    }

    #[test]
    fn process_and_group_detail_shapes_are_not_substitutable() {
        let process_row = sample_process_view_row_json();
        let group_row = sample_group_view_row_json();

        assert!(serde_json::from_value::<ProcessViewRow>(process_row.clone()).is_ok());
        assert!(serde_json::from_value::<ProcessViewRow>(group_row.clone()).is_ok());

        let mut process_as_group = process_row;
        process_as_group["kind"] = json!("group");
        assert!(serde_json::from_value::<ProcessViewRow>(process_as_group).is_err());

        let mut group_as_process = group_row;
        group_as_process["kind"] = json!("process");
        assert!(serde_json::from_value::<ProcessViewRow>(group_as_process).is_err());
    }

    #[test]
    fn shared_workload_detail_fixture_round_trips_through_rust() {
        let expected: serde_json::Value = serde_json::from_str(include_str!(
            "../../scripts/fixtures/workload-details.v1.json"
        ))
        .expect("shared workload fixture parses");
        let rows: Vec<ProcessViewRow> =
            serde_json::from_value(expected.clone()).expect("shared workload fixture matches Rust");

        assert_eq!(
            serde_json::to_value(rows).expect("workload fixture serializes"),
            expected
        );
    }

    #[test]
    fn group_detail_rejects_representative_process_fields() {
        let row: ProcessViewRow = serde_json::from_value(sample_group_view_row_json())
            .expect("valid group row deserializes");
        let serialized = serde_json::to_value(row).expect("group row serializes");
        let mut group_row = serialized.clone();
        group_row["representative"] = sample_process_json();
        assert!(serde_json::from_value::<ProcessViewRow>(group_row).is_err());

        let detail = &serialized["detail"];
        for (forbidden, value) in [
            ("pid", json!("1234")),
            ("parent_pid", json!("1000")),
            ("exe", json!("BatCave.App.exe")),
            ("access_state", json!("full")),
            ("process", sample_process_json()),
            ("representative", sample_process_json()),
        ] {
            assert!(
                detail.get(forbidden).is_none(),
                "group detail exposed {forbidden}"
            );
            let mut hostile = serialized.clone();
            hostile["detail"][forbidden] = value;
            let error = serde_json::from_value::<ProcessViewRow>(hostile)
                .expect_err("group detail rejects process fields")
                .to_string();
            assert!(error.contains("unknown field") && error.contains(forbidden));
        }
    }

    #[test]
    fn runtime_settings_serializes_sort_and_direction_as_snake_case() {
        let settings = RuntimeSettings {
            query: RuntimeQuery {
                filter_text: String::new(),
                focus_mode: ProcessFocusMode::All,
                sort_column: SortColumn::MemoryBytes,
                sort_direction: SortDirection::Asc,
                limit: 100,
            },
            metric_window_seconds: 15,
            sample_interval_ms: 1_000,
            paused: false,
            ui_preferences: None,
        };

        let actual = serde_json::to_value(settings).expect("settings serializes");

        assert_eq!(
            actual,
            json!({
                "query": {
                    "filter_text": "",
                    "focus_mode": "all",
                    "sort_column": "memory_bytes",
                    "sort_direction": "asc",
                    "limit": 100
                },
                "metric_window_seconds": 15,
                "sample_interval_ms": 1000,
                "paused": false
            })
        );
    }

    #[test]
    fn runtime_settings_accepts_minimal_persisted_json() {
        let settings: RuntimeSettings = serde_json::from_value(json!({
            "query": {
                "filter_text": "code",
                "sort_column": "cpu_pct",
                "sort_direction": "desc"
            }
        }))
        .expect("minimal persisted settings deserialize");

        assert_eq!(settings.query.filter_text, "code");
        assert_eq!(settings.query.focus_mode, ProcessFocusMode::All);
        assert_eq!(settings.query.sort_column, SortColumn::CpuPct);
        assert_eq!(settings.query.sort_direction, SortDirection::Desc);
        assert_eq!(settings.query.limit, 5000);
        assert_eq!(settings.metric_window_seconds, 60);
        assert!(!settings.paused);
    }

    #[test]
    fn runtime_settings_migrates_legacy_disk_sort_to_io() {
        let settings: RuntimeSettings = serde_json::from_value(json!({
            "query": { "sort_column": "disk_bps" }
        }))
        .expect("legacy I/O sort deserializes");

        assert_eq!(settings.query.sort_column, SortColumn::IoBps);
        assert_eq!(
            serde_json::to_value(settings.query.sort_column).expect("sort serializes"),
            json!("io_bps")
        );
    }

    #[test]
    fn process_contributors_accept_legacy_disk_name_and_publish_only_io() {
        let contributors: ProcessContributorSummary = serde_json::from_value(json!({
            "cpu": null,
            "memory": null,
            "disk": "Writer",
            "network": null
        }))
        .expect("legacy contributor summary deserializes");

        let current = serde_json::to_value(contributors).expect("contributors serialize");

        assert_eq!(current["io"], json!("Writer"));
        assert!(current.get("disk").is_none());
    }

    #[test]
    fn runtime_settings_default_to_attention_triage() {
        let fresh_settings = RuntimeSettings::default();
        assert_eq!(fresh_settings.query.focus_mode, ProcessFocusMode::All);
        assert_eq!(fresh_settings.query.sort_column, SortColumn::Attention);
        assert_eq!(fresh_settings.query.sort_direction, SortDirection::Desc);

        let persisted_settings: RuntimeSettings =
            serde_json::from_value(json!({})).expect("empty persisted settings deserialize");
        assert_eq!(persisted_settings.query.sort_column, SortColumn::Attention);
        assert_eq!(persisted_settings.query.sort_direction, SortDirection::Desc);

        let partial_query_settings: RuntimeSettings = serde_json::from_value(json!({
            "query": {
                "filter_text": "code"
            }
        }))
        .expect("partial persisted query deserializes");
        assert_eq!(partial_query_settings.query.filter_text, "code");
        assert_eq!(
            partial_query_settings.query.focus_mode,
            ProcessFocusMode::All
        );
        assert_eq!(
            partial_query_settings.query.sort_column,
            SortColumn::Attention
        );
        assert_eq!(
            partial_query_settings.query.sort_direction,
            SortDirection::Desc
        );
    }

    #[test]
    fn warm_cache_accepts_legacy_processes_alias_for_rows() {
        let cache: WarmCache = serde_json::from_value(json!({
            "seq": 9,
            "processes": [sample_process_json()]
        }))
        .expect("legacy warm cache deserializes");

        assert_eq!(cache.seq, 9);
        assert_eq!(cache.rows.len(), 1);
        assert_eq!(cache.rows[0].pid, "1234");
        assert_eq!(cache.rows[0].access_state, AccessState::Partial);
    }

    #[test]
    fn process_contract_migrates_disk_named_io_without_republishing_old_semantics() {
        let mut legacy = sample_process_json();
        let object = legacy.as_object_mut().expect("sample process is an object");
        let io_read_total_bytes = object.remove("io_read_total_bytes").unwrap();
        let io_write_total_bytes = object.remove("io_write_total_bytes").unwrap();
        let io_read_bps = object.remove("io_read_bps").unwrap();
        let io_write_bps = object.remove("io_write_bps").unwrap();
        object.insert("disk_read_total_bytes".to_string(), io_read_total_bytes);
        object.insert("disk_write_total_bytes".to_string(), io_write_total_bytes);
        object.insert("disk_read_bps".to_string(), io_read_bps);
        object.insert("disk_write_bps".to_string(), io_write_bps);
        let quality = object
            .get_mut("quality")
            .and_then(serde_json::Value::as_object_mut)
            .expect("quality is an object");
        let io_quality = quality.remove("io").unwrap();
        quality.insert("disk".to_string(), io_quality);

        let process: ProcessSample =
            serde_json::from_value(legacy).expect("legacy process contract deserializes");
        let current = serde_json::to_value(process).expect("current process contract serializes");

        assert_eq!(current["io_read_bps"], json!(7));
        assert!(current.get("disk_read_bps").is_none());
        assert!(current["quality"].get("io").is_some());
        assert!(current["quality"].get("disk").is_none());
    }

    #[test]
    fn runtime_health_default_starts_waiting_for_runtime_loop() {
        let health = RuntimeHealth::default();

        assert_eq!(health.status_summary, "Runtime starting.");
        assert!(health.runtime_loop_enabled);
        assert!(!health.runtime_loop_running);
        assert!(!health.degraded);
        assert_eq!(health.collector_warnings, 0);
        assert_eq!(health.tick_count, 0);
        assert_eq!(health.last_warning, None);
    }

    fn sample_process() -> ProcessSample {
        serde_json::from_value(sample_process_json()).expect("sample process is valid")
    }

    fn sample_process_view_row() -> ProcessViewRow {
        serde_json::from_value(sample_process_view_row_json()).expect("sample view row is valid")
    }

    fn sample_process_view_row_json() -> serde_json::Value {
        json!({
            "kind": "process",
            "detail": {
                "kind": "process",
                "workload_id": "process:1234:1699999999000",
                "process": sample_process_json(),
                "io_bps": 24,
                "network_bps": 0
            },
            "group_key": "batcave.app.exe",
            "group_label": "BatCave.App.exe",
            "group_category": "BatCave",
            "group_count": 1,
            "icon_kind": "batcave",
            "is_child": false,
            "is_grouped": false,
            "attention_label": "steady"
        })
    }

    fn sample_group_view_row_json() -> serde_json::Value {
        json!({
            "kind": "group",
            "detail": {
                "kind": "group",
                "workload_id": "group:batcave.app.exe",
                "group_key": "batcave.app.exe",
                "label": "BatCave.App.exe",
                "category": "BatCave",
                "process_count": 2,
                "cpu_percent": 12.5,
                "memory_bytes": 131_072,
                "io_bps": 48,
                "network_bps": 0,
                "threads": 18,
                "quality": {
                    "cpu": { "quality": "estimated", "source": "process_aggregate" },
                    "memory": { "quality": "native", "source": "process_aggregate" },
                    "io": { "quality": "native", "source": "process_aggregate" },
                    "other_io": { "quality": "unavailable", "source": "process_aggregate", "message": "0 of 2 processes contribute to this aggregate." },
                    "network": { "quality": "unavailable", "source": "process_aggregate", "message": "0 of 2 processes contribute to this aggregate." },
                    "threads": { "quality": "native", "source": "process_aggregate" }
                },
                "coverage": {
                    "cpu": { "available": 2, "total": 2 },
                    "memory": { "available": 2, "total": 2 },
                    "io": { "available": 2, "total": 2 },
                    "other_io": { "available": 0, "total": 2 },
                    "network": { "available": 0, "total": 2 },
                    "threads": { "available": 2, "total": 2 }
                }
            },
            "icon_kind": "batcave",
            "icon_source": "C:\\Program Files\\BatCave\\BatCave.App.exe",
            "example_label": "BatCave.App",
            "attention_label": "CPU activity"
        })
    }

    fn sample_process_json() -> serde_json::Value {
        json!({
            "pid": "1234",
            "parent_pid": "1000",
            "start_time_ms": 1_699_999_999_000_u64,
            "name": "BatCave.App",
            "exe": "C:\\Program Files\\BatCave\\BatCave.App.exe",
            "status": "run",
            "cpu_percent": 8.25,
            "kernel_cpu_percent": 1.5,
            "memory_bytes": 65_536,
            "private_bytes": 32_768,
            "virtual_memory_bytes": 131_072,
            "io_read_total_bytes": 123,
            "io_write_total_bytes": 456,
            "other_io_total_bytes": 789,
            "io_read_bps": 7,
            "io_write_bps": 8,
            "other_io_bps": 9,
            "network_received_bps": 0,
            "network_transmitted_bps": 0,
            "threads": 9,
            "handles": 10,
            "access_state": "partial",
            "quality": {
                "cpu": { "quality": "estimated", "source": "sysinfo" },
                "memory": { "quality": "native", "source": "direct_api" },
                "io": { "quality": "native", "source": "direct_api" },
                "other_io": { "quality": "native", "source": "direct_api" },
                "network": { "quality": "unavailable", "source": "etw", "message": "Waiting for ETW network attribution." },
                "threads": { "quality": "native", "source": "direct_api" },
                "handles": { "quality": "partial", "source": "direct_api" }
            }
        })
    }
}
