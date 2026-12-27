import { describe, expect, it } from 'vitest';
import { saveV1Fixture } from './__fixtures__/saveFixture';
import { migrarSave, SAVE_MIGRATIONS } from './migrations';
import type { CampaignSave } from './schema';

describe('migrações de save', () => {
  it('carrega o save v1 congelado sem migração pendente e sem mutar a entrada', () => {
    const original = structuredClone(saveV1Fixture);
    const resultado = migrarSave(saveV1Fixture);

    expect(SAVE_MIGRATIONS).toEqual({});
    expect(resultado.status).toBe('ok');
    if (resultado.status === 'ok') {
      expect(resultado.save.schemaVersion).toBe(1);
      expect(resultado.save.id).toBe('partida-v1-fixture-0001');
      expect(resultado.save.transcricao).toHaveLength(2);
    }
    expect(saveV1Fixture).toEqual(original);
  });

  it('aceita save vindo de JSON serializado', () => {
    const resultado = migrarSave(JSON.parse(JSON.stringify(saveV1Fixture)));
    expect(resultado.status).toBe('ok');
  });

  it.each([null, undefined, 'texto', 42, [], true])('rejeita como inválido conteúdo que não é objeto: %j', (bruto) => {
    const resultado = migrarSave(bruto);
    expect(resultado.status).toBe('invalido');
    if (resultado.status === 'invalido') {
      expect(resultado.erros.length).toBeGreaterThan(0);
    }
  });

  it.each([
    ['ausente', undefined],
    ['texto', '1'],
    ['decimal', 1.5],
    ['nulo', null],
  ])('rejeita schemaVersion %s como inválido', (_rotulo, schemaVersion) => {
    const bruto = { ...saveV1Fixture, schemaVersion };
    const resultado = migrarSave(bruto);
    expect(resultado.status).toBe('invalido');
  });

  it('recusa save de versão mais nova com mensagem clara e sem alterar o objeto', () => {
    const bruto = { ...saveV1Fixture, schemaVersion: 2 };
    const antes = structuredClone(bruto);
    const resultado = migrarSave(bruto);

    expect(resultado).toEqual({ status: 'versao_futura', versao: 2, versaoSuportada: 1 });
    expect(bruto).toEqual(antes);
  });

  it.each([0, -1])('recusa versão desconhecida %d', (versao) => {
    const resultado = migrarSave({ ...saveV1Fixture, schemaVersion: versao });
    expect(resultado).toEqual({ status: 'versao_desconhecida', versao });
  });

  it('aponta erro de validação de save v1 adulterado', () => {
    const adulterado = structuredClone(saveV1Fixture) as Record<string, unknown>;
    const transcricao = adulterado.transcricao as Array<Record<string, unknown>>;
    const resolucao = transcricao[1]!.resolution as Record<string, unknown>;
    resolucao.dado = 99;
    resolucao.dados = [99];

    const resultado = migrarSave(adulterado);
    expect(resultado.status).toBe('invalido');
    if (resultado.status === 'invalido') {
      expect(resultado.erros.join('\n')).toMatch(/transcricao\.1\.resolution/);
    }
  });

  it('aplica migradores em cadeia v1 → v2 → v3 na ordem', () => {
    const passos: number[] = [];
    const resultado = migrarSave(saveV1Fixture, {
      versaoAtual: 3,
      migracoes: {
        1: (save) => {
          passos.push(1);
          return { ...save, schemaVersion: 2 };
        },
        2: (save) => {
          passos.push(2);
          return { ...save, schemaVersion: 3, migradoAte: 3 };
        },
      },
      validar: (dados) => {
        const registro = dados as Record<string, unknown>;
        if (registro.schemaVersion !== 3 || registro.migradoAte !== 3) {
          throw new Error('save v3 inválido');
        }
        return registro as unknown as CampaignSave;
      },
    });

    expect(passos).toEqual([1, 2]);
    expect(resultado.status).toBe('ok');
    if (resultado.status === 'ok') {
      expect((resultado.save as unknown as Record<string, unknown>).migradoAte).toBe(3);
    }
  });

  it('recusa quando falta um migrador intermediário', () => {
    const resultado = migrarSave(saveV1Fixture, {
      versaoAtual: 3,
      migracoes: { 1: (save) => ({ ...save, schemaVersion: 2 }) },
      validar: (dados) => dados as CampaignSave,
    });
    expect(resultado).toEqual({ status: 'versao_desconhecida', versao: 1 });
  });

  it('rejeita migrador que não incrementa schemaVersion, que lança ou que devolve não-objeto', () => {
    const semIncremento = migrarSave(saveV1Fixture, {
      versaoAtual: 2,
      migracoes: { 1: (save) => ({ ...save }) },
      validar: (dados) => dados as CampaignSave,
    });
    expect(semIncremento.status).toBe('invalido');

    const lanca = migrarSave(saveV1Fixture, {
      versaoAtual: 2,
      migracoes: {
        1: () => {
          throw new Error('migrador quebrado');
        },
      },
      validar: (dados) => dados as CampaignSave,
    });
    expect(lanca.status).toBe('invalido');

    const naoObjeto = migrarSave(saveV1Fixture, {
      versaoAtual: 2,
      migracoes: { 1: () => 'não é objeto' },
      validar: (dados) => dados as CampaignSave,
    });
    expect(naoObjeto.status).toBe('invalido');
  });
});
