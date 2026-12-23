import { z } from 'zod';

export const dificuldadeSchema = z.enum(['facil', 'media', 'dificil', 'muito_dificil']);

export const dmTestSchema = z.object({
  pericia: z.string().trim().min(2).max(32),
  dificuldade: dificuldadeSchema,
});

export const dmSuggestionSchema = z.object({
  rotulo: z.string().trim().min(2).max(32),
  acao: z.string().trim().min(6).max(180),
});

/**
 * Um turno da "Mesa de prova". O Mestre só pode devolver narrativa,
 * uma proposta de teste e sugestões. Nenhum efeito de estado existe aqui.
 */
export const dmResponseSchema = z.object({
  narracao: z.string().trim().min(20).max(2400),
  teste_proposto: dmTestSchema
    .nullish()
    .transform((value) => value ?? null),
  sugestoes: z.array(dmSuggestionSchema).min(2).max(4),
});

export const connectionTestSchema = z.object({
  ok: z.literal(true),
  mensagem: z.string().trim().min(1).max(160),
});

export type Dificuldade = z.infer<typeof dificuldadeSchema>;
export type DmTest = z.infer<typeof dmTestSchema>;
export type DmSuggestion = z.infer<typeof dmSuggestionSchema>;
export type DmResponse = z.infer<typeof dmResponseSchema>;
export type ConnectionTestResult = z.infer<typeof connectionTestSchema>;

export const DIFICULDADE_LABEL: Record<Dificuldade, string> = {
  facil: 'Fácil',
  media: 'Média',
  dificil: 'Difícil',
  muito_dificil: 'Muito difícil',
};
