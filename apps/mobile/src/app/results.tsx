import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeValidationKey } from '@stopmind/shared';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ConfettiCelebration } from '../components/ConfettiCelebration';
import { DebateModal } from '../components/DebateModal';
import { DuoRailAction, DuoSideRail } from '../components/DuoSideRail';
import {
  AnimatedRankOrReactionBadge,
  FloatingReactionToasts,
} from '../components/LeaderboardReactionOverlay';
import { PlayerAvatar } from '../components/PlayerAvatar';
import {
  SharePodiumCard,
  sharePodiumSnapshot,
  SharePodiumViewRef,
} from '../components/SharePodiumCard';
import { REACTION_OPTIONS } from '../constants/reactions';
import { useGame } from '../context/GameContext';
import { useI18n } from '../context/I18nContext';
import { useTheme } from '../context/ThemeContext';
import { useIphoneDuoRail } from '../hooks/useIphoneDuoRail';
import {
  AppColors,
  FONT_SIZES,
  FONT_WEIGHTS,
  LETTER_SPACING,
  RADII,
  SPACING,
} from '../theme/tokens';
import { ScoreReason } from '../types/game';
import {
  buildCelebrationTriggerKey,
  shouldCelebrateFirstPlace,
} from '../utils/celebration';
import { notifyRoundWin } from '../utils/gameFeedback';
import { recordCompletedMatchAndMaybeRequestReview } from '../utils/storeReview';

export default function ResultsScreen() {
  const {
    room,
    config,
    roundResults,
    playerId,
    isHost,
    isReconnecting,
    soundEnabled,
    vibrationEnabled,
    activeReactions,
    recentReactions,
    activeDebate,
    sendReaction,
    startDebate,
    castDebateVote,
    requestDebateDefinition,
    dismissDebate,
    nextRound,
    finishGame,
    playAgain,
    leaveGame,
  } = useGame();
  const { colors } = useTheme();
  const { t } = useI18n();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const reviewTriggeredRef = useRef(false);
  const winAlertKeyRef = useRef<string | null>(null);
  const leaderboardBottomYRef = useRef(0);
  const podiumCardRef = useRef<SharePodiumViewRef | null>(null);
  const [isLeaderboardOffscreen, setIsLeaderboardOffscreen] = useState(false);
  const [sharingPodium, setSharingPodium] = useState(false);
  const duoRail = useIphoneDuoRail();
  const isFinalRound = Boolean(roundResults?.isFinalRound);
  const celebrateFirstPlace = shouldCelebrateFirstPlace(roundResults, playerId);
  const celebrationKey = buildCelebrationTriggerKey(roundResults);

  useEffect(() => {
    if (
      !celebrateFirstPlace ||
      !celebrationKey ||
      winAlertKeyRef.current === celebrationKey
    ) {
      return;
    }
    winAlertKeyRef.current = celebrationKey;
    notifyRoundWin({ sound: soundEnabled, vibration: vibrationEnabled });
  }, [celebrateFirstPlace, celebrationKey, soundEnabled, vibrationEnabled]);

  useEffect(() => {
    if (!isFinalRound || reviewTriggeredRef.current) return;
    reviewTriggeredRef.current = true;
    const timer = setTimeout(() => {
      void recordCompletedMatchAndMaybeRequestReview();
    }, 1400);
    return () => clearTimeout(timer);
  }, [isFinalRound]);

  if (!roundResults) {
    return null;
  }

  const getReasonLabel = (
    reason: ScoreReason,
    matchedWith: string[],
    letter: string,
    invalidDetail?: string
  ): string => {
    switch (reason) {
      case 'unique':
        return t('results.reasonUnique');
      case 'duplicate':
        return matchedWith.length > 0
          ? t('results.reasonDupWith', { names: matchedWith.join(', ') })
          : t('results.reasonDup');
      case 'wrong_letter':
        return t('results.reasonWrongLetter', { letter });
      case 'invalid':
        return invalidDetail || t('results.reasonInvalid');
      case 'empty':
      default:
        return t('results.reasonEmpty');
    }
  };

  const myLeaderboardEntry =
    roundResults.leaderboard.find((e) => e.playerId === playerId) ??
    roundResults.leaderboard[0];

  const myRoundScore = myLeaderboardEntry?.roundScore ?? 0;
  const myTotalScore = myLeaderboardEntry?.totalScore ?? 0;
  const isMultiplayer = roundResults.leaderboard.length > 1;
  const isHumanMultiplayer = Boolean(room) && isMultiplayer;
  const isDebateVoting = activeDebate?.status === 'voting';
  const debateEnabled =
    isHumanMultiplayer &&
    (room?.config.debateEnabled ?? config.debateEnabled) !== false;

  const rankCounts = new Map<number, number>();
  roundResults.leaderboard.forEach((entry, idx) => {
    const r = entry.rank ?? idx + 1;
    rankCounts.set(r, (rankCounts.get(r) ?? 0) + 1);
  });
  const winners = roundResults.leaderboard.filter(
    (entry, idx) => (entry.rank ?? idx + 1) === 1
  );
  const isFirstPlaceTie = winners.length > 1;
  const primaryWinner = winners[0];
  const endedEarlyBeforeScoring =
    roundResults.isFinalRound && roundResults.categoryResults.length === 0;
  const endedEarlyAfterRound =
    roundResults.isFinalRound &&
    roundResults.categoryResults.length > 0 &&
    roundResults.roundNumber < roundResults.totalRounds;

  const handleSharePodium = async () => {
    if (sharingPodium) return;
    setSharingPodium(true);
    try {
      await sharePodiumSnapshot({
        cardRef: podiumCardRef,
        results: roundResults,
        title: t('results.shareFallbackTitle'),
        ctaText: t('share.cta'),
        ptsLabel: t('common.pts'),
      });
    } finally {
      setSharingPodium(false);
    }
  };

  const confirmFinishGame = () => {
    const title = t('results.finishConfirmTitle');
    const message = t('results.finishConfirmMsg');
    if (Platform.OS === 'web') {
      const ok =
        typeof window !== 'undefined' && typeof window.confirm === 'function'
          ? window.confirm(`${title}\n\n${message}`)
          : true;
      if (ok) finishGame();
      return;
    }
    Alert.alert(title, message, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('results.finishShort'),
        style: 'destructive',
        onPress: finishGame,
      },
    ]);
  };

  const confirmGuestLeave = () => {
    const title = t('results.guestLeaveTitle');
    const message = t('results.guestLeaveMsg');
    if (Platform.OS === 'web') {
      const ok =
        typeof window !== 'undefined' && typeof window.confirm === 'function'
          ? window.confirm(`${title}\n\n${message}`)
          : true;
      if (ok) leaveGame();
      return;
    }
    Alert.alert(title, message, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.leave'), style: 'destructive', onPress: leaveGame },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>
            {roundResults.isFinalRound
              ? t('results.finalTitle')
              : t('results.roundTitle', {
                  current: roundResults.roundNumber,
                  total: roundResults.totalRounds,
                })}
          </Text>
          <Text style={styles.headerSub}>
            {endedEarlyBeforeScoring
              ? t('results.endedEarly')
              : endedEarlyAfterRound
                ? t('results.endedEarlyAfter', {
                    current: roundResults.roundNumber,
                    total: roundResults.totalRounds,
                    letter: roundResults.letter,
                  })
                : `${t('common.letter')} ${roundResults.letter} · ${
                    roundResults.stopReason === 'stop' &&
                    roundResults.stoppedByName
                      ? t('results.stopBy', {
                          name: roundResults.stoppedByName,
                        })
                      : t('results.timeUp')
                  } · ${
                    roundResults.validatedBy === 'gemini'
                      ? t('results.aiReview')
                      : t('results.localReview')
                  }`}
          </Text>
        </View>
        <View style={styles.letterPill}>
          <Text style={styles.letterPillText}>{roundResults.letter}</Text>
        </View>
      </View>

      {isReconnecting && (
        <View style={styles.reconnectBar}>
          <ActivityIndicator size="small" color={colors.amberDark} />
          <Text style={styles.reconnectText}>{t('play.reconnecting')}</Text>
        </View>
      )}

      <View style={styles.contentWrap}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={(e) => {
            const y = e.nativeEvent.contentOffset.y;
            const threshold =
              leaderboardBottomYRef.current > 0
                ? leaderboardBottomYRef.current - 44
                : 220;
            const offscreen = y > threshold;
            if (offscreen !== isLeaderboardOffscreen) {
              setIsLeaderboardOffscreen(offscreen);
            }
          }}
        >
          {/* Final Winner Celebration */}
          {roundResults.isFinalRound && primaryWinner && (
            <View style={styles.winnerBanner}>
              <View style={styles.winnerAvatarsRow}>
                {winners.map((w) => (
                  <PlayerAvatar
                    key={w.playerId}
                    avatarId={w.avatarId}
                    bgId={w.avatarBg}
                    fallbackName={w.playerName}
                    size={isFirstPlaceTie ? 62 : 76}
                    ringColor={colors.trophyGold}
                    ringWidth={3}
                  />
                ))}
              </View>
              <View style={styles.winnerTrophyRow}>
                <Ionicons name="trophy" size={16} color={colors.trophyGold} />
                <Text style={styles.winnerEyebrow}>
                  {!isMultiplayer
                    ? t('results.matchDone')
                    : isFirstPlaceTie
                      ? t('results.firstPlaceTie')
                      : t('results.matchWinner')}
                </Text>
              </View>
              <Text style={styles.winnerName}>
                {isFirstPlaceTie
                  ? winners.map((w) => w.playerName).join(' · ')
                  : primaryWinner.playerName}
              </Text>
              <Text style={styles.winnerPoints}>
                {isFirstPlaceTie
                  ? t('results.ptsEach', { pts: primaryWinner.totalScore })
                  : `${t('results.ptsTotal', { pts: primaryWinner.totalScore })}${
                      primaryWinner.wonTiebreak
                        ? ` · ${t('results.stopTiebreak')}`
                        : ''
                    }`}
              </Text>

              {/* Share Podium Image CTA */}
              <Pressable
                onPress={() => void handleSharePodium()}
                disabled={sharingPodium}
                style={({ pressed }) => [
                  styles.sharePodiumBtn,
                  pressed && styles.sharePodiumBtnPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={t('results.sharePodium')}
              >
                {sharingPodium ? (
                  <ActivityIndicator size="small" color="#0B1633" />
                ) : (
                  <Ionicons name="share-social" size={16} color="#0B1633" />
                )}
                <Text style={styles.sharePodiumBtnText}>
                  {sharingPodium
                    ? t('results.sharingPodium')
                    : t('results.sharePodium')}
                </Text>
              </Pressable>
            </View>
          )}

          {/* Your Score Summary Card */}
          <View style={styles.scoreHero}>
            <View style={styles.scoreCol}>
              <Text style={styles.scoreLabel}>
                {t('results.roundPtsLabel')}
              </Text>
              <Text style={styles.scoreBig}>+{myRoundScore}</Text>
              {(myLeaderboardEntry?.hintPenalty ?? 0) > 0 && (
                <Text style={styles.hintPenaltyNote}>
                  💡 {myLeaderboardEntry?.hintsUsed} (−
                  {myLeaderboardEntry?.hintPenalty} {t('common.pts')})
                </Text>
              )}
            </View>
            <View style={styles.scoreDivider} />
            <View style={styles.scoreCol}>
              <Text style={styles.scoreLabel}>
                {t('results.totalPtsLabel')}
              </Text>
              <Text style={[styles.scoreBig, { color: colors.indigo }]}>
                {myTotalScore}
              </Text>
            </View>
          </View>

          {/* Leaderboard */}
          {(isMultiplayer || roundResults.isFinalRound) && (
            <View
              style={styles.card}
              onLayout={(e) => {
                leaderboardBottomYRef.current =
                  e.nativeEvent.layout.y + e.nativeEvent.layout.height;
              }}
            >
              <View style={styles.sectionHeader}>
                <Ionicons name="podium" size={18} color={colors.amber} />
                <Text style={styles.sectionTitle}>
                  {t('results.leaderboardTitle')}
                </Text>
              </View>
              {roundResults.leaderboard.map((entry, idx) => {
                const isMe = entry.playerId === playerId;
                const rank = entry.rank ?? idx + 1;
                const isRankTied = (rankCounts.get(rank) ?? 0) > 1;
                return (
                  <View
                    key={entry.playerId}
                    style={[styles.rankRow, isMe && styles.rankRowMe]}
                  >
                    <AnimatedRankOrReactionBadge
                      rank={rank}
                      reaction={activeReactions[entry.playerId]}
                    />
                    <PlayerAvatar
                      avatarId={entry.avatarId}
                      bgId={entry.avatarBg}
                      fallbackName={entry.playerName}
                      size={38}
                      ringWidth={2}
                    />
                    <View style={styles.rankInfo}>
                      <Text style={styles.rankName}>
                        {entry.playerName}
                        {isMe ? ` (${t('common.you')})` : ''}
                      </Text>
                      <Text style={styles.rankRoundGain}>
                        {t('results.thisRoundGain', { pts: entry.roundScore })}
                        {(entry.hintPenalty ?? 0) > 0
                          ? ` (💡 −${entry.hintPenalty} ${t('common.pts')})`
                          : ''}
                        {entry.wonTiebreak
                          ? ` · ${t('results.stopTiebreak')}`
                          : ''}
                        {!entry.wonTiebreak && isRankTied
                          ? ` · ${t('results.tie')}`
                          : ''}
                      </Text>
                    </View>
                    <Text style={styles.rankTotal}>
                      {entry.totalScore} {t('common.pts')}
                    </Text>
                  </View>
                );
              })}

              {/* Live Reaction Picker Bar */}
              <View style={styles.reactionBar}>
                <Text style={styles.reactionBarLabel}>
                  {t('results.reactLabel')}
                </Text>
                <View style={styles.reactionButtonsRow}>
                  {REACTION_OPTIONS.map((opt) => (
                    <Pressable
                      key={opt.id}
                      onPress={() => sendReaction(opt.id)}
                      style={({ pressed }) => [
                        styles.reactionBtn,
                        {
                          backgroundColor: opt.tintBg,
                          borderColor: opt.tintBorder,
                        },
                        pressed && styles.reactionBtnPressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={opt.label}
                    >
                      <Text style={styles.reactionBtnEmoji}>{opt.emoji}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </View>
          )}

          {/* Per-Category Breakdown */}
          {roundResults.categoryResults.length > 0 && (
            <View style={styles.card}>
              <View style={styles.sectionHeader}>
                <Ionicons
                  name="list-circle"
                  size={19}
                  color={colors.indigo}
                />
                <Text style={styles.sectionTitle}>
                  {t('results.breakdownTitle')}
                </Text>
              </View>

              <View style={styles.legendRow}>
                <View style={[styles.legendPill, styles.pts100Bg]}>
                  <Text style={[styles.legendText, styles.pts100Text]}>
                    {t('results.legendUnique')}
                  </Text>
                </View>
                <View style={[styles.legendPill, styles.pts50Bg]}>
                  <Text style={[styles.legendText, styles.pts50Text]}>
                    {t('results.legendDup')}
                  </Text>
                </View>
                <View style={[styles.legendPill, styles.pts0Bg]}>
                  <Text style={[styles.legendText, styles.pts0Text]}>
                    {t('results.legendZero')}
                  </Text>
                </View>
              </View>

              {roundResults.categoryResults.map((catRes) => {
                const myEntry =
                  catRes.entries.find((e) => e.playerId === playerId) ??
                  catRes.entries[0];

                return (
                  <View key={catRes.category} style={styles.catResultBlock}>
                    <View style={styles.catResultTop}>
                      <Text style={styles.catResultTitle}>
                        {catRes.category}
                      </Text>
                      {myEntry && (
                        <View
                          style={[
                            styles.ptsBadge,
                            myEntry.points === 100
                              ? styles.pts100Bg
                              : myEntry.points === 50
                                ? styles.pts50Bg
                                : myEntry.reason === 'invalid' ||
                                    myEntry.reason === 'wrong_letter'
                                  ? styles.ptsInvalidBg
                                  : styles.pts0Bg,
                          ]}
                        >
                          <Text
                            style={[
                              styles.ptsBadgeText,
                              myEntry.points === 100
                                ? styles.pts100Text
                                : myEntry.points === 50
                                  ? styles.pts50Text
                                  : myEntry.reason === 'invalid' ||
                                      myEntry.reason === 'wrong_letter'
                                    ? styles.ptsInvalidText
                                    : styles.pts0Text,
                            ]}
                          >
                            +{myEntry.points} {t('common.pts')}
                          </Text>
                        </View>
                      )}
                    </View>

                    {myEntry && (
                      <View style={styles.myWordRow}>
                        <Text
                          style={[
                            styles.myWordText,
                            !myEntry.word && styles.emptyWordText,
                            myEntry.reason === 'invalid' &&
                              styles.invalidWordText,
                          ]}
                        >
                          {myEntry.word || t('results.emptyDash')}
                        </Text>
                        <Text
                          style={[
                            styles.reasonText,
                            (myEntry.reason === 'invalid' ||
                              myEntry.reason === 'wrong_letter') &&
                              styles.ptsInvalidText,
                          ]}
                        >
                          {getReasonLabel(
                            myEntry.reason,
                            myEntry.matchedWith,
                            roundResults.letter,
                            myEntry.invalidDetail
                          )}
                        </Text>
                      </View>
                    )}

                    {/* Other players' / bots' words */}
                    {isMultiplayer && (
                      <View style={styles.othersList}>
                        {catRes.entries
                          .filter((e) => e.playerId !== playerId)
                          .map((other) => {
                            const debateKey = other.word.trim()
                              ? makeValidationKey(catRes.category, other.word)
                              : '';
                            const debateOutcome = debateKey
                              ? roundResults.debatedOutcomes?.[debateKey]
                              : undefined;
                            const canDebate =
                              debateEnabled &&
                              other.points > 0 &&
                              Boolean(other.word.trim()) &&
                              !debateOutcome &&
                              !isDebateVoting;

                            return (
                              <View
                                key={other.playerId}
                                style={styles.otherRow}
                              >
                                <Text style={styles.otherName}>
                                  {other.playerName}:
                                </Text>
                                <Text
                                  style={[
                                    styles.otherWord,
                                    !other.word && styles.emptyWordText,
                                    other.reason === 'invalid' &&
                                      styles.invalidWordText,
                                  ]}
                                  numberOfLines={1}
                                >
                                  {other.word || '—'}
                                </Text>

                                {canDebate && (
                                  <Pressable
                                    onPress={() =>
                                      startDebate(
                                        catRes.category,
                                        other.playerId
                                      )
                                    }
                                    style={({ pressed }) => [
                                      styles.debateBtn,
                                      pressed && styles.debateBtnPressed,
                                    ]}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${t('results.debateBtn')} ${other.word}`}
                                  >
                                    <Ionicons
                                      name="scale-outline"
                                      size={12}
                                      color={colors.amberDark}
                                    />
                                    <Text style={styles.debateBtnText}>
                                      {t('results.debateBtn')}
                                    </Text>
                                  </Pressable>
                                )}

                                {debateOutcome === 'approved' && (
                                  <View style={styles.debatedOkPill}>
                                    <Text style={styles.debatedOkText}>
                                      {t('results.debatedOk')}
                                    </Text>
                                  </View>
                                )}

                                <Text
                                  style={[
                                    styles.otherPts,
                                    other.points === 100
                                      ? styles.pts100Text
                                      : other.points === 50
                                        ? styles.pts50Text
                                        : other.reason === 'invalid'
                                          ? styles.ptsInvalidText
                                          : styles.pts0Text,
                                  ]}
                                >
                                  +{other.points}
                                </Text>
                              </View>
                            );
                          })}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>

        <FloatingReactionToasts
          reactions={recentReactions}
          visible={isLeaderboardOffscreen}
          topOffset={10}
          currentPlayerId={playerId}
        />
      </View>

      {/* Footer Actions */}
      {(!duoRail.isDuoRailActive || (!roundResults.isFinalRound && !isHost)) && (
        <View style={styles.footer}>
          {!roundResults.isFinalRound ? (
            isHost ? (
              <View style={styles.betweenRoundsActions}>
                <Pressable
                  onPress={nextRound}
                  disabled={isDebateVoting}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    pressed && styles.primaryBtnPressed,
                    isDebateVoting && styles.primaryBtnDisabled,
                  ]}
                >
                  <Text style={styles.primaryBtnText}>
                    {t('results.nextRound', {
                      next: roundResults.roundNumber + 1,
                      total: roundResults.totalRounds,
                    })}
                  </Text>
                  <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
                </Pressable>

                <Pressable
                  onPress={confirmFinishGame}
                  style={({ pressed }) => [
                    styles.finishEarlyBtn,
                    pressed && styles.finishEarlyBtnPressed,
                  ]}
                >
                  <Ionicons
                    name="flag-outline"
                    size={16}
                    color={colors.stopRed}
                  />
                  <Text style={styles.finishEarlyBtnText}>
                    {t('results.finishGame')}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.guestFooterRow}>
                <View style={[styles.guestWaitBar, styles.flexBtn]}>
                  <Text style={styles.guestWaitText}>
                    {t('results.guestWait', {
                      next: roundResults.roundNumber + 1,
                    })}
                  </Text>
                </View>
                {!duoRail.isDuoRailActive && (
                  <Pressable
                    onPress={confirmGuestLeave}
                    style={styles.guestLeaveBtn}
                    accessibilityLabel={t('common.leave')}
                  >
                    <Ionicons
                      name="exit-outline"
                      size={18}
                      color={colors.inkMuted}
                    />
                    <Text style={styles.guestLeaveText}>
                      {t('common.leave')}
                    </Text>
                  </Pressable>
                )}
              </View>
            )
          ) : (
            <View style={styles.finalActions}>
              {isHost && (
                <Pressable
                  onPress={playAgain}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    styles.flexBtn,
                    pressed && styles.primaryBtnPressed,
                  ]}
                >
                  <Ionicons name="refresh" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>
                    {t('results.playAgain')}
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={leaveGame}
                style={[styles.secondaryBtn, !isHost && styles.flexBtn]}
              >
                <Ionicons name="home-outline" size={18} color={colors.ink} />
                <Text style={styles.secondaryBtnText}>{t('common.home')}</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      {/* iPhone Duo side rail */}
      {duoRail.isDuoRailActive && (
        <DuoSideRail
          rail={duoRail}
          actions={(() => {
            const actions: DuoRailAction[] = [];
            if (!roundResults.isFinalRound) {
              if (isHost) {
                actions.push(
                  {
                    key: 'finish-early',
                    label: t('results.finishShort'),
                    icon: 'flag-outline',
                    onPress: confirmFinishGame,
                    variant: 'dangerOutline',
                    accessibilityLabel: t('results.finishGame'),
                  },
                  {
                    key: 'next-round',
                    label: t('results.nextShort'),
                    sublabel: `${roundResults.roundNumber + 1}/${roundResults.totalRounds}`,
                    icon: 'arrow-forward',
                    onPress: nextRound,
                    variant: 'primary',
                    accessibilityLabel: t('results.nextShort'),
                  }
                );
              } else {
                actions.push({
                  key: 'guest-leave',
                  label: t('common.leave'),
                  icon: 'exit-outline',
                  onPress: confirmGuestLeave,
                  variant: 'secondary',
                  accessibilityLabel: t('common.leave'),
                });
              }
            } else {
              actions.push({
                key: 'home',
                label: t('common.home'),
                icon: 'home-outline',
                onPress: leaveGame,
                variant: 'secondary',
                accessibilityLabel: t('common.home'),
              });
              if (isHost) {
                actions.push({
                  key: 'play-again',
                  label: t('results.playAgain'),
                  icon: 'refresh',
                  onPress: playAgain,
                  variant: 'primary',
                  accessibilityLabel: t('results.playAgain'),
                });
              }
            }
            return actions;
          })()}
        />
      )}

      <ConfettiCelebration
        active={celebrateFirstPlace}
        triggerKey={celebrationKey}
        intensity={roundResults.isFinalRound ? 'final' : 'round'}
      />

      <DebateModal
        debate={activeDebate}
        currentPlayerId={playerId}
        players={roundResults.leaderboard}
        onCastVote={castDebateVote}
        onRequestDefinition={requestDebateDefinition}
        onDismiss={dismissDebate}
      />

      {roundResults.isFinalRound && (
        <SharePodiumCard results={roundResults} cardRef={podiumCardRef} />
      )}
    </SafeAreaView>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    contentWrap: {
      flex: 1,
      position: 'relative',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.md,
      paddingHorizontal: SPACING.xl,
      paddingVertical: SPACING.base,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    headerTextWrap: {
      flex: 1,
    },
    headerTitle: {
      fontSize: FONT_SIZES.xl,
      fontWeight: FONT_WEIGHTS.black,
      color: colors.ink,
    },
    headerSub: {
      fontSize: FONT_SIZES.sm,
      color: colors.inkMuted,
      fontWeight: FONT_WEIGHTS.semibold,
      marginTop: 2,
    },
    letterPill: {
      width: 44,
      height: 44,
      borderRadius: RADII.lg,
      backgroundColor: colors.indigo,
      alignItems: 'center',
      justifyContent: 'center',
    },
    letterPillText: {
      fontSize: FONT_SIZES.h3,
      fontWeight: FONT_WEIGHTS.black,
      color: colors.white,
    },
    reconnectBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xs,
      backgroundColor: colors.amberSoft,
      paddingVertical: SPACING.xs + 1,
      paddingHorizontal: SPACING.base,
      borderBottomWidth: 1,
      borderBottomColor: colors.amberBorder,
    },
    reconnectText: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.amberDark,
    },
    scrollContent: {
      padding: SPACING.xl,
      gap: SPACING.lg,
      paddingBottom: SPACING.huge,
    },
    winnerBanner: {
      backgroundColor: '#0B1633',
      borderWidth: 1.5,
      borderColor: 'rgba(253, 224, 71, 0.35)',
      borderRadius: RADII.modal,
      padding: SPACING.xxl + 2,
      alignItems: 'center',
      gap: SPACING.xs,
    },
    winnerAvatarsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.md,
      marginBottom: SPACING.xs,
    },
    winnerTrophyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
    },
    winnerEyebrow: {
      color: colors.trophyGold,
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.extrabold,
      letterSpacing: LETTER_SPACING.wider,
    },
    winnerName: {
      color: colors.white,
      fontSize: FONT_SIZES.h1,
      fontWeight: FONT_WEIGHTS.black,
      textAlign: 'center',
    },
    winnerPoints: {
      color: colors.mintHighlight,
      fontSize: FONT_SIZES.lg,
      fontWeight: FONT_WEIGHTS.extrabold,
    },
    sharePodiumBtn: {
      marginTop: SPACING.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
      backgroundColor: colors.trophyGold,
      paddingHorizontal: SPACING.xl,
      paddingVertical: SPACING.sm + 1,
      borderRadius: RADII.pill,
    },
    sharePodiumBtnPressed: {
      opacity: 0.84,
      transform: [{ scale: 0.97 }],
    },
    sharePodiumBtnText: {
      color: '#0B1633',
      fontSize: FONT_SIZES.sm,
      fontWeight: FONT_WEIGHTS.black,
    },
    scoreHero: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderRadius: RADII.card,
      padding: SPACING.xl + 2,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    scoreCol: {
      flex: 1,
      alignItems: 'center',
      gap: SPACING.xxs,
    },
    scoreDivider: {
      width: 1,
      height: 44,
      backgroundColor: colors.border,
    },
    scoreLabel: {
      fontSize: FONT_SIZES.xxs,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.inkMuted,
      letterSpacing: LETTER_SPACING.normal,
      textAlign: 'center',
    },
    scoreBig: {
      fontSize: FONT_SIZES.hero,
      fontWeight: FONT_WEIGHTS.black,
      color: colors.emerald,
      fontVariant: ['tabular-nums'],
    },
    hintPenaltyNote: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.bold,
      color: colors.amberDark,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: RADII.card,
      padding: SPACING.xl,
      borderWidth: 1,
      borderColor: colors.border,
      gap: SPACING.md,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    sectionTitle: {
      fontSize: FONT_SIZES.lg,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.ink,
    },
    rankRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.base,
      padding: SPACING.md,
      borderRadius: RADII.lg,
      backgroundColor: colors.bg,
    },
    rankRowMe: {
      backgroundColor: colors.indigoSoft,
      borderWidth: 1,
      borderColor: colors.indigoBorder,
    },
    rankInfo: {
      flex: 1,
    },
    rankName: {
      fontSize: FONT_SIZES.body,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.ink,
    },
    rankRoundGain: {
      fontSize: FONT_SIZES.sm,
      color: colors.inkMuted,
      fontWeight: FONT_WEIGHTS.semibold,
    },
    rankTotal: {
      fontSize: FONT_SIZES.lg,
      fontWeight: FONT_WEIGHTS.black,
      color: colors.ink,
    },
    reactionBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
      marginTop: SPACING.xs,
      paddingTop: SPACING.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    reactionBarLabel: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.inkMuted,
      letterSpacing: LETTER_SPACING.wide,
      textTransform: 'uppercase',
    },
    reactionButtonsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs + 2,
    },
    reactionBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    reactionBtnPressed: {
      transform: [{ scale: 0.88 }],
      opacity: 0.85,
    },
    reactionBtnEmoji: {
      fontSize: 20,
      lineHeight: 23,
    },
    legendRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.xs,
    },
    legendPill: {
      paddingHorizontal: SPACING.md - 1,
      paddingVertical: SPACING.xxs,
      borderRadius: RADII.pill,
    },
    legendText: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.extrabold,
    },
    catResultBlock: {
      backgroundColor: colors.bg,
      borderRadius: RADII.xl,
      padding: SPACING.base,
      gap: SPACING.xs,
    },
    catResultTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    catResultTitle: {
      fontSize: FONT_SIZES.sm,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.inkMuted,
      textTransform: 'uppercase',
      letterSpacing: LETTER_SPACING.normal,
    },
    ptsBadge: {
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.xxs,
      borderRadius: RADII.pill,
    },
    ptsBadgeText: {
      fontSize: FONT_SIZES.sm,
      fontWeight: FONT_WEIGHTS.black,
    },
    pts100Bg: {
      backgroundColor: colors.emeraldSoft,
    },
    pts100Text: {
      color: colors.emeraldDark,
    },
    pts50Bg: {
      backgroundColor: colors.amberSoft,
    },
    pts50Text: {
      color: colors.amberDark,
    },
    pts0Bg: {
      backgroundColor: colors.surfaceAlt,
    },
    pts0Text: {
      color: colors.inkMuted,
    },
    ptsInvalidBg: {
      backgroundColor: colors.stopRedSoft,
    },
    ptsInvalidText: {
      color: colors.stopRedDark,
    },
    invalidWordText: {
      color: colors.stopRedDark,
      textDecorationLine: 'line-through',
    },
    myWordRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: SPACING.sm,
    },
    myWordText: {
      fontSize: FONT_SIZES.lg + 1,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.ink,
      flex: 1,
    },
    emptyWordText: {
      color: colors.slate,
      fontStyle: 'italic',
      fontWeight: FONT_WEIGHTS.regular,
    },
    reasonText: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.bold,
      color: colors.inkMuted,
    },
    othersList: {
      marginTop: SPACING.xxs,
      paddingTop: SPACING.xs,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: SPACING.xxs,
    },
    otherRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
    },
    otherName: {
      fontSize: FONT_SIZES.sm,
      fontWeight: FONT_WEIGHTS.bold,
      color: colors.inkMuted,
    },
    otherWord: {
      flex: 1,
      fontSize: FONT_SIZES.md,
      fontWeight: FONT_WEIGHTS.semibold,
      color: colors.ink,
    },
    otherPts: {
      fontSize: FONT_SIZES.sm,
      fontWeight: FONT_WEIGHTS.extrabold,
    },
    debateBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: colors.amberSoft,
      borderWidth: 1,
      borderColor: colors.amberBorder,
      borderRadius: RADII.pill,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 3,
    },
    debateBtnPressed: {
      opacity: 0.75,
      transform: [{ scale: 0.95 }],
    },
    debateBtnText: {
      fontSize: FONT_SIZES.xxs + 1,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.amberDark,
    },
    debatedOkPill: {
      backgroundColor: colors.emeraldSoft,
      borderRadius: RADII.pill,
      paddingHorizontal: SPACING.xs + 1,
      paddingVertical: 2,
    },
    debatedOkText: {
      fontSize: FONT_SIZES.xxs,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.emeraldDark,
    },
    footer: {
      paddingHorizontal: SPACING.xl,
      paddingTop: SPACING.md,
      paddingBottom: SPACING.lg,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.bg,
    },
    finalActions: {
      flexDirection: 'row',
      gap: SPACING.md,
    },
    betweenRoundsActions: {
      gap: SPACING.sm,
    },
    finishEarlyBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xs,
      backgroundColor: colors.surface,
      paddingVertical: SPACING.md,
      paddingHorizontal: SPACING.lg,
      borderRadius: RADII.xl,
      borderWidth: 1,
      borderColor: colors.border,
    },
    finishEarlyBtnPressed: {
      opacity: 0.75,
    },
    finishEarlyBtnText: {
      color: colors.stopRed,
      fontSize: FONT_SIZES.base,
      fontWeight: FONT_WEIGHTS.extrabold,
    },
    guestFooterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    guestLeaveBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xxs,
      backgroundColor: colors.surface,
      paddingVertical: SPACING.lg,
      paddingHorizontal: SPACING.base,
      borderRadius: RADII.xl,
      borderWidth: 1,
      borderColor: colors.border,
    },
    guestLeaveText: {
      color: colors.inkMuted,
      fontSize: FONT_SIZES.sm,
      fontWeight: FONT_WEIGHTS.extrabold,
    },
    flexBtn: {
      flex: 1,
    },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.sm,
      backgroundColor: colors.indigo,
      paddingVertical: SPACING.lg + 1,
      paddingHorizontal: SPACING.xl + 2,
      borderRadius: RADII.xl,
    },
    primaryBtnPressed: {
      opacity: 0.88,
    },
    primaryBtnDisabled: {
      opacity: 0.45,
    },
    primaryBtnText: {
      color: colors.white,
      fontSize: FONT_SIZES.body,
      fontWeight: FONT_WEIGHTS.black,
      letterSpacing: LETTER_SPACING.normal,
    },
    secondaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xs,
      backgroundColor: colors.surface,
      paddingVertical: SPACING.lg + 1,
      paddingHorizontal: SPACING.xl + 2,
      borderRadius: RADII.xl,
      borderWidth: 1,
      borderColor: colors.border,
    },
    secondaryBtnText: {
      color: colors.ink,
      fontSize: FONT_SIZES.body,
      fontWeight: FONT_WEIGHTS.extrabold,
    },
    guestWaitBar: {
      backgroundColor: colors.indigoSoft,
      paddingVertical: SPACING.lg,
      paddingHorizontal: SPACING.xl,
      borderRadius: RADII.xl,
      alignItems: 'center',
    },
    guestWaitText: {
      color: colors.indigo,
      fontSize: FONT_SIZES.base,
      fontWeight: FONT_WEIGHTS.bold,
      textAlign: 'center',
    },
  });
