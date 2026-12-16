import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  BookHeart,
  CalendarCheck2,
  Droplets,
  Settings,
  WifiOff,
} from 'lucide-react';
import { JournalScreen } from '@/components/screens/JournalScreen';
import { ProgressScreen } from '@/components/screens/ProgressScreen';
import { RoutineScreen } from '@/components/screens/RoutineScreen';
import { SettingsScreen } from '@/components/screens/SettingsScreen';
import { TodayScreen } from '@/components/screens/TodayScreen';
import { AppStateProvider, useAppState } from '@/context/AppStateContext';
import { cn } from '@/lib/utils';
import type { RoutinePeriod, TabId } from '@/types/skinroutine';

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'today', label: 'Today', icon: Droplets },
  { id: 'routine', label: 'Routine', icon: CalendarCheck2 },
  { id: 'progress', label: 'Progress', icon: BarChart3 },
  { id: 'journal', label: 'Journal', icon: BookHeart },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function SkinRoutineShell() {
  const { ready, isOnline, pendingSyncCount } = useAppState();
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [highlightRoutine, setHighlightRoutine] = useState<RoutinePeriod | null>(null);
  const [journalSubTab, setJournalSubTab] = useState<'checkin' | 'photos' | undefined>(undefined);
  const [autoOpenScanner, setAutoOpenScanner] = useState(false);

  // Support notification deep links (?tab=journal&action=photo, ?tab=journal&action=scan, ?tab=today&routine=am)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab') as TabId | null;
    const routineParam = params.get('routine') as RoutinePeriod | null;
    const actionParam = params.get('action');

    if (tabParam && TABS.some((t) => t.id === tabParam)) {
      setActiveTab(tabParam);
    }
    if (routineParam === 'am' || routineParam === 'pm') {
      setHighlightRoutine(routineParam);
    }
    if (actionParam === 'photo') {
      setJournalSubTab('photos');
    }
    if (actionParam === 'scan') {
      setJournalSubTab('photos');
      setAutoOpenScanner(true);
    }
  }, []);

  if (!ready) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-[#F6F5F0] dark:bg-[#161B1A] px-6">
        <div className="h-12 w-12 rounded-3xl bg-[#193E35] flex items-center justify-center shadow-md animate-pulse">
          <Droplets className="h-6 w-6 text-[#F6F5F0]" />
        </div>
        <p className="text-sm font-bold mt-3 text-[#193E35] dark:text-[#F6F5F0]">SkinRoutine</p>
        <p className="text-xs text-[#7C8884] mt-1">Consistency. Care. Confidence.</p>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#F6F5F0] dark:bg-[#161B1A] text-[#161B1A] dark:text-[#F6F5F0]">
      {/* Subtle Offline / Pending Sync Pill */}
      {(!isOnline || pendingSyncCount > 0) && (
        <div className="sticky top-0 z-30 safe-top px-4 pt-2 flex justify-center pointer-events-none">
          <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-[#193E35] text-[#F6F5F0] px-3 py-1 text-[11px] font-semibold shadow-md">
            <WifiOff className="h-3 w-3 text-[#D9BE98]" />
            {!isOnline
              ? `Offline mode · ${pendingSyncCount} saved locally`
              : `${pendingSyncCount} changes queued for sync`}
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="mx-auto max-w-md px-4 safe-top pb-28">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            {activeTab === 'today' && (
              <TodayScreen
                highlightPeriod={highlightRoutine}
                onNavigateTab={(tab) => setActiveTab(tab)}
                onOpenFaceScan={() => {
                  setJournalSubTab('photos');
                  setAutoOpenScanner(true);
                  setActiveTab('journal');
                }}
              />
            )}
            {activeTab === 'routine' && <RoutineScreen />}
            {activeTab === 'progress' && <ProgressScreen />}
            {activeTab === 'journal' && (
              <JournalScreen
                initialSubTab={journalSubTab}
                autoOpenScanner={autoOpenScanner}
                onScannerConsumed={() => setAutoOpenScanner(false)}
              />
            )}
            {activeTab === 'settings' && <SettingsScreen />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Native iOS-style Bottom Tab Bar */}
      <nav
        aria-label="Primary navigation"
        className="fixed bottom-0 inset-x-0 z-40 safe-bottom px-3 pb-2 pointer-events-none"
      >
        <div className="mx-auto max-w-md pointer-events-auto rounded-[28px] bg-white/90 dark:bg-[#1E2523]/92 backdrop-blur-xl border border-[#193E35]/10 dark:border-[#A8BBA5]/15 shadow-[0_12px_32px_-8px_rgba(25,62,53,0.22)] px-2 py-1.5 grid grid-cols-5">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  if (id !== 'today') setHighlightRoutine(null);
                  if (id !== 'journal') setJournalSubTab(undefined);
                }}
                className={cn(
                  'relative flex flex-col items-center justify-center py-1.5 rounded-2xl transition-colors cursor-pointer',
                  active
                    ? 'text-[#193E35] dark:text-[#F6F5F0]'
                    : 'text-[#7C8884] hover:text-[#161B1A] dark:hover:text-[#B8C4BF]',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="nav-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    className="absolute inset-x-1.5 inset-y-0.5 rounded-2xl bg-[#A8BBA5]/25 dark:bg-[#A8BBA5]/18 -z-10"
                  />
                )}
                <Icon className={cn('h-5 w-5 transition-transform', active && 'scale-105')} />
                <span className="text-[10px] font-bold mt-0.5">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <AppStateProvider>
      <SkinRoutineShell />
    </AppStateProvider>
  );
}
