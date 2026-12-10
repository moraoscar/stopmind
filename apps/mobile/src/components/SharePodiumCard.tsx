import React, { ComponentRef } from 'react';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { requireOptionalNativeModule } from 'expo-modules-core';
import type { RoundResults } from '@stopmind/shared';
import { useI18n } from '../context/I18nContext';
import { PlayerAvatar } from './PlayerAvatar';
import {
  COLORS,
  FONT_SIZES,
  FONT_WEIGHTS,
  LETTER_SPACING,
  RADII,
  SPACING,
} from '../theme/tokens';

export type SharePodiumViewRef = ComponentRef<typeof View>;

interface SharePodiumCardProps {
  results: RoundResults;
  cardRef: React.RefObject<SharePodiumViewRef | null>;
}

/**
 * Offscreen / capture-ready 4:5 Podium Card optimized for WhatsApp & Instagram Stories.
 * Always rendered in rich Midnight Navy + Trophy Gold contrast so it pops on any background.
 */
export function SharePodiumCard({ results, cardRef }: SharePodiumCardProps) {
  const { t } = useI18n();
  const topEntries = results.leaderboard.slice(0, 5);
  const podiumTop3 = topEntries.slice(0, 3);
  const restEntries = topEntries.slice(3);

  const first = podiumTop3[0];
  const second = podiumTop3[1];
  const third = podiumTop3[2];

  // Classic podium visual order: 2nd (left), 1st (center tall), 3rd (right)
  const podiumSlots = [
    second ? { entry: second, place: 2 as const, height: 82 } : null,
    first ? { entry: first, place: 1 as const, height: 110 } : null,
    third ? { entry: third, place: 3 as const, height: 64 } : null,
  ].filter((s): s is NonNullable<typeof s> => s !== null);

  return (
    <View style={styles.hiddenHost} pointerEvents="none" collapsable={false}>
      <View ref={cardRef} style={styles.card} collapsable={false}>
        {/* Top brand bar */}
        <View style={styles.topBar}>
          <View style={styles.brandBadge}>
            <Text style={styles.brandText}>STOPMind!</Text>
          </View>
          <View style={styles.roundsPill}>
            <Text style={styles.roundsText}>
              {t('share.roundsPlayed', { rounds: results.roundNumber })}
            </Text>
          </View>
        </View>

        {/* Eyebrow */}
        <View style={styles.eyebrowRow}>
          <Ionicons name="trophy" size={18} color={COLORS.trophyGold} />
          <Text style={styles.eyebrowText}>{t('share.eyebrow')}</Text>
        </View>

        {/* Podium Columns */}
        <View style={styles.podiumRow}>
          {podiumSlots.map(({ entry, place, height }) => {
            const rank = entry.rank ?? place;
            const ringColor =
              rank === 1
                ? COLORS.trophyGold
                : rank === 2
                  ? COLORS.medalSilver
                  : COLORS.medalBronze;
            return (
              <View key={entry.playerId} style={styles.podiumCol}>
                {rank === 1 && (
                  <Ionicons
                    name="sparkles"
                    size={16}
                    color={COLORS.trophyGold}
                    style={styles.crownIcon}
                  />
                )}
                <PlayerAvatar
                  avatarId={entry.avatarId}
                  bgId={entry.avatarBg}
                  fallbackName={entry.playerName}
                  size={rank === 1 ? 66 : 52}
                  ringColor={ringColor}
                  ringWidth={3}
                />
                <Text style={styles.podiumName} numberOfLines={1}>
                  {entry.playerName}
                </Text>
                <Text style={styles.podiumPts}>
                  {entry.totalScore} {t('common.pts')}
                </Text>
                <View
                  style={[
                    styles.pedestal,
                    { height },
                    rank === 1 && styles.pedestalFirst,
                    rank === 2 && styles.pedestalSecond,
                    rank === 3 && styles.pedestalThird,
                  ]}
                >
                  <Text style={styles.pedestalRank}>#{rank}</Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* Compact rows for 4th-5th places if present */}
        {restEntries.length > 0 && (
          <View style={styles.restList}>
            {restEntries.map((entry, idx) => (
              <View key={entry.playerId} style={styles.restRow}>
                <Text style={styles.restRank}>#{entry.rank ?? idx + 4}</Text>
                <Text style={styles.restName} numberOfLines={1}>
                  {entry.playerName}
                </Text>
                <Text style={styles.restPts}>
                  {entry.totalScore} {t('common.pts')}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Footer viral invite strip */}
        <View style={styles.footerStrip}>
          <Ionicons name="globe-outline" size={14} color={COLORS.mintHighlight} />
          <Text style={styles.footerText}>{t('share.cta')}</Text>
        </View>
      </View>
    </View>
  );
}

export async function sharePodiumSnapshot(params: {
  cardRef: React.RefObject<SharePodiumViewRef | null>;
  results: RoundResults;
  title: string;
  ctaText: string;
  ptsLabel: string;
}): Promise<void> {
  const { cardRef, results, title, ctaText, ptsLabel } = params;

  const fallbackText = [
    `🏆 ${title}`,
    ...results.leaderboard.slice(0, 5).map((e, i) => {
      const rank = e.rank ?? i + 1;
      const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
      return `${medal} ${e.playerName}: ${e.totalScore} ${ptsLabel}`;
    }),
    '',
    ctaText,
  ].join('\n');

  if (Platform.OS !== 'web' && cardRef.current) {
    try {
      // Check native module presence BEFORE requiring 'expo-sharing' because Metro's
      // guardedLoadModule reports top-level requireNativeModule throws as fatal in dev!
      const hasExpoSharing = Boolean(
        requireOptionalNativeModule('ExpoSharing')
      );

      let capturedUri: string | null = null;
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const viewShot = require('react-native-view-shot') as {
          captureRef?: (
            ref: React.RefObject<SharePodiumViewRef | null>,
            options: Record<string, unknown>
          ) => Promise<string>;
        };
        if (viewShot?.captureRef) {
          capturedUri = await viewShot.captureRef(cardRef, {
            format: 'png',
            quality: 1,
            result: 'tmpfile',
          });
        }
      } catch {
        capturedUri = null;
      }

      if (capturedUri && hasExpoSharing) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const sharing = require('expo-sharing') as {
          isAvailableAsync?: () => Promise<boolean>;
          shareAsync?: (
            url: string,
            options?: Record<string, unknown>
          ) => Promise<void>;
        };
        if (sharing?.isAvailableAsync && sharing?.shareAsync) {
          const canShare = await sharing.isAvailableAsync();
          if (canShare) {
            await sharing.shareAsync(capturedUri, {
              mimeType: 'image/png',
              dialogTitle: title,
              UTI: 'public.png',
            });
            return;
          }
        }
      }

      // On iOS, React Native's built-in Share sheet supports sharing a local PNG file directly!
      if (capturedUri && Platform.OS === 'ios') {
        await Share.share({
          title,
          url: capturedUri,
          message: fallbackText,
        });
        return;
      }
    } catch {
      // Fall back cleanly to system text share
    }
  }

  await Share.share({
    title,
    message: fallbackText,
  }).catch(() => undefined);
}

const styles = StyleSheet.create({
  hiddenHost: {
    position: 'absolute',
    left: -2000,
    top: 0,
    opacity: 0.01,
  },
  card: {
    width: 360,
    backgroundColor: '#0B1633',
    borderRadius: RADII.modal,
    padding: SPACING.xxl,
    gap: SPACING.lg,
    borderWidth: 2,
    borderColor: 'rgba(253, 224, 71, 0.35)',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandBadge: {
    backgroundColor: COLORS.stopRed,
    paddingHorizontal: SPACING.base,
    paddingVertical: SPACING.xxs + 1,
    borderRadius: RADII.pill,
  },
  brandText: {
    color: COLORS.white,
    fontSize: FONT_SIZES.base,
    fontWeight: FONT_WEIGHTS.black,
    letterSpacing: LETTER_SPACING.wide,
  },
  roundsPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xxs + 1,
    borderRadius: RADII.pill,
  },
  roundsText: {
    color: '#CBD5E1',
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.bold,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  eyebrowText: {
    color: COLORS.trophyGold,
    fontSize: FONT_SIZES.lg,
    fontWeight: FONT_WEIGHTS.black,
    letterSpacing: LETTER_SPACING.wider,
  },
  podiumRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: SPACING.md,
    paddingTop: SPACING.sm,
  },
  podiumCol: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
  },
  crownIcon: {
    marginBottom: -2,
  },
  podiumName: {
    color: COLORS.white,
    fontSize: FONT_SIZES.sm,
    fontWeight: FONT_WEIGHTS.extrabold,
    textAlign: 'center',
    maxWidth: 96,
  },
  podiumPts: {
    color: COLORS.trophyGold,
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.black,
  },
  pedestal: {
    width: '100%',
    borderTopLeftRadius: RADII.md,
    borderTopRightRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  pedestalFirst: {
    backgroundColor: 'rgba(245, 158, 11, 0.34)',
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.55)',
  },
  pedestalSecond: {
    backgroundColor: 'rgba(148, 163, 184, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(203, 213, 225, 0.4)',
  },
  pedestalThird: {
    backgroundColor: 'rgba(180, 83, 9, 0.28)',
    borderWidth: 1,
    borderColor: 'rgba(251, 146, 60, 0.45)',
  },
  pedestalRank: {
    color: COLORS.white,
    fontSize: FONT_SIZES.h2,
    fontWeight: FONT_WEIGHTS.black,
  },
  restList: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  restRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  restRank: {
    color: '#94A3B8',
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.black,
    width: 24,
  },
  restName: {
    flex: 1,
    color: COLORS.white,
    fontSize: FONT_SIZES.sm,
    fontWeight: FONT_WEIGHTS.bold,
  },
  restPts: {
    color: '#CBD5E1',
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.extrabold,
  },
  footerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    backgroundColor: 'rgba(79, 70, 229, 0.28)',
    borderWidth: 1,
    borderColor: 'rgba(129, 140, 248, 0.45)',
    borderRadius: RADII.pill,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.base,
  },
  footerText: {
    color: COLORS.white,
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.extrabold,
    letterSpacing: LETTER_SPACING.tight,
  },
});
