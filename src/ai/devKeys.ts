import type { AIProviderId } from './types';

export interface DevKeys {
  gemini: string;
  openrouter: string;
}

const EMPTY_DEV_KEYS: DevKeys = { gemini: '', openrouter: '' };

/**
 * Lê as chaves locais de desenvolvimento injetadas pelo Vite. Fora de
 * `npm run dev` o valor é `null`; qualquer ambiente sem injeção recebe vazio.
 * Estas chaves nunca são gravadas em `localStorage` automaticamente.
 */
export function getDevKeys(): DevKeys {
  if (typeof __VIGILIA_DEV_KEYS__ === 'undefined' || !__VIGILIA_DEV_KEYS__) {
    return EMPTY_DEV_KEYS;
  }

  return {
    gemini: String(__VIGILIA_DEV_KEYS__.gemini ?? '').trim(),
    openrouter: String(__VIGILIA_DEV_KEYS__.openrouter ?? '').trim(),
  };
}

export function hasDevKeys(): boolean {
  const keys = getDevKeys();
  return keys.gemini.length > 0 || keys.openrouter.length > 0;
}

export function getDevKeyForProvider(provider: AIProviderId): string {
  const keys = getDevKeys();
  return provider === 'gemini' ? keys.gemini : keys.openrouter;
}
