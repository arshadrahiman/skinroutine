import React, { useState } from 'react';
import {
  Bell,
  Cloud,
  Download,
  LogOut,
  Moon,
  Share,
  Smartphone,
  Sun,
  User,
  RefreshCw,
} from 'lucide-react';
import { Badge, Button, Card, Switch } from '@/components/ui/primitives';
import { useAppState } from '@/context/AppStateContext';
import {
  getNotificationPermission,
  getPushSupportState,
  isStandalonePWA,
  showLocalPreviewNotification,
  subscribeToWebPush,
} from '@/lib/push';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import type { ThemeMode } from '@/types/skinroutine';

const TIMEZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles',
];

export function SettingsScreen() {
  const {
    profile,
    enrolment,
    products,
    logs,
    journal,
    notificationPrefs,
    session,
    isOnline,
    pendingSyncCount,
    isSyncing,
    updateProfile,
    setThemeMode,
    updateNotificationPrefs,
    syncNow,
    signOut,
  } = useAppState();

  const [nameInput, setNameInput] = useState(profile.displayName);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [pushPerm, setPushPerm] = useState(() => getNotificationPermission());

  // Auth form state
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authStatus, setAuthStatus] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const pushSupport = getPushSupportState();
  const standalone = isStandalonePWA();

  const handleEnablePush = async () => {
    const res = await subscribeToWebPush();
    setPushMessage(res.message);
    setPushPerm(getNotificationPermission());
  };

  const handleTestNotification = async () => {
    const ok = await showLocalPreviewNotification(
      'Your morning routine is ready',
      'Start your day with hydration, skincare and sun protection.',
      `${import.meta.env.BASE_URL}?tab=today&routine=am`,
    );
    setPushPerm(getNotificationPermission());
    setPushMessage(
      ok
        ? 'Preview notification sent!'
        : 'Browser blocked or unsupported — check notification permissions.',
    );
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthLoading(true);
    setAuthStatus(null);
    try {
      if (authMode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
          options: { data: { display_name: profile.displayName } },
        });
        if (error) throw error;
        setAuthStatus('Account created! Check your inbox if email confirmation is enabled.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword,
        });
        if (error) throw error;
        setAuthStatus('Signed in and syncing records.');
      }
    } catch (err: unknown) {
      setAuthStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile,
      enrolment,
      products,
      completionLogs: logs,
      skinJournal: journal,
      notificationPrefs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `skinroutine-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="pt-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#53605C] dark:text-[#A8BBA5]">
          Preferences & Sync
        </p>
        <h1 className="text-2xl font-bold tracking-tight mt-0.5">Settings</h1>
      </div>

      {/* Personal Profile & Appearance */}
      <Card className="p-4 space-y-4">
        <div className="flex items-center gap-2">
          <User className="h-4 w-4 text-[#193E35] dark:text-[#A8BBA5]" />
          <h2 className="text-sm font-bold">Profile & Appearance</h2>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Your name"
            className="flex-1 h-10 rounded-2xl border border-[#193E35]/15 dark:border-white/15 bg-[#F6F5F0] dark:bg-[#161B1A] px-3.5 text-sm font-medium"
          />
          <Button
            size="md"
            variant="secondary"
            onClick={() => updateProfile({ displayName: nameInput.trim() || 'Arshad' })}
          >
            Save
          </Button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#53605C] dark:text-[#B8C4BF] mb-1.5">
            Theme
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'system', label: 'Auto', icon: Smartphone },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setThemeMode(id as ThemeMode)}
                className={cn(
                  'h-10 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors',
                  profile.themeMode === id
                    ? 'bg-[#193E35] text-[#F6F5F0] border-[#193E35] dark:bg-[#A8BBA5] dark:text-[#161B1A]'
                    : 'bg-[#F6F5F0] dark:bg-[#161B1A] border-[#193E35]/10 text-[#53605C] dark:text-[#B8C4BF]',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#53605C] dark:text-[#B8C4BF] mb-1.5">
            Timezone (for daily reset & push reminders)
          </label>
          <select
            value={profile.timezone}
            onChange={(e) => {
              const tz = e.target.value;
              void updateProfile({ timezone: tz });
              void updateNotificationPrefs({ timezone: tz });
            }}
            className="w-full h-10 rounded-2xl border border-[#193E35]/15 dark:border-white/15 bg-[#F6F5F0] dark:bg-[#161B1A] px-3 text-sm"
          >
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {/* Mobile Push Notifications */}
      <Card className="p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#193E35] dark:text-[#A8BBA5]" />
            <h2 className="text-sm font-bold">Notifications</h2>
          </div>
          <Badge variant={pushPerm === 'granted' ? 'sage' : 'muted'}>
            {pushPerm === 'granted' ? 'Allowed' : pushPerm}
          </Badge>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold">Morning skincare</p>
              <p className="text-[11px] text-[#53605C] dark:text-[#B8C4BF]">
                Daily hydration, Azelaic & SPF reminder
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={notificationPrefs.morningTime}
                onChange={(e) => updateNotificationPrefs({ morningTime: e.target.value })}
                className="h-8 rounded-xl border border-[#193E35]/15 dark:border-white/15 bg-[#F6F5F0] dark:bg-[#161B1A] px-2 text-xs"
              />
              <Switch
                checked={notificationPrefs.morningEnabled}
                onCheckedChange={(v) => updateNotificationPrefs({ morningEnabled: v })}
                ariaLabel="Morning skincare reminder"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold">Sunscreen reminder</p>
              <p className="text-[11px] text-[#53605C] dark:text-[#B8C4BF]">
                Optional midday SPF50+ reapplication
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={notificationPrefs.sunscreenTime}
                onChange={(e) => updateNotificationPrefs({ sunscreenTime: e.target.value })}
                className="h-8 rounded-xl border border-[#193E35]/15 dark:border-white/15 bg-[#F6F5F0] dark:bg-[#161B1A] px-2 text-xs"
              />
              <Switch
                checked={notificationPrefs.sunscreenEnabled}
                onCheckedChange={(v) => updateNotificationPrefs({ sunscreenEnabled: v })}
                ariaLabel="Sunscreen reminder"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold">Evening skincare</p>
              <p className="text-[11px] text-[#53605C] dark:text-[#B8C4BF]">
                Adapts copy for Tretinoin vs Recovery nights
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={notificationPrefs.eveningTime}
                onChange={(e) => updateNotificationPrefs({ eveningTime: e.target.value })}
                className="h-8 rounded-xl border border-[#193E35]/15 dark:border-white/15 bg-[#F6F5F0] dark:bg-[#161B1A] px-2 text-xs"
              />
              <Switch
                checked={notificationPrefs.eveningEnabled}
                onCheckedChange={(v) => updateNotificationPrefs({ eveningEnabled: v })}
                ariaLabel="Evening skincare reminder"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1 border-t border-[#193E35]/10 dark:border-white/10">
            <div>
              <p className="text-xs font-bold">Progress photo reminder</p>
              <p className="text-[11px] text-[#53605C] dark:text-[#B8C4BF]">Every 14 days</p>
            </div>
            <Switch
              checked={notificationPrefs.progressPhotoEnabled}
              onCheckedChange={(v) => updateNotificationPrefs({ progressPhotoEnabled: v })}
              ariaLabel="14-day progress photo reminder"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold">Weekly skincare review</p>
              <p className="text-[11px] text-[#53605C] dark:text-[#B8C4BF]">
                Sunday adherence & tolerance check-in
              </p>
            </div>
            <Switch
              checked={notificationPrefs.weeklyReviewEnabled}
              onCheckedChange={(v) => updateNotificationPrefs({ weeklyReviewEnabled: v })}
              ariaLabel="Weekly skincare review"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold">Skip completed-routine reminders</p>
              <p className="text-[11px] text-[#53605C] dark:text-[#B8C4BF]">
                Do not notify if today&apos;s AM or PM steps are already logged
              </p>
            </div>
            <Switch
              checked={notificationPrefs.skipIfCompleted}
              onCheckedChange={(v) => updateNotificationPrefs({ skipIfCompleted: v })}
              ariaLabel="Skip completed routine reminders"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2">
          <Button size="md" onClick={handleEnablePush}>
            Enable Web Push
          </Button>
          <Button size="md" variant="secondary" onClick={handleTestNotification}>
            Test notification
          </Button>
        </div>

        {(pushMessage || pushSupport !== 'ready') && (
          <p className="text-xs text-[#53605C] dark:text-[#B8C4BF] bg-[#EFEDE6] dark:bg-[#252E2C] rounded-2xl p-3">
            {pushMessage ||
              (pushSupport === 'ios_needs_install'
                ? 'On iOS, install SkinRoutine to your Home Screen first (Safari → Share → Add to Home Screen) to enable Web Push.'
                : 'Push notifications are unavailable in this browser; in-app checklists remain fully active.')}
          </p>
        )}
      </Card>

      {/* iPhone / Android PWA Install Guidance */}
      <Card className="p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share className="h-4 w-4 text-[#193E35] dark:text-[#A8BBA5]" />
            <h2 className="text-sm font-bold">Install on iPhone / Android</h2>
          </div>
          {standalone && <Badge variant="sage">Installed</Badge>}
        </div>
        <ol className="text-xs text-[#53605C] dark:text-[#B8C4BF] space-y-1.5 list-decimal list-inside leading-relaxed">
          <li>Open SkinRoutine in Safari (iPhone, iOS 16.4+) or Chrome (Android).</li>
          <li>
            Tap <strong>Share</strong> (iOS) or the browser menu (Android) and choose{' '}
            <strong>Add to Home Screen</strong>.
          </li>
          <li>Launch SkinRoutine from your Home Screen icon.</li>
          <li>Tap <strong>Enable Web Push</strong> above and allow notifications.</li>
        </ol>
      </Card>

      {/* Cloud Sync & Supabase Auth */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-[#193E35] dark:text-[#A8BBA5]" />
            <h2 className="text-sm font-bold">Cloud Sync & Account</h2>
          </div>
          <Badge variant={isOnline ? 'sage' : 'amber'}>
            {isOnline ? 'Online' : 'Offline'}
            {pendingSyncCount > 0 ? ` · ${pendingSyncCount} queued` : ''}
          </Badge>
        </div>

        {!isSupabaseConfigured ? (
          <p className="text-xs text-[#53605C] dark:text-[#B8C4BF] leading-relaxed">
            Running in <strong>Local-First Personal Mode</strong> (IndexedDB). Add{' '}
            <code className="font-mono text-[11px]">VITE_SUPABASE_URL</code> and{' '}
            <code className="font-mono text-[11px]">VITE_SUPABASE_ANON_KEY</code> in{' '}
            <code className="font-mono text-[11px]">.env</code> to enable multi-device Supabase sync
            and scheduled Web Push delivery.
          </p>
        ) : session ? (
          <div className="space-y-3">
            <p className="text-xs text-[#53605C] dark:text-[#B8C4BF]">
              Signed in as <strong>{session.user.email}</strong>
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={syncNow} disabled={isSyncing}>
                <RefreshCw className={cn('h-3.5 w-3.5', isSyncing && 'animate-spin')} />
                {isSyncing ? 'Syncing…' : 'Sync now'}
              </Button>
              <Button size="sm" variant="danger" onClick={signOut}>
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleAuthSubmit} className="space-y-2.5">
            <input
              type="email"
              required
              value={authEmail}
              onChange={(e) => setAuthEmail(e.target.value)}
              placeholder="Email address"
              className="w-full h-10 rounded-2xl border border-[#193E35]/15 dark:border-white/15 bg-[#F6F5F0] dark:bg-[#161B1A] px-3 text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              value={authPassword}
              onChange={(e) => setAuthPassword(e.target.value)}
              placeholder="Password (min 6 chars)"
              className="w-full h-10 rounded-2xl border border-[#193E35]/15 dark:border-white/15 bg-[#F6F5F0] dark:bg-[#161B1A] px-3 text-sm"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setAuthMode((m) => (m === 'signin' ? 'signup' : 'signin'))}
                className="text-xs font-semibold text-[#193E35] dark:text-[#A8BBA5] underline cursor-pointer"
              >
                {authMode === 'signin' ? 'Create an account' : 'Already have an account? Sign in'}
              </button>
              <Button type="submit" size="sm" disabled={authLoading}>
                {authLoading ? 'Please wait…' : authMode === 'signin' ? 'Sign in' : 'Sign up'}
              </Button>
            </div>
            {authStatus && <p className="text-xs text-[#53605C] dark:text-[#B8C4BF]">{authStatus}</p>}
          </form>
        )}

        <div className="pt-2 border-t border-[#193E35]/10 dark:border-white/10 flex items-center justify-between">
          <span className="text-xs text-[#53605C] dark:text-[#B8C4BF]">
            Export local skincare data
          </span>
          <Button size="sm" variant="ghost" onClick={handleExportJson}>
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </Button>
        </div>
      </Card>

      <p className="text-center text-[11px] text-[#7C8884] pt-2">
        SkinRoutine · Consistency. Care. Confidence.
      </p>
    </div>
  );
}
