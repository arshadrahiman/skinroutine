-- SkinRoutine Initial Database Schema (Multi-User SaaS Ready with Strict RLS)
-- Invored Technologies · Personal-first skincare tracking PWA

create extension if not exists "pgcrypto";
create extension if not exists "pg_cron" with schema extensions;

-- Helper: updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Arshad',
  timezone text not null default 'Asia/Kolkata',
  theme_mode text not null default 'system' check (theme_mode in ('light', 'dark', 'system')),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 2. products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text,
  name text not null,
  brand text not null default '',
  category text not null check (category in ('cleanser', 'moisturiser', 'treatment', 'sunscreen', 'lip_care', 'other')),
  active_ingredient text,
  strength text,
  usage_instructions text not null default '',
  application_order integer not null default 1,
  is_optional boolean not null default false,
  is_active_treatment boolean not null default false,
  purchase_date date,
  expiry_date date,
  opened_date date,
  is_archived boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_products_user on public.products(user_id);

-- 3. routine_templates
create table if not exists public.routine_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null check (code in ('am_basic', 'am_azelaic', 'pm_recovery', 'pm_tretinoin', 'custom')),
  period text not null check (period in ('am', 'pm')),
  title text not null,
  subtitle text not null default '',
  default_time text not null default '07:00',
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, code)
);

-- 4. routine_steps
create table if not exists public.routine_steps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  template_id uuid not null references public.routine_templates(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  step_order integer not null,
  title text not null,
  instructions text not null default '',
  is_optional boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_routine_steps_template on public.routine_steps(template_id, step_order);

-- 5. programme_enrolments (8-week routine engine state & clinical guardrails)
create table if not exists public.programme_enrolments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  programme_name text not null default '8-Week Tolerance & Glow',
  start_date date not null default current_date,
  current_week integer not null default 1 check (current_week between 1 and 8),
  week_started_on date not null default current_date,
  total_weeks integer not null default 8,
  clinician_confirmed boolean not null default false,
  clinician_confirmed_at timestamptz,
  azelaic_strength text not null default '10%',
  tretinoin_strength text not null default '0.025%',
  tolerance_confirmed_up_to_week integer not null default 1,
  pause_azelaic boolean not null default false,
  pause_tretinoin boolean not null default false,
  repeat_week_count integer not null default 0,
  status text not null default 'active' check (status in ('active', 'paused', 'completed')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id)
);

-- 6. daily_routines (materialized/overridable daily schedule snapshot per local date)
create table if not exists public.daily_routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  routine_date date not null,
  week_number integer not null check (week_number between 1 and 8),
  am_template_code text not null,
  pm_template_code text not null,
  is_azelaic_day boolean not null default false,
  is_tretinoin_night boolean not null default false,
  is_recovery_night boolean not null default true,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, routine_date)
);

create index if not exists idx_daily_routines_user_date on public.daily_routines(user_id, routine_date desc);

-- 7. completion_logs
create table if not exists public.completion_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  routine_date date not null,
  period text not null check (period in ('am', 'pm')),
  step_key text not null,
  step_title text not null,
  product_id uuid references public.products(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'completed', 'skipped')),
  completed_at timestamptz,
  client_updated_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, routine_date, period, step_key)
);

create index if not exists idx_completion_logs_user_date on public.completion_logs(user_id, routine_date desc);

-- 8. skin_journal
create table if not exists public.skin_journal (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_date date not null,
  dryness smallint not null default 0 check (dryness between 0 and 5),
  redness smallint not null default 0 check (redness between 0 and 5),
  burning smallint not null default 0 check (burning between 0 and 5),
  peeling smallint not null default 0 check (peeling between 0 and 5),
  acne smallint not null default 0 check (acne between 0 and 5),
  pigmentation smallint not null default 0 check (pigmentation between 0 and 5),
  hydration smallint not null default 3 check (hydration between 0 and 5),
  notes text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, entry_date)
);

create index if not exists idx_skin_journal_user_date on public.skin_journal(user_id, entry_date desc);

-- 9. progress_photos
create table if not exists public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  taken_on date not null,
  week_number integer not null default 1 check (week_number between 1 and 8),
  angle text not null default 'front' check (angle in ('front', 'left', 'right')),
  storage_path text not null,
  notes text not null default '',
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_progress_photos_user_date on public.progress_photos(user_id, taken_on desc);

-- 10. notification_preferences
create table if not exists public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  morning_enabled boolean not null default true,
  morning_time text not null default '07:00',
  evening_enabled boolean not null default true,
  evening_time text not null default '21:30',
  sunscreen_enabled boolean not null default false,
  sunscreen_time text not null default '12:00',
  progress_photo_enabled boolean not null default true,
  progress_photo_interval_days integer not null default 14,
  weekly_review_enabled boolean not null default true,
  weekly_review_day smallint not null default 0 check (weekly_review_day between 0 and 6),
  skip_if_completed boolean not null default true,
  timezone text not null default 'Asia/Kolkata',
  last_photo_reminded_on date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id)
);

-- 11. push_subscriptions
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, endpoint)
);

-- 12. notification_logs
create table if not exists public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  notification_type text not null check (notification_type in ('morning', 'sunscreen', 'evening', 'progress_photo', 'weekly_review', 'test')),
  scheduled_for date not null,
  title text not null,
  body text not null,
  deep_link text not null default '/',
  status text not null default 'sent' check (status in ('sent', 'skipped_completed', 'failed', 'no_subscription')),
  error_message text,
  sent_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_notification_logs_dedup
  on public.notification_logs(user_id, notification_type, scheduled_for);

-- Attach updated_at triggers
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'profiles', 'products', 'routine_templates', 'routine_steps',
    'programme_enrolments', 'daily_routines', 'completion_logs',
    'skin_journal', 'notification_preferences', 'push_subscriptions'
  ]
  loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I;', tbl, tbl);
    execute format('create trigger trg_%I_updated_at before update on public.%I for each row execute function public.set_updated_at();', tbl, tbl);
  end loop;
end $$;

-- Row Level Security (strict per-user isolation)
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.routine_templates enable row level security;
alter table public.routine_steps enable row level security;
alter table public.programme_enrolments enable row level security;
alter table public.daily_routines enable row level security;
alter table public.completion_logs enable row level security;
alter table public.skin_journal enable row level security;
alter table public.progress_photos enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_logs enable row level security;

-- Policies
create policy "Users manage own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "Users manage own products" on public.products
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own routine templates" on public.routine_templates
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own routine steps" on public.routine_steps
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own programme enrolment" on public.programme_enrolments
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own daily routines" on public.daily_routines
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own completion logs" on public.completion_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own skin journal" on public.skin_journal
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own progress photos" on public.progress_photos
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own notification preferences" on public.notification_preferences
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own push subscriptions" on public.push_subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users view own notification logs" on public.notification_logs
  for select using (auth.uid() = user_id);

-- Private Storage Bucket for Progress Photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'progress-photos',
  'progress-photos',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
on conflict (id) do nothing;

create policy "Users upload own progress photos"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'progress-photos'
  and auth.uid()::text = (storage.foldername(name))[1]
);

create policy "Users read own progress photos"
on storage.objects for select
to authenticated
using (
  bucket_id = 'progress-photos'
  and auth.uid()::text = (storage.foldername(name))[1]
);

create policy "Users delete own progress photos"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'progress-photos'
  and auth.uid()::text = (storage.foldername(name))[1]
);
