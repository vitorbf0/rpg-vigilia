import { useEffect, useRef, type FormEvent, type KeyboardEvent } from 'react';
import type { DmSuggestion } from '../ai/schema';
import { skillTone } from '../lib/format';
import { IconSend, IconSparkles } from './Icons';

export type EtapaCarregamento =
  | 'leitura'
  | 'aguardando-rolagem'
  | 'revelando-rolagem'
  | 'desfecho'
  | 'aguardando-leitura'
  | 'aguardando-desfecho';

const ROTULOS_CARREGAMENTO: Record<EtapaCarregamento, string> = {
  leitura: 'O Mestre está lendo a cena',
  'aguardando-rolagem': 'Aguardando sua rolagem',
  'revelando-rolagem': 'Resolvendo o teste',
  desfecho: 'O Mestre está narrando o desfecho',
  'aguardando-leitura': 'Leitura em pausa',
  'aguardando-desfecho': 'Desfecho em pausa',
};

const DICAS_CARREGAMENTO: Record<EtapaCarregamento, string> = {
  leitura: 'Aguarde a resposta para enviar outra ação.',
  'aguardando-rolagem': 'Role o D20 para continuar.',
  'revelando-rolagem': 'O Ruleset está resolvendo o teste; aguarde o resultado.',
  desfecho: 'A rolagem já foi feita; aguarde o desfecho para enviar outra ação.',
  'aguardando-leitura': 'Use “Continuar leitura” para retomar de onde parou.',
  'aguardando-desfecho':
    'Use “Tentar novamente” no cartão para narrar o desfecho sem rolar de novo.',
};

interface ComposerDockProps {
  suggestions: DmSuggestion[];
  suggestionsSource: 'initial' | 'master';
  /** `null` quando nenhum turno está em andamento. */
  loadingStage: EtapaCarregamento | null;
  draft: string;
  hasKey: boolean;
  modoEconomico: boolean;
  onDraftChange: (value: string) => void;
  onSubmit: () => void;
  onSuggestion: (suggestion: DmSuggestion) => void;
}

function SuggestionSkeletons() {
  return (
    <div className="suggestions suggestions-skeleton" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <div className="suggestion is-skeleton" key={index}>
          <span className="sk sk-tag" />
          <span className="sk sk-line" />
          <span className="sk sk-line sk-short" />
        </div>
      ))}
    </div>
  );
}

export function ComposerDock({
  suggestions,
  suggestionsSource,
  loadingStage,
  draft,
  hasKey,
  modoEconomico,
  onDraftChange,
  onSubmit,
  onSuggestion,
}: ComposerDockProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isLoading = loadingStage !== null;
  const canSend = draft.trim().length >= 2 && !isLoading;

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    textarea.style.height = 'auto';
    const nextHeight = Math.min(Math.max(textarea.scrollHeight, 28), 132);
    if (Number.isFinite(nextHeight) && nextHeight > 0) {
      textarea.style.height = `${nextHeight}px`;
    }
  }, [draft]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (canSend) {
      onSubmit();
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (canSend) {
        onSubmit();
      }
    }
  };

  const showMasterLabel = suggestionsSource === 'master' || isLoading;
  const label = loadingStage
    ? ROTULOS_CARREGAMENTO[loadingStage]
    : showMasterLabel
      ? 'Sugestões do Mestre'
      : 'Por onde começar';
  const hint = loadingStage
    ? DICAS_CARREGAMENTO[loadingStage]
    : hasKey
      ? 'Enter envia · Shift+Enter quebra linha'
      : 'Sua ação fica guardada enquanto você configura a chave.';

  return (
    <div className="composer-dock">
      <div className="dock-inner">
        <div className="suggestions-block">
          <div className="suggestions-head">
            <span className="suggestions-label">
              {showMasterLabel && <IconSparkles aria-hidden="true" />}
              {label}
            </span>
            {modoEconomico && (
              <span
                className="mode-badge"
                title="Ações com teste usam 1 requisição e o desfecho não é narrado pela IA."
              >
                Modo econômico
              </span>
            )}
          </div>
          {isLoading ? (
            <SuggestionSkeletons />
          ) : (
            <div className="suggestions" role="group" aria-label="Sugestões de ação">
              {suggestions.map((suggestion, index) => {
                const tone = skillTone(suggestion.rotulo);
                return (
                  <button
                    type="button"
                    key={`${suggestion.rotulo}-${index}-${suggestion.acao}`}
                    className={`suggestion tone-${tone}`}
                    onClick={() => onSuggestion(suggestion)}
                  >
                    <span className="suggestion-tag">
                      <span className="tone-dot" aria-hidden="true" />
                      {suggestion.rotulo}
                    </span>
                    <span className="suggestion-text">{suggestion.acao}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <form className="composer" onSubmit={handleSubmit} aria-label="Enviar ação ao Mestre">
          <label className="sr-only" htmlFor="action-input">
            Sua ação
          </label>
          <textarea
            id="action-input"
            ref={textareaRef}
            className="composer-input"
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={hasKey ? 'O que você faz?' : 'Escreva sua ação ou configure sua chave para começar…'}
            rows={1}
            maxLength={600}
            autoComplete="off"
            aria-describedby="composer-hint"
          />
          <div className="composer-foot">
            <p className="composer-hint" id="composer-hint">
              {hint}
            </p>
            {draft.length > 480 && (
              <span className="composer-count">
                <span aria-hidden="true">{draft.length}/600</span>
                <span className="sr-only">{draft.length} de 600 caracteres</span>
              </span>
            )}
            <button
              type="submit"
              className="send-button"
              disabled={!canSend}
              aria-label="Enviar ação ao Mestre"
              title="Enviar ação (Enter)"
            >
              <IconSend aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
