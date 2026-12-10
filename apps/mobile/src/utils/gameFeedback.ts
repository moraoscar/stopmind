import { Platform, Vibration } from 'react-native';
import type { AudioMode, AudioPlayer, AudioSource } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { requireOptionalNativeModule } from 'expo-modules-core';

type SoundKind = 'countdownTick' | 'roundStart' | 'roundStop' | 'roundWin';

export interface FeedbackPreferences {
  sound: boolean;
  vibration: boolean;
}

interface ExpoAudioRuntime {
  createAudioPlayer: (source?: AudioSource | string | number | null) => AudioPlayer;
  setAudioModeAsync: (mode: Partial<AudioMode>) => Promise<void>;
}

const SOUND_SOURCES: Record<SoundKind, number> = {
  countdownTick: require('../../assets/sounds/countdown-tick.wav'),
  roundStart: require('../../assets/sounds/round-start.wav'),
  roundStop: require('../../assets/sounds/round-stop.wav'),
  roundWin: require('../../assets/sounds/round-win.wav'),
};

// Distinctive double-pulse pattern on Android so players notice round start even on a table
const ANDROID_ROUND_START_PATTERN = [0, 150, 90, 220];
const ANDROID_ROUND_STOP_PATTERN = [0, 180];

let expoAudioResolved = false;
let expoAudioMod: ExpoAudioRuntime | null = null;
let audioModeReady = false;
const playerCache: Partial<Record<SoundKind, AudioPlayer>> = {};

/**
 * Lazily resolves expo-audio so an older dev binary without the native ExpoAudio
 * pod linked degrades gracefully (vibration/haptics still work, zero crash).
 */
function getExpoAudio(): ExpoAudioRuntime | null {
  if (Platform.OS === 'web') return null;
  if (expoAudioResolved) return expoAudioMod;
  expoAudioResolved = true;
  if (!requireOptionalNativeModule('ExpoAudio')) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-audio') as Partial<ExpoAudioRuntime>;
    if (
      typeof mod?.createAudioPlayer === 'function' &&
      typeof mod?.setAudioModeAsync === 'function'
    ) {
      expoAudioMod = mod as ExpoAudioRuntime;
    }
  } catch {
    expoAudioMod = null;
  }
  return expoAudioMod;
}

async function ensureAudioMode(): Promise<void> {
  if (audioModeReady || Platform.OS === 'web') return;
  const audio = getExpoAudio();
  if (!audio) return;
  audioModeReady = true;
  try {
    await audio.setAudioModeAsync({
      // Respect the physical silent switch and never interrupt background music
      playsInSilentMode: false,
      interruptionMode: 'mixWithOthers',
    });
  } catch {
    audioModeReady = false;
  }
}

function getOrCreatePlayer(kind: SoundKind): AudioPlayer | null {
  const audio = getExpoAudio();
  if (!audio) return null;
  try {
    const existing = playerCache[kind];
    if (existing) return existing;
    const player = audio.createAudioPlayer(SOUND_SOURCES[kind]);
    player.volume =
      kind === 'roundStart' ? 0.92 : kind === 'countdownTick' ? 0.72 : 0.85;
    playerCache[kind] = player;
    return player;
  } catch {
    return null;
  }
}

/**
 * Preloads the lightweight bundled sound effects once on startup so the first
 * round start chime plays with zero latency.
 */
export function preloadGameSounds(): void {
  if (Platform.OS === 'web') return;
  void ensureAudioMode().then(() => {
    getOrCreatePlayer('countdownTick');
    getOrCreatePlayer('roundStart');
    getOrCreatePlayer('roundStop');
    getOrCreatePlayer('roundWin');
  });
}

function playSound(kind: SoundKind): void {
  if (Platform.OS === 'web') return;
  void ensureAudioMode().then(async () => {
    try {
      const player = getOrCreatePlayer(kind);
      if (!player) return;
      await player.seekTo(0);
      player.play();
    } catch {
      // Gracefully ignore audio errors on simulators or restricted audio sessions
    }
  });
}

/**
 * Crisp tick & subtle haptic tap on each 3… 2… 1… countdown beat.
 */
export function notifyCountdownTick(prefs: FeedbackPreferences): void {
  if (prefs.vibration && Platform.OS !== 'web') {
    try {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      // Ignore
    }
  }
  if (prefs.sound) {
    playSound('countdownTick');
  }
}

/**
 * Strong tactile + chime alert when a new round begins and the countdown starts.
 */
export function notifyRoundStart(prefs: FeedbackPreferences): void {
  if (prefs.vibration && Platform.OS !== 'web') {
    try {
      if (Platform.OS === 'android') {
        Vibration.vibrate(ANDROID_ROUND_START_PATTERN);
      } else {
        // Full system buzz (felt even on a table) + crisp Taptic success pulse
        Vibration.vibrate();
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success
        );
      }
    } catch {
      // Ignore on devices without vibration hardware
    }
  }

  if (prefs.sound) {
    playSound('roundStart');
  }
}

/**
 * Crisp alert when a player presses STOP or the round timer expires.
 */
export function notifyRoundStop(prefs: FeedbackPreferences): void {
  if (prefs.vibration && Platform.OS !== 'web') {
    try {
      if (Platform.OS === 'android') {
        Vibration.vibrate(ANDROID_ROUND_STOP_PATTERN);
      } else {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Warning
        );
      }
    } catch {
      // Ignore on devices without vibration hardware
    }
  }

  if (prefs.sound) {
    playSound('roundStop');
  }
}

/**
 * Celebratory chime & tactile pulse for 1st-place round winners.
 */
export function notifyRoundWin(prefs: FeedbackPreferences): void {
  if (prefs.vibration && Platform.OS !== 'web') {
    try {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      // Ignore
    }
  }

  if (prefs.sound) {
    playSound('roundWin');
  }
}

/**
 * Subtle tactile tap for UI interactions (hints, toggles).
 */
export function notifyLightTap(vibrationEnabled: boolean): void {
  if (!vibrationEnabled || Platform.OS === 'web') return;
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Ignore
  }
}
