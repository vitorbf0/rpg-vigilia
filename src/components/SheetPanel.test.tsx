// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { placeholderAdventure, placeholderWorld } from '../content/placeholderWorld';
import { fichaViajantePlaceholder } from '../game/__fixtures__/characterFixture';
import { criarEstadoInicial } from '../game/campaign';
import {
  criarFicha,
  gerarClassePersonalizada,
  rascunhoViajante,
  type CharacterSheet,
} from '../game/character';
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
      world={placeholderWorld}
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

  it('navega entre as abas com setas e mantém apenas a aba ativa no tab order', async () => {
    const user = userEvent.setup();
    const { panel } = renderSheet();
    const ficha = within(panel).getByRole('tab', { name: 'Ficha' });
    const relacoes = within(panel).getByRole('tab', { name: 'Relações' });

    expect(ficha).toHaveAttribute('tabindex', '0');
    expect(relacoes).toHaveAttribute('tabindex', '-1');

    ficha.focus();
    await user.keyboard('{ArrowRight}');
    expect(relacoes).toHaveFocus();
    expect(relacoes).toHaveAttribute('aria-selected', 'true');
    expect(ficha).toHaveAttribute('tabindex', '-1');
    expect(within(panel).getByRole('tabpanel', { name: 'Relações' })).toBeInTheDocument();

    await user.keyboard('{ArrowLeft}');
    expect(ficha).toHaveFocus();
    expect(ficha).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{End}');
    expect(relacoes).toHaveFocus();
    expect(relacoes).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{Home}');
    expect(ficha).toHaveFocus();
    expect(ficha).toHaveAttribute('aria-selected', 'true');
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

  it('mostra aparência, história, companheiro e classe personalizada', () => {
    const personalizada = {
      ...gerarClassePersonalizada(
        'Uma ladina que vive nas sombras, usa arco e segue rastros',
        placeholderWorld.classesBase,
      ),
      armasIniciais: ['Arco élfico', 'Flechas de prata'],
      magiasIniciais: ['Flecha de luz'],
    };
    const ficha: CharacterSheet = criarFicha(
      {
        ...rascunhoViajante(),
        nome: 'Bruna',
        genero: 'mulher',
        aparencia: 'Olhos cinzentos e casaco de lã gasto.',
        origem: 'Cresceu entre os barcos do rio e aprendeu a ouvir o que a água esconde.',
        companheiro: {
          tipo: 'animal',
          nome: 'Corvo',
          descricao: 'Ave de asa marcada que pousa no ombro.',
        },
        classePersonalizada: personalizada,
      },
      placeholderWorld,
    );
    const estado = criarEstadoInicial(ficha, placeholderWorld, placeholderAdventure);
    render(
      <SheetPanel
        isCompact={false}
        isOpen={false}
        onClose={vi.fn()}
        character={ficha}
        relations={estado.relacoes}
        world={placeholderWorld}
        onNewCharacter={vi.fn()}
      />,
    );
    const panel = screen.getByRole('complementary', { name: 'Ficha e relações' });

    expect(within(panel).getByRole('heading', { name: 'Bruna' })).toBeInTheDocument();
    expect(within(panel).getByText(`${personalizada.nome} · Nível 1`)).toBeInTheDocument();
    expect(within(panel).getByText('Classe personalizada · base Batedor (draft)')).toBeInTheDocument();
    expect(within(panel).getByText(personalizada.descricao)).toBeInTheDocument();
    expect(within(panel).getByText('Armas iniciais')).toBeInTheDocument();
    expect(within(panel).getByText('Arco élfico · Flechas de prata')).toBeInTheDocument();
    expect(within(panel).getByText('Magias iniciais')).toBeInTheDocument();
    expect(within(panel).getByText('Flecha de luz')).toBeInTheDocument();

    const historia = within(panel)
      .getByRole('heading', { name: 'Retrato e história' })
      .closest('section') as HTMLElement;
    const escopo = within(historia);
    expect(escopo.getByText('Aparência')).toBeInTheDocument();
    expect(escopo.getByText('Olhos cinzentos e casaco de lã gasto.')).toBeInTheDocument();
    expect(escopo.getByText('Origem e história')).toBeInTheDocument();
    expect(
      escopo.getByText('Cresceu entre os barcos do rio e aprendeu a ouvir o que a água esconde.'),
    ).toBeInTheDocument();
    expect(escopo.getByText('Companheiro')).toBeInTheDocument();
    expect(escopo.getByText('Animal: Corvo — Ave de asa marcada que pousa no ombro.')).toBeInTheDocument();
  });

  it('mostra textos neutros no Viajante e não anuncia classe personalizada', () => {
    const { panel } = renderSheet();

    const historia = within(panel)
      .getByRole('heading', { name: 'Retrato e história' })
      .closest('section') as HTMLElement;
    const escopo = within(historia);
    expect(escopo.getByText('Não informada.')).toBeInTheDocument();
    expect(escopo.getByText('Vale da Cinza')).toBeInTheDocument();
    expect(escopo.getByText('Nenhum.')).toBeInTheDocument();
    expect(within(panel).queryByText(/Classe personalizada/)).not.toBeInTheDocument();
    expect(within(panel).queryByText('Armas iniciais')).not.toBeInTheDocument();
    expect(within(panel).queryByText('Magias iniciais')).not.toBeInTheDocument();
  });

  it('oferece criar outro personagem a partir da ficha e avisa que o save será substituído', async () => {
    const user = userEvent.setup();
    const { panel, onNewCharacter } = renderSheet();

    expect(
      within(panel).getByText(/substitui a campanha salva neste navegador e mantém sua chave de IA/),
    ).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Criar outro personagem' }));

    expect(onNewCharacter).toHaveBeenCalledTimes(1);
  });

  it('usa o mundo do snapshot salvo para NPCs e classes base', async () => {
    const user = userEvent.setup();
    const mundo = structuredClone(placeholderWorld);
    mundo.npcs[0]!.nome = 'Mestra do Snapshot';
    const estado = criarEstadoInicial(fichaViajantePlaceholder, mundo, placeholderAdventure);
    render(
      <SheetPanel
        isCompact={false}
        isOpen={false}
        onClose={vi.fn()}
        character={fichaViajantePlaceholder}
        relations={estado.relacoes}
        world={mundo}
        onNewCharacter={vi.fn()}
      />,
    );
    const panel = screen.getByRole('complementary', { name: 'Ficha e relações' });

    await user.click(within(panel).getByRole('tab', { name: 'Relações' }));
    expect(within(panel).getByRole('heading', { name: 'Mestra do Snapshot' })).toBeInTheDocument();
    expect(within(panel).queryByText('Odila Varga')).not.toBeInTheDocument();
  });
});
