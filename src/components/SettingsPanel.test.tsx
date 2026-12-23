// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LoadedAISettings } from '../ai/keyStore';
import { SettingsPanel } from './SettingsPanel';

const DEV_GEMINI_KEY = 'chave-dev-gemini-de-teste';

function renderPanel(current: LoadedAISettings | null, onSave = vi.fn()) {
  render(
    <SettingsPanel
      current={current}
      hasPendingAction={false}
      onClose={vi.fn()}
      onSave={onSave}
      onRemove={vi.fn()}
    />,
  );
  return onSave;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SettingsPanel — chaves de desenvolvimento', () => {
  it('oferece usar a chave dev detectada sem sobrescrever nada até o clique', async () => {
    vi.stubGlobal('__VIGILIA_DEV_KEYS__', { gemini: DEV_GEMINI_KEY, openrouter: '' });
    const onSave = renderPanel(null);
    const user = userEvent.setup();

    const keyInput = screen.getByLabelText(/chave de api/i, { selector: 'input' }) as HTMLInputElement;
    expect(keyInput.value).toBe('');

    await user.click(screen.getByRole('button', { name: /usar chave de desenvolvimento/i }));

    expect(keyInput.value).toBe(DEV_GEMINI_KEY);
    expect(screen.getByText(/chave local de desenvolvimento/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /salvar e usar/i }));
    expect(onSave).toHaveBeenCalledWith(
      { provider: 'gemini', apiKey: DEV_GEMINI_KEY, model: 'gemini-3.8-flash' },
      false,
    );
  });

  it('não substitui silenciosamente uma configuração salva: só troca no clique explícito', async () => {
    vi.stubGlobal('__VIGILIA_DEV_KEYS__', { gemini: DEV_GEMINI_KEY, openrouter: '' });
    const current: LoadedAISettings = {
      config: { provider: 'gemini', apiKey: 'chave-manual-salva', model: 'gemini-3.8-flash' },
      remember: false,
    };
    renderPanel(current);
    const user = userEvent.setup();

    const keyInput = screen.getByLabelText(/chave de api/i, { selector: 'input' }) as HTMLInputElement;
    expect(keyInput.value).toBe('chave-manual-salva');

    await user.click(screen.getByRole('button', { name: /usar chave de desenvolvimento/i }));
    expect(keyInput.value).toBe(DEV_GEMINI_KEY);
  });

  it('sem chave dev injetada, não mostra a ação de desenvolvimento', () => {
    vi.stubGlobal('__VIGILIA_DEV_KEYS__', null);
    renderPanel(null);

    expect(
      screen.queryByRole('button', { name: /usar chave de desenvolvimento/i }),
    ).not.toBeInTheDocument();
  });
});
