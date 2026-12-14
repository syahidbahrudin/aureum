import assert from "node:assert/strict";
import test from "node:test";
import { dayKeys, dayLabel, fillDays, runStatus, windowStart } from "./dashboard-stats";

test("dayKeys ends on the UTC day of now and runs oldest first", () => {
  const now = new Date("2026-12-14T23:30:00+08:00"); // 15:30 UTC on Dec 14
  assert.deepEqual(dayKeys(now, 3), ["2026-12-12", "2026-12-13", "2026-12-14"]);
  assert.deepEqual(dayKeys(new Date("2026-03-01T00:10:00Z"), 2), ["2026-02-28", "2026-03-01"]);
});

test("windowStart is midnight UTC of the oldest day", () => {
  assert.equal(
    windowStart(new Date("2026-12-14T15:30:00Z"), 14).toISOString(),
    "2026-12-01T00:00:00.000Z",
  );
});

test("dayLabel", () => {
  assert.equal(dayLabel("2026-12-04"), "Dec 4");
});

test("fillDays keeps every day and fills quiet days with zero", () => {
  const keys = ["2026-12-12", "2026-12-13", "2026-12-14"];
  const points = fillDays(keys, [{ day: "2026-12-13", new: 4, failed: 1 }], { new: 0, failed: 0 });
  assert.deepEqual(points, [
    { date: "Dec 12", new: 0, failed: 0 },
    { date: "Dec 13", new: 4, failed: 1 },
    { date: "Dec 14", new: 0, failed: 0 },
  ]);
});

test("fillDays ignores rows outside the window", () => {
  const points = fillDays(["2026-12-14"], [{ day: "2026-11-01", count: 9 }], { count: 0 });
  assert.deepEqual(points, [{ date: "Dec 14", count: 0 }]);
});

test("runStatus", () => {
  assert.equal(runStatus("running", 0), "running");
  assert.equal(runStatus("failed", 0), "failed");
  assert.equal(runStatus("succeeded", 0), "success");
  assert.equal(runStatus("succeeded", 2), "partial");
});
