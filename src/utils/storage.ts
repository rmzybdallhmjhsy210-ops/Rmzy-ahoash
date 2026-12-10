import { createInitialSeedState } from '../data/seedData';
import { AppDataState } from '../types/accounting';

const STORAGE_KEY = 'mizan_alhalal_state_v1';
const IDB_NAME = 'mizan_alhalal_db';
const IDB_STORE = 'app_state';

function isValidAppState(candidate: unknown): candidate is AppDataState {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Partial<AppDataState>;
  return (
    Array.isArray(obj.pens) &&
    Array.isArray(obj.marketLedgers) &&
    Array.isArray(obj.debtAccounts) &&
    Array.isArray(obj.learnedWords) &&
    Array.isArray(obj.chatMessages) &&
    Boolean(obj.settings && typeof obj.settings.currency === 'string')
  );
}

export function loadAppState(): AppDataState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (isValidAppState(parsed)) {
          return parsed;
        }
      }
    }
  } catch {
    // Fallback to seed data if storage is corrupted
  }
  return createInitialSeedState();
}

export function saveAppState(state: AppDataState): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore quota errors gracefully
  }

  // Mirror asynchronously to IndexedDB for APK / offline resilience
  void mirrorToIndexedDb(state);
}

async function mirrorToIndexedDb(state: AppDataState): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      try {
        const db = req.result;
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(state, STORAGE_KEY);
        tx.oncomplete = () => db.close();
      } catch {
        // Ignore IDB transaction errors
      }
    };
  } catch {
    // Ignore IDB errors
  }
}

export function parseBackupJson(jsonText: string): AppDataState {
  const parsed = JSON.parse(jsonText);
  if (!isValidAppState(parsed)) {
    throw new Error('ملف النسخة الاحتياطية غير صالح أو تنسيقه غير مكتمل.');
  }
  return parsed;
}
