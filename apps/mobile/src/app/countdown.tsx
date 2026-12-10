import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BlurredWordsBackdrop } from '../components/BlurredWordsBackdrop';
import { useGame } from '../context/GameContext';
import { useI18n } from '../context/I18nContext';
import { useTheme } from '../context/ThemeContext';
import {
  AppColors,
  FONT_SIZES,
  FONT_WEIGHTS,
  LETTER_SPACING,
  RADII,
  SHADOWS,
  SPACING,
} from '../theme/tokens';
import { notifyCountdownTick } from '../utils/gameFeedback';

export const COUNTDOWN_STEPS = [3, 2, 1] as const;
export const COUNTDOWN_STEP_MS = 750;
export const COUNTDOWN_TOTAL_MS = COUNTDOWN_STEPS.length * COUNTDOWN_STEP_MS;

const FALLBACK_LETTERS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J',
  'L', 'M', 'N', 'O', 'P', 'R', 'S', 'T', 'U', 'V',
];

export default function RoundCountdownScreen() {
  const {
    room,
    config,
    currentRound,
    totalRounds,
    currentLetter,
    isRoundLocked,
    soundEnabled,
    vibrationEnabled,
    completeRoundCountdown,
  } = useGame();
  const { colors } = useTheme();
  const { t } = useI18n();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const activeConfig = room?.config ?? config;
  const rouletteEnabled = Boolean(activeConfig.letterRoulette);
  const letterPool = useMemo(() => {
    const allowed = activeConfig.allowedLetters;
    return allowed && allowed.length >= 2 ? allowed : FALLBACK_LETTERS;
  }, [activeConfig.allowedLetters]);

  const [stepIndex, setStepIndex] = useState(0);
  const [rouletteChar, setRouletteChar] = useState<string>(
    () => letterPool[0] ?? 'A'
  );
  const [rouletteLocked, setRouletteLocked] = useState(false);
  const [scaleAnim] = useState(() => new Animated.Value(1.55));
  const [opacityAnim] = useState(() => new Animated.Value(0));
  const [ringScaleAnim] = useState(() => new Animated.Value(0.85));

  const completedRef = useRef(false);
  const soundRef = useRef(soundEnabled);
  const vibrationRef = useRef(vibrationEnabled);
  const lockedRef = useRef(isRoundLocked);

  useEffect(() => {
    soundRef.current = soundEnabled;
    vibrationRef.current = vibrationEnabled;
    lockedRef.current = isRoundLocked;
  }, [soundEnabled, vibrationEnabled, isRoundLocked]);

  // Option A Letter Roulette: spins decoy letters rapidly during 3..2..1 and locks
  // onto the real drawn letter only in the final ~260ms so nobody gets a head start!
  useEffect(() => {
    if (!rouletteEnabled || isRoundLocked) return;

    const target = (currentLetter || 'A').toUpperCase();
    const decoys = letterPool.filter((ch) => ch.toUpperCase() !== target);
    const spinPool = decoys.length > 0 ? decoys : letterPool;
    let tick = 0;

    const spinInterval = setInterval(() => {
      if (completedRef.current || lockedRef.current) return;
      tick += 1;
      setRouletteChar(spinPool[tick % spinPool.length]);
    }, 75);

    const lockTimer = setTimeout(() => {
      clearInterval(spinInterval);
      setRouletteChar(target);
      setRouletteLocked(true);
    }, Math.max(400, COUNTDOWN_TOTAL_MS - 260));

    return () => {
      clearInterval(spinInterval);
      clearTimeout(lockTimer);
    };
  }, [rouletteEnabled, isRoundLocked, currentLetter, letterPool]);

  useEffect(() => {
    if (isRoundLocked || completedRef.current) return;

    const currentNumber = COUNTDOWN_STEPS[stepIndex];
    if (currentNumber === undefined) return;

    scaleAnim.setValue(1.55);
    opacityAnim.setValue(0);
    ringScaleAnim.setValue(0.82);

    notifyCountdownTick({
      sound: soundRef.current,
      vibration: vibrationRef.current,
    });

    const useNative = Platform.OS !== 'web';
    const anim = Animated.parallel([
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 1.04,
          duration: 150,
          easing: Easing.out(Easing.back(1.2)),
          useNativeDriver: useNative,
        }),
        Animated.delay(140),
        Animated.timing(scaleAnim, {
          toValue: 0.42,
          duration: COUNTDOWN_STEP_MS - 290,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: useNative,
        }),
      ]),
      Animated.sequence([
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 110,
          easing: Easing.out(Easing.quad),
          useNativeDriver: useNative,
        }),
        Animated.delay(340),
        Animated.timing(opacityAnim, {
          toValue: 0,
          duration: COUNTDOWN_STEP_MS - 450,
          easing: Easing.in(Easing.quad),
          useNativeDriver: useNative,
        }),
      ]),
      Animated.timing(ringScaleAnim, {
        toValue: 1.28,
        duration: COUNTDOWN_STEP_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: useNative,
      }),
    ]);

    anim.start();

    const timer = setTimeout(() => {
      if (lockedRef.current || completedRef.current) return;
      if (stepIndex + 1 < COUNTDOWN_STEPS.length) {
        setStepIndex((prev) => prev + 1);
      } else {
        completedRef.current = true;
        completeRoundCountdown();
      }
    }, COUNTDOWN_STEP_MS);

    return () => {
      clearTimeout(timer);
      anim.stop();
    };
  }, [
    stepIndex,
    isRoundLocked,
    scaleAnim,
    opacityAnim,
    ringScaleAnim,
    completeRoundCountdown,
  ]);

  const activeNumber = COUNTDOWN_STEPS[stepIndex] ?? 1;
  const stepAccent: Record<number, { ring: string; bg: string }> = {
    3: { ring: 'rgba(79, 70, 229, 0.22)', bg: colors.indigo },
    2: { ring: 'rgba(245, 158, 11, 0.24)', bg: colors.amber },
    1: { ring: 'rgba(239, 68, 68, 0.24)', bg: colors.stopRed },
  };
  const accent = stepAccent[activeNumber] ?? stepAccent[1];

  return (
    <View style={styles.root}>
      <BlurredWordsBackdrop />

      <SafeAreaView style={styles.safe}>
        <View style={styles.headerWrap}>
          <View style={styles.roundPill}>
            <Text style={styles.roundPillText}>
              {t('countdown.roundOf', {
                current: Math.max(1, currentRound),
                total: Math.max(1, totalRounds),
              })}
            </Text>
          </View>
          <Text style={styles.subtitle}>
            {rouletteEnabled
              ? t('countdown.rouletteTitle')
              : t('countdown.getReady')}
          </Text>
        </View>

        <View style={styles.centerStage}>
          <Animated.View
            style={[
              styles.outerHalo,
              {
                backgroundColor: accent.ring,
                opacity: opacityAnim,
                transform: [{ scale: ringScaleAnim }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.numberCircle,
              {
                backgroundColor: accent.bg,
                opacity: opacityAnim,
                transform: [{ scale: scaleAnim }],
              },
            ]}
          >
            <Text style={styles.numberText}>{activeNumber}</Text>
          </Animated.View>

          {rouletteEnabled && (
            <View
              style={[
                styles.rouletteStrip,
                rouletteLocked && styles.rouletteStripLocked,
              ]}
            >
              <Text style={styles.rouletteLabel}>
                {t('common.letter').toUpperCase()}
              </Text>
              <Text
                style={[
                  styles.rouletteLetter,
                  rouletteLocked && styles.rouletteLetterLocked,
                ]}
              >
                {rouletteChar}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.footerWrap}>
          <Text style={styles.footerHint}>
            {rouletteEnabled
              ? t('countdown.footerRoulette')
              : t('countdown.footerHint')}
          </Text>
        </View>
      </SafeAreaView>
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    safe: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: SPACING.huge,
      paddingHorizontal: SPACING.xl,
    },
    headerWrap: {
      alignItems: 'center',
      gap: SPACING.sm,
    },
    roundPill: {
      backgroundColor: colors.surfaceTranslucent,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: SPACING.xl,
      paddingVertical: SPACING.xs + 2,
      borderRadius: RADII.pill,
    },
    roundPillText: {
      fontSize: FONT_SIZES.sm,
      fontWeight: FONT_WEIGHTS.black,
      color: colors.indigo,
      letterSpacing: LETTER_SPACING.wider,
    },
    subtitle: {
      fontSize: FONT_SIZES.h2,
      fontWeight: FONT_WEIGHTS.black,
      color: colors.ink,
    },
    centerStage: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xxl,
    },
    outerHalo: {
      position: 'absolute',
      width: 240,
      height: 240,
      borderRadius: 120,
    },
    numberCircle: {
      width: 196,
      height: 196,
      borderRadius: 98,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 6,
      borderColor: colors.white,
      ...SHADOWS.lg,
    },
    numberText: {
      fontSize: 112,
      lineHeight: 124,
      fontWeight: FONT_WEIGHTS.black,
      color: colors.white,
      fontVariant: ['tabular-nums'],
    },
    rouletteStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      backgroundColor: colors.surfaceTranslucent,
      borderWidth: 2,
      borderColor: colors.indigoBorder,
      borderRadius: RADII.xl,
      paddingHorizontal: SPACING.xl,
      paddingVertical: SPACING.sm,
      ...SHADOWS.md,
    },
    rouletteStripLocked: {
      backgroundColor: colors.emeraldSoft,
      borderColor: colors.emerald,
    },
    rouletteLabel: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.black,
      color: colors.inkMuted,
      letterSpacing: LETTER_SPACING.wider,
    },
    rouletteLetter: {
      fontSize: FONT_SIZES.hero,
      fontWeight: FONT_WEIGHTS.black,
      color: colors.indigo,
      minWidth: 38,
      textAlign: 'center',
    },
    rouletteLetterLocked: {
      color: colors.emeraldDark,
    },
    footerWrap: {
      backgroundColor: colors.surfaceTranslucent,
      paddingHorizontal: SPACING.xl,
      paddingVertical: SPACING.sm,
      borderRadius: RADII.pill,
      borderWidth: 1,
      borderColor: colors.border,
    },
    footerHint: {
      fontSize: FONT_SIZES.sm,
      fontWeight: FONT_WEIGHTS.bold,
      color: colors.inkMuted,
    },
  });
