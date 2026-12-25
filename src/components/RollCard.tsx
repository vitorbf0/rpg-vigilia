import { DIFICULDADE_LABEL } from '../ai/schema';
import type { ModoTeste } from '../app/types';
import type { ResolucaoTeste } from '../game/adjudicacao';
import { formatarModificador } from '../game/rules/catalog';
import { skillTone } from '../lib/format';
import { IconAlert, IconCheck, IconD20 } from './Icons';

interface RollCardProps {
  resolution: ResolucaoTeste;
  mode: ModoTeste;
  /** Etapa de desfecho em andamento: o cartão fica visível enquanto o Mestre narra. */
  pendingOutcome?: boolean;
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

/**
 * Cartão de resultado do teste resolvido pelo Ruleset. Texto + ícone
 * acompanham a cor; nunca depende só de cor. A rolagem é fato mecânico:
 * este componente não calcula nem altera nada.
 */
export function RollCard({ resolution, mode, pendingOutcome = false }: RollCardProps) {
  const tone = skillTone(resolution.periciaLabel);
  const difficulty = DIFICULDADE_LABEL[resolution.dificuldade].toLowerCase();
  const verdict = resolution.sucesso ? 'Sucesso' : 'Falha';
  const critical = criticoTexto(resolution);
  const economico = mode === 'economico';

  return (
    <aside
      className={`roll-card tone-${tone} ${resolution.sucesso ? 'is-success' : 'is-failure'} ${
        pendingOutcome ? 'is-pending-outcome' : ''
      }`}
      data-tone={tone}
      data-outcome={resolution.sucesso ? 'sucesso' : 'falha'}
      aria-label={`Resultado do teste de ${resolution.periciaLabel}: ${verdict}, total ${resolution.total}, CD ${resolution.cd}.`}
    >
      <header className="roll-head">
        <span className="roll-die" aria-hidden="true">
          <IconD20 />
        </span>
        <div className="roll-heading">
          <p className="roll-kicker">Resultado do teste</p>
          <p className="roll-title">
            <span className="roll-skill">{resolution.periciaLabel}</span>
            <span className={`tone-pill tone-${tone}`}>Dificuldade {difficulty}</span>
            <span className="roll-cd">CD {resolution.cd}</span>
          </p>
        </div>
        <span className={`roll-verdict ${resolution.sucesso ? 'is-success' : 'is-failure'}`}>
          {resolution.sucesso ? <IconCheck aria-hidden="true" /> : <IconAlert aria-hidden="true" />}
          {verdict}
        </span>
      </header>

      <dl className="roll-math">
        <div className="roll-fact">
          <dt>{resolution.dados.length > 1 ? 'Dados' : 'Dado'}</dt>
          <dd>{dadosTexto(resolution)}</dd>
        </div>
        <div className="roll-fact">
          <dt>Modificador</dt>
          <dd>{formatarModificador(resolution.modificador)}</dd>
        </div>
        {resolution.proficiencia > 0 && (
          <div className="roll-fact">
            <dt>Proficiência</dt>
            <dd>{formatarModificador(resolution.proficiencia)}</dd>
          </div>
        )}
        <div className="roll-fact">
          <dt>Total</dt>
          <dd className="roll-total">{resolution.total}</dd>
        </div>
      </dl>

      {critical && <p className="roll-critical">{critical}</p>}

      <p className="roll-summary">{resolution.resumoMecanico}</p>

      {economico && (
        <p className="roll-mode-note">
          Modo econômico: o Ruleset resolveu o teste e a IA não narra um desfecho separado.
        </p>
      )}

      {pendingOutcome && (
        <p className="roll-pending">
          <span className="roll-pending-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          O Mestre está narrando o desfecho…
        </p>
      )}
    </aside>
  );
}
