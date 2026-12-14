import type { IngestRunStatus } from "@/lib/types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC calendar days, oldest first, ending with the day that contains `now`. */
export function dayKeys(now: Date, days: number): string[] {
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    keys.push(new Date(end - i * DAY_MS).toISOString().slice(0, 10));
  }
  return keys;
}

/** Start of the oldest day returned by `dayKeys(now, days)`. */
export function windowStart(now: Date, days: number): Date {
  return new Date(`${dayKeys(now, days)[0]}T00:00:00.000Z`);
}

/** "2026-12-14" -> "Dec 14" */
export function dayLabel(key: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${key}T00:00:00.000Z`));
}

/**
 * One point per day, in `keys` order. Days with no row get `empty`, so a quiet
 * day reads as zero instead of disappearing from the chart.
 */
export function fillDays<T extends object>(
  keys: string[],
  rows: Array<{ day: string } & T>,
  empty: T,
): Array<{ date: string } & T> {
  const byDay = new Map(rows.map(({ day, ...rest }) => [day, rest as unknown as T]));
  return keys.map((key) => ({ date: dayLabel(key), ...(byDay.get(key) ?? empty) }));
}

/** Maps a stored run to the dashboard's status. A finished run with failures is partial. */
export function runStatus(
  status: "running" | "succeeded" | "failed",
  failedCount: number,
): IngestRunStatus {
  if (status === "running") return "running";
  if (status === "failed") return "failed";
  return failedCount > 0 ? "partial" : "success";
}
