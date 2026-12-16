/**
 * Timezone-aware local date utilities (defaults to Asia/Kolkata).
 */

export function getLocalDateString(timeZone = 'Asia/Kolkata', date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date); // YYYY-MM-DD
}

export function getLocalHour(timeZone = 'Asia/Kolkata', date = new Date()): number {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    hour12: false,
  });
  const hr = Number(formatter.format(date));
  return Number.isNaN(hr) ? date.getHours() : hr % 24;
}

export function getGreeting(timeZone = 'Asia/Kolkata', name = 'Arshad'): string {
  const hour = getLocalHour(timeZone);
  if (hour < 12) return `Good morning, ${name}`;
  if (hour < 17) return `Good afternoon, ${name}`;
  return `Good evening, ${name}`;
}

export function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
}

export function formatDateStr(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, days: number): string {
  const dt = parseDateStr(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatDateStr(dt);
}

export function diffDays(fromDateStr: string, toDateStr: string): number {
  const a = parseDateStr(fromDateStr).getTime();
  const b = parseDateStr(toDateStr).getTime();
  return Math.round((b - a) / 86400000);
}

/**
 * Returns 0 = Monday .. 6 = Sunday for a YYYY-MM-DD date string.
 */
export function getMondayFirstWeekday(dateStr: string): number {
  const jsDay = parseDateStr(dateStr).getUTCDay(); // 0=Sun..6=Sat
  return (jsDay + 6) % 7; // 0=Mon..6=Sun
}

/**
 * Returns the Monday..Sunday 7-day range containing `anchorDateStr`.
 */
export function getWeekDates(anchorDateStr: string): string[] {
  const weekday = getMondayFirstWeekday(anchorDateStr);
  const monday = addDays(anchorDateStr, -weekday);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function formatTimeDisplay(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatTimestamp(iso?: string, timeZone = 'Asia/Kolkata'): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function formatShortDate(dateStr: string): string {
  const dt = parseDateStr(dateStr);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatFullDate(dateStr: string): string {
  const dt = parseDateStr(dateStr);
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const WEEKDAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
