import type { CompletionLog, Product, ProgrammeEnrolment, RoutineStepOverride } from '@/types/skinroutine';
import { addDays } from '@/lib/date';
import { resolveDailyPlan } from '@/lib/routine-engine';

export interface DaySummary {
  date: string;
  requiredCount: number;
  completedCount: number;
  skippedCount: number;
  percentage: number;
  isComplete: boolean;
}

export function summarizeDay(
  dateStr: string,
  logsForDate: CompletionLog[],
  enrolment: ProgrammeEnrolment,
  products: Product[],
  overrides: RoutineStepOverride = {},
): DaySummary {
  const plan = resolveDailyPlan(dateStr, enrolment, products, overrides);
  const requiredSteps = [...plan.amSteps, ...plan.pmSteps].filter((s) => !s.isOptional);

  let completedCount = 0;
  let skippedCount = 0;

  for (const step of requiredSteps) {
    const match = logsForDate.find(
      (l) => l.period === step.period && l.stepKey === step.stepKey,
    );
    if (match?.status === 'completed') completedCount += 1;
    else if (match?.status === 'skipped') skippedCount += 1;
  }

  const requiredCount = requiredSteps.length;
  const percentage = requiredCount > 0 ? Math.round((completedCount / requiredCount) * 100) : 0;
  const isComplete = requiredCount > 0 && completedCount === requiredCount;

  return {
    date: dateStr,
    requiredCount,
    completedCount,
    skippedCount,
    percentage,
    isComplete,
  };
}

export function groupLogsByDate(logs: CompletionLog[]): Record<string, CompletionLog[]> {
  const map: Record<string, CompletionLog[]> = {};
  for (const log of logs) {
    if (!map[log.routineDate]) map[log.routineDate] = [];
    map[log.routineDate].push(log);
  }
  return map;
}

/**
 * Computes current streak and longest streak across historical logs.
 * A day counts toward a streak if at least 50% of required steps were completed
 * (or 100% — we track "adherent day" >= 75% completed, and today doesn't break the streak if still in progress).
 */
export function calculateStreaks(
  todayStr: string,
  logs: CompletionLog[],
  enrolment: ProgrammeEnrolment,
  products: Product[],
  overrides: RoutineStepOverride = {},
): { currentStreak: number; longestStreak: number; totalAdherentDays: number } {
  const byDate = groupLogsByDate(logs);
  const dates = Object.keys(byDate).sort();
  if (dates.length === 0) {
    return { currentStreak: 0, longestStreak: 0, totalAdherentDays: 0 };
  }

  const adherentSet = new Set<string>();
  for (const dt of dates) {
    const summary = summarizeDay(dt, byDate[dt], enrolment, products, overrides);
    if (summary.completedCount > 0 && summary.percentage >= 70) {
      adherentSet.add(dt);
    }
  }

  // Current streak: start from today if adherent, otherwise yesterday
  let cursor = adherentSet.has(todayStr) ? todayStr : addDays(todayStr, -1);
  let currentStreak = 0;
  while (adherentSet.has(cursor)) {
    currentStreak += 1;
    cursor = addDays(cursor, -1);
  }

  // Longest streak across all recorded dates
  const sortedAdherent = Array.from(adherentSet).sort();
  let longestStreak = 0;
  let run = 0;
  let prev: string | null = null;
  for (const dt of sortedAdherent) {
    if (prev && addDays(prev, 1) === dt) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prev = dt;
  }

  return {
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
    totalAdherentDays: adherentSet.size,
  };
}

export function calculateWindowAdherence(
  endDateStr: string,
  daysCount: number,
  logs: CompletionLog[],
  enrolment: ProgrammeEnrolment,
  products: Product[],
  overrides: RoutineStepOverride = {},
): number {
  const byDate = groupLogsByDate(logs);
  let totalPct = 0;
  for (let i = 0; i < daysCount; i += 1) {
    const dt = addDays(endDateStr, -i);
    const summary = summarizeDay(dt, byDate[dt] ?? [], enrolment, products, overrides);
    totalPct += summary.percentage;
  }
  return Math.round(totalPct / daysCount);
}
