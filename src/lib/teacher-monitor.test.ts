import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_MONITOR_CUSTOM_RANGE_DAYS,
  diffShanghaiDays,
  parseStrictDateStr,
  resolveMonitorRange,
  validateMonitorRangeQuery,
} from "./teacher-monitor";

// 2026-12-03T15:22:00+08:00
const FIXED_NOW = new Date("2026-12-03T07:22:00.000Z");

test("resolveMonitorRange resolves preset ranges in Asia/Shanghai", () => {
  const today = resolveMonitorRange({ range: "today" }, FIXED_NOW);
  assert.equal(today.range, "today");
  assert.equal(today.startDate, "2026-12-03");
  assert.equal(today.endDate, "2026-12-03");
  assert.equal(today.days, 1);
  assert.equal(today.label, "今天（2026-12-03）");

  const yesterday = resolveMonitorRange({ range: "yesterday" }, FIXED_NOW);
  assert.equal(yesterday.range, "yesterday");
  assert.equal(yesterday.startDate, "2026-12-02");
  assert.equal(yesterday.endDate, "2026-12-02");
  assert.equal(yesterday.days, 1);

  const sevenDays = resolveMonitorRange({ range: "7d" }, FIXED_NOW);
  assert.equal(sevenDays.range, "7d");
  assert.equal(sevenDays.startDate, "2026-11-27");
  assert.equal(sevenDays.endDate, "2026-12-03");
  assert.equal(sevenDays.days, 7);

  const thirtyDays = resolveMonitorRange({ range: "30d" }, FIXED_NOW);
  assert.equal(thirtyDays.range, "30d");
  assert.equal(thirtyDays.startDate, "2026-11-04");
  assert.equal(thirtyDays.endDate, "2026-12-03");
  assert.equal(thirtyDays.days, 30);
});

test("resolveMonitorRange supports custom multi-day, single-day, and legacy date queries", () => {
  const customMulti = resolveMonitorRange(
    { range: "custom", startDate: "2026-11-20", endDate: "2026-11-25" },
    FIXED_NOW,
  );
  assert.equal(customMulti.range, "custom");
  assert.equal(customMulti.startDate, "2026-11-20");
  assert.equal(customMulti.endDate, "2026-11-25");
  assert.equal(customMulti.days, 6);
  assert.equal(customMulti.label, "2026-11-20 至 2026-11-25（6 天）");

  const customSingle = resolveMonitorRange(
    { range: "custom", startDate: "2026-12-01", endDate: "2026-12-01" },
    FIXED_NOW,
  );
  assert.equal(customSingle.range, "custom");
  assert.equal(customSingle.days, 1);
  assert.equal(customSingle.label, "2026-12-01");

  const legacySingle = resolveMonitorRange(
    { range: "date", date: "2026-12-02" },
    FIXED_NOW,
  );
  assert.equal(legacySingle.range, "custom");
  assert.equal(legacySingle.startDate, "2026-12-02");
  assert.equal(legacySingle.endDate, "2026-12-02");
  assert.equal(legacySingle.days, 1);
  assert.equal(legacySingle.label, "昨天（2026-12-02）");
});

test("resolveMonitorRange defensively swaps reversed dates and clamps > 365 days", () => {
  const swapped = resolveMonitorRange(
    { range: "custom", startDate: "2026-11-25", endDate: "2026-11-20" },
    FIXED_NOW,
  );
  assert.equal(swapped.startDate, "2026-11-20");
  assert.equal(swapped.endDate, "2026-11-25");
  assert.equal(swapped.days, 6);

  const clamped = resolveMonitorRange(
    { range: "custom", startDate: "2025-01-01", endDate: "2026-12-03" },
    FIXED_NOW,
  );
  assert.equal(clamped.endDate, "2026-12-03");
  assert.equal(clamped.days, MAX_MONITOR_CUSTOM_RANGE_DAYS);
  assert.equal(diffShanghaiDays(clamped.startDate, clamped.endDate) + 1, MAX_MONITOR_CUSTOM_RANGE_DAYS);
});

test("parseStrictDateStr and validateMonitorRangeQuery reject invalid dates, ranges, and > 365 day spans", () => {
  assert.equal(parseStrictDateStr("2026-02-28"), "2026-02-28");
  assert.equal(parseStrictDateStr("2026-02-31"), null);
  assert.equal(parseStrictDateStr("2026/12/03"), null);

  assert.equal(validateMonitorRangeQuery({ range: "today" }), null);
  assert.equal(validateMonitorRangeQuery({ range: "all" }), "无效的统计周期参数");
  assert.equal(validateMonitorRangeQuery({ range: "all" }, { allowAll: true }), null);
  assert.equal(validateMonitorRangeQuery({ range: "custom" }), "自定义周期请提供开始日期和结束日期");
  assert.equal(
    validateMonitorRangeQuery({ range: "custom", startDate: "2026-02-31", endDate: "2026-03-02" }),
    "开始日期格式无效，应为 YYYY-MM-DD",
  );
  assert.equal(
    validateMonitorRangeQuery({ range: "custom", startDate: "2026-12-03", endDate: "2026-12-01" }),
    "开始日期不能晚于结束日期",
  );
  assert.equal(
    validateMonitorRangeQuery({ range: "custom", startDate: "2025-11-01", endDate: "2026-12-03" }),
    "自定义日期范围不能超过 365 天",
  );
  assert.equal(
    validateMonitorRangeQuery({ range: "custom", startDate: "2025-12-04", endDate: "2026-12-03" }),
    null,
  );
});
