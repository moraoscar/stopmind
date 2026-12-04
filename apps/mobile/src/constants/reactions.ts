import { ReactionId } from '@stopmind/shared';

export interface ReactionOption {
  id: ReactionId;
  emoji: string;
  label: string;
  tintBg: string;
  tintBorder: string;
}

export const REACTION_OPTIONS: readonly ReactionOption[] = [
  {
    id: 'happy',
    emoji: '😄',
    label: 'Feliz',
    tintBg: '#FEF3C7',
    tintBorder: '#FCD34D',
  },
  {
    id: 'sad',
    emoji: '😢',
    label: 'Triste',
    tintBg: '#E0F2FE',
    tintBorder: '#7DD3FC',
  },
  {
    id: 'peeking',
    emoji: '🫣',
    label: 'Espiando',
    tintBg: '#F3E8FF',
    tintBorder: '#D8B4FE',
  },
  {
    id: 'hourglass',
    emoji: '⏳',
    label: 'Apúrate',
    tintBg: '#FFEDD5',
    tintBorder: '#FDBA74',
  },
  {
    id: 'celebrate',
    emoji: '🎉',
    label: 'Celebración',
    tintBg: '#D1FAE5',
    tintBorder: '#6EE7B7',
  },
] as const;

export const REACTION_MAP: Record<ReactionId, ReactionOption> = {
  happy: REACTION_OPTIONS[0],
  sad: REACTION_OPTIONS[1],
  peeking: REACTION_OPTIONS[2],
  hourglass: REACTION_OPTIONS[3],
  celebrate: REACTION_OPTIONS[4],
};

/** How long a reaction replaces the player's rank badge in the leaderboard */
export const REACTION_DISPLAY_MS = 3800;

/** Minimum interval between reactions per player (anti-spam) */
export const REACTION_COOLDOWN_MS = 800;
