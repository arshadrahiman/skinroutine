import { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { Award, CalendarDays, Check, Flame, SkipForward, TrendingUp } from 'lucide-react';
import { Badge, Card } from '@/components/ui/primitives';
import { useAppState } from '@/context/AppStateContext';
import {
  calculateStreaks,
  calculateWindowAdherence,
  groupLogsByDate,
  summarizeDay,
} from '@/lib/analytics';
import { addDays, formatFullDate, formatShortDate } from '@/lib/date';
import { resolveDailyPlan } from '@/lib/routine-engine';
import { cn } from '@/lib/utils';
import type { StepStatus } from '@/types/skinroutine';

export function ProgressScreen() {
  const {
    todayDate,
    logs,
    enrolment,
    products,
    stepOverrides,
    setStepStatus,
  } = useAppState();

  const [historyDate, setHistoryDate] = useState(todayDate);

  const streaks = useMemo(
    () => calculateStreaks(todayDate, logs, enrolment, products, stepOverrides),
    [todayDate, logs, enrolment, products, stepOverrides],
  );

  const weeklyAdherence = useMemo(
    () => calculateWindowAdherence(todayDate, 7, logs, enrolment, products, stepOverrides),
    [todayDate, logs, enrolment, products, stepOverrides],
  );

  const monthlyAdherence = useMemo(
    () => calculateWindowAdherence(todayDate, 30, logs, enrolment, products, stepOverrides),
    [todayDate, logs, enrolment, products, stepOverrides],
  );

  const logsByDate = useMemo(() => groupLogsByDate(logs), [logs]);

  const chartData = useMemo(() => {
    return Array.from({ length: 14 }, (_, i) => {
      const dt = addDays(todayDate, i - 13);
      const summary = summarizeDay(dt, logsByDate[dt] ?? [], enrolment, products, stepOverrides);
      return {
        date: dt,
        label: formatShortDate(dt).replace(' ', '\u00A0'),
        shortDay: dt.slice(8),
        percentage: summary.percentage,
      };
    });
  }, [todayDate, logsByDate, enrolment, products, stepOverrides]);

  const calendarDays = useMemo(() => {
    return Array.from({ length: 28 }, (_, i) => {
      const dt = addDays(todayDate, i - 27);
      const summary = summarizeDay(dt, logsByDate[dt] ?? [], enrolment, products, stepOverrides);
      return { date: dt, summary };
    });
  }, [todayDate, logsByDate, enrolment, products, stepOverrides]);

  const historyPlan = useMemo(
    () => resolveDailyPlan(historyDate, enrolment, products, stepOverrides),
    [historyDate, enrolment, products, stepOverrides],
  );

  const historyLogs = logsByDate[historyDate] ?? [];

  const getHistoryStatus = (period: 'am' | 'pm', stepKey: string): StepStatus => {
    return historyLogs.find((l) => l.period === period && l.stepKey === stepKey)?.status ?? 'pending';
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="pt-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#53605C] dark:text-[#A8BBA5]">
          Analytics & Streaks
        </p>
        <h1 className="text-2xl font-bold tracking-tight mt-0.5">Your Progress</h1>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <div className="flex items-center justify-between text-[#53605C] dark:text-[#A8BBA5]">
            <span className="text-xs font-semibold">Current Streak</span>
            <Flame className="h-4 w-4 text-[#D9BE98]" />
          </div>
          <p className="text-2xl font-bold tabular-nums mt-1.5">
            {streaks.currentStreak} <span className="text-sm font-medium">days</span>
          </p>
          <p className="text-[11px] text-[#7C8884] mt-0.5">
            Longest: {streaks.longestStreak} days
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-[#53605C] dark:text-[#A8BBA5]">
            <span className="text-xs font-semibold">Weekly Adherence</span>
            <TrendingUp className="h-4 w-4 text-[#193E35] dark:text-[#A8BBA5]" />
          </div>
          <p className="text-2xl font-bold tabular-nums mt-1.5">{weeklyAdherence}%</p>
          <p className="text-[11px] text-[#7C8884] mt-0.5">30-day avg: {monthlyAdherence}%</p>
        </Card>
      </div>

      {/* 14-Day Recharts Bar Chart */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-bold">14-Day Consistency</h2>
            <p className="text-[11px] text-[#53605C] dark:text-[#B8C4BF]">
              Daily routine completion rate
            </p>
          </div>
          <Badge variant="sage">
            <Award className="h-3 w-3" /> {streaks.totalAdherentDays} adherent days
          </Badge>
        </div>

        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 6, right: 4, left: -24, bottom: 0 }}>
              <XAxis
                dataKey="shortDay"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: '#7C8884' }}
              />
              <YAxis
                domain={[0, 100]}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 10, fill: '#7C8884' }}
              />
              <Tooltip
                cursor={{ fill: 'rgba(168, 187, 165, 0.14)' }}
                contentStyle={{
                  borderRadius: '14px',
                  border: '1px solid rgba(25,62,53,0.12)',
                  fontSize: '12px',
                  backgroundColor: '#193E35',
                  color: '#F6F5F0',
                }}
                formatter={(val) => [`${val ?? 0}%`, 'Completed']}
                labelFormatter={(_, payload) => payload?.[0]?.payload?.label ?? ''}
              />
              <Bar dataKey="percentage" radius={[8, 8, 4, 4]}>
                {chartData.map((entry) => (
                  <Cell
                    key={entry.date}
                    fill={
                      entry.percentage >= 80
                        ? '#193E35'
                        : entry.percentage > 0
                          ? '#A8BBA5'
                          : '#D9BE98'
                    }
                    fillOpacity={entry.percentage === 0 ? 0.35 : 1}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* 28-Day Interactive History & Record Editor */}
      <Card className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[#193E35] dark:text-[#A8BBA5]" />
            <h2 className="text-sm font-bold">28-Day History & Edit Records</h2>
          </div>
          <span className="text-[11px] text-[#7C8884]">Tap any day</span>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {calendarDays.map(({ date, summary }) => {
            const isSelected = date === historyDate;
            return (
              <button
                key={date}
                type="button"
                onClick={() => setHistoryDate(date)}
                className={cn(
                  'aspect-square rounded-xl flex flex-col items-center justify-center text-[11px] font-bold tabular-nums transition-all cursor-pointer border',
                  isSelected
                    ? 'ring-2 ring-[#193E35] dark:ring-[#D9BE98] border-transparent'
                    : 'border-transparent',
                  summary.isComplete
                    ? 'bg-[#193E35] text-[#F6F5F0] dark:bg-[#A8BBA5] dark:text-[#161B1A]'
                    : summary.completedCount > 0
                      ? 'bg-[#A8BBA5]/40 text-[#193E35] dark:bg-[#A8BBA5]/20 dark:text-[#F6F5F0]'
                      : 'bg-[#EFEDE6] text-[#53605C] dark:bg-[#252E2C] dark:text-[#B8C4BF]',
                )}
              >
                <span>{Number(date.slice(8))}</span>
              </button>
            );
          })}
        </div>

        {/* Inline Editor for Selected Historical Date */}
        <div className="pt-3 border-t border-[#193E35]/10 dark:border-white/10 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold">{formatFullDate(historyDate)}</p>
            <Badge variant="muted">
              {historyPlan.isTretinoinNight ? 'Tretinoin PM' : 'Recovery PM'}
            </Badge>
          </div>

          {[...historyPlan.amSteps, ...historyPlan.pmSteps].map((step) => {
            const status = getHistoryStatus(step.period, step.stepKey);
            return (
              <div
                key={`${step.period}-${step.stepKey}`}
                className="flex items-center justify-between gap-2 rounded-2xl bg-[#F6F5F0] dark:bg-[#161B1A] px-3 py-2"
              >
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase text-[#7C8884] mr-1.5">
                    {step.period}
                  </span>
                  <span className="text-xs font-semibold truncate">{step.title}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setStepStatus(
                        historyDate,
                        step.period,
                        step.stepKey,
                        step.title,
                        status === 'completed' ? 'pending' : 'completed',
                        step.productId,
                      )
                    }
                    className={cn(
                      'px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer',
                      status === 'completed'
                        ? 'bg-[#193E35] text-[#F6F5F0] dark:bg-[#A8BBA5] dark:text-[#161B1A]'
                        : 'bg-white dark:bg-[#252E2C] text-[#53605C] dark:text-[#B8C4BF]',
                    )}
                  >
                    <Check className="h-3 w-3" /> Done
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setStepStatus(
                        historyDate,
                        step.period,
                        step.stepKey,
                        step.title,
                        status === 'skipped' ? 'pending' : 'skipped',
                        step.productId,
                      )
                    }
                    className={cn(
                      'px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer',
                      status === 'skipped'
                        ? 'bg-[#D9BE98] text-[#193E35]'
                        : 'bg-white dark:bg-[#252E2C] text-[#53605C] dark:text-[#B8C4BF]',
                    )}
                  >
                    <SkipForward className="h-3 w-3" /> Skip
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
