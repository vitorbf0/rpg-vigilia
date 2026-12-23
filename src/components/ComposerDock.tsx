import { useEffect, useRef, type FormEvent, type KeyboardEvent } from 'react';
import type { DmSuggestion } from '../ai/schema';
import { skillTone } from '../lib/format';
import { IconSend, IconSparkles } from './Icons';

interface ComposerDockProps {
  suggestions: DmSuggestion[];
  suggestionsSource: 'initial' | 'master';
  isLoading: boolean;
  draft: string;
  hasKey: boolean;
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
  isLoading,
  draft,
  hasKey,
  onDraftChange,
  onSubmit,
  onSuggestion,
}: ComposerDockProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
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
  const label = isLoading ? 'O Mestre está respondendo' : showMasterLabel ? 'Sugestões do Mestre' : 'Por onde começar';
  const hint = isLoading
    ? 'Aguarde a resposta para enviar outra ação.'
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
              <span className="composer-count" aria-label={`${draft.length} de 600 caracteres`}>
                {draft.length}/600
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
