// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UpdateBanner } from './UpdateBanner';

afterEach(() => {
  cleanup();
});

describe('UpdateBanner — atualização do PWA em modo prompt', () => {
  it('anuncia a nova versão e dispara a atualização ao clicar', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn();
    render(<UpdateBanner blocked={false} onUpdate={onUpdate} onDismiss={vi.fn()} />);

    const banner = screen.getByRole('status');
    expect(banner).toHaveTextContent('Nova versão do Vigília disponível.');
    expect(banner).toHaveTextContent(/Atualize agora para carregar as melhorias mais recentes/);

    const atualizar = screen.getByRole('button', { name: 'Atualizar agora' });
    expect(atualizar).toBeEnabled();
    await user.click(atualizar);
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it('permite adiar a atualização sem recarregar', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn();
    const onDismiss = vi.fn();
    render(<UpdateBanner blocked={false} onUpdate={onUpdate} onDismiss={onDismiss} />);

    await user.click(screen.getByRole('button', { name: 'Depois' }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('bloqueia a atualização durante um fluxo ativo e explica o motivo', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn();
    render(<UpdateBanner blocked onUpdate={onUpdate} onDismiss={vi.fn()} />);

    expect(screen.getByRole('status')).toHaveTextContent(
      /Termine o turno atual para atualizar sem perder o progresso/,
    );
    const atualizar = screen.getByRole('button', { name: 'Atualizar agora' });
    expect(atualizar).toBeDisabled();
    expect(atualizar).toHaveAttribute('aria-describedby', 'update-banner-reason');

    await user.click(atualizar);
    expect(onUpdate).not.toHaveBeenCalled();
  });
});
