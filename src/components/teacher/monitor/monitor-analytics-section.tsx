"use client";

import { useMemo, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { ActivityHeatmap, type ActivityDay } from "@/components/arc/activity-heatmap/activity-heatmap";
import { Alert } from "@/components/arc/alert/alert";
import { BarChart, type BarChartDatum } from "@/components/arc/bar-chart/bar-chart";
import { Button } from "@/components/arc/button/button";
import { DonutChart, type DonutChartDatum } from "@/components/arc/donut-chart/donut-chart";
import { MetricCard } from "@/components/arc/metric-card/metric-card";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { Sparkline } from "@/components/arc/sparkline/sparkline";
import type {
  ClassMonitorHeatmap,
  ClassMonitorOverview,
  MonitorParticipationType,
} from "@/lib/teacher-monitor";
import { formatDeltaPercent, formatDuration, formatStudyMinutes } from "./formatters";
import styles from "./monitor-analytics-section.module.css";

type HourlyMetricMode = "total" | "active" | "exam" | "practice";
type HeatmapMetricMode = "active" | "actions";
type MobileChartTab = "hourly" | "participation" | "heatmap" | "trend";

function participationColorOf(key: MonitorParticipationType): string {
  switch (key) {
    case "both":
      return "var(--success)";
    case "exam_only":
      return "var(--accent-strong)";
    case "practice_only":
      return "var(--info)";
    case "inactive":
      return "color-mix(in oklab, var(--foreground) 22%, var(--surface))";
  }
}

export function MonitorAnalyticsSection({
  overview,
  heatmap,
  heatmapLoading,
  heatmapError,
  onRetryHeatmap,
  selectedDate,
  onSelectHeatmapDate,
  activeParticipation,
  onParticipationChange,
  isDesktop,
}: {
  overview: ClassMonitorOverview;
  heatmap: ClassMonitorHeatmap | null;
  heatmapLoading: boolean;
  heatmapError: string | null;
  onRetryHeatmap: () => void;
  selectedDate: string | null;
  onSelectHeatmapDate: (date: string) => void;
  activeParticipation: MonitorParticipationType | null;
  onParticipationChange: (next: MonitorParticipationType | null) => void;
  isDesktop: boolean;
}) {
  const [hourlyMetric, setHourlyMetric] = useState<HourlyMetricMode>("total");
  const [heatmapMetric, setHeatmapMetric] = useState<HeatmapMetricMode>("active");
  const [mobileChartTab, setMobileChartTab] = useState<MobileChartTab>("hourly");

  const { summary, dailyTrend, participationBuckets, hourlyDistribution } = overview;
  const { comparison } = summary;
  const totalActions = summary.totalExamAttempts + summary.totalPracticeAnswers;
  const studyMinutes = formatStudyMinutes(summary.totalStudySec);

  const accuracyContext = useMemo(() => {
    const parts: string[] = [];
    if (summary.practiceAccuracyPct !== null) {
      parts.push(`刷题 ${summary.practiceAccuracyPct}%`);
    }
    if (summary.avgExamScorePct !== null) {
      parts.push(`考试 ${summary.avgExamScorePct}%`);
    }
    return parts.length > 0 ? parts.join(" · ") : "当前周期暂无作答数据";
  }, [summary.avgExamScorePct, summary.practiceAccuracyPct]);

  // Sparkline 走势数据
  const activeSeries = useMemo(
    () => dailyTrend.map((d) => d.activeStudentCount),
    [dailyTrend],
  );
  const actionsSeries = useMemo(
    () => dailyTrend.map((d) => d.totalActions),
    [dailyTrend],
  );
  const trendLabels = useMemo(
    () => dailyTrend.map((d) => d.label),
    [dailyTrend],
  );

  const latestActive = activeSeries[activeSeries.length - 1] ?? 0;
  const prevActive = activeSeries[activeSeries.length - 2] ?? latestActive;
  const activeDiff = latestActive - prevActive;
  const activeTrendHint =
    activeSeries.length >= 2
      ? activeDiff === 0
        ? "与前日持平"
        : `${activeDiff > 0 ? "+" : ""}${activeDiff} 人 较前日`
      : `近 ${dailyTrend.length} 天`;

  const latestActions = actionsSeries[actionsSeries.length - 1] ?? 0;
  const prevActions = actionsSeries[actionsSeries.length - 2] ?? latestActions;
  const actionsDiff = latestActions - prevActions;
  const actionsTrendHint =
    actionsSeries.length >= 2
      ? actionsDiff === 0
        ? "与前日持平"
        : `${actionsDiff > 0 ? "+" : ""}${actionsDiff} 次 较前日`
      : `近 ${dailyTrend.length} 天`;

  // DonutChart 数据
  const donutData = useMemo<DonutChartDatum[]>(
    () =>
      participationBuckets.map((b) => ({
        key: b.key,
        label: b.label,
        value: b.count,
        color: participationColorOf(b.key),
        labelColor: participationColorOf(b.key),
      })),
    [participationBuckets],
  );

  // BarChart 0–23 时数据
  const barData = useMemo<BarChartDatum[]>(
    () =>
      hourlyDistribution.map((b) => {
        const value =
          hourlyMetric === "active"
            ? b.activeStudentCount
            : hourlyMetric === "exam"
              ? b.examAttemptCount
              : hourlyMetric === "practice"
                ? b.practiceAnswerCount
                : b.examAttemptCount + b.practiceAnswerCount;
        const startHour = String(b.hour).padStart(2, "0");
        const endHour = String((b.hour + 1) % 24).padStart(2, "0");
        return {
          key: `h-${b.hour}`,
          label: `${startHour}:00-${endHour}:00`,
          axisLabel: b.hour % 3 === 0 ? startHour : undefined,
          value,
        };
      }),
    [hourlyDistribution, hourlyMetric],
  );

  const barUnit = hourlyMetric === "active" ? " 人" : " 次";
  const barValueLabel =
    hourlyMetric === "active"
      ? "活跃人数"
      : hourlyMetric === "exam"
        ? "练习/考试"
        : hourlyMetric === "practice"
          ? "自主刷题"
          : "答题总量";

  // Heatmap 数据
  const heatmapDays = useMemo<ActivityDay[]>(() => {
    if (!heatmap) return [];
    return heatmap.days.map((d) => ({
      date: d.date,
      count: heatmapMetric === "active" ? d.activeStudentCount : d.totalActions,
    }));
  }, [heatmap, heatmapMetric]);

  const heatmapNode = heatmapLoading && !heatmap ? (
    <div className={styles.heatmapSkeleton}>
      <Skeleton lines={4} label="正在加载近半年学习热力图" />
    </div>
  ) : heatmapError && !heatmap ? (
    <Alert tone="danger" title="无法加载学习热力图">
      <span>{heatmapError}</span>
      <div className={styles.retryAction}>
        <Button type="button" variant="secondary" size="sm" onClick={onRetryHeatmap}>
          <RotateCcw size={14} strokeWidth={1.75} aria-hidden={true} />
          <span>重试</span>
        </Button>
      </div>
    </Alert>
  ) : heatmap ? (
    <ActivityHeatmap
      days={heatmapDays}
      label="近半年班级学习热力图"
      period={`近 ${heatmap.days.length} 天`}
      unit={heatmapMetric === "active" ? { one: "人次", other: "人次" } : { one: "次答题", other: "次答题" }}
      weekStartsOn={1}
      locale="zh-CN"
      selectedDate={selectedDate}
      onSelectDate={onSelectHeatmapDate}
      i18n={{
        periodConnector: "·",
        emptyPrefix: "无",
        less: "少",
        more: "多",
        dayOne: "天",
        dayOther: "天",
        withPrefix: "共",
        toConnector: "至",
        orMoreSuffix: "及以上",
      }}
      actions={
        <div className={styles.heatmapActionRow}>
          {selectedDate && (
            <span className={styles.heatmapSelectedNote}>已选 {selectedDate}</span>
          )}
          <SegmentedControl
            label="热力图口径"
            value={heatmapMetric}
            onValueChange={(next) => setHeatmapMetric(next as HeatmapMetricMode)}
            options={[
              { value: "active", label: "活跃人数" },
              { value: "actions", label: "答题量" },
            ]}
          />
        </div>
      }
    />
  ) : null;

  const trendWindowLabel =
    overview.rangeInfo.range === "custom" && overview.rangeInfo.days >= 2
      ? `${overview.rangeInfo.startDate.slice(5)} 至 ${overview.rangeInfo.endDate.slice(5)}`
      : `近 ${dailyTrend.length} 天`;

  const sparkTrendNode = (
    <div className={isDesktop ? styles.sparkGrid : styles.mobileSparkList}>
      <div className={isDesktop ? styles.surfaceCard : styles.mobileSparkItem}>
        <Sparkline
          label={`日活跃人数（${trendWindowLabel}）`}
          data={activeSeries}
          labels={trendLabels}
          value={`${latestActive} 人`}
          change={activeTrendHint}
          tone="accent"
          formatValue={(v) => `${v} 人`}
        />
      </div>
      <div className={isDesktop ? styles.surfaceCard : styles.mobileSparkItem}>
        <Sparkline
          label={`日答题量（${trendWindowLabel}）`}
          data={actionsSeries}
          labels={trendLabels}
          value={`${latestActions} 次`}
          change={actionsTrendHint}
          tone="success"
          formatValue={(v) => `${v} 次`}
        />
      </div>
    </div>
  );

  const donutCardContent = (
    <>
      <div className={styles.cardHeader}>
        <div className={styles.cardTitleGroup}>
          <h2 className={styles.cardTitle}>参与分层</h2>
          <span className={styles.cardMeta}>点击扇区或图例筛选下方学生列表</span>
        </div>
        {activeParticipation && (
          <div className={styles.donutControlRow}>
            <button
              type="button"
              className={styles.clearChip}
              onClick={() => onParticipationChange(null)}
            >
              <X size={12} strokeWidth={1.75} aria-hidden={true} />
              <span>清除筛选</span>
            </button>
          </div>
        )}
      </div>

      <div className={styles.donutWrap}>
        <DonutChart
          className={styles.donutFigure}
          data={donutData}
          label="班级参与分层"
          totalLabel="全班人数"
          unit="人"
          centerPrimary="share"
          size={isDesktop ? 176 : 168}
          thickness={20}
          legend
          legendAction="select"
          groupBelow={0}
          maxSegments={6}
          activeKey={activeParticipation}
          onActiveChange={(next) =>
            onParticipationChange((next as MonitorParticipationType | null) ?? null)
          }
        />
      </div>
    </>
  );

  const barCardContent = (
    <>
      <div className={styles.cardHeader}>
        <div className={styles.cardTitleGroup}>
          <h2 className={styles.cardTitle}>答题时段分布（0-23 时）</h2>
          <span className={styles.cardMeta}>
            {summary.peakHour
              ? `高峰 ${summary.peakHour.label} · ${summary.peakHour.activeStudentCount} 人活跃 · ${summary.peakHour.totalActions} 次`
              : "当前周期暂无答题活动"}
          </span>
        </div>
        <div className={styles.segmentedWrap}>
          <SegmentedControl
            label="时段指标"
            value={hourlyMetric}
            onValueChange={(next) => setHourlyMetric(next as HourlyMetricMode)}
            options={[
              { value: "total", label: "总答题" },
              { value: "active", label: "活跃人数" },
              { value: "exam", label: "练习/考试" },
              { value: "practice", label: "自主刷题" },
            ]}
          />
        </div>
      </div>

      <div className={styles.barChartWrap}>
        <BarChart
          data={barData}
          label="0 至 23 时学习分布"
          period={overview.rangeInfo.label}
          unit={barUnit}
          averageLabel="小时均值"
          valueLabel={barValueLabel}
          categoryLabel="时段"
          showAverage
          height={isDesktop ? 184 : 164}
          activeKey={summary.peakHour ? `h-${summary.peakHour.hour}` : null}
        />
      </div>
    </>
  );

  return (
    <div className={styles.sectionStack}>
      {/* 4 张纯数值 MetricCard */}
      <section className={styles.kpiGrid} aria-label="核心学情指标">
        <MetricCard
          label="参与率"
          value={summary.activeRate}
          suffix="%"
          context={`${summary.activeStudents}/${summary.totalStudents} 人 · 未学 ${summary.inactiveStudents} 人`}
          change={formatDeltaPercent(comparison.activeRateDeltaPct)}
        />
        <MetricCard
          label="总答题量"
          value={totalActions}
          suffix=" 次"
          context={`考试练习 ${summary.totalExamAttempts} 次 · 刷题 ${summary.totalPracticeAnswers} 题`}
          change={formatDeltaPercent(comparison.totalActionsDeltaPct)}
        />
        <MetricCard
          label="累计学习时长"
          value={studyMinutes}
          suffix=" 分钟"
          context={`活跃均 ${formatDuration(summary.avgStudySecPerActive)} · 班均 ${formatDuration(summary.avgStudySecPerStudent)}`}
          change={formatDeltaPercent(comparison.totalStudySecDeltaPct)}
        />
        <MetricCard
          label="综合正确率"
          value={summary.overallAccuracyPct ?? 0}
          suffix="%"
          context={accuracyContext}
          change={formatDeltaPercent(comparison.overallAccuracyDeltaPct)}
        />
      </section>

      {isDesktop ? (
        <>
          {/* 近期走势 Sparkline 双卡 */}
          {sparkTrendNode}

          {/* 近半年学习热力图 */}
          <section className={styles.surfaceCard} aria-label="学习活跃热力图">
            <div className={styles.cardHeader}>
              <div className={styles.cardTitleGroup}>
                <h2 className={styles.cardTitle}>学习活跃日历</h2>
                <span className={styles.cardMeta}>点击任意日期方格下钻查看该日全班明细</span>
              </div>
            </div>
            {heatmapNode}
          </section>

          {/* 参与分层 DonutChart + 0-23 时 BarChart */}
          <section className={styles.dualBoard} aria-label="参与结构与时段分布">
            <div className={styles.surfaceCard}>{donutCardContent}</div>
            <div className={styles.surfaceCard}>{barCardContent}</div>
          </section>
        </>
      ) : (
        <section className={styles.surfaceCard} aria-label="学情可视化图表">
          <div className={styles.mobileSegmentedWrap}>
            <SegmentedControl
              label="图表视图"
              fullWidth
              value={mobileChartTab}
              onValueChange={(next) => setMobileChartTab(next as MobileChartTab)}
              options={[
                { value: "hourly", label: "时段" },
                { value: "participation", label: "分层" },
                { value: "heatmap", label: "热力图" },
                { value: "trend", label: "走势" },
              ]}
            />

            {mobileChartTab === "hourly" && barCardContent}
            {mobileChartTab === "participation" && donutCardContent}
            {mobileChartTab === "heatmap" && heatmapNode}
            {mobileChartTab === "trend" && sparkTrendNode}
          </div>
        </section>
      )}
    </div>
  );
}
