import { describe, expect, it } from 'vitest';
import {
  PREFERENCIAS_PADRAO,
  PREFS_STORAGE_KEY,
  carregarPreferencias,
  salvarPreferencias,
  type StorageLike,
} from './prefs';

function storageMemoria(inicial?: string) {
  const dados = new Map<string, string>();
  if (inicial !== undefined) {
    dados.set(PREFS_STORAGE_KEY, inicial);
  }
  const storage: StorageLike = {
    getItem: (chave) => dados.get(chave) ?? null,
    setItem: (chave, valor) => {
      dados.set(chave, valor);
    },
  };
  return { storage, dados };
}

describe('preferências locais (vigilia.prefs.v1)', () => {
  it('usa a chave própria e o padrão desligado quando não há nada gravado', () => {
    expect(PREFS_STORAGE_KEY).toBe('vigilia.prefs.v1');
    expect(PREFERENCIAS_PADRAO).toEqual({ modoEconomico: false });
    const { storage } = storageMemoria();
    expect(carregarPreferencias(storage)).toEqual({ modoEconomico: false });
  });

  it('grava e relê o modo econômico como booleano simples', () => {
    const { storage, dados } = storageMemoria();
    salvarPreferencias({ modoEconomico: true }, storage);

    expect(JSON.parse(dados.get(PREFS_STORAGE_KEY) ?? '')).toEqual({ modoEconomico: true });
    expect(carregarPreferencias(storage)).toEqual({ modoEconomico: true });

    salvarPreferencias({ modoEconomico: false }, storage);
    expect(carregarPreferencias(storage)).toEqual({ modoEconomico: false });
  });

  it('tolera JSON inválido, formato estranho e tipo errado sem lançar', () => {
    expect(carregarPreferencias(storageMemoria('{não é json').storage)).toEqual({ modoEconomico: false });
    expect(carregarPreferencias(storageMemoria('null').storage)).toEqual({ modoEconomico: false });
    expect(carregarPreferencias(storageMemoria('["modoEconomico"]').storage)).toEqual({ modoEconomico: false });
    expect(carregarPreferencias(storageMemoria('{"modoEconomico":"sim","extra":1}').storage)).toEqual({
      modoEconomico: false,
    });
    expect(carregarPreferencias(storageMemoria('{"modoEconomico":true,"extra":1}').storage)).toEqual({
      modoEconomico: true,
    });
  });

  it('não quebra quando o storage está bloqueado ou indisponível', () => {
    const bloqueado: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };

    expect(carregarPreferencias(bloqueado)).toEqual({ modoEconomico: false });
    expect(() => salvarPreferencias({ modoEconomico: true }, bloqueado)).not.toThrow();
    expect(carregarPreferencias(null)).toEqual({ modoEconomico: false });
    expect(() => salvarPreferencias({ modoEconomico: true }, null)).not.toThrow();
  });
});
