import React, { useEffect, useState } from 'react';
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
import { PlayerAvatar } from './PlayerAvatar';
import {
  COLORS,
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
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Live countdown tick while voting is open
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

  // Auto-dismiss shortly after verdict so players smoothly see the updated scores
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
  const validPct = totalVotes > 0 ? Math.round((validVotes / totalVoters) * 100) : 0;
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
        {/* Frosted blur over the results screen */}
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
              {/* Top status badge + countdown */}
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
                        ? COLORS.emeraldDark
                        : isRejected
                          ? COLORS.stopRedDark
                          : COLORS.amberDark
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
                      ? 'PALABRA ACEPTADA'
                      : isRejected
                        ? 'PALABRA RECHAZADA'
                        : 'DEBATE EN CURSO'}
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
                        secondsLeft <= 10 ? COLORS.stopRedDark : COLORS.inkMuted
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

              {/* Who challenged whom */}
              <Text style={styles.challengeLine}>
                <Text style={styles.challengeBold}>
                  {debate.initiatedByName}
                </Text>{' '}
                puso a votación la palabra de{' '}
                <Text style={styles.challengeBold}>
                  {debate.targetPlayerName}
                </Text>
              </Text>

              {/* Word & Category Spotlight */}
              <View style={styles.wordBox}>
                <View style={styles.catRow}>
                  <Text style={styles.catLabel}>{debate.category}</Text>
                  <View style={styles.letterMini}>
                    <Text style={styles.letterMiniText}>
                      Letra {debate.letter}
                    </Text>
                  </View>
                </View>
                <Text style={styles.wordHero}>“{debate.word}”</Text>
                {multipleAffected && (
                  <View style={styles.sharedNotice}>
                    <Ionicons
                      name="people-outline"
                      size={14}
                      color={COLORS.amberDark}
                    />
                    <Text style={styles.sharedNoticeText}>
                      También la escribieron:{' '}
                      {debate.affectedPlayerNames.join(', ')}. Si se rechaza,
                      todos pasan a 0 pts.
                    </Text>
                  </View>
                )}
              </View>

              {/* AI Definition Help (ONLY shown when AI validation is active!) */}
              {debate.canUseAiDefinition && (
                <View style={styles.aiSection}>
                  {debate.definition ? (
                    <View style={styles.definitionCard}>
                      <View style={styles.definitionHeader}>
                        <Ionicons
                          name="sparkles"
                          size={14}
                          color={COLORS.indigo}
                        />
                        <Text style={styles.definitionLabel}>
                          Definición (IA)
                        </Text>
                      </View>
                      <Text style={styles.definitionText}>
                        {debate.definition}
                      </Text>
                    </View>
                  ) : debate.definitionLoading ? (
                    <View style={styles.aiLoadingRow}>
                      <ActivityIndicator size="small" color={COLORS.indigo} />
                      <Text style={styles.aiLoadingText}>
                        Buscando definición de “{debate.word}”…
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
                          accessibilityLabel={`Buscar definición de ${debate.word}`}
                        >
                          <Ionicons
                            name="book-outline"
                            size={17}
                            color={COLORS.indigo}
                          />
                          <View style={styles.aiHelpTextCol}>
                            <Text style={styles.aiHelpBtnTitle}>
                              Ayuda: buscar definición (IA)
                            </Text>
                            <Text style={styles.aiHelpBtnSub}>
                              Visible para todos en la sala
                            </Text>
                          </View>
                          <Ionicons
                            name="sparkles"
                            size={16}
                            color={COLORS.indigo}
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

              {/* Voting Question & Action Buttons OR Verdict */}
              {isVoting ? (
                <View style={styles.voteSection}>
                  <Text style={styles.voteQuestion}>
                    ¿Es válida en “{debate.category}”?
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
                        accessibilityLabel="Votar que sí es válida"
                      >
                        <Ionicons
                          name="checkmark-circle"
                          size={20}
                          color={COLORS.white}
                        />
                        <Text style={styles.voteBtnText}>Sí, es válida</Text>
                      </Pressable>

                      <Pressable
                        onPress={() => onCastVote(debate.id, 'invalid')}
                        style={({ pressed }) => [
                          styles.voteBtn,
                          styles.voteBtnInvalid,
                          pressed && styles.voteBtnPressed,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel="Votar que no es válida"
                      >
                        <Ionicons
                          name="close-circle"
                          size={20}
                          color={COLORS.white}
                        />
                        <Text style={styles.voteBtnText}>No es válida</Text>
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
                            ? COLORS.emeraldDark
                            : myVote === 'invalid'
                              ? COLORS.stopRedDark
                              : isMyDebatedWord && !isEligibleVoter
                                ? COLORS.amberDark
                                : COLORS.indigo
                        }
                      />
                      <Text style={styles.votedNoticeText}>
                        {myVote === 'valid'
                          ? 'Votaste: Sí, es válida · Esperando al resto…'
                          : myVote === 'invalid'
                            ? 'Votaste: No es válida · Esperando al resto…'
                            : isMyDebatedWord && !isEligibleVoter
                              ? 'No puedes votar porque es tu palabra · Esperando al resto…'
                              : 'Esperando votación de la sala…'}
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
                      ? 'La palabra se mantiene válida'
                      : 'La palabra pasa a 0 puntos'}
                  </Text>
                  <Text style={styles.verdictSub}>
                    {isApproved
                      ? 'El puntaje de la ronda queda tal cual.'
                      : multipleAffected
                        ? `Se descontaron los puntos a ${debate.affectedPlayerNames.join(', ')}.`
                        : `Se descontaron los puntos a ${debate.targetPlayerName}.`}
                  </Text>
                </View>
              )}

              {/* Live Vote Tally & Voter Chips */}
              <View style={styles.tallyCard}>
                <View style={styles.tallyHeader}>
                  <Text style={styles.tallyTitle}>
                    Votos ({totalVotes}/{totalVoters})
                  </Text>
                  <Text style={styles.tallyNumbers}>
                    <Text style={styles.tallyValidNum}>
                      ✓ {validVotes} válida{validVotes === 1 ? '' : 's'}
                    </Text>
                    {'  ·  '}
                    <Text style={styles.tallyInvalidNum}>
                      ✕ {invalidVotes} inválida{invalidVotes === 1 ? '' : 's'}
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
                    const voterName = p?.playerName ?? 'Jugador';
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
                          {voterId === currentPlayerId ? 'Tú' : voterName}
                        </Text>
                        <Text
                          style={[
                            styles.voterChipState,
                            !isVoting && vote === 'valid' && styles.tallyValidNum,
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
                  <Text style={styles.tieRuleNote}>
                    Se necesita mayoría de “No es válida” para anularla (empate
                    mantiene la palabra).
                  </Text>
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
                  <Text style={styles.closeBtnText}>Volver a resultados</Text>
                </Pressable>
              )}
            </ScrollView>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
    backgroundColor: 'rgba(15, 23, 42, 0.36)',
  },
  centerWrap: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '88%',
    paddingHorizontal: SPACING.xl,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.modal,
    borderWidth: 1,
    borderColor: COLORS.border,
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
    backgroundColor: COLORS.amberSoft,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xxs + 1,
    borderRadius: RADII.pill,
  },
  eyebrowApproved: {
    backgroundColor: COLORS.emeraldSoft,
  },
  eyebrowRejected: {
    backgroundColor: COLORS.stopRedSoft,
  },
  eyebrowText: {
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.black,
    color: COLORS.amberDark,
    letterSpacing: LETTER_SPACING.wide,
  },
  eyebrowApprovedText: {
    color: COLORS.emeraldDark,
  },
  eyebrowRejectedText: {
    color: COLORS.stopRedDark,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceAlt,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xxs + 1,
    borderRadius: RADII.pill,
  },
  timerPillUrgent: {
    backgroundColor: COLORS.stopRedSoft,
  },
  timerText: {
    fontSize: FONT_SIZES.sm,
    fontWeight: FONT_WEIGHTS.extrabold,
    color: COLORS.inkMuted,
  },
  timerTextUrgent: {
    color: COLORS.stopRedDark,
  },
  challengeLine: {
    fontSize: FONT_SIZES.base,
    color: COLORS.inkMuted,
    lineHeight: 20,
  },
  challengeBold: {
    color: COLORS.ink,
    fontWeight: FONT_WEIGHTS.extrabold,
  },
  wordBox: {
    backgroundColor: COLORS.bg,
    borderRadius: RADII.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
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
    color: COLORS.indigo,
    textTransform: 'uppercase',
    letterSpacing: LETTER_SPACING.wide,
  },
  letterMini: {
    backgroundColor: COLORS.indigoSoft,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADII.pill,
  },
  letterMiniText: {
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.extrabold,
    color: COLORS.indigoDark,
  },
  wordHero: {
    fontSize: FONT_SIZES.h1,
    fontWeight: FONT_WEIGHTS.black,
    color: COLORS.ink,
    textAlign: 'center',
  },
  sharedNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.xs,
    backgroundColor: COLORS.amberSoft,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 1,
    marginTop: SPACING.xxs,
  },
  sharedNoticeText: {
    flex: 1,
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.semibold,
    color: COLORS.amberText,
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
    backgroundColor: COLORS.indigoSoft,
    borderWidth: 1,
    borderColor: COLORS.indigoBorder,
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
    color: COLORS.indigoDark,
  },
  aiHelpBtnSub: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.indigo,
    fontWeight: FONT_WEIGHTS.semibold,
  },
  aiLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.indigoSoft,
    borderRadius: RADII.lg,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.base,
  },
  aiLoadingText: {
    fontSize: FONT_SIZES.sm,
    fontWeight: FONT_WEIGHTS.bold,
    color: COLORS.indigoDark,
  },
  definitionCard: {
    backgroundColor: COLORS.indigoSoft,
    borderWidth: 1,
    borderColor: COLORS.indigoBorder,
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
    color: COLORS.indigo,
    textTransform: 'uppercase',
    letterSpacing: LETTER_SPACING.normal,
  },
  definitionText: {
    fontSize: FONT_SIZES.md,
    color: COLORS.ink,
    lineHeight: 19,
    fontWeight: FONT_WEIGHTS.regular,
  },
  aiErrorText: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.amberDark,
    textAlign: 'center',
    fontWeight: FONT_WEIGHTS.semibold,
  },
  voteSection: {
    gap: SPACING.sm,
  },
  voteQuestion: {
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.extrabold,
    color: COLORS.ink,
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
    backgroundColor: COLORS.emerald,
  },
  voteBtnInvalid: {
    backgroundColor: COLORS.stopRed,
  },
  voteBtnPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  voteBtnText: {
    color: COLORS.white,
    fontSize: FONT_SIZES.base,
    fontWeight: FONT_WEIGHTS.black,
  },
  votedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADII.lg,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.base,
  },
  votedNoticeText: {
    fontSize: FONT_SIZES.sm,
    fontWeight: FONT_WEIGHTS.bold,
    color: COLORS.ink,
  },
  verdictBox: {
    borderRadius: RADII.xl,
    padding: SPACING.base,
    alignItems: 'center',
    gap: 2,
  },
  verdictApprovedBox: {
    backgroundColor: COLORS.emeraldSoft,
    borderWidth: 1,
    borderColor: COLORS.emeraldBorder,
  },
  verdictRejectedBox: {
    backgroundColor: COLORS.stopRedSoft,
    borderWidth: 1,
    borderColor: COLORS.stopRed,
  },
  verdictTitle: {
    fontSize: FONT_SIZES.lg,
    fontWeight: FONT_WEIGHTS.black,
    textAlign: 'center',
  },
  verdictApprovedTitle: {
    color: COLORS.emeraldDark,
  },
  verdictRejectedTitle: {
    color: COLORS.stopRedDark,
  },
  verdictSub: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.ink,
    fontWeight: FONT_WEIGHTS.semibold,
    textAlign: 'center',
  },
  tallyCard: {
    backgroundColor: COLORS.bg,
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
    color: COLORS.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: LETTER_SPACING.normal,
  },
  tallyNumbers: {
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.extrabold,
    color: COLORS.inkMuted,
  },
  tallyValidNum: {
    color: COLORS.emeraldDark,
  },
  tallyInvalidNum: {
    color: COLORS.stopRedDark,
  },
  barTrack: {
    height: 8,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceAlt,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  barFillValid: {
    height: '100%',
    backgroundColor: COLORS.emerald,
  },
  barFillInvalid: {
    height: '100%',
    backgroundColor: COLORS.stopRed,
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
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    paddingLeft: 4,
    paddingRight: 8,
    paddingVertical: 3,
    maxWidth: 140,
  },
  voterChipVoted: {
    borderColor: COLORS.indigoBorder,
    backgroundColor: COLORS.indigoSoft,
  },
  voterChipName: {
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.bold,
    color: COLORS.ink,
    flexShrink: 1,
  },
  voterChipState: {
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.black,
    color: COLORS.inkMuted,
  },
  tieRuleNote: {
    fontSize: FONT_SIZES.xxs + 1,
    color: COLORS.inkMuted,
    textAlign: 'center',
    lineHeight: 15,
  },
  closeBtn: {
    backgroundColor: COLORS.indigo,
    paddingVertical: SPACING.md + 2,
    borderRadius: RADII.xl,
    alignItems: 'center',
  },
  closeBtnPressed: {
    backgroundColor: COLORS.indigoDark,
  },
  closeBtnText: {
    color: COLORS.white,
    fontSize: FONT_SIZES.base,
    fontWeight: FONT_WEIGHTS.black,
  },
});
