import { describe, expect, it } from 'vitest';
import {
  decisaoSemTesteFixture,
  estadoV1Fixture,
  metaLeituraFixture,
  resumoV1Fixture,
  saveV1Fixture,
  turnoCompletoComTesteFixture,
  turnoCompletoSemTesteFixture,
  turnoEconomicoComTesteFixture,
  turnoErroDesfechoFixture,
  turnoErroLeituraFixture,
  turnoPendenteDesfechoFixture,
  turnoPendenteLeituraFixture,
  turnoPendenteRolagemFixture,
} from './__fixtures__/saveFixture';
import {
  campaignResumoSchema,
  campaignSaveSchema,
  campaignStateSchema,
  chronicleTurnSchema,
  LIMITE_TEXTO_RESUMO,
  SAVE_SCHEMA_VERSION,
} from './schema';

function semCampo<T extends Record<string, unknown>>(objeto: T, campo: string): Record<string, unknown> {
  const copia: Record<string, unknown> = { ...objeto };
  delete copia[campo];
  return copia;
}

describe('save v1 congelado — contrato', () => {
  it('faz round-trip JSON de campanha completa preservando turnos ricos, estado e snapshot', () => {
    const parseado = campaignSaveSchema.parse(saveV1Fixture);

    expect(parseado.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(parseado.schemaVersion).toBe(1);
    expect(parseado.id).toBe('partida-v1-fixture-0001');
    expect(parseado.ruleset).toEqual({ id: 'd20-medio', versao: '0.1.0' });
    expect(parseado.conteudo.mundo).toEqual({ id: 'vale-da-cinza', versao: '0.2.2' });
    expect(parseado.conteudo.aventura).toEqual({ id: 'o-dizimo-de-cinza', versao: '0.2.0' });
    expect(parseado.conteudo.conteudo.mundo.manifesto.id).toBe('vale-da-cinza');

    expect(parseado.estado.localAtualId).toBe('taberna-corvo-torto');
    expect(parseado.estado.flags).toEqual({ 'ouviu-fofoca-do-porto': true, 'moedas-de-prata': 2 });
    expect(parseado.estado.personagem?.nome).toBe('Viajante');
    expect(parseado.estado.personagem?.inventario.map((item) => item.nome)).toContain('Mapa rasgado do porto');
    expect(parseado.estado.missoes).toEqual([
      { id: 'o-dizimo-de-cinza', estagioAtualId: 'prologo', concluida: false },
    ]);
    expect(parseado.estado.relacoes['odila-varga']).toEqual({
      disposicao: 'amigavel',
      nota: 'Ela respondeu sem pressa.',
    });

    expect(parseado.transcricao.map((turno) => turno.id)).toEqual([
      'turno-completo-sem-teste',
      'turno-completo-com-teste',
    ]);
    expect(parseado.transcricao[1]?.decision?.teste_proposto).toEqual({
      pericia: 'persuasao',
      dificuldade: 'media',
    });
    expect(parseado.transcricao[1]?.resolution).toMatchObject({
      pericia: 'persuasao',
      atributo: 'car',
      cd: 13,
      dados: [3],
      dado: 3,
      modificador: -1,
      bonus: -1,
      total: 2,
      modo: 'normal',
      sucesso: false,
      critico: null,
    });
    expect(parseado.transcricao[1]?.outcome?.narracao).toContain('Odila solta o ar devagar');
    expect(parseado.transcricao[1]?.meta).toMatchObject({
      provider: 'gemini',
      providerName: 'Google Gemini',
      model: 'gemini-3.8-flash',
      latencyMs: 2600,
      repaired: false,
      logicalCalls: 2,
    });
    expect(parseado.transcricao[1]?.meta?.desfecho).toEqual({
      latencyMs: 1200,
      repaired: false,
      logicalCalls: 1,
    });
    expect(parseado.resumo).toBeNull();

    const serializado = JSON.stringify(parseado);
    expect(campaignSaveSchema.parse(JSON.parse(serializado))).toEqual(parseado);
  });

  it.each([
    ['pendente-leitura', turnoPendenteLeituraFixture],
    ['pendente-rolagem', turnoPendenteRolagemFixture],
    ['pendente-desfecho', turnoPendenteDesfechoFixture],
    ['completa sem teste', turnoCompletoSemTesteFixture],
    ['completa com teste', turnoCompletoComTesteFixture],
    ['completa econômico', turnoEconomicoComTesteFixture],
    ['erro na leitura', turnoErroLeituraFixture],
    ['erro no desfecho', turnoErroDesfechoFixture],
  ])('aceita turno válido: %s', (_rotulo, turno) => {
    expect(() => chronicleTurnSchema.parse(turno)).not.toThrow();
  });

  it('aceita resumo compactado dentro do limite e rejeita texto excedente ou contagem zero', () => {
    expect(campaignResumoSchema.parse(resumoV1Fixture)).toEqual(resumoV1Fixture);
    expect(campaignResumoSchema.safeParse({ ...resumoV1Fixture, turnosCompactados: 0 }).success).toBe(false);
    expect(
      campaignResumoSchema.safeParse({ ...resumoV1Fixture, texto: 'x'.repeat(LIMITE_TEXTO_RESUMO + 1) })
        .success,
    ).toBe(false);
    expect(
      campaignResumoSchema.safeParse({ ...resumoV1Fixture, texto: 'x'.repeat(LIMITE_TEXTO_RESUMO) }).success,
    ).toBe(true);
    expect(campaignResumoSchema.safeParse(semCampo(resumoV1Fixture, 'atualizadoEm')).success).toBe(false);
  });

  it('rejeita estado sem campos obrigatórios, com campo desconhecido ou sem personagem no save', () => {
    expect(campaignStateSchema.safeParse(semCampo(estadoV1Fixture, 'relacoes')).success).toBe(false);
    expect(campaignStateSchema.safeParse(semCampo(estadoV1Fixture, 'missoes')).success).toBe(false);
    expect(campaignStateSchema.safeParse(semCampo(estadoV1Fixture, 'flags')).success).toBe(false);
    expect(campaignStateSchema.safeParse({ ...estadoV1Fixture, ouro: 3 }).success).toBe(false);
    expect(
      campaignSaveSchema.safeParse({
        ...saveV1Fixture,
        estado: { ...estadoV1Fixture, personagem: null },
      }).success,
    ).toBe(false);
  });

  it('rejeita campos no topo, versão diferente, id curto, data inválida e atualização anterior à criação', () => {
    const invalidos: unknown[] = [
      { ...saveV1Fixture, apiKey: 'AIza-nao-pode-entrar-no-save' },
      { ...saveV1Fixture, configIA: { provider: 'gemini' } },
      { ...saveV1Fixture, schemaVersion: 2 },
      { ...saveV1Fixture, id: 'curto' },
      { ...saveV1Fixture, criadaEm: '26/12/2026' },
      { ...saveV1Fixture, atualizadaEm: '2026-12-26T20:59:59.000Z' },
      semCampo(saveV1Fixture, 'resumo'),
      semCampo(saveV1Fixture, 'transcricao'),
    ];
    for (const invalido of invalidos) {
      expect(campaignSaveSchema.safeParse(invalido).success).toBe(false);
    }
  });

  it('rejeita turnos com pendência ou etapas inconsistentes', () => {
    const invalidos: unknown[] = [
      // pendente-rolagem sem teste proposto
      { ...turnoPendenteRolagemFixture, decision: decisaoSemTesteFixture },
      // pendente-desfecho sem resolução
      semCampo(turnoPendenteDesfechoFixture, 'resolution'),
      // completa com teste sem resolução
      semCampo(turnoCompletoComTesteFixture, 'resolution'),
      // resolução sem teste proposto
      {
        ...turnoCompletoSemTesteFixture,
        resolution: turnoCompletoComTesteFixture.resolution,
      },
      // desfecho sem resolução
      { ...turnoCompletoSemTesteFixture, outcome: turnoCompletoComTesteFixture.outcome },
      // erro sem detalhes
      semCampo(turnoErroLeituraFixture, 'error'),
      // erro de leitura com decisão já preenchida
      { ...turnoErroLeituraFixture, decision: decisaoSemTesteFixture, meta: metaLeituraFixture },
      // pendente-leitura com decisão
      { ...turnoPendenteLeituraFixture, decision: decisaoSemTesteFixture, meta: metaLeituraFixture },
      // decisão sem metadados de IA
      semCampo(turnoPendenteRolagemFixture, 'meta'),
      // dado fora do d20
      {
        ...turnoCompletoComTesteFixture,
        resolution: { ...turnoCompletoComTesteFixture.resolution, dado: 21, dados: [21] },
      },
      // efeito mecânico desconhecido
      {
        ...turnoCompletoComTesteFixture,
        resolution: {
          ...turnoCompletoComTesteFixture.resolution,
          efeitosAplicados: [{ tipo: 'magia', nome: 'inventada' }],
        },
      },
      // código de erro de IA desconhecido
      {
        ...turnoErroLeituraFixture,
        error: { ...turnoErroLeituraFixture.error, code: 'codigo_inventado' },
      },
    ];
    for (const invalido of invalidos) {
      expect(chronicleTurnSchema.safeParse(invalido).success).toBe(false);
    }
  });

  it('aceita efeitos mecânicos do Ruleset dentro da resolução', () => {
    const comEfeitos = chronicleTurnSchema.parse({
      ...turnoCompletoComTesteFixture,
      resolution: {
        ...turnoCompletoComTesteFixture.resolution,
        efeitosAplicados: [
          { tipo: 'pv', delta: -2 },
          { tipo: 'condicao', id: 'ferido', adicionar: true },
          { tipo: 'flag', chave: 'falou-com-odila', valor: true },
          { tipo: 'item', itemId: 'moeda-de-prata-fria', nome: 'Moeda de prata fria', delta: 1, equipado: false },
        ],
      },
    });
    expect(comEfeitos.resolution?.efeitosAplicados).toHaveLength(4);
  });
});
