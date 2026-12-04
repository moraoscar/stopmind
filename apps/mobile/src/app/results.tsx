import React, { useEffect, useRef, useState } from 'react';
import {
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
import { REACTION_OPTIONS } from '../constants/reactions';
import { useGame } from '../context/GameContext';
import { useIphoneDuoRail } from '../hooks/useIphoneDuoRail';
import {
  COLORS,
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

function getReasonLabel(
  reason: ScoreReason,
  matchedWith: string[],
  letter: string,
  invalidDetail?: string
): string {
  switch (reason) {
    case 'unique':
      return 'Palabra única';
    case 'duplicate':
      return matchedWith.length > 0
        ? `Repetida con ${matchedWith.join(', ')}`
        : 'Palabra repetida';
    case 'wrong_letter':
      return `No empieza con "${letter}"`;
    case 'invalid':
      return invalidDetail || 'Palabra no válida';
    case 'empty':
    default:
      return 'Sin respuesta';
  }
}

export default function ResultsScreen() {
  const {
    room,
    config,
    roundResults,
    playerId,
    isHost,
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

  const reviewTriggeredRef = useRef(false);
  const winAlertKeyRef = useRef<string | null>(null);
  const leaderboardBottomYRef = useRef(0);
  const [isLeaderboardOffscreen, setIsLeaderboardOffscreen] = useState(false);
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

  const myLeaderboardEntry =
    roundResults.leaderboard.find((e) => e.playerId === playerId) ??
    roundResults.leaderboard[0];

  const myRoundScore = myLeaderboardEntry?.roundScore ?? 0;
  const myTotalScore = myLeaderboardEntry?.totalScore ?? 0;
  const isMultiplayer = roundResults.leaderboard.length > 1;
  const isDebateVoting = activeDebate?.status === 'voting';
  const debateEnabled =
    (room?.config.debateEnabled ?? config.debateEnabled) !== false;

  // Compute Standard Competition Ranking counts so ties and skipped ranks display accurately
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

  const confirmFinishGame = () => {
    const title = '¿Finalizar partida?';
    const message =
      'Se cerrará la partida con los puntajes actuales para ver el podio final.';
    if (Platform.OS === 'web') {
      const ok =
        typeof window !== 'undefined' && typeof window.confirm === 'function'
          ? window.confirm(`${title}\n\n${message}`)
          : true;
      if (ok) finishGame();
      return;
    }
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Finalizar', style: 'destructive', onPress: finishGame },
    ]);
  };

  const confirmGuestLeave = () => {
    const title = '¿Salir de la partida?';
    const message = 'Saldrás de la sala y volverás a la pantalla de inicio.';
    if (Platform.OS === 'web') {
      const ok =
        typeof window !== 'undefined' && typeof window.confirm === 'function'
          ? window.confirm(`${title}\n\n${message}`)
          : true;
      if (ok) leaveGame();
      return;
    }
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: leaveGame },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>
            {roundResults.isFinalRound
              ? 'Resultados Finales'
              : `Fin de Ronda ${roundResults.roundNumber} de ${roundResults.totalRounds}`}
          </Text>
          <Text style={styles.headerSub}>
            {endedEarlyBeforeScoring
              ? 'Partida finalizada anticipadamente'
              : endedEarlyAfterRound
                ? `Finalizada tras ${roundResults.roundNumber} de ${roundResults.totalRounds} rondas · Letra ${roundResults.letter}`
                : `Letra ${roundResults.letter} · ${
                    roundResults.stopReason === 'stop' && roundResults.stoppedByName
                      ? `STOP por ${roundResults.stoppedByName}`
                      : 'Tiempo terminado'
                  }${
                    roundResults.validatedBy === 'gemini'
                      ? ' · ✨ Revisión IA'
                      : ' · Revisión local'
                  }`}
          </Text>
        </View>
        <View style={styles.letterPill}>
          <Text style={styles.letterPillText}>{roundResults.letter}</Text>
        </View>
      </View>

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
                  ringColor={COLORS.trophyGold}
                  ringWidth={3}
                />
              ))}
            </View>
            <View style={styles.winnerTrophyRow}>
              <Ionicons name="trophy" size={16} color={COLORS.trophyGold} />
              <Text style={styles.winnerEyebrow}>
                {!isMultiplayer
                  ? 'PARTIDA COMPLETADA'
                  : isFirstPlaceTie
                    ? 'EMPATE EN PRIMER LUGAR'
                    : 'GANADOR DE LA PARTIDA'}
              </Text>
            </View>
            <Text style={styles.winnerName}>
              {isFirstPlaceTie
                ? winners.map((w) => w.playerName).join(' · ')
                : primaryWinner.playerName}
            </Text>
            <Text style={styles.winnerPoints}>
              {isFirstPlaceTie
                ? `${primaryWinner.totalScore} puntos cada uno`
                : `${primaryWinner.totalScore} puntos${
                    primaryWinner.wonTiebreak ? ' · ⚡ Desempate STOP' : ''
                  }`}
            </Text>
          </View>
        )}

        {/* Your Score Summary Card */}
        <View style={styles.scoreHero}>
          <View style={styles.scoreCol}>
            <Text style={styles.scoreLabel}>PUNTOS EN ESTA RONDA</Text>
            <Text style={styles.scoreBig}>+{myRoundScore}</Text>
            {(myLeaderboardEntry?.hintPenalty ?? 0) > 0 && (
              <Text style={styles.hintPenaltyNote}>
                💡 {myLeaderboardEntry?.hintsUsed} ayuda
                {myLeaderboardEntry?.hintsUsed === 1 ? '' : 's'} (−
                {myLeaderboardEntry?.hintPenalty} pts)
              </Text>
            )}
          </View>
          <View style={styles.scoreDivider} />
          <View style={styles.scoreCol}>
            <Text style={styles.scoreLabel}>PUNTAJE TOTAL</Text>
            <Text style={[styles.scoreBig, { color: COLORS.indigo }]}>
              {myTotalScore}
            </Text>
          </View>
        </View>

        {/* Leaderboard (multiplayer or final summary) */}
        {(isMultiplayer || roundResults.isFinalRound) && (
          <View
            style={styles.card}
            onLayout={(e) => {
              leaderboardBottomYRef.current =
                e.nativeEvent.layout.y + e.nativeEvent.layout.height;
            }}
          >
            <View style={styles.sectionHeader}>
              <Ionicons name="podium" size={18} color={COLORS.amber} />
              <Text style={styles.sectionTitle}>Tabla de posiciones</Text>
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
                      {isMe ? ' (Tú)' : ''}
                    </Text>
                    <Text style={styles.rankRoundGain}>
                      +{entry.roundScore} pts esta ronda
                      {(entry.hintPenalty ?? 0) > 0
                        ? ` (💡 −${entry.hintPenalty} pts)`
                        : ''}
                      {entry.wonTiebreak ? ' · ⚡ Desempate STOP' : ''}
                      {!entry.wonTiebreak && isRankTied ? ' · Empate' : ''}
                    </Text>
                  </View>
                  <Text style={styles.rankTotal}>{entry.totalScore} pts</Text>
                </View>
              );
            })}

            {/* Live Reaction Picker Bar */}
            <View style={styles.reactionBar}>
              <Text style={styles.reactionBarLabel}>Reaccionar</Text>
              <View style={styles.reactionButtonsRow}>
                {REACTION_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.id}
                    onPress={() => sendReaction(opt.id)}
                    style={({ pressed }) => [
                      styles.reactionBtn,
                      { backgroundColor: opt.tintBg, borderColor: opt.tintBorder },
                      pressed && styles.reactionBtnPressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Enviar reacción ${opt.label}`}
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
              <Ionicons name="list-circle" size={19} color={COLORS.indigo} />
              <Text style={styles.sectionTitle}>Detalle por categoría</Text>
            </View>

            <View style={styles.legendRow}>
              <View style={[styles.legendPill, styles.pts100Bg]}>
                <Text style={[styles.legendText, styles.pts100Text]}>
                  100 única
                </Text>
              </View>
              <View style={[styles.legendPill, styles.pts50Bg]}>
                <Text style={[styles.legendText, styles.pts50Text]}>
                  50 repetida
                </Text>
              </View>
              <View style={[styles.legendPill, styles.pts0Bg]}>
                <Text style={[styles.legendText, styles.pts0Text]}>
                  0 vacía / inválida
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
                    <Text style={styles.catResultTitle}>{catRes.category}</Text>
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
                          +{myEntry.points} pts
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
                          myEntry.reason === 'invalid' && styles.invalidWordText,
                        ]}
                      >
                        {myEntry.word || '— (vacío)'}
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

                  {/* Other players' words in multiplayer */}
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
                            <View key={other.playerId} style={styles.otherRow}>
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
                                    startDebate(catRes.category, other.playerId)
                                  }
                                  style={({ pressed }) => [
                                    styles.debateBtn,
                                    pressed && styles.debateBtnPressed,
                                  ]}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Debatir ${other.word} de ${other.playerName} en ${catRes.category}`}
                                >
                                  <Ionicons
                                    name="scale-outline"
                                    size={12}
                                    color={COLORS.amberDark}
                                  />
                                  <Text style={styles.debateBtnText}>
                                    Debatir
                                  </Text>
                                </Pressable>
                              )}

                              {debateOutcome === 'approved' && (
                                <View style={styles.debatedOkPill}>
                                  <Text style={styles.debatedOkText}>
                                    ✓ Validada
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

        {/* Floating reactions pill below sticky header when scrolled past leaderboard */}
        <FloatingReactionToasts
          reactions={recentReactions}
          visible={isLeaderboardOffscreen}
          topOffset={10}
          currentPlayerId={playerId}
        />
      </View>

      {/* Footer Actions (moved to side rail on iPhone Duo) */}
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
                    SIGUIENTE RONDA ({roundResults.roundNumber + 1}/
                    {roundResults.totalRounds})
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
                  <Ionicons name="flag-outline" size={16} color={COLORS.stopRed} />
                  <Text style={styles.finishEarlyBtnText}>Finalizar partida</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.guestFooterRow}>
                <View style={[styles.guestWaitBar, styles.flexBtn]}>
                  <Text style={styles.guestWaitText}>
                    Esperando al anfitrión para la ronda{' '}
                    {roundResults.roundNumber + 1}…
                  </Text>
                </View>
                {!duoRail.isDuoRailActive && (
                  <Pressable
                    onPress={confirmGuestLeave}
                    style={styles.guestLeaveBtn}
                    accessibilityLabel="Salir de la partida"
                  >
                    <Ionicons name="exit-outline" size={18} color={COLORS.inkMuted} />
                    <Text style={styles.guestLeaveText}>Salir</Text>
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
                  <Text style={styles.primaryBtnText}>JUGAR DE NUEVO</Text>
                </Pressable>
              )}
              <Pressable
                onPress={leaveGame}
                style={[styles.secondaryBtn, !isHost && styles.flexBtn]}
              >
                <Ionicons name="home-outline" size={18} color={COLORS.ink} />
                <Text style={styles.secondaryBtnText}>Inicio</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      {/* iPhone Duo side rail: Siguiente ronda / Finalizar / Jugar de nuevo / Inicio */}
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
                    label: 'Finalizar',
                    icon: 'flag-outline',
                    onPress: confirmFinishGame,
                    variant: 'dangerOutline',
                    accessibilityLabel: 'Finalizar partida',
                  },
                  {
                    key: 'next-round',
                    label: 'Siguiente',
                    sublabel: `${roundResults.roundNumber + 1}/${roundResults.totalRounds}`,
                    icon: 'arrow-forward',
                    onPress: nextRound,
                    variant: 'primary',
                    accessibilityLabel: `Siguiente ronda ${roundResults.roundNumber + 1} de ${roundResults.totalRounds}`,
                  }
                );
              } else {
                actions.push({
                  key: 'guest-leave',
                  label: 'Salir',
                  icon: 'exit-outline',
                  onPress: confirmGuestLeave,
                  variant: 'secondary',
                  accessibilityLabel: 'Salir de la partida',
                });
              }
            } else {
              actions.push({
                key: 'home',
                label: 'Inicio',
                icon: 'home-outline',
                onPress: leaveGame,
                variant: 'secondary',
                accessibilityLabel: 'Volver al inicio',
              });
              if (isHost) {
                actions.push({
                  key: 'play-again',
                  label: 'Jugar',
                  sublabel: 'de nuevo',
                  icon: 'refresh',
                  onPress: playAgain,
                  variant: 'primary',
                  accessibilityLabel: 'Jugar de nuevo',
                });
              }
            }
            return actions;
          })()}
        />
      )}

      {/* Full-screen confetti celebration for 1st-place participant(s) each round */}
      <ConfettiCelebration
        active={celebrateFirstPlace}
        triggerKey={celebrationKey}
        intensity={roundResults.isFinalRound ? 'final' : 'round'}
      />

      {/* Blurred live word-debate voting modal */}
      <DebateModal
        debate={activeDebate}
        currentPlayerId={playerId}
        players={roundResults.leaderboard}
        onCastVote={castDebateVote}
        onRequestDefinition={requestDebateDefinition}
        onDismiss={dismissDebate}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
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
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: FONT_SIZES.xl,
    fontWeight: FONT_WEIGHTS.black,
    color: COLORS.ink,
  },
  headerSub: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.inkMuted,
    fontWeight: FONT_WEIGHTS.semibold,
    marginTop: 2,
  },
  letterPill: {
    width: 44,
    height: 44,
    borderRadius: RADII.lg,
    backgroundColor: COLORS.indigo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterPillText: {
    fontSize: FONT_SIZES.h3,
    fontWeight: FONT_WEIGHTS.black,
    color: COLORS.white,
  },
  scrollContent: {
    padding: SPACING.xl,
    gap: SPACING.lg,
    paddingBottom: SPACING.huge,
  },
  winnerBanner: {
    backgroundColor: COLORS.ink,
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
    color: COLORS.trophyGold,
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.extrabold,
    letterSpacing: LETTER_SPACING.wider,
  },
  winnerName: {
    color: COLORS.white,
    fontSize: FONT_SIZES.h1,
    fontWeight: FONT_WEIGHTS.black,
  },
  winnerPoints: {
    color: COLORS.mintHighlight,
    fontSize: FONT_SIZES.lg,
    fontWeight: FONT_WEIGHTS.extrabold,
  },
  scoreHero: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: SPACING.xl + 2,
    borderWidth: 1,
    borderColor: COLORS.border,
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
    backgroundColor: COLORS.border,
  },
  scoreLabel: {
    fontSize: FONT_SIZES.xxs,
    fontWeight: FONT_WEIGHTS.extrabold,
    color: COLORS.inkMuted,
    letterSpacing: LETTER_SPACING.normal,
  },
  scoreBig: {
    fontSize: FONT_SIZES.hero,
    fontWeight: FONT_WEIGHTS.black,
    color: COLORS.emerald,
    fontVariant: ['tabular-nums'],
  },
  hintPenaltyNote: {
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.bold,
    color: COLORS.amberDark,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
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
    color: COLORS.ink,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.base,
    padding: SPACING.md,
    borderRadius: RADII.lg,
    backgroundColor: COLORS.bg,
  },
  rankRowMe: {
    backgroundColor: COLORS.indigoSoft,
    borderWidth: 1,
    borderColor: COLORS.indigoBorder,
  },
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
  rankInfo: {
    flex: 1,
  },
  rankName: {
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.extrabold,
    color: COLORS.ink,
  },
  rankRoundGain: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.inkMuted,
    fontWeight: FONT_WEIGHTS.semibold,
  },
  rankTotal: {
    fontSize: FONT_SIZES.lg,
    fontWeight: FONT_WEIGHTS.black,
    color: COLORS.ink,
  },
  reactionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  reactionBarLabel: {
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.extrabold,
    color: COLORS.inkMuted,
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
    backgroundColor: COLORS.bg,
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
    color: COLORS.inkMuted,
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
    backgroundColor: COLORS.emeraldSoft,
  },
  pts100Text: {
    color: COLORS.emeraldDark,
  },
  pts50Bg: {
    backgroundColor: COLORS.amberSoft,
  },
  pts50Text: {
    color: COLORS.amberDark,
  },
  pts0Bg: {
    backgroundColor: COLORS.surfaceAlt,
  },
  pts0Text: {
    color: COLORS.inkMuted,
  },
  ptsInvalidBg: {
    backgroundColor: COLORS.stopRedSoft,
  },
  ptsInvalidText: {
    color: COLORS.stopRedDark,
  },
  invalidWordText: {
    color: COLORS.stopRedDark,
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
    color: COLORS.ink,
    flex: 1,
  },
  emptyWordText: {
    color: COLORS.slate,
    fontStyle: 'italic',
    fontWeight: FONT_WEIGHTS.regular,
  },
  reasonText: {
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.bold,
    color: COLORS.inkMuted,
  },
  othersList: {
    marginTop: SPACING.xxs,
    paddingTop: SPACING.xs,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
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
    color: COLORS.inkMuted,
  },
  otherWord: {
    flex: 1,
    fontSize: FONT_SIZES.md,
    fontWeight: FONT_WEIGHTS.semibold,
    color: COLORS.ink,
  },
  otherPts: {
    fontSize: FONT_SIZES.sm,
    fontWeight: FONT_WEIGHTS.extrabold,
  },
  debateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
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
    color: COLORS.amberDark,
  },
  debatedOkPill: {
    backgroundColor: COLORS.emeraldSoft,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.xs + 1,
    paddingVertical: 2,
  },
  debatedOkText: {
    fontSize: FONT_SIZES.xxs,
    fontWeight: FONT_WEIGHTS.extrabold,
    color: COLORS.emeraldDark,
  },
  footer: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.lg,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.bg,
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
    backgroundColor: COLORS.surface,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  finishEarlyBtnPressed: {
    opacity: 0.75,
  },
  finishEarlyBtnText: {
    color: COLORS.stopRed,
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
    backgroundColor: COLORS.surface,
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.base,
    borderRadius: RADII.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  guestLeaveText: {
    color: COLORS.inkMuted,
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
    backgroundColor: COLORS.indigo,
    paddingVertical: SPACING.lg + 1,
    paddingHorizontal: SPACING.xl + 2,
    borderRadius: RADII.xl,
  },
  primaryBtnPressed: {
    backgroundColor: COLORS.indigoDark,
  },
  primaryBtnDisabled: {
    opacity: 0.45,
  },
  primaryBtnText: {
    color: COLORS.white,
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.black,
    letterSpacing: LETTER_SPACING.normal,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    backgroundColor: COLORS.surface,
    paddingVertical: SPACING.lg + 1,
    paddingHorizontal: SPACING.xl + 2,
    borderRadius: RADII.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  secondaryBtnText: {
    color: COLORS.ink,
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.extrabold,
  },
  guestWaitBar: {
    backgroundColor: COLORS.indigoSoft,
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.xl,
    borderRadius: RADII.xl,
    alignItems: 'center',
  },
  guestWaitText: {
    color: COLORS.indigo,
    fontSize: FONT_SIZES.base,
    fontWeight: FONT_WEIGHTS.bold,
    textAlign: 'center',
  },
});
