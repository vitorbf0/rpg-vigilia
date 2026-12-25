import { describe, expect, it, vi } from 'vitest';
import { fichaViajantePlaceholder } from './__fixtures__/characterFixture';
import { adjudicarTeste, prepararAdjudicacao, resumirTeste } from './adjudicacao';
import { criarRulesetD20Medio } from './rules/d20Medio';
import type { CheckRequest, EfeitoMecanico, Rng } from './rules/types';
import type { CampaignState } from './schema';

function fixedRng(...values: number[]): Rng {
  const queue = [...values];
  return {
    roll(): number {
      const next = queue.shift();
      if (next === undefined) {
        throw new Error('Sequência de RNG esgotada no teste.');
      }
      return next;
    },
  };
}

function estadoBase(): CampaignState {
  return {
    localAtualId: 'taberna-corvo-torto',
    flags: {},
    personagem: {
      ...fichaViajantePlaceholder,
      condicoes: [...fichaViajantePlaceholder.condicoes],
      inventario: fichaViajantePlaceholder.inventario.map((item) => ({ ...item })),
    },
    missoes: [{ id: 'o-dizimo-de-cinza', estagioAtualId: 'prologo', concluida: false }],
    relacoes: { 'odila-varga': { disposicao: 'desconhecido', nota: 'Ainda não há memória.' } },
  };
}

const PEDIDO: CheckRequest = { pericia: 'percepcao', dificuldade: 'media' };

describe('resumirTeste', () => {
  it('descreve o resultado normal de forma determinística em pt-BR', () => {
    const ruleset = criarRulesetD20Medio(fixedRng(10));
    const resultado = ruleset.resolverTeste(PEDIDO, fichaViajantePlaceholder);

    const resumo = resumirTeste(resultado);

    expect(resumo).toBe(resumirTeste(resultado));
    expect(resumo).toBe(
      'Teste de Percepção (dificuldade média, CD 13): d20 10 +2 (modificador) +2 (proficiência) = total 14 — Sucesso.',
    );
  });

  it('omite proficiência zerada e marca vantagem, dados brutos e crítico', () => {
    const ruleset = criarRulesetD20Medio(fixedRng(20, 4));
    const resultado = ruleset.resolverTeste(
      { pericia: 'atletismo', dificuldade: 'dificil' },
      fichaViajantePlaceholder,
      { vantagens: 1 },
    );

    const resumo = resumirTeste(resultado);

    expect(resumo).toContain('dificuldade difícil, CD 16');
    expect(resumo).toContain('dados 20 e 4, escolhido 20 (vantagem)');
    expect(resumo).toContain('+0 (modificador)');
    expect(resumo).not.toContain('proficiência');
    expect(resumo).toContain('total 20');
    expect(resumo).toContain('Sucesso (crítico natural)');
  });

  it('marca desvantagem e falha crítica', () => {
    const ruleset = criarRulesetD20Medio(fixedRng(18, 1));
    const resultado = ruleset.resolverTeste(PEDIDO, fichaViajantePlaceholder, { desvantagens: 1 });

    const resumo = resumirTeste(resultado);

    expect(resumo).toContain('dados 18 e 1, escolhido 1 (desvantagem)');
    expect(resumo).toContain('Falha (falha crítica)');
  });
});

describe('adjudicarTeste', () => {
  it('resolve com o RNG injetado, chama aplicarEfeitos exatamente uma vez e preserva o estado anterior', () => {
    const ruleset = criarRulesetD20Medio();
    const espiao = vi.spyOn(ruleset, 'aplicarEfeitos');
    const estado = estadoBase();
    const rng = fixedRng(12);

    const { resolucao, estado: proximo } = adjudicarTeste(ruleset, PEDIDO, estado, { rng });

    expect(rng).toBeDefined();
    expect(resolucao).toMatchObject({
      pericia: 'percepcao',
      periciaLabel: 'Percepção',
      dificuldade: 'media',
      cd: 13,
      dados: [12],
      dado: 12,
      modificador: 2,
      proficiencia: 2,
      bonus: 4,
      total: 16,
      modo: 'normal',
      sucesso: true,
      critico: null,
      efeitosAplicados: [],
    });
    expect(resolucao.resumoMecanico).toBe(
      'Teste de Percepção (dificuldade média, CD 13): d20 12 +2 (modificador) +2 (proficiência) = total 16 — Sucesso.',
    );
    expect(espiao).toHaveBeenCalledTimes(1);
    expect(espiao).toHaveBeenCalledWith(estado, []);
    expect(proximo).not.toBe(estado);
    expect(estado.personagem?.pvAtual).toBe(21);
  });

  it('aplica uma lista de efeitos injetada pelo Ruleset uma única vez', () => {
    const ruleset = criarRulesetD20Medio(fixedRng(3));
    const estado = estadoBase();
    const efeitos: EfeitoMecanico[] = [{ tipo: 'pv', delta: -2 }];

    const { resolucao, estado: proximo } = adjudicarTeste(ruleset, { pericia: 'atletismo', dificuldade: 'dificil' }, estado, {
      efeitos,
    });

    expect(resolucao.sucesso).toBe(false);
    expect(resolucao.efeitosAplicados).toEqual(efeitos);
    expect(proximo.personagem?.pvAtual).toBe(19);
    expect(estado.personagem?.pvAtual).toBe(21);
  });

  it('prepara o teste sem consumir RNG, com os mesmos campos do resultado', () => {
    const ruleset = criarRulesetD20Medio(fixedRng());
    const estado = estadoBase();

    const preparo = prepararAdjudicacao(ruleset, PEDIDO, estado);

    expect(preparo).toEqual({
      pericia: 'percepcao',
      periciaLabel: 'Percepção',
      atributo: 'sab',
      dificuldade: 'media',
      cd: 13,
      modificador: 2,
      proficiencia: 2,
      bonus: 4,
      modo: 'normal',
    });
    expect(prepararAdjudicacao(ruleset, PEDIDO, estado, { vantagens: 1 }).modo).toBe('vantagem');
    expect(prepararAdjudicacao(ruleset, PEDIDO, estado, { desvantagens: 1 }).modo).toBe('desvantagem');
    expect(prepararAdjudicacao(ruleset, PEDIDO, estado, { vantagens: 2, desvantagens: 2 }).modo).toBe('normal');
    expect(() => prepararAdjudicacao(ruleset, PEDIDO, { ...estado, personagem: null })).toThrow(/personagem/i);
  });

  it('suporta vantagem e desvantagem decididas fora da IA, com padrão normal', () => {
    const ruleset = criarRulesetD20Medio();
    const estado = estadoBase();

    const normal = adjudicarTeste(ruleset, PEDIDO, estado, { rng: fixedRng(11) });
    expect(normal.resolucao.modo).toBe('normal');
    expect(normal.resolucao.dados).toHaveLength(1);

    const vantagem = adjudicarTeste(ruleset, PEDIDO, estado, {
      rng: fixedRng(4, 17),
      vantagens: 1,
    });
    expect(vantagem.resolucao.modo).toBe('vantagem');
    expect(vantagem.resolucao.dados).toEqual([4, 17]);
    expect(vantagem.resolucao.dado).toBe(17);

    const desvantagem = adjudicarTeste(ruleset, PEDIDO, estado, {
      rng: fixedRng(17, 4),
      desvantagens: 1,
    });
    expect(desvantagem.resolucao.modo).toBe('desvantagem');
    expect(desvantagem.resolucao.dado).toBe(4);

    expect(() => adjudicarTeste(ruleset, PEDIDO, { ...estado, personagem: null }, { rng: fixedRng(10) })).toThrow(
      /personagem/i,
    );
  });
});
