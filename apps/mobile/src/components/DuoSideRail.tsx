import React, { useEffect, useMemo, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import {
  AppColors,
  FONT_SIZES,
  FONT_WEIGHTS,
  RADII,
  SHADOWS,
  SPACING,
} from '../theme/tokens';
import { DuoRailState } from '../utils/iphoneDuo';

export type DuoRailVariant =
  | 'primary'
  | 'danger'
  | 'secondary'
  | 'dangerOutline';

export interface DuoRailAction {
  key: string;
  label: string;
  sublabel?: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  variant: DuoRailVariant;
  disabled?: boolean;
  accessibilityLabel?: string;
}

interface DuoSideRailProps {
  rail: DuoRailState;
  actions: DuoRailAction[];
  /** Lifts bottom-anchored buttons above the on-screen keyboard when typing. */
  avoidKeyboard?: boolean;
}

/**
 * Renders quick-action buttons anchored at the bottom of the iPhone Duo's iOS 27
 * vertical side rail (natural thumb zone), staying clear of both the top Wi-Fi
 * cluster and the on-screen keyboard. Never renders on other devices.
 */
export function DuoSideRail({
  rail,
  actions,
  avoidKeyboard = false,
}: DuoSideRailProps) {
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const { colors } = useTheme();
  const COLORS = colors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    if (!avoidKeyboard || !rail.isDuoRailActive) {
      return;
    }
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates?.height ?? 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [avoidKeyboard, rail.isDuoRailActive]);

  if (!rail.isDuoRailActive || !rail.side || actions.length === 0) {
    return null;
  }

  const buttonWidth = Math.min(72, Math.max(54, rail.railWidth - 14));
  const effectiveBottom =
    avoidKeyboard && keyboardHeight > 0
      ? keyboardHeight + SPACING.md
      : rail.bottomClearance;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.railContainer,
        {
          width: rail.railWidth,
          top: rail.topClearance,
          bottom: effectiveBottom,
          ...(rail.side === 'right' ? { right: 0 } : { left: 0 }),
        },
      ]}
    >
      {actions.map((action) => {
        const iconColor =
          action.variant === 'primary' || action.variant === 'danger'
            ? COLORS.white
            : action.variant === 'dangerOutline'
              ? COLORS.stopRed
              : COLORS.ink;

        return (
          <Pressable
            key={action.key}
            onPress={action.onPress}
            disabled={action.disabled}
            accessibilityRole="button"
            accessibilityLabel={action.accessibilityLabel ?? action.label}
            style={({ pressed }) => [
              styles.btn,
              { width: buttonWidth },
              action.variant === 'primary' && styles.btnPrimary,
              action.variant === 'danger' && styles.btnDanger,
              action.variant === 'secondary' && styles.btnSecondary,
              action.variant === 'dangerOutline' && styles.btnDangerOutline,
              pressed && !action.disabled && styles.btnPressed,
              action.disabled && styles.btnDisabled,
            ]}
          >
            <Ionicons name={action.icon} size={22} color={iconColor} />
            <Text
              style={[
                styles.label,
                (action.variant === 'primary' || action.variant === 'danger') &&
                  styles.labelLight,
                action.variant === 'dangerOutline' && styles.labelDanger,
              ]}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
            >
              {action.label}
            </Text>
            {action.sublabel ? (
              <Text
                style={[
                  styles.sublabel,
                  (action.variant === 'primary' ||
                    action.variant === 'danger') &&
                    styles.sublabelLight,
                ]}
                numberOfLines={1}
              >
                {action.sublabel}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const createStyles = (COLORS: AppColors) =>
  StyleSheet.create({
  railContainer: {
    position: 'absolute',
    zIndex: 50,
    elevation: 20,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: SPACING.md,
    paddingHorizontal: SPACING.xs,
    paddingBottom: SPACING.xs,
  },
  btn: {
    minHeight: 62,
    paddingVertical: SPACING.sm + 1,
    paddingHorizontal: SPACING.xs,
    borderRadius: RADII.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    ...SHADOWS.sm,
  },
  btnPrimary: {
    backgroundColor: COLORS.indigo,
  },
  btnDanger: {
    backgroundColor: COLORS.stopRed,
  },
  btnSecondary: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  btnDangerOutline: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  btnPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.96 }],
  },
  btnDisabled: {
    opacity: 0.45,
  },
  label: {
    fontSize: FONT_SIZES.xxs,
    fontWeight: FONT_WEIGHTS.black,
    color: COLORS.ink,
    textAlign: 'center',
    lineHeight: 12,
  },
  labelLight: {
    color: COLORS.white,
  },
  labelDanger: {
    color: COLORS.stopRed,
  },
  sublabel: {
    fontSize: FONT_SIZES.micro,
    fontWeight: FONT_WEIGHTS.bold,
    color: COLORS.inkMuted,
    textAlign: 'center',
  },
  sublabelLight: {
    color: 'rgba(255, 255, 255, 0.85)',
  },
});
