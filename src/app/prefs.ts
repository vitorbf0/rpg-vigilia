/** Preferências locais não sensíveis (fora do save, do export e do keyStore). */
export const PREFS_STORAGE_KEY = 'vigilia.prefs.v1';

export interface Preferencias {
  /** Modo econômico (Q-007): ações com teste gastam 1 chamada em vez de 2. Padrão desligado. */
  modoEconomico: boolean;
}

export const PREFERENCIAS_PADRAO: Readonly<Preferencias> = Object.freeze({
  modoEconomico: false,
});

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function obterStoragePadrao(): StorageLike | null {
  try {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    return localStorage;
  } catch {
    return null;
  }
}

function validarPreferencias(valor: unknown): Preferencias {
  if (typeof valor !== 'object' || valor === null) {
    return { ...PREFERENCIAS_PADRAO };
  }
  const registro = valor as Record<string, unknown>;
  return {
    modoEconomico: typeof registro.modoEconomico === 'boolean' ? registro.modoEconomico : false,
  };
}

/** Lê as preferências com tolerância a JSON inválido, tipos errados e storage bloqueado. */
export function carregarPreferencias(storage: StorageLike | null = obterStoragePadrao()): Preferencias {
  if (!storage) {
    return { ...PREFERENCIAS_PADRAO };
  }
  try {
    const bruto = storage.getItem(PREFS_STORAGE_KEY);
    if (!bruto) {
      return { ...PREFERENCIAS_PADRAO };
    }
    return validarPreferencias(JSON.parse(bruto));
  } catch {
    return { ...PREFERENCIAS_PADRAO };
  }
}

/** Grava somente a preferência booleana; falhas de storage são ignoradas. */
export function salvarPreferencias(
  prefs: Preferencias,
  storage: StorageLike | null = obterStoragePadrao(),
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(PREFS_STORAGE_KEY, JSON.stringify(validarPreferencias(prefs)));
  } catch {
    // Storage bloqueado ou cheio: a preferência vale só para esta sessão em memória.
  }
}
