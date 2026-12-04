import React, { useEffect, useRef, useState } from 'react';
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
import {
  COLORS,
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

const STEP_ACCENT: Record<number, { ring: string; bg: string }> = {
  3: { ring: 'rgba(79, 70, 229, 0.20)', bg: COLORS.indigo },
  2: { ring: 'rgba(245, 158, 11, 0.22)', bg: COLORS.amber },
  1: { ring: 'rgba(239, 68, 68, 0.22)', bg: COLORS.stopRed },
};

export default function RoundCountdownScreen() {
  const {
    currentRound,
    totalRounds,
    isRoundLocked,
    soundEnabled,
    vibrationEnabled,
    completeRoundCountdown,
  } = useGame();

  const [stepIndex, setStepIndex] = useState(0);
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

  useEffect(() => {
    if (isRoundLocked || completedRef.current) return;

    const currentNumber = COUNTDOWN_STEPS[stepIndex];
    if (currentNumber === undefined) return;

    // Reset animation values for this beat: start big & crisp, then shrink out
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
  const accent = STEP_ACCENT[activeNumber] ?? STEP_ACCENT[1];

  return (
    <View style={styles.root}>
      <BlurredWordsBackdrop />

      <SafeAreaView style={styles.safe}>
        <View style={styles.headerWrap}>
          <View style={styles.roundPill}>
            <Text style={styles.roundPillText}>
              RONDA {Math.max(1, currentRound)} DE {Math.max(1, totalRounds)}
            </Text>
          </View>
          <Text style={styles.subtitle}>¡Prepárate!</Text>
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
        </View>

        <View style={styles.footerWrap}>
          <Text style={styles.footerHint}>
            La letra se revelará al iniciar la ronda
          </Text>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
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
    backgroundColor: COLORS.surfaceTranslucent,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.pill,
  },
  roundPillText: {
    fontSize: FONT_SIZES.sm,
    fontWeight: FONT_WEIGHTS.black,
    color: COLORS.indigo,
    letterSpacing: LETTER_SPACING.wider,
  },
  subtitle: {
    fontSize: FONT_SIZES.h2,
    fontWeight: FONT_WEIGHTS.black,
    color: COLORS.ink,
  },
  centerStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
    borderColor: COLORS.white,
    ...SHADOWS.lg,
  },
  numberText: {
    fontSize: 112,
    lineHeight: 124,
    fontWeight: FONT_WEIGHTS.black,
    color: COLORS.white,
    fontVariant: ['tabular-nums'],
  },
  footerWrap: {
    backgroundColor: COLORS.surfaceTranslucent,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  footerHint: {
    fontSize: FONT_SIZES.sm,
    fontWeight: FONT_WEIGHTS.bold,
    color: COLORS.inkMuted,
  },
});
