import { z } from 'zod';
import { normalizarDificuldadeId, normalizarPericiaId } from '../game/rules/catalog';
import { PERICIA_IDS, type DifficultyId, type SkillId } from '../game/rules/types';

const PERICIAS_LISTA = PERICIA_IDS.join(', ');
const DIFICULDADES_LISTA = 'facil, media, dificil, muito_dificil';

/** Perícia normalizada para o ID canônico do Ruleset (aceita ID ou rótulo pt-BR sem acento). */
export const periciaSchema = z
  .string()
  .trim()
  .transform((valor, ctx) => {
    const normalizada = normalizarPericiaId(valor);
    if (!normalizada) {
      ctx.addIssue({
        code: 'custom',
        message: `Perícia inválida: "${valor}". Use um destes IDs canônicos: ${PERICIAS_LISTA}.`,
      });
      return z.NEVER;
    }
    return normalizada;
  })
  .transform((valor) => valor as SkillId);

export const dificuldadeSchema = z
  .string()
  .trim()
  .transform((valor, ctx) => {
    const normalizada = normalizarDificuldadeId(valor);
    if (!normalizada) {
      ctx.addIssue({
        code: 'custom',
        message: `Dificuldade inválida: "${valor}". Use: ${DIFICULDADES_LISTA}.`,
      });
      return z.NEVER;
    }
    return normalizada;
  })
  .transform((valor) => valor as DifficultyId);

export const dmTestSchema = z.object({
  pericia: periciaSchema,
  dificuldade: dificuldadeSchema,
});

export const dmSuggestionSchema = z.object({
  rotulo: z.string().trim().min(2).max(32),
  acao: z.string().trim().min(6).max(180),
});

/**
 * Etapa 1 — Leitura: o Mestre narra a cena, propõe (ou não) um teste e sugere
 * ações. Nenhum resultado mecânico pode vir da IA.
 */
export const dmDecisionSchema = z.object({
  narracao: z.string().trim().min(20).max(2400),
  teste_proposto: dmTestSchema
    .nullish()
    .transform((value) => value ?? null),
  sugestoes: z.array(dmSuggestionSchema).min(2).max(4),
});

/**
 * Etapa 2 — Desfecho: só narração e sugestões; os fatos mecânicos já foram
 * decididos e aplicados pelo Ruleset.
 */
export const dmOutcomeSchema = z.object({
  narracao: z.string().trim().min(20).max(2400),
  sugestoes: z.array(dmSuggestionSchema).min(2).max(4),
});

export const connectionTestSchema = z.object({
  ok: z.literal(true),
  mensagem: z.string().trim().min(1).max(160),
});

export type DmTest = z.infer<typeof dmTestSchema>;
export type DmSuggestion = z.infer<typeof dmSuggestionSchema>;
export type DmDecision = z.infer<typeof dmDecisionSchema>;
export type DmOutcome = z.infer<typeof dmOutcomeSchema>;
export type ConnectionTestResult = z.infer<typeof connectionTestSchema>;

export const DIFICULDADE_LABEL: Record<DifficultyId, string> = {
  facil: 'Fácil',
  media: 'Média',
  dificil: 'Difícil',
  muito_dificil: 'Muito difícil',
};

export const DIFICULDADES_PERMITIDAS: readonly DifficultyId[] = [
  'facil',
  'media',
  'dificil',
  'muito_dificil',
];
