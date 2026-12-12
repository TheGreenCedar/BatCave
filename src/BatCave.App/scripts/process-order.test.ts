import assert from "node:assert/strict";
import test from "node:test";
import {
  hasSameProcessOrder,
  processViewRowKey,
  processViewRowMetrics,
  countWorkloadRows,
  processCountLabel,
  workloadReading,
  selectedWorkloadDetail,
  shouldHoldProcessOrder,
  settleProcessRanking,
  advanceProcessRanking,
  rankingNearTie,
  ProcessInteraction,
  windowProcessViewRows,
  selectedGroupKey,
  inspectionLabel,
  workloadSelectionMatchesRow,
} from "../src/lib/process.ts";
import type { ProcessViewRow } from "../src/lib/types.ts";

function row(pid: string, cpuPercent: number, startTimeMs = 0): ProcessViewRow {
  return {
    kind: "process",
    detail: {
      kind: "process",
      workload_id: `process:${pid}:${startTimeMs}`,
      process: {
        pid,
        parent_pid: null,
        start_time_ms: startTimeMs,
        name: `${pid}.exe`,
        exe: `C:\\${pid}.exe`,
        status: "running",
        cpu_percent: cpuPercent,
        memory_bytes: 0,
        private_bytes: 0,
        virtual_memory_bytes: 0,
        io_read_total_bytes: 0,
        io_write_total_bytes: 0,
        io_read_bps: 0,
        io_write_bps: 0,
        threads: 1,
        handles: 1,
        access_state: "full",
      },
      io_bps: 0,
      network_bps: 0,
    },
    group_key: `${pid}.exe`,
    group_label: `${pid}.exe`,
    group_category: "Processes",
    group_count: 1,
    icon_kind: "process",
    is_child: false,
    is_grouped: false,
    attention_label: "steady",
  };
}

test("processViewRowKey keeps process identity independent of live values", () => {
  assert.equal(processViewRowKey(row("42", 1)), processViewRowKey(row("42", 99)));
});

test("processViewRowKey treats PID reuse as a new process", () => {
  assert.notEqual(processViewRowKey(row("42", 1, 100)), processViewRowKey(row("42", 1, 200)));
});

test("hasSameProcessOrder detects a live reorder", () => {
  assert.equal(
    hasSameProcessOrder([row("1", 10), row("2", 20)], [row("2", 30), row("1", 40)]),
    false,
  );
});

test("only active Explore interaction holds ranking, passive selection does not", () => {
  assert.equal(shouldHoldProcessOrder({ view: "explore", interacting: true }), true);
  assert.equal(shouldHoldProcessOrder({ view: "explore", interacting: false }), false);
  assert.equal(shouldHoldProcessOrder({ view: "overview", interacting: true }), false);
});

test("pointer exit retains a keyboard interaction until focus also leaves", () => {
  const interaction = new ProcessInteraction();
  assert.equal(interaction.set("pointer", true), true);
  assert.equal(interaction.set("focus", true), true);
  assert.equal(interaction.set("pointer", false), true);
  assert.equal(interaction.set("focus", false), false);
  assert.equal(interaction.set("pointer", true), true);
  assert.equal(interaction.set("focus", false), true);
  assert.equal(interaction.set("pointer", false), false);
});

test("ranking releases on pointer exit and navigation while retaining fresh values and identities", () => {
  const initial = [row("1", 20), row("2", 10)];
  const next = [row("2", 90), row("1", 40)];
  const held = advanceProcessRanking(initial, next, true);
  assert.equal(held.updateAvailable, true);
  assert.deepEqual(held.rows.map(processViewRowKey), initial.map(processViewRowKey));
  assert.deepEqual(
    held.rows.map((row) => processViewRowMetrics(row).cpuPercent),
    [40, 90],
  );
  const released = advanceProcessRanking(held.rows, next, false);
  assert.deepEqual(released.rows, next);
  assert.equal(released.updateAvailable, false);
  const overview = advanceProcessRanking(
    held.rows,
    [],
    shouldHoldProcessOrder({ view: "overview", interacting: true }),
  );
  assert.deepEqual(overview.rows, []);
  assert.equal(overview.updateAvailable, false);
});

test("selection follows identity through reorder and clears on disappearance or PID reuse", () => {
  const selected = processViewRowKey(row("42", 1, 100));
  const reordered = [row("7", 90), row("42", 3, 100)];
  const replacement = [row("42", 3, 200)];

  assert.equal(selectedWorkloadDetail(reordered, selected)?.kind, "process");
  assert.equal(selectedWorkloadDetail([], selected), null);
  assert.equal(selectedWorkloadDetail(replacement, selected), null);
});

test("selection follows a backend-owned group identity through presentation updates", () => {
  const selected = "group:visual studio code";
  const enrichedRows = groupRows("visual studio code", 2);
  const group = enrichedRows[0];
  if (group.kind !== "group") throw new Error("expected group row");
  group.detail.label = "Visual Studio Code";
  group.icon_source = "C:\\Program Files\\Microsoft VS Code\\Code.exe";

  assert.equal(group.detail.workload_id, selected);
  assert.equal(selectedWorkloadDetail(enrichedRows, selected), group.detail);
});

test("result window counts collapsed groups instead of their hidden children", () => {
  const firstGroup = groupRows("first", 4);
  const secondGroup = groupRows("second", 3);
  const thirdGroup = groupRows("third", 2);

  const windowed = windowProcessViewRows([...firstGroup, ...secondGroup, ...thirdGroup], 2);

  assert.deepEqual(
    windowed.filter((value) => value.kind === "group").map((value) => value.detail.group_key),
    ["first", "second"],
  );
  assert.equal(windowed.length, firstGroup.length + secondGroup.length);
  assert.equal(
    windowed.some(
      (value) => (value.kind === "group" ? value.detail.group_key : value.group_key) === "third",
    ),
    false,
  );
});

test("visible workload budgeting preserves later identities behind a large collapsed group", () => {
  const largeGroup = groupRows("large", 220);
  const laterRows = Array.from({ length: 179 }, (_, index) => row(`later-${index}`, 1));
  const selected = processViewRowKey(laterRows.at(-1)!);
  const rawRows = [...largeGroup, ...laterRows];

  const prepared = windowProcessViewRows(rawRows, 180);

  assert.equal(rawRows.indexOf(laterRows.at(-1)!), 399);
  assert.equal(selectedWorkloadDetail(prepared, selected)?.workload_id, selected);
  assert.equal(
    prepared.filter((candidate) => candidate.kind === "group" || !candidate.is_grouped).length,
    180,
  );
  assert.equal(
    prepared.filter((candidate) => candidate.kind === "process" && candidate.group_key === "large")
      .length,
    220,
  );
});

test("child selection highlights its group without pressing the group inspection action", () => {
  const rows = groupRows("workers", 2);
  const group = rows[0];
  const child = rows[1];
  const selection = processViewRowKey(child);

  assert.equal(selectedGroupKey(rows, selection), "workers");
  assert.equal(workloadSelectionMatchesRow(group, selection), false);
  assert.equal(workloadSelectionMatchesRow(child, selection), true);
});

function groupRows(groupKey: string, childCount: number): ProcessViewRow[] {
  const children = Array.from({ length: childCount }, (_, index) => ({
    ...row(`${groupKey}-${index}`, childCount - index),
    group_key: groupKey,
    group_label: `${groupKey}.exe`,
    group_count: childCount,
    is_grouped: true,
  }));
  return [
    {
      kind: "group",
      detail: {
        kind: "group",
        workload_id: `group:${groupKey}`,
        group_key: groupKey,
        label: `${groupKey}.exe`,
        category: "Processes",
        process_count: childCount,
        cpu_percent: childCount,
        memory_bytes: 0,
        io_bps: 0,
        network_bps: 0,
        threads: childCount,
        quality: groupQuality(),
        coverage: groupCoverage(childCount),
      },
      icon_kind: "process",
      attention_label: "steady",
    },
    ...children,
  ];
}

function groupQuality() {
  const quality = { quality: "native" as const, source: "process_aggregate" as const };
  const unavailable = { quality: "unavailable" as const, source: "process_aggregate" as const };
  return {
    cpu: quality,
    memory: quality,
    io: quality,
    other_io: unavailable,
    network: quality,
    threads: quality,
  };
}

function groupCoverage(total: number) {
  const coverage = { available: total, total };
  return {
    cpu: coverage,
    memory: coverage,
    io: coverage,
    other_io: { available: 0, total },
    network: coverage,
    threads: coverage,
  };
}

test("settleProcessRanking keeps an adjacent swap stable inside the settle interval", () => {
  const current = [row("1", 10), row("2", 9), row("3", 8)];
  const incoming = [row("2", 10), row("1", 9), row("3", 8)];
  const settled = settleProcessRanking(current, incoming, 5_000, 1_000, 10_000, cpuNearTie);
  assert.deepEqual(settled.rows.map(processViewRowKey), current.map(processViewRowKey));
  assert.equal(settled.rows[0], incoming[1]);
  assert.equal(settled.settledAt, 1_000);
});

test("settleProcessRanking adopts the incoming order after the settle interval", () => {
  const current = [row("1", 10), row("2", 9), row("3", 8)];
  const incoming = [row("2", 10), row("1", 9), row("3", 8)];
  const settled = settleProcessRanking(current, incoming, 11_000, 1_000, 10_000, cpuNearTie);
  assert.deepEqual(settled.rows.map(processViewRowKey), incoming.map(processViewRowKey));
  assert.equal(settled.settledAt, 11_000);
});

test("a large change reorders the list even across several neighbors", () => {
  const current = [row("1", 10), row("2", 9), row("3", 8)];
  const incoming = [row("3", 80), row("1", 9), row("2", 8)];
  const settled = settleProcessRanking(current, incoming, 5_000, 1_000, 10_000, cpuNearTie);
  assert.deepEqual(settled.rows.map(processViewRowKey), incoming.map(processViewRowKey));
  assert.equal(settled.settledAt, 5_000);
});

test("settleProcessRanking inserts a new row at its incoming position without reordering", () => {
  const current = [row("1", 10), row("2", 9), row("3", 8)];
  const incoming = [row("1", 10), row("4", 9.5), row("2", 9), row("3", 8)];
  const settled = settleProcessRanking(current, incoming, 5_000, 1_000, 10_000, cpuNearTie);
  assert.deepEqual(settled.rows.map(processViewRowKey), [
    "process:1:0",
    "process:4:0",
    "process:2:0",
    "process:3:0",
  ]);
  assert.equal(settled.rows[0], incoming[0]);
  assert.equal(settled.settledAt, 1_000);
});

test("settleProcessRanking drops a removed row without reordering the rest", () => {
  const current = [row("1", 10), row("2", 9), row("3", 8)];
  const incoming = [row("1", 10), row("3", 8)];
  const settled = settleProcessRanking(current, incoming, 5_000, 1_000, 10_000, cpuNearTie);
  assert.deepEqual(settled.rows.map(processViewRowKey), ["process:1:0", "process:3:0"]);
  assert.equal(settled.settledAt, 1_000);
});

test("settleProcessRanking measures displacement only among common rows", () => {
  const current = [row("1", 10), row("2", 9), row("3", 8), row("4", 7)];
  const incoming = [row("2", 9), row("1", 10), row("4", 7)];
  const settled = settleProcessRanking(current, incoming, 5_000, 1_000, 10_000, cpuNearTie);
  assert.deepEqual(settled.rows.map(processViewRowKey), [
    "process:1:0",
    "process:2:0",
    "process:4:0",
  ]);
  assert.equal(settled.settledAt, 1_000);
});

const cpuNearTie = (a: ProcessViewRow, b: ProcessViewRow) =>
  rankingNearTie(2)(processViewRowMetrics(a).cpuPercent, processViewRowMetrics(b).cpuPercent);

test("settleProcessRanking re-sorts a large inversion immediately when near-tie is provided", () => {
  const quiet = row("1", 23);
  const busy = row("2", 182);
  const settled = settleProcessRanking(
    [quiet, busy],
    [busy, quiet],
    5_000,
    1_000,
    10_000,
    cpuNearTie,
  );
  assert.deepEqual(settled.rows.map(processViewRowKey), ["process:2:0", "process:1:0"]);
  assert.equal(settled.settledAt, 5_000);
});

test("settleProcessRanking holds a near-tie inversion inside the settle interval", () => {
  const a = row("1", 20.0);
  const b = row("2", 21.0);
  const settled = settleProcessRanking([a, b], [b, a], 5_000, 1_000, 10_000, cpuNearTie);
  assert.deepEqual(settled.rows.map(processViewRowKey), ["process:1:0", "process:2:0"]);
  assert.equal(settled.settledAt, 1_000);
});

test("settleProcessRanking applies the near-tie floor to memory-sized values", () => {
  const mib = 1024 * 1024;
  const memoryNearTie = (a: ProcessViewRow, b: ProcessViewRow) =>
    rankingNearTie(32 * mib)(
      processViewRowMetrics(a).memoryBytes,
      processViewRowMetrics(b).memoryBytes,
    );
  const a = row("1", 0);
  if (a.kind === "process") a.detail.process.memory_bytes = 1024 * mib;
  const b = row("2", 0);
  if (b.kind === "process") b.detail.process.memory_bytes = 1024 * mib + 20 * mib;
  const held = settleProcessRanking([a, b], [b, a], 5_000, 1_000, 10_000, memoryNearTie);
  assert.deepEqual(held.rows.map(processViewRowKey), ["process:1:0", "process:2:0"]);

  const far = row("3", 0);
  if (far.kind === "process") far.detail.process.memory_bytes = 1024 * mib + 400 * mib;
  const adopted = settleProcessRanking([a, far], [far, a], 5_000, 1_000, 10_000, memoryNearTie);
  assert.deepEqual(adopted.rows.map(processViewRowKey), ["process:3:0", "process:1:0"]);
  assert.equal(adopted.settledAt, 5_000);
});

test("held ranking keeps vanished rows in place as ghosts", () => {
  const initial = [row("1", 30), row("2", 20), row("3", 10)];
  const next = [row("1", 90), row("3", 80)];
  const held = advanceProcessRanking(initial, next, true);

  assert.deepEqual(held.rows.map(processViewRowKey), ["process:1:0", "process:2:0", "process:3:0"]);
  // The ghost reuses the last known row object rather than incoming data.
  assert.equal(held.rows[1], initial[1]);
  assert.deepEqual([...held.staleKeys], ["process:2:0"]);
  assert.equal(held.updateAvailable, true);
});

test("releasing a held ranking drops ghost rows", () => {
  const initial = [row("1", 30), row("2", 20)];
  const next = [row("1", 90)];
  const held = advanceProcessRanking(initial, next, true);
  const released = advanceProcessRanking(held.rows, next, false);

  assert.deepEqual(released.rows.map(processViewRowKey), ["process:1:0"]);
  assert.equal(released.staleKeys.size, 0);
  assert.equal(released.updateAvailable, false);
});

test("a new arrival waits for release instead of expanding the held list", () => {
  const initial = [row("1", 30), row("2", 20)];
  const next = [row("1", 90), row("4", 80)];
  const held = advanceProcessRanking(initial, next, true);

  assert.deepEqual(held.rows.map(processViewRowKey), ["process:1:0", "process:2:0"]);
  assert.deepEqual([...held.staleKeys], ["process:2:0"]);
  assert.deepEqual(advanceProcessRanking(held.rows, next, false).rows, next);
});

test("non-interacting updates adopt the incoming order every tick", () => {
  // The backend order is already smoothed, so no throttle or settle applies here.
  const current = [row("1", 10), row("2", 9), row("3", 8)];
  const incoming = [row("3", 90), row("1", 9), row("2", 8)];
  const adopted = advanceProcessRanking(current, incoming, false);
  assert.deepEqual(adopted.rows, incoming);
  assert.equal(adopted.updateAvailable, false);
  assert.equal(adopted.staleKeys.size, 0);
});

test("a live job falling from first to 181st stays fresh while its position is held", () => {
  const jobs = Array.from({ length: 181 }, (_, index) => row(String(index), 181 - index));
  const first = windowProcessViewRows(jobs, 180);
  const last = row("0", 0);
  const next = [...jobs.slice(1), last];
  const held = advanceProcessRanking(first, next, true, 180);
  assert.equal(held.rows.length, 180);
  assert.equal(held.rows[0], last);
  assert.equal(held.staleKeys.size, 0);
  assert.equal(held.updateAvailable, true);
  assert.deepEqual(advanceProcessRanking(held.rows, next, false, 180).rows, jobs.slice(1));
});

test("a reused PID or regrouped process cannot lend a held row its readings", () => {
  const original = row("42", 30, 100);
  const grouped = { ...original, is_grouped: true, group_key: "other" };
  for (const replacement of [row("42", 96, 200), grouped]) {
    const held = advanceProcessRanking([original], [replacement], true);
    assert.equal(held.rows[0], original);
    assert.equal(held.updateAvailable, true);
    assert.ok(held.staleKeys.has(processViewRowKey(original)));
    assert.deepEqual(workloadReading(original, "cpu", true), { label: "Previous", title: "" });
    assert.equal(workloadReading(original, "memory", true).label, "—");
  }
  assert.equal(
    processCountLabel(812, 850, "all", "", 180),
    "180 of 812 workloads · 850 processes sampled",
  );
});

test("a moved process follows its new group while the old listing stays inspectable", () => {
  const old = groupRows("editors-v1", 3);
  const current = groupRows("editors-v2", 3);
  const destination = groupRows("servers-v2", 2);
  const moved = old[3];
  if (moved.kind !== "process") throw new Error("expected process");
  destination[1] = { ...moved, group_key: "servers-v2", group_count: 2 };
  const incoming = [...current, ...destination];
  const held = advanceProcessRanking(old, incoming, true, 180);
  assert.deepEqual(held.rows, old);
  assert.equal(selectedGroupKey(incoming, processViewRowKey(moved)), "servers-v2");
  assert.equal(
    inspectionLabel(held.rows[0], true),
    "Inspect editors-v1.exe group. Previous listing",
  );
  assert.deepEqual(held.staleKeys, new Set(old.map(processViewRowKey)));
  assert.equal(countWorkloadRows(held.rows, held.staleKeys), 0);
  assert.deepEqual(advanceProcessRanking(held.rows, incoming, false, 180).rows, incoming);
});

test("paging reaches every workload and keeps group children with their parent", () => {
  const rows = [
    ...groupRows("one", 3),
    row("2", 5),
    ...groupRows("last", 4),
    row("4", 0),
    row("5", 10),
  ];
  const pages = [0, 2, 4].flatMap((offset) => windowProcessViewRows(rows, 2, offset));
  assert.deepEqual(pages, rows);
  const second = advanceProcessRanking([], rows, false, 2, 2);
  assert.deepEqual(second.rows, [...groupRows("last", 4), row("4", 0)]);
});

test("individual mode lists each PID once, sorts across families and filters out unrelated siblings", async () => {
  const { individualRows } = await import("../src/lib/process.ts");
  const family = groupRows("app", 3);
  const rows = [row("9845", 4), ...family];
  const ids = individualRows(rows, "name", "asc", "").map(processViewRowKey);
  assert.equal(ids.length, 4);
  assert.equal(new Set(ids).size, 4);
  const match = individualRows(rows, "cpu", "desc", "9845");
  assert.deepEqual(match.map(processViewRowKey), [processViewRowKey(rows[0])]);
  const all = individualRows(rows, "cpu", "desc", "");
  assert.equal(countWorkloadRows(all), 4);
  for (const r of all) assert.equal(r.kind === "process" && !r.is_grouped, true);
});

test("same-named groups show the root PID even when a child ranks above it", async () => {
  const { labelRepeatedGroups } = await import("../src/lib/protocol/runtimeAdapter.ts");
  const a = groupRows("one", 2);
  const b = groupRows("two", 2);
  const single = groupRows("other", 2);
  if (a[0].kind !== "group" || b[0].kind !== "group" || single[0].kind !== "group")
    throw new Error("missing group");
  a[0].detail.label = b[0].detail.label = "runtime";
  for (const family of [a, b, single]) if (family[1].kind === "process") family[1].is_child = true;
  labelRepeatedGroups([...a, ...b, ...single]);
  assert.equal(a[0].root_pid, "one-1");
  assert.equal(b[0].root_pid, "two-1");
  assert.equal(single[0].root_pid, undefined);
  assert.match(inspectionLabel(a[0], false), /PID one-1/);
});
