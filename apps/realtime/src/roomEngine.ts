import {
  ApiDefineWordResponse,
  ApiValidateRoundResponse,
  AppLanguage,
  applyDebateRejectionToResults,
  areWordsSimilar,
  buildRankedLeaderboard,
  collectWordsForAiValidation,
  DEFAULT_CONFIG,
  GameConfig,
  isDebateVoteChoice,
  isReactionId,
  KpiEventName,
  LetterDeck,
  makeValidationKey,
  PlayerReactionEvent,
  resolveDebateOutcome,
  RoomPhase,
  RoomSnapshot,
  RoundResults,
  sanitizeConfig,
  scoreRoundLocal,
  WordDebateState,
} from '@stopmind/shared';

export const MAX_PLAYERS_PER_ROOM = 16;
export const MAX_MESSAGE_BYTES = 16 * 1024;
export const DEBATE_DURATION_MS = 45_000;
export const RECONNECT_GRACE_MS = 60_000;
const ROOM_CODE_REGEX = /^[A-Z0-9]{4,6}$/;
const AVATAR_ID_REGEX = /^[a-z0-9_]{2,24}$/;
const RECONNECT_TOKEN_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

export function sanitizeReconnectToken(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.trim();
  return RECONNECT_TOKEN_REGEX.test(cleaned) ? cleaned : undefined;
}

export function isValidRoomCode(code: string): boolean {
  return ROOM_CODE_REGEX.test(code);
}

export function sanitizeAvatarId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().toLowerCase();
  return AVATAR_ID_REGEX.test(cleaned) ? cleaned : undefined;
}

const AVATAR_BG_REGEX = /^[a-z0-9_]{2,16}$/;

export function sanitizeAvatarBg(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().toLowerCase();
  return AVATAR_BG_REGEX.test(cleaned) ? cleaned : undefined;
}

export function sanitizePlayerName(raw: unknown, fallback = 'Jugador'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 22);
  return cleaned || fallback;
}

export interface RoomTransport {
  sendTo(clientId: string, payload: Record<string, unknown>): void;
  broadcast(payload: Record<string, unknown>): void;
  scheduleTimer(key: string, delayMs: number, fn: () => void): void;
  clearTimer(key: string): void;
  validateWords?: (
    items: { key: string; category: string; word: string; letter: string }[],
    lang?: AppLanguage
  ) => Promise<{
    verdicts: Map<string, { valid: boolean; reason?: string }>;
    usedAi: boolean;
  }>;
  defineWord?: (params: {
    category: string;
    word: string;
    lang?: AppLanguage;
  }) => Promise<{ definition: string; exists: boolean } | null>;
  trackKpiEvent?: (event: KpiEventName) => void;
}

interface InternalPlayer {
  id: string;
  name: string;
  avatarId?: string;
  avatarBg?: string;
  totalScore: number;
  filledCount: number;
  connected: boolean;
  reconnectToken?: string;
}

/**
 * Authoritative online room controller shared between Cloudflare Durable Objects
 * and unit tests. Speaks the exact same WebSocket JSON protocol as EmbeddedHostEngine.
 */
export class OnlineRoomEngine {
  readonly roomCode: string;
  private readonly transport: RoomTransport;

  private created = false;
  private hostId: string | null = null;
  private phase: RoomPhase = 'lobby';
  private config: GameConfig = { ...DEFAULT_CONFIG };
  private players = new Map<string, InternalPlayer>();
  private socketToPlayerId = new Map<string, string>();
  private playerIdToSocket = new Map<string, string>();
  private lastReactionAt = new Map<string, number>();

  private currentRound = 0;
  private currentLetter = '';
  private letterDeck = new LetterDeck();
  private roundEndsAt: number | null = null;

  private roundAnswers: Record<string, Record<string, string>> = {};
  private roundHintsUsed: Record<string, number> = {};
  private submittedPlayers = new Set<string>();
  private stopTriggered = false;
  private finalizing = false;
  private stopReason: 'stop' | 'timeout' | null = null;
  private stoppedByName: string | null = null;
  private stoppedByPlayerId: string | null = null;
  private lastRoundResults: RoundResults | null = null;
  private activeDebate: WordDebateState | null = null;
  private debatedKeys = new Set<string>();

  constructor(roomCode: string, transport: RoomTransport) {
    this.roomCode = roomCode.trim().toUpperCase();
    this.transport = transport;
  }

  get playerCount(): number {
    return this.players.size;
  }

  handleMessage(clientId: string, rawText: string): void {
    if (rawText.length > MAX_MESSAGE_BYTES) {
      this.transport.sendTo(clientId, {
        type: 'error',
        message: 'Mensaje demasiado grande.',
      });
      return;
    }

    let msg: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return;
      }
      msg = parsed as Record<string, unknown>;
    } catch {
      return;
    }

    const playerId = this.socketToPlayerId.get(clientId) ?? clientId;

    switch (msg.type) {
      case 'create_room':
        this.handleCreateRoom(clientId, msg);
        break;
      case 'join_room':
        this.handleJoinRoom(clientId, msg);
        break;
      case 'rejoin_room':
        this.handleRejoinRoom(clientId, msg);
        break;
      case 'update_config':
        this.handleUpdateConfig(playerId, msg);
        break;
      case 'start_game':
        this.handleStartGame(playerId, msg);
        break;
      case 'sync_draft':
        this.handleDraft(playerId, msg);
        break;
      case 'press_stop':
        this.handlePressStop(playerId, msg);
        break;
      case 'submit_answers':
        this.handleSubmitAnswers(playerId, msg);
        break;
      case 'next_round':
        this.handleNextRound(playerId);
        break;
      case 'finish_game':
        this.handleFinishGame(playerId);
        break;
      case 'play_again':
        this.handlePlayAgain(playerId);
        break;
      case 'send_reaction':
        this.handleSendReaction(playerId, msg);
        break;
      case 'start_debate':
        this.handleStartDebate(playerId, msg);
        break;
      case 'cast_debate_vote':
        this.handleCastDebateVote(playerId, msg);
        break;
      case 'request_debate_definition':
        void this.handleRequestDebateDefinition(playerId, msg);
        break;
      case 'leave_room':
        this.removePlayerImmediately(playerId);
        break;
      default:
        break;
    }
  }

  handleDisconnect(clientId: string): void {
    const playerId = this.socketToPlayerId.get(clientId) ?? clientId;
    this.socketToPlayerId.delete(clientId);

    const player = this.players.get(playerId);
    if (!player) return;

    // Ignore stale close if a newer socket has already reclaimed this player
    const activeSocket = this.playerIdToSocket.get(playerId);
    if (activeSocket && activeSocket !== clientId) return;
    this.playerIdToSocket.delete(playerId);

    // Players without a reconnectToken (legacy clients) are removed immediately
    if (!player.reconnectToken) {
      this.removePlayerImmediately(playerId);
      return;
    }

    // Hold slot for 60s grace window so the player can seamlessly auto-reconnect
    player.connected = false;
    this.emitRoomState();

    const connectedCount = this.getConnectedPlayerCount();
    if (
      this.phase === 'scoring' &&
      !this.finalizing &&
      connectedCount > 0 &&
      this.submittedPlayers.size >= connectedCount
    ) {
      void this.finalizeRound();
    }

    this.transport.scheduleTimer(`grace:${playerId}`, RECONNECT_GRACE_MS, () => {
      const current = this.players.get(playerId);
      if (current && !current.connected) {
        this.removePlayerImmediately(playerId);
      }
    });
  }

  private getConnectedPlayerCount(): number {
    let count = 0;
    for (const p of this.players.values()) {
      if (p.connected) count += 1;
    }
    return count;
  }

  private removePlayerImmediately(playerId: string): void {
    this.transport.clearTimer(`grace:${playerId}`);
    const activeSocket = this.playerIdToSocket.get(playerId);
    if (activeSocket) {
      this.socketToPlayerId.delete(activeSocket);
      this.playerIdToSocket.delete(playerId);
    }

    if (!this.players.has(playerId)) return;
    this.players.delete(playerId);
    this.submittedPlayers.delete(playerId);

    if (this.players.size === 0) {
      this.resetRoom();
      return;
    }

    if (this.hostId === playerId) {
      const nextConnected = [...this.players.values()].find((p) => p.connected);
      const nextHost = nextConnected?.id ?? this.players.keys().next().value;
      this.hostId = nextHost ?? null;
    }

    this.emitRoomState();

    if (this.activeDebate && this.activeDebate.status === 'voting') {
      this.activeDebate.eligibleVoterIds =
        this.activeDebate.eligibleVoterIds.filter((id) => id !== playerId);
      delete this.activeDebate.votes[playerId];
      if (this.activeDebate.eligibleVoterIds.length === 0) {
        this.clearActiveDebate(true);
      } else if (
        this.activeDebate.eligibleVoterIds.every((id) =>
          Boolean(this.activeDebate?.votes[id])
        )
      ) {
        this.resolveActiveDebate();
      } else {
        this.emitDebateState();
      }
    }

    const connectedCount = this.getConnectedPlayerCount();
    if (
      this.phase === 'scoring' &&
      !this.finalizing &&
      (this.submittedPlayers.size >= this.players.size ||
        (connectedCount > 0 && this.submittedPlayers.size >= connectedCount))
    ) {
      void this.finalizeRound();
    }
  }

  private resetRoom(): void {
    this.transport.clearTimer('round');
    this.transport.clearTimer('finalize');
    this.transport.clearTimer('debate');
    for (const pid of this.players.keys()) {
      this.transport.clearTimer(`grace:${pid}`);
    }
    this.created = false;
    this.hostId = null;
    this.phase = 'lobby';
    this.currentRound = 0;
    this.currentLetter = '';
    this.roundEndsAt = null;
    this.roundAnswers = {};
    this.roundHintsUsed = {};
    this.submittedPlayers.clear();
    this.stopTriggered = false;
    this.finalizing = false;
    this.stopReason = null;
    this.stoppedByName = null;
    this.stoppedByPlayerId = null;
    this.lastRoundResults = null;
    this.activeDebate = null;
    this.debatedKeys.clear();
    this.socketToPlayerId.clear();
    this.playerIdToSocket.clear();
    this.lastReactionAt.clear();
  }

  private handleCreateRoom(clientId: string, msg: Record<string, unknown>): void {
    if (this.created && this.players.size > 0 && this.hostId !== clientId) {
      this.transport.sendTo(clientId, {
        type: 'error',
        message: 'Esa sala ya está en uso. Intenta crear otra.',
      });
      return;
    }

    const name = sanitizePlayerName(msg.playerName, 'Anfitrión');
    const avatarId = sanitizeAvatarId(msg.avatarId);
    const avatarBg = sanitizeAvatarBg(msg.avatarBg);
    const reconnectToken = sanitizeReconnectToken(msg.reconnectToken);
    if (msg.config && typeof msg.config === 'object') {
      this.config = sanitizeConfig(msg.config as Partial<GameConfig>);
    }

    const isNewRoom = !this.created;
    this.created = true;
    this.hostId = clientId;
    this.phase = 'lobby';
    this.players.set(clientId, {
      id: clientId,
      name,
      avatarId,
      avatarBg,
      totalScore: 0,
      filledCount: 0,
      connected: true,
      reconnectToken,
    });
    this.socketToPlayerId.set(clientId, clientId);
    this.playerIdToSocket.set(clientId, clientId);

    if (isNewRoom) {
      this.transport.trackKpiEvent?.('room_created_online');
    }

    const snapshot = this.buildSnapshot();
    this.transport.sendTo(clientId, {
      type: 'joined',
      playerId: clientId,
      ...(reconnectToken ? { reconnectToken } : {}),
      room: snapshot,
    });
    this.emitRoomState();
  }

  private handleJoinRoom(clientId: string, msg: Record<string, unknown>): void {
    if (!this.created || this.players.size === 0) {
      this.transport.sendTo(clientId, {
        type: 'error',
        message: `No se encontró la sala "${this.roomCode}". Verifica el código con el anfitrión.`,
      });
      return;
    }

    const reqCode =
      typeof msg.roomCode === 'string'
        ? msg.roomCode.trim().toUpperCase()
        : this.roomCode;
    if (reqCode && reqCode !== this.roomCode) {
      this.transport.sendTo(clientId, {
        type: 'error',
        message: `El código "${reqCode}" no coincide con esta sala.`,
      });
      return;
    }

    const reconnectToken = sanitizeReconnectToken(msg.reconnectToken);
    if (reconnectToken) {
      for (const existingPlayer of this.players.values()) {
        if (existingPlayer.reconnectToken === reconnectToken) {
          this.rebindReconnectedPlayer(clientId, existingPlayer);
          return;
        }
      }
    }

    if (this.phase !== 'lobby' && !this.players.has(clientId)) {
      this.transport.sendTo(clientId, {
        type: 'error',
        message: 'La partida ya está en curso. Espera a que termine la ronda.',
      });
      return;
    }

    if (!this.players.has(clientId) && this.players.size >= MAX_PLAYERS_PER_ROOM) {
      this.transport.sendTo(clientId, {
        type: 'error',
        message: `La sala alcanzó el límite de ${MAX_PLAYERS_PER_ROOM} jugadores.`,
      });
      return;
    }

    const name = sanitizePlayerName(msg.playerName, 'Jugador');
    const avatarId = sanitizeAvatarId(msg.avatarId);
    const avatarBg = sanitizeAvatarBg(msg.avatarBg);
    const existing = this.players.get(clientId);
    this.players.set(clientId, {
      id: clientId,
      name,
      avatarId: avatarId ?? existing?.avatarId,
      avatarBg: avatarBg ?? existing?.avatarBg,
      totalScore: existing?.totalScore ?? 0,
      filledCount: existing?.filledCount ?? 0,
      connected: true,
      reconnectToken: reconnectToken ?? existing?.reconnectToken,
    });
    this.socketToPlayerId.set(clientId, clientId);
    this.playerIdToSocket.set(clientId, clientId);

    const snapshot = this.buildSnapshot();
    this.transport.sendTo(clientId, {
      type: 'joined',
      playerId: clientId,
      ...(reconnectToken ? { reconnectToken } : {}),
      room: snapshot,
    });
    this.emitRoomState();
  }

  private handleRejoinRoom(
    clientId: string,
    msg: Record<string, unknown>
  ): void {
    const token = sanitizeReconnectToken(msg.reconnectToken);
    if (!this.created || !token) {
      this.transport.sendTo(clientId, {
        type: 'error',
        message: 'La sesión expiró. Vuelve a unirte con el código de la sala.',
      });
      return;
    }

    for (const player of this.players.values()) {
      if (player.reconnectToken === token) {
        this.rebindReconnectedPlayer(clientId, player);
        return;
      }
    }

    this.transport.sendTo(clientId, {
      type: 'error',
      message: 'No se pudo recuperar tu lugar en la sala.',
    });
  }

  private rebindReconnectedPlayer(
    clientId: string,
    player: InternalPlayer
  ): void {
    this.transport.clearTimer(`grace:${player.id}`);
    const prevSocket = this.playerIdToSocket.get(player.id);
    if (prevSocket && prevSocket !== clientId) {
      this.socketToPlayerId.delete(prevSocket);
    }
    this.socketToPlayerId.set(clientId, player.id);
    this.playerIdToSocket.set(player.id, clientId);
    player.connected = true;

    const snapshot = this.buildSnapshot();
    this.transport.sendTo(clientId, {
      type: 'joined',
      playerId: player.id,
      reconnectToken: player.reconnectToken,
      reconnected: true,
      room: snapshot,
    });

    if (this.phase === 'playing' && this.roundEndsAt) {
      this.transport.sendTo(clientId, {
        type: 'round_started',
        roundNumber: this.currentRound,
        totalRounds: this.config.totalRounds,
        letter: this.currentLetter,
        durationSeconds: this.config.timeLimitSeconds,
        serverNow: Date.now(),
        endsAt: this.roundEndsAt,
        isReconnect: true,
        restoredAnswers: this.roundAnswers[player.id] ?? {},
      });
    } else if (
      (this.phase === 'results' || this.phase === 'finished') &&
      this.lastRoundResults
    ) {
      this.transport.sendTo(clientId, {
        type: 'round_results',
        results: this.lastRoundResults,
      });
    }

    if (this.activeDebate) {
      this.transport.sendTo(clientId, {
        type: 'debate_state',
        debate: {
          ...this.activeDebate,
          votes: { ...this.activeDebate.votes },
          serverNow: Date.now(),
        },
      });
    }

    this.emitRoomState();
  }

  private handleUpdateConfig(clientId: string, msg: Record<string, unknown>): void {
    if (clientId !== this.hostId || this.phase !== 'lobby') return;
    if (!msg.config || typeof msg.config !== 'object') return;
    this.config = sanitizeConfig(msg.config as Partial<GameConfig>);
    this.emitRoomState();
  }

  private handleStartGame(clientId: string, msg: Record<string, unknown>): void {
    if (clientId !== this.hostId) return;
    if (msg.config && typeof msg.config === 'object') {
      this.config = sanitizeConfig(msg.config as Partial<GameConfig>);
    }
    this.currentRound = 0;
    this.lastRoundResults = null;
    for (const p of this.players.values()) {
      p.totalScore = 0;
      p.filledCount = 0;
    }
    this.transport.trackKpiEvent?.('game_started_online');
    this.startRound();
  }

  private handleNextRound(clientId: string): void {
    if (clientId !== this.hostId) return;
    if (this.phase !== 'results') return;
    if (this.currentRound >= this.config.totalRounds) return;
    this.startRound();
  }

  private handleFinishGame(clientId: string): void {
    if (clientId !== this.hostId) return;
    if (this.phase !== 'results' && this.phase !== 'playing') return;

    this.transport.clearTimer('round');
    this.transport.clearTimer('finalize');
    this.clearActiveDebate(true);
    this.phase = 'finished';
    this.roundEndsAt = null;
    this.stopTriggered = true;
    this.finalizing = false;

    const finalResults: RoundResults = this.lastRoundResults
      ? {
          ...this.lastRoundResults,
          isFinalRound: true,
        }
      : {
          roundNumber: Math.max(1, this.currentRound),
          totalRounds: this.config.totalRounds,
          letter: this.currentLetter || '—',
          stopReason: 'timeout',
          stoppedByName: null,
          stoppedByPlayerId: null,
          categoryResults: [],
          roundScores: Object.fromEntries(
            [...this.players.values()].map((p) => [p.id, 0])
          ),
          leaderboard: buildRankedLeaderboard({
            entries: [...this.players.values()].map((p) => ({
              playerId: p.id,
              playerName: p.name,
              ...(p.avatarId ? { avatarId: p.avatarId } : {}),
              ...(p.avatarBg ? { avatarBg: p.avatarBg } : {}),
              roundScore: 0,
              totalScore: p.totalScore,
              hintsUsed: 0,
              hintPenalty: 0,
              isHost: p.id === this.hostId,
            })),
            stopReason: 'timeout',
            stoppedByPlayerId: null,
          }),
          isFinalRound: true,
          validatedBy: 'local',
        };

    this.lastRoundResults = finalResults;
    this.emitRoomState();
    this.transport.broadcast({
      type: 'round_results',
      results: finalResults,
    });
  }

  private handlePlayAgain(clientId: string): void {
    if (clientId !== this.hostId) return;
    this.transport.clearTimer('round');
    this.transport.clearTimer('finalize');
    this.clearActiveDebate(true);
    this.debatedKeys.clear();
    this.phase = 'lobby';
    this.currentRound = 0;
    this.currentLetter = '';
    this.lastRoundResults = null;
    this.roundEndsAt = null;
    for (const p of this.players.values()) {
      p.totalScore = 0;
      p.filledCount = 0;
    }
    this.emitRoomState();
  }

  private handleSendReaction(
    clientId: string,
    msg: Record<string, unknown>
  ): void {
    if (this.phase !== 'results' && this.phase !== 'finished') return;
    if (!isReactionId(msg.reactionId)) return;
    const player = this.players.get(clientId);
    if (!player) return;

    const now = Date.now();
    const prevAt = this.lastReactionAt.get(clientId) ?? 0;
    if (now - prevAt < 750) return;
    this.lastReactionAt.set(clientId, now);

    const reaction: PlayerReactionEvent = {
      id: `rxn_${now}_${Math.random().toString(36).slice(2, 7)}`,
      playerId: player.id,
      playerName: player.name,
      ...(player.avatarId ? { avatarId: player.avatarId } : {}),
      ...(player.avatarBg ? { avatarBg: player.avatarBg } : {}),
      reactionId: msg.reactionId,
      timestamp: now,
    };

    this.transport.broadcast({
      type: 'player_reaction',
      reaction,
    });
  }

  private handleStartDebate(
    clientId: string,
    msg: Record<string, unknown>
  ): void {
    if (this.config.debateEnabled === false) return;
    if (this.phase !== 'results' && this.phase !== 'finished') return;
    if (!this.lastRoundResults || this.players.size < 2) return;
    if (this.activeDebate && this.activeDebate.status === 'voting') return;

    const initiator = this.players.get(clientId);
    if (!initiator) return;

    const category =
      typeof msg.category === 'string' ? msg.category.trim().slice(0, 48) : '';
    const targetPlayerId =
      typeof msg.targetPlayerId === 'string'
        ? msg.targetPlayerId.trim().slice(0, 64)
        : '';
    if (!category || !targetPlayerId || targetPlayerId === clientId) return;

    const catRes = this.lastRoundResults.categoryResults.find(
      (c) => c.category === category
    );
    if (!catRes) return;

    const targetEntry = catRes.entries.find(
      (e) => e.playerId === targetPlayerId
    );
    if (!targetEntry || targetEntry.points <= 0 || !targetEntry.word.trim()) {
      return;
    }

    const debateKey = makeValidationKey(category, targetEntry.word);
    if (this.debatedKeys.has(debateKey)) return;

    const affectedEntries = catRes.entries.filter(
      (e) => e.points > 0 && areWordsSimilar(e.word, targetEntry.word)
    );
    const affectedPlayerIds = affectedEntries.map((e) => e.playerId);
    const affectedPlayerNames = affectedEntries.map((e) => e.playerName);
    const affectedSet = new Set(affectedPlayerIds);
    const nonAffectedVoters = [...this.players.keys()].filter(
      (id) => !affectedSet.has(id)
    );
    const eligibleVoterIds =
      nonAffectedVoters.length > 0
        ? nonAffectedVoters
        : [...this.players.keys()].filter((id) => id !== targetEntry.playerId);
    if (eligibleVoterIds.length === 0) return;

    const now = Date.now();
    const canUseAiDefinition = Boolean(
      this.config.aiValidation && this.transport.defineWord
    );

    this.activeDebate = {
      id: `dbt_${now}_${Math.random().toString(36).slice(2, 7)}`,
      roundNumber: this.lastRoundResults.roundNumber,
      category,
      word: targetEntry.word,
      letter: this.lastRoundResults.letter,
      targetPlayerId: targetEntry.playerId,
      targetPlayerName: targetEntry.playerName,
      affectedPlayerIds,
      affectedPlayerNames,
      initiatedByPlayerId: initiator.id,
      initiatedByName: initiator.name,
      eligibleVoterIds,
      votes: {},
      status: 'voting',
      startedAt: now,
      endsAt: now + DEBATE_DURATION_MS,
      serverNow: now,
      canUseAiDefinition,
      definitionLoading: false,
      definition: null,
      definitionError: null,
    };

    this.emitDebateState();
    this.transport.trackKpiEvent?.('debate_started');
    this.transport.scheduleTimer('debate', DEBATE_DURATION_MS, () => {
      this.resolveActiveDebate();
    });
  }

  private handleCastDebateVote(
    clientId: string,
    msg: Record<string, unknown>
  ): void {
    if (!this.activeDebate || this.activeDebate.status !== 'voting') return;
    if (typeof msg.debateId !== 'string' || msg.debateId !== this.activeDebate.id) {
      return;
    }
    if (!isDebateVoteChoice(msg.vote)) return;
    if (!this.activeDebate.eligibleVoterIds.includes(clientId)) return;
    if (this.activeDebate.votes[clientId]) return;

    this.activeDebate.votes[clientId] = msg.vote;

    const allVoted = this.activeDebate.eligibleVoterIds.every((id) =>
      Boolean(this.activeDebate?.votes[id])
    );
    if (allVoted) {
      this.resolveActiveDebate();
    } else {
      this.emitDebateState();
    }
  }

  private async handleRequestDebateDefinition(
    clientId: string,
    msg: Record<string, unknown>
  ): Promise<void> {
    if (!this.activeDebate || this.activeDebate.status !== 'voting') return;
    if (!this.players.has(clientId)) return;
    if (typeof msg.debateId !== 'string' || msg.debateId !== this.activeDebate.id) {
      return;
    }
    if (!this.activeDebate.canUseAiDefinition || !this.transport.defineWord) {
      return;
    }
    if (this.activeDebate.definitionLoading || this.activeDebate.definition) {
      return;
    }

    const debateId = this.activeDebate.id;
    const { category, word } = this.activeDebate;
    this.activeDebate.definitionLoading = true;
    this.activeDebate.definitionError = null;
    this.emitDebateState();

    try {
      const res = await this.transport.defineWord({
        category,
        word,
        lang: this.config.language ?? 'es',
      });
      if (!this.activeDebate || this.activeDebate.id !== debateId) return;
      this.activeDebate.definitionLoading = false;
      if (res && res.definition) {
        this.activeDebate.definition = res.definition;
        this.activeDebate.definitionError = null;
      } else {
        this.activeDebate.definitionError =
          'No se pudo obtener la definición en este momento.';
      }
      this.emitDebateState();
    } catch {
      if (!this.activeDebate || this.activeDebate.id !== debateId) return;
      this.activeDebate.definitionLoading = false;
      this.activeDebate.definitionError =
        'No se pudo obtener la definición en este momento.';
      this.emitDebateState();
    }
  }

  private resolveActiveDebate(): void {
    this.transport.clearTimer('debate');
    if (!this.activeDebate || this.activeDebate.status !== 'voting') return;

    const outcome = resolveDebateOutcome(this.activeDebate.votes);
    this.activeDebate.status = outcome;
    const debateKey = makeValidationKey(
      this.activeDebate.category,
      this.activeDebate.word
    );
    this.debatedKeys.add(debateKey);

    if (this.lastRoundResults) {
      if (outcome === 'rejected') {
        const { updatedResults, scoreDeltas } = applyDebateRejectionToResults({
          results: this.lastRoundResults,
          category: this.activeDebate.category,
          word: this.activeDebate.word,
        });
        for (const [pid, delta] of Object.entries(scoreDeltas)) {
          const p = this.players.get(pid);
          if (p && delta !== 0) {
            p.totalScore = Math.max(0, p.totalScore + delta);
          }
        }
        this.lastRoundResults = updatedResults;
        this.emitRoomState();
        this.transport.broadcast({
          type: 'round_results',
          results: updatedResults,
        });
      } else {
        const updatedResults: RoundResults = {
          ...this.lastRoundResults,
          debatedOutcomes: {
            ...(this.lastRoundResults.debatedOutcomes ?? {}),
            [debateKey]: 'approved',
          },
        };
        this.lastRoundResults = updatedResults;
        this.transport.broadcast({
          type: 'round_results',
          results: updatedResults,
        });
      }
    }

    this.emitDebateState();
    this.transport.trackKpiEvent?.(
      outcome === 'rejected' ? 'debate_rejected' : 'debate_approved'
    );
  }

  private clearActiveDebate(broadcastNull: boolean): void {
    this.transport.clearTimer('debate');
    const hadDebate = this.activeDebate !== null;
    this.activeDebate = null;
    if (broadcastNull && hadDebate) {
      this.transport.broadcast({ type: 'debate_state', debate: null });
    }
  }

  private emitDebateState(): void {
    if (!this.activeDebate) {
      this.transport.broadcast({ type: 'debate_state', debate: null });
      return;
    }
    this.transport.broadcast({
      type: 'debate_state',
      debate: {
        ...this.activeDebate,
        votes: { ...this.activeDebate.votes },
        serverNow: Date.now(),
      },
    });
  }

  private startRound(): void {
    this.transport.clearTimer('round');
    this.transport.clearTimer('finalize');
    this.clearActiveDebate(true);
    this.debatedKeys.clear();

    this.currentRound += 1;
    this.currentLetter = this.letterDeck.draw(this.config.allowedLetters);
    this.phase = 'playing';
    this.roundAnswers = {};
    this.roundHintsUsed = {};
    this.submittedPlayers.clear();
    this.stopTriggered = false;
    this.finalizing = false;
    this.stopReason = null;
    this.stoppedByName = null;
    this.stoppedByPlayerId = null;

    for (const p of this.players.values()) {
      p.filledCount = 0;
      this.roundAnswers[p.id] = {};
      this.roundHintsUsed[p.id] = 0;
    }

    const now = Date.now();
    const countdownMs = 2250;
    const durationMs = this.config.timeLimitSeconds * 1000;
    this.roundEndsAt = now + countdownMs + durationMs;

    this.emitRoomState();

    this.transport.broadcast({
      type: 'round_started',
      roundNumber: this.currentRound,
      totalRounds: this.config.totalRounds,
      letter: this.currentLetter,
      durationSeconds: this.config.timeLimitSeconds,
      serverNow: now,
      endsAt: this.roundEndsAt,
    });

    this.transport.scheduleTimer('round', countdownMs + durationMs + 250, () => {
      this.triggerRoundStop({
        reason: 'timeout',
        stoppedByName: null,
        stoppedByPlayerId: null,
      });
    });
  }

  private extractAnswers(raw: unknown): Record<string, string> {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Record<string, string> = {};
    for (const cat of this.config.categories) {
      const val = (raw as Record<string, unknown>)[cat];
      if (typeof val === 'string') {
        out[cat] = val.slice(0, 64);
      }
    }
    return out;
  }

  private handleDraft(clientId: string, msg: Record<string, unknown>): void {
    if (this.phase !== 'playing' && this.phase !== 'scoring') return;
    const player = this.players.get(clientId);
    if (!player) return;

    const answers = this.extractAnswers(msg.answers);
    this.roundAnswers[clientId] = answers;
    if (typeof msg.hintsUsed === 'number' && Number.isFinite(msg.hintsUsed)) {
      this.roundHintsUsed[clientId] = Math.max(
        this.roundHintsUsed[clientId] ?? 0,
        Math.min(50, Math.floor(msg.hintsUsed))
      );
    }

    const filled = this.config.categories.filter(
      (cat) => typeof answers[cat] === 'string' && answers[cat].trim().length > 0
    ).length;

    if (player.filledCount !== filled) {
      player.filledCount = filled;
      this.emitRoomState();
    }
  }

  private handlePressStop(clientId: string, msg: Record<string, unknown>): void {
    if (this.phase !== 'playing') return;
    const player = this.players.get(clientId);
    if (!player) return;

    if (msg.answers) {
      this.roundAnswers[clientId] = this.extractAnswers(msg.answers);
    }
    if (typeof msg.hintsUsed === 'number' && Number.isFinite(msg.hintsUsed)) {
      this.roundHintsUsed[clientId] = Math.max(
        this.roundHintsUsed[clientId] ?? 0,
        Math.min(50, Math.floor(msg.hintsUsed))
      );
    }
    this.submittedPlayers.add(clientId);

    this.triggerRoundStop({
      reason: 'stop',
      stoppedByName: player.name,
      stoppedByPlayerId: player.id,
    });
  }

  private handleSubmitAnswers(
    clientId: string,
    msg: Record<string, unknown>
  ): void {
    if (this.phase !== 'playing' && this.phase !== 'scoring') return;
    if (!this.players.has(clientId)) return;

    this.roundAnswers[clientId] = this.extractAnswers(msg.answers);
    if (typeof msg.hintsUsed === 'number' && Number.isFinite(msg.hintsUsed)) {
      this.roundHintsUsed[clientId] = Math.max(
        this.roundHintsUsed[clientId] ?? 0,
        Math.min(50, Math.floor(msg.hintsUsed))
      );
    }
    this.submittedPlayers.add(clientId);

    if (
      this.phase === 'scoring' &&
      !this.finalizing &&
      this.submittedPlayers.size >= this.players.size
    ) {
      void this.finalizeRound();
    }
  }

  private triggerRoundStop(params: {
    reason: 'stop' | 'timeout';
    stoppedByName: string | null;
    stoppedByPlayerId: string | null;
  }): void {
    if (this.phase !== 'playing' || this.stopTriggered) return;
    this.stopTriggered = true;
    this.stopReason = params.reason;
    this.stoppedByName = params.stoppedByName;
    this.stoppedByPlayerId = params.stoppedByPlayerId;
    this.phase = 'scoring';
    this.transport.clearTimer('round');

    this.transport.broadcast({
      type: 'force_stop',
      reason: params.reason,
      stoppedByName: params.stoppedByName,
      stoppedByPlayerId: params.stoppedByPlayerId,
    });

    if (this.submittedPlayers.size >= this.players.size) {
      void this.finalizeRound();
    } else {
      this.transport.scheduleTimer('finalize', 1200, () => {
        void this.finalizeRound();
      });
    }
  }

  private async finalizeRound(): Promise<void> {
    if (this.phase !== 'scoring' || this.finalizing) return;
    this.finalizing = true;
    this.transport.clearTimer('round');
    this.transport.clearTimer('finalize');

    const playerList = [...this.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
    }));

    let aiVerdicts: Map<string, { valid: boolean; reason?: string }> | undefined;
    let usedAi = false;

    if (this.config.aiValidation && this.transport.validateWords) {
      const items = collectWordsForAiValidation({
        categories: this.config.categories,
        letter: this.currentLetter,
        validateLetter: this.config.validateLetter,
        disallowSameWordAcrossCategories:
          this.config.disallowSameWordAcrossCategories,
        players: playerList,
        answersByPlayer: this.roundAnswers,
      });
      if (items.length > 0) {
        try {
          const aiRes = await this.transport.validateWords(
            items,
            this.config.language ?? 'es'
          );
          aiVerdicts = aiRes.verdicts;
          usedAi = aiRes.usedAi;
        } catch {
          // Graceful fallback to Layer 1 local validation
        }
      }
    }

    if (this.phase !== 'scoring') {
      this.finalizing = false;
      return;
    }

    const hintPoints =
      this.config.hintsEnabled &&
      (this.config.hintPenaltyMode === 'points' ||
        this.config.hintPenaltyMode === 'both')
        ? this.config.hintPenaltyPoints
        : 0;

    const { categoryResults, roundScores, hintPenalties } = scoreRoundLocal({
      categories: this.config.categories,
      letter: this.currentLetter,
      validateLetter: this.config.validateLetter,
      disallowSameWordAcrossCategories:
        this.config.disallowSameWordAcrossCategories,
      players: playerList,
      answersByPlayer: this.roundAnswers,
      aiVerdicts,
      hintsUsedByPlayer: this.roundHintsUsed,
      hintPenaltyPoints: hintPoints,
    });

    for (const p of this.players.values()) {
      p.totalScore += roundScores[p.id] ?? 0;
    }

    const isFinalRound = this.currentRound >= this.config.totalRounds;
    this.phase = isFinalRound ? 'finished' : 'results';
    this.finalizing = false;

    const stopReason = this.stopReason ?? 'timeout';
    const leaderboard = buildRankedLeaderboard({
      entries: [...this.players.values()].map((p) => ({
        playerId: p.id,
        playerName: p.name,
        ...(p.avatarId ? { avatarId: p.avatarId } : {}),
        ...(p.avatarBg ? { avatarBg: p.avatarBg } : {}),
        roundScore: roundScores[p.id] ?? 0,
        totalScore: p.totalScore,
        hintsUsed: this.roundHintsUsed[p.id] ?? 0,
        hintPenalty: hintPenalties[p.id] ?? 0,
        isHost: p.id === this.hostId,
      })),
      stopReason,
      stoppedByPlayerId: this.stoppedByPlayerId,
    });

    const results: RoundResults = {
      roundNumber: this.currentRound,
      totalRounds: this.config.totalRounds,
      letter: this.currentLetter,
      stopReason,
      stoppedByName: this.stoppedByName,
      stoppedByPlayerId: this.stoppedByPlayerId,
      categoryResults,
      roundScores,
      leaderboard,
      isFinalRound,
      validatedBy: usedAi ? 'gemini' : 'local',
    };

    this.lastRoundResults = results;
    this.emitRoomState();
    this.transport.broadcast({
      type: 'round_results',
      results,
    });
  }

  private buildSnapshot(): RoomSnapshot {
    return {
      roomCode: this.roomCode,
      hostId: this.hostId ?? '',
      phase: this.phase,
      config: this.config,
      currentRound: this.currentRound,
      currentLetter: this.currentLetter,
      roundEndsAt: this.roundEndsAt,
      serverNow: Date.now(),
      serverIps: [],
      serverPort: 443,
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        ...(p.avatarId ? { avatarId: p.avatarId } : {}),
        ...(p.avatarBg ? { avatarBg: p.avatarBg } : {}),
        isHost: p.id === this.hostId,
        totalScore: p.totalScore,
        filledCount: p.filledCount,
        connected: p.connected,
      })),
    };
  }

  private emitRoomState(): void {
    this.transport.broadcast({
      type: 'room_state',
      room: this.buildSnapshot(),
    });
  }
}

export async function validateRoundViaAwsApi(params: {
  apiBaseUrl: string;
  items: { key: string; category: string; word: string; letter: string }[];
  lang?: AppLanguage;
  timeoutMs?: number;
}): Promise<{
  verdicts: Map<string, { valid: boolean; reason?: string }>;
  usedAi: boolean;
}> {
  const { apiBaseUrl, items, lang = 'es', timeoutMs = 5500 } = params;
  const verdicts = new Map<string, { valid: boolean; reason?: string }>();
  const base = apiBaseUrl.trim().replace(/\/+$/, '');
  if (!base || items.length === 0) {
    return { verdicts, usedAi: false };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${base}/v1/validate-round`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Id': 'sm_cf_realtime',
      },
      body: JSON.stringify({
        lang,
        items: items.slice(0, 20).map((item, id) => ({
          id,
          category: item.category,
          word: item.word,
          letter: item.letter ? item.letter.toUpperCase() : undefined,
        })),
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { verdicts, usedAi: false };

    const data = (await res.json()) as ApiValidateRoundResponse;
    if (Array.isArray(data.verdicts)) {
      for (const row of data.verdicts) {
        const original = items[row.id];
        if (!original) continue;
        const key = makeValidationKey(original.category, original.word);
        verdicts.set(key, {
          valid: Boolean(row.valid),
          reason: row.valid ? undefined : row.reason || undefined,
        });
      }
      return { verdicts, usedAi: Boolean(data.usedAi) || verdicts.size > 0 };
    }
    return { verdicts, usedAi: false };
  } catch {
    clearTimeout(timer);
    return { verdicts, usedAi: false };
  }
}

export async function defineWordViaAwsApi(params: {
  apiBaseUrl: string;
  category: string;
  word: string;
  lang?: AppLanguage;
  timeoutMs?: number;
}): Promise<{ definition: string; exists: boolean } | null> {
  const { apiBaseUrl, category, word, lang = 'es', timeoutMs = 13000 } = params;
  const base = apiBaseUrl.trim().replace(/\/+$/, '');
  if (!base) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${base}/v1/define-word`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Id': 'sm_cf_realtime',
      },
      body: JSON.stringify({ category, word, lang }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as ApiDefineWordResponse;
    if (typeof data.definition === 'string' && data.definition.trim()) {
      return {
        definition: data.definition.trim().slice(0, 240),
        exists: Boolean(data.exists),
      };
    }
    return null;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

export function reportKpiEventViaAwsApi(params: {
  apiBaseUrl: string;
  event: KpiEventName;
}): void {
  const base = params.apiBaseUrl.trim().replace(/\/+$/, '');
  if (!base) return;
  void fetch(`${base}/v1/kpi-event`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Client-Id': 'sm_cf_realtime',
    },
    body: JSON.stringify({ event: params.event }),
  }).catch(() => undefined);
}
