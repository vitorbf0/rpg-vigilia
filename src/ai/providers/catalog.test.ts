import { describe, expect, it } from 'vitest';
import { AI_PROVIDERS, getDefaultModel, getProviderInfo } from './catalog';

describe('catálogo de provedores — presets OpenRouter (D-031)', () => {
  it('define o Nemotron 3.5 Super VL como padrão e primeiro preset do OpenRouter', () => {
    const openrouter = getProviderInfo('openrouter');

    expect(getDefaultModel('openrouter')).toBe('nvidia/nemotron-3.5-super-vl:free');
    expect(openrouter.modeloPadrao).toBe('nvidia/nemotron-3.5-super-vl:free');
    expect(openrouter.modelos[0]?.id).toBe('nvidia/nemotron-3.5-super-vl:free');
    expect(openrouter.modelos.some((modelo) => modelo.id === openrouter.modeloPadrao)).toBe(true);
  });

  it('lista os seis presets na ordem esperada, sem IDs duplicados e com os antigos preservados', () => {
    const openrouter = getProviderInfo('openrouter');
    const ids = openrouter.modelos.map((modelo) => modelo.id);

    expect(ids).toEqual([
      'nvidia/nemotron-3.5-super-vl:free',
      'nvidia/nemotron-3.5-lightning:free',
      'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
      'z-ai/glm-5.3:free',
      'openrouter/free',
      'google/gemma-4-31b-it:free',
    ]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const modelo of openrouter.modelos) {
      expect(modelo.label.trim().length, modelo.id).toBeGreaterThanOrEqual(2);
      expect(modelo.note.trim().length, modelo.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('mantém os presets do Gemini inalterados', () => {
    expect(AI_PROVIDERS.gemini.modeloPadrao).toBe('gemini-3.8-flash');
    expect(AI_PROVIDERS.gemini.modelos.map((modelo) => modelo.id)).toEqual([
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.6-flash',
    ]);
  });
});
