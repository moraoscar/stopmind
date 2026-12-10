import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import {
  DebateVoteChoice,
  LeaderboardEntry,
  WordDebateState,
} from '@stopmind/shared';
import { useI18n } from '../context/I18nContext';
import { useTheme } from '../context/ThemeContext';
import { PlayerAvatar } from './PlayerAvatar';
import {
  AppColors,
  FONT_SIZES,
  FONT_WEIGHTS,
  LETTER_SPACING,
  RADII,
  SHADOWS,
  SPACING,
} from '../theme/tokens';

interface DebateModalProps {
  debate: WordDebateState | null;
  currentPlayerId: string | null;
  players: LeaderboardEntry[];
  onCastVote: (debateId: string, vote: DebateVoteChoice) => void;
  onRequestDefinition: (debateId: string) => void;
  onDismiss: () => void;
}

export function DebateModal({
  debate,
  currentPlayerId,
  players,
  onCastVote,
  onRequestDefinition,
  onDismiss,
}: DebateModalProps) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!debate || debate.status !== 'voting') {
      return;
    }
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => clearInterval(interval);
  }, [debate]);

  const secondsLeft =
    debate && debate.status === 'voting'
      ? Math.max(0, Math.ceil((debate.endsAt - nowMs) / 1000))
      : 0;

  useEffect(() => {
    if (!debate || debate.status === 'voting') return;
    const timer = setTimeout(() => {
      onDismiss();
    }, 3200);
    return () => clearTimeout(timer);
  }, [debate, onDismiss]);

  if (!debate) {
    return null;
  }

  const isVoting = debate.status === 'voting';
  const isApproved = debate.status === 'approved';
  const isRejected = debate.status === 'rejected';
  const myVote = currentPlayerId ? debate.votes[currentPlayerId] : undefined;
  const isEligibleVoter = Boolean(
    currentPlayerId && debate.eligibleVoterIds.includes(currentPlayerId)
  );
  const isMyDebatedWord = Boolean(
    currentPlayerId &&
      (debate.targetPlayerId === currentPlayerId ||
        debate.affectedPlayerIds.includes(currentPlayerId))
  );
  const canVote = Boolean(isVoting && isEligibleVoter && !myVote);

  let validVotes = 0;
  let invalidVotes = 0;
  for (const choice of Object.values(debate.votes)) {
    if (choice === 'valid') validVotes += 1;
    else if (choice === 'invalid') invalidVotes += 1;
  }
  const totalVotes = validVotes + invalidVotes;
  const totalVoters = Math.max(1, debate.eligibleVoterIds.length);
  const validPct =
    totalVotes > 0 ? Math.round((validVotes / totalVoters) * 100) : 0;
  const invalidPct =
    totalVotes > 0 ? Math.round((invalidVotes / totalVoters) * 100) : 0;

  const playersById = new Map(players.map((p) => [p.playerId, p]));
  const multipleAffected = debate.affectedPlayerNames.length > 1;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!isVoting) onDismiss();
      }}
    >
      <View style={styles.backdropRoot}>
        <BlurView
          intensity={Platform.OS === 'ios' ? 42 : 65}
          tint="dark"
          experimentalBlurMethod={
            Platform.OS === 'android' ? 'dimezisBlurView' : undefined
          }
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.backdropVeil} />

        <View style={styles.centerWrap}>
          <View style={styles.card}>
            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.cardScroll}
            >
              <View style={styles.topRow}>
                <View
                  style={[
                    styles.eyebrowPill,
                    isApproved && styles.eyebrowApproved,
                    isRejected && styles.eyebrowRejected,
                  ]}
                >
                  <Ionicons
                    name={
                      isApproved
                        ? 'checkmark-circle'
                        : isRejected
                          ? 'close-circle'
                          : 'scale-outline'
                    }
                    size={15}
                    color={
                      isApproved
                        ? colors.emeraldDark
                        : isRejected
                          ? colors.stopRedDark
                          : colors.amberDark
                    }
                  />
                  <Text
                    style={[
                      styles.eyebrowText,
                      isApproved && styles.eyebrowApprovedText,
                      isRejected && styles.eyebrowRejectedText,
                    ]}
                  >
                    {isApproved
                      ? t('debate.approved')
                      : isRejected
                        ? t('debate.rejected')
                        : t('debate.inProgress')}
                  </Text>
                </View>

                {isVoting && (
                  <View
                    style={[
                      styles.timerPill,
                      secondsLeft <= 10 && styles.timerPillUrgent,
                    ]}
                  >
                    <Ionicons
                      name="time-outline"
                      size={14}
                      color={
                        secondsLeft <= 10 ? colors.stopRedDark : colors.inkMuted
                      }
                    />
                    <Text
                      style={[
                        styles.timerText,
                        secondsLeft <= 10 && styles.timerTextUrgent,
                      ]}
                    >
                      {secondsLeft}s
                    </Text>
                  </View>
                )}
              </View>

              <Text style={styles.challengeLine}>
                {t('debate.challengedLine', {
                  challenger: debate.initiatedByName,
                  target: debate.targetPlayerName,
                })}
              </Text>

              <View style={styles.wordBox}>
                <View style={styles.catRow}>
                  <Text style={styles.catLabel}>{debate.category}</Text>
                  <View style={styles.letterMini}>
                    <Text style={styles.letterMiniText}>
                      {t('common.letter')} {debate.letter}
                    </Text>
                  </View>
                </View>
                <Text style={styles.wordHero}>“{debate.word}”</Text>
                {multipleAffected && (
                  <View style={styles.sharedNotice}>
                    <Ionicons
                      name="people-outline"
                      size={14}
                      color={colors.amberDark}
                    />
                    <Text style={styles.sharedNoticeText}>
                      {t('debate.sharedNotice', {
                        names: debate.affectedPlayerNames.join(', '),
                      })}
                    </Text>
                  </View>
                )}
              </View>

              {debate.canUseAiDefinition && (
                <View style={styles.aiSection}>
                  {debate.definition ? (
                    <View style={styles.definitionCard}>
                      <View style={styles.definitionHeader}>
                        <Ionicons
                          name="sparkles"
                          size={14}
                          color={colors.indigo}
                        />
                        <Text style={styles.definitionLabel}>
                          {t('debate.aiDefLabel')}
                        </Text>
                      </View>
                      <Text style={styles.definitionText}>
                        {debate.definition}
                      </Text>
                    </View>
                  ) : debate.definitionLoading ? (
                    <View style={styles.aiLoadingRow}>
                      <ActivityIndicator size="small" color={colors.indigo} />
                      <Text style={styles.aiLoadingText}>
                        {t('debate.aiLoading', { word: debate.word })}
                      </Text>
                    </View>
                  ) : (
                    isVoting && (
                      <View style={styles.aiBtnWrap}>
                        <Pressable
                          onPress={() => onRequestDefinition(debate.id)}
                          style={({ pressed }) => [
                            styles.aiHelpBtn,
                            pressed && styles.aiHelpBtnPressed,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={t('debate.aiHelpTitle')}
                        >
                          <Ionicons
                            name="book-outline"
                            size={17}
                            color={colors.indigo}
                          />
                          <View style={styles.aiHelpTextCol}>
                            <Text style={styles.aiHelpBtnTitle}>
                              {t('debate.aiHelpTitle')}
                            </Text>
                            <Text style={styles.aiHelpBtnSub}>
                              {t('debate.aiHelpSub')}
                            </Text>
                          </View>
                          <Ionicons
                            name="sparkles"
                            size={16}
                            color={colors.indigo}
                          />
                        </Pressable>
                        {debate.definitionError && (
                          <Text style={styles.aiErrorText}>
                            {debate.definitionError}
                          </Text>
                        )}
                      </View>
                    )
                  )}
                </View>
              )}

              {isVoting ? (
                <View style={styles.voteSection}>
                  <Text style={styles.voteQuestion}>
                    {t('debate.question', { category: debate.category })}
                  </Text>

                  {canVote ? (
                    <View style={styles.voteButtonsRow}>
                      <Pressable
                        onPress={() => onCastVote(debate.id, 'valid')}
                        style={({ pressed }) => [
                          styles.voteBtn,
                          styles.voteBtnValid,
                          pressed && styles.voteBtnPressed,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={t('debate.voteValid')}
                      >
                        <Ionicons
                          name="checkmark-circle"
                          size={20}
                          color={colors.white}
                        />
                        <Text style={styles.voteBtnText}>
                          {t('debate.voteValid')}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => onCastVote(debate.id, 'invalid')}
                        style={({ pressed }) => [
                          styles.voteBtn,
                          styles.voteBtnInvalid,
                          pressed && styles.voteBtnPressed,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={t('debate.voteInvalid')}
                      >
                        <Ionicons
                          name="close-circle"
                          size={20}
                          color={colors.white}
                        />
                        <Text style={styles.voteBtnText}>
                          {t('debate.voteInvalid')}
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={styles.votedNotice}>
                      <Ionicons
                        name={
                          myVote === 'valid'
                            ? 'checkmark-circle'
                            : myVote === 'invalid'
                              ? 'close-circle'
                              : isMyDebatedWord && !isEligibleVoter
                                ? 'hand-left-outline'
                                : 'hourglass-outline'
                        }
                        size={18}
                        color={
                          myVote === 'valid'
                            ? colors.emeraldDark
                            : myVote === 'invalid'
                              ? colors.stopRedDark
                              : isMyDebatedWord && !isEligibleVoter
                                ? colors.amberDark
                                : colors.indigo
                        }
                      />
                      <Text style={styles.votedNoticeText}>
                        {myVote === 'valid'
                          ? t('debate.votedValid')
                          : myVote === 'invalid'
                            ? t('debate.votedInvalid')
                            : isMyDebatedWord && !isEligibleVoter
                              ? t('debate.cannotVoteOwn')
                              : t('debate.waitingVotes')}
                      </Text>
                    </View>
                  )}
                </View>
              ) : (
                <View
                  style={[
                    styles.verdictBox,
                    isApproved
                      ? styles.verdictApprovedBox
                      : styles.verdictRejectedBox,
                  ]}
                >
                  <Text
                    style={[
                      styles.verdictTitle,
                      isApproved
                        ? styles.verdictApprovedTitle
                        : styles.verdictRejectedTitle,
                    ]}
                  >
                    {isApproved
                      ? t('debate.verdictApprovedTitle')
                      : t('debate.verdictRejectedTitle')}
                  </Text>
                  <Text style={styles.verdictSub}>
                    {isApproved
                      ? t('debate.verdictApprovedSub')
                      : t('debate.verdictRejectedSub', {
                          names: multipleAffected
                            ? debate.affectedPlayerNames.join(', ')
                            : debate.targetPlayerName,
                        })}
                  </Text>
                </View>
              )}

              <View style={styles.tallyCard}>
                <View style={styles.tallyHeader}>
                  <Text style={styles.tallyTitle}>
                    {t('debate.votesTitle', {
                      cast: totalVotes,
                      total: totalVoters,
                    })}
                  </Text>
                  <Text style={styles.tallyNumbers}>
                    <Text style={styles.tallyValidNum}>
                      {t('debate.validCount', { count: validVotes })}
                    </Text>
                    {'  ·  '}
                    <Text style={styles.tallyInvalidNum}>
                      {t('debate.invalidCount', { count: invalidVotes })}
                    </Text>
                  </Text>
                </View>

                <View style={styles.barTrack}>
                  {validPct > 0 && (
                    <View
                      style={[
                        styles.barFillValid,
                        { width: `${Math.min(100, validPct)}%` },
                      ]}
                    />
                  )}
                  {invalidPct > 0 && (
                    <View
                      style={[
                        styles.barFillInvalid,
                        { width: `${Math.min(100, invalidPct)}%` },
                      ]}
                    />
                  )}
                </View>

                <View style={styles.votersWrap}>
                  {debate.eligibleVoterIds.map((voterId) => {
                    const p = playersById.get(voterId);
                    const voterName = p?.playerName ?? t('common.player');
                    const vote = debate.votes[voterId];
                    const hasVoted = Boolean(vote);
                    return (
                      <View
                        key={voterId}
                        style={[
                          styles.voterChip,
                          hasVoted && styles.voterChipVoted,
                        ]}
                      >
                        <PlayerAvatar
                          avatarId={p?.avatarId}
                          bgId={p?.avatarBg}
                          fallbackName={voterName}
                          size={20}
                        />
                        <Text style={styles.voterChipName} numberOfLines={1}>
                          {voterId === currentPlayerId
                            ? t('common.you')
                            : voterName}
                        </Text>
                        <Text
                          style={[
                            styles.voterChipState,
                            !isVoting &&
                              vote === 'valid' &&
                              styles.tallyValidNum,
                            !isVoting &&
                              vote === 'invalid' &&
                              styles.tallyInvalidNum,
                          ]}
                        >
                          {!hasVoted
                            ? '…'
                            : isVoting
                              ? '✓'
                              : vote === 'valid'
                                ? '✓'
                                : '✕'}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                {isVoting && (
                  <Text style={styles.tieRuleNote}>{t('debate.tieRule')}</Text>
                )}
              </View>

              {!isVoting && (
                <Pressable
                  onPress={onDismiss}
                  style={({ pressed }) => [
                    styles.closeBtn,
                    pressed && styles.closeBtnPressed,
                  ]}
                >
                  <Text style={styles.closeBtnText}>
                    {t('debate.backToResults')}
                  </Text>
                </Pressable>
              )}
            </ScrollView>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    backdropRoot: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    backdropVeil: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.42)',
    },
    centerWrap: {
      width: '100%',
      maxWidth: 420,
      maxHeight: '88%',
      paddingHorizontal: SPACING.xl,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: RADII.modal,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      ...SHADOWS.lg,
    },
    cardScroll: {
      padding: SPACING.xl,
      gap: SPACING.base,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
    },
    eyebrowPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
      backgroundColor: colors.amberSoft,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.xxs + 1,
      borderRadius: RADII.pill,
    },
    eyebrowApproved: {
      backgroundColor: colors.emeraldSoft,
    },
    eyebrowRejected: {
      backgroundColor: colors.stopRedSoft,
    },
    eyebrowText: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.black,
      color: colors.amberDark,
      letterSpacing: LETTER_SPACING.wide,
    },
    eyebrowApprovedText: {
      color: colors.emeraldDark,
    },
    eyebrowRejectedText: {
      color: colors.stopRedDark,
    },
    timerPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.surfaceAlt,
      paddingHorizontal: SPACING.sm + 2,
      paddingVertical: SPACING.xxs + 1,
      borderRadius: RADII.pill,
    },
    timerPillUrgent: {
      backgroundColor: colors.stopRedSoft,
    },
    timerText: {
      fontSize: FONT_SIZES.sm,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.inkMuted,
    },
    timerTextUrgent: {
      color: colors.stopRedDark,
    },
    challengeLine: {
      fontSize: FONT_SIZES.base,
      color: colors.inkMuted,
      lineHeight: 20,
      fontWeight: FONT_WEIGHTS.semibold,
    },
    wordBox: {
      backgroundColor: colors.bg,
      borderRadius: RADII.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: SPACING.lg,
      alignItems: 'center',
      gap: SPACING.xs,
    },
    catRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    catLabel: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.indigo,
      textTransform: 'uppercase',
      letterSpacing: LETTER_SPACING.wide,
    },
    letterMini: {
      backgroundColor: colors.indigoSoft,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 2,
      borderRadius: RADII.pill,
    },
    letterMiniText: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.indigoDark,
    },
    wordHero: {
      fontSize: FONT_SIZES.h1,
      fontWeight: FONT_WEIGHTS.black,
      color: colors.ink,
      textAlign: 'center',
    },
    sharedNotice: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: SPACING.xs,
      backgroundColor: colors.amberSoft,
      borderRadius: RADII.md,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.xs + 1,
      marginTop: SPACING.xxs,
    },
    sharedNoticeText: {
      flex: 1,
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.semibold,
      color: colors.amberText,
      lineHeight: 16,
    },
    aiSection: {
      gap: SPACING.xs,
    },
    aiBtnWrap: {
      gap: SPACING.xs,
    },
    aiHelpBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      backgroundColor: colors.indigoSoft,
      borderWidth: 1,
      borderColor: colors.indigoBorder,
      borderRadius: RADII.lg,
      paddingHorizontal: SPACING.base,
      paddingVertical: SPACING.md,
    },
    aiHelpBtnPressed: {
      opacity: 0.82,
      transform: [{ scale: 0.99 }],
    },
    aiHelpTextCol: {
      flex: 1,
    },
    aiHelpBtnTitle: {
      fontSize: FONT_SIZES.md,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.indigoDark,
    },
    aiHelpBtnSub: {
      fontSize: FONT_SIZES.xs,
      color: colors.indigo,
      fontWeight: FONT_WEIGHTS.semibold,
    },
    aiLoadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.sm,
      backgroundColor: colors.indigoSoft,
      borderRadius: RADII.lg,
      paddingVertical: SPACING.md,
      paddingHorizontal: SPACING.base,
    },
    aiLoadingText: {
      fontSize: FONT_SIZES.sm,
      fontWeight: FONT_WEIGHTS.bold,
      color: colors.indigoDark,
    },
    definitionCard: {
      backgroundColor: colors.indigoSoft,
      borderWidth: 1,
      borderColor: colors.indigoBorder,
      borderRadius: RADII.lg,
      padding: SPACING.base,
      gap: SPACING.xxs,
    },
    definitionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
    },
    definitionLabel: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.black,
      color: colors.indigo,
      textTransform: 'uppercase',
      letterSpacing: LETTER_SPACING.normal,
    },
    definitionText: {
      fontSize: FONT_SIZES.md,
      color: colors.ink,
      lineHeight: 19,
      fontWeight: FONT_WEIGHTS.regular,
    },
    aiErrorText: {
      fontSize: FONT_SIZES.xs,
      color: colors.amberDark,
      textAlign: 'center',
      fontWeight: FONT_WEIGHTS.semibold,
    },
    voteSection: {
      gap: SPACING.sm,
    },
    voteQuestion: {
      fontSize: FONT_SIZES.body,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.ink,
      textAlign: 'center',
    },
    voteButtonsRow: {
      flexDirection: 'row',
      gap: SPACING.md,
    },
    voteBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xs,
      paddingVertical: SPACING.lg,
      paddingHorizontal: SPACING.md,
      borderRadius: RADII.xl,
    },
    voteBtnValid: {
      backgroundColor: colors.emerald,
    },
    voteBtnInvalid: {
      backgroundColor: colors.stopRed,
    },
    voteBtnPressed: {
      opacity: 0.85,
      transform: [{ scale: 0.98 }],
    },
    voteBtnText: {
      color: colors.white,
      fontSize: FONT_SIZES.base,
      fontWeight: FONT_WEIGHTS.black,
    },
    votedNotice: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xs,
      backgroundColor: colors.surfaceAlt,
      borderRadius: RADII.lg,
      paddingVertical: SPACING.md,
      paddingHorizontal: SPACING.base,
    },
    votedNoticeText: {
      flex: 1,
      fontSize: FONT_SIZES.sm,
      fontWeight: FONT_WEIGHTS.bold,
      color: colors.ink,
    },
    verdictBox: {
      borderRadius: RADII.xl,
      padding: SPACING.base,
      alignItems: 'center',
      gap: 2,
    },
    verdictApprovedBox: {
      backgroundColor: colors.emeraldSoft,
      borderWidth: 1,
      borderColor: colors.emeraldBorder,
    },
    verdictRejectedBox: {
      backgroundColor: colors.stopRedSoft,
      borderWidth: 1,
      borderColor: colors.stopRed,
    },
    verdictTitle: {
      fontSize: FONT_SIZES.lg,
      fontWeight: FONT_WEIGHTS.black,
      textAlign: 'center',
    },
    verdictApprovedTitle: {
      color: colors.emeraldDark,
    },
    verdictRejectedTitle: {
      color: colors.stopRedDark,
    },
    verdictSub: {
      fontSize: FONT_SIZES.sm,
      color: colors.ink,
      fontWeight: FONT_WEIGHTS.semibold,
      textAlign: 'center',
    },
    tallyCard: {
      backgroundColor: colors.bg,
      borderRadius: RADII.xl,
      padding: SPACING.base,
      gap: SPACING.sm,
    },
    tallyHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
    },
    tallyTitle: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.inkMuted,
      textTransform: 'uppercase',
      letterSpacing: LETTER_SPACING.normal,
    },
    tallyNumbers: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.inkMuted,
    },
    tallyValidNum: {
      color: colors.emeraldDark,
    },
    tallyInvalidNum: {
      color: colors.stopRedDark,
    },
    barTrack: {
      height: 8,
      borderRadius: RADII.pill,
      backgroundColor: colors.surfaceAlt,
      flexDirection: 'row',
      overflow: 'hidden',
    },
    barFillValid: {
      height: '100%',
      backgroundColor: colors.emerald,
    },
    barFillInvalid: {
      height: '100%',
      backgroundColor: colors.stopRed,
    },
    votersWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.xs,
    },
    voterChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: RADII.pill,
      paddingLeft: 4,
      paddingRight: 8,
      paddingVertical: 3,
      maxWidth: 140,
    },
    voterChipVoted: {
      borderColor: colors.indigoBorder,
      backgroundColor: colors.indigoSoft,
    },
    voterChipName: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.bold,
      color: colors.ink,
      flexShrink: 1,
    },
    voterChipState: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.black,
      color: colors.inkMuted,
    },
    tieRuleNote: {
      fontSize: FONT_SIZES.xxs + 1,
      color: colors.inkMuted,
      textAlign: 'center',
      lineHeight: 15,
    },
    closeBtn: {
      backgroundColor: colors.indigo,
      paddingVertical: SPACING.md + 2,
      borderRadius: RADII.xl,
      alignItems: 'center',
    },
    closeBtnPressed: {
      opacity: 0.85,
    },
    closeBtnText: {
      color: colors.white,
      fontSize: FONT_SIZES.base,
      fontWeight: FONT_WEIGHTS.black,
    },
  });
