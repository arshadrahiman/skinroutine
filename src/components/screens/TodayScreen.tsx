import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  ChevronDown,
  Flame,
  Moon,
  ScanFace,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Sun,
  RotateCcw,
} from 'lucide-react';
import { ClinicianConfirmModal } from '@/components/ClinicianConfirmModal';
import { Badge, Button, Card, CircularProgressRing } from '@/components/ui/primitives';
import { useAppState } from '@/context/AppStateContext';
import { calculateStreaks, summarizeDay } from '@/lib/analytics';
import {
  WEEKDAY_INITIALS,
  formatFullDate,
  formatTimeDisplay,
  formatTimestamp,
  getGreeting,
  getWeekDates,
} from '@/lib/date';
import { getContextualSkinInsight, getWeekRule, resolveDailyPlan } from '@/lib/routine-engine';
import { cn } from '@/lib/utils';
import type { CompletionLog, RoutinePeriod, RoutineStepDefinition, StepStatus } from '@/types/skinroutine';

export function TodayScreen({
  highlightPeriod,
  onNavigateTab,
  onOpenFaceScan,
}: {
  highlightPeriod?: RoutinePeriod | null;
  onNavigateTab: (tab: 'routine' | 'progress' | 'journal' | 'settings') => void;
  onOpenFaceScan?: () => void;
}) {
  const {
    profile,
    enrolment,
    products,
    logs,
    journal,
    notificationPrefs,
    stepOverrides,
    todayDate,
    selectedDate,
    setSelectedDate,
    setStepStatus,
  } = useAppState();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [expandedStepKey, setExpandedStepKey] = useState<string | null>(null);

  const plan = useMemo(
    () => resolveDailyPlan(selectedDate, enrolment, products, stepOverrides),
    [selectedDate, enrolment, products, stepOverrides],
  );

  const logsForSelectedDate = useMemo(
    () => logs.filter((l) => l.routineDate === selectedDate),
    [logs, selectedDate],
  );

  const summary = useMemo(
    () => summarizeDay(selectedDate, logsForSelectedDate, enrolment, products, stepOverrides),
    [selectedDate, logsForSelectedDate, enrolment, products, stepOverrides],
  );

  const streaks = useMemo(
    () => calculateStreaks(todayDate, logs, enrolment, products, stepOverrides),
    [todayDate, logs, enrolment, products, stepOverrides],
  );

  const weekRule = getWeekRule(plan.weekNumber);
  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const latestJournal = journal[0];
  const insight = getContextualSkinInsight(plan, enrolment, latestJournal);

  const isViewingToday = selectedDate === todayDate;

  const getStepLog = (period: RoutinePeriod, stepKey: string): CompletionLog | undefined =>
    logsForSelectedDate.find((l) => l.period === period && l.stepKey === stepKey);

  const handleToggleComplete = async (step: RoutineStepDefinition) => {
    const current = getStepLog(step.period, step.stepKey)?.status ?? 'pending';
    const next: StepStatus = current === 'completed' ? 'pending' : 'completed';
    await setStepStatus(selectedDate, step.period, step.stepKey, step.title, next, step.productId);
  };

  const handleToggleSkip = async (step: RoutineStepDefinition) => {
    const current = getStepLog(step.period, step.stepKey)?.status ?? 'pending';
    const next: StepStatus = current === 'skipped' ? 'pending' : 'skipped';
    await setStepStatus(selectedDate, step.period, step.stepKey, step.title, next, step.productId);
  };

  const amCompleted = plan.amSteps.filter(
    (s) => getStepLog('am', s.stepKey)?.status === 'completed',
  ).length;
  const pmCompleted = plan.pmSteps.filter(
    (s) => getStepLog('pm', s.stepKey)?.status === 'completed',
  ).length;

  return (
    <div className="space-y-4 pb-6">
      {/* Header Greeting */}
      <div className="flex items-start justify-between gap-3 pt-1">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#53605C] dark:text-[#A8BBA5]">
            Your Skin Journey
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#161B1A] dark:text-[#F6F5F0] mt-0.5">
            {getGreeting(profile.timezone, profile.displayName)}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1.5">
            <Badge variant="sage">
              Week {plan.weekNumber} of {enrolment.totalWeeks} · {weekRule.phaseTitle}
            </Badge>
            {streaks.currentStreak > 0 && (
              <Badge variant="sand">
                <Flame className="h-3 w-3" />
                {streaks.currentStreak}d streak
              </Badge>
            )}
          </div>
        </div>
        {!isViewingToday && (
          <Button
            size="sm"
            variant="sand"
            onClick={() => setSelectedDate(todayDate)}
            className="shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Today
          </Button>
        )}
      </div>

      {/* Clinician Confirmation Gate */}
      {!enrolment.clinicianConfirmed && (
        <Card className="p-4 bg-[#D9BE98]/22 dark:bg-[#D9BE98]/12 border-[#D9BE98]/50">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-2xl bg-[#193E35] text-[#F6F5F0] flex items-center justify-center shrink-0">
              <ShieldAlert className="h-4.5 w-4.5" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-sm font-bold text-[#161B1A] dark:text-[#F6F5F0]">
                Confirm clinician prescription to unlock actives
              </h2>
              <p className="text-xs text-[#53605C] dark:text-[#B8C4BF] mt-0.5 leading-relaxed">
                Azelaic acid and Tretinoin stay paused until you confirm strengths and clinician
                approval. Gentle cleansing, moisturising & SPF50+ are active today.
              </p>
              <Button size="sm" className="mt-3" onClick={() => setConfirmOpen(true)}>
                Confirm strengths & activate
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Today's Progress Hero Card */}
      <Card className="p-5 bg-[#193E35] dark:bg-[#1E2E2A] text-[#F6F5F0] border-0 shadow-lg">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#A8BBA5]">
              {isViewingToday ? "Today's Progress" : formatFullDate(selectedDate)}
            </p>
            <p className="text-3xl font-bold tabular-nums mt-1">{summary.percentage}%</p>
            <p className="text-xs text-[#F6F5F0]/80 mt-0.5 tabular-nums">
              {summary.completedCount} of {summary.requiredCount} core steps completed
              {summary.skippedCount > 0 ? ` · ${summary.skippedCount} skipped` : ''}
            </p>
          </div>
          <CircularProgressRing
            percentage={summary.percentage}
            size={84}
            strokeWidth={7}
            labelClassName="text-[#F6F5F0]"
          />
        </div>

        {/* 7-Day Monday..Sunday Calendar Strip */}
        <div className="grid grid-cols-7 gap-1.5 mt-5 pt-4 border-t border-white/12">
          {weekDates.map((dt, idx) => {
            const dayLogs = logs.filter((l) => l.routineDate === dt);
            const daySummary = summarizeDay(dt, dayLogs, enrolment, products, stepOverrides);
            const isSelected = dt === selectedDate;
            const isToday = dt === todayDate;
            const dayNum = Number(dt.split('-')[2]);

            return (
              <button
                key={dt}
                type="button"
                onClick={() => setSelectedDate(dt)}
                className={cn(
                  'flex flex-col items-center justify-center rounded-2xl py-2 transition-all cursor-pointer',
                  isSelected
                    ? 'bg-[#F6F5F0] text-[#193E35] shadow-sm'
                    : 'bg-white/6 text-[#F6F5F0]/85 hover:bg-white/12',
                )}
              >
                <span className="text-[10px] font-semibold opacity-75">
                  {WEEKDAY_INITIALS[idx]}
                </span>
                <span className="text-xs font-bold tabular-nums mt-0.5">{dayNum}</span>
                <span
                  className={cn(
                    'mt-1 h-1.5 w-1.5 rounded-full',
                    daySummary.isComplete
                      ? isSelected
                        ? 'bg-[#193E35]'
                        : 'bg-[#A8BBA5]'
                      : daySummary.completedCount > 0
                        ? 'bg-[#D9BE98]'
                        : isToday
                          ? isSelected
                            ? 'bg-[#193E35]/40'
                            : 'bg-white/40'
                          : 'bg-transparent',
                  )}
                />
              </button>
            );
          })}
        </div>
      </Card>

      {/* AI Face Scan Quick Action */}
      {onOpenFaceScan && (
        <button
          type="button"
          onClick={onOpenFaceScan}
          className="w-full text-left rounded-3xl bg-white dark:bg-[#1E2523] border border-[#193E35]/12 dark:border-[#A8BBA5]/20 px-4 py-3 shadow-[0_6px_24px_-12px_rgba(25,62,53,0.12)] flex items-center justify-between gap-3 hover:border-[#193E35]/30 transition-all active:scale-[0.99] cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-2xl bg-[#193E35] text-[#A8BBA5] flex items-center justify-center shrink-0">
              <ScanFace className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-bold text-[#161B1A] dark:text-[#F6F5F0]">
                  AI Face Scan
                </p>
                <span className="rounded-full bg-[#A8BBA5]/25 text-[#193E35] dark:text-[#A8BBA5] px-2 py-0.5 text-[10px] font-bold">
                  Spot Click
                </span>
              </div>
              <p className="text-[11px] text-[#53605C] dark:text-[#B8C4BF] truncate">
                Tap spots on camera to analyse redness, texture &amp; hydration
              </p>
            </div>
          </div>
          <Sparkles className="h-4 w-4 text-[#193E35] dark:text-[#D9BE98] shrink-0" />
        </button>
      )}

      {/* Morning Routine Card */}
      <RoutineCard
        title="Morning routine"
        subtitle={`${formatTimeDisplay(notificationPrefs.morningTime)} · ${plan.amSubtitle}`}
        icon={<Sun className="h-4.5 w-4.5 text-[#D9BE98]" />}
        completedCount={amCompleted}
        totalCount={plan.amSteps.length}
        steps={plan.amSteps}
        getStepLog={(key) => getStepLog('am', key)}
        expandedStepKey={expandedStepKey}
        onExpandStep={setExpandedStepKey}
        onToggleComplete={handleToggleComplete}
        onToggleSkip={handleToggleSkip}
        timeZone={profile.timezone}
        highlight={highlightPeriod === 'am'}
        badgeText={plan.isAzelaicDay ? 'Azelaic AM' : undefined}
      />

      {/* Evening Routine Card */}
      <RoutineCard
        title="Evening routine"
        subtitle={`${formatTimeDisplay(notificationPrefs.eveningTime)} · ${plan.pmSubtitle}`}
        icon={<Moon className="h-4.5 w-4.5 text-[#A8BBA5]" />}
        completedCount={pmCompleted}
        totalCount={plan.pmSteps.length}
        steps={plan.pmSteps}
        getStepLog={(key) => getStepLog('pm', key)}
        expandedStepKey={expandedStepKey}
        onExpandStep={setExpandedStepKey}
        onToggleComplete={handleToggleComplete}
        onToggleSkip={handleToggleSkip}
        timeZone={profile.timezone}
        highlight={highlightPeriod === 'pm'}
        badgeText={plan.isTretinoinNight ? 'Tretinoin PM' : 'Recovery'}
      />

      {/* Skin Insight Card */}
      <Card
        className={cn(
          'p-4',
          insight.tone === 'caution' && 'border-[#D9BE98]/60 bg-[#D9BE98]/15 dark:bg-[#D9BE98]/10',
        )}
      >
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-2xl bg-[#A8BBA5]/25 text-[#193E35] dark:text-[#A8BBA5] flex items-center justify-center shrink-0">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#53605C] dark:text-[#A8BBA5]">
                Skin insight
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('journal')}
                className="text-xs font-semibold text-[#193E35] dark:text-[#A8BBA5] underline underline-offset-2 cursor-pointer"
              >
                Log skin check-in
              </button>
            </div>
            <p className="text-sm font-bold mt-1">{insight.title}</p>
            <p className="text-xs text-[#53605C] dark:text-[#B8C4BF] mt-0.5 leading-relaxed">
              {insight.body}
            </p>
          </div>
        </div>
      </Card>

      <ClinicianConfirmModal open={confirmOpen} onOpenChange={setConfirmOpen} />
    </div>
  );
}

function RoutineCard({
  title,
  subtitle,
  icon,
  completedCount,
  totalCount,
  steps,
  getStepLog,
  expandedStepKey,
  onExpandStep,
  onToggleComplete,
  onToggleSkip,
  timeZone,
  highlight,
  badgeText,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  completedCount: number;
  totalCount: number;
  steps: RoutineStepDefinition[];
  getStepLog: (stepKey: string) => CompletionLog | undefined;
  expandedStepKey: string | null;
  onExpandStep: (key: string | null) => void;
  onToggleComplete: (step: RoutineStepDefinition) => void;
  onToggleSkip: (step: RoutineStepDefinition) => void;
  timeZone: string;
  highlight?: boolean;
  badgeText?: string;
}) {
  return (
    <Card
      className={cn(
        'p-4 transition-all',
        highlight && 'ring-2 ring-[#193E35] dark:ring-[#A8BBA5]',
      )}
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-2xl bg-[#EFEDE6] dark:bg-[#252E2C] flex items-center justify-center shrink-0">
            {icon}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold truncate">{title}</h2>
              {badgeText && <Badge variant="sage">{badgeText}</Badge>}
            </div>
            <p className="text-xs text-[#53605C] dark:text-[#B8C4BF] truncate">{subtitle}</p>
          </div>
        </div>
        <span className="text-sm font-bold tabular-nums text-[#193E35] dark:text-[#A8BBA5] shrink-0">
          {completedCount}/{totalCount}
        </span>
      </div>

      <div className="space-y-2">
        {steps.map((step) => {
          const log = getStepLog(step.stepKey);
          const status = log?.status ?? 'pending';
          const isCompleted = status === 'completed';
          const isSkipped = status === 'skipped';
          const isExpanded = expandedStepKey === `${step.period}-${step.stepKey}`;

          return (
            <div
              key={`${step.period}-${step.stepKey}`}
              className={cn(
                'rounded-2xl border transition-colors',
                isCompleted
                  ? 'bg-[#A8BBA5]/14 border-[#A8BBA5]/40 dark:bg-[#A8BBA5]/10 dark:border-[#A8BBA5]/25'
                  : isSkipped
                    ? 'bg-[#EFEDE6]/60 border-transparent dark:bg-white/4'
                    : 'bg-[#F6F5F0]/60 border-[#193E35]/8 dark:bg-[#161B1A]/60 dark:border-white/8',
              )}
            >
              <div className="flex items-center gap-3 p-3">
                <button
                  type="button"
                  aria-label={`Mark ${step.title} ${isCompleted ? 'pending' : 'completed'}`}
                  onClick={() => onToggleComplete(step)}
                  className={cn(
                    'h-6 w-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-all cursor-pointer',
                    isCompleted
                      ? 'bg-[#193E35] border-[#193E35] text-[#F6F5F0] dark:bg-[#A8BBA5] dark:border-[#A8BBA5] dark:text-[#161B1A]'
                      : 'border-[#193E35]/30 dark:border-[#A8BBA5]/40 hover:border-[#193E35]',
                  )}
                >
                  {isCompleted && <Check className="h-3.5 w-3.5 stroke-[2.75]" />}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onExpandStep(isExpanded ? null : `${step.period}-${step.stepKey}`)
                  }
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-bold text-[#7C8884] tabular-nums">
                      {step.order}.
                    </span>
                    <span
                      className={cn(
                        'text-sm font-semibold transition-colors',
                        (isCompleted || isSkipped) && 'line-through opacity-60',
                      )}
                    >
                      {step.title}
                    </span>
                    {step.isActiveTreatment && <Badge variant="sand">Active</Badge>}
                    {step.isOptional && <Badge variant="muted">Optional</Badge>}
                  </div>
                  {(isCompleted && log?.completedAt) || isSkipped ? (
                    <p className="text-[11px] text-[#53605C] dark:text-[#A8BBA5] mt-0.5">
                      {isCompleted && log?.completedAt
                        ? `Completed at ${formatTimestamp(log.completedAt, timeZone)}`
                        : 'Skipped for today'}
                    </p>
                  ) : null}
                </button>

                <button
                  type="button"
                  title={isSkipped ? 'Unskip step' : 'Skip step'}
                  onClick={() => onToggleSkip(step)}
                  className={cn(
                    'p-1.5 rounded-xl text-xs transition-colors cursor-pointer',
                    isSkipped
                      ? 'bg-[#D9BE98]/40 text-[#193E35] dark:text-[#D9BE98]'
                      : 'text-[#7C8884] hover:bg-[#193E35]/8 dark:hover:bg-white/8',
                  )}
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  aria-label="Toggle instructions"
                  onClick={() =>
                    onExpandStep(isExpanded ? null : `${step.period}-${step.stepKey}`)
                  }
                  className="p-1 text-[#7C8884] cursor-pointer"
                >
                  <ChevronDown
                    className={cn('h-4 w-4 transition-transform', isExpanded && 'rotate-180')}
                  />
                </button>
              </div>

              <AnimatePresence initial={false}>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="overflow-hidden"
                  >
                    <div className="px-12 pb-3 text-xs text-[#53605C] dark:text-[#B8C4BF] leading-relaxed">
                      {step.instructions}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
