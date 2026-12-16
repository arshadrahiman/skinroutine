# SkinRoutine — Consistency. Care. Confidence.

A mobile-first Progressive Web App (PWA) for personal skincare routine tracking, eight-week active tolerance progression, symptom journaling, private photo comparison, and Web Push reminders.

Designed for personal use first and architected as a multi-user Supabase SaaS (Invored Technologies).

## Features

- **Today Dashboard**: Personalised greeting, Week 1–8 phase badge, animated circular progress ring, Monday–Sunday calendar strip, AM & PM routine cards, step checkboxes + skip actions + timestamps + application instructions, and contextual skin insights.
- **8-Week Routine Engine**:
  - **Week 1–2**: Azelaic acid Mon & Sun · Tretinoin Thu
  - **Week 3**: Azelaic acid Mon & Thu · Tretinoin Wed & Sat
  - **Week 4**: Azelaic acid Mon & Fri · Tretinoin Wed & Sun
  - **Week 5–8**: Azelaic acid Mon, Tue, Thu, Fri & Sun · Tretinoin Wed & Sat
  - **Safety Guardrails**: Requires clinician & strength confirmation before activating actives; never auto-escalates frequency without tolerance confirmation; supports repeating a week and pausing Azelaic acid or Tretinoin independently.
- **Product Inventory**: Pre-seeded regimen (Cetaphil Gentle Cleanser, Azelaic Acid, Cetaphil Radiance Moisturiser, BOJ Aqua-Fresh SPF50+, DermDoc SPF50 Lip Balm, Dr. Althea 345 Relief Cream, Tretinoin, Vaseline Pink Lip Therapy, optional Laneige Lip Sleeping Mask) with purchase/expiry tracking.
- **Progress & History**: Streaks, 7-day & 30-day adherence, Recharts consistency charts, and a 28-day interactive calendar to review or edit past completion records.
- **Skin Journal & Photo Comparison**: Daily 0–5 severity scale (Dryness, Redness, Burning, Peeling, Acne, Pigmentation, Hydration), notes, trend charts, private progress photos, and side-by-side / split-slider comparison.
- **Offline-First + PWA**: IndexedDB persistence (`idb`) with automatic sync queue, Workbox offline shell, standalone manifest, iOS/Android icons, and Web Push VAPID service worker with deep links.

## Local Development

```bash
npm install
cp .env.example .env
npm run dev
```

Without Supabase keys in `.env`, SkinRoutine runs in **Local-First Personal Mode** using IndexedDB so every feature works immediately offline and locally.

## Supabase Setup (Cloud Sync, Auth, Storage & Scheduled Push)

1. Create a Supabase project and run the migrations in `supabase/migrations/` in order:
   - `202612160001_initial_schema.sql` (12 tables, RLS policies, private `progress-photos` bucket)
   - `202612160002_seed_and_auth_trigger.sql` (auto-seeds products & templates on user signup)
   - `202612160003_cron_reminders.sql` (pg_cron dispatch setup)
2. Generate VAPID keys for Web Push:
   ```bash
   npx web-push generate-vapid-keys
   ```
3. Configure `.env` for the frontend (never put `SUPABASE_SERVICE_ROLE_KEY` in `.env` with `VITE_`):
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   VITE_VAPID_PUBLIC_KEY=your-vapid-public-key
   VITE_APP_TIMEZONE=Asia/Kolkata
   ```
4. Deploy Edge Functions and secrets:
   ```bash
   supabase secrets set SUPABASE_SERVICE_ROLE_KEY=... VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:hello@invored.com
   supabase functions deploy push-subscribe
   supabase functions deploy send-push-reminders
   ```

## Deploying to Vercel & Installing on iPhone

1. Push to GitHub and import into Vercel (`npm run build`, output `dist`).
2. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_VAPID_PUBLIC_KEY` in Vercel Environment Variables.
3. Open your HTTPS Vercel URL in **Safari** on iPhone (iOS 16.4+), tap **Share** → **Add to Home Screen**, open SkinRoutine from the Home Screen, and enable Web Push in **Settings**.

## Verification

```bash
npm run typecheck
npm test
npm run build
```
