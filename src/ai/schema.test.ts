import { describe, expect, it } from 'vitest';
import { dmDecisionSchema, dmOutcomeSchema } from './schema';

const SUGESTOES = [
  { rotulo: 'Percepção', acao: 'Reparo no pano que ela usa para secar as mãos.' },
  { rotulo: 'Sem teste', acao: 'Deixo uma moeda de prata no balcão.' },
];

describe('dmDecisionSchema', () => {
  it('normaliza perícia e dificuldade para os IDs canônicos e aceita teste nulo', () => {
    const comTeste = dmDecisionSchema.parse({
      narracao: 'Odila ergue os olhos devagar e mede você antes de responder.',
      teste_proposto: { pericia: 'Persuasão', dificuldade: 'Média' },
      sugestoes: SUGESTOES,
    });
    const semTeste = dmDecisionSchema.parse({
      narracao: 'Odila ergue os olhos devagar e mede você antes de responder.',
      teste_proposto: null,
      sugestoes: SUGESTOES,
    });

    expect(comTeste.teste_proposto).toEqual({ pericia: 'persuasao', dificuldade: 'media' });
    expect(semTeste.teste_proposto).toBeNull();
  });

  it('aceita ID canônico e dificuldade sem acento', () => {
    const parsed = dmDecisionSchema.parse({
      narracao: 'Odila ergue os olhos devagar e mede você antes de responder.',
      teste_proposto: { pericia: 'intimidacao', dificuldade: 'muito dificil' },
      sugestoes: SUGESTOES,
    });

    expect(parsed.teste_proposto).toEqual({ pericia: 'intimidacao', dificuldade: 'muito_dificil' });
  });

  it('rejeita perícia fora do catálogo citando as permitidas', () => {
    const result = dmDecisionSchema.safeParse({
      narracao: 'Odila ergue os olhos devagar e mede você antes de responder.',
      teste_proposto: { pericia: 'Religião', dificuldade: 'media' },
      sugestoes: SUGESTOES,
    });

    expect(result.success).toBe(false);
    const messages = result.success ? '' : result.error.issues.map((issue) => issue.message).join(' ');
    expect(messages).toContain('Perícia inválida');
    expect(messages).toContain('percepcao');
  });

  it('exige 2 a 4 sugestões e narração com tamanho mínimo', () => {
    expect(
      dmDecisionSchema.safeParse({
        narracao: 'curta',
        teste_proposto: null,
        sugestoes: SUGESTOES,
      }).success,
    ).toBe(false);
    expect(
      dmDecisionSchema.safeParse({
        narracao: 'Odila ergue os olhos devagar e mede você antes de responder.',
        teste_proposto: null,
        sugestoes: [SUGESTOES[0]],
      }).success,
    ).toBe(false);
  });
});

describe('dmOutcomeSchema', () => {
  it('valida narração e sugestões sem campo de teste', () => {
    const parsed = dmOutcomeSchema.parse({
      narracao: 'Odila solta o pano e, por um instante, quase sorri.',
      sugestoes: SUGESTOES,
    });

    expect(parsed.narracao).toContain('Odila solta o pano');
    expect('teste_proposto' in parsed).toBe(false);
  });
});
