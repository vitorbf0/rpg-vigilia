import { describe, expect, it } from 'vitest';
import type { ChronicleTurn } from '../app/types';
import {
  metaLeituraFixture,
  resumoV1Fixture,
  saveV1Fixture,
} from './__fixtures__/saveFixture';
import {
  carregarSave,
  compactarTurnos,
  exportarSave,
  gravarSave,
  importarSave,
  LIMITE_IMPORT_BYTES,
  LIMITE_SAVE_BYTES,
  LIMITE_TEXTO_RESUMO,
  LIMITE_TURNOS_CRONICA,
  limparSave,
  nomeArquivoExportacao,
  SAVE_STORAGE_KEY,
  type StorageLike,
} from './saveStore';
import { campaignSaveSchema, type CampaignSave } from './schema';

function criarStorage(inicial: Record<string, string> = {}): StorageLike & {
  dados: Map<string, string>;
} {
  const dados = new Map(Object.entries(inicial));
  return {
    dados,
    getItem: (chave: string) => dados.get(chave) ?? null,
    setItem: (chave: string, valor: string) => {
      dados.set(chave, valor);
    },
    removeItem: (chave: string) => {
      dados.delete(chave);
    },
  };
}

const MINI_DECISION = {
  narracao: 'A cena curta acontece.',
  teste_proposto: null,
  sugestoes: [
    { rotulo: 'Ver', acao: 'Observo a cena.' },
    { rotulo: 'Seguir', acao: 'Sigo em frente.' },
  ],
};

function turnoMini(indice: number, narracao = 'A cena curta acontece.'): ChronicleTurn {
  return campaignSaveSchema.parse({
    ...saveV1Fixture,
    transcricao: [
      {
        id: `turno-mini-${indice}`,
        action: `Ação número ${indice}.`,
        tag: null,
        createdAt: '2026-12-26T21:01:00.000Z',
        mode: 'normal',
        phase: 'completa',
        decision: { ...MINI_DECISION, narracao },
        meta: metaLeituraFixture,
      },
    ],
  }).transcricao[0]!;
}

function saveComTurnos(
  turnos: ChronicleTurn[],
  extras: { resumo?: CampaignSave['resumo'] } = {},
): CampaignSave {
  return campaignSaveSchema.parse({
    ...saveV1Fixture,
    transcricao: turnos,
    ...extras,
  });
}

describe('saveStore — armazenamento local', () => {
  it('usa a chave dedicada do save ativo, separada de prefs e do keyStore', () => {
    expect(SAVE_STORAGE_KEY).toBe('vigilia.save.active.v1');
  });

  it('grava e carrega o save v1 preservando estado, snapshot e turnos ricos', () => {
    const storage = criarStorage();
    const save = campaignSaveSchema.parse(saveV1Fixture);

    const gravado = gravarSave(save, storage);
    expect(gravado.status).toBe('ok');
    if (gravado.status === 'ok') {
      expect(Number.isNaN(Date.parse(gravado.salvoEm))).toBe(false);
      expect(gravado.bytes).toBeGreaterThan(0);
    }
    expect([...storage.dados.keys()]).toEqual([SAVE_STORAGE_KEY]);

    const carregado = carregarSave(storage);
    expect(carregado.status).toBe('ok');
    if (carregado.status === 'ok') {
      expect(carregado.save).toEqual(save);
    }
  });

  it('retorna vazio quando ainda não há save e não muta o save ao gravar', () => {
    const storage = criarStorage();
    expect(carregarSave(storage)).toEqual({ status: 'vazio' });

    const save = campaignSaveSchema.parse(saveV1Fixture);
    const copia = structuredClone(save);
    gravarSave(save, storage);
    expect(save).toEqual(copia);
  });

  it('informa storage indisponível quando não há storage ou a leitura falha', () => {
    const semStorage = carregarSave(null);
    expect(semStorage.status).toBe('indisponivel');
    if (semStorage.status === 'indisponivel') {
      expect(semStorage.mensagem).toMatch(/armazenamento local/i);
    }

    const leituraQuebrada: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {},
      removeItem: () => {},
    };
    expect(carregarSave(leituraQuebrada).status).toBe('indisponivel');
  });

  it('distingue JSON corrompido, save inválido, versão futura, desconhecida e ruleset incompatível', () => {
    const corrompido = carregarSave(criarStorage({ [SAVE_STORAGE_KEY]: '{não é json' }));
    expect(corrompido.status).toBe('corrompido');
    if (corrompido.status === 'corrompido') {
      expect(corrompido.mensagem).toMatch(/JSON válido/i);
    }

    const adulterado = structuredClone(saveV1Fixture) as Record<string, unknown>;
    const transcricao = adulterado.transcricao as Array<Record<string, unknown>>;
    const resolucao = transcricao[1]!.resolution as Record<string, unknown>;
    resolucao.dado = 99;
    resolucao.dados = [99];
    const invalido = carregarSave(criarStorage({ [SAVE_STORAGE_KEY]: JSON.stringify(adulterado) }));
    expect(invalido.status).toBe('invalido');
    if (invalido.status === 'invalido') {
      expect(invalido.erros.join('\n')).toMatch(/transcricao\.1\.resolution/);
      expect(invalido.mensagem.length).toBeGreaterThan(0);
    }

    const futuro = carregarSave(
      criarStorage({ [SAVE_STORAGE_KEY]: JSON.stringify({ ...saveV1Fixture, schemaVersion: 2 }) }),
    );
    expect(futuro).toMatchObject({ status: 'versao_futura', versao: 2, versaoSuportada: 1 });
    if (futuro.status === 'versao_futura') {
      expect(futuro.mensagem).toMatch(/versão mais nova/i);
    }

    const desconhecida = carregarSave(
      criarStorage({ [SAVE_STORAGE_KEY]: JSON.stringify({ ...saveV1Fixture, schemaVersion: 0 }) }),
    );
    expect(desconhecida).toMatchObject({ status: 'versao_desconhecida', versao: 0 });
    if (desconhecida.status === 'versao_desconhecida') {
      expect(desconhecida.mensagem).toMatch(/versão de save desconhecida/i);
    }

    const idDesconhecido = JSON.stringify({
      ...saveV1Fixture,
      ruleset: { id: 'outro-sistema', versao: '0.1.0' },
    });
    const incompativelId = carregarSave(criarStorage({ [SAVE_STORAGE_KEY]: idDesconhecido }));
    expect(incompativelId.status).toBe('incompativel');
    if (incompativelId.status === 'incompativel') {
      expect(incompativelId.ruleset.id).toBe('outro-sistema');
      expect(incompativelId.mensagem).toMatch(/conjunto de regras desconhecido/i);
    }

    const versaoDesconhecidaRuleset = JSON.stringify({
      ...saveV1Fixture,
      ruleset: { id: 'd20-medio', versao: '9.9.9' },
    });
    const incompativelVersao = carregarSave(
      criarStorage({ [SAVE_STORAGE_KEY]: versaoDesconhecidaRuleset }),
    );
    expect(incompativelVersao.status).toBe('incompativel');
    if (incompativelVersao.status === 'incompativel') {
      expect(incompativelVersao.mensagem).toMatch(/versão não suportada/i);
    }
  });

  it('trata quota, falha genérica e storage ausente ao gravar sem lançar erro', () => {
    const save = campaignSaveSchema.parse(saveV1Fixture);

    const quotaStorage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        const erro = new Error('Cota excedida');
        erro.name = 'QuotaExceededError';
        throw erro;
      },
      removeItem: () => {},
    };
    const quota = gravarSave(save, quotaStorage);
    expect(quota.status).toBe('indisponivel');
    if (quota.status === 'indisponivel') {
      expect(quota.motivo).toBe('quota');
      expect(quota.mensagem).toMatch(/cheio|espaço/i);
    }

    const falhaStorage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('armazenamento bloqueado');
      },
      removeItem: () => {},
    };
    const falha = gravarSave(save, falhaStorage);
    expect(falha.status).toBe('indisponivel');
    if (falha.status === 'indisponivel') {
      expect(falha.motivo).toBe('armazenamento');
    }

    expect(gravarSave(save, null).status).toBe('indisponivel');
  });

  it('recusa gravar save inválido ou acima do limite de 1,5 MiB sem escrever', () => {
    const storage = criarStorage();
    const comChave = { ...saveV1Fixture, apiKey: 'SEGREDO-NAO-PODE-ENTRAR' };
    const invalido = gravarSave(comChave as unknown as CampaignSave, storage);
    expect(invalido.status).toBe('invalido');
    if (invalido.status === 'invalido') {
      expect(invalido.erros.length).toBeGreaterThan(0);
    }
    expect(storage.dados.size).toBe(0);

    const gigante = structuredClone(campaignSaveSchema.parse(saveV1Fixture));
    gigante.conteudo.conteudo.mundo.manifesto.sinopse = 'x'.repeat(LIMITE_SAVE_BYTES + 100);
    const grande = gravarSave(gigante, storage);
    expect(grande.status).toBe('grande_demais');
    if (grande.status === 'grande_demais') {
      expect(grande.bytes).toBeGreaterThan(LIMITE_SAVE_BYTES);
      expect(grande.limite).toBe(LIMITE_SAVE_BYTES);
      expect(grande.mensagem).toMatch(/1,5 MiB/);
    }
    expect(storage.dados.size).toBe(0);
  });

  it('limpa o save ativo e propaga falha de storage', () => {
    const storage = criarStorage({ [SAVE_STORAGE_KEY]: JSON.stringify(saveV1Fixture) });
    expect(limparSave(storage)).toEqual({ status: 'ok' });
    expect(carregarSave(storage)).toEqual({ status: 'vazio' });

    const falha: StorageLike = {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {
        throw new Error('bloqueado');
      },
    };
    expect(limparSave(falha).status).toBe('indisponivel');
    expect(limparSave(null).status).toBe('indisponivel');
  });
});

describe('saveStore — exportar e importar', () => {
  it('exporta JSON formatado com nome arquivo por id e data, sem chave de API', () => {
    const save = campaignSaveSchema.parse(saveV1Fixture);
    const json = exportarSave(save);

    expect(json).toContain('\n');
    expect(json).toContain('  "schemaVersion": 1');
    expect(JSON.parse(json)).toEqual(save);
    expect(json).not.toContain('apiKey');
    expect(json).not.toContain('AIza');
    expect(nomeArquivoExportacao(save)).toBe(
      'vigilia-partida-v1-fixture-0001-2026-12-26.json',
    );
  });

  it('recusa exportar objeto fora do contrato (ex.: chave de IA anexada)', () => {
    const comChave = { ...saveV1Fixture, apiKey: 'SEGREDO-NAO-PODE-SAIR' };
    expect(() => exportarSave(comChave as unknown as CampaignSave)).toThrow();
  });

  it('importa JSON válido preservando a campanha e sem mutar a entrada', () => {
    const original = campaignSaveSchema.parse(saveV1Fixture);
    const json = JSON.stringify(original, null, 2);
    const resultado = importarSave(json);

    expect(resultado.status).toBe('ok');
    if (resultado.status === 'ok') {
      expect(resultado.save).toEqual(original);
    }
    expect(campaignSaveSchema.parse(saveV1Fixture)).toEqual(original);
  });

  it('rejeita JSON inválido, save adulterado, versões e ruleset incompatível na importação', () => {
    expect(importarSave('{quebrado').status).toBe('corrompido');

    const adulterado = structuredClone(saveV1Fixture) as Record<string, unknown>;
    adulterado.schemaVersion = 1;
    const estado = adulterado.estado as Record<string, unknown>;
    delete estado.relacoes;
    const invalido = importarSave(JSON.stringify(adulterado));
    expect(invalido.status).toBe('invalido');
    if (invalido.status === 'invalido') {
      expect(invalido.erros.join('\n')).toMatch(/relacoes/);
    }

    expect(importarSave(JSON.stringify({ ...saveV1Fixture, schemaVersion: 9 }))).toMatchObject({
      status: 'versao_futura',
      versao: 9,
      versaoSuportada: 1,
    });
    expect(importarSave(JSON.stringify({ ...saveV1Fixture, schemaVersion: 0 }))).toMatchObject({
      status: 'versao_desconhecida',
      versao: 0,
    });
    expect(
      importarSave(
        JSON.stringify({ ...saveV1Fixture, ruleset: { id: 'regras-antigas', versao: '1.0.0' } }),
      ).status,
    ).toBe('incompativel');
  });

  it('recusa arquivo acima de 2 MiB antes de interpretar o JSON', () => {
    const grande = JSON.stringify(saveV1Fixture).padEnd(LIMITE_IMPORT_BYTES + 1, ' ');
    const resultado = importarSave(grande);
    expect(resultado.status).toBe('grande_demais');
    if (resultado.status === 'grande_demais') {
      expect(resultado.bytes).toBeGreaterThan(LIMITE_IMPORT_BYTES);
      expect(resultado.limite).toBe(LIMITE_IMPORT_BYTES);
      expect(resultado.mensagem).toMatch(/2 MiB/);
    }

    const porTamanhoDeclarado = importarSave('{}', { tamanhoBytes: LIMITE_IMPORT_BYTES + 1 });
    expect(porTamanhoDeclarado.status).toBe('grande_demais');
  });

  it('recusa save válido acima de 1,5 MiB (limite de gravação) mesmo cabendo no limite bruto de 2 MiB', () => {
    const grande = structuredClone(campaignSaveSchema.parse(saveV1Fixture));
    grande.conteudo.conteudo.mundo.manifesto.sinopse = 'x'.repeat(LIMITE_SAVE_BYTES - 1000);
    const json = JSON.stringify(grande);
    const bytes = new TextEncoder().encode(json).length;
    expect(bytes).toBeGreaterThan(LIMITE_SAVE_BYTES);
    expect(bytes).toBeLessThan(LIMITE_IMPORT_BYTES);

    const resultado = importarSave(json);

    expect(resultado.status).toBe('grande_demais');
    if (resultado.status === 'grande_demais') {
      expect(resultado.bytes).toBe(bytes);
      expect(resultado.limite).toBe(LIMITE_SAVE_BYTES);
      expect(resultado.mensagem).toMatch(/1,5 MiB/);
    }
  });
});

describe('compactarTurnos — resumo determinístico', () => {
  it('não compacta abaixo dos limites e não muta a entrada', () => {
    const save = saveComTurnos(Array.from({ length: LIMITE_TURNOS_CRONICA }, (_, i) => turnoMini(i)));
    const copia = structuredClone(save);

    const resultado = compactarTurnos(save);

    expect(resultado.compactou).toBe(false);
    expect(resultado.aviso).toBeNull();
    expect(resultado.save).toBe(save);
    expect(save).toEqual(copia);
  });

  it('compacta ao passar de 40 turnos, mantém os 20 mais recentes e registra resumo e aviso', () => {
    const turnos = Array.from({ length: 41 }, (_, i) => turnoMini(i));
    const save = saveComTurnos(turnos);
    const copia = structuredClone(save);

    const resultado = compactarTurnos(save);

    expect(resultado.compactou).toBe(true);
    expect(resultado.aviso).toMatch(/21 turnos antigos foram compactados/);
    expect(resultado.turnosCompactados).toBe(21);
    expect(resultado.save.transcricao).toHaveLength(20);
    expect(resultado.save.transcricao[0]?.id).toBe('turno-mini-21');
    expect(resultado.save.transcricao[19]?.id).toBe('turno-mini-40');
    expect(resultado.save.resumo?.turnosCompactados).toBe(21);
    expect(resultado.save.resumo?.atualizadoEm).toBe(save.atualizadaEm);
    expect(resultado.save.resumo?.texto).toContain('Turno 1: Ação número 0.');
    expect(resultado.save.resumo?.texto).toContain('Turno 21: Ação número 20.');
    expect(resultado.save.resumo?.texto).not.toContain('Ação número 21.');
    expect(() => campaignSaveSchema.parse(resultado.save)).not.toThrow();
    expect(save.transcricao).toHaveLength(41);
    expect(save).toEqual(copia);
  });

  it('compacta ao passar de 60 mil caracteres mesmo com menos de 40 turnos', () => {
    const narracaoLonga = 'N'.repeat(2400);
    const turnos = Array.from({ length: 25 }, (_, i) => turnoMini(i, narracaoLonga));
    const save = saveComTurnos(turnos);
    expect(JSON.stringify(save.transcricao).length).toBeGreaterThan(60_000);

    const resultado = compactarTurnos(save);

    expect(resultado.compactou).toBe(true);
    expect(resultado.save.transcricao).toHaveLength(20);
    expect(resultado.save.transcricao[0]?.id).toBe('turno-mini-5');
    expect(resultado.save.resumo?.turnosCompactados).toBe(5);
    expect(resultado.aviso).toMatch(/5 turnos antigos foram compactados/);
  });

  it('acumula o resumo anterior, limita o texto a 12 mil caracteres e é determinístico', () => {
    const turnos = Array.from({ length: 41 }, (_, i) => turnoMini(i));
    const save = saveComTurnos(turnos, {
      resumo: { ...resumoV1Fixture, texto: 'a'.repeat(LIMITE_TEXTO_RESUMO - 10) },
    });

    const primeiro = compactarTurnos(save);
    const segundo = compactarTurnos(save);

    expect(primeiro).toEqual(segundo);
    expect(primeiro.compactou).toBe(true);
    expect(primeiro.save.resumo?.turnosCompactados).toBe(46);
    expect(primeiro.save.resumo?.texto.length).toBeLessThanOrEqual(LIMITE_TEXTO_RESUMO);
    expect(primeiro.save.resumo?.texto.startsWith('…')).toBe(true);
    expect(primeiro.save.resumo?.texto).toContain('Turno 46: Ação número 20.');
    expect(() => campaignSaveSchema.parse(primeiro.save)).not.toThrow();
  });

  it('não compacta de novo enquanto o save já está abaixo dos limites', () => {
    const turnos = Array.from({ length: 41 }, (_, i) => turnoMini(i));
    const compactado = compactarTurnos(saveComTurnos(turnos)).save;
    const novamente = compactarTurnos(compactado);

    expect(novamente.compactou).toBe(false);
    expect(novamente.aviso).toBeNull();
    expect(novamente.turnosCompactados).toBe(21);
    expect(novamente.save).toBe(compactado);
  });
});
