import {
  idbClearSyncMutation,
  idbEnqueueMutation,
  idbGetSyncQueue,
  idbPutCompletionLog,
  idbPutJournalEntry,
  idbPutPhoto,
  idbPutProduct,
  idbReplaceCompletionLogs,
  idbReplaceJournalEntries,
  idbReplaceProducts,
  idbSetKV,
} from '@/lib/idb';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type {
  CompletionLog,
  FaceScanAnalysis,
  NotificationPreferences,
  Product,
  ProgrammeEnrolment,
  ProgressPhoto,
  SkinJournalEntry,
  SyncMutation,
  UserProfile,
} from '@/types/skinroutine';

function makeId(prefix = 'sr'): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export async function queueOrSyncMutation(
  userId: string | null,
  entity: SyncMutation['entity'],
  action: SyncMutation['action'],
  payload: unknown,
): Promise<boolean> {
  const mutation: SyncMutation = {
    id: makeId('mut'),
    entity,
    action,
    payload,
    createdAt: new Date().toISOString(),
  };

  if (!isSupabaseConfigured || !supabase || !userId || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    await idbEnqueueMutation(mutation);
    return false;
  }

  try {
    await executeMutationOnSupabase(userId, mutation);
    return true;
  } catch {
    await idbEnqueueMutation(mutation);
    return false;
  }
}

async function executeMutationOnSupabase(userId: string, mutation: SyncMutation): Promise<void> {
  if (!supabase) return;

  switch (mutation.entity) {
    case 'profile': {
      const p = mutation.payload as UserProfile;
      const { error } = await supabase.from('profiles').upsert({
        id: userId,
        display_name: p.displayName,
        timezone: p.timezone,
        theme_mode: p.themeMode,
        onboarding_completed: p.onboardingCompleted,
      });
      if (error) throw error;
      break;
    }

    case 'product': {
      const prod = mutation.payload as Product;
      const { error } = await supabase.from('products').upsert({
        id: prod.id,
        user_id: userId,
        slug: prod.slug ?? null,
        name: prod.name,
        brand: prod.brand,
        category: prod.category,
        active_ingredient: prod.activeIngredient ?? null,
        strength: prod.strength ?? null,
        usage_instructions: prod.usageInstructions,
        application_order: prod.applicationOrder,
        is_optional: prod.isOptional,
        is_active_treatment: prod.isActiveTreatment,
        purchase_date: prod.purchaseDate || null,
        expiry_date: prod.expiryDate || null,
        opened_date: prod.openedDate || null,
        is_archived: prod.isArchived,
      });
      if (error) throw error;
      break;
    }

    case 'enrolment': {
      const e = mutation.payload as ProgrammeEnrolment;
      const { error } = await supabase.from('programme_enrolments').upsert(
        {
          user_id: userId,
          programme_name: e.programmeName,
          start_date: e.startDate,
          current_week: e.currentWeek,
          week_started_on: e.weekStartedOn,
          total_weeks: e.totalWeeks,
          clinician_confirmed: e.clinicianConfirmed,
          clinician_confirmed_at: e.clinicianConfirmedAt ?? null,
          azelaic_strength: e.azelaicStrength,
          tretinoin_strength: e.tretinoinStrength,
          tolerance_confirmed_up_to_week: e.toleranceConfirmedUpToWeek,
          pause_azelaic: e.pauseAzelaic,
          pause_tretinoin: e.pauseTretinoin,
          repeat_week_count: e.repeatWeekCount,
          status: e.status,
        },
        { onConflict: 'user_id' },
      );
      if (error) throw error;
      break;
    }

    case 'completion_log': {
      const log = mutation.payload as CompletionLog;
      const { error } = await supabase.from('completion_logs').upsert(
        {
          user_id: userId,
          routine_date: log.routineDate,
          period: log.period,
          step_key: log.stepKey,
          step_title: log.stepTitle,
          product_id: log.productId && /^[0-9a-f-]{36}$/i.test(log.productId) ? log.productId : null,
          status: log.status,
          completed_at: log.completedAt ?? null,
          client_updated_at: log.clientUpdatedAt,
        },
        { onConflict: 'user_id,routine_date,period,step_key' },
      );
      if (error) throw error;
      break;
    }

    case 'skin_journal': {
      const j = mutation.payload as SkinJournalEntry;
      const { error } = await supabase.from('skin_journal').upsert(
        {
          user_id: userId,
          entry_date: j.entryDate,
          dryness: j.dryness,
          redness: j.redness,
          burning: j.burning,
          peeling: j.peeling,
          acne: j.acne,
          pigmentation: j.pigmentation,
          hydration: j.hydration,
          notes: j.notes,
        },
        { onConflict: 'user_id,entry_date' },
      );
      if (error) throw error;
      break;
    }

    case 'notification_preferences': {
      const np = mutation.payload as NotificationPreferences;
      const { error } = await supabase.from('notification_preferences').upsert(
        {
          user_id: userId,
          morning_enabled: np.morningEnabled,
          morning_time: np.morningTime,
          evening_enabled: np.eveningEnabled,
          evening_time: np.eveningTime,
          sunscreen_enabled: np.sunscreenEnabled,
          sunscreen_time: np.sunscreenTime,
          progress_photo_enabled: np.progressPhotoEnabled,
          progress_photo_interval_days: np.progressPhotoIntervalDays,
          weekly_review_enabled: np.weeklyReviewEnabled,
          weekly_review_day: np.weeklyReviewDay,
          skip_if_completed: np.skipIfCompleted,
          timezone: np.timezone,
        },
        { onConflict: 'user_id' },
      );
      if (error) throw error;
      break;
    }

    case 'progress_photo': {
      const photo = mutation.payload as ProgressPhoto;
      if (mutation.action === 'delete') {
        if (photo.storagePath) {
          await supabase.storage.from('progress-photos').remove([photo.storagePath]);
        }
        await supabase.from('progress_photos').delete().eq('id', photo.id).eq('user_id', userId);
      }
      break;
    }
  }
}

export async function flushSyncQueue(userId: string): Promise<number> {
  if (!isSupabaseConfigured || !supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return (await idbGetSyncQueue()).length;
  }

  const queue = await idbGetSyncQueue();
  for (const item of queue) {
    try {
      await executeMutationOnSupabase(userId, item);
      await idbClearSyncMutation(item.id);
    } catch {
      // Stop on network error and retry later
      break;
    }
  }
  return (await idbGetSyncQueue()).length;
}

export async function pullRemoteState(userId: string): Promise<{
  profile?: UserProfile;
  enrolment?: ProgrammeEnrolment;
  notificationPrefs?: NotificationPreferences;
  products?: Product[];
  logs?: CompletionLog[];
  journal?: SkinJournalEntry[];
  photos?: ProgressPhoto[];
} | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const [profileRes, enrolRes, prefsRes, prodsRes, logsRes, journalRes, photosRes] =
    await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('programme_enrolments').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('notification_preferences').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('products').select('*').eq('user_id', userId).order('application_order'),
      supabase.from('completion_logs').select('*').eq('user_id', userId),
      supabase.from('skin_journal').select('*').eq('user_id', userId).order('entry_date', { ascending: false }),
      supabase.from('progress_photos').select('*').eq('user_id', userId).order('taken_on', { ascending: false }),
    ]);

  const profile: UserProfile | undefined = profileRes.data
    ? {
        id: profileRes.data.id,
        displayName: profileRes.data.display_name,
        timezone: profileRes.data.timezone,
        themeMode: profileRes.data.theme_mode,
        onboardingCompleted: profileRes.data.onboarding_completed,
      }
    : undefined;

  const enrolment: ProgrammeEnrolment | undefined = enrolRes.data
    ? {
        id: enrolRes.data.id,
        programmeName: enrolRes.data.programme_name,
        startDate: enrolRes.data.start_date,
        currentWeek: enrolRes.data.current_week,
        weekStartedOn: enrolRes.data.week_started_on,
        totalWeeks: enrolRes.data.total_weeks,
        clinicianConfirmed: enrolRes.data.clinician_confirmed,
        clinicianConfirmedAt: enrolRes.data.clinician_confirmed_at ?? undefined,
        azelaicStrength: enrolRes.data.azelaic_strength,
        tretinoinStrength: enrolRes.data.tretinoin_strength,
        toleranceConfirmedUpToWeek: enrolRes.data.tolerance_confirmed_up_to_week,
        pauseAzelaic: enrolRes.data.pause_azelaic,
        pauseTretinoin: enrolRes.data.pause_tretinoin,
        repeatWeekCount: enrolRes.data.repeat_week_count,
        status: enrolRes.data.status,
      }
    : undefined;

  const notificationPrefs: NotificationPreferences | undefined = prefsRes.data
    ? {
        morningEnabled: prefsRes.data.morning_enabled,
        morningTime: prefsRes.data.morning_time,
        eveningEnabled: prefsRes.data.evening_enabled,
        eveningTime: prefsRes.data.evening_time,
        sunscreenEnabled: prefsRes.data.sunscreen_enabled,
        sunscreenTime: prefsRes.data.sunscreen_time,
        progressPhotoEnabled: prefsRes.data.progress_photo_enabled,
        progressPhotoIntervalDays: prefsRes.data.progress_photo_interval_days,
        weeklyReviewEnabled: prefsRes.data.weekly_review_enabled,
        weeklyReviewDay: prefsRes.data.weekly_review_day,
        skipIfCompleted: prefsRes.data.skip_if_completed,
        timezone: prefsRes.data.timezone,
        lastPhotoRemindedOn: prefsRes.data.last_photo_reminded_on ?? undefined,
      }
    : undefined;

  const products: Product[] | undefined = prodsRes.data?.map((r) => ({
    id: r.id,
    slug: r.slug ?? undefined,
    name: r.name,
    brand: r.brand,
    category: r.category,
    activeIngredient: r.active_ingredient ?? undefined,
    strength: r.strength ?? undefined,
    usageInstructions: r.usage_instructions,
    applicationOrder: r.application_order,
    isOptional: r.is_optional,
    isActiveTreatment: r.is_active_treatment,
    purchaseDate: r.purchase_date ?? undefined,
    expiryDate: r.expiry_date ?? undefined,
    openedDate: r.opened_date ?? undefined,
    isArchived: r.is_archived,
  }));

  const logs: CompletionLog[] | undefined = logsRes.data?.map((r) => ({
    id: r.id,
    routineDate: r.routine_date,
    period: r.period,
    stepKey: r.step_key,
    stepTitle: r.step_title,
    productId: r.product_id ?? undefined,
    status: r.status,
    completedAt: r.completed_at ?? undefined,
    clientUpdatedAt: r.client_updated_at,
  }));

  const journal: SkinJournalEntry[] | undefined = journalRes.data?.map((r) => ({
    id: r.id,
    entryDate: r.entry_date,
    dryness: r.dryness,
    redness: r.redness,
    burning: r.burning,
    peeling: r.peeling,
    acne: r.acne,
    pigmentation: r.pigmentation,
    hydration: r.hydration,
    notes: r.notes,
    updatedAt: r.updated_at,
  }));

  let photos: ProgressPhoto[] | undefined;
  if (photosRes.data) {
    photos = await Promise.all(
      photosRes.data.map(async (r) => {
        let signedUrl: string | undefined;
        if (r.storage_path) {
          const { data: signed } = await supabase!.storage
            .from('progress-photos')
            .createSignedUrl(r.storage_path, 3600);
          signedUrl = signed?.signedUrl;
        }
        return {
          id: r.id,
          takenOn: r.taken_on,
          weekNumber: r.week_number,
          angle: r.angle,
          storagePath: r.storage_path,
          signedUrl,
          notes: r.notes,
          createdAt: r.created_at,
        };
      }),
    );
  }

  if (profile) await idbSetKV('profile', profile);
  if (enrolment) await idbSetKV('enrolment', enrolment);
  if (notificationPrefs) await idbSetKV('notification_prefs', notificationPrefs);
  if (products && products.length > 0) await idbReplaceProducts(products);
  if (logs) await idbReplaceCompletionLogs(logs);
  if (journal) await idbReplaceJournalEntries(journal);

  return { profile, enrolment, notificationPrefs, products, logs, journal, photos };
}

export async function uploadProgressPhoto(
  userId: string | null,
  file: File,
  meta: {
    takenOn: string;
    weekNumber: number;
    angle: 'front' | 'left' | 'right';
    notes: string;
    analysis?: FaceScanAnalysis;
  },
): Promise<ProgressPhoto> {
  const id = makeId('photo');
  const localDataUrl = await fileToCompressedDataUrl(file, 1080, 0.84);

  if (isSupabaseConfigured && supabase && userId && navigator.onLine) {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const storagePath = `${userId}/${meta.takenOn}-${id}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from('progress-photos')
      .upload(storagePath, file, { upsert: false });

    if (!uploadError) {
      const { error: dbErr } = await supabase.from('progress_photos').insert({
        id,
        user_id: userId,
        taken_on: meta.takenOn,
        week_number: meta.weekNumber,
        angle: meta.angle,
        storage_path: storagePath,
        notes: meta.notes,
      });

      const { data: signed } = await supabase.storage
        .from('progress-photos')
        .createSignedUrl(storagePath, 3600);

      if (!dbErr) {
        const photo: ProgressPhoto = {
          id,
          takenOn: meta.takenOn,
          weekNumber: meta.weekNumber,
          angle: meta.angle,
          storagePath,
          signedUrl: signed?.signedUrl ?? localDataUrl,
          localDataUrl,
          notes: meta.notes,
          analysis: meta.analysis,
          createdAt: new Date().toISOString(),
        };
        await idbPutPhoto(photo);
        return photo;
      }
    }
  }

  const localPhoto: ProgressPhoto = {
    id,
    takenOn: meta.takenOn,
    weekNumber: meta.weekNumber,
    angle: meta.angle,
    localDataUrl,
    notes: meta.notes,
    analysis: meta.analysis,
    createdAt: new Date().toISOString(),
  };
  await idbPutPhoto(localPhoto);
  return localPhoto;
}

export async function saveUpdatedProgressPhoto(photo: ProgressPhoto): Promise<void> {
  await idbPutPhoto(photo);
}

function fileToCompressedDataUrl(file: File, maxDim = 1080, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export { idbPutCompletionLog, idbPutJournalEntry, idbPutProduct, idbSetKV };
