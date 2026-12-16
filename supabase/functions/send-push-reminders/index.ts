// Supabase Edge Function: send-push-reminders
// Invoked every 15 minutes by pg_cron (or manually for test notifications).
// Uses service role key ONLY on the server and VAPID keys from Supabase secrets.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import webpush from 'npm:web-push@3.6.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface PrefRow {
  user_id: string;
  morning_enabled: boolean;
  morning_time: string;
  evening_enabled: boolean;
  evening_time: string;
  sunscreen_enabled: boolean;
  sunscreen_time: string;
  progress_photo_enabled: boolean;
  progress_photo_interval_days: number;
  weekly_review_enabled: boolean;
  weekly_review_day: number;
  skip_if_completed: boolean;
  timezone: string;
  last_photo_reminded_on: string | null;
}

function getLocalDateParts(now: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    weekday: 'short',
  });
  const parts = Object.fromEntries(formatter.formatToParts(now).map((p) => [p.type, p.value]));
  const dateStr = `${parts.year}-${parts.month}-${parts.day}`;
  const minutesOfDay = Number(parts.hour) * 60 + Number(parts.minute);
  const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { dateStr, minutesOfDay, weekday: weekdayMap[parts.weekday] ?? 0 };
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function isWithinWindow(currentMinutes: number, targetMinutes: number, windowMinutes = 15): boolean {
  return currentMinutes >= targetMinutes && currentMinutes < targetMinutes + windowMinutes;
}

function isTretinoinNight(week: number, weekday: number): boolean {
  // weekday: 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
  if (week <= 2) return weekday === 4;
  if (week === 3) return weekday === 3 || weekday === 6;
  if (week === 4) return weekday === 3 || weekday === 0;
  return weekday === 3 || weekday === 6;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
    const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
    const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:hello@invored.com';

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error('Missing Supabase server credentials');
    }

    if (vapidPublicKey && vapidPrivateKey) {
      webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const now = new Date();

    const { data: prefs, error: prefsError } = await supabase
      .from('notification_preferences')
      .select('*');

    if (prefsError) throw prefsError;

    const results: Array<{ userId: string; type: string; status: string }> = [];

    for (const pref of (prefs ?? []) as PrefRow[]) {
      const tz = pref.timezone || 'Asia/Kolkata';
      const local = getLocalDateParts(now, tz);

      const { data: subs } = await supabase
        .from('push_subscriptions')
        .select('*')
        .eq('user_id', pref.user_id)
        .eq('is_active', true);

      if (!subs || subs.length === 0) continue;

      const { data: enrolment } = await supabase
        .from('programme_enrolments')
        .select('current_week, clinician_confirmed, pause_tretinoin')
        .eq('user_id', pref.user_id)
        .maybeSingle();

      const dueNotifications: Array<{
        type: 'morning' | 'sunscreen' | 'evening' | 'progress_photo' | 'weekly_review';
        title: string;
        body: string;
        deepLink: string;
        periodCheck?: 'am' | 'pm';
      }> = [];

      if (pref.morning_enabled && isWithinWindow(local.minutesOfDay, parseTimeToMinutes(pref.morning_time))) {
        dueNotifications.push({
          type: 'morning',
          title: 'Your morning routine is ready',
          body: 'Start your day with hydration, skincare and sun protection.',
          deepLink: '/?tab=today&routine=am',
          periodCheck: 'am',
        });
      }

      if (pref.sunscreen_enabled && isWithinWindow(local.minutesOfDay, parseTimeToMinutes(pref.sunscreen_time))) {
        dueNotifications.push({
          type: 'sunscreen',
          title: 'Midday sunscreen top-up',
          body: 'Reapply BOJ Aqua-Fresh SPF50+ and SPF50 lip balm if outdoors.',
          deepLink: '/?tab=today&routine=am',
        });
      }

      if (pref.evening_enabled && isWithinWindow(local.minutesOfDay, parseTimeToMinutes(pref.evening_time))) {
        const tretActive =
          enrolment?.clinician_confirmed &&
          !enrolment?.pause_tretinoin &&
          isTretinoinNight(enrolment?.current_week ?? 1, local.weekday);

        dueNotifications.push({
          type: 'evening',
          title: tretActive ? 'Tonight is a Tretinoin night' : 'Tonight is a recovery night',
          body: tretActive
            ? 'Cleanse gently, buffer with Dr. Althea 345, apply pea-sized Tretinoin and seal.'
            : 'Cleanse, moisturise and let your skin recover.',
          deepLink: '/?tab=today&routine=pm',
          periodCheck: 'pm',
        });
      }

      if (
        pref.weekly_review_enabled &&
        local.weekday === pref.weekly_review_day &&
        isWithinWindow(local.minutesOfDay, 19 * 60)
      ) {
        dueNotifications.push({
          type: 'weekly_review',
          title: 'Weekly skincare review',
          body: 'Check your adherence and confirm skin tolerance before advancing your week.',
          deepLink: '/?tab=progress',
        });
      }

      if (pref.progress_photo_enabled && isWithinWindow(local.minutesOfDay, 9 * 60)) {
        const last = pref.last_photo_reminded_on ? new Date(pref.last_photo_reminded_on) : null;
        const daysSince = last ? Math.floor((now.getTime() - last.getTime()) / 86400000) : 999;
        if (daysSince >= (pref.progress_photo_interval_days || 14)) {
          dueNotifications.push({
            type: 'progress_photo',
            title: '14-day progress photo check-in',
            body: 'Capture a consistent natural-light photo to track your skin journey.',
            deepLink: '/?tab=journal&action=photo',
          });
        }
      }

      for (const notif of dueNotifications) {
        // Deduplicate per day
        const { data: existingLog } = await supabase
          .from('notification_logs')
          .select('id')
          .eq('user_id', pref.user_id)
          .eq('notification_type', notif.type)
          .eq('scheduled_for', local.dateStr)
          .maybeSingle();

        if (existingLog) continue;

        // Skip if routine already completed
        if (pref.skip_if_completed && notif.periodCheck) {
          const { data: logs } = await supabase
            .from('completion_logs')
            .select('status')
            .eq('user_id', pref.user_id)
            .eq('routine_date', local.dateStr)
            .eq('period', notif.periodCheck);

          if (logs && logs.length > 0 && logs.every((l) => l.status !== 'pending')) {
            await supabase.from('notification_logs').insert({
              user_id: pref.user_id,
              notification_type: notif.type,
              scheduled_for: local.dateStr,
              title: notif.title,
              body: notif.body,
              deep_link: notif.deepLink,
              status: 'skipped_completed',
            });
            results.push({ userId: pref.user_id, type: notif.type, status: 'skipped_completed' });
            continue;
          }
        }

        let delivered = false;
        let lastErr = '';
        for (const sub of subs) {
          try {
            await webpush.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: { p256dh: sub.p256dh, auth: sub.auth },
              },
              JSON.stringify({
                title: notif.title,
                body: notif.body,
                url: notif.deepLink,
                tag: `skinroutine-${notif.type}-${local.dateStr}`,
              }),
            );
            delivered = true;
          } catch (pushErr: unknown) {
            lastErr = String(pushErr);
            const statusCode = (pushErr as { statusCode?: number })?.statusCode;
            if (statusCode === 404 || statusCode === 410) {
              await supabase.from('push_subscriptions').update({ is_active: false }).eq('id', sub.id);
            }
          }
        }

        await supabase.from('notification_logs').insert({
          user_id: pref.user_id,
          notification_type: notif.type,
          scheduled_for: local.dateStr,
          title: notif.title,
          body: notif.body,
          deep_link: notif.deepLink,
          status: delivered ? 'sent' : 'failed',
          error_message: delivered ? null : lastErr,
        });

        if (delivered && notif.type === 'progress_photo') {
          await supabase
            .from('notification_preferences')
            .update({ last_photo_reminded_on: local.dateStr })
            .eq('user_id', pref.user_id);
        }

        results.push({ userId: pref.user_id, type: notif.type, status: delivered ? 'sent' : 'failed' });
      }
    }

    return new Response(JSON.stringify({ processed: results.length, results }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
