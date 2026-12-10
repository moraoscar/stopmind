import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { PlayerReactionEvent } from '@stopmind/shared';
import { REACTION_MAP } from '../constants/reactions';
import { useI18n } from '../context/I18nContext';
import { useTheme } from '../context/ThemeContext';
import {
  AppColors,
  FONT_SIZES,
  FONT_WEIGHTS,
  RADII,
  SHADOWS,
  SPACING,
} from '../theme/tokens';
import { PlayerAvatar } from './PlayerAvatar';

interface AnimatedRankOrReactionBadgeProps {
  rank: number;
  reaction?: PlayerReactionEvent;
}

/**
 * Displays the player's rank medal (1, 2, 3...) and temporarily pops into their
 * live reaction emoji for a few seconds whenever they send a reaction.
 */
export function AnimatedRankOrReactionBadge({
  rank,
  reaction,
}: AnimatedRankOrReactionBadgeProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [scale] = useState(() => new Animated.Value(1));
  const reactionKey = reaction?.id ?? null;

  useEffect(() => {
    if (!reactionKey) {
      scale.setValue(1);
      return;
    }
    scale.setValue(0.45);
    Animated.spring(scale, {
      toValue: 1,
      friction: 5,
      tension: 160,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [reactionKey, scale]);

  if (reaction) {
    const opt = REACTION_MAP[reaction.reactionId];
    return (
      <Animated.View
        style={[
          styles.rankNum,
          styles.reactionBadge,
          {
            backgroundColor: opt.tintBg,
            borderColor: opt.tintBorder,
            transform: [{ scale }],
          },
        ]}
        accessibilityLabel={`Reacción ${opt.label}`}
      >
        <Text style={styles.reactionEmoji}>{opt.emoji}</Text>
      </Animated.View>
    );
  }

  return (
    <View
      style={[
        styles.rankNum,
        rank === 1 && styles.rankFirst,
        rank === 2 && styles.rankSecond,
        rank === 3 && styles.rankThird,
      ]}
    >
      <Text
        style={[styles.rankNumText, rank <= 3 && styles.rankNumTextMedal]}
      >
        {rank}
      </Text>
    </View>
  );
}

interface FloatingReactionToastItemProps {
  event: PlayerReactionEvent;
  isMe: boolean;
}

function FloatingReactionToastItem({
  event,
  isMe,
}: FloatingReactionToastItemProps) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [anim] = useState(() => new Animated.Value(0));
  const opt = REACTION_MAP[event.reactionId];

  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.back(1.3)),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [anim, event.id]);

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [-18, 0],
  });

  return (
    <Animated.View
      style={[
        styles.toastPill,
        {
          borderColor: opt.tintBorder,
          opacity: anim,
          transform: [{ translateY }],
        },
      ]}
    >
      <PlayerAvatar
        avatarId={event.avatarId}
        bgId={event.avatarBg}
        fallbackName={event.playerName}
        size={26}
        ringWidth={1.5}
      />
      <Text style={styles.toastName} numberOfLines={1}>
        {event.playerName}
        {isMe ? ` (${t('common.you')})` : ''}
      </Text>
      <View style={[styles.toastEmojiBubble, { backgroundColor: opt.tintBg }]}>
        <Text style={styles.toastEmoji}>{opt.emoji}</Text>
      </View>
    </Animated.View>
  );
}

interface FloatingReactionToastsProps {
  reactions: PlayerReactionEvent[];
  visible: boolean;
  topOffset: number;
  currentPlayerId: string | null;
}

/**
 * Floating pill overlay anchored below the sticky Results header so players
 * scrolled down reading the category breakdown never miss live reactions.
 */
export function FloatingReactionToasts({
  reactions,
  visible,
  topOffset,
  currentPlayerId,
}: FloatingReactionToastsProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  if (!visible || reactions.length === 0) {
    return null;
  }

  return (
    <View
      pointerEvents="none"
      style={[styles.toastContainer, { top: topOffset }]}
    >
      {reactions.map((ev) => (
        <FloatingReactionToastItem
          key={ev.id}
          event={ev}
          isMe={ev.playerId === currentPlayerId}
        />
      ))}
    </View>
  );
}

const createStyles = (COLORS: AppColors) =>
  StyleSheet.create({
  rankNum: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankFirst: {
    backgroundColor: COLORS.medalGold,
  },
  rankSecond: {
    backgroundColor: COLORS.medalSilver,
  },
  rankThird: {
    backgroundColor: COLORS.medalBronze,
  },
  rankNumText: {
    fontSize: FONT_SIZES.md,
    fontWeight: FONT_WEIGHTS.black,
    color: COLORS.ink,
  },
  rankNumTextMedal: {
    color: COLORS.white,
  },
  reactionBadge: {
    borderWidth: 1.5,
  },
  reactionEmoji: {
    fontSize: 17,
    lineHeight: 20,
  },
  toastContainer: {
    position: 'absolute',
    left: SPACING.xl,
    right: SPACING.xl,
    zIndex: 40,
    elevation: 16,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surfaceTranslucent,
    borderWidth: 1.5,
    borderRadius: RADII.pill,
    paddingLeft: SPACING.xs + 2,
    paddingRight: SPACING.xs + 2,
    paddingVertical: SPACING.xxs + 2,
    maxWidth: 260,
    ...SHADOWS.md,
  },
  toastName: {
    fontSize: FONT_SIZES.sm,
    fontWeight: FONT_WEIGHTS.extrabold,
    color: COLORS.ink,
    maxWidth: 140,
  },
  toastEmojiBubble: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastEmoji: {
    fontSize: 17,
    lineHeight: 20,
  },
});
