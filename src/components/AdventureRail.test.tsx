// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { placeholderWorldBundle } from '../content/placeholderWorld';
import { worldBundleSchema } from '../content/schema';
import { AdventureRail } from './AdventureRail';

afterEach(() => {
  cleanup();
});

function bundleCustomizado() {
  const bundle = worldBundleSchema.parse(structuredClone(placeholderWorldBundle));
  bundle.mundo.manifesto.titulo = 'Vale das Brumas';
  bundle.mundo.manifesto.sinopse =
    'Um vale de bruma onde as estradas somem antes do meio-dia e ninguém confia em forasteiros.';
  bundle.mundo.locais[0]!.nome = 'Estalagem da Névoa';
  bundle.aventuras[0]!.titulo = 'O Sino de Névoa';
  return bundle;
}

function renderRail(
  overrides: Partial<React.ComponentProps<typeof AdventureRail>> = {},
) {
  const bundle = bundleCustomizado();
  render(
    <AdventureRail
      isCompact={false}
      isOpen={false}
      onClose={vi.fn()}
      bundle={bundle}
      localAtualId={bundle.mundo.locais[0]!.id}
      hasKey
      jsonValidated
      hasResolvedTest={false}
      campaignSaved
      {...overrides}
    />,
  );
  return screen.getByRole('complementary', { name: 'Aventura e cenas' });
}

describe('AdventureRail - conteúdo do snapshot e versão 0.2.0', () => {
  it('mostra mundo, aventura e cena ativa vindos do snapshot salvo', () => {
    const bundle = bundleCustomizado();
    const cenaAtual = bundle.mundo.locais[1]!;
    cenaAtual.nome = 'Mina do Snapshot';
    const panel = renderRail({ bundle, localAtualId: cenaAtual.id });

    expect(within(panel).getByRole('heading', { name: 'O Sino de Névoa' })).toBeInTheDocument();
    expect(within(panel).getByText('Vale das Brumas')).toBeInTheDocument();
    expect(within(panel).getByText(/Um vale de bruma/)).toBeInTheDocument();
    expect(within(panel).queryByText('Vale da Cinza')).not.toBeInTheDocument();
    expect(within(panel).queryByText('O Dízimo de Cinza')).not.toBeInTheDocument();

    const ativa = panel.querySelector('.scene-item.is-active');
    expect(ativa).toHaveTextContent('Mina do Snapshot');
    expect(ativa).toHaveTextContent('Você está aqui');
    expect(panel.querySelectorAll('.scene-item.is-locked')).toHaveLength(
      bundle.mundo.locais.length - 1,
    );
  });

  it('mostra o cartão da versão 0.2.0 com o check de campanha salva', () => {
    const panel = renderRail({ campaignSaved: true, hasResolvedTest: true });
    const cartao = panel.querySelector('.phase-card') as HTMLElement;

    expect(within(cartao).getByText('Versão 0.2.0')).toBeInTheDocument();
    expect(within(cartao).getByText('Campanha salva neste navegador')).toBeInTheDocument();
    expect(cartao.querySelectorAll('.phase-checks li')).toHaveLength(5);
    expect(cartao.querySelectorAll('.phase-checks li[data-done="true"]')).toHaveLength(5);
    expect(within(cartao).queryByText(/próxima subfase/)).not.toBeInTheDocument();
    expect(panel.querySelector('.rail-foot')).toHaveTextContent('0.2.0');
  });

  it('marca o check de campanha salva como pendente quando o save falhou', () => {
    const panel = renderRail({ campaignSaved: false, hasResolvedTest: true });
    const item = within(panel).getByText('Campanha salva neste navegador').closest('li');
    expect(item).toHaveAttribute('data-done', 'false');
  });
});
