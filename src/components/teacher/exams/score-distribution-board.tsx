"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Lock, Unlock } from "lucide-react";
import { BarChart, type BarChartDatum } from "@/components/arc/bar-chart/bar-chart";
import { DonutChart, type DonutChartDatum } from "@/components/arc/donut-chart/donut-chart";
import {
  ResizablePanel,
  ResizablePanels,
} from "@/components/arc/resizable-panels/resizable-panels";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { useMediaMatch } from "@/components/teacher/use-media-match";
import type { ExamStats, StudentRow } from "@/lib/stats";
import styles from "./score-distribution-board.module.css";

const LAYOUT_STORAGE_KEY = "teacher-exam-stats-dist-layout-v2";
const DEFAULT_LAYOUT = [27, 45, 28] as const;

const BUCKET_DEFS = [
  { range: "0-59", min: 0, max: 60 },
  { range: "60-69", min: 60, max: 70 },
  { range: "70-79", min: 70, max: 80 },
  { range: "80-89", min: 80, max: 90 },
  { range: "90-100", min: 90, max: Infinity },
] as const;

function bucketColorOf(range: string): string {
  switch (range) {
    case "0-59":
      return "var(--danger)";
    case "60-69":
      return "color-mix(in oklab, var(--warning) 58%, var(--danger))";
    case "70-79":
      return "var(--warning)";
    case "80-89":
      return "var(--info)";
    case "90-100":
      return "var(--success)";
    default:
      return "var(--accent-strong)";
  }
}

function fmtScore(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function subscribeLayoutStorage(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === LAYOUT_STORAGE_KEY) callback();
  };
  const onCustom = () => callback();
  window.addEventListener("storage", onStorage);
  window.addEventListener("teacher-dist-layout", onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("teacher-dist-layout", onCustom);
  };
}

function readLayoutSnapshot(): string | null {
  try {
    return window.localStorage.getItem(LAYOUT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function parseSavedLayout(raw: string | null): [number, number, number] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.length === 3 &&
      parsed.every((v) => typeof v === "number" && Number.isFinite(v) && v >= 10)
    ) {
      return [parsed[0], parsed[1], parsed[2]];
    }
    return null;
  } catch {
    return null;
  }
}

function scoreToneOf(score: number, maxScore: number): "danger" | "warning" | "success" {
  const ratio = maxScore > 0 ? score / maxScore : 0;
  if (ratio < 0.6) return "danger";
  if (ratio < 0.8) return "warning";
  return "success";
}

export function ScoreDistributionBoard({
  stats,
  onSelectStudent,
}: {
  stats: ExamStats;
  onSelectStudent: (student: StudentRow) => void;
}) {
  const isWideDesktop = useMediaMatch("(min-width: 1024px)", true);
  const rawSavedLayout = useSyncExternalStore(
    subscribeLayoutStorage,
    readLayoutSnapshot,
    () => null,
  );
  const savedLayout = useMemo(() => parseSavedLayout(rawSavedLayout), [rawSavedLayout]);

  const contextKey = `${stats.selectedClassId ?? "all"}:${stats.submittedCount}:${stats.maxScore}`;
  const [prevContextKey, setPrevContextKey] = useState(contextKey);
  const [hoveredBucketKey, setHoveredBucketKey] = useState<string | null>(null);
  const [pinnedBucketKey, setPinnedBucketKey] = useState<string | null>(null);
  const [mobileChartView, setMobileChartView] = useState<"donut" | "bar">("donut");

  if (prevContextKey !== contextKey) {
    setPrevContextKey(contextKey);
    setHoveredBucketKey(null);
    setPinnedBucketKey(null);
  }

  useEffect(() => {
    if (pinnedBucketKey === null) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setPinnedBucketKey(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pinnedBucketKey]);

  const studentsByBucket = useMemo(() => {
    const map = new Map<string, StudentRow[]>();
    for (const def of BUCKET_DEFS) {
      map.set(def.range, []);
    }
    for (const s of stats.students) {
      if (!s.submitted) continue;
      const pct = stats.maxScore > 0 ? ((s.score ?? 0) / stats.maxScore) * 100 : 0;
      const idx = BUCKET_DEFS.findIndex((b) => pct >= b.min && pct < b.max);
      const target = BUCKET_DEFS[idx === -1 ? BUCKET_DEFS.length - 1 : idx]!;
      map.get(target.range)!.push(s);
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) =>
          (b.score ?? 0) - (a.score ?? 0) ||
          a.studentNo.localeCompare(b.studentNo, "en", { numeric: true }),
      );
    }
    return map;
  }, [stats.students, stats.maxScore]);

  const defaultBucketKey = useMemo(() => {
    let bestKey = "90-100";
    let bestCount = -1;
    for (const b of stats.scoreBuckets) {
      if (b.count > 0 && b.count >= bestCount) {
        bestCount = b.count;
        bestKey = b.range;
      }
    }
    return bestKey;
  }, [stats.scoreBuckets]);

  const effectiveBucketKey = pinnedBucketKey ?? hoveredBucketKey ?? defaultBucketKey;

  const donutData = useMemo<DonutChartDatum[]>(
    () =>
      stats.scoreBuckets.map((b) => {
        const toneColor = bucketColorOf(b.range);
        return {
          key: b.range,
          label: `${b.range} 分段`,
          value: b.count,
          color: toneColor,
          labelColor: toneColor,
        };
      }),
    [stats.scoreBuckets],
  );

  const barData = useMemo<BarChartDatum[]>(
    () =>
      stats.scoreBuckets.map((b) => ({
        key: b.range,
        label: `${b.range} 分段`,
        axisLabel: b.range,
        value: b.count,
        labelColor: bucketColorOf(b.range),
      })),
    [stats.scoreBuckets],
  );

  const activeBucketStudents = studentsByBucket.get(effectiveBucketKey) ?? [];
  const activeBucketCount = activeBucketStudents.length;
  const activeBucketShare =
    stats.submittedCount > 0 ? Math.round((activeBucketCount / stats.submittedCount) * 100) : 0;

  function handleHoverKeyChange(key: string | null) {
    if (pinnedBucketKey !== null) return;
    if (key !== null) {
      setHoveredBucketKey(key);
    }
  }

  function handleSelectKey(key: string) {
    setPinnedBucketKey((prev) => (prev === key ? null : key));
  }

  function handleLayoutChange(sizes: number[]) {
    if (sizes.length !== 3) return;
    try {
      window.localStorage.setItem(
        LAYOUT_STORAGE_KEY,
        JSON.stringify(sizes.map((s) => Math.round(s * 10) / 10)),
      );
      window.dispatchEvent(new Event("teacher-dist-layout"));
    } catch {
      // ignore storage errors in private mode
    }
  }

  const studentPaneContent = (
    <div className={styles.studentsPane}>
      <div className={styles.studentsPaneHead}>
        <span className={styles.bucketTitle} style={{ color: bucketColorOf(effectiveBucketKey) }}>
          {effectiveBucketKey} 分段
        </span>
        <span className={styles.bucketStats}>
          {activeBucketCount} 人 · {activeBucketShare}%
        </span>
      </div>

      {activeBucketStudents.length === 0 ? (
        <div className={styles.emptyPane}>该分数段暂无学生</div>
      ) : (
        <ScrollArea
          className={styles.studentsScroll}
          viewportClassName={styles.studentsScrollViewport}
          fade={12}
          label={`${effectiveBucketKey} 分段学生名单`}
        >
          <div className={styles.studentList}>
            {activeBucketStudents.map((stu) => {
              const score = stu.score ?? 0;
              const tone = scoreToneOf(score, stats.maxScore);
              return (
                <button
                  key={stu.studentId}
                  type="button"
                  className={styles.studentItem}
                  onClick={() => onSelectStudent(stu)}
                >
                  <span className={styles.studentIdentity}>
                    <span className={styles.studentName}>{stu.name}</span>
                    <span className={styles.studentNo}>{stu.studentNo}</span>
                  </span>
                  <span className={styles.studentScore} data-tone={tone}>
                    {fmtScore(score)} / {fmtScore(stats.maxScore)}
                  </span>
                </button>
              );
            })}
          </div>
        </ScrollArea>
      )}
    </div>
  );

  const initialShares = savedLayout ?? DEFAULT_LAYOUT;

  return (
    <section className={styles.card} aria-label="分数段分布">
      <div className={styles.cardHeader}>
        <div className={styles.headerLeft}>
          <h2 className={styles.sectionTitle}>分数段分布</h2>
          <span className={styles.headerHint}>
            {isWideDesktop
              ? "滑过扇区或柱子联动查看学生，点击锁定分段，拖拽分隔线可调比例"
              : "点击扇区或柱子查看各分段占比"}
          </span>
        </div>

        <div className={styles.headerRight}>
          {isWideDesktop && pinnedBucketKey !== null && (
            <button
              type="button"
              className={styles.lockBtn}
              onClick={() => setPinnedBucketKey(null)}
              aria-label={`取消锁定 ${pinnedBucketKey} 分段`}
            >
              <Lock size={12} strokeWidth={1.75} aria-hidden={true} />
              <span>已锁定 {pinnedBucketKey} · 解锁</span>
              <Unlock size={12} strokeWidth={1.75} aria-hidden={true} />
            </button>
          )}
        </div>
      </div>

      {isWideDesktop ? (
        <div className={styles.splitShell}>
          <ResizablePanels
            key={savedLayout ? "restored" : "default"}
            label="分数段分布三栏联动"
            className={styles.splitGroup}
            onLayoutChange={handleLayoutChange}
          >
            <ResizablePanel
              id="dist-donut"
              label="分段占比环形图"
              defaultSize={initialShares[0]}
              minSize={188}
              maxSize={340}
            >
              <div className={styles.donutPane}>
                <DonutChart
                  className={styles.donutFigure}
                  data={donutData}
                  label="分数段占比"
                  totalLabel="已交卷"
                  unit="人"
                  centerPrimary="share"
                  size={180}
                  thickness={20}
                  legend={false}
                  groupBelow={0}
                  maxSegments={6}
                  activeKey={effectiveBucketKey}
                  onHoverKeyChange={handleHoverKeyChange}
                  onSelectKey={handleSelectKey}
                />
              </div>
            </ResizablePanel>

            <ResizablePanel
              id="dist-bar"
              label="分段人数柱状图"
              defaultSize={initialShares[1]}
              minSize={260}
            >
              <div className={styles.barPane}>
                <BarChart
                  data={barData}
                  label="分数段分布"
                  period="按满分百分比分段，取每人最近一次已提交作答"
                  unit=" 人"
                  averageLabel="各段平均"
                  valueLabel="该段人数"
                  categoryLabel="分数段"
                  showAverage={false}
                  height={160}
                  activeKey={effectiveBucketKey}
                  onHoverKeyChange={handleHoverKeyChange}
                  onSelectKey={handleSelectKey}
                />
              </div>
            </ResizablePanel>

            <ResizablePanel
              id="dist-students"
              label="分数段学生名单"
              defaultSize={initialShares[2]}
              minSize={210}
            >
              {studentPaneContent}
            </ResizablePanel>
          </ResizablePanels>
        </div>
      ) : (
        <div className={styles.mobileStack}>
          <SegmentedControl
            label="图表视图"
            fullWidth
            className={styles.chartSegmented}
            value={mobileChartView}
            onValueChange={(next) => setMobileChartView(next as "donut" | "bar")}
            options={[
              { value: "donut", label: "环形占比" },
              { value: "bar", label: "柱状人数" },
            ]}
          />

          <div className={styles.mobileChartBox}>
            {mobileChartView === "donut" ? (
              <DonutChart
                className={styles.donutFigure}
                data={donutData}
                label="分数段占比"
                totalLabel="已交卷"
                unit="人"
                centerPrimary="share"
                size={184}
                thickness={20}
                legend={false}
                groupBelow={0}
                maxSegments={6}
                activeKey={effectiveBucketKey}
                onSelectKey={(k) => {
                  setHoveredBucketKey(k);
                  setPinnedBucketKey(k);
                }}
              />
            ) : (
              <div className={styles.mobileBarBox}>
                <BarChart
                  data={barData}
                  label="分数段分布"
                  period="按满分百分比分段"
                  unit=" 人"
                  averageLabel="各段平均"
                  valueLabel="该段人数"
                  categoryLabel="分数段"
                  showAverage={false}
                  height={160}
                  activeKey={effectiveBucketKey}
                  onHoverKeyChange={(k) => {
                    if (k) {
                      setHoveredBucketKey(k);
                      setPinnedBucketKey(k);
                    }
                  }}
                  onSelectKey={(k) => {
                    setHoveredBucketKey(k);
                    setPinnedBucketKey(k);
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
