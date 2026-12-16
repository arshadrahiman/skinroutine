import { describe, expect, it } from 'vitest';
import { DEFAULT_PRODUCTS, createDefaultEnrolment } from '@/data/defaults';
import { calculateStreaks, summarizeDay } from '@/lib/analytics';
import { resolveDailyPlan } from '@/lib/routine-engine';
import type { CompletionLog } from '@/types/skinroutine';

describe('Eight-Week Routine Engine', () => {
  it('keeps active treatments paused until clinician confirmation', () => {
    const enrolment = createDefaultEnrolment('2026-12-14'); // Monday
    const plan = resolveDailyPlan('2026-12-14', enrolment, DEFAULT_PRODUCTS);
    expect(plan.isAzelaicDay).toBe(false);
    expect(plan.isTretinoinNight).toBe(false);
    expect(plan.activesGatedByConfirmation).toBe(true);
  });

  it('schedules Week 1-2 Azelaic Mon & Sun and Tretinoin Thu when confirmed', () => {
    const enrolment = {
      ...createDefaultEnrolment('2026-12-14'),
      clinicianConfirmed: true,
      currentWeek: 1,
      toleranceConfirmedUpToWeek: 1,
    };

    // 2026-12-14 Mon, 15 Tue, 16 Wed, 17 Thu, 18 Fri, 19 Sat, 20 Sun
    expect(resolveDailyPlan('2026-12-14', enrolment, DEFAULT_PRODUCTS).isAzelaicDay).toBe(true);
    expect(resolveDailyPlan('2026-12-15', enrolment, DEFAULT_PRODUCTS).isAzelaicDay).toBe(false);
    expect(resolveDailyPlan('2026-12-17', enrolment, DEFAULT_PRODUCTS).isTretinoinNight).toBe(true);
    expect(resolveDailyPlan('2026-12-20', enrolment, DEFAULT_PRODUCTS).isAzelaicDay).toBe(true);
    expect(resolveDailyPlan('2026-12-20', enrolment, DEFAULT_PRODUCTS).isRecoveryNight).toBe(true);
  });

  it('schedules Week 3 Azelaic Mon & Thu and Tretinoin Wed & Sat', () => {
    const enrolment = {
      ...createDefaultEnrolment('2026-12-14'),
      clinicianConfirmed: true,
      currentWeek: 3,
      toleranceConfirmedUpToWeek: 3,
    };

    expect(resolveDailyPlan('2026-12-14', enrolment, DEFAULT_PRODUCTS).isAzelaicDay).toBe(true); // Mon
    expect(resolveDailyPlan('2026-12-16', enrolment, DEFAULT_PRODUCTS).isTretinoinNight).toBe(true); // Wed
    expect(resolveDailyPlan('2026-12-17', enrolment, DEFAULT_PRODUCTS).isAzelaicDay).toBe(true); // Thu
    expect(resolveDailyPlan('2026-12-19', enrolment, DEFAULT_PRODUCTS).isTretinoinNight).toBe(true); // Sat
  });

  it('schedules Week 4 Azelaic Mon & Fri and Tretinoin Wed & Sun', () => {
    const enrolment = {
      ...createDefaultEnrolment('2026-12-14'),
      clinicianConfirmed: true,
      currentWeek: 4,
      toleranceConfirmedUpToWeek: 4,
    };

    expect(resolveDailyPlan('2026-12-14', enrolment, DEFAULT_PRODUCTS).isAzelaicDay).toBe(true); // Mon
    expect(resolveDailyPlan('2026-12-18', enrolment, DEFAULT_PRODUCTS).isAzelaicDay).toBe(true); // Fri
    expect(resolveDailyPlan('2026-12-16', enrolment, DEFAULT_PRODUCTS).isTretinoinNight).toBe(true); // Wed
    expect(resolveDailyPlan('2026-12-20', enrolment, DEFAULT_PRODUCTS).isTretinoinNight).toBe(true); // Sun
  });

  it('schedules Week 5-8 Azelaic Mon, Tue, Thu, Fri, Sun and Tretinoin Wed, Sat', () => {
    const enrolment = {
      ...createDefaultEnrolment('2026-12-14'),
      clinicianConfirmed: true,
      currentWeek: 5,
      toleranceConfirmedUpToWeek: 5,
    };

    const azelaicFlags = [
      '2026-12-14', // Mon
      '2026-12-15', // Tue
      '2026-12-16', // Wed
      '2026-12-17', // Thu
      '2026-12-18', // Fri
      '2026-12-19', // Sat
      '2026-12-20', // Sun
    ].map((d) => resolveDailyPlan(d, enrolment, DEFAULT_PRODUCTS).isAzelaicDay);

    expect(azelaicFlags).toEqual([true, true, false, true, true, false, true]);

    const tretFlags = [
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ].map((d) => resolveDailyPlan(d, enrolment, DEFAULT_PRODUCTS).isTretinoinNight);

    expect(tretFlags).toEqual([false, false, true, false, false, true, false]);
  });

  it('supports pausing Azelaic Acid and Tretinoin independently', () => {
    const enrolment = {
      ...createDefaultEnrolment('2026-12-14'),
      clinicianConfirmed: true,
      currentWeek: 5,
      toleranceConfirmedUpToWeek: 5,
      pauseAzelaic: true,
      pauseTretinoin: true,
    };

    expect(resolveDailyPlan('2026-12-14', enrolment, DEFAULT_PRODUCTS).isAzelaicDay).toBe(false);
    expect(resolveDailyPlan('2026-12-16', enrolment, DEFAULT_PRODUCTS).isTretinoinNight).toBe(false);
  });
});

describe('Analytics & Streaks', () => {
  it('computes completion percentage and streaks accurately', () => {
    const enrolment = createDefaultEnrolment('2026-12-14');
    const plan = resolveDailyPlan('2026-12-15', enrolment, DEFAULT_PRODUCTS);
    const required = [...plan.amSteps, ...plan.pmSteps].filter((s) => !s.isOptional);

    const logs: CompletionLog[] = required.map((s) => ({
      id: `2026-12-15_${s.period}_${s.stepKey}`,
      routineDate: '2026-12-15',
      period: s.period,
      stepKey: s.stepKey,
      stepTitle: s.title,
      status: 'completed',
      completedAt: '2026-12-15T10:00:00Z',
      clientUpdatedAt: '2026-12-15T10:00:00Z',
    }));

    const summary = summarizeDay('2026-12-15', logs, enrolment, DEFAULT_PRODUCTS);
    expect(summary.percentage).toBe(100);
    expect(summary.isComplete).toBe(true);

    const streaks = calculateStreaks('2026-12-16', logs, enrolment, DEFAULT_PRODUCTS);
    expect(streaks.currentStreak).toBe(1);
    expect(streaks.longestStreak).toBe(1);
  });
});
