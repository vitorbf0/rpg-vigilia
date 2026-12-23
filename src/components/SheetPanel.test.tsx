// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { placeholderAdventure, placeholderWorld } from '../content/placeholderWorld';
import { fichaViajantePlaceholder } from '../game/__fixtures__/characterFixture';
import { criarEstadoInicial } from '../game/campaign';
import { SheetPanel } from './SheetPanel';

afterEach(() => {
  cleanup();
});

function renderSheet(onNewCharacter = vi.fn()) {
  const estado = criarEstadoInicial(fichaViajantePlaceholder, placeholderWorld, placeholderAdventure);
  render(
    <SheetPanel
      isCompact={false}
      isOpen={false}
      onClose={vi.fn()}
      character={fichaViajantePlaceholder}
      relations={estado.relacoes}
      onNewCharacter={onNewCharacter}
    />,
  );
  return { onNewCharacter, panel: screen.getByRole('complementary', { name: 'Ficha e relações' }) };
}

describe('SheetPanel — ficha viva e relações', () => {
  it('mostra os dados derivados do personagem real, sem aviso de prévia', () => {
    const { panel } = renderSheet();

    expect(within(panel).getByRole('heading', { name: 'Viajante' })).toBeInTheDocument();
    expect(within(panel).getByText('Batedor · Nível 1')).toBeInTheDocument();
    expect(within(panel).getByText('Vale da Cinza')).toBeInTheDocument();
    expect(within(panel).queryByText(/Prévia ilustrativa/)).not.toBeInTheDocument();

    const vitals = within(panel).getByRole('group', { name: 'Estatísticas vitais' });
    expect(vitals).toHaveTextContent('21/21');
    expect(vitals).toHaveTextContent('Defesa13');
    expect(vitals).toHaveTextContent('Iniciativa+2');

    expect(within(panel).getByRole('group', { name: 'Destreza: 15, modificador +2' })).toBeInTheDocument();
    expect(within(panel).getByRole('group', { name: 'Carisma: 8, modificador −1' })).toBeInTheDocument();

    const skills = within(panel).getByRole('heading', { name: 'Perícias' }).closest('section');
    expect(skills).not.toBeNull();
    const skillScope = within(skills as HTMLElement);

    const furtividade = skillScope.getByText('Furtividade').closest('li');
    expect(furtividade).toHaveClass('skill-row');
    expect(furtividade?.querySelector('.skill-dot')).toHaveClass('is-trained');
    expect(furtividade?.querySelector('.skill-bonus')).toHaveTextContent('+4');

    const investigacao = skillScope.getByText('Investigação').closest('li');
    expect(investigacao?.querySelector('.skill-bonus')).toHaveTextContent('+3');

    const atletismo = skillScope.getByText('Atletismo').closest('li');
    expect(atletismo?.querySelector('.skill-dot')).not.toHaveClass('is-trained');
    expect(atletismo?.querySelector('.skill-bonus')).toHaveTextContent('+0');

    const persuasao = skillScope.getByText('Persuasão').closest('li');
    expect(persuasao?.querySelector('.skill-bonus')).toHaveTextContent('−1');

    expect(within(panel).getByText('Espada curta')).toBeInTheDocument();
    expect(within(panel).getByText('Arco curto')).toBeInTheDocument();
    expect(within(panel).getByText('Manto de viagem')).toBeInTheDocument();
    expect(within(panel).getByText('Mapa rasgado do porto')).toBeInTheDocument();
  });

  it('mostra todos os NPCs como Desconhecido com a nota inicial, sem vazar segredos', async () => {
    const user = userEvent.setup();
    const { panel } = renderSheet();

    await user.click(within(panel).getByRole('tab', { name: 'Relações' }));

    expect(within(panel).queryByText(/Prévia ilustrativa/)).not.toBeInTheDocument();
    expect(within(panel).getByRole('heading', { name: 'Odila Varga' })).toBeInTheDocument();
    expect(within(panel).getByRole('heading', { name: 'Breno Cão-Magro' })).toBeInTheDocument();
    expect(within(panel).getAllByText('Desconhecido')).toHaveLength(2);
    expect(within(panel).getAllByText(/Ainda não há memória deste encontro\./)).toHaveLength(2);
    expect(within(panel).queryByText(/comprou o silêncio dos mineiros/)).not.toBeInTheDocument();
    expect(within(panel).queryByText(/voltou com uma chave que não deveria existir/)).not.toBeInTheDocument();
  });

  it('oferece criar outro personagem a partir da ficha', async () => {
    const user = userEvent.setup();
    const { panel, onNewCharacter } = renderSheet();

    await user.click(within(panel).getByRole('button', { name: 'Criar outro personagem' }));

    expect(onNewCharacter).toHaveBeenCalledTimes(1);
  });
});
