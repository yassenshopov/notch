import {
  asleepDurationMs,
  formatSleepDuration,
  type SleepSessionSummary,
  type SleepStageBreakdown,
  type SleepTrendPoint,
} from "./sleep-analytics"

export type SleepInsightSeverity = "warn" | "info"

export type SleepInsight = {
  id: string
  severity: SleepInsightSeverity
  message: string
}

const MS_6H = 6 * 3_600_000
const MS_7H = 7 * 3_600_000
const MS_45M = 45 * 60_000

/** Adult-oriented heuristics for manual sleep logs — not medical advice. */
const GUIDE = {
  deepLowPct: 15,
  remLowPct: 18,
  awakeHighPct: 12,
} as const

function avgAsleepMsFromTrend(trend: SleepTrendPoint[]): number | null {
  if (trend.length === 0) return null
  let sum = 0
  for (const p of trend) {
    const ms = p.durationHours * 3_600_000
    sum += asleepDurationMs(ms, p.stages)
  }
  return Math.round(sum / trend.length)
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length
}

function pushInsight(
  list: SleepInsight[],
  insight: SleepInsight,
  max: number,
): void {
  if (list.some((i) => i.id === insight.id)) return
  if (list.length >= max) return
  list.push(insight)
}

export function buildLastNightSleepInsights(input: {
  night: SleepSessionSummary
  avgStages: SleepStageBreakdown | null
  trend: SleepTrendPoint[]
  /** Max rows to show on the hero card */
  max?: number
}): SleepInsight[] {
  const { night, avgStages, trend } = input
  const max = input.max ?? 4
  const out: SleepInsight[] = []

  const asleepMs = asleepDurationMs(night.durationMs, night.stages)
  const { stages } = night

  if (asleepMs > 0 && asleepMs < MS_6H) {
    pushInsight(out, {
      id: "asleep-very-low",
      severity: "warn",
      message: `Time asleep was ${formatSleepDuration(asleepMs)} — well under a typical 7–9 hour target.`,
    }, max)
  } else if (asleepMs > 0 && asleepMs < MS_7H) {
    pushInsight(out, {
      id: "asleep-low",
      severity: "warn",
      message: `Time asleep was ${formatSleepDuration(asleepMs)} — a bit short of 7+ hours.`,
    }, max)
  }

  if (stages.awake >= GUIDE.awakeHighPct + 3) {
    pushInsight(out, {
      id: "awake-high",
      severity: "warn",
      message: `Awake time was ${stages.awake.toFixed(0)}% of the night — more fragmentation than usual.`,
    }, max)
  }

  if (stages.deep < GUIDE.deepLowPct) {
    pushInsight(out, {
      id: "deep-low",
      severity: "warn",
      message: `Deep sleep was ${stages.deep.toFixed(0)}% — on the low side (often ~15–25%).`,
    }, max)
  }

  if (stages.rem < GUIDE.remLowPct) {
    pushInsight(out, {
      id: "rem-low",
      severity: "warn",
      message: `REM was ${stages.rem.toFixed(0)}% — below a typical ~20% band.`,
    }, max)
  }

  const personalAvgAsleep = avgAsleepMsFromTrend(trend)
  if (
    personalAvgAsleep != null &&
    asleepMs > 0 &&
    trend.length >= 3 &&
    asleepMs < personalAvgAsleep - MS_45M
  ) {
    const gap = formatSleepDuration(personalAvgAsleep - asleepMs)
    pushInsight(out, {
      id: "vs-avg-duration",
      severity: "info",
      message: `About ${gap} less asleep than your ${trend.length}-night average.`,
    }, max)
  }

  if (avgStages && trend.length >= 3) {
    if (stages.deep < avgStages.deep - 5) {
      pushInsight(out, {
        id: "vs-avg-deep",
        severity: "info",
        message: `Deep sleep ran below your recent average (${avgStages.deep.toFixed(0)}%).`,
      }, max)
    }
    if (stages.rem < avgStages.rem - 5) {
      pushInsight(out, {
        id: "vs-avg-rem",
        severity: "info",
        message: `REM ran below your recent average (${avgStages.rem.toFixed(0)}%).`,
      }, max)
    }
  }

  if (trend.length >= 6) {
    const hours = trend.map((p) => p.durationHours)
    const last3 = hours.slice(-3)
    const prev3 = hours.slice(-6, -3)
    const lastMean = mean(last3)
    const prevMean = mean(prev3)
    if (prevMean - lastMean >= 0.5) {
      pushInsight(out, {
        id: "trend-duration-down",
        severity: "info",
        message: `Time in bed has trended down over the last few nights vs the prior stretch.`,
      }, max)
    }
    const deepPct = trend.map((p) => p.stages.deep)
    const remPct = trend.map((p) => p.stages.rem)
    const deepLast = mean(deepPct.slice(-3))
    const deepPrev = mean(deepPct.slice(-6, -3))
    if (deepPrev - deepLast >= 4) {
      pushInsight(out, {
        id: "trend-deep-down",
        severity: "info",
        message: `Deep sleep % has slipped over your last three nights.`,
      }, max)
    }
    const remLast = mean(remPct.slice(-3))
    const remPrev = mean(remPct.slice(-6, -3))
    if (remPrev - remLast >= 4) {
      pushInsight(out, {
        id: "trend-rem-down",
        severity: "info",
        message: `REM % has dipped across your last three nights.`,
      }, max)
    }
  }

  return out
}