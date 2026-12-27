import { Fragment, type RefObject } from 'react';
import type { AIErrorCode } from '../ai/errors';
import type { ChronicleTurn, TurnErrorInfo, TurnMeta } from '../app/types';
import {
  placeholderAdventure,
  placeholderWorld,
  placeholderWorldBundle,
} from '../content/placeholderWorld';
import {
  CATEGORIAS_DESTAQUE,
  criarLexicoDestaque,
  destacarNarracao,
  type LexicoDestaque,
} from '../game/destaqueNarrativo';
import type { CheckPreparation, CheckRequest } from '../game/rules/types';
import type { CampaignResumo } from '../game/schema';
import { formatLatency, skillTone } from '../lib/format';
import { BrandMark } from './BrandMark';
import { IconAlert, IconBook, IconKey, IconRetry, IconShieldCheck } from './Icons';
import { RollCard, RollProposal } from './RollCard';

interface ChronicleProps {
  turns: ChronicleTurn[];
  hasConfig: boolean;
  busy: boolean;
  latestTurnId: string | null;
  onOpenSettings: () => void;
  onRetry: (turnId: string) => void;
  onRoll: (turnId: string) => void;
  onRevealEnd: (turnId: string) => void;
  onContinueReading?: (turnId: string) => void;
  onContinueOutcome?: (turnId: string) => void;
  prepararTeste: (pedido: CheckRequest) => CheckPreparation;
  rollingTurnId: string | null;
  lexicoDestaque?: LexicoDestaque;
  resumo?: CampaignResumo | null;
  avisoCompactacao?: string | null;
  feedRef: RefObject<HTMLDivElement | null>;
}

const LEXICO_PADRAO = criarLexicoDestaque({ bundle: placeholderWorldBundle, personagem: null });

const NON_RETRYABLE: ReadonlySet<AIErrorCode> = new Set([
  'invalid_key',
  'missing_key',
  'model_not_found',
  'content_blocked',
  'bad_request',
]);

function paragraphsOf(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function Prose({ text, lexico }: { text: string; lexico: LexicoDestaque }) {
  return (
    <div className="master-prose">
      {paragraphsOf(text).map((paragraph, index) => (
        <p key={index}>
          {destacarNarracao(paragraph, lexico).map((segmento, parte) =>
            segmento.categoria ? (
              <span
                key={parte}
                className={`entity entity--${segmento.categoria}`}
                data-categoria={segmento.categoria}
              >
                {segmento.texto}
              </span>
            ) : (
              <Fragment key={parte}>{segmento.texto}</Fragment>
            ),
          )}
        </p>
      ))}
    </div>
  );
}

function EntityLegend() {
  return (
    <details className="entity-legend">
      <summary>Legenda de destaques</summary>
      <p className="entity-legend-note">
        A narração do Mestre destaca nomes canônicos do mundo e da sua ficha. A marcação é local e serve
        só para leitura.
      </p>
      <ul className="entity-legend-list">
        {CATEGORIAS_DESTAQUE.map((categoria) => (
          <li key={categoria.id} className={`entity-legend-item entity--${categoria.id}`}>
            <span className="entity-legend-swatch" aria-hidden="true" />
            <span className="entity-legend-label">{categoria.rotulo}</span>
            <span className="entity-legend-desc">{categoria.descricao}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function repairedLabel(meta: TurnMeta): string | null {
  if (!meta.repaired) {
    return null;
  }
  const leitura = meta.leitura.repaired;
  const desfecho = Boolean(meta.desfecho?.repaired);
  if (leitura && desfecho) {
    return 'Formato corrigido nas duas etapas';
  }
  return desfecho ? 'Formato corrigido no desfecho' : 'Formato corrigido na leitura';
}

function routedModelsOf(meta: TurnMeta): string[] {
  const models = [meta.leitura.routedModel, meta.desfecho?.routedModel].filter(
    (model): model is string => Boolean(model),
  );
  return [...new Set(models)];
}

function SetupCard({ onOpenSettings }: { onOpenSettings: () => void }) {
  return (
    <section className="setup-card" aria-labelledby="setup-title">
      <div className="setup-icon" aria-hidden="true">
        <IconKey />
      </div>
      <div className="setup-copy">
        <h2 className="setup-title" id="setup-title">
          A mesa está pronta. Falta a sua chave.
        </h2>
        <p className="setup-text">
          A Vigília não vende créditos nem embute uma chave de IA. Conecte uma chave gratuita do Google AI
          Studio ou do OpenRouter: ela fica só neste navegador e vai direto ao provedor.
        </p>
        <div className="setup-actions">
          <button type="button" className="btn btn-primary" onClick={onOpenSettings}>
            <IconKey aria-hidden="true" />
            Configurar chave gratuita
          </button>
          <span className="setup-trust">
            <IconShieldCheck aria-hidden="true" />
            Sem cadastro na Vigília
          </span>
        </div>
      </div>
    </section>
  );
}

function MasterThinking() {
  return (
    <div className="master-thinking" role="status" aria-live="polite">
      <span className="thinking-mark" aria-hidden="true">
        <BrandMark size={24} />
      </span>
      <div className="thinking-copy">
        <p className="thinking-title">O Mestre está lendo a cena…</p>
        <p className="thinking-sub">Em modelos gratuitos, pode levar alguns segundos.</p>
      </div>
      <span className="thinking-dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}

function TurnError({
  turnId,
  error,
  busy,
  isLatest,
  onRetry,
  onOpenSettings,
}: {
  turnId: string;
  error: TurnErrorInfo;
  busy: boolean;
  isLatest: boolean;
  onRetry: (turnId: string) => void;
  onOpenSettings: () => void;
}) {
  const canRetry = isLatest && !NON_RETRYABLE.has(error.code);
  const rollHeld = error.etapa === 'desfecho';

  return (
    <div className="turn-error" role="alert">
      <span className="error-icon" aria-hidden="true">
        <IconAlert />
      </span>
      <div className="error-body">
        <p className="error-title">{error.message}</p>
        <p className="error-roll-note">
          {rollHeld
            ? 'A rolagem já foi feita pelo Ruleset e foi mantida. Tentar novamente refaz apenas a narração do desfecho, sem rolar de novo.'
            : 'Nada foi rolado nem alterado. Tentar novamente refaz a leitura da cena.'}
        </p>
        {error.hint && <p className="error-hint">{error.hint}</p>}
        <div className="error-actions">
          {canRetry && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onRetry(turnId)}
              disabled={busy}
            >
              <IconRetry aria-hidden="true" />
              Tentar novamente
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenSettings}>
            Abrir configurações
          </button>
        </div>
        {!isLatest && (
          <p className="error-hint error-superseded">
            Este não é mais o turno mais recente; só o último turno com erro pode ser tentado de novo.
            {rollHeld ? ' O resultado mecânico deste turno continua valendo no histórico.' : ''}
          </p>
        )}
        <details className="error-details">
          <summary>Detalhes técnicos</summary>
          <p>
            <span className="error-code">{error.code}</span>
            {error.detail ? ` — ${error.detail}` : ''}
          </p>
        </details>
      </div>
    </div>
  );
}

function TurnMetaLine({ meta, mode }: { meta: TurnMeta; mode: ChronicleTurn['mode'] }) {
  const repaired = repairedLabel(meta);
  const routedModels = routedModelsOf(meta);
  const chamadas = meta.logicalCalls === 1 ? '1 chamada' : `${meta.logicalCalls} chamadas`;

  return (
    <div className="master-meta" aria-label="Metadados da resposta">
      <span className="meta-validated">
        <IconShieldCheck aria-hidden="true" />
        JSON validado
      </span>
      <span className="meta-item">{meta.providerName}</span>
      <span className="meta-item">{meta.model}</span>
      {routedModels.map((model) => (
        <span className="meta-item" key={model}>
          via {model}
        </span>
      ))}
      <span className="meta-item">{formatLatency(meta.latencyMs)}</span>
      <span className="meta-item">{chamadas}</span>
      {mode === 'economico' && <span className="meta-item meta-economy">Modo econômico</span>}
      {repaired && <span className="meta-repaired">{repaired}</span>}
    </div>
  );
}

function TurnEntry({
  turn,
  busy,
  isLatest,
  rolling,
  lexico,
  onRetry,
  onOpenSettings,
  onRoll,
  onRevealEnd,
  onContinueReading,
  onContinueOutcome,
  prepararTeste,
}: {
  turn: ChronicleTurn;
  busy: boolean;
  isLatest: boolean;
  rolling: boolean;
  lexico: LexicoDestaque;
  onRetry: (turnId: string) => void;
  onOpenSettings: () => void;
  onRoll: (turnId: string) => void;
  onRevealEnd: (turnId: string) => void;
  onContinueReading: (turnId: string) => void;
  onContinueOutcome: (turnId: string) => void;
  prepararTeste: (pedido: CheckRequest) => CheckPreparation;
}) {
  const tagLabel = turn.tag ?? 'Ação livre';
  const tagTone = skillTone(tagLabel);
  const hasDecision = Boolean(turn.decision);
  const pendingOutcome = turn.phase === 'pendente-desfecho';
  const showError = turn.phase === 'erro' && Boolean(turn.error);
  const revealing = rolling && Boolean(turn.resolution);
  const waitingRoll =
    turn.phase === 'pendente-rolagem' && Boolean(turn.decision?.teste_proposto) && !turn.resolution;
  const readingPaused = turn.phase === 'pendente-leitura' && !hasDecision && !busy && isLatest;
  const outcomePaused = pendingOutcome && !revealing && !busy && isLatest;

  return (
    <article className="turn" aria-label="Seu turno na mesa">
      <div className="player-slip" data-tone={tagTone}>
        <div className="player-head">
          <span className="player-who">
            <span className="player-seal" aria-hidden="true">
              V
            </span>
            Você
          </span>
          <span className={`tag tone-${tagTone}`}>{tagLabel}</span>
        </div>
        <p className="player-action">{turn.action}</p>
      </div>

      {turn.phase === 'pendente-leitura' && !hasDecision && !readingPaused && <MasterThinking />}

      {readingPaused && (
        <div className="turn-resume" role="group" aria-label="Leitura em pausa">
          <p className="turn-resume-text">
            A leitura desta ação ficou em pausa. Retome de onde parou quando quiser.
          </p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onContinueReading(turn.id)}
            disabled={busy}
          >
            <IconRetry aria-hidden="true" />
            Continuar leitura
          </button>
        </div>
      )}

      {hasDecision && turn.decision && (
        <div className="master-reply">
          <div className="master-speaker">
            <BrandMark size={21} className="master-speaker-mark" />
            <span>Mestre</span>
          </div>

          <Prose text={turn.decision.narracao} lexico={lexico} />

          {waitingRoll && turn.decision.teste_proposto && (
            <RollProposal
              preparation={prepararTeste(turn.decision.teste_proposto)}
              onRoll={() => onRoll(turn.id)}
            />
          )}

          {turn.resolution && (
            <RollCard
              resolution={turn.resolution}
              mode={turn.mode}
              pendingOutcome={pendingOutcome && !revealing && busy}
              revealing={revealing}
              seed={turn.id}
              onRevealEnd={() => onRevealEnd(turn.id)}
            />
          )}

          {outcomePaused && (
            <div className="turn-resume" role="group" aria-label="Desfecho em pausa">
              <p className="turn-resume-text">
                A rolagem já foi feita pelo Ruleset e foi mantida. Continue o desfecho sem rolar de
                novo.
              </p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onContinueOutcome(turn.id)}
                disabled={busy}
              >
                <IconRetry aria-hidden="true" />
                Tentar novamente
              </button>
            </div>
          )}

          {turn.outcome && <Prose text={turn.outcome.narracao} lexico={lexico} />}

          {turn.phase === 'completa' && turn.meta && !revealing && (
            <TurnMetaLine meta={turn.meta} mode={turn.mode} />
          )}
        </div>
      )}

      {showError && turn.error && (
        <TurnError
          turnId={turn.id}
          error={turn.error}
          busy={busy}
          isLatest={isLatest}
          onRetry={onRetry}
          onOpenSettings={onOpenSettings}
        />
      )}
    </article>
  );
}

export function Chronicle({
  turns,
  hasConfig,
  busy,
  latestTurnId,
  onOpenSettings,
  onRetry,
  onRoll,
  onRevealEnd,
  onContinueReading = () => {},
  onContinueOutcome = () => {},
  prepararTeste,
  rollingTurnId,
  lexicoDestaque,
  resumo = null,
  avisoCompactacao = null,
  feedRef,
}: ChronicleProps) {
  const lexico = lexicoDestaque ?? LEXICO_PADRAO;
  const scene =
    placeholderWorld.locais.find((location) => location.id === 'taberna-corvo-torto') ?? placeholderWorld.locais[0];
  const hasMasterProse = turns.some((turn) => Boolean(turn.decision || turn.outcome));

  return (
    <div className="chronicle-feed" ref={feedRef} tabIndex={0} aria-label="Crônica da mesa de prova">
      <div className="feed-inner">
        <header className="scene-head">
          <p className="scene-kind">
            <IconBook aria-hidden="true" />
            Abertura autoral
          </p>
          <h1 className="scene-title">{scene?.nome ?? 'A aventura começa'}</h1>
          <p className="scene-meta">
            <span>{placeholderWorld.manifesto.titulo}</span>
            <span className="scene-meta-sep" aria-hidden="true" />
            <span>Ao anoitecer, antes do terceiro sino</span>
          </p>
          <div className="scene-rule" aria-hidden="true">
            <span />
            <i />
            <span />
          </div>
        </header>

        <div className="opening">
          {placeholderAdventure.abertura.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>

        {avisoCompactacao && (
          <p className="compact-notice" role="status">
            {avisoCompactacao}
          </p>
        )}

        {resumo && resumo.turnosCompactados > 0 && (
          <details className="chronicle-resumo">
            <summary>
              Resumo dos turnos anteriores ({resumo.turnosCompactados}{' '}
              {resumo.turnosCompactados === 1 ? 'compactado' : 'compactados'})
            </summary>
            <div className="chronicle-resumo-texto">
              {resumo.texto.split('\n').map((linha, index) => (
                <p key={index}>{linha}</p>
              ))}
            </div>
          </details>
        )}

        {hasMasterProse && <EntityLegend />}

        {!hasConfig && turns.length === 0 && <SetupCard onOpenSettings={onOpenSettings} />}

        {turns.map((turn) => (
          <TurnEntry
            key={turn.id}
            turn={turn}
            busy={busy}
            isLatest={turn.id === latestTurnId}
            rolling={rollingTurnId === turn.id}
            lexico={lexico}
            onRetry={onRetry}
            onOpenSettings={onOpenSettings}
            onRoll={onRoll}
            onRevealEnd={onRevealEnd}
            onContinueReading={onContinueReading}
            onContinueOutcome={onContinueOutcome}
            prepararTeste={prepararTeste}
          />
        ))}

        <div className="feed-end" aria-hidden="true" />
      </div>
    </div>
  );
}
