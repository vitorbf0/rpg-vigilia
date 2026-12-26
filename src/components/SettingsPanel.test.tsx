// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LoadedAISettings } from '../ai/keyStore';
import { SettingsPanel } from './SettingsPanel';

const DEV_GEMINI_KEY = 'chave-dev-gemini-de-teste';

function renderPanel(
  current: LoadedAISettings | null,
  onSave = vi.fn(),
  options: { modoEconomico?: boolean; onModoEconomicoChange?: (ativo: boolean) => void } = {},
) {
  render(
    <SettingsPanel
      current={current}
      hasPendingAction={false}
      modoEconomico={options.modoEconomico ?? false}
      onModoEconomicoChange={options.onModoEconomicoChange ?? vi.fn()}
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

describe('SettingsPanel — modo econômico', () => {
  it('mostra o toggle desligado por padrão com explicação de 1 requisição em vez de 2', () => {
    vi.stubGlobal('__VIGILIA_DEV_KEYS__', null);
    renderPanel(null);

    const toggle = screen.getByRole('checkbox', { name: /modo econômico/i });
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveAccessibleDescription(/1 requisição.*em vez de 2/);
    expect(screen.getByText(/o Ruleset resolve o teste e a IA não narra um desfecho separado/)).toBeInTheDocument();
  });

  it('reflete o estado ativo e avisa a mudança ao marcar ou desmarcar', async () => {
    vi.stubGlobal('__VIGILIA_DEV_KEYS__', null);
    const onModoEconomicoChange = vi.fn();
    renderPanel(null, vi.fn(), { modoEconomico: true, onModoEconomicoChange });
    const user = userEvent.setup();

    const toggle = screen.getByRole('checkbox', { name: /modo econômico/i });
    expect(toggle).toBeChecked();

    await user.click(toggle);
    expect(onModoEconomicoChange).toHaveBeenCalledWith(false);

    cleanup();
    renderPanel(null, vi.fn(), { modoEconomico: false, onModoEconomicoChange });
    const offToggle = screen.getByRole('checkbox', { name: /modo econômico/i });
    await user.click(offToggle);
    expect(onModoEconomicoChange).toHaveBeenCalledWith(true);
  });
});

describe('SettingsPanel — presets OpenRouter (D-031)', () => {
  it('mostra os seis presets e usa o Nemotron Super VL como padrão ao escolher OpenRouter', async () => {
    vi.stubGlobal('__VIGILIA_DEV_KEYS__', null);
    renderPanel(null);
    const user = userEvent.setup();

    await user.click(screen.getByRole('radio', { name: /OpenRouter/ }));
    const select = screen.getByLabelText('Modelo', { selector: 'select' }) as HTMLSelectElement;
    const options = within(select)
      .getAllByRole('option')
      .map((option) => option.getAttribute('value'));

    expect(select.value).toBe('nvidia/nemotron-3.5-super-vl:free');
    expect(options).toEqual([
      'nvidia/nemotron-3.5-super-vl:free',
      'nvidia/nemotron-3.5-lightning:free',
      'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
      'z-ai/glm-5.3:free',
      'openrouter/free',
      'google/gemma-4-31b-it:free',
      '__custom__',
    ]);
  });

  it('preserva o modelo salvo de uma configuração OpenRouter existente', () => {
    vi.stubGlobal('__VIGILIA_DEV_KEYS__', null);
    renderPanel({
      config: { provider: 'openrouter', apiKey: 'sk-or-v1-salva', model: 'z-ai/glm-5.3:free' },
      remember: false,
    });

    expect(screen.getByLabelText('Modelo', { selector: 'select' })).toHaveValue('z-ai/glm-5.3:free');
  });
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
