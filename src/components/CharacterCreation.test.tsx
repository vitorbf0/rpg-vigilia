// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CharacterSheet } from '../game/character';
import { fichaViajantePlaceholder } from '../game/__fixtures__/characterFixture';
import { CharacterCreation } from './CharacterCreation';

afterEach(() => {
  cleanup();
});

describe('CharacterCreation', () => {
  it('mostra as quatro classes e impede iniciar com campos vazios, explicando cada pendência', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();

    render(<CharacterCreation onComplete={onComplete} />);

    expect(
      screen.getByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    const preview = screen.getByRole('complementary', { name: 'Prévia da ficha' });
    expect(within(preview).getByText('Seu nome')).toBeInTheDocument();
    expect(within(preview).getByRole('group', { name: 'Pontos de vida: a definir' })).toBeInTheDocument();
    expect(within(preview).getByRole('group', { name: 'Defesa: a definir' })).toBeInTheDocument();
    expect(within(preview).getByRole('group', { name: 'Iniciativa: a definir' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Iniciar aventura' }));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Informe um nome de 2 a 40 caracteres.');
    expect(alert).toHaveTextContent('Distribua os seis valores do array padrão (15, 14, 13, 12, 10, 8), sem repetir.');
    expect(alert).toHaveTextContent('Escolha uma classe para continuar.');
    expect(screen.queryByText('Informe uma origem de 2 a 60 caracteres.')).not.toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('cria um Guerreiro personalizado com atributos, perícias, equipamento e prévia ao vivo', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();

    render(<CharacterCreation onComplete={onComplete} />);
    const preview = screen.getByRole('complementary', { name: 'Prévia da ficha' });

    await user.type(screen.getByLabelText('Nome'), 'Bruna');
    expect(within(preview).getByText('Bruna')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /Guerreiro/ }));

    expect(screen.getByText('Postura de Escudo')).toBeInTheDocument();
    expect(screen.getByText(/Ainda sem efeito mecânico/)).toBeInTheDocument();
    expect(screen.getByText('Espada curta')).toBeInTheDocument();
    expect(screen.getByText('Escudo de madeira')).toBeInTheDocument();
    expect(screen.getByText('Manto de viagem')).toBeInTheDocument();

    const form = screen.getByRole('form', { name: 'Criação de personagem' });
    expect(screen.getByRole('checkbox', { name: /Acrobacia/ })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Percepção/ })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /Furtividade/ })).not.toBeInTheDocument();
    expect(within(form).getByText('Atletismo')).toBeInTheDocument();
    expect(within(form).getByText('Intimidação')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Preencher em ordem' }));
    expect(screen.getByLabelText('Força')).toHaveValue('15');
    expect(screen.getByLabelText('Destreza')).toHaveValue('14');
    expect(screen.getByLabelText('Constituição')).toHaveValue('13');
    expect(screen.getByLabelText('Inteligência')).toHaveValue('12');
    expect(screen.getByLabelText('Sabedoria')).toHaveValue('10');
    expect(screen.getByLabelText('Carisma')).toHaveValue('8');

    expect(within(preview).getByRole('group', { name: 'Pontos de vida: 25 de 25' })).toBeInTheDocument();
    expect(within(preview).getByRole('group', { name: 'Defesa: 15' })).toBeInTheDocument();
    expect(within(preview).getByRole('group', { name: 'Iniciativa: +2' })).toBeInTheDocument();
    expect(within(preview).getByText('Guerreiro · Nível 1')).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /Acrobacia/ }));
    await user.click(screen.getByRole('checkbox', { name: /Percepção/ }));
    expect(screen.getByRole('checkbox', { name: /Persuasão/ })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /Sobrevivência/ })).toBeDisabled();

    const perceptionRow = within(preview).getByText('Percepção').closest('li');
    expect(perceptionRow).toHaveTextContent('+2');
    expect(perceptionRow).toHaveClass('is-trained');

    await user.click(screen.getByRole('button', { name: 'Iniciar aventura' }));

    expect(onComplete).toHaveBeenCalledTimes(1);
    const ficha = onComplete.mock.calls[0]?.[0] as CharacterSheet;
    expect(ficha).toMatchObject({
      nome: 'Bruna',
      origem: 'Vale da Cinza',
      nivel: 1,
      pvAtual: 25,
      pvMaximo: 25,
      defesa: 15,
      iniciativa: 2,
      classe: { id: 'guerreiro', nome: 'Guerreiro' },
    });
    expect(ficha.atributos).toEqual({ for: 15, des: 14, con: 13, int: 12, sab: 10, car: 8 });
    expect(ficha.periciasTreinadas).toEqual(['atletismo', 'acrobacia', 'percepcao', 'intimidacao']);
    expect(ficha.inventario.map((item) => item.nome)).toEqual([
      'Espada curta',
      'Escudo de madeira',
      'Manto de viagem',
    ]);
  });

  it('limita as perícias opcionais à quantidade da classe e limpa a escolha ao trocar de classe', async () => {
    const user = userEvent.setup();
    render(<CharacterCreation onComplete={vi.fn()} />);

    await user.click(screen.getByRole('radio', { name: /Batedor/ }));
    const acrobacia = screen.getByRole('checkbox', { name: /Acrobacia/ });
    const atletismo = screen.getByRole('checkbox', { name: /Atletismo/ });
    const investigacao = screen.getByRole('checkbox', { name: /Investigação/ });
    await user.click(acrobacia);
    await user.click(atletismo);

    expect(acrobacia).toBeChecked();
    expect(atletismo).toBeChecked();
    expect(investigacao).toBeDisabled();
    expect(screen.getByText('2 de 2 escolhidas')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /Conjurador/ }));
    expect(screen.queryByRole('checkbox', { name: /Acrobacia/ })).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Enganação/ })).not.toBeChecked();
    expect(screen.getByText('0 de 2 escolhidas')).toBeInTheDocument();
  });

  it('mostra erro de perícias quando a classe foi escolhida sem completar as escolhas', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<CharacterCreation onComplete={onComplete} />);

    await user.type(screen.getByLabelText('Nome'), 'Bruna');
    await user.click(screen.getByRole('radio', { name: /Guerreiro/ }));
    await user.click(screen.getByRole('button', { name: 'Preencher em ordem' }));
    await user.click(screen.getByRole('button', { name: 'Iniciar aventura' }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Escolha 2 perícias diferentes entre as opções de Guerreiro.',
    );
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('o atalho “Usar Viajante (Batedor)” cria e entrega a ficha ajustada às regras', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<CharacterCreation onComplete={onComplete} />);

    await user.click(screen.getByRole('button', { name: 'Usar Viajante (Batedor)' }));

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0]?.[0]).toEqual(fichaViajantePlaceholder);
    expect((onComplete.mock.calls[0]?.[0] as CharacterSheet).pvMaximo).toBe(21);
  });
});
