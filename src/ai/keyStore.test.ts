// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AI_STORAGE_KEYS,
  clearAISettings,
  getDevKeyForProvider,
  loadAISettings,
  saveAISettings,
} from './keyStore';
import type { AIConfig } from './types';

const CONFIG: AIConfig = {
  provider: 'openrouter',
  apiKey: 'sk-or-v1-exemplo',
  model: 'z-ai/glm-5.3:free',
};

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('keyStore', () => {
  it('sem "lembrar", guarda a chave apenas na sessão', () => {
    const stored = saveAISettings(CONFIG, false);

    expect(stored.remember).toBe(false);
    expect(window.sessionStorage.getItem(AI_STORAGE_KEYS.session)).toContain(CONFIG.apiKey);
    expect(window.localStorage.getItem(AI_STORAGE_KEYS.local)).toBeNull();
    expect(loadAISettings()).toEqual({ config: CONFIG, remember: false });
  });

  it('com "lembrar", move a chave para o armazenamento local e limpa a sessão', () => {
    saveAISettings(CONFIG, false);
    saveAISettings(CONFIG, true);

    expect(window.localStorage.getItem(AI_STORAGE_KEYS.local)).toContain(CONFIG.apiKey);
    expect(window.sessionStorage.getItem(AI_STORAGE_KEYS.session)).toBeNull();
    expect(loadAISettings()).toEqual({ config: CONFIG, remember: true });
  });

  it('remove a configuração de ambos os armazenamentos', () => {
    saveAISettings(CONFIG, true);
    clearAISettings();

    expect(loadAISettings()).toBeNull();
    expect(window.localStorage.getItem(AI_STORAGE_KEYS.local)).toBeNull();
    expect(window.sessionStorage.getItem(AI_STORAGE_KEYS.session)).toBeNull();
  });

  it('ignora conteúdo corrompido ou incompleto', () => {
    window.localStorage.setItem(AI_STORAGE_KEYS.local, '{"provider":"gemini"}');
    expect(loadAISettings()).toBeNull();

    window.localStorage.setItem(AI_STORAGE_KEYS.local, 'não é json');
    expect(loadAISettings()).toBeNull();
  });

  it('normaliza espaços ao redor da chave e do modelo', () => {
    const stored = saveAISettings(
      { provider: 'gemini', apiKey: '  chave  ', model: '  gemini-3.8-flash  ' },
      false,
    );

    expect(stored.config).toEqual({
      provider: 'gemini',
      apiKey: 'chave',
      model: 'gemini-3.8-flash',
    });
  });

  it('em desenvolvimento sem configuração salva, inicia com Gemini e o modelo padrão sem gravar a chave', () => {
    vi.stubGlobal('__VIGILIA_DEV_KEYS__', {
      gemini: '  chave-dev-gemini  ',
      openrouter: 'chave-dev-openrouter',
    });

    const loaded = loadAISettings();

    expect(loaded).toEqual({
      config: { provider: 'gemini', apiKey: 'chave-dev-gemini', model: 'gemini-3.8-flash' },
      remember: false,
      dev: true,
    });
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    expect(getDevKeyForProvider('openrouter')).toBe('chave-dev-openrouter');
  });

  it('em desenvolvimento, usa OpenRouter quando só há chave dele', () => {
    vi.stubGlobal('__VIGILIA_DEV_KEYS__', { gemini: '', openrouter: 'sk-or-dev' });

    expect(loadAISettings()).toEqual({
      config: {
        provider: 'openrouter',
        apiKey: 'sk-or-dev',
        model: 'nvidia/nemotron-3.5-super-vl:free',
      },
      remember: false,
      dev: true,
    });
  });

  it('configuração salva tem prioridade sobre as chaves de desenvolvimento', () => {
    vi.stubGlobal('__VIGILIA_DEV_KEYS__', { gemini: 'chave-dev', openrouter: '' });
    saveAISettings(CONFIG, false);

    expect(loadAISettings()).toEqual({ config: CONFIG, remember: false });
  });

  it('sem chaves de desenvolvimento injetadas, não há configuração automática', () => {
    expect(loadAISettings()).toBeNull();
    expect(getDevKeyForProvider('gemini')).toBe('');
  });
});
