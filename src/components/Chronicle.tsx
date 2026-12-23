import type { RefObject } from 'react';
import type { AIErrorCode } from '../ai/errors';
import { DIFICULDADE_LABEL, type DmTest } from '../ai/schema';
import type { ChronicleTurn, TurnErrorInfo } from '../app/types';
import { placeholderAdventure, placeholderWorld } from '../content/placeholderWorld';
import { formatLatency, skillTone } from '../lib/format';
import { BrandMark } from './BrandMark';
import { IconAlert, IconBook, IconD20, IconKey, IconRetry, IconShieldCheck } from './Icons';

interface ChronicleProps {
  turns: ChronicleTurn[];
  hasConfig: boolean;
  busy: boolean;
  onOpenSettings: () => void;
  onRetry: (turnId: string) => void;
  feedRef: RefObject<HTMLDivElement | null>;
}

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

function CheckProposal({ test }: { test: DmTest }) {
  const tone = skillTone(test.pericia);
  const difficulty = DIFICULDADE_LABEL[test.dificuldade].toLowerCase();

  return (
    <aside
      className="check-card"
      data-tone={tone}
      aria-label={`Teste proposto: ${test.pericia}, dificuldade ${difficulty}. A rolagem entra na Fase 1B.`}
    >
      <span className="check-icon" aria-hidden="true">
        <IconD20 />
      </span>
      <div className="check-body">
        <p className="check-kicker">Teste proposto</p>
        <p className="check-title">
          <span className="check-skill">{test.pericia}</span>
          <span className={`tone-pill tone-${tone}`}>Dificuldade {difficulty}</span>
        </p>
        <p className="check-note">
          A rolagem entra na Fase 1B. Nenhum dado foi rolado nem estado foi alterado.
        </p>
      </div>
    </aside>
  );
}

function TurnError({
  turnId,
  error,
  busy,
  onRetry,
  onOpenSettings,
}: {
  turnId: string;
  error: TurnErrorInfo;
  busy: boolean;
  onRetry: (turnId: string) => void;
  onOpenSettings: () => void;
}) {
  const canRetry = !NON_RETRYABLE.has(error.code);

  return (
    <div className="turn-error" role="alert">
      <span className="error-icon" aria-hidden="true">
        <IconAlert />
      </span>
      <div className="error-body">
        <p className="error-title">{error.message}</p>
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

function TurnEntry({
  turn,
  busy,
  onRetry,
  onOpenSettings,
}: {
  turn: ChronicleTurn;
  busy: boolean;
  onRetry: (turnId: string) => void;
  onOpenSettings: () => void;
}) {
  const tagLabel = turn.tag ?? 'Ação livre';
  const tagTone = skillTone(tagLabel);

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

      {turn.status === 'pending' && <MasterThinking />}

      {turn.status === 'complete' && turn.response && turn.meta && (
        <div className="master-reply">
          <div className="master-speaker">
            <BrandMark size={21} className="master-speaker-mark" />
            <span>Mestre</span>
          </div>
          <div className="master-prose">
            {paragraphsOf(turn.response.narracao).map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
          {turn.response.teste_proposto && <CheckProposal test={turn.response.teste_proposto} />}
          <div className="master-meta" aria-label="Metadados da resposta">
            <span className="meta-validated">
              <IconShieldCheck aria-hidden="true" />
              JSON validado
            </span>
            <span className="meta-item">{turn.meta.providerName}</span>
            <span className="meta-item">{turn.meta.model}</span>
            {turn.meta.routedModel && (
              <span className="meta-item">via {turn.meta.routedModel}</span>
            )}
            <span className="meta-item">{formatLatency(turn.meta.latencyMs)}</span>
            {turn.meta.repaired && <span className="meta-repaired">Formato corrigido</span>}
          </div>
        </div>
      )}

      {turn.status === 'error' && turn.error && (
        <TurnError
          turnId={turn.id}
          error={turn.error}
          busy={busy}
          onRetry={onRetry}
          onOpenSettings={onOpenSettings}
        />
      )}
    </article>
  );
}

export function Chronicle({ turns, hasConfig, busy, onOpenSettings, onRetry, feedRef }: ChronicleProps) {
  const scene = placeholderWorld.locais.find((location) => location.id === 'taberna-corvo-torto') ?? placeholderWorld.locais[0];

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

        {!hasConfig && turns.length === 0 && <SetupCard onOpenSettings={onOpenSettings} />}

        {turns.map((turn) => (
          <TurnEntry
            key={turn.id}
            turn={turn}
            busy={busy}
            onRetry={onRetry}
            onOpenSettings={onOpenSettings}
          />
        ))}

        <div className="feed-end" aria-hidden="true" />
      </div>
    </div>
  );
}
