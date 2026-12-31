<script lang="ts">
  import { metricPresentation } from "../../telemetryPresentation";
  import { machineReading } from "../../monitor";
  import MiniChart from "../../MiniChart.svelte";
  import {
    displayMetricValue,
    displayAccountingMetricValue,
    driverCandidateLabel,
    formatBytes,
    formatPercent,
    logicalCpuMetricQuality,
    optionalBytes,
    poolKindLabel,
    poolTagKey,
    poolTagBytesValue,
  } from "../../format";
  import type { DetailMode } from "../metrics/types";
  import type { ChartPalette } from "../../themes";
  import type { PlatformPresentation } from "../../platformPresentation";
  import type {
    RuntimeSnapshot,
    SystemMemoryAccounting,
    SystemMetricQuality,
    SystemHistoryPoint,
  } from "../../types";

  export let detailMode: DetailMode;
  export let snapshot: RuntimeSnapshot;
  export let points: SystemHistoryPoint[];
  export let pollIntervalMs: number;
  export let activeTheme: ChartPalette;
  export let presentation: PlatformPresentation;
  export let sequence: number | null;

  let systemQuality: SystemMetricQuality;
  $: sample = sequence === null ? snapshot : points.find((point) => point.sample_seq === sequence);
  $: system = sample?.system ?? snapshot.system;
  $: sampledAt = sample?.sampled_at_ms ?? null;
  $: systemQuality = system.quality ?? {};
  $: memoryAccounting = system.memory_accounting;
  $: topKernelPoolTags = [...(memoryAccounting?.kernel_pool_tags ?? [])]
    .sort((left, right) => (right.bytes ?? -1) - (left.bytes ?? -1))
    .slice(0, 8);
  $: swapPercent = sample ? machineReading(sample, "swap") : null;
  $: hasCommit = (memoryAccounting?.commit_limit_bytes ?? 0) > 0;
  $: commitPercent = percent(
    memoryAccounting?.commit_used_bytes ?? 0,
    memoryAccounting?.commit_limit_bytes ?? 0,
  );
  $: logicalCpuQuality = logicalCpuMetricQuality(systemQuality);
  $: logicalCpuValue = <T>(value: T, formatter: (value: T) => string) =>
    displayMetricValue(value, logicalCpuQuality, sampledAt, formatter);
  $: logicalCpuCanDisplay = metricPresentation(
    logicalCpuQuality,
    sequence === null ? snapshot.health.freshness : "live",
    sampledAt !== null,
  ).canDisplay;
  $: memoryValue = <T>(value: T, formatter: (value: T) => string) =>
    displayMetricValue(value, systemQuality.memory, sampledAt, formatter);
  $: diskValue = <T>(value: T, formatter: (value: T) => string) =>
    displayMetricValue(value, systemQuality.disk, sampledAt, formatter);
  $: networkValue = <T>(value: T, formatter: (value: T) => string) =>
    displayMetricValue(value, systemQuality.network, sampledAt, formatter);
  $: accountingValue = <T>(
    key: keyof NonNullable<SystemMemoryAccounting["quality"]>,
    value: T | null | undefined,
    formatter: (value: T) => string,
  ) => displayAccountingMetricValue(value, memoryAccounting?.quality?.[key], formatter);
  $: commitLoadValue = accountingValue(
    "commit_used_bytes",
    memoryAccounting?.commit_used_bytes === null ||
      memoryAccounting?.commit_used_bytes === undefined
      ? null
      : commitPercent,
    formatPercent,
  );

  function percent(value: number, total: number): number {
    return total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0;
  }
</script>

{#if sample}
  <section class="system-detail" aria-label="Resource detail view">
    {#if detailMode === "cpu"}
      <section class="core-distribution" aria-labelledby="core-distribution-title">
        <header>
          <h3 id="core-distribution-title">Logical cores</h3>
          <span>
            {logicalCpuCanDisplay && system.logical_cpu_percent.length
              ? system.logical_cpu_percent.length
              : "Unavailable"}
          </span>
        </header>
        <div class="core-bars">
          {#each logicalCpuCanDisplay ? system.logical_cpu_percent : [] as load, index}
            <div class="core-bar" class:hot={load >= 75}>
              <span>Core {index + 1}</span>
              <i><b style={`width: ${Math.min(100, Math.max(0, load))}%`}></b></i>
              <strong>{logicalCpuValue(load, formatPercent)}</strong>
            </div>
          {/each}
        </div>
      </section>
    {:else if detailMode === "memory"}
      <div class="detail-summary compact-summary" aria-label="Memory summary">
        <div>
          <span>Used</span><strong>{memoryValue(system.memory_used_bytes, formatBytes)}</strong>
        </div>
        <div>
          <span>Available</span>
          <strong>{memoryValue(system.memory_available_bytes, optionalBytes)}</strong>
        </div>
        {#if hasCommit}
          <div><span>Commit load</span><strong>{commitLoadValue}</strong></div>
          <div>
            <span>Commit limit</span>
            <strong>
              {accountingValue(
                "commit_limit_bytes",
                memoryAccounting?.commit_limit_bytes,
                formatBytes,
              )}
            </strong>
          </div>
        {/if}
      </div>
      {#if swapPercent !== null}
        <details class="ui-disclosure technical-disclosure">
          <summary>Swap load · {formatPercent(swapPercent)}</summary>
          <div class="swap-history">
            <MiniChart
              {points}
              {pollIntervalMs}
              metric="swap"
              max={100}
              stroke={activeTheme.swapStroke}
            />
          </div>
        </details>
      {:else if !hasCommit}
        <small title={systemQuality.swap?.message}>Swap usage unavailable</small>
      {/if}
      {#if memoryAccounting}
        <details class="ui-disclosure technical-disclosure">
          <summary>Memory accounting</summary>
          <dl class="diagnostic-grid">
            <div>
              <dt>{presentation.memoryLabel}</dt>
              <dd>
                {accountingValue(
                  "process_working_set_bytes",
                  memoryAccounting.process_working_set_bytes,
                  formatBytes,
                )}
              </dd>
            </div>
            <div>
              <dt>{presentation.privateMemoryLabel}</dt>
              <dd>
                {accountingValue(
                  "process_private_bytes",
                  memoryAccounting.process_private_bytes,
                  formatBytes,
                )}
              </dd>
            </div>
            <div>
              <dt>Blocked rows</dt>
              <dd>
                {accountingValue(
                  "denied_process_count",
                  memoryAccounting.denied_process_count,
                  String,
                )}
              </dd>
            </div>
            <div>
              <dt>Commit used</dt>
              <dd>
                {accountingValue(
                  "commit_used_bytes",
                  memoryAccounting.commit_used_bytes,
                  formatBytes,
                )}
              </dd>
            </div>
            <div>
              <dt>Commit limit</dt>
              <dd>
                {accountingValue(
                  "commit_limit_bytes",
                  memoryAccounting.commit_limit_bytes,
                  formatBytes,
                )}
              </dd>
            </div>
            <div>
              <dt>Kernel paged</dt>
              <dd>
                {accountingValue(
                  "kernel_paged_pool_bytes",
                  memoryAccounting.kernel_paged_pool_bytes,
                  formatBytes,
                )}
              </dd>
            </div>
            <div>
              <dt>Kernel nonpaged</dt>
              <dd>
                {accountingValue(
                  "kernel_nonpaged_pool_bytes",
                  memoryAccounting.kernel_nonpaged_pool_bytes,
                  formatBytes,
                )}
              </dd>
            </div>
          </dl>
          {#if topKernelPoolTags.length > 0}
            <div class="compact-pool-list">
              {#each topKernelPoolTags as tag (poolTagKey(tag))}
                <div>
                  <span><b>{tag.tag}</b> {poolKindLabel(tag.kind)}</span>
                  <strong>{poolTagBytesValue(tag)}</strong>
                  <small>{driverCandidateLabel(tag)}</small>
                </div>
              {/each}
            </div>
          {/if}
        </details>
      {/if}
    {:else if detailMode === "disk"}
      <div class="detail-summary compact-summary" aria-label="Disk summary">
        <div>
          <span>Read total</span><strong>
            {diskValue(system.disk_read_total_bytes, formatBytes)}
          </strong>
        </div>
        <div>
          <span>Write total</span><strong>
            {diskValue(system.disk_write_total_bytes, formatBytes)}
          </strong>
        </div>
      </div>
    {:else}
      <div class="detail-summary compact-summary" aria-label="Network summary">
        <div>
          <span>Received</span><strong>
            {networkValue(system.network_received_total_bytes, formatBytes)}
          </strong>
        </div>
        <div>
          <span>Sent</span><strong>
            {networkValue(system.network_transmitted_total_bytes, formatBytes)}
          </strong>
        </div>
      </div>
    {/if}
  </section>
{/if}

<style>
  .swap-history {
    height: 92px;
    margin-bottom: var(--space-3);
  }

  small {
    display: block;
    color: var(--text-muted);
    font-size: var(--text-xs);
    margin-bottom: var(--space-3);
  }
</style>
