import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  CompletionLog,
  NotificationPreferences,
  Product,
  ProgrammeEnrolment,
  ProgressPhoto,
  RoutineStepOverride,
  SkinJournalEntry,
  SyncMutation,
  UserProfile,
} from '@/types/skinroutine';

interface SkinRoutineDB extends DBSchema {
  kv: {
    key: string;
    value: unknown;
  };
  products: {
    key: string;
    value: Product;
  };
  completion_logs: {
    key: string;
    value: CompletionLog;
    indexes: { 'by-date': string };
  };
  skin_journal: {
    key: string;
    value: SkinJournalEntry;
    indexes: { 'by-date': string };
  };
  progress_photos: {
    key: string;
    value: ProgressPhoto;
  };
  sync_queue: {
    key: string;
    value: SyncMutation;
  };
}

let dbPromise: Promise<IDBPDatabase<SkinRoutineDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<SkinRoutineDB>> {
  if (!dbPromise) {
    dbPromise = openDB<SkinRoutineDB>('skinroutine-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('kv')) {
          db.createObjectStore('kv');
        }
        if (!db.objectStoreNames.contains('products')) {
          db.createObjectStore('products', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('completion_logs')) {
          const store = db.createObjectStore('completion_logs', { keyPath: 'id' });
          store.createIndex('by-date', 'routineDate');
        }
        if (!db.objectStoreNames.contains('skin_journal')) {
          const store = db.createObjectStore('skin_journal', { keyPath: 'id' });
          store.createIndex('by-date', 'entryDate');
        }
        if (!db.objectStoreNames.contains('progress_photos')) {
          db.createObjectStore('progress_photos', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('sync_queue')) {
          db.createObjectStore('sync_queue', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function idbGetKV<T>(key: string): Promise<T | undefined> {
  const db = await getDB();
  return (await db.get('kv', key)) as T | undefined;
}

export async function idbSetKV<T>(key: string, value: T): Promise<void> {
  const db = await getDB();
  await db.put('kv', value, key);
}

export async function idbLoadSnapshot(): Promise<{
  profile?: UserProfile;
  enrolment?: ProgrammeEnrolment;
  notificationPrefs?: NotificationPreferences;
  stepOverrides?: RoutineStepOverride;
  products: Product[];
  logs: CompletionLog[];
  journal: SkinJournalEntry[];
  photos: ProgressPhoto[];
  queueCount: number;
}> {
  const db = await getDB();
  const [profile, enrolment, notificationPrefs, stepOverrides, products, logs, journal, photos, queue] =
    await Promise.all([
      db.get('kv', 'profile') as Promise<UserProfile | undefined>,
      db.get('kv', 'enrolment') as Promise<ProgrammeEnrolment | undefined>,
      db.get('kv', 'notification_prefs') as Promise<NotificationPreferences | undefined>,
      db.get('kv', 'step_overrides') as Promise<RoutineStepOverride | undefined>,
      db.getAll('products'),
      db.getAll('completion_logs'),
      db.getAll('skin_journal'),
      db.getAll('progress_photos'),
      db.getAll('sync_queue'),
    ]);

  return {
    profile,
    enrolment,
    notificationPrefs,
    stepOverrides,
    products,
    logs,
    journal,
    photos,
    queueCount: queue.length,
  };
}

export async function idbPutProduct(product: Product): Promise<void> {
  const db = await getDB();
  await db.put('products', product);
}

export async function idbReplaceProducts(products: Product[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('products', 'readwrite');
  await tx.store.clear();
  for (const p of products) await tx.store.put(p);
  await tx.done;
}

export async function idbPutCompletionLog(log: CompletionLog): Promise<void> {
  const db = await getDB();
  await db.put('completion_logs', log);
}

export async function idbReplaceCompletionLogs(logs: CompletionLog[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('completion_logs', 'readwrite');
  await tx.store.clear();
  for (const l of logs) await tx.store.put(l);
  await tx.done;
}

export async function idbPutJournalEntry(entry: SkinJournalEntry): Promise<void> {
  const db = await getDB();
  await db.put('skin_journal', entry);
}

export async function idbReplaceJournalEntries(entries: SkinJournalEntry[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('skin_journal', 'readwrite');
  await tx.store.clear();
  for (const e of entries) await tx.store.put(e);
  await tx.done;
}

export async function idbPutPhoto(photo: ProgressPhoto): Promise<void> {
  const db = await getDB();
  await db.put('progress_photos', photo);
}

export async function idbDeletePhoto(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('progress_photos', id);
}

export async function idbEnqueueMutation(mutation: SyncMutation): Promise<void> {
  const db = await getDB();
  await db.put('sync_queue', mutation);
}

export async function idbGetSyncQueue(): Promise<SyncMutation[]> {
  const db = await getDB();
  return db.getAll('sync_queue');
}

export async function idbClearSyncMutation(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('sync_queue', id);
}
