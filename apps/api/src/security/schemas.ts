import { z } from 'zod';
import { canonicalizeInput } from '@stopmind/shared';

// Strict multilingual word whitelist (ES/EN/PT) — neutralizes LLM01 Prompt Injection
// (no quotes, braces, colons, newlines, brackets, or instruction punctuation)
const SAFE_WORD_REGEX = /^[a-zA-ZáéíóúüñãõâêîôûàçÁÉÍÓÚÜÑÃÕÂÊÎÔÛÀÇ\s'-]{1,32}$/;
const SAFE_CATEGORY_REGEX = /^[a-zA-ZáéíóúüñãõâêîôûàçÁÉÍÓÚÜÑÃÕÂÊÎÔÛÀÇ\s/'-]{2,32}$/;
const SAFE_LETTER_REGEX = /^[A-ZÑ]$/;
const LanguageSchema = z.enum(['es', 'en', 'pt']).optional().default('es');

const canonicalString = (maxLen: number) =>
  z
    .string()
    .transform((v) => canonicalizeInput(v))
    .pipe(z.string().min(1).max(maxLen));

export const ValidateWordItemSchema = z
  .object({
    id: z.number().int().min(0).max(50),
    category: canonicalString(32).pipe(
      z.string().regex(SAFE_CATEGORY_REGEX, 'Categoría con caracteres no permitidos')
    ),
    word: canonicalString(32).pipe(
      z.string().regex(SAFE_WORD_REGEX, 'Palabra con caracteres no permitidos')
    ),
    letter: z
      .string()
      .transform((v) => canonicalizeInput(v).toUpperCase())
      .pipe(z.string().regex(SAFE_LETTER_REGEX))
      .optional(),
  })
  .strict();

export const ValidateRoundRequestSchema = z
  .object({
    items: z.array(ValidateWordItemSchema).min(1).max(20),
    lang: LanguageSchema,
  })
  .strict();

export const HintRequestSchema = z
  .object({
    category: canonicalString(32).pipe(
      z.string().regex(SAFE_CATEGORY_REGEX, 'Categoría inválida')
    ),
    letter: z
      .string()
      .transform((v) => canonicalizeInput(v).toUpperCase())
      .pipe(z.string().regex(SAFE_LETTER_REGEX)),
    lang: LanguageSchema,
  })
  .strict();

export const DefineWordRequestSchema = z
  .object({
    category: canonicalString(32).pipe(
      z.string().regex(SAFE_CATEGORY_REGEX, 'Categoría inválida')
    ),
    word: canonicalString(32).pipe(
      z.string().regex(SAFE_WORD_REGEX, 'Palabra con caracteres no permitidos')
    ),
    lang: LanguageSchema,
  })
  .strict();

export const KpiEventRequestSchema = z
  .object({
    event: z.enum([
      'room_created_online',
      'room_created_lan',
      'game_started_online',
      'game_started_lan',
      'game_started_solo',
      'debate_started',
      'debate_approved',
      'debate_rejected',
    ]),
  })
  .strict();

// Zero-Trust deterministic schema for Gemini JSON output (OWASP LLM05 & API10)
export const GeminiOutputSchema = z
  .object({
    items: z
      .array(
        z.object({
          id: z.number().int().min(0).max(50),
          valid: z.boolean(),
          reason: z
            .string()
            .optional()
            .transform((v) =>
              v
                ? canonicalizeInput(v)
                    .replace(/[<>"'`{}[\]]/g, '')
                    .slice(0, 48)
                : ''
            ),
        })
      )
      .max(25),
  })
  .strict();

export const GeminiDefinitionOutputSchema = z.object({
  exists: z.boolean().optional().default(true),
  definition: z
    .string()
    .transform((v) =>
      canonicalizeInput(v)
        .replace(/[<>"'`{}[\]]/g, '')
        .slice(0, 240)
    ),
});

export const MAX_PAYLOAD_BYTES = 4096; // 4 KB hard ceiling (OWASP API4 / LLM10)
