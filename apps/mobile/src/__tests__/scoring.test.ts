import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDebateRejectionToResults,
  areWordsSimilar,
  buildRankedLeaderboard,
  resolveDebateOutcome,
  RoundResults,
  scoreRoundLocal,
} from '@stopmind/shared';

test('Distinct Spanish words and spelling variants/misspellings are NEVER conflated as duplicates', () => {
  const distinctPairs: [string, string][] = [
    ['Frías', 'Farías'],
    ['Frias', 'Farias'],
    ['María', 'Mario'],
    ['Camila', 'Camilo'],
    ['Daniel', 'Daniela'],
    ['Sofía', 'Sonia'],
    ['Rojas', 'Rosas'],
    ['Pérez', 'Páez'],
    ['Panamá', 'Paraná'],
    ['Austria', 'Australia'],
    ['Perro', 'Pero'],
    ['Carro', 'Caro'],
    ['Pato', 'Gato'],
    ['Cabra', 'Cobra'],
    ['Castro', 'Castor'],
    ['Jirafa', 'Girafa'],
    ['Jirafa', 'Jirapa'],
    ['Ballena', 'Bayena'],
    ['Zanahoria', 'Sanaoria'],
    ['Vaca', 'Baca'],
    ['Helado', 'Elado'],
    ['Manzana', 'Manazna'],
    ['Colombia', 'Colomiba'],
  ];

  for (const [a, b] of distinctPairs) {
    assert.equal(
      areWordsSimilar(a, b),
      false,
      `Expected "${a}" and "${b}" to be distinct`
    );
  }
});

test('True duplicates differing only in accents, case, or extra spaces ARE marked as duplicates', () => {
  const duplicatePairs: [string, string][] = [
    ['Frías', 'Frias'],
    ['Farías', 'farias'],
    ['México', 'Mexico'],
    ['Gómez', 'Gomez'],
    ['Sánchez', 'sanchez'],
    ['Jirafa', '  jirafa '],
    ['Piña', 'pina'],
  ];

  for (const [a, b] of duplicatePairs) {
    assert.equal(
      areWordsSimilar(a, b),
      true,
      `Expected "${a}" and "${b}" to be treated as duplicates`
    );
  }
});

test('scoreRoundLocal awards 100 pts each for Frias and Farias under Apellido (F)', () => {
  const { categoryResults, roundScores } = scoreRoundLocal({
    categories: ['Apellido'],
    letter: 'F',
    validateLetter: true,
    players: [
      { id: 'p1', name: 'Oscar' },
      { id: 'p2', name: 'Ana' },
    ],
    answersByPlayer: {
      p1: { Apellido: 'Frias' },
      p2: { Apellido: 'Farias' },
    },
  });

  assert.equal(roundScores.p1, 100);
  assert.equal(roundScores.p2, 100);
  assert.equal(categoryResults[0]?.entries[0]?.reason, 'unique');
  assert.equal(categoryResults[0]?.entries[1]?.reason, 'unique');
});

test('buildRankedLeaderboard — 2-player tie: whoever pressed STOP wins #1 even if NOT host', () => {
  const board = buildRankedLeaderboard({
    entries: [
      { playerId: 'host', playerName: 'Anfitrión', roundScore: 300, totalScore: 300, isHost: true },
      { playerId: 'guest', playerName: 'Invitado', roundScore: 300, totalScore: 300, isHost: false },
    ],
    stopReason: 'stop',
    stoppedByPlayerId: 'guest',
  });

  assert.equal(board[0]?.playerId, 'guest');
  assert.equal(board[0]?.rank, 1);
  assert.equal(board[0]?.wonTiebreak, true);
  assert.equal(board[1]?.playerId, 'host');
  assert.equal(board[1]?.rank, 2);
  assert.equal(board[1]?.wonTiebreak, false);
});

test('buildRankedLeaderboard — 2-player tie on timeout: both tie at #1 (no #2)', () => {
  const board = buildRankedLeaderboard({
    entries: [
      { playerId: 'p1', playerName: 'Oscar', roundScore: 300, totalScore: 300, isHost: true },
      { playerId: 'p2', playerName: 'Ana', roundScore: 300, totalScore: 300, isHost: false },
    ],
    stopReason: 'timeout',
    stoppedByPlayerId: null,
  });

  assert.equal(board[0]?.rank, 1);
  assert.equal(board[1]?.rank, 1);
  assert.equal(board[0]?.wonTiebreak, false);
  assert.equal(board[1]?.wonTiebreak, false);
});

test('buildRankedLeaderboard — 3 players: P1 & P2 tied at #1, P3 (who pressed STOP with fewer pts) gets #3', () => {
  const board = buildRankedLeaderboard({
    entries: [
      { playerId: 'p1', playerName: 'Jugador 1', roundScore: 300, totalScore: 300, isHost: true },
      { playerId: 'p2', playerName: 'Jugador 2', roundScore: 300, totalScore: 300, isHost: false },
      { playerId: 'p3', playerName: 'Jugador 3', roundScore: 200, totalScore: 200, isHost: false },
    ],
    stopReason: 'stop',
    stoppedByPlayerId: 'p3',
  });

  const byId = Object.fromEntries(board.map((b) => [b.playerId, b]));
  assert.equal(byId.p1.rank, 1);
  assert.equal(byId.p2.rank, 1);
  assert.equal(byId.p3.rank, 3);
  assert.equal(byId.p3.wonTiebreak, false);
});

test('buildRankedLeaderboard — 4 players: P1 & P2 tied #1, P3 & P4 tied at 200 pts where P4 pressed STOP -> P4=#3, P3=#4', () => {
  const board = buildRankedLeaderboard({
    entries: [
      { playerId: 'p1', playerName: 'Jugador 1', roundScore: 400, totalScore: 400, isHost: true },
      { playerId: 'p2', playerName: 'Jugador 2', roundScore: 400, totalScore: 400, isHost: false },
      { playerId: 'p3', playerName: 'Jugador 3', roundScore: 200, totalScore: 200, isHost: false },
      { playerId: 'p4', playerName: 'Jugador 4', roundScore: 200, totalScore: 200, isHost: false },
    ],
    stopReason: 'stop',
    stoppedByPlayerId: 'p4',
  });

  const byId = Object.fromEntries(board.map((b) => [b.playerId, b]));
  assert.equal(byId.p1.rank, 1);
  assert.equal(byId.p2.rank, 1);
  assert.equal(byId.p4.rank, 3);
  assert.equal(byId.p4.wonTiebreak, true);
  assert.equal(byId.p3.rank, 4);
  assert.equal(byId.p3.wonTiebreak, false);
});

test('buildRankedLeaderboard — 3 players all tied at 300 pts where P3 pressed STOP -> P3=#1, P1=#2, P2=#2', () => {
  const board = buildRankedLeaderboard({
    entries: [
      { playerId: 'p1', playerName: 'Jugador 1', roundScore: 300, totalScore: 300, isHost: true },
      { playerId: 'p2', playerName: 'Jugador 2', roundScore: 300, totalScore: 300, isHost: false },
      { playerId: 'p3', playerName: 'Jugador 3', roundScore: 300, totalScore: 300, isHost: false },
    ],
    stopReason: 'stop',
    stoppedByPlayerId: 'p3',
  });

  const byId = Object.fromEntries(board.map((b) => [b.playerId, b]));
  assert.equal(byId.p3.rank, 1);
  assert.equal(byId.p3.wonTiebreak, true);
  assert.equal(byId.p1.rank, 2);
  assert.equal(byId.p2.rank, 2);
});

test('disallowSameWordAcrossCategories invalidates repeated words (0 pts) without penalizing other players', () => {
  const res = scoreRoundLocal({
    categories: ['Nombre', 'Color', 'Cosa'],
    letter: 'A',
    validateLetter: true,
    disallowSameWordAcrossCategories: true,
    players: [
      { id: 'p1', name: 'Oscar' },
      { id: 'p2', name: 'Sofía' },
    ],
    answersByPlayer: {
      p1: { Nombre: 'Ana', Color: 'Azul', Cosa: 'AZUL' },
      p2: { Nombre: 'Andrés', Color: 'Amarillo', Cosa: 'Azul' },
    },
  });

  const colorEntries = res.categoryResults.find((c) => c.category === 'Color')!.entries;
  const cosaEntries = res.categoryResults.find((c) => c.category === 'Cosa')!.entries;

  // p1 gets 100 in Nombre, 100 in Color ("Azul" 1st time), and 0 in Cosa ("AZUL" repeated)
  assert.equal(colorEntries.find((e) => e.playerId === 'p1')?.points, 100);
  assert.equal(cosaEntries.find((e) => e.playerId === 'p1')?.points, 0);
  assert.equal(cosaEntries.find((e) => e.playerId === 'p1')?.reason, 'invalid');
  assert.equal(
    cosaEntries.find((e) => e.playerId === 'p1')?.invalidDetail,
    'Ya la usaste en Color'
  );
  assert.equal(res.roundScores.p1, 200);

  // p2 legitimately wrote "Azul" in Cosa -> still gets 100 pts (not penalized by p1's invalid repeat)
  assert.equal(cosaEntries.find((e) => e.playerId === 'p2')?.points, 100);
  assert.equal(cosaEntries.find((e) => e.playerId === 'p2')?.reason, 'unique');
  assert.equal(res.roundScores.p2, 300);
});

test('allows same word across categories when disallowSameWordAcrossCategories is false', () => {
  const res = scoreRoundLocal({
    categories: ['Color', 'Cosa'],
    letter: 'A',
    validateLetter: true,
    disallowSameWordAcrossCategories: false,
    players: [{ id: 'p1', name: 'Oscar' }],
    answersByPlayer: {
      p1: { Color: 'Azul', Cosa: 'Azul' },
    },
  });

  assert.equal(res.roundScores.p1, 200);
});

test('resolveDebateOutcome requires strict majority of invalid votes; ties keep word valid', () => {
  assert.equal(resolveDebateOutcome({ p1: 'invalid', p2: 'valid' }), 'approved');
  assert.equal(
    resolveDebateOutcome({ p1: 'invalid', p2: 'valid', p3: 'valid' }),
    'approved'
  );
  assert.equal(
    resolveDebateOutcome({ p1: 'invalid', p2: 'invalid', p3: 'valid' }),
    'rejected'
  );
  assert.equal(resolveDebateOutcome({}), 'approved');
});

test('applyDebateRejectionToResults zeroes EVERY player with the same word and recalculates leaderboard', () => {
  const scored = scoreRoundLocal({
    categories: ['Animal', 'Fruta'],
    letter: 'M',
    validateLetter: true,
    players: [
      { id: 'p1', name: 'Oscar' },
      { id: 'p2', name: 'Sofía' },
      { id: 'p3', name: 'Mateo' },
    ],
    answersByPlayer: {
      // p1 and p2 both wrote "Morsa" (50 each); p3 wrote "Mono" (100)
      p1: { Animal: 'Morsa', Fruta: 'Mango' }, // 50 + 100 = 150
      p2: { Animal: 'morsa', Fruta: 'Manzana' }, // 50 + 100 = 150
      p3: { Animal: 'Mono', Fruta: 'Melón' }, // 100 + 100 = 200
    },
    hintsUsedByPlayer: { p1: 1, p2: 0, p3: 0 },
    hintPenaltyPoints: 25,
  });

  const initialResults: RoundResults = {
    roundNumber: 1,
    totalRounds: 3,
    letter: 'M',
    stopReason: 'stop',
    stoppedByName: 'Oscar',
    stoppedByPlayerId: 'p1',
    categoryResults: scored.categoryResults,
    roundScores: scored.roundScores,
    leaderboard: buildRankedLeaderboard({
      entries: [
        {
          playerId: 'p1',
          playerName: 'Oscar',
          roundScore: scored.roundScores.p1, // 125
          totalScore: 200 + scored.roundScores.p1, // 325
          hintsUsed: 1,
          hintPenalty: 25,
          isHost: true,
        },
        {
          playerId: 'p2',
          playerName: 'Sofía',
          roundScore: scored.roundScores.p2, // 150
          totalScore: 200 + scored.roundScores.p2, // 350
          hintsUsed: 0,
          hintPenalty: 0,
          isHost: false,
        },
        {
          playerId: 'p3',
          playerName: 'Mateo',
          roundScore: scored.roundScores.p3, // 200
          totalScore: 100 + scored.roundScores.p3, // 300
          hintsUsed: 0,
          hintPenalty: 0,
          isHost: false,
        },
      ],
      stopReason: 'stop',
      stoppedByPlayerId: 'p1',
    }),
    isFinalRound: false,
    validatedBy: 'gemini',
  };

  const { updatedResults, scoreDeltas, affectedPlayerIds } =
    applyDebateRejectionToResults({
      results: initialResults,
      category: 'Animal',
      word: 'Morsa',
    });

  // Both p1 and p2 had "Morsa"/"morsa" -> BOTH drop to 0 pts in Animal
  assert.deepEqual(affectedPlayerIds.sort(), ['p1', 'p2']);
  assert.equal(scoreDeltas.p1, -50);
  assert.equal(scoreDeltas.p2, -50);
  assert.equal(scoreDeltas.p3, 0);

  const animalEntries = updatedResults.categoryResults[0].entries;
  assert.equal(animalEntries.find((e) => e.playerId === 'p1')?.points, 0);
  assert.equal(animalEntries.find((e) => e.playerId === 'p1')?.reason, 'invalid');
  assert.equal(animalEntries.find((e) => e.playerId === 'p2')?.points, 0);
  assert.equal(animalEntries.find((e) => e.playerId === 'p2')?.reason, 'invalid');
  assert.equal(animalEntries.find((e) => e.playerId === 'p3')?.points, 100);

  // p1 had 100 (Mango) - 25 (hintPenalty) = 75 -> total 275
  // p2 had 100 (Manzana) -> total 300
  // p3 stayed at 200 -> total 300 (ties with p2 at #1!)
  assert.equal(updatedResults.roundScores.p1, 75);
  assert.equal(updatedResults.roundScores.p2, 100);
  assert.equal(updatedResults.roundScores.p3, 200);

  const byId = Object.fromEntries(
    updatedResults.leaderboard.map((e) => [e.playerId, e])
  );
  assert.equal(byId.p2.totalScore, 300);
  assert.equal(byId.p3.totalScore, 300);
  assert.equal(byId.p2.rank, 1);
  assert.equal(byId.p3.rank, 1);
  assert.equal(byId.p1.totalScore, 275);
  assert.equal(byId.p1.rank, 3);
  assert.equal(updatedResults.debatedOutcomes?.['animal::morsa'], 'rejected');
});
