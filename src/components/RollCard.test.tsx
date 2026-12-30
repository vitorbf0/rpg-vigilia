// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModoTeste } from '../app/types';
import { placeholderAdventure, placeholderWorldBundle } from '../content/placeholderWorld';
import { fichaViajantePlaceholder } from '../game/__fixtures__/characterFixture';
import { adjudicarTeste, prepararAdjudicacao } from '../game/adjudicacao';
import { criarEstadoInicial } from '../game/campaign';
import { criarRulesetD20Medio } from '../game/rules/d20Medio';
import type { CheckOptions, CheckRequest, Rng } from '../game/rules/types';
import {
  REVEAL_MAX_MS,
  REVEAL_TIMINGS,
  REVEAL_TOTAL_MS,
  RollCard,
  RollProposal,
  descreverVereditoTeste,
} from './RollCard';

const ESTADO = criarEstadoInicial(
  fichaViajantePlaceholder,
  placeholderWorldBundle.mundo,
  placeholderAdventure,
);

const PEDIDO: CheckRequest = { pericia: 'percepcao', dificuldade: 'media' };

function rngFixo(valores: number[]): Rng {
  const fila = [...valores];
  return {
    roll(): number {
      const proximo = fila.shift();
      if (proximo === undefined) {
        throw new Error('RNG esgotado no teste.');
      }
      return proximo;
    },
  };
}

function resolver(valores: number[], pedido: CheckRequest = PEDIDO, opcoes: CheckOptions = {}) {
  const ruleset = criarRulesetD20Medio(rngFixo(valores));
  return adjudicarTeste(ruleset, pedido, ESTADO, {
    vantagens: opcoes.vantagens,
    desvantagens: opcoes.desvantagens,
  }).resolucao;
}

function stubMatchMedia(reduzirMovimento = false) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reduzirMovimento : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

beforeEach(() => {
  stubMatchMedia(false);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('RollProposal — teste proposto antes da rolagem', () => {
  it('mostra perícia, dificuldade, CD, modificador, proficiência e bônus derivados pelo Ruleset', () => {
    const preparation = prepararAdjudicacao(criarRulesetD20Medio(), PEDIDO, ESTADO);
    const onRoll = vi.fn();

    render(<RollProposal preparation={preparation} onRoll={onRoll} />);

    const card = document.querySelector<HTMLElement>('.roll-card') as HTMLElement;
    expect(card).toHaveAttribute('data-roll-state', 'proposta');
    expect(within(card).getByText('Teste proposto')).toBeInTheDocument();
    expect(within(card).getByText('Percepção')).toBeInTheDocument();
    expect(within(card).getByText('Dificuldade média')).toBeInTheDocument();
    expect(within(card).getByText('CD 13')).toBeInTheDocument();
    expect(within(card).getAllByText('+2')).toHaveLength(2);
    expect(within(card).getByText('+4')).toBeInTheDocument();
    expect(within(card).getByText('1d20')).toBeInTheDocument();
    expect(within(card).getByText('O Ruleset calcula e rola. O resultado é final.')).toBeInTheDocument();

    const button = within(card).getByRole('button', { name: 'Rolar D20 de Percepção, CD 13' });
    fireEvent.click(button);
    expect(onRoll).toHaveBeenCalledTimes(1);
  });

  it('omite proficiência não treinada e explica vantagem com 2d20', () => {
    const preparation = prepararAdjudicacao(
      criarRulesetD20Medio(),
      { pericia: 'persuasao', dificuldade: 'dificil' },
      ESTADO,
      { vantagens: 1 },
    );

    render(<RollProposal preparation={preparation} onRoll={vi.fn()} />);

    const card = document.querySelector<HTMLElement>('.roll-card') as HTMLElement;
    expect(within(card).queryByText('Proficiência')).not.toBeInTheDocument();
    expect(within(card).getByText('2d20')).toBeInTheDocument();
    expect(within(card).getByText(/Vantagem: role 2d20 e use o maior/)).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /Rolar D20 de Persuasão/ })).toBeInTheDocument();
  });
});

describe('RollCard — estático e revelação em quatro estágios', () => {
  it('expõe os tempos dos quatro estágios (+10%) e o teto de segurança', () => {
    expect(REVEAL_TIMINGS).toEqual({ dado: 770, modificador: 600, total: 500, veredito: 550 });
    expect(REVEAL_TOTAL_MS).toBe(2420);
    expect(REVEAL_MAX_MS).toBe(3400);
  });

  it('sem revelação mostra o resultado completo, com conta, margem, frase e ícone, sem botão de pular', () => {
    const resolution = resolver([12]);
    render(<RollCard resolution={resolution} mode="normal" />);

    const card = document.querySelector<HTMLElement>('.roll-card') as HTMLElement;
    expect(card).toHaveAttribute('data-roll-state', 'resultado');
    expect(card).not.toHaveAttribute('aria-busy', 'true');
    expect(within(card).getByText('Resultado do teste')).toBeInTheDocument();
    expect(within(card).getByText('Sucesso')).toBeInTheDocument();
    expect(within(card).getByText('d20 12')).toBeInTheDocument();
    expect(within(card).getByText('Total')).toBeInTheDocument();
    expect(within(card).getByText('16')).toBeInTheDocument();
    expect(within(card).getByText('12 + 4 = 16')).toBeInTheDocument();
    expect(within(card).getByText('CD 13 · margem +3')).toBeInTheDocument();
    expect(within(card).getByText('Por pouco! Passou raspando.')).toBeInTheDocument();
    expect(card.querySelector('.roll-verdict svg')).not.toBeNull();
    expect(within(card).queryByRole('button', { name: 'Pular animação' })).not.toBeInTheDocument();
    expect(card).toHaveAttribute(
      'aria-label',
      'Resultado do teste de Percepção: Sucesso, total 16, CD 13.',
    );
  });

  it('mantém “Pular animação” antes dos valores revelados para o controle não se deslocar entre estágios', () => {
    const resolution = resolver([12]);
    render(<RollCard resolution={resolution} mode="normal" revealing seed="turno-1" />);

    const card = document.querySelector<HTMLElement>('.roll-card') as HTMLElement;
    const pular = within(card).getByRole('button', { name: 'Pular animação' });
    const valores = card.querySelector('.roll-math') as HTMLElement | null;

    expect(valores).not.toBeNull();
    expect(pular.compareDocumentPosition(valores as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('revela dado → modificador → total → veredito e chama onRevealEnd uma única vez', () => {
    vi.useFakeTimers();
    const onRevealEnd = vi.fn();
    const resolution = resolver([12]);

    render(
      <RollCard resolution={resolution} mode="normal" revealing seed="turno-1" onRevealEnd={onRevealEnd} />,
    );

    const card = document.querySelector<HTMLElement>('.roll-card') as HTMLElement;
    expect(card).toHaveAttribute('data-reveal-stage', 'dado');
    expect(card).toHaveAttribute('aria-busy', 'true');
    expect(within(card).getByText('Rolando o teste')).toBeInTheDocument();
    expect(card.querySelector('[data-rolling="true"]')).not.toBeNull();
    expect(within(card).queryByText('Sucesso')).not.toBeInTheDocument();
    expect(within(card).queryByText('d20 12')).not.toBeInTheDocument();
    expect(within(card).queryByText('Total')).not.toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Pular animação' })).toBeInTheDocument();
    expect(onRevealEnd).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(REVEAL_TIMINGS.dado);
    });

    expect(card).toHaveAttribute('data-reveal-stage', 'modificador');
    expect(card.querySelector('[data-rolling="true"]')).toBeNull();
    expect(within(card).getByText('d20 12')).toBeInTheDocument();
    expect(within(card).getAllByText('+2')).toHaveLength(2);
    expect(within(card).queryByText('Sucesso')).not.toBeInTheDocument();
    expect(within(card).queryByText('Total')).not.toBeInTheDocument();
    expect(onRevealEnd).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(REVEAL_TIMINGS.modificador);
    });

    expect(card).toHaveAttribute('data-reveal-stage', 'total');
    expect(within(card).getByText('Total')).toBeInTheDocument();
    expect(within(card).getByText('16')).toBeInTheDocument();
    expect(within(card).getByText('12 + 4 = 16')).toBeInTheDocument();
    expect(within(card).getByText('CD 13 · margem +3')).toBeInTheDocument();
    expect(within(card).queryByText('Sucesso')).not.toBeInTheDocument();
    expect(within(card).queryByText(/total 16 — Sucesso\./)).not.toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Pular animação' })).toBeInTheDocument();
    expect(onRevealEnd).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(REVEAL_TIMINGS.total);
    });

    expect(card).toHaveAttribute('data-reveal-stage', 'veredito');
    expect(within(card).getByText('Sucesso')).toBeInTheDocument();
    expect(within(card).getByText('Total')).toBeInTheDocument();
    expect(within(card).getByText('16')).toBeInTheDocument();
    expect(within(card).getByText(/total 16 — Sucesso\./)).toBeInTheDocument();
    expect(within(card).getByText('Por pouco! Passou raspando.')).toBeInTheDocument();
    expect(onRevealEnd).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(REVEAL_TIMINGS.veredito);
    });

    expect(card).toHaveAttribute('data-reveal-stage', 'fim');
    expect(card).not.toHaveAttribute('aria-busy', 'true');
    expect(onRevealEnd).toHaveBeenCalledTimes(1);
    expect(within(card).queryByRole('button', { name: 'Pular animação' })).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(REVEAL_TOTAL_MS * 2);
    });
    expect(onRevealEnd).toHaveBeenCalledTimes(1);
  });

  it('descreve o veredito de forma determinística por margem e crítico, sem depender de cor', () => {
    const criticoSucesso = descreverVereditoTeste(resolver([20]));
    expect(criticoSucesso).toMatchObject({ selo: 'Sucesso', icone: 'faisca', variacao: 'critico' });
    expect(criticoSucesso.frase).toMatch(/vinte natural/i);

    const criticoFalha = descreverVereditoTeste(resolver([1]));
    expect(criticoFalha).toMatchObject({ selo: 'Falha', icone: 'alerta', variacao: 'critico' });
    expect(criticoFalha.frase).not.toBe(criticoSucesso.frase);

    const naRisca = descreverVereditoTeste(resolver([9]));
    expect(naRisca).toMatchObject({ selo: 'Sucesso', variacao: 'apertado' });
    expect(naRisca.frase).toMatch(/risca/i);

    const apertado = descreverVereditoTeste(resolver([10]));
    expect(apertado).toMatchObject({ selo: 'Sucesso', icone: 'check', variacao: 'apertado' });
    expect(apertado.frase).toBe('Por pouco! Passou raspando.');

    const confortavel = descreverVereditoTeste(resolver([13]));
    expect(confortavel).toMatchObject({ selo: 'Sucesso', variacao: 'confortavel' });
    const folgado = descreverVereditoTeste(resolver([17]));
    expect(folgado).toMatchObject({ selo: 'Sucesso', variacao: 'folgado' });

    const quase = descreverVereditoTeste(resolver([8]));
    expect(quase).toMatchObject({ selo: 'Falha', icone: 'alerta', variacao: 'quase' });
    const errou = descreverVereditoTeste(resolver([5]));
    expect(errou).toMatchObject({ selo: 'Falha', variacao: 'errou' });
    const longe = descreverVereditoTeste({
      ...resolver([12]),
      total: 4,
      sucesso: false,
      critico: null,
    });
    expect(longe).toMatchObject({ selo: 'Falha', variacao: 'longe' });

    const frases = [criticoSucesso, criticoFalha, apertado, confortavel, folgado, quase, errou, longe].map(
      (item) => item.frase,
    );
    expect(new Set(frases).size).toBe(frases.length);
    expect(descreverVereditoTeste(resolver([10]))).toEqual(apertado);
  });

  it('mostra o crítico com selo, frase e ícone próprios no veredito', () => {
    vi.useFakeTimers();
    const resolution = resolver([20]);
    render(<RollCard resolution={resolution} mode="normal" revealing seed="turno-critico" onRevealEnd={vi.fn()} />);
    const card = document.querySelector<HTMLElement>('.roll-card') as HTMLElement;

    act(() => {
      vi.advanceTimersByTime(REVEAL_TIMINGS.dado + REVEAL_TIMINGS.modificador + REVEAL_TIMINGS.total);
    });

    expect(card).toHaveAttribute('data-reveal-stage', 'veredito');
    expect(within(card).getByText('Sucesso')).toBeInTheDocument();
    expect(within(card).getByText('Crítico natural')).toBeInTheDocument();
    expect(within(card).getByText(/vinte natural/i)).toBeInTheDocument();
    const selo = card.querySelector('.roll-verdict');
    expect(selo).toHaveClass('is-critico');
    expect(selo?.querySelector('svg')).not.toBeNull();
  });

  it('anima os números do dado durante o primeiro estágio sem revelar a face final', () => {
    vi.useFakeTimers();
    const resolution = resolver([12]);
    render(<RollCard resolution={resolution} mode="normal" revealing seed="turno-ciclo" onRevealEnd={vi.fn()} />);

    const rolando = document.querySelector<HTMLElement>('[data-rolling="true"]') as HTMLElement;
    const leituras = new Set<string>();
    for (let passo = 0; passo < 6; passo += 1) {
      act(() => {
        vi.advanceTimersByTime(70);
      });
      const numeros = Array.from(rolando.querySelectorAll('.roll-die-face')).map((face) => face.textContent ?? '');
      for (const numero of numeros) {
        const valor = Number(numero);
        expect(valor).toBeGreaterThanOrEqual(1);
        expect(valor).toBeLessThanOrEqual(20);
      }
      leituras.add(numeros.join(','));
    }
    expect(leituras.size).toBeGreaterThan(1);
  });

  it('em vantagem mostra dois dados e destaca o escolhido no estágio do modificador', () => {
    vi.useFakeTimers();
    const resolution = resolver([4, 17], PEDIDO, { vantagens: 1 });
    render(<RollCard resolution={resolution} mode="normal" revealing seed="turno-vantagem" onRevealEnd={vi.fn()} />);

    const card = document.querySelector<HTMLElement>('.roll-card') as HTMLElement;
    expect(card.querySelectorAll('[data-rolling="true"] .roll-die-face')).toHaveLength(2);
    act(() => {
      vi.advanceTimersByTime(REVEAL_TIMINGS.dado);
    });

    expect(within(card).getByText('dados 4 e 17 · escolhido 17 (vantagem)')).toBeInTheDocument();
    const faces = Array.from(card.querySelectorAll('.roll-dice .roll-die-face'));
    expect(faces).toHaveLength(2);
    expect(faces[0]).toHaveTextContent('4');
    expect(faces[1]).toHaveTextContent('17');
    expect(faces[1]).toHaveClass('is-chosen');
    expect(faces[0]).not.toHaveClass('is-chosen');
  });

  it('“Pular animação” encerra na hora e não dispara de novo depois', () => {
    vi.useFakeTimers();
    const onRevealEnd = vi.fn();
    const resolution = resolver([3], { pericia: 'persuasao', dificuldade: 'media' });
    render(<RollCard resolution={resolution} mode="normal" revealing seed="turno-pular" onRevealEnd={onRevealEnd} />);

    const card = document.querySelector<HTMLElement>('.roll-card') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: 'Pular animação' }));

    expect(card).toHaveAttribute('data-reveal-stage', 'fim');
    expect(within(card).getByText('Falha')).toBeInTheDocument();
    expect(onRevealEnd).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(REVEAL_TOTAL_MS * 2);
    });
    expect(onRevealEnd).toHaveBeenCalledTimes(1);
  });

  it('com prefers-reduced-motion entrega o resultado imediato, sem estágios nem botão pular', () => {
    stubMatchMedia(true);
    const onRevealEnd = vi.fn();
    const resolution = resolver([12]);
    render(<RollCard resolution={resolution} mode="economico" revealing seed="turno-reduzido" onRevealEnd={onRevealEnd} />);

    const card = document.querySelector<HTMLElement>('.roll-card') as HTMLElement;
    expect(card).toHaveAttribute('data-reveal-stage', 'fim');
    expect(card).not.toHaveAttribute('aria-busy', 'true');
    expect(within(card).getByText('Sucesso')).toBeInTheDocument();
    expect(within(card).getByText('Total')).toBeInTheDocument();
    expect(within(card).getByText(/Modo econômico: o Ruleset resolveu o teste/)).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Pular animação' })).not.toBeInTheDocument();
    expect(onRevealEnd).toHaveBeenCalledTimes(1);
  });

  it('finaliza a revelação se a aba ficar oculta (visibilitychange)', () => {
    vi.useFakeTimers();
    const onRevealEnd = vi.fn();
    const resolution = resolver([12]);
    render(<RollCard resolution={resolution} mode="normal" revealing seed="turno-oculto" onRevealEnd={onRevealEnd} />);
    const card = document.querySelector<HTMLElement>('.roll-card') as HTMLElement;

    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(card).toHaveAttribute('data-reveal-stage', 'fim');
    expect(onRevealEnd).toHaveBeenCalledTimes(1);
    visibility.mockRestore();
  });

  it('modo econômico mantém a nota e a pendência de desfecho só aparece quando solicitada', () => {
    const resolution = resolver([12], PEDIDO, { });
    const { rerender } = render(<RollCard resolution={resolution} mode="economico" />);
    expect(screen.getByText(/Modo econômico: o Ruleset resolveu o teste/)).toBeInTheDocument();
    expect(screen.queryByText('O Mestre está narrando o desfecho…')).not.toBeInTheDocument();

    const modo: ModoTeste = 'normal';
    rerender(<RollCard resolution={resolution} mode={modo} pendingOutcome />);
    expect(screen.getByText('O Mestre está narrando o desfecho…')).toBeInTheDocument();
  });
});
