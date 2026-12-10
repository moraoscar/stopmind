import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_CONFIG,
  getDefaultCategoriesForLanguage,
  getStopAlphabetForLanguage,
  normalizeWord,
  sanitizeConfig,
} from '@stopmind/shared';
import {
  EN_TRANSLATIONS,
  ES_TRANSLATIONS,
  PT_TRANSLATIONS,
  translate,
} from '../i18n/translations';
import {
  createSoloBots,
  generateBotRoundPlan,
  getBotAnswersAtTime,
} from '../utils/soloBotEngine';
import { getMultilingualOfflineWords } from '../utils/wordBank';

test('i18n catalogs (es/en/pt) have 100% matching keys and non-empty strings', () => {
  const esKeys = Object.keys(ES_TRANSLATIONS).sort();
  const enKeys = Object.keys(EN_TRANSLATIONS).sort();
  const ptKeys = Object.keys(PT_TRANSLATIONS).sort();

  assert.deepEqual(enKeys, esKeys);
  assert.deepEqual(ptKeys, esKeys);

  for (const key of esKeys as (keyof typeof ES_TRANSLATIONS)[]) {
    assert.ok(ES_TRANSLATIONS[key].trim().length > 0, `Empty es key: ${key}`);
    assert.ok(EN_TRANSLATIONS[key].trim().length > 0, `Empty en key: ${key}`);
    assert.ok(PT_TRANSLATIONS[key].trim().length > 0, `Empty pt key: ${key}`);
  }

  assert.equal(
    translate('en', 'play.roundBadge', { current: 2, total: 5 }),
    'Round 2/5'
  );
  assert.equal(translate('pt', 'results.finalTitle'), 'Resultados Finais');
  assert.equal(translate('es', 'home.playBtn'), 'JUGAR');
});

test('v1.3.0 config defaults: letterRoulette is false, language defaults to es, soloBot defaults to false', () => {
  assert.equal(DEFAULT_CONFIG.letterRoulette, false);
  assert.equal(DEFAULT_CONFIG.language, 'es');
  assert.equal(DEFAULT_CONFIG.soloBotEnabled, false);
  assert.equal(DEFAULT_CONFIG.debateEnabled, true);

  const sanitized = sanitizeConfig({
    language: 'pt',
    letterRoulette: true,
    soloBotEnabled: true,
    soloBotDifficulty: 'hard',
    soloBotCount: 99,
  });
  assert.equal(sanitized.language, 'pt');
  assert.equal(sanitized.letterRoulette, true);
  assert.equal(sanitized.soloBotEnabled, true);
  assert.equal(sanitized.soloBotDifficulty, 'hard');
  assert.equal(sanitized.soloBotCount, 3); // Clamped to max 3
});

test('localized categories, alphabets, and EN/PT offline word banks work cleanly', () => {
  assert.equal(getDefaultCategoriesForLanguage('en')[0], 'Name');
  assert.equal(getDefaultCategoriesForLanguage('pt')[0], 'Nome');
  assert.ok(getStopAlphabetForLanguage('en').includes('W'));
  assert.ok(getMultilingualOfflineWords('en', 'Animal', 'M').length >= 3);
  assert.ok(getMultilingualOfflineWords('pt', 'Fruta', 'M').length >= 3);
});

test('Solo vs Bot engine generates realistic localized plans, respects time cutoffs and cross-category uniqueness', () => {
  const enBots = createSoloBots(2, 'hard', 'en');
  assert.equal(enBots.length, 2);
  assert.equal(enBots[0].name, 'Maya Bot');
  assert.equal(enBots[1].name, 'Liam Bot');

  let seed = 0.25;
  const deterministicRng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const categories = getDefaultCategoriesForLanguage('en');
  const plan = generateBotRoundPlan({
    bot: enBots[0],
    categories,
    letter: 'M',
    timeLimitSeconds: 60,
    lang: 'en',
    disallowSameWordAcrossCategories: true,
    rng: deterministicRng,
  });

  assert.ok(plan.steps.length >= 5, 'Hard bot should fill most categories');
  const normalizedValues = Object.values(plan.answers).map((w) =>
    normalizeWord(w)
  );
  assert.equal(
    new Set(normalizedValues).size,
    normalizedValues.length,
    'Bot must not repeat normalized words across categories when rule is active'
  );

  // At t=0 no words are finished yet; after all steps, all words are present
  assert.deepEqual(getBotAnswersAtTime(plan, 0), {});
  const afterAll = getBotAnswersAtTime(plan, 60_000);
  assert.equal(Object.keys(afterAll).length, plan.steps.length);
});
