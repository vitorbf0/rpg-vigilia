import { getDevKeyForProvider, getDevKeys } from './devKeys';
import { getDefaultModel } from './providers/catalog';
import { aiConfigSchema, type AIConfig } from './types';

const LOCAL_KEY = 'vigilia.ai.local.v1';
const SESSION_KEY = 'vigilia.ai.session.v1';

export interface LoadedAISettings {
  config: AIConfig;
  remember: boolean;
  /** Verdadeiro apenas quando a configuração veio de `.env.local` em `npm run dev`. */
  dev?: boolean;
}

function parseStored(raw: string | null): AIConfig | null {
  if (!raw) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    const result = aiConfigSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

function safeRead(storage: Storage, storageKey: string): string | null {
  try {
    return storage.getItem(storageKey);
  } catch {
    return null;
  }
}

function safeWrite(storage: Storage, storageKey: string, value: string): boolean {
  try {
    storage.setItem(storageKey, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemove(storage: Storage, storageKey: string): void {
  try {
    storage.removeItem(storageKey);
  } catch {
    // Armazenamento indisponível (modo privado restritivo): ignora.
  }
}

/**
 * Carrega a configuração salva. Uma chave "lembrada" fica em localStorage;
 * uma chave de sessão fica em sessionStorage e some ao fechar a aba.
 * A chave nunca é gravada em arquivos de exportação nem enviada a outro lugar
 * além do provedor escolhido pelo próprio jogador.
 */
export function loadAISettings(): LoadedAISettings | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const remembered = parseStored(safeRead(window.localStorage, LOCAL_KEY));
  if (remembered) {
    return { config: remembered, remember: true };
  }

  const session = parseStored(safeRead(window.sessionStorage, SESSION_KEY));
  if (session) {
    return { config: session, remember: false };
  }

  // Em desenvolvimento, inicia configurado com Gemini + modelo padrão (ou
  // OpenRouter se só houver chave dele). Não grava nada no armazenamento.
  const devKeys = getDevKeys();
  if (devKeys.gemini) {
    return {
      config: { provider: 'gemini', apiKey: devKeys.gemini, model: getDefaultModel('gemini') },
      remember: false,
      dev: true,
    };
  }
  if (devKeys.openrouter) {
    return {
      config: { provider: 'openrouter', apiKey: devKeys.openrouter, model: getDefaultModel('openrouter') },
      remember: false,
      dev: true,
    };
  }

  return null;
}

export { getDevKeyForProvider };

export function saveAISettings(config: AIConfig, remember: boolean): LoadedAISettings {
  const parsed = aiConfigSchema.parse(config);
  const normalized: AIConfig = {
    provider: parsed.provider,
    apiKey: parsed.apiKey.trim(),
    model: parsed.model.trim(),
  };

  if (typeof window === 'undefined') {
    return { config: normalized, remember };
  }

  safeRemove(window.localStorage, LOCAL_KEY);
  safeRemove(window.sessionStorage, SESSION_KEY);

  const serialized = JSON.stringify(normalized);
  const target = remember ? window.localStorage : window.sessionStorage;
  safeWrite(target, remember ? LOCAL_KEY : SESSION_KEY, serialized);

  return { config: normalized, remember };
}

export function clearAISettings(): void {
  if (typeof window === 'undefined') {
    return;
  }

  safeRemove(window.localStorage, LOCAL_KEY);
  safeRemove(window.sessionStorage, SESSION_KEY);
}

export const AI_STORAGE_KEYS = { local: LOCAL_KEY, session: SESSION_KEY } as const;
