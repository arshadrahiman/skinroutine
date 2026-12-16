import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  DEFAULT_PRODUCTS,
  DEFAULT_STEP_OVERRIDES,
  createDefaultEnrolment,
  createDefaultNotificationPreferences,
  createDefaultProfile,
} from '@/data/defaults';
import { getLocalDateString } from '@/lib/date';
import {
  idbDeletePhoto,
  idbLoadSnapshot,
  idbPutCompletionLog,
  idbPutJournalEntry,
  idbPutProduct,
  idbReplaceProducts,
  idbSetKV,
} from '@/lib/idb';
import { triggerHaptic } from '@/lib/push';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  flushSyncQueue,
  pullRemoteState,
  queueOrSyncMutation,
  saveUpdatedProgressPhoto,
  uploadProgressPhoto,
} from '@/lib/sync';
import type {
  CompletionLog,
  FaceScanAnalysis,
  NotificationPreferences,
  Product,
  ProgrammeEnrolment,
  ProgressPhoto,
  RoutinePeriod,
  RoutineStepOverride,
  SkinJournalEntry,
  StepStatus,
  ThemeMode,
  UserProfile,
} from '@/types/skinroutine';

interface AppStateContextValue {
  ready: boolean;
  isOnline: boolean;
  pendingSyncCount: number;
  isSyncing: boolean;
  session: Session | null;
  todayDate: string;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  profile: UserProfile;
  enrolment: ProgrammeEnrolment;
  products: Product[];
  logs: CompletionLog[];
  journal: SkinJournalEntry[];
  photos: ProgressPhoto[];
  notificationPrefs: NotificationPreferences;
  stepOverrides: RoutineStepOverride;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  confirmClinicianPlan: (azelaicStrength: string, tretinoinStrength: string) => Promise<void>;
  updateEnrolment: (patch: Partial<ProgrammeEnrolment>) => Promise<void>;
  advanceWeekWithToleranceConfirmation: () => Promise<void>;
  repeatCurrentWeek: () => Promise<void>;
  setStepStatus: (
    dateStr: string,
    period: RoutinePeriod,
    stepKey: string,
    stepTitle: string,
    status: StepStatus,
    productId?: string,
  ) => Promise<void>;
  saveProduct: (product: Product) => Promise<void>;
  saveJournalEntry: (entry: Omit<SkinJournalEntry, 'id' | 'updatedAt'> & { id?: string }) => Promise<void>;
  addProgressPhoto: (
    file: File,
    meta: {
      takenOn: string;
      weekNumber: number;
      angle: 'front' | 'left' | 'right';
      notes: string;
      analysis?: FaceScanAnalysis;
    },
  ) => Promise<ProgressPhoto>;
  updateProgressPhoto: (photo: ProgressPhoto) => Promise<void>;
  removeProgressPhoto: (photo: ProgressPhoto) => Promise<void>;
  updateNotificationPrefs: (patch: Partial<NotificationPreferences>) => Promise<void>;
  syncNow: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

function makeUUID(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [session, setSession] = useState<Session | null>(null);

  const [profile, setProfile] = useState<UserProfile>(() => createDefaultProfile());
  const [enrolment, setEnrolment] = useState<ProgrammeEnrolment>(() => createDefaultEnrolment());
  const [products, setProducts] = useState<Product[]>(DEFAULT_PRODUCTS);
  const [logs, setLogs] = useState<CompletionLog[]>([]);
  const [journal, setJournal] = useState<SkinJournalEntry[]>([]);
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(() =>
    createDefaultNotificationPreferences(),
  );
  const [stepOverrides, setStepOverrides] = useState<RoutineStepOverride>(DEFAULT_STEP_OVERRIDES);

  const [todayDate, setTodayDate] = useState(() => getLocalDateString(profile.timezone));
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateString(profile.timezone));

  // Keep todayDate synced with user's configured timezone (handles midnight rollover without deleting history)
  useEffect(() => {
    const refreshToday = () => {
      const current = getLocalDateString(profile.timezone || 'Asia/Kolkata');
      setTodayDate((prev) => {
        if (prev !== current) {
          setSelectedDate((sel) => (sel === prev ? current : sel));
        }
        return current;
      });
    };
    refreshToday();
    const timer = window.setInterval(refreshToday, 30_000);
    window.addEventListener('focus', refreshToday);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshToday);
    };
  }, [profile.timezone]);

  // Apply light/dark theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const isDark =
        profile.themeMode === 'dark' || (profile.themeMode === 'system' && prefersDark);
      root.classList.toggle('dark', isDark);
    };
    apply();
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    mql.addEventListener('change', apply);
    return () => mql.removeEventListener('change', apply);
  }, [profile.themeMode]);

  // Initial load from IndexedDB + Supabase session listener
  useEffect(() => {
    let active = true;

    async function init() {
      const snap = await idbLoadSnapshot();
      if (!active) return;

      const initProfile = snap.profile ?? createDefaultProfile();
      const initToday = getLocalDateString(initProfile.timezone);
      const initEnrolment = snap.enrolment ?? createDefaultEnrolment(initToday);
      const initPrefs = snap.notificationPrefs ?? createDefaultNotificationPreferences();
      const initProducts = snap.products.length > 0 ? snap.products : DEFAULT_PRODUCTS;

      if (!snap.profile) await idbSetKV('profile', initProfile);
      if (!snap.enrolment) await idbSetKV('enrolment', initEnrolment);
      if (!snap.notificationPrefs) await idbSetKV('notification_prefs', initPrefs);
      if (snap.products.length === 0) await idbReplaceProducts(initProducts);

      setProfile(initProfile);
      setEnrolment(initEnrolment);
      setNotificationPrefs(initPrefs);
      setStepOverrides(snap.stepOverrides ?? DEFAULT_STEP_OVERRIDES);
      setProducts(initProducts);
      setLogs(snap.logs);
      setJournal(snap.journal);
      setPhotos(snap.photos);
      setPendingSyncCount(snap.queueCount);
      setTodayDate(initToday);
      setSelectedDate(initToday);

      if (isSupabaseConfigured && supabase) {
        const {
          data: { session: currentSession },
        } = await supabase.auth.getSession();
        if (active) setSession(currentSession);
        if (currentSession?.user) {
          await syncWithRemote(currentSession.user.id);
        }
      }

      if (active) setReady(true);
    }

    init();

    const authSub =
      isSupabaseConfigured && supabase
        ? supabase.auth.onAuthStateChange(async (_event, newSession) => {
            if (!active) return;
            setSession(newSession);
            if (newSession?.user) {
              await syncWithRemote(newSession.user.id);
            }
          })
        : null;

    return () => {
      active = false;
      authSub?.data.subscription.unsubscribe();
    };
  }, []);

  const syncWithRemote = useCallback(async (userId: string) => {
    if (!isSupabaseConfigured || !supabase || !navigator.onLine) return;
    setIsSyncing(true);
    try {
      const remaining = await flushSyncQueue(userId);
      setPendingSyncCount(remaining);
      const remote = await pullRemoteState(userId);
      if (remote) {
        if (remote.profile) setProfile(remote.profile);
        if (remote.enrolment) setEnrolment(remote.enrolment);
        if (remote.notificationPrefs) setNotificationPrefs(remote.notificationPrefs);
        if (remote.products && remote.products.length > 0) setProducts(remote.products);
        if (remote.logs) setLogs(remote.logs);
        if (remote.journal) setJournal(remote.journal);
        if (remote.photos) setPhotos(remote.photos);
      }
    } finally {
      setIsSyncing(false);
    }
  }, []);

  // Online/offline listeners & auto-sync on reconnect
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (session?.user) {
        void syncWithRemote(session.user.id);
      }
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [session?.user, syncWithRemote]);

  const userId = session?.user?.id ?? null;

  const trackMutation = useCallback(
    async (
      entity: Parameters<typeof queueOrSyncMutation>[1],
      action: 'upsert' | 'delete',
      payload: unknown,
    ) => {
      const synced = await queueOrSyncMutation(userId, entity, action, payload);
      if (!synced) {
        setPendingSyncCount((c) => c + 1);
      }
    },
    [userId],
  );

  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      const next = { ...profile, ...patch };
      setProfile(next);
      await idbSetKV('profile', next);
      await trackMutation('profile', 'upsert', next);
    },
    [profile, trackMutation],
  );

  const setThemeMode = useCallback(
    async (mode: ThemeMode) => {
      await updateProfile({ themeMode: mode });
    },
    [updateProfile],
  );

  const updateEnrolment = useCallback(
    async (patch: Partial<ProgrammeEnrolment>) => {
      const next = { ...enrolment, ...patch };
      setEnrolment(next);
      await idbSetKV('enrolment', next);
      await trackMutation('enrolment', 'upsert', next);
    },
    [enrolment, trackMutation],
  );

  const confirmClinicianPlan = useCallback(
    async (azelaicStrength: string, tretinoinStrength: string) => {
      const next: ProgrammeEnrolment = {
        ...enrolment,
        clinicianConfirmed: true,
        clinicianConfirmedAt: new Date().toISOString(),
        azelaicStrength,
        tretinoinStrength,
      };
      setEnrolment(next);
      await idbSetKV('enrolment', next);
      await trackMutation('enrolment', 'upsert', next);

      // Update product strengths to match clinician confirmation
      const updatedProducts = products.map((p) => {
        if (p.slug === 'azelaic-acid') return { ...p, strength: azelaicStrength };
        if (p.slug === 'tretinoin') return { ...p, strength: tretinoinStrength };
        return p;
      });
      setProducts(updatedProducts);
      await idbReplaceProducts(updatedProducts);
    },
    [enrolment, products, trackMutation],
  );

  const advanceWeekWithToleranceConfirmation = useCallback(async () => {
    if (enrolment.currentWeek >= 8) return;
    const nextWeek = enrolment.currentWeek + 1;
    const next: ProgrammeEnrolment = {
      ...enrolment,
      currentWeek: nextWeek,
      toleranceConfirmedUpToWeek: Math.max(enrolment.toleranceConfirmedUpToWeek, nextWeek),
      weekStartedOn: todayDate,
    };
    setEnrolment(next);
    await idbSetKV('enrolment', next);
    await trackMutation('enrolment', 'upsert', next);
  }, [enrolment, todayDate, trackMutation]);

  const repeatCurrentWeek = useCallback(async () => {
    const next: ProgrammeEnrolment = {
      ...enrolment,
      weekStartedOn: todayDate,
      repeatWeekCount: enrolment.repeatWeekCount + 1,
    };
    setEnrolment(next);
    await idbSetKV('enrolment', next);
    await trackMutation('enrolment', 'upsert', next);
  }, [enrolment, todayDate, trackMutation]);

  const setStepStatus = useCallback(
    async (
      dateStr: string,
      period: RoutinePeriod,
      stepKey: string,
      stepTitle: string,
      status: StepStatus,
      productId?: string,
    ) => {
      triggerHaptic(status === 'completed' ? 12 : 6);
      const nowIso = new Date().toISOString();
      const existing = logs.find(
        (l) => l.routineDate === dateStr && l.period === period && l.stepKey === stepKey,
      );
      const nextLog: CompletionLog = {
        id: existing?.id ?? `${dateStr}_${period}_${stepKey}`,
        routineDate: dateStr,
        period,
        stepKey,
        stepTitle,
        productId: productId ?? existing?.productId,
        status,
        completedAt: status === 'completed' ? nowIso : undefined,
        clientUpdatedAt: nowIso,
      };

      setLogs((prev) => {
        const filtered = prev.filter((l) => l.id !== nextLog.id);
        return [...filtered, nextLog];
      });
      await idbPutCompletionLog(nextLog);
      await trackMutation('completion_log', 'upsert', nextLog);
    },
    [logs, trackMutation],
  );

  const saveProduct = useCallback(
    async (product: Product) => {
      const item: Product = product.id ? product : { ...product, id: makeUUID() };
      setProducts((prev) => {
        const exists = prev.some((p) => p.id === item.id);
        const next = exists ? prev.map((p) => (p.id === item.id ? item : p)) : [...prev, item];
        return next.sort((a, b) => a.applicationOrder - b.applicationOrder);
      });
      await idbPutProduct(item);
      await trackMutation('product', 'upsert', item);
    },
    [trackMutation],
  );

  const saveJournalEntry = useCallback(
    async (entry: Omit<SkinJournalEntry, 'id' | 'updatedAt'> & { id?: string }) => {
      const existing = journal.find((j) => j.entryDate === entry.entryDate);
      const saved: SkinJournalEntry = {
        ...entry,
        id: existing?.id ?? entry.id ?? `journal-${entry.entryDate}`,
        updatedAt: new Date().toISOString(),
      };
      setJournal((prev) => {
        const filtered = prev.filter((j) => j.entryDate !== saved.entryDate);
        return [saved, ...filtered].sort((a, b) => b.entryDate.localeCompare(a.entryDate));
      });
      await idbPutJournalEntry(saved);
      await trackMutation('skin_journal', 'upsert', saved);
    },
    [journal, trackMutation],
  );

  const addProgressPhoto = useCallback(
    async (
      file: File,
      meta: {
        takenOn: string;
        weekNumber: number;
        angle: 'front' | 'left' | 'right';
        notes: string;
        analysis?: FaceScanAnalysis;
      },
    ) => {
      const photo = await uploadProgressPhoto(userId, file, meta);
      setPhotos((prev) => [photo, ...prev]);
      return photo;
    },
    [userId],
  );

  const updateProgressPhoto = useCallback(async (photo: ProgressPhoto) => {
    setPhotos((prev) => prev.map((p) => (p.id === photo.id ? photo : p)));
    await saveUpdatedProgressPhoto(photo);
  }, []);

  const removeProgressPhoto = useCallback(
    async (photo: ProgressPhoto) => {
      setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
      await idbDeletePhoto(photo.id);
      await trackMutation('progress_photo', 'delete', photo);
    },
    [trackMutation],
  );

  const updateNotificationPrefs = useCallback(
    async (patch: Partial<NotificationPreferences>) => {
      const next = { ...notificationPrefs, ...patch };
      setNotificationPrefs(next);
      await idbSetKV('notification_prefs', next);
      await trackMutation('notification_preferences', 'upsert', next);
    },
    [notificationPrefs, trackMutation],
  );

  const syncNow = useCallback(async () => {
    if (session?.user) {
      await syncWithRemote(session.user.id);
    }
  }, [session?.user, syncWithRemote]);

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
      setSession(null);
    }
  }, []);

  const value = useMemo<AppStateContextValue>(
    () => ({
      ready,
      isOnline,
      pendingSyncCount,
      isSyncing,
      session,
      todayDate,
      selectedDate,
      setSelectedDate,
      profile,
      enrolment,
      products,
      logs,
      journal,
      photos,
      notificationPrefs,
      stepOverrides,
      updateProfile,
      setThemeMode,
      confirmClinicianPlan,
      updateEnrolment,
      advanceWeekWithToleranceConfirmation,
      repeatCurrentWeek,
      setStepStatus,
      saveProduct,
      saveJournalEntry,
      addProgressPhoto,
      updateProgressPhoto,
      removeProgressPhoto,
      updateNotificationPrefs,
      syncNow,
      signOut,
    }),
    [
      ready,
      isOnline,
      pendingSyncCount,
      isSyncing,
      session,
      todayDate,
      selectedDate,
      profile,
      enrolment,
      products,
      logs,
      journal,
      photos,
      notificationPrefs,
      stepOverrides,
      updateProfile,
      setThemeMode,
      confirmClinicianPlan,
      updateEnrolment,
      advanceWeekWithToleranceConfirmation,
      repeatCurrentWeek,
      setStepStatus,
      saveProduct,
      saveJournalEntry,
      addProgressPhoto,
      updateProgressPhoto,
      removeProgressPhoto,
      updateNotificationPrefs,
      syncNow,
      signOut,
    ],
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}
