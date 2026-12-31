import type { AudioRoutingSettings, SoundPadMeta, StoredSoundRecord } from '../types/soundboard';

const DB_NAME = 'paddeck-audio-db';
const DB_VERSION = 1;
const STORE_NAME = 'sounds';
const SETTINGS_KEY = 'paddeck-routing-settings-v1';

export const DEFAULT_ROUTING_SETTINGS: AudioRoutingSettings = {
  masterVolume: 1.0,
  monitorEnabled: true,
  monitorVolume: 0.85,
  virtualDeviceId: 'default',
  monitorDeviceId: 'default',
  micPassthroughEnabled: false,
  micDeviceId: 'default',
  micVolume: 1.0,
  autoTrimSilence: true,
  stopHotkey: { code: 'Escape' },
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'meta.id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Gagal membuka IndexedDB'));
  });
}

export async function loadAllStoredSounds(): Promise<StoredSoundRecord[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const records = (req.result as StoredSoundRecord[]) ?? [];
      records.sort((a, b) => a.meta.createdAt - b.meta.createdAt);
      resolve(records);
    };
    req.onerror = () => reject(req.error ?? new Error('Gagal membaca daftar audio'));
  });
}

export async function saveSoundRecord(record: StoredSoundRecord): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Gagal menyimpan file audio'));
  });
}

export async function updateSoundMeta(id: string, patch: Partial<SoundPadMeta>): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const existing = getReq.result as StoredSoundRecord | undefined;
      if (!existing) {
        resolve();
        return;
      }
      const updated: StoredSoundRecord = {
        ...existing,
        meta: { ...existing.meta, ...patch },
      };
      store.put(updated);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Gagal memperbarui konfigurasi pad'));
  });
}

export async function deleteSoundRecord(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Gagal menghapus pad'));
  });
}

export function loadRoutingSettings(): AudioRoutingSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_ROUTING_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AudioRoutingSettings>;
    return {
      ...DEFAULT_ROUTING_SETTINGS,
      ...parsed,
      stopHotkey: parsed.stopHotkey?.code ? parsed.stopHotkey : DEFAULT_ROUTING_SETTINGS.stopHotkey,
    };
  } catch {
    return DEFAULT_ROUTING_SETTINGS;
  }
}

export function saveRoutingSettings(settings: AudioRoutingSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues for preferences
  }
}
