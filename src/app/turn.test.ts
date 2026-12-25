import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AIResultMeta } from '../ai/client';
import { AIRequestError } from '../ai/errors';
import { criarNarradorIA } from '../ai/narrator';
import type { DmDecision, DmOutcome, DmSuggestion } from '../ai/schema';
import type { DmDecisionInput, DmOutcomeInput } from '../ai/types';
import { placeholderAdventure, placeholderWorldBundle } from '../content/placeholderWorld';
import { fichaViajantePlaceholder } from '../game/__fixtures__/characterFixture';
import { adjudicarTeste } from '../game/adjudicacao';
import { criarEstadoInicial } from '../game/campaign';
import { criarRulesetD20Medio, type Ruleset } from '../game/rules/d20Medio';
import type { Rng } from '../game/rules/types';
import {
  construirHistorico,
  criarTurno,
  executarEtapaDesfecho,
  executarEtapaLeitura,
  modoDePreferencia,
  resolverRolagem,
  type DependenciasTurno,
  type Narrador,
} from './turn';
import type { ChronicleTurn, ModoTeste } from './types';

const SUGESTOES_LEITURA: DmSuggestion[] = [
  { rotulo: 'Percepção', acao: 'Reparo o pano que ela usa para secar as mãos.' },
  { rotulo: 'Sem teste', acao: 'Deixo uma moeda de prata no balcão.' },
  { rotulo: 'Intimidação', acao: 'Digo que não saio daqui sem uma resposta.' },
];

const SUGESTOES_DESFECHO: DmSuggestion[] = [
  { rotulo: 'Persuasão', acao: 'Pergunto quem paga pelo silêncio dos mineiros.' },
  { rotulo: 'Sem teste', acao: 'Afasto a caneca e espero em silêncio.' },
];

const DECISAO_SEM_TESTE: DmDecision = {
  narracao:
    'Odila ergue os olhos devagar, mede você de cima a baixo e volta a secar o copo que já está seco.',
  teste_proposto: null,
  sugestoes: SUGESTOES_LEITURA,
};

const DECISAO_COM_TESTE: DmDecision = {
  narracao:
    'Odila para de secar o copo e apoia as duas mãos no balcão. Os dedos dela ficam imóveis por um instante.',
  teste_proposto: { pericia: 'percepcao', dificuldade: 'media' },
  sugestoes: SUGESTOES_LEITURA,
};

const DESFECHO: DmOutcome = {
  narracao:
    'Odila solta o pano devagar e desvia o olhar para a porta. O cansaço no rosto dela pesa mais que qualquer resposta.',
  sugestoes: SUGESTOES_DESFECHO,
};

const ACAO = 'Pergunto a Odila sobre o sino.';

function estadoInicial() {
  return criarEstadoInicial(
    fichaViajantePlaceholder,
    placeholderWorldBundle.mundo,
    placeholderAdventure,
  );
}

function metaResultado(overrides: Partial<AIResultMeta> = {}): AIResultMeta {
  return {
    provider: 'gemini',
    providerName: 'Google Gemini',
    model: 'gemini-3.8-flash',
    latencyMs: 100,
    repaired: false,
    logicalCalls: 1,
    ...overrides,
  };
}

function rngRoteirizado(...valores: number[]) {
  const fila = [...valores];
  const chamadas: number[] = [];
  const rng: Rng = {
    roll(dados) {
      chamadas.push(dados);
      const proximo = fila.shift();
      if (proximo === undefined) {
        throw new Error('RNG chamado sem valor roteirizado.');
      }
      return proximo;
    },
  };
  return { rng, chamadas };
}

type RespostaEtapa<T> = { data: T; meta?: Partial<AIResultMeta> } | { error: Error };

function criarNarrador(roteiro: {
  decisoes: RespostaEtapa<DmDecision>[];
  desfechos?: RespostaEtapa<DmOutcome>[];
}) {
  const filaDecisoes = [...roteiro.decisoes];
  const filaDesfechos = [...(roteiro.desfechos ?? [])];
  const chamadasDecidir: DmDecisionInput[] = [];
  const chamadasDesfechar: DmOutcomeInput[] = [];

  const decidir = vi.fn(async (input: DmDecisionInput) => {
    chamadasDecidir.push(input);
    const resposta = filaDecisoes.shift();
    if (!resposta) {
      throw new Error('Sem resposta roteirizada para a leitura.');
    }
    if ('error' in resposta) {
      throw resposta.error;
    }
    return { data: resposta.data, meta: metaResultado(resposta.meta) };
  });

  const desfechar = vi.fn(async (input: DmOutcomeInput) => {
    chamadasDesfechar.push(input);
    const resposta = filaDesfechos.shift();
    if (!resposta) {
      throw new Error('Sem resposta roteirizada para o desfecho.');
    }
    if ('error' in resposta) {
      throw resposta.error;
    }
    return { data: resposta.data, meta: metaResultado(resposta.meta) };
  });

  const narrador: Narrador = { decidir, desfechar };
  return { narrador, decidir, desfechar, chamadasDecidir, chamadasDesfechar };
}

function turnoBase(mode: ModoTeste = 'normal', action = ACAO, id = 'turno-1'): ChronicleTurn {
  return criarTurno({
    id,
    action,
    tag: 'Percepção',
    createdAt: '2026-12-23T12:00:00.000Z',
    mode,
  });
}

function montarDeps(
  narrador: Narrador,
  rng?: Rng,
  extras: Partial<DependenciasTurno> = {},
): { deps: DependenciasTurno; ruleset: Ruleset } {
  const ruleset = criarRulesetD20Medio(rng);
  return {
    ruleset,
    deps: { narrador, ruleset, bundle: placeholderWorldBundle, ...(rng ? { rng } : {}), ...extras },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('criarTurno e modo congelado', () => {
  it('cria o registro serializável com ação limpa, fase inicial e modo do início', () => {
    const turno = criarTurno({
      id: 't-1',
      action: '  Olho ao redor.  ',
      tag: null,
      createdAt: '2026-12-23T12:00:00.000Z',
      mode: modoDePreferencia(true),
    });

    expect(turno).toEqual({
      id: 't-1',
      action: 'Olho ao redor.',
      tag: null,
      createdAt: '2026-12-23T12:00:00.000Z',
      mode: 'economico',
      phase: 'pendente-leitura',
    });
    expect(modoDePreferencia(false)).toBe('normal');
    expect(JSON.parse(JSON.stringify(turno))).toEqual(turno);
  });
});

describe('executarEtapaLeitura', () => {
  it('ação sem teste: 1 chamada de leitura, 0 rolagens, 0 desfechos e estado intacto', async () => {
    const { rng, chamadas } = rngRoteirizado();
    const fake = criarNarrador({ decisoes: [{ data: DECISAO_SEM_TESTE, meta: { latencyMs: 140 } }] });
    const { deps, ruleset } = montarDeps(fake.narrador, rng);
    const espiaoEfeitos = vi.spyOn(ruleset, 'aplicarEfeitos');
    const estado = estadoInicial();

    const resultado = await executarEtapaLeitura(deps, {
      turn: turnoBase('normal'),
      estado,
      turnsAnteriores: [],
    });

    expect(fake.chamadasDecidir).toHaveLength(1);
    expect(fake.chamadasDesfechar).toHaveLength(0);
    expect(chamadas).toEqual([]);
    expect(espiaoEfeitos).not.toHaveBeenCalled();
    expect(resultado.turn.phase).toBe('completa');
    expect(resultado.turn.decision).toEqual(DECISAO_SEM_TESTE);
    expect(resultado.turn.resolution).toBeUndefined();
    expect(resultado.turn.outcome).toBeUndefined();
    expect(resultado.turn.meta).toMatchObject({
      provider: 'gemini',
      providerName: 'Google Gemini',
      model: 'gemini-3.8-flash',
      latencyMs: 140,
      repaired: false,
      logicalCalls: 1,
      leitura: { latencyMs: 140, repaired: false, logicalCalls: 1 },
    });
    expect(resultado.turn.meta?.desfecho).toBeUndefined();
    expect(resultado.estado).toBe(estado);
    expect(fake.chamadasDecidir[0]?.action).toBe(ACAO);
    expect(fake.chamadasDecidir[0]?.contexto.local?.nome).toBe('A Taberna do Corvo Torto');
    expect(fake.chamadasDecidir[0]?.contexto.resumoEstado).toContain('Viajante');
  });

  it('teste proposto: leitura pausa em pendente-rolagem sem rolar, sem aplicar efeitos e com estado intacto', async () => {
    const { rng, chamadas } = rngRoteirizado(12);
    const fake = criarNarrador({ decisoes: [{ data: DECISAO_COM_TESTE, meta: { latencyMs: 120 } }] });
    const { deps, ruleset } = montarDeps(fake.narrador, rng);
    const espiaoEfeitos = vi.spyOn(ruleset, 'aplicarEfeitos');
    const estado = estadoInicial();

    const resultado = await executarEtapaLeitura(deps, {
      turn: turnoBase('normal'),
      estado,
      turnsAnteriores: [],
    });

    expect(chamadas).toEqual([]);
    expect(espiaoEfeitos).not.toHaveBeenCalled();
    expect(resultado.estado).toBe(estado);
    expect(resultado.turn.phase).toBe('pendente-rolagem');
    expect(resultado.turn.decision).toEqual(DECISAO_COM_TESTE);
    expect(resultado.turn.resolution).toBeUndefined();
    expect(resultado.turn.outcome).toBeUndefined();
    expect(resultado.turn.meta).toMatchObject({
      latencyMs: 120,
      repaired: false,
      logicalCalls: 1,
    });
    expect(fake.chamadasDesfechar).toHaveLength(0);
  });

  it('modo econômico: leitura pausa sem rolar; rolar resolve 1×, encerra sem desfecho e mantém sugestões', async () => {
    const { rng, chamadas } = rngRoteirizado(12);
    const fake = criarNarrador({ decisoes: [{ data: DECISAO_COM_TESTE, meta: { latencyMs: 95 } }] });
    const { deps, ruleset } = montarDeps(fake.narrador, rng);
    const espiaoEfeitos = vi.spyOn(ruleset, 'aplicarEfeitos');
    const estado = estadoInicial();

    const leitura = await executarEtapaLeitura(deps, {
      turn: turnoBase('economico'),
      estado,
      turnsAnteriores: [],
    });

    expect(leitura.turn.phase).toBe('pendente-rolagem');
    expect(chamadas).toEqual([]);
    expect(espiaoEfeitos).not.toHaveBeenCalled();

    const resultado = resolverRolagem(deps, {
      turn: leitura.turn,
      estado: leitura.estado,
      turnsAnteriores: [],
    });

    expect(fake.chamadasDecidir).toHaveLength(1);
    expect(fake.chamadasDesfechar).toHaveLength(0);
    expect(chamadas).toEqual([20]);
    expect(espiaoEfeitos).toHaveBeenCalledTimes(1);
    expect(resultado.turn.phase).toBe('completa');
    expect(resultado.turn.mode).toBe('economico');
    expect(resultado.turn.resolution?.dado).toBe(12);
    expect(resultado.turn.resolution?.resumoMecanico).toContain('Sucesso');
    expect(resultado.turn.outcome).toBeUndefined();
    expect(resultado.turn.decision?.sugestoes).toEqual(SUGESTOES_LEITURA);
    expect(resultado.turn.meta).toMatchObject({ latencyMs: 95, logicalCalls: 1 });
  });

  it('falha na leitura (429) não rola nem aplica efeitos; retry refaz a leitura e rola uma única vez', async () => {
    const { rng, chamadas } = rngRoteirizado(12);
    const fake = criarNarrador({
      decisoes: [
        {
          error: new AIRequestError('rate_limit', 'O limite gratuito do Google Gemini foi atingido.', {
            status: 429,
            hint: 'Aguarde alguns minutos ou a renovação da cota diária.',
            detail: 'cotas',
          }),
        },
        { data: DECISAO_COM_TESTE, meta: { latencyMs: 130 } },
      ],
    });
    const { deps, ruleset } = montarDeps(fake.narrador, rng);
    const espiaoEfeitos = vi.spyOn(ruleset, 'aplicarEfeitos');
    const estado = estadoInicial();

    const falha = await executarEtapaLeitura(deps, {
      turn: turnoBase('normal'),
      estado,
      turnsAnteriores: [],
    });

    expect(falha.turn.phase).toBe('erro');
    expect(falha.turn.error).toMatchObject({
      etapa: 'leitura',
      code: 'rate_limit',
      message: 'O limite gratuito do Google Gemini foi atingido.',
      hint: 'Aguarde alguns minutos ou a renovação da cota diária.',
      detail: 'cotas',
    });
    expect(falha.turn.decision).toBeUndefined();
    expect(falha.turn.resolution).toBeUndefined();
    expect(falha.turn.meta).toBeUndefined();
    expect(falha.estado).toBe(estado);
    expect(chamadas).toEqual([]);
    expect(espiaoEfeitos).not.toHaveBeenCalled();
    expect(fake.chamadasDesfechar).toHaveLength(0);

    const retry = await executarEtapaLeitura(deps, {
      turn: turnoBase('normal'),
      estado: falha.estado,
      turnsAnteriores: [],
    });

    expect(fake.chamadasDecidir).toHaveLength(2);
    expect(retry.turn.phase).toBe('pendente-rolagem');
    expect(retry.turn.error).toBeUndefined();
    expect(retry.turn.decision).toEqual(DECISAO_COM_TESTE);
    expect(chamadas).toEqual([]);
    expect(espiaoEfeitos).not.toHaveBeenCalled();

    const rolado = resolverRolagem(deps, {
      turn: retry.turn,
      estado: retry.estado,
      turnsAnteriores: [],
    });

    expect(rolado.turn.phase).toBe('pendente-desfecho');
    expect(chamadas).toEqual([20]);
    expect(espiaoEfeitos).toHaveBeenCalledTimes(1);
  });

  it('reparo na leitura é refletido nos metadados da etapa e no total', async () => {
    const { rng } = rngRoteirizado(12);
    const fake = criarNarrador({
      decisoes: [
        {
          data: DECISAO_COM_TESTE,
          meta: { latencyMs: 150, repaired: true, logicalCalls: 2, routedModel: 'modelo-sorteado:free' },
        },
      ],
      desfechos: [{ data: DESFECHO, meta: { latencyMs: 100 } }],
    });
    const { deps } = montarDeps(fake.narrador, rng);

    const leitura = await executarEtapaLeitura(deps, {
      turn: turnoBase('normal'),
      estado: estadoInicial(),
      turnsAnteriores: [],
    });
    const rolado = resolverRolagem(deps, {
      turn: leitura.turn,
      estado: leitura.estado,
      turnsAnteriores: [],
    });
    const completo = await executarEtapaDesfecho(deps, {
      turn: rolado.turn,
      estado: rolado.estado,
      turnsAnteriores: [],
    });

    expect(leitura.turn.meta).toMatchObject({
      latencyMs: 150,
      repaired: true,
      logicalCalls: 2,
      leitura: {
        latencyMs: 150,
        repaired: true,
        logicalCalls: 2,
        routedModel: 'modelo-sorteado:free',
      },
    });
    expect(completo.turn.meta).toMatchObject({
      latencyMs: 250,
      repaired: true,
      logicalCalls: 3,
      desfecho: { latencyMs: 100, repaired: false, logicalCalls: 1 },
    });
  });

  it('integração com o cliente real: perícia inválida gasta o reparo único e falha sem rolar nada', async () => {
    const decisaoInvalida = {
      narracao: 'Odila ergue os olhos e mede você em silêncio antes de responder.',
      teste_proposto: { pericia: 'Religião', dificuldade: 'media' },
      sugestoes: SUGESTOES_LEITURA,
    };
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(decisaoInvalida) }] } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { rng, chamadas } = rngRoteirizado();
    const ruleset = criarRulesetD20Medio(rng);
    const espiaoEfeitos = vi.spyOn(ruleset, 'aplicarEfeitos');
    const deps: DependenciasTurno = {
      narrador: criarNarradorIA({
        provider: 'gemini',
        apiKey: 'chave-gratuita-de-teste',
        model: 'gemini-3.8-flash',
      }),
      ruleset,
      bundle: placeholderWorldBundle,
      rng,
    };

    const resultado = await executarEtapaLeitura(deps, {
      turn: turnoBase('normal'),
      estado: estadoInicial(),
      turnsAnteriores: [],
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(resultado.turn.phase).toBe('erro');
    expect(resultado.turn.error).toMatchObject({ etapa: 'leitura', code: 'invalid_response' });
    expect(resultado.turn.error?.detail).toContain('Perícia inválida');
    expect(resultado.turn.decision).toBeUndefined();
    expect(resultado.turn.resolution).toBeUndefined();
    expect(chamadas).toEqual([]);
    expect(espiaoEfeitos).not.toHaveBeenCalled();
  });
});

describe('resolverRolagem', () => {
  it('rola 1× pelo Ruleset com o RNG injetado, aplica efeitos 1× e prepara o desfecho', async () => {
    const { rng, chamadas } = rngRoteirizado(12);
    const fake = criarNarrador({ decisoes: [{ data: DECISAO_COM_TESTE, meta: { latencyMs: 120 } }] });
    const { deps, ruleset } = montarDeps(fake.narrador, rng);
    const espiaoEfeitos = vi.spyOn(ruleset, 'aplicarEfeitos');
    const estado = estadoInicial();
    const leitura = await executarEtapaLeitura(deps, {
      turn: turnoBase('normal'),
      estado,
      turnsAnteriores: [],
    });

    const resultado = resolverRolagem(deps, {
      turn: leitura.turn,
      estado: leitura.estado,
      turnsAnteriores: [],
    });

    expect(chamadas).toEqual([20]);
    expect(espiaoEfeitos).toHaveBeenCalledTimes(1);
    expect(espiaoEfeitos).toHaveBeenCalledWith(estado, []);
    expect(resultado.estado).not.toBe(estado);
    expect(resultado.turn.phase).toBe('pendente-desfecho');
    expect(resultado.turn.decision).toEqual(DECISAO_COM_TESTE);
    expect(resultado.turn.outcome).toBeUndefined();
    expect(resultado.turn.resolution).toMatchObject({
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
      resumoMecanico:
        'Teste de Percepção (dificuldade média, CD 13): d20 12 +2 (modificador) +2 (proficiência) = total 16 — Sucesso.',
    });
    expect(resultado.turn.meta).toMatchObject({
      latencyMs: 120,
      repaired: false,
      logicalCalls: 1,
    });
    expect(fake.chamadasDesfechar).toHaveLength(0);
  });

  it('recusa rolar fora de pendente-rolagem ou um turno que já tem resolução', async () => {
    const { rng, chamadas } = rngRoteirizado(12, 5);
    const fake = criarNarrador({ decisoes: [{ data: DECISAO_COM_TESTE }] });
    const { deps, ruleset } = montarDeps(fake.narrador, rng);
    const espiaoEfeitos = vi.spyOn(ruleset, 'aplicarEfeitos');
    const estado = estadoInicial();

    expect(() =>
      resolverRolagem(deps, { turn: turnoBase('normal'), estado, turnsAnteriores: [] }),
    ).toThrow(/aguardando rolagem/i);

    const leitura = await executarEtapaLeitura(deps, {
      turn: turnoBase('normal'),
      estado,
      turnsAnteriores: [],
    });
    const rolado = resolverRolagem(deps, {
      turn: leitura.turn,
      estado: leitura.estado,
      turnsAnteriores: [],
    });

    expect(() =>
      resolverRolagem(deps, { turn: rolado.turn, estado: rolado.estado, turnsAnteriores: [] }),
    ).toThrow(/já foi rolado/i);
    expect(() =>
      resolverRolagem(deps, {
        turn: { ...leitura.turn, resolution: rolado.turn.resolution },
        estado,
        turnsAnteriores: [],
      }),
    ).toThrow(/já foi rolado/i);
    expect(chamadas).toEqual([20]);
    expect(espiaoEfeitos).toHaveBeenCalledTimes(1);
  });
});

describe('executarEtapaDesfecho', () => {
  it('turno normal completo: leitura + resolução + desfecho, sem rerolar nem reaplicar efeitos', async () => {
    const { rng, chamadas } = rngRoteirizado(12);
    const fake = criarNarrador({
      decisoes: [{ data: DECISAO_COM_TESTE, meta: { latencyMs: 120 } }],
      desfechos: [{ data: DESFECHO, meta: { latencyMs: 210 } }],
    });
    const { deps, ruleset } = montarDeps(fake.narrador, rng);
    const espiaoEfeitos = vi.spyOn(ruleset, 'aplicarEfeitos');
    const estado = estadoInicial();

    const leitura = await executarEtapaLeitura(deps, {
      turn: turnoBase('normal'),
      estado,
      turnsAnteriores: [],
    });
    const rolado = resolverRolagem(deps, {
      turn: leitura.turn,
      estado: leitura.estado,
      turnsAnteriores: [],
    });
    const resolucaoOriginal = rolado.turn.resolution;
    const resultado = await executarEtapaDesfecho(deps, {
      turn: rolado.turn,
      estado: rolado.estado,
      turnsAnteriores: [],
    });

    expect(fake.chamadasDecidir).toHaveLength(1);
    expect(fake.chamadasDesfechar).toHaveLength(1);
    expect(fake.chamadasDesfechar[0]).toMatchObject({
      action: ACAO,
      leitura: { narracao: DECISAO_COM_TESTE.narracao },
      resolucao: resolucaoOriginal,
    });
    expect(resultado.turn.phase).toBe('completa');
    expect(resultado.turn.decision).toEqual(DECISAO_COM_TESTE);
    expect(resultado.turn.resolution).toEqual(resolucaoOriginal);
    expect(resultado.turn.outcome).toEqual(DESFECHO);
    expect(resultado.turn.error).toBeUndefined();
    expect(resultado.estado).toBe(rolado.estado);
    expect(resultado.turn.meta).toMatchObject({
      latencyMs: 330,
      repaired: false,
      logicalCalls: 2,
      leitura: { latencyMs: 120, repaired: false, logicalCalls: 1 },
      desfecho: { latencyMs: 210, repaired: false, logicalCalls: 1 },
    });
    expect(chamadas).toEqual([20]);
    expect(espiaoEfeitos).toHaveBeenCalledTimes(1);
  });

  it('falha no desfecho preserva a rolagem; retry refaz só o desfecho com o mesmo resultado e sem RNG/efeitos', async () => {
    const { rng, chamadas } = rngRoteirizado(12);
    const fake = criarNarrador({
      decisoes: [{ data: DECISAO_COM_TESTE, meta: { latencyMs: 120 } }],
      desfechos: [
        {
          error: new AIRequestError('network', 'Não foi possível alcançar o provedor.', {
            hint: 'Verifique sua conexão e tente novamente.',
          }),
        },
        { data: DESFECHO, meta: { latencyMs: 230 } },
      ],
    });
    const { deps, ruleset } = montarDeps(fake.narrador, rng);
    const espiaoEfeitos = vi.spyOn(ruleset, 'aplicarEfeitos');
    const estado = estadoInicial();

    const leitura = await executarEtapaLeitura(deps, {
      turn: turnoBase('normal'),
      estado,
      turnsAnteriores: [],
    });
    const rolado = resolverRolagem(deps, {
      turn: leitura.turn,
      estado: leitura.estado,
      turnsAnteriores: [],
    });
    const falha = await executarEtapaDesfecho(deps, {
      turn: rolado.turn,
      estado: rolado.estado,
      turnsAnteriores: [],
    });

    expect(falha.turn.phase).toBe('erro');
    expect(falha.turn.error).toMatchObject({
      etapa: 'desfecho',
      code: 'network',
      message: 'Não foi possível alcançar o provedor.',
    });
    expect(falha.turn.decision).toEqual(DECISAO_COM_TESTE);
    expect(falha.turn.resolution).toEqual(rolado.turn.resolution);
    expect(falha.turn.resolution?.dado).toBe(12);
    expect(falha.turn.outcome).toBeUndefined();
    expect(falha.turn.meta).toEqual(rolado.turn.meta);
    expect(falha.estado).toBe(rolado.estado);

    const retry = await executarEtapaDesfecho(deps, {
      turn: falha.turn,
      estado: falha.estado,
      turnsAnteriores: [],
    });

    expect(retry.turn.phase).toBe('completa');
    expect(retry.turn.outcome).toEqual(DESFECHO);
    expect(retry.turn.error).toBeUndefined();
    expect(retry.turn.resolution).toEqual(rolado.turn.resolution);
    expect(fake.chamadasDecidir).toHaveLength(1);
    expect(fake.chamadasDesfechar).toHaveLength(2);
    expect(fake.chamadasDesfechar[0]?.resolucao).toEqual(fake.chamadasDesfechar[1]?.resolucao);
    expect(fake.chamadasDesfechar[1]?.resolucao.dado).toBe(12);
    expect(fake.chamadasDesfechar[1]?.resolucao.total).toBe(16);
    expect(chamadas).toEqual([20]);
    expect(espiaoEfeitos).toHaveBeenCalledTimes(1);
    expect(retry.turn.meta).toMatchObject({
      latencyMs: 350,
      repaired: false,
      logicalCalls: 2,
      leitura: { latencyMs: 120, repaired: false, logicalCalls: 1 },
      desfecho: { latencyMs: 230, repaired: false, logicalCalls: 1 },
    });
  });

  it('soma reparos das duas etapas no pior caso (4 chamadas lógicas)', async () => {
    const { rng } = rngRoteirizado(12);
    const fake = criarNarrador({
      decisoes: [{ data: DECISAO_COM_TESTE, meta: { latencyMs: 100, repaired: true, logicalCalls: 2 } }],
      desfechos: [{ data: DESFECHO, meta: { latencyMs: 200, repaired: true, logicalCalls: 2 } }],
    });
    const { deps } = montarDeps(fake.narrador, rng);

    const leitura = await executarEtapaLeitura(deps, {
      turn: turnoBase('normal'),
      estado: estadoInicial(),
      turnsAnteriores: [],
    });
    const rolado = resolverRolagem(deps, {
      turn: leitura.turn,
      estado: leitura.estado,
      turnsAnteriores: [],
    });
    const completo = await executarEtapaDesfecho(deps, {
      turn: rolado.turn,
      estado: rolado.estado,
      turnsAnteriores: [],
    });

    expect(completo.turn.meta).toMatchObject({
      latencyMs: 300,
      repaired: true,
      logicalCalls: 4,
      leitura: { repaired: true, logicalCalls: 2 },
      desfecho: { repaired: true, logicalCalls: 2 },
    });
  });

  it('recusa narrar desfecho sem leitura, resolução e metadados', async () => {
    const fake = criarNarrador({ decisoes: [] });
    const { deps } = montarDeps(fake.narrador);

    await expect(
      executarEtapaDesfecho(deps, {
        turn: turnoBase('normal'),
        estado: estadoInicial(),
        turnsAnteriores: [],
      }),
    ).rejects.toThrow(/precisa de leitura/i);
    expect(fake.chamadasDesfechar).toHaveLength(0);
  });
});

describe('construirHistorico e continuidade entre turnos', () => {
  it('inclui linha sistema com o resumo mecânico e respeita cada estado do turno', () => {
    const { rng } = rngRoteirizado(12);
    const ruleset = criarRulesetD20Medio(rng);
    const resolucao = adjudicarTeste(
      ruleset,
      { pericia: 'percepcao', dificuldade: 'media' },
      estadoInicial(),
    ).resolucao;
    const completo: ChronicleTurn = {
      ...turnoBase('normal', ACAO, 't-1'),
      phase: 'completa',
      decision: DECISAO_COM_TESTE,
      resolution: resolucao,
      outcome: DESFECHO,
    };
    const economico: ChronicleTurn = {
      ...turnoBase('economico', 'Deixo uma moeda no balcão.', 't-2'),
      phase: 'completa',
      decision: DECISAO_COM_TESTE,
      resolution: resolucao,
    };
    const erroLeitura: ChronicleTurn = {
      ...turnoBase('normal', 'Ação que falhou na leitura.', 't-3'),
      phase: 'erro',
      error: { etapa: 'leitura', code: 'network', message: 'Sem rede.' },
    };
    const erroDesfecho: ChronicleTurn = {
      ...turnoBase('normal', 'Ação cujo desfecho falhou.', 't-4'),
      phase: 'erro',
      decision: DECISAO_COM_TESTE,
      resolution: resolucao,
      error: { etapa: 'desfecho', code: 'rate_limit', message: 'Limite atingido.' },
    };
    const aguardandoRolagem: ChronicleTurn = {
      ...turnoBase('normal', 'Ação aguardando a rolagem.', 't-5'),
      phase: 'pendente-rolagem',
      decision: DECISAO_COM_TESTE,
    };

    const historico = construirHistorico([
      completo,
      economico,
      erroLeitura,
      erroDesfecho,
      aguardandoRolagem,
    ]);

    expect(historico).toEqual([
      { autor: 'jogador', texto: ACAO },
      { autor: 'mestre', texto: DECISAO_COM_TESTE.narracao },
      { autor: 'sistema', texto: resolucao.resumoMecanico },
      { autor: 'mestre', texto: DESFECHO.narracao },
      { autor: 'jogador', texto: 'Deixo uma moeda no balcão.' },
      { autor: 'mestre', texto: DECISAO_COM_TESTE.narracao },
      { autor: 'sistema', texto: resolucao.resumoMecanico },
      { autor: 'jogador', texto: 'Ação cujo desfecho falhou.' },
      { autor: 'mestre', texto: DECISAO_COM_TESTE.narracao },
      { autor: 'sistema', texto: resolucao.resumoMecanico },
      { autor: 'jogador', texto: 'Ação aguardando a rolagem.' },
      { autor: 'mestre', texto: DECISAO_COM_TESTE.narracao },
    ]);
    expect(historico.some((entrada) => entrada.texto.includes('Ação que falhou'))).toBe(false);
  });

  it('o próximo turno recebe o resultado mecânico anterior no histórico do contexto', async () => {
    const { rng } = rngRoteirizado(12);
    const fake1 = criarNarrador({
      decisoes: [{ data: DECISAO_COM_TESTE }],
      desfechos: [{ data: DESFECHO }],
    });
    const { deps: deps1 } = montarDeps(fake1.narrador, rng);
    const leitura1 = await executarEtapaLeitura(deps1, {
      turn: turnoBase('normal', ACAO, 't-1'),
      estado: estadoInicial(),
      turnsAnteriores: [],
    });
    const rolado1 = resolverRolagem(deps1, {
      turn: leitura1.turn,
      estado: leitura1.estado,
      turnsAnteriores: [],
    });
    const desfecho1 = await executarEtapaDesfecho(deps1, {
      turn: rolado1.turn,
      estado: rolado1.estado,
      turnsAnteriores: [],
    });

    const fake2 = criarNarrador({ decisoes: [{ data: DECISAO_SEM_TESTE }] });
    const { deps: deps2 } = montarDeps(fake2.narrador);
    await executarEtapaLeitura(deps2, {
      turn: turnoBase('normal', 'Pergunto a Odila sobre o dízimo.', 't-2'),
      estado: desfecho1.estado,
      turnsAnteriores: [desfecho1.turn],
    });

    const historico = fake2.chamadasDecidir[0]?.contexto.historico ?? [];
    expect(historico).toEqual(
      expect.arrayContaining([
        { autor: 'jogador', texto: ACAO },
        { autor: 'mestre', texto: DECISAO_COM_TESTE.narracao },
        { autor: 'sistema', texto: desfecho1.turn.resolution?.resumoMecanico },
        { autor: 'mestre', texto: DESFECHO.narracao },
      ]),
    );
    expect(fake2.chamadasDecidir[0]?.contexto.resumoEstado).toContain('PV 21/21');
  });
});
