import type { SystemHistoryPoint } from "./types.ts";

export function historyGapPoints(
  points: SystemHistoryPoint[],
  afterSeq: number,
  beforeSeq: number,
): SystemHistoryPoint[] {
  return points.filter((point) => point.sample_seq > afterSeq && point.sample_seq < beforeSeq);
}

export function combineSeries(left: number[], right: number[]): number[] {
  const length = Math.max(left.length, right.length);
  const leftOffset = length - left.length;
  const rightOffset = length - right.length;
  return Array.from(
    { length },
    (_, index) => (left[index - leftOffset] ?? 0) + (right[index - rightOffset] ?? 0),
  );
}

export function percentage(value: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, (value / total) * 100));
}

export function boundedPercent(value: number): number {
  return Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
}

export function maxRate(points: number[], fallback: number): number {
  return Math.max(fallback, Math.max(...points, 0) * 1.2);
}
