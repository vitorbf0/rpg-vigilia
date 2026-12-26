import { z } from 'zod';
import type { ClassOption } from '../content/schema';
import {
  LIMITE_APARENCIA,
  LIMITE_HISTORIA,
  LIMITE_ITEM_NARRATIVO_CLASSE,
  MAX_ITENS_NARRATIVOS_CLASSE,
  type ClassePersonalizada,
} from '../game/character';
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

/**
 * Assistência opcional de criação (Fase 1B.1). Nenhum schema aqui devolve
 * regra, atributo ou efeito: apenas texto narrativo e a escolha de um pacote
 * mecânico já existente.
 */
export const creationAppearanceSchema = z.object({
  texto: z
    .string()
    .trim()
    .min(2, `"texto" deve ter de 2 a ${LIMITE_APARENCIA} caracteres.`)
    .max(LIMITE_APARENCIA, `"texto" deve ter de 2 a ${LIMITE_APARENCIA} caracteres.`),
});

export const creationHistorySchema = z.object({
  texto: z
    .string()
    .trim()
    .min(2, `"texto" deve ter de 2 a ${LIMITE_HISTORIA} caracteres.`)
    .max(LIMITE_HISTORIA, `"texto" deve ter de 2 a ${LIMITE_HISTORIA} caracteres.`),
});

const creationItemNarrativoSchema = z
  .string()
  .trim()
  .min(
    2,
    `cada item deve ter de 2 a ${LIMITE_ITEM_NARRATIVO_CLASSE} caracteres (sem números ou efeitos mecânicos).`,
  )
  .max(
    LIMITE_ITEM_NARRATIVO_CLASSE,
    `cada item deve ter de 2 a ${LIMITE_ITEM_NARRATIVO_CLASSE} caracteres (sem números ou efeitos mecânicos).`,
  );

/**
 * Schema da proposta de classe personalizada: o `pacoteId` precisa ser uma das
 * classes base disponíveis; `forte` e `fraco` são copiados do pacote local,
 * nunca inventados pela IA.
 */
export function buildCreationClassSchema(
  classes: readonly Pick<ClassOption, 'id' | 'forte' | 'fraco'>[],
) {
  const porId = new Map(classes.map((classe) => [classe.id, classe]));
  const ids = classes.map((classe) => classe.id).join(', ');
  return z
    .object({
      nome: z
        .string()
        .trim()
        .min(2, '"nome" deve ter de 2 a 40 caracteres.')
        .max(40, '"nome" deve ter de 2 a 40 caracteres.'),
      descricao: z
        .string()
        .trim()
        .min(20, '"descricao" deve ter de 20 a 240 caracteres, sem números ou efeitos mecânicos.')
        .max(240, '"descricao" deve ter de 20 a 240 caracteres, sem números ou efeitos mecânicos.'),
      pacoteId: z
        .string()
        .trim()
        .superRefine((valor, ctx) => {
          if (!porId.has(valor)) {
            ctx.addIssue({
              code: 'custom',
              message: `"pacoteId" inválido: "${valor}". Use exatamente um destes IDs: ${ids}.`,
            });
          }
        }),
      armasIniciais: z
        .array(creationItemNarrativoSchema)
        .min(1, `"armasIniciais" deve ter de 1 a ${MAX_ITENS_NARRATIVOS_CLASSE} itens.`)
        .max(
          MAX_ITENS_NARRATIVOS_CLASSE,
          `"armasIniciais" deve ter de 1 a ${MAX_ITENS_NARRATIVOS_CLASSE} itens.`,
        ),
      magiasIniciais: z
        .array(creationItemNarrativoSchema)
        .max(
          MAX_ITENS_NARRATIVOS_CLASSE,
          `"magiasIniciais" deve ter de 0 a ${MAX_ITENS_NARRATIVOS_CLASSE} itens.`,
        ),
    })
    .transform((proposta): ClassePersonalizada => {
      const pacote = porId.get(proposta.pacoteId);
      if (!pacote) {
        throw new Error('Pacote inválido depois da validação.');
      }
      return {
        nome: proposta.nome,
        descricao: proposta.descricao,
        pacoteId: proposta.pacoteId,
        forte: pacote.forte,
        fraco: pacote.fraco,
        armasIniciais: proposta.armasIniciais,
        magiasIniciais: proposta.magiasIniciais,
      };
    });
}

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
