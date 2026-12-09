import type {
  AppSettings,
  ProfileSession,
  SerializedWheelPack,
  StorageAdapter,
  WheelDefinition,
} from './types';
import { DEFAULT_SETTINGS } from './types';

/**
 * Default browser localStorage adapter (safe against private mode / quota errors / SSR).
 * Replace with an IndexedDB / REST / Cloud adapter by passing a custom `StorageAdapter`.
 */
export function createLocalStorageAdapter(): StorageAdapter {
  return {
    getItem<T>(key: string, fallback: T): T {
      if (typeof window === 'undefined') return fallback;
      try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return fallback;
        return JSON.parse(raw) as T;
      } catch {
        return fallback;
      }
    },
    setItem<T>(key: string, value: T): void {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Ignore quota / security errors gracefully
      }
    },
    removeItem(key: string): void {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore
      }
    },
  };
}

export function createMemoryStorageAdapter(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem<T>(key: string, fallback: T): T {
      const raw = store.get(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    },
    setItem<T>(key: string, value: T): void {
      store.set(key, JSON.stringify(value));
    },
    removeItem(key: string): void {
      store.delete(key);
    },
  };
}

const PREFIX = 'spinhigh_v2';

/**
 * Namespaced storage repository isolating wheels, active selection, current session,
 * and saved archives per `packId`. Includes seamless v1 migration for `high-school`.
 */
export class PackStorageRepo {
  constructor(private adapter: StorageAdapter) {}

  private packKey(packId: string, suffix: string): string {
    return `${PREFIX}_pack_${packId}_${suffix}`;
  }

  getActivePackId(defaultId: string): string {
    return this.adapter.getItem<string>(`${PREFIX}_active_pack`, defaultId);
  }

  setActivePackId(packId: string): void {
    this.adapter.setItem(`${PREFIX}_active_pack`, packId);
  }

  getSettings(): AppSettings {
    const v2 = this.adapter.getItem<Partial<AppSettings> | null>(`${PREFIX}_settings`, null);
    if (v2) return { ...DEFAULT_SETTINGS, ...v2 };
    // Migrate v1 settings (`soundStyle` -> `soundPackId`)
    const v1 = this.adapter.getItem<Record<string, unknown> | null>('spinhigh_settings_v1', null);
    if (v1) {
      const soundPackId =
        typeof v1.soundStyle === 'string' ? v1.soundStyle : DEFAULT_SETTINGS.soundPackId;
      return { ...DEFAULT_SETTINGS, ...(v1 as Partial<AppSettings>), soundPackId };
    }
    return { ...DEFAULT_SETTINGS };
  }

  setSettings(settings: AppSettings): void {
    this.adapter.setItem(`${PREFIX}_settings`, settings);
  }

  getExternalPacks(): SerializedWheelPack[] {
    return this.adapter.getItem<SerializedWheelPack[]>(`${PREFIX}_external_packs`, []);
  }

  setExternalPacks(packs: SerializedWheelPack[]): void {
    this.adapter.setItem(`${PREFIX}_external_packs`, packs);
  }

  getWheels(packId: string): WheelDefinition[] | null {
    const saved = this.adapter.getItem<WheelDefinition[] | null>(
      this.packKey(packId, 'wheels'),
      null
    );
    if (saved && Array.isArray(saved) && saved.length > 0) return saved;
    return null;
  }

  setWheels(packId: string, wheels: WheelDefinition[]): void {
    this.adapter.setItem(this.packKey(packId, 'wheels'), wheels);
  }

  getPackVersion(packId: string): string | null {
    return this.adapter.getItem<string | null>(this.packKey(packId, 'version'), null);
  }

  setPackVersion(packId: string, version: string): void {
    this.adapter.setItem(this.packKey(packId, 'version'), version);
  }

  getActiveWheelId(packId: string): string | null {
    return this.adapter.getItem<string | null>(this.packKey(packId, 'active_wheel'), null);
  }

  setActiveWheelId(packId: string, wheelId: string): void {
    this.adapter.setItem(this.packKey(packId, 'active_wheel'), wheelId);
  }

  getSession(packId: string): ProfileSession | null {
    const saved = this.adapter.getItem<ProfileSession | null>(
      this.packKey(packId, 'session'),
      null
    );
    if (saved && saved.records) return saved;
    // Migrate v1 profile seamlessly into 'high-school'
    if (packId === 'high-school') {
      const legacy = this.adapter.getItem<Omit<ProfileSession, 'packId'> | null>(
        'spinhigh_current_profile_v1',
        null
      );
      if (legacy && legacy.records) {
        return { ...legacy, packId: 'high-school' };
      }
    }
    return null;
  }

  setSession(packId: string, session: ProfileSession): void {
    this.adapter.setItem(this.packKey(packId, 'session'), session);
  }

  getArchive(packId: string): ProfileSession[] {
    const saved = this.adapter.getItem<ProfileSession[] | null>(
      this.packKey(packId, 'archive'),
      null
    );
    if (saved && Array.isArray(saved)) return saved;
    if (packId === 'high-school') {
      const legacy = this.adapter.getItem<Array<Omit<ProfileSession, 'packId'>>>(
        'spinhigh_saved_profiles_v1',
        []
      );
      if (legacy.length > 0) {
        return legacy.map((p) => ({ ...p, packId: 'high-school' }));
      }
    }
    return [];
  }

  setArchive(packId: string, archive: ProfileSession[]): void {
    this.adapter.setItem(this.packKey(packId, 'archive'), archive);
  }

  clearPackData(packId: string): void {
    this.adapter.removeItem(this.packKey(packId, 'wheels'));
    this.adapter.removeItem(this.packKey(packId, 'version'));
    this.adapter.removeItem(this.packKey(packId, 'active_wheel'));
    this.adapter.removeItem(this.packKey(packId, 'session'));
    this.adapter.removeItem(this.packKey(packId, 'archive'));
  }
}

export const defaultStorageRepo = new PackStorageRepo(createLocalStorageAdapter());
