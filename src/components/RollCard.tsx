import { useEffect, useRef, useState } from 'react';
import { DIFICULDADE_LABEL } from '../ai/schema';
import type { ModoTeste } from '../app/types';
import type { ResolucaoTeste } from '../game/adjudicacao';
import { formatarModificador } from '../game/rules/catalog';
import type { CheckPreparation } from '../game/rules/types';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { skillTone } from '../lib/format';
import { IconAlert, IconCheck, IconD20 } from './Icons';

/** Duração de cada estágio da revelação (ms). A soma é o tempo total do reveal. */
export const REVEAL_TIMINGS = {
  dado: 700,
  modificador: 550,
  veredito: 450,
} as const;

export const REVEAL_TOTAL_MS =
  REVEAL_TIMINGS.dado + REVEAL_TIMINGS.modificador + REVEAL_TIMINGS.veredito;

/** Teto de segurança para aba em segundo plano, onde timers podem ser estrangulados. */
export const REVEAL_MAX_MS = 2600;

type RevealStage = 'dado' | 'modificador' | 'veredito' | 'fim';

interface RollProposalProps {
  preparation: CheckPreparation;
  onRoll: () => void;
}

interface RollCardProps {
  resolution: ResolucaoTeste;
  mode: ModoTeste;
  /** Etapa de desfecho em andamento: o cartão fica visível enquanto o Mestre narra. */
  pendingOutcome?: boolean;
  /** Revelação em 3 estágios em andamento (dado → modificador → veredito). */
  revealing?: boolean;
  /** Semente determinística da animação cosmética (nunca alimenta regra). */
  seed?: string;
  onRevealEnd?: () => void;
}

function dadosTexto(resolution: ResolucaoTeste): string {
  if (resolution.modo === 'normal') {
    return `d20 ${resolution.dado}`;
  }
  const rotuloModo = resolution.modo === 'vantagem' ? 'vantagem' : 'desvantagem';
  return `dados ${resolution.dados.join(' e ')} · escolhido ${resolution.dado} (${rotuloModo})`;
}

function criticoTexto(resolution: ResolucaoTeste): string | null {
  if (resolution.critico === 'sucesso') {
    return 'Crítico natural';
  }
  if (resolution.critico === 'falha') {
    return 'Falha crítica';
  }
  return null;
}

/** PRNG cosmético isolado, semeado pelo id do turno; não tem relação com o RNG do Ruleset. */
function cosmeticRng(seed: string): () => number {
  let hash = 2166136261 >>> 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  let state = (hash || 1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function DiceFaces({
  faces,
  chosenValue,
  rolling = false,
}: {
  faces: number[];
  chosenValue?: number;
  rolling?: boolean;
}) {
  let chosenMarked = false;
  return (
    <span
      className={`roll-dice ${rolling ? 'is-rolling' : ''}`}
      {...(rolling ? { 'data-rolling': 'true' } : {})}
      aria-hidden="true"
    >
      {faces.map((face, index) => {
        let chosen = false;
        if (!rolling && faces.length > 1 && !chosenMarked && face === chosenValue) {
          chosen = true;
          chosenMarked = true;
        }
        return (
          <span key={index} className={`roll-die-face ${chosen ? 'is-chosen' : ''}`}>
            {face}
          </span>
        );
      })}
    </span>
  );
}

/**
 * Teste proposto pelo Mestre: exibe os valores derivados pelo Ruleset
 * (`prepararTeste`) e só rola quando o jogador aciona o botão.
 */
export function RollProposal({ preparation, onRoll }: RollProposalProps) {
  const tone = skillTone(preparation.periciaLabel);
  const difficulty = DIFICULDADE_LABEL[preparation.dificuldade].toLowerCase();
  const dadosLabel = preparation.modo === 'normal' ? '1d20' : '2d20';
  const modoHint =
    preparation.modo === 'vantagem'
      ? 'Vantagem: role 2d20 e use o maior.'
      : preparation.modo === 'desvantagem'
        ? 'Desvantagem: role 2d20 e use o menor.'
        : null;

  return (
    <aside
      className={`roll-card roll-proposal tone-${tone}`}
      data-tone={tone}
      data-roll-state="proposta"
      aria-label={`Teste proposto de ${preparation.periciaLabel}, CD ${preparation.cd}.`}
    >
      <header className="roll-head">
        <span className="roll-die" aria-hidden="true">
          <IconD20 />
        </span>
        <div className="roll-heading">
          <p className="roll-kicker">Teste proposto</p>
          <p className="roll-title">
            <span className="roll-skill">{preparation.periciaLabel}</span>
            <span className={`tone-pill tone-${tone}`}>Dificuldade {difficulty}</span>
            <span className="roll-cd">CD {preparation.cd}</span>
          </p>
        </div>
      </header>

      <dl className="roll-math">
        <div className="roll-fact">
          <dt>Dados</dt>
          <dd>{dadosLabel}</dd>
        </div>
        <div className="roll-fact">
          <dt>Modificador</dt>
          <dd>{formatarModificador(preparation.modificador)}</dd>
        </div>
        {preparation.proficiencia > 0 && (
          <div className="roll-fact">
            <dt>Proficiência</dt>
            <dd>{formatarModificador(preparation.proficiencia)}</dd>
          </div>
        )}
        <div className="roll-fact">
          <dt>Bônus</dt>
          <dd className="roll-total">{formatarModificador(preparation.bonus)}</dd>
        </div>
      </dl>

      {modoHint && <p className="roll-mode-hint">{modoHint}</p>}

      <div className="roll-actions">
        <button
          type="button"
          className="btn btn-primary roll-button"
          onClick={onRoll}
          aria-label={`Rolar D20 de ${preparation.periciaLabel}, CD ${preparation.cd}`}
        >
          <IconD20 aria-hidden="true" />
          Rolar D20 de {preparation.periciaLabel}
        </button>
        <p className="roll-rule-note">O Ruleset calcula e rola. O resultado é final.</p>
      </div>
    </aside>
  );
}

/**
 * Cartão de resultado do teste resolvido pelo Ruleset. Texto + ícone
 * acompanham a cor; nunca depende só de cor. A rolagem é fato mecânico:
 * este componente não calcula nem altera nada — a animação é só apresentação.
 */
export function RollCard({
  resolution,
  mode,
  pendingOutcome = false,
  revealing = false,
  seed,
  onRevealEnd,
}: RollCardProps) {
  const tone = skillTone(resolution.periciaLabel);
  const difficulty = DIFICULDADE_LABEL[resolution.dificuldade].toLowerCase();
  const verdict = resolution.sucesso ? 'Sucesso' : 'Falha';
  const critical = criticoTexto(resolution);
  const economico = mode === 'economico';
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [stage, setStage] = useState<RevealStage>(() =>
    revealing && !reducedMotion ? 'dado' : 'fim',
  );
  const [rollingFaces, setRollingFaces] = useState<number[]>(() =>
    Array.from({ length: resolution.dados.length }, (_, index) => ((index * 7 + 5) % 20) + 1),
  );
  const cardRef = useRef<HTMLElement>(null);
  const onRevealEndRef = useRef(onRevealEnd);
  onRevealEndRef.current = onRevealEnd;
  const finishRef = useRef<() => void>(() => {});
  const notifiedRef = useRef(false);
  const cosmeticSeed = seed ?? `${resolution.periciaLabel}-${resolution.total}-${resolution.modo}`;

  useEffect(() => {
    if (!revealing) {
      notifiedRef.current = false;
      setStage('fim');
      return;
    }
    if (notifiedRef.current) {
      setStage('fim');
      return;
    }
    if (cardRef.current && typeof cardRef.current.focus === 'function') {
      cardRef.current.focus({ preventScroll: true });
    }
    if (reducedMotion) {
      notifiedRef.current = true;
      setStage('fim');
      onRevealEndRef.current?.();
      return;
    }

    setStage('dado');
    let active = true;
    const timers: number[] = [];
    const finish = () => {
      if (!active || notifiedRef.current) {
        return;
      }
      notifiedRef.current = true;
      active = false;
      for (const id of timers) {
        window.clearTimeout(id);
      }
      setStage('fim');
      onRevealEndRef.current?.();
    };
    finishRef.current = finish;

    timers.push(
      window.setTimeout(() => {
        if (active) {
          setStage('modificador');
        }
      }, REVEAL_TIMINGS.dado),
    );
    timers.push(
      window.setTimeout(() => {
        if (active) {
          setStage('veredito');
        }
      }, REVEAL_TIMINGS.dado + REVEAL_TIMINGS.modificador),
    );
    timers.push(window.setTimeout(finish, REVEAL_TOTAL_MS));
    timers.push(window.setTimeout(finish, REVEAL_MAX_MS));

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        finish();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      active = false;
      for (const id of timers) {
        window.clearTimeout(id);
      }
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [revealing, reducedMotion, resolution]);

  useEffect(() => {
    if (!revealing || reducedMotion || stage !== 'dado') {
      return;
    }
    const random = cosmeticRng(cosmeticSeed);
    const count = resolution.dados.length;
    const tick = () => {
      setRollingFaces(Array.from({ length: count }, () => 1 + Math.floor(random() * 20)));
    };
    tick();
    const interval = window.setInterval(tick, 70);
    return () => window.clearInterval(interval);
  }, [revealing, reducedMotion, stage, cosmeticSeed, resolution.dados.length]);

  const busy = revealing && stage !== 'fim';
  const showModifier = !revealing || stage === 'modificador' || stage === 'veredito' || stage === 'fim';
  const showVerdict = !revealing || stage === 'veredito' || stage === 'fim';
  const showDice = !revealing || stage !== 'dado';
  const showSkip = busy && !reducedMotion;

  return (
    <aside
      ref={cardRef}
      tabIndex={-1}
      className={`roll-card tone-${tone} ${resolution.sucesso ? 'is-success' : 'is-failure'} ${
        pendingOutcome && !revealing ? 'is-pending-outcome' : ''
      } ${revealing ? 'is-revealing' : ''}`}
      data-tone={tone}
      data-roll-state="resultado"
      data-outcome={resolution.sucesso ? 'sucesso' : 'falha'}
      data-reveal-stage={revealing ? stage : 'fim'}
      aria-busy={busy ? 'true' : undefined}
      aria-label={
        busy
          ? `Rolando o teste de ${resolution.periciaLabel}…`
          : `Resultado do teste de ${resolution.periciaLabel}: ${verdict}, total ${resolution.total}, CD ${resolution.cd}.`
      }
    >
      <header className="roll-head">
        <span className={`roll-die ${busy && stage === 'dado' ? 'is-rolling' : ''}`} aria-hidden="true">
          <IconD20 />
        </span>
        <div className="roll-heading">
          <p className="roll-kicker">{revealing && !showVerdict ? 'Rolando o teste' : 'Resultado do teste'}</p>
          <p className="roll-title">
            <span className="roll-skill">{resolution.periciaLabel}</span>
            <span className={`tone-pill tone-${tone}`}>Dificuldade {difficulty}</span>
            <span className="roll-cd">CD {resolution.cd}</span>
          </p>
        </div>
        {showVerdict ? (
          <span className={`roll-verdict ${resolution.sucesso ? 'is-success' : 'is-failure'}`}>
            {resolution.sucesso ? <IconCheck aria-hidden="true" /> : <IconAlert aria-hidden="true" />}
            {verdict}
          </span>
        ) : (
          <span className="roll-verdict roll-verdict-waiting" aria-hidden="true">
            …
          </span>
        )}
      </header>

      <dl className="roll-math">
        <div className="roll-fact">
          <dt>{resolution.dados.length > 1 ? 'Dados' : 'Dado'}</dt>
          <dd>
            {!showDice ? (
              <>
                <DiceFaces faces={rollingFaces} rolling />
                <span className="sr-only">Rolando o dado…</span>
              </>
            ) : (
              <>
                <DiceFaces faces={resolution.dados} chosenValue={resolution.dado} />
                <span>{dadosTexto(resolution)}</span>
              </>
            )}
          </dd>
        </div>
        <div className="roll-fact">
          <dt>Modificador</dt>
          <dd>
            {showModifier ? (
              <span className="roll-reveal-value">{formatarModificador(resolution.modificador)}</span>
            ) : (
              '?'
            )}
          </dd>
        </div>
        {resolution.proficiencia > 0 && (
          <div className="roll-fact">
            <dt>Proficiência</dt>
            <dd>
              {showModifier ? (
                <span className="roll-reveal-value">{formatarModificador(resolution.proficiencia)}</span>
              ) : (
                '?'
              )}
            </dd>
          </div>
        )}
        {showVerdict && (
          <div className="roll-fact">
            <dt>Total</dt>
            <dd className="roll-total roll-reveal-value">{resolution.total}</dd>
          </div>
        )}
      </dl>

      {showVerdict && critical && <p className="roll-critical roll-reveal-value">{critical}</p>}

      {showVerdict && <p className="roll-summary">{resolution.resumoMecanico}</p>}

      {showVerdict && economico && (
        <p className="roll-mode-note">
          Modo econômico: o Ruleset resolveu o teste e a IA não narra um desfecho separado.
        </p>
      )}

      {pendingOutcome && !revealing && (
        <p className="roll-pending">
          <span className="roll-pending-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          O Mestre está narrando o desfecho…
        </p>
      )}

      {showSkip && (
        <div className="roll-reveal-controls">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => finishRef.current()}>
            Pular animação
          </button>
        </div>
      )}
    </aside>
  );
}
