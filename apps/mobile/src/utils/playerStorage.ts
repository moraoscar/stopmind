import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import type { AppLanguage } from '@stopmind/shared';
import type { ThemePreference } from '../theme/tokens';
import { sanitizeAvatarBg, sanitizeAvatarId } from './security';

const WEB_STORAGE_KEY = 'stopmind_player_name';
const WEB_AVATAR_STORAGE_KEY = 'stopmind_player_avatar';
const WEB_AVATAR_BG_STORAGE_KEY = 'stopmind_player_avatar_bg';
const WEB_SOUND_STORAGE_KEY = 'stopmind_sound_enabled';
const WEB_VIBRATION_STORAGE_KEY = 'stopmind_vibration_enabled';
const WEB_THEME_STORAGE_KEY = 'stopmind_theme_pref';
const WEB_LANG_STORAGE_KEY = 'stopmind_language';
const PROFILE_FILENAME = 'stopmind-player-profile.json';
const DEFAULT_PLAYER_NAME = 'Jugador';
export const DEFAULT_AVATAR_ID = 'joven_m';
export const DEFAULT_AVATAR_BG_ID = 'indigo';

export interface LocalPlayerProfile {
  playerName: string;
  avatarId: string;
  avatarBg: string;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  themePreference: ThemePreference;
  language: AppLanguage;
}

interface RawProfileData {
  playerName?: string;
  avatarId?: string;
  avatarBg?: string;
  soundEnabled?: boolean;
  vibrationEnabled?: boolean;
  themePreference?: ThemePreference;
  language?: AppLanguage;
}

function parseThemePreference(val: unknown): ThemePreference | undefined {
  if (val === 'system' || val === 'light' || val === 'dark') return val;
  return undefined;
}

function parseLanguage(val: unknown): AppLanguage | undefined {
  if (val === 'es' || val === 'en' || val === 'pt') return val;
  return undefined;
}

export function detectDeviceLanguage(): AppLanguage {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale?.toLowerCase() ?? '';
    if (locale.startsWith('pt')) return 'pt';
    if (locale.startsWith('en')) return 'en';
  } catch {
    // Fallback to Spanish
  }
  return 'es';
}

function getProfileFile(): File {
  return new File(Paths.document, PROFILE_FILENAME);
}

function readRawProfile(): RawProfileData {
  try {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return {};
      const name = window.localStorage.getItem(WEB_STORAGE_KEY) ?? undefined;
      const avatar =
        window.localStorage.getItem(WEB_AVATAR_STORAGE_KEY) ?? undefined;
      const avatarBg =
        window.localStorage.getItem(WEB_AVATAR_BG_STORAGE_KEY) ?? undefined;
      const soundRaw = window.localStorage.getItem(WEB_SOUND_STORAGE_KEY);
      const vibRaw = window.localStorage.getItem(WEB_VIBRATION_STORAGE_KEY);
      const themeRaw = window.localStorage.getItem(WEB_THEME_STORAGE_KEY);
      const langRaw = window.localStorage.getItem(WEB_LANG_STORAGE_KEY);
      return {
        playerName: name,
        avatarId: avatar,
        avatarBg,
        soundEnabled: soundRaw === null ? undefined : soundRaw !== 'false',
        vibrationEnabled: vibRaw === null ? undefined : vibRaw !== 'false',
        themePreference: parseThemePreference(themeRaw),
        language: parseLanguage(langRaw),
      };
    }

    const file = getProfileFile();
    if (!file.exists) {
      return {};
    }
    const raw = file.textSync();
    const parsed = JSON.parse(raw) as {
      playerName?: unknown;
      avatarId?: unknown;
      avatarBg?: unknown;
      soundEnabled?: unknown;
      vibrationEnabled?: unknown;
      themePreference?: unknown;
      language?: unknown;
    };
    return {
      playerName:
        typeof parsed?.playerName === 'string' ? parsed.playerName : undefined,
      avatarId:
        typeof parsed?.avatarId === 'string' ? parsed.avatarId : undefined,
      avatarBg:
        typeof parsed?.avatarBg === 'string' ? parsed.avatarBg : undefined,
      soundEnabled:
        typeof parsed?.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : undefined,
      vibrationEnabled:
        typeof parsed?.vibrationEnabled === 'boolean'
          ? parsed.vibrationEnabled
          : undefined,
      themePreference: parseThemePreference(parsed?.themePreference),
      language: parseLanguage(parsed?.language),
    };
  } catch {
    return {};
  }
}

function writeRawProfile(profile: RawProfileData): void {
  try {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return;
      if (profile.playerName) {
        window.localStorage.setItem(WEB_STORAGE_KEY, profile.playerName);
      } else {
        window.localStorage.removeItem(WEB_STORAGE_KEY);
      }
      if (profile.avatarId) {
        window.localStorage.setItem(WEB_AVATAR_STORAGE_KEY, profile.avatarId);
      } else {
        window.localStorage.removeItem(WEB_AVATAR_STORAGE_KEY);
      }
      if (profile.avatarBg) {
        window.localStorage.setItem(
          WEB_AVATAR_BG_STORAGE_KEY,
          profile.avatarBg
        );
      } else {
        window.localStorage.removeItem(WEB_AVATAR_BG_STORAGE_KEY);
      }
      if (typeof profile.soundEnabled === 'boolean') {
        window.localStorage.setItem(
          WEB_SOUND_STORAGE_KEY,
          String(profile.soundEnabled)
        );
      }
      if (typeof profile.vibrationEnabled === 'boolean') {
        window.localStorage.setItem(
          WEB_VIBRATION_STORAGE_KEY,
          String(profile.vibrationEnabled)
        );
      }
      if (profile.themePreference) {
        window.localStorage.setItem(
          WEB_THEME_STORAGE_KEY,
          profile.themePreference
        );
      }
      if (profile.language) {
        window.localStorage.setItem(WEB_LANG_STORAGE_KEY, profile.language);
      }
      return;
    }

    const file = getProfileFile();
    if (
      !profile.playerName &&
      !profile.avatarId &&
      !profile.avatarBg &&
      typeof profile.soundEnabled !== 'boolean' &&
      typeof profile.vibrationEnabled !== 'boolean' &&
      !profile.themePreference &&
      !profile.language
    ) {
      if (file.exists) {
        file.delete();
      }
      return;
    }
    if (!file.exists) {
      file.create({ intermediates: true, overwrite: true });
    }
    void file.write(JSON.stringify(profile)).catch(() => undefined);
  } catch {
    // Ignore storage write errors on restricted environments
  }
}

/**
 * Loads the locally stored player nickname from device storage (zero network/API calls).
 * Synchronous so the Home screen renders the saved name on the very first frame.
 */
export function loadSavedPlayerName(): string {
  const { playerName } = readRawProfile();
  const cleaned = playerName?.trim().slice(0, 22) ?? '';
  return cleaned || DEFAULT_PLAYER_NAME;
}

/**
 * Loads the locally stored avatar ID strictly from device storage (zero network/API calls).
 */
export function loadSavedAvatarId(): string {
  const { avatarId } = readRawProfile();
  return sanitizeAvatarId(avatarId) ?? DEFAULT_AVATAR_ID;
}

/**
 * Loads the locally stored avatar background palette ID strictly from device storage.
 */
export function loadSavedAvatarBg(): string {
  const { avatarBg } = readRawProfile();
  return sanitizeAvatarBg(avatarBg) ?? DEFAULT_AVATAR_BG_ID;
}

export function loadSavedSoundEnabled(): boolean {
  const { soundEnabled } = readRawProfile();
  return soundEnabled ?? true;
}

export function loadSavedVibrationEnabled(): boolean {
  const { vibrationEnabled } = readRawProfile();
  return vibrationEnabled ?? true;
}

export function loadSavedThemePreference(): ThemePreference {
  const { themePreference } = readRawProfile();
  return themePreference ?? 'system';
}

export function loadSavedLanguage(): AppLanguage {
  const { language } = readRawProfile();
  return language ?? detectDeviceLanguage();
}

/**
 * Persists the player's nickname strictly on-device in the app sandbox.
 */
export function savePlayerNameLocal(rawName: string): void {
  const cleaned = rawName.trim().slice(0, 22);
  const current = readRawProfile();
  writeRawProfile({
    ...current,
    playerName: cleaned || undefined,
  });
}

/**
 * Persists the player's selected avatar ID strictly on-device in the app sandbox.
 */
export function savePlayerAvatarLocal(rawAvatarId: string): void {
  const cleaned = sanitizeAvatarId(rawAvatarId) ?? DEFAULT_AVATAR_ID;
  const current = readRawProfile();
  writeRawProfile({
    ...current,
    avatarId: cleaned,
  });
}

/**
 * Persists the player's selected avatar background color ID strictly on-device.
 */
export function savePlayerAvatarBgLocal(rawBgId: string): void {
  const cleaned = sanitizeAvatarBg(rawBgId) ?? DEFAULT_AVATAR_BG_ID;
  const current = readRawProfile();
  writeRawProfile({
    ...current,
    avatarBg: cleaned,
  });
}

export function saveSoundEnabledLocal(enabled: boolean): void {
  const current = readRawProfile();
  writeRawProfile({
    ...current,
    soundEnabled: enabled,
  });
}

export function saveVibrationEnabledLocal(enabled: boolean): void {
  const current = readRawProfile();
  writeRawProfile({
    ...current,
    vibrationEnabled: enabled,
  });
}

export function saveThemePreferenceLocal(pref: ThemePreference): void {
  const current = readRawProfile();
  writeRawProfile({
    ...current,
    themePreference: pref,
  });
}

export function saveLanguageLocal(language: AppLanguage): void {
  const current = readRawProfile();
  writeRawProfile({
    ...current,
    language,
  });
}
