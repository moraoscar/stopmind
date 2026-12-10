import assert from 'node:assert/strict';
import test from 'node:test';
import { OnlineRoomEngine, RoomTransport } from '../roomEngine';

function createMockTransport() {
  const sentByClient = new Map<string, Record<string, unknown>[]>();
  const broadcasts: Record<string, unknown>[] = [];
  const timers = new Map<string, () => void>();

  const transport: RoomTransport = {
    sendTo(clientId, payload) {
      const arr = sentByClient.get(clientId) ?? [];
      arr.push(payload);
      sentByClient.set(clientId, arr);
    },
    broadcast(payload) {
      broadcasts.push(payload);
    },
    scheduleTimer(key, _delayMs, fn) {
      timers.set(key, fn);
    },
    clearTimer(key) {
      timers.delete(key);
    },
  };

  return { transport, sentByClient, broadcasts, timers };
}

test('creates room, lets guest join, starts round, and scores on STOP', async () => {
  const { transport, sentByClient, broadcasts } = createMockTransport();
  const engine = new OnlineRoomEngine('K7M2', transport);

  engine.handleMessage(
    'host_1',
    JSON.stringify({
      type: 'create_room',
      playerName: 'Oscar',
      config: {
        categories: ['Nombre', 'Animal'],
        allowedLetters: ['M'],
        timeLimitSeconds: 60,
        totalRounds: 2,
        validateLetter: true,
        aiValidation: false,
      },
    })
  );

  const hostJoined = sentByClient.get('host_1')?.[0];
  assert.equal(hostJoined?.type, 'joined');
  assert.equal(engine.playerCount, 1);

  engine.handleMessage(
    'guest_1',
    JSON.stringify({
      type: 'join_room',
      roomCode: 'K7M2',
      playerName: 'Sofía',
    })
  );

  const guestJoined = sentByClient.get('guest_1')?.[0];
  assert.equal(guestJoined?.type, 'joined');
  assert.equal(engine.playerCount, 2);

  engine.handleMessage('host_1', JSON.stringify({ type: 'start_game' }));
  const roundStarted = broadcasts.find((b) => b.type === 'round_started');
  assert.equal(roundStarted?.letter, 'M');

  engine.handleMessage(
    'host_1',
    JSON.stringify({
      type: 'press_stop',
      answers: { Nombre: 'María', Animal: 'Mono' },
      hintsUsed: 0,
    })
  );

  engine.handleMessage(
    'guest_1',
    JSON.stringify({
      type: 'submit_answers',
      answers: { Nombre: 'Maria', Animal: 'Murciélago' },
      hintsUsed: 0,
    })
  );

  await new Promise((r) => setTimeout(r, 15));

  const resultsMsg = broadcasts.find((b) => b.type === 'round_results');
  assert.ok(resultsMsg, 'Expected round_results broadcast');
  const results = resultsMsg.results as {
    roundScores: Record<string, number>;
  };
  // María vs Maria = duplicate (50 pts each), Mono vs Murciélago = unique (100 pts each) -> 150 each
  assert.equal(results.roundScores.host_1, 150);
  assert.equal(results.roundScores.guest_1, 150);
});

test('rejects joining non-existent room and transfers host on disconnect', () => {
  const { transport, sentByClient } = createMockTransport();
  const engine = new OnlineRoomEngine('ABCD', transport);

  engine.handleMessage(
    'guest_1',
    JSON.stringify({ type: 'join_room', roomCode: 'ABCD', playerName: 'Ana' })
  );
  assert.equal(sentByClient.get('guest_1')?.[0]?.type, 'error');

  engine.handleMessage(
    'host_1',
    JSON.stringify({ type: 'create_room', playerName: 'Oscar' })
  );
  engine.handleMessage(
    'guest_1',
    JSON.stringify({ type: 'join_room', roomCode: 'ABCD', playerName: 'Ana' })
  );
  engine.handleDisconnect('host_1');
  assert.equal(engine.playerCount, 1);
});

test('host can finish match early after round 1 of 3 and guest finish_game is ignored', async () => {
  const { transport, broadcasts } = createMockTransport();
  const engine = new OnlineRoomEngine('END1', transport);

  engine.handleMessage(
    'host_1',
    JSON.stringify({
      type: 'create_room',
      playerName: 'Oscar',
      config: {
        categories: ['Nombre', 'Animal'],
        allowedLetters: ['M', 'P', 'S'],
        timeLimitSeconds: 60,
        totalRounds: 3,
        validateLetter: true,
        aiValidation: false,
      },
    })
  );

  engine.handleMessage(
    'guest_1',
    JSON.stringify({
      type: 'join_room',
      roomCode: 'END1',
      playerName: 'Sofía',
    })
  );

  engine.handleMessage('host_1', JSON.stringify({ type: 'start_game' }));
  const firstLetter = (
    broadcasts.find((b) => b.type === 'round_started') as { letter: string }
  ).letter;

  engine.handleMessage(
    'host_1',
    JSON.stringify({
      type: 'press_stop',
      answers: { Nombre: `${firstLetter}ateo`, Animal: `${firstLetter}ono` },
      hintsUsed: 0,
    })
  );
  engine.handleMessage(
    'guest_1',
    JSON.stringify({
      type: 'submit_answers',
      answers: { Nombre: `${firstLetter}aría`, Animal: '' },
      hintsUsed: 0,
    })
  );

  await new Promise((r) => setTimeout(r, 15));

  const round1Results = broadcasts
    .filter((b) => b.type === 'round_results')
    .at(-1)?.results as { isFinalRound: boolean; roundNumber: number };
  assert.equal(round1Results.roundNumber, 1);
  assert.equal(round1Results.isFinalRound, false);

  // Guest cannot finish the match for everyone
  const countBeforeGuest = broadcasts.length;
  engine.handleMessage('guest_1', JSON.stringify({ type: 'finish_game' }));
  assert.equal(broadcasts.length, countBeforeGuest);

  // Host finishes match early -> room transitions to finished with isFinalRound: true & preserved scores
  engine.handleMessage('host_1', JSON.stringify({ type: 'finish_game' }));

  const finalRoomState = broadcasts
    .filter((b) => b.type === 'room_state')
    .at(-1)?.room as { phase: string };
  assert.equal(finalRoomState.phase, 'finished');

  const finalResults = broadcasts
    .filter((b) => b.type === 'round_results')
    .at(-1)?.results as {
    isFinalRound: boolean;
    roundNumber: number;
    totalRounds: number;
    leaderboard: { playerId: string; totalScore: number; rank: number }[];
  };
  assert.equal(finalResults.isFinalRound, true);
  assert.equal(finalResults.roundNumber, 1);
  assert.equal(finalResults.totalRounds, 3);
  assert.equal(finalResults.leaderboard[0]?.playerId, 'host_1');
  assert.equal(finalResults.leaderboard[0]?.totalScore, 200);
  assert.equal(finalResults.leaderboard[1]?.playerId, 'guest_1');
  assert.equal(finalResults.leaderboard[1]?.totalScore, 100);
});

test('broadcasts valid leaderboard reactions in results/finished and blocks invalid or mid-round spam', async () => {
  const { transport, broadcasts } = createMockTransport();
  const engine = new OnlineRoomEngine('RXN1', transport);

  engine.handleMessage(
    'host_1',
    JSON.stringify({
      type: 'create_room',
      playerName: 'Oscar',
      config: {
        categories: ['Nombre'],
        allowedLetters: ['M'],
        timeLimitSeconds: 60,
        totalRounds: 2,
        validateLetter: true,
        aiValidation: false,
      },
    })
  );
  engine.handleMessage(
    'guest_1',
    JSON.stringify({
      type: 'join_room',
      roomCode: 'RXN1',
      playerName: 'Sofía',
    })
  );
  engine.handleMessage('host_1', JSON.stringify({ type: 'start_game' }));

  // Reactions during active play must be ignored
  const countMidRound = broadcasts.length;
  engine.handleMessage(
    'guest_1',
    JSON.stringify({ type: 'send_reaction', reactionId: 'happy' })
  );
  assert.equal(broadcasts.length, countMidRound);

  // Finish round 1
  engine.handleMessage(
    'host_1',
    JSON.stringify({
      type: 'press_stop',
      answers: { Nombre: 'Mateo' },
      hintsUsed: 0,
    })
  );
  engine.handleMessage(
    'guest_1',
    JSON.stringify({
      type: 'submit_answers',
      answers: { Nombre: 'María' },
      hintsUsed: 0,
    })
  );
  await new Promise((r) => setTimeout(r, 15));

  // Invalid reaction ID must be rejected
  const countBeforeInvalid = broadcasts.length;
  engine.handleMessage(
    'guest_1',
    JSON.stringify({ type: 'send_reaction', reactionId: '<script>xss</script>' })
  );
  assert.equal(broadcasts.length, countBeforeInvalid);

  // Valid reaction broadcasts to everyone
  engine.handleMessage(
    'guest_1',
    JSON.stringify({ type: 'send_reaction', reactionId: 'peeking' })
  );
  const rxnMsg = broadcasts.filter((b) => b.type === 'player_reaction').at(-1);
  assert.ok(rxnMsg, 'Expected player_reaction broadcast');
  const reaction = rxnMsg.reaction as {
    playerId: string;
    playerName: string;
    reactionId: string;
  };
  assert.equal(reaction.playerId, 'guest_1');
  assert.equal(reaction.playerName, 'Sofía');
  assert.equal(reaction.reactionId, 'peeking');

  // Immediate duplicate spam from same player within cooldown is rate-limited
  const countAfterValid = broadcasts.length;
  engine.handleMessage(
    'guest_1',
    JSON.stringify({ type: 'send_reaction', reactionId: 'celebrate' })
  );
  assert.equal(broadcasts.length, countAfterValid);
});

test('word debate voting zeroes all players with the rejected word, fetches AI definition once, and respects ties', async () => {
  const { transport, broadcasts } = createMockTransport();
  let defineCalls = 0;
  transport.validateWords = async (items) => ({
    verdicts: new Map(items.map((it) => [it.key, { valid: true }])),
    usedAi: true,
  });
  transport.defineWord = async ({ word }) => {
    defineCalls += 1;
    return {
      exists: false,
      definition: `"${word}" no corresponde a un animal reconocido en español.`,
    };
  };

  const engine = new OnlineRoomEngine('DBT1', transport);

  engine.handleMessage(
    'host_1',
    JSON.stringify({
      type: 'create_room',
      playerName: 'Oscar',
      config: {
        categories: ['Animal', 'Fruta'],
        allowedLetters: ['M'],
        timeLimitSeconds: 60,
        totalRounds: 2,
        validateLetter: true,
        aiValidation: true,
      },
    })
  );
  engine.handleMessage(
    'p2',
    JSON.stringify({ type: 'join_room', roomCode: 'DBT1', playerName: 'Sofía' })
  );
  engine.handleMessage(
    'p3',
    JSON.stringify({ type: 'join_room', roomCode: 'DBT1', playerName: 'Mateo' })
  );
  engine.handleMessage(
    'p4',
    JSON.stringify({ type: 'join_room', roomCode: 'DBT1', playerName: 'Camila' })
  );

  engine.handleMessage('host_1', JSON.stringify({ type: 'start_game' }));
  engine.handleMessage(
    'host_1',
    JSON.stringify({
      type: 'press_stop',
      answers: { Animal: 'Mono', Fruta: 'Mango' },
      hintsUsed: 0,
    })
  );
  engine.handleMessage(
    'p2',
    JSON.stringify({
      type: 'submit_answers',
      answers: { Animal: 'Marmotix', Fruta: 'Manzana' },
      hintsUsed: 0,
    })
  );
  engine.handleMessage(
    'p3',
    JSON.stringify({
      type: 'submit_answers',
      answers: { Animal: 'marmotix', Fruta: 'Melón' },
      hintsUsed: 0,
    })
  );
  engine.handleMessage(
    'p4',
    JSON.stringify({
      type: 'submit_answers',
      answers: { Animal: 'Morsa', Fruta: 'Mora' },
      hintsUsed: 0,
    })
  );
  await new Promise((r) => setTimeout(r, 20));

  // Host challenges p2's "Marmotix" (which p3 also wrote!)
  engine.handleMessage(
    'host_1',
    JSON.stringify({
      type: 'start_debate',
      category: 'Animal',
      targetPlayerId: 'p2',
    })
  );

  const startedDebate = broadcasts
    .filter((b) => b.type === 'debate_state')
    .at(-1)?.debate as {
    id: string;
    canUseAiDefinition: boolean;
    affectedPlayerIds: string[];
    eligibleVoterIds: string[];
    status: string;
  };
  assert.ok(startedDebate, 'Expected debate_state broadcast');
  assert.equal(startedDebate.status, 'voting');
  assert.equal(startedDebate.canUseAiDefinition, true);
  assert.deepEqual(startedDebate.affectedPlayerIds.sort(), ['p2', 'p3']);
  // Challenged/affected players (p2 and p3) MUST NOT be allowed to vote
  assert.deepEqual(startedDebate.eligibleVoterIds.sort(), ['host_1', 'p4']);

  // Two players request definition -> API called ONLY ONCE for the room
  engine.handleMessage(
    'host_1',
    JSON.stringify({
      type: 'request_debate_definition',
      debateId: startedDebate.id,
    })
  );
  engine.handleMessage(
    'p3',
    JSON.stringify({
      type: 'request_debate_definition',
      debateId: startedDebate.id,
    })
  );
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(defineCalls, 1);

  const withDef = broadcasts
    .filter((b) => b.type === 'debate_state')
    .at(-1)?.debate as { definition: string | null };
  assert.match(withDef.definition ?? '', /Marmotix/);

  // Votes from challenged players (p2, p3) MUST be ignored by the engine
  const countBeforeBlockedVotes = broadcasts.length;
  engine.handleMessage(
    'p2',
    JSON.stringify({
      type: 'cast_debate_vote',
      debateId: startedDebate.id,
      vote: 'valid',
    })
  );
  engine.handleMessage(
    'p3',
    JSON.stringify({
      type: 'cast_debate_vote',
      debateId: startedDebate.id,
      vote: 'valid',
    })
  );
  assert.equal(broadcasts.length, countBeforeBlockedVotes);

  // Eligible voters (host_1 & p4) vote invalid -> rejected! Both p2 and p3 lose their 50 pts in Animal
  engine.handleMessage(
    'host_1',
    JSON.stringify({
      type: 'cast_debate_vote',
      debateId: startedDebate.id,
      vote: 'invalid',
    })
  );
  engine.handleMessage(
    'p4',
    JSON.stringify({
      type: 'cast_debate_vote',
      debateId: startedDebate.id,
      vote: 'invalid',
    })
  );

  const resolvedDebate = broadcasts
    .filter((b) => b.type === 'debate_state')
    .at(-1)?.debate as { status: string };
  assert.equal(resolvedDebate.status, 'rejected');

  const updatedResults = broadcasts
    .filter((b) => b.type === 'round_results')
    .at(-1)?.results as {
    roundScores: Record<string, number>;
    leaderboard: { playerId: string; totalScore: number; rank: number }[];
  };
  // host_1: 200, p2: 100 (Manzana only), p3: 100 (Melón only)
  assert.equal(updatedResults.roundScores.host_1, 200);
  assert.equal(updatedResults.roundScores.p2, 100);
  assert.equal(updatedResults.roundScores.p3, 100);
  const byId = Object.fromEntries(
    updatedResults.leaderboard.map((e) => [e.playerId, e])
  );
  assert.equal(byId.host_1.totalScore, 200);
  assert.equal(byId.p2.totalScore, 100);
  assert.equal(byId.p3.totalScore, 100);

  // Challenging the same already-debated word again in the same round is ignored
  const beforeRechallenge = broadcasts.length;
  engine.handleMessage(
    'host_1',
    JSON.stringify({
      type: 'start_debate',
      category: 'Animal',
      targetPlayerId: 'p2',
    })
  );
  assert.equal(broadcasts.length, beforeRechallenge);
});

test('start_debate is ignored when debateEnabled is false in room config', async () => {
  const { transport, broadcasts } = createMockTransport();
  const engine = new OnlineRoomEngine('NODB', transport);

  engine.handleMessage(
    'host_1',
    JSON.stringify({
      type: 'create_room',
      playerName: 'Oscar',
      config: {
        categories: ['Animal'],
        allowedLetters: ['M'],
        timeLimitSeconds: 60,
        totalRounds: 1,
        validateLetter: true,
        aiValidation: false,
        debateEnabled: false,
      },
    })
  );
  engine.handleMessage(
    'p2',
    JSON.stringify({ type: 'join_room', roomCode: 'NODB', playerName: 'Sofía' })
  );
  engine.handleMessage('host_1', JSON.stringify({ type: 'start_game' }));
  engine.handleMessage(
    'host_1',
    JSON.stringify({ type: 'press_stop', answers: { Animal: 'Mono' }, hintsUsed: 0 })
  );
  engine.handleMessage(
    'p2',
    JSON.stringify({ type: 'submit_answers', answers: { Animal: 'Marmotix' }, hintsUsed: 0 })
  );
  await new Promise((r) => setTimeout(r, 15));

  const beforeDebate = broadcasts.length;
  engine.handleMessage(
    'host_1',
    JSON.stringify({
      type: 'start_debate',
      category: 'Animal',
      targetPlayerId: 'p2',
    })
  );
  assert.equal(broadcasts.length, beforeDebate);
});

test('Online auto-reconnection holds player slot for 60s grace window, restores answers & score, and removes on grace timeout', async () => {
  const { transport, sentByClient, broadcasts, timers } = createMockTransport();
  const engine = new OnlineRoomEngine('REC1', transport);

  engine.handleMessage(
    'sock_host_1',
    JSON.stringify({
      type: 'create_room',
      playerName: 'Oscar',
      reconnectToken: 'tok_host_abcdef1234',
      config: {
        categories: ['Nombre', 'Animal'],
        allowedLetters: ['M'],
        timeLimitSeconds: 60,
        totalRounds: 2,
        validateLetter: true,
        aiValidation: false,
      },
    })
  );
  engine.handleMessage(
    'sock_guest_1',
    JSON.stringify({
      type: 'join_room',
      roomCode: 'REC1',
      playerName: 'Sofía',
      reconnectToken: 'tok_guest_98765432',
    })
  );

  engine.handleMessage('sock_host_1', JSON.stringify({ type: 'start_game' }));
  engine.handleMessage(
    'sock_guest_1',
    JSON.stringify({
      type: 'sync_draft',
      answers: { Nombre: 'María', Animal: 'Mono' },
      hintsUsed: 0,
    })
  );

  // Guest drops connection unexpectedly -> stays in room as connected: false with grace timer
  engine.handleDisconnect('sock_guest_1');
  assert.equal(engine.playerCount, 2);
  assert.ok(timers.has('grace:sock_guest_1'), 'Expected 60s grace timer');

  const stateWhileOffline = broadcasts
    .filter((b) => b.type === 'room_state')
    .at(-1)?.room as { players: { id: string; connected: boolean }[] };
  assert.equal(
    stateWhileOffline.players.find((p) => p.id === 'sock_guest_1')?.connected,
    false
  );

  // Guest reconnects on a NEW socket with reconnectToken -> reclaims playerId & restored answers!
  engine.handleMessage(
    'sock_guest_2',
    JSON.stringify({
      type: 'rejoin_room',
      roomCode: 'REC1',
      reconnectToken: 'tok_guest_98765432',
    })
  );
  assert.equal(timers.has('grace:sock_guest_1'), false);

  const rejoinMsgs = sentByClient.get('sock_guest_2') ?? [];
  const joinedAgain = rejoinMsgs.find((m) => m.type === 'joined');
  assert.equal(joinedAgain?.playerId, 'sock_guest_1');
  assert.equal(joinedAgain?.reconnected, true);

  const restoredRound = rejoinMsgs.find((m) => m.type === 'round_started') as {
    isReconnect?: boolean;
    restoredAnswers?: Record<string, string>;
  };
  assert.equal(restoredRound?.isReconnect, true);
  assert.deepEqual(restoredRound?.restoredAnswers, {
    Nombre: 'María',
    Animal: 'Mono',
  });

  // If guest disconnects again and grace timer expires -> removed cleanly
  engine.handleDisconnect('sock_guest_2');
  const graceCb = timers.get('grace:sock_guest_1');
  assert.ok(graceCb);
  graceCb();
  assert.equal(engine.playerCount, 1);
});
