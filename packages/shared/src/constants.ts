import { AppLanguage, GameConfig } from './types';

export const DEFAULT_CATEGORIES_BY_LANG: Record<AppLanguage, string[]> = {
  es: [
    'Nombre',
    'Apellido',
    'Animal',
    'Cosa',
    'Color',
    'Lugar',
    'Fruta',
  ],
  en: [
    'Name',
    'Last Name',
    'Animal',
    'Thing',
    'Color',
    'Place',
    'Fruit',
  ],
  pt: [
    'Nome',
    'Sobrenome',
    'Animal',
    'Objeto',
    'Cor',
    'Lugar',
    'Fruta',
  ],
};

export const BONUS_CATEGORIES_BY_LANG: Record<AppLanguage, string[]> = {
  es: [
    'País o Ciudad',
    'Comida',
    'Profesión',
    'Película o Serie',
    'Marca',
    'Deporte',
    'Cantante o Banda',
  ],
  en: [
    'Country or City',
    'Food',
    'Profession',
    'Movie or Series',
    'Brand',
    'Sport',
    'Singer or Band',
  ],
  pt: [
    'País ou Cidade',
    'Comida',
    'Profissão',
    'Filme ou Série',
    'Marca',
    'Esporte',
    'Cantor ou Banda',
  ],
};

export const DEFAULT_CATEGORIES: string[] = [...DEFAULT_CATEGORIES_BY_LANG.es];

export const BONUS_CATEGORIES: string[] = [...BONUS_CATEGORIES_BY_LANG.es];

export const TIME_PRESETS: { label: string; seconds: number }[] = [
  { label: '30 seg', seconds: 30 },
  { label: '45 seg', seconds: 45 },
  { label: '1 min', seconds: 60 },
  { label: '1:30 min', seconds: 90 },
  { label: '2 min', seconds: 120 },
  { label: '3 min', seconds: 180 },
];

export const STOP_ALPHABET = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J',
  'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V',
];

export const FULL_SPANISH_ALPHABET = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'Ñ', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
];

export const FULL_LATIN_ALPHABET = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
];

export const STOP_ALPHABET_BY_LANG: Record<AppLanguage, string[]> = {
  es: [...STOP_ALPHABET],
  en: [
    'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K',
    'L', 'M', 'N', 'O', 'P', 'R', 'S', 'T', 'U', 'V', 'W',
  ],
  pt: [...STOP_ALPHABET],
};

export const FULL_ALPHABET_BY_LANG: Record<AppLanguage, string[]> = {
  es: [...FULL_SPANISH_ALPHABET],
  en: [...FULL_LATIN_ALPHABET],
  pt: [...FULL_LATIN_ALPHABET],
};

export function getDefaultCategoriesForLanguage(lang: AppLanguage): string[] {
  return [...(DEFAULT_CATEGORIES_BY_LANG[lang] ?? DEFAULT_CATEGORIES_BY_LANG.es)];
}

export function getBonusCategoriesForLanguage(lang: AppLanguage): string[] {
  return [...(BONUS_CATEGORIES_BY_LANG[lang] ?? BONUS_CATEGORIES_BY_LANG.es)];
}

export function getStopAlphabetForLanguage(lang: AppLanguage): string[] {
  return [...(STOP_ALPHABET_BY_LANG[lang] ?? STOP_ALPHABET)];
}

export function getFullAlphabetForLanguage(lang: AppLanguage): string[] {
  return [...(FULL_ALPHABET_BY_LANG[lang] ?? FULL_SPANISH_ALPHABET)];
}

export const DEFAULT_CONFIG: GameConfig = {
  categories: [...DEFAULT_CATEGORIES],
  allowedLetters: [...STOP_ALPHABET],
  timeLimitSeconds: 60,
  totalRounds: 3,
  validateLetter: true,
  disallowSameWordAcrossCategories: false,
  aiValidation: true,
  debateEnabled: true,
  letterRoulette: false,
  language: 'es',
  soloBotEnabled: false,
  soloBotDifficulty: 'medium',
  soloBotCount: 1,
  hintsEnabled: true,
  hintPenaltyMode: 'points',
  hintPenaltyPoints: 20,
  hintLockSeconds: 15,
};

export const DEFAULT_SERVER_PORT = 3001;
