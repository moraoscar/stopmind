import {
  AppLanguage,
  BotDifficulty,
  normalizeWord,
} from '@stopmind/shared';
import { getOfflineWordCandidates } from './hintProvider';

export interface SoloBotProfile {
  id: string;
  name: string;
  avatarId: string;
  avatarBg: string;
  difficulty: BotDifficulty;
}

export interface BotCategoryStep {
  category: string;
  word: string;
  delayMs: number;
}

export interface BotRoundPlan {
  botId: string;
  botName: string;
  answers: Record<string, string>;
  steps: BotCategoryStep[];
  /** Milliseconds from round start when the bot presses STOP, or null if it waits for timeout */
  stopAtMs: number | null;
}

interface BotRosterSeed {
  name: Record<AppLanguage, string>;
  avatarId: string;
  avatarBg: string;
}

const BOT_ROSTER: BotRosterSeed[] = [
  {
    name: { es: 'Sofía Bot', en: 'Maya Bot', pt: 'Luiza Bot' },
    avatarId: 'joven_f',
    avatarBg: 'teal',
  },
  {
    name: { es: 'Mateo Bot', en: 'Liam Bot', pt: 'Lucas Bot' },
    avatarId: 'adulto_m',
    avatarBg: 'amber',
  },
  {
    name: { es: 'Valeria Bot', en: 'Chloe Bot', pt: 'Bia Bot' },
    avatarId: 'nina',
    avatarBg: 'pink',
  },
];

const DIFFICULTY_TUNING: Record<
  BotDifficulty,
  {
    minFillRatio: number;
    maxFillRatio: number;
    stopProbability: number;
    minStopFraction: number;
    maxStopFraction: number;
    preferRareChance: number;
  }
> = {
  easy: {
    minFillRatio: 0.5,
    maxFillRatio: 0.72,
    stopProbability: 0.2,
    minStopFraction: 0.84,
    maxStopFraction: 0.96,
    preferRareChance: 0.15,
  },
  medium: {
    minFillRatio: 0.74,
    maxFillRatio: 0.9,
    stopProbability: 0.55,
    minStopFraction: 0.65,
    maxStopFraction: 0.86,
    preferRareChance: 0.45,
  },
  hard: {
    minFillRatio: 0.9,
    maxFillRatio: 1.0,
    stopProbability: 0.82,
    minStopFraction: 0.48,
    maxStopFraction: 0.7,
    preferRareChance: 0.75,
  },
};

export function createSoloBots(
  count: number,
  difficulty: BotDifficulty,
  lang: AppLanguage = 'es'
): SoloBotProfile[] {
  const safeCount = Math.max(1, Math.min(BOT_ROSTER.length, Math.floor(count)));
  return BOT_ROSTER.slice(0, safeCount).map((seed, idx) => ({
    id: `bot_${idx + 1}`,
    name: seed.name[lang] ?? seed.name.es,
    avatarId: seed.avatarId,
    avatarBg: seed.avatarBg,
    difficulty,
  }));
}

export function generateBotRoundPlan(params: {
  bot: SoloBotProfile;
  categories: string[];
  letter: string;
  timeLimitSeconds: number;
  lang?: AppLanguage;
  disallowSameWordAcrossCategories?: boolean;
  rng?: () => number;
}): BotRoundPlan {
  const {
    bot,
    categories,
    letter,
    timeLimitSeconds,
    lang = 'es',
    disallowSameWordAcrossCategories = false,
    rng = Math.random,
  } = params;

  const tuning = DIFFICULTY_TUNING[bot.difficulty] ?? DIFFICULTY_TUNING.medium;
  const totalMs = Math.max(15, timeLimitSeconds) * 1000;

  // Decide how many categories this bot will attempt to fill
  const fillRatio =
    tuning.minFillRatio + rng() * (tuning.maxFillRatio - tuning.minFillRatio);
  const targetFillCount = Math.max(
    1,
    Math.min(categories.length, Math.round(categories.length * fillRatio))
  );

  // Shuffle category indices to pick which ones get filled and in what order
  const indices = categories.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const chosenCategories = indices
    .slice(0, targetFillCount)
    .map((idx) => categories[idx]);

  const usedWords = new Set<string>();
  const answers: Record<string, string> = {};
  const filledPairs: { category: string; word: string }[] = [];

  for (const cat of chosenCategories) {
    const candidates = getOfflineWordCandidates(cat, letter, lang);
    if (candidates.length === 0) continue;

    const available = disallowSameWordAcrossCategories
      ? candidates.filter((w) => !usedWords.has(normalizeWord(w)))
      : candidates;
    if (available.length === 0) continue;

    let pickIndex = 0;
    if (available.length > 1) {
      const preferRare = rng() < tuning.preferRareChance;
      if (preferRare) {
        const start = Math.floor(available.length / 2);
        pickIndex = start + Math.floor(rng() * (available.length - start));
      } else {
        const end = Math.max(1, Math.ceil(available.length / 2));
        pickIndex = Math.floor(rng() * end);
      }
    }

    const picked = available[pickIndex] ?? available[0];
    answers[cat] = picked;
    usedWords.add(normalizeWord(picked));
    filledPairs.push({ category: cat, word: picked });
  }

  // Compute realistic STOP timing and per-category fill timestamps
  const willPressStop =
    filledPairs.length > 0 && rng() < tuning.stopProbability;
  const stopFraction =
    tuning.minStopFraction +
    rng() * (tuning.maxStopFraction - tuning.minStopFraction);
  const finishWindowMs = Math.max(
    4500,
    Math.round(totalMs * (willPressStop ? stopFraction : 0.92))
  );

  const steps: BotCategoryStep[] = filledPairs.map((pair, idx) => {
    const progress = (idx + 1) / Math.max(1, filledPairs.length);
    const jitter = (rng() - 0.5) * 900;
    const delayMs = Math.max(
      1400,
      Math.min(finishWindowMs - 400, Math.round(finishWindowMs * progress + jitter))
    );
    return {
      category: pair.category,
      word: pair.word,
      delayMs,
    };
  });
  steps.sort((a, b) => a.delayMs - b.delayMs);

  const lastStepMs = steps.length > 0 ? steps[steps.length - 1].delayMs : 0;
  const stopAtMs =
    willPressStop && filledPairs.length >= Math.max(2, Math.floor(categories.length * 0.7))
      ? Math.min(totalMs - 1000, Math.max(finishWindowMs, lastStepMs + 600))
      : null;

  return {
    botId: bot.id,
    botName: bot.name,
    answers,
    steps,
    stopAtMs,
  };
}

/**
 * Returns only the bot answers completed up to `elapsedMs` so if the human player
 * presses STOP early, the bots only score words they had actually finished typing!
 */
export function getBotAnswersAtTime(
  plan: BotRoundPlan,
  elapsedMs: number
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const step of plan.steps) {
    if (step.delayMs <= elapsedMs) {
      out[step.category] = step.word;
    }
  }
  return out;
}
