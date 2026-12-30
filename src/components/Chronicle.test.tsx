// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChronicleTurn } from '../app/types';
import { placeholderWorldBundle } from '../content/placeholderWorld';
import { fichaViajantePlaceholder } from '../game/__fixtures__/characterFixture';
import { criarLexicoDestaque, type LexicoDestaque } from '../game/destaqueNarrativo';
import { Chronicle } from './Chronicle';

const FICHA = {
  ...fichaViajantePlaceholder,
  nome: 'Bruna',
  companheiro: { tipo: 'pessoa' as const, nome: 'Tia Rosa', descricao: '' },
};

const DECISION = {
  narracao:
    'Odila Varga mede Bruna em silêncio. Na Taberna do Corvo Torto, diante da Casa do Dízimo, o ar pesa.\n\nTia Rosa observa O sino da mina e a Moeda de prata fria. Kael Ferro espera com **Breno** e <b>Odila</b>.',
  teste_proposto: null,
  sugestoes: [
    { rotulo: 'Percepção', acao: 'Olho ao redor com calma.' },
    { rotulo: 'Sem teste', acao: 'Agradeço e saio.' },
  ],
};

const OUTCOME = {
  narracao: 'Odila solta o ar. A Espada curta brilha sobre o balcão.',
  sugestoes: [
    { rotulo: 'Sem teste', acao: 'Agradeço e saio.' },
    { rotulo: 'Percepção', acao: 'Observo a porta.' },
  ],
};

function lexicoPadrao(): LexicoDestaque {
  return criarLexicoDestaque({ bundle: placeholderWorldBundle, personagem: FICHA });
}

function turnoComNarracao(overrides: Partial<ChronicleTurn> = {}): ChronicleTurn {
  return {
    id: 'turno-1',
    action: 'Pergunto a Odila quem está pagando.',
    tag: 'Persuasão',
    createdAt: '2026-01-01T00:00:00.000Z',
    mode: 'normal',
    phase: 'completa',
    decision: DECISION,
    outcome: OUTCOME,
    ...overrides,
  };
}

function renderChronicle(
  turns: ChronicleTurn[],
  lexico: LexicoDestaque = lexicoPadrao(),
  overrides: Partial<React.ComponentProps<typeof Chronicle>> = {},
) {
  return render(
    <Chronicle
      turns={turns}
      hasConfig
      busy={false}
      latestTurnId={turns.at(-1)?.id ?? null}
      onOpenSettings={vi.fn()}
      onRetry={vi.fn()}
      onRoll={vi.fn()}
      onRevealEnd={vi.fn()}
      prepararTeste={() => {
        throw new Error('Não deveria preparar teste neste turno.');
      }}
      rollingTurnId={null}
      lexicoDestaque={lexico}
      bundle={placeholderWorldBundle}
      localAtualId="taberna-corvo-torto"
      feedRef={createRef<HTMLDivElement>()}
      {...overrides}
    />,
  );
}

function textosDe(seletor: string): string[] {
  return Array.from(document.querySelectorAll<HTMLElement>(seletor)).map(
    (element) => element.textContent ?? '',
  );
}

afterEach(() => {
  cleanup();
});

describe('Chronicle - destaque narrativo local (1B.3)', () => {
  it('expõe a crônica como região navegável e os metadados como grupo nomeado', () => {
    renderChronicle([
      turnoComNarracao({
        meta: {
          provider: 'gemini',
          providerName: 'Google Gemini',
          model: 'gemini-2.5-flash',
          latencyMs: 1200,
          repaired: false,
          logicalCalls: 2,
          leitura: { latencyMs: 600, repaired: false, logicalCalls: 1 },
          desfecho: { latencyMs: 600, repaired: false, logicalCalls: 1 },
        },
      }),
    ]);

    expect(screen.getByRole('region', { name: 'Crônica da mesa de prova' })).toBeInTheDocument();
    expect(
      screen.getAllByRole('group', { name: 'Metadados da resposta' }).length,
    ).toBeGreaterThan(0);
  });
  it('destaca entidades conhecidas na prosa do Mestre com categoria e preserva o texto original', () => {
    renderChronicle([turnoComNarracao()]);

    expect(textosDe('.master-prose .entity--jogador')).toEqual(['Bruna']);
    expect(textosDe('.master-prose .entity--pessoa')).toEqual([
      'Odila Varga',
      'Tia Rosa',
      'Breno',
      'Odila',
      'Odila',
    ]);
    expect(textosDe('.master-prose .entity--lugar')).toEqual(['Taberna do Corvo Torto']);
    expect(textosDe('.master-prose .entity--faccao')).toEqual(['Casa do Dízimo']);
    expect(textosDe('.master-prose .entity--saber')).toEqual(['O sino da mina']);
    expect(textosDe('.master-prose .entity--item')).toEqual(['Moeda de prata fria', 'Espada curta']);

    const entidade = document.querySelector<HTMLElement>('.master-prose .entity--pessoa');
    expect(entidade).toHaveAttribute('data-categoria', 'pessoa');
    expect(entidade).toHaveClass('entity', 'entity--pessoa');

    // Texto desconhecido não é destacado e a marcação vinda da IA fica literal.
    expect(textosDe('.master-prose .entity').join('|')).not.toContain('Kael');
    const prosa = textosDe('.master-prose p');
    expect(prosa[0]).toBe(
      'Odila Varga mede Bruna em silêncio. Na Taberna do Corvo Torto, diante da Casa do Dízimo, o ar pesa.',
    );
    expect(prosa[1]).toBe(
      'Tia Rosa observa O sino da mina e a Moeda de prata fria. Kael Ferro espera com **Breno** e <b>Odila</b>.',
    );
    expect(prosa[2]).toBe('Odila solta o ar. A Espada curta brilha sobre o balcão.');
    expect(document.querySelector('.master-prose mark')).toBeNull();
    expect(document.querySelector('.master-prose strong')).toBeNull();
    expect(document.querySelector('.master-prose b')).toBeNull();
    expect(document.querySelector('.master-prose i')).toBeNull();
  });

  it('não destaca a abertura autoral, apenas a prosa do Mestre', () => {
    renderChronicle([turnoComNarracao()]);

    const abertura = document.querySelector('.opening');
    expect(abertura).not.toBeNull();
    expect(abertura?.textContent).toContain('Odila Varga');
    expect(abertura?.textContent).toContain('Taberna do Corvo Torto');
    expect(abertura?.querySelector('.entity')).toBeNull();
    expect(document.querySelectorAll('.master-prose .entity').length).toBeGreaterThan(0);
  });

  it('não muta o turno: o destaque existe só na renderização', () => {
    const turno = turnoComNarracao();
    const antes = structuredClone(turno);
    renderChronicle([turno]);

    expect(turno).toEqual(antes);
    expect(document.querySelectorAll('.master-prose .entity').length).toBeGreaterThan(0);
  });

  it('exibe legenda recolhível com as seis categorias', () => {
    renderChronicle([turnoComNarracao()]);

    const resumo = screen.getByText('Legenda de destaques');
    const legenda = resumo.closest('details') as HTMLElement | null;
    expect(legenda).not.toBeNull();
    expect(legenda).not.toHaveAttribute('open');
    const itens = within(legenda as HTMLElement).getAllByRole('listitem');
    expect(itens).toHaveLength(6);
    for (const rotulo of ['Jogador', 'Pessoa', 'Lugar', 'Item', 'Facção', 'Saber']) {
      expect(within(legenda as HTMLElement).getByText(rotulo)).toBeInTheDocument();
    }
    expect(legenda?.querySelector('.entity--jogador')).not.toBeNull();
    expect(legenda?.querySelector('.entity--saber')).not.toBeNull();
  });

  it('omite a legenda enquanto não há narração do Mestre', () => {
    renderChronicle([]);
    expect(screen.queryByText('Legenda de destaques')).not.toBeInTheDocument();
  });

  it('mostra cena, abertura e aventura do snapshot da campanha, não do placeholder atual', () => {
    const bundle = structuredClone(placeholderWorldBundle);
    const cena = bundle.mundo.locais[1]!;
    cena.nome = 'Cena do Snapshot';
    bundle.aventuras[0]!.titulo = 'Aventura do Snapshot';
    bundle.aventuras[0]!.abertura = [
      'Abertura gravada no snapshot da campanha, longa o suficiente para o schema.',
    ];

    renderChronicle([], lexicoPadrao(), { bundle, localAtualId: cena.id });

    expect(screen.getByRole('heading', { name: 'Cena do Snapshot' })).toBeInTheDocument();
    expect(
      screen.getByText('Abertura gravada no snapshot da campanha, longa o suficiente para o schema.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Aventura do Snapshot')).toBeInTheDocument();
    expect(screen.queryByText('A Taberna do Corvo Torto')).not.toBeInTheDocument();
    expect(screen.queryByText('Ao anoitecer, antes do terceiro sino')).not.toBeInTheDocument();
  });
});
