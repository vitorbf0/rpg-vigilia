import { useRef } from 'react';
import { placeholderAdventure, placeholderWorld } from '../content/placeholderWorld';
import { useDialogBehavior } from '../hooks/useDialogBehavior';
import { IconCheck, IconChevronDown, IconLock, IconX } from './Icons';

interface AdventureRailProps {
  isCompact: boolean;
  isOpen: boolean;
  onClose: () => void;
  hasKey: boolean;
  jsonValidated: boolean;
  hasResolvedTest: boolean;
}

const LOCKED_SCENES = new Set(['caminho-da-cinza', 'mina-selada']);
const ACTIVE_SCENE_ID = 'taberna-corvo-torto';

export function AdventureRail({
  isCompact,
  isOpen,
  onClose,
  hasKey,
  jsonValidated,
  hasResolvedTest,
}: AdventureRailProps) {
  const panelRef = useRef<HTMLElement>(null);
  const active = isCompact && isOpen;
  useDialogBehavior(active, panelRef, onClose);

  const world = placeholderWorld;
  const adventure = placeholderAdventure;

  return (
    <aside
      id="adventure-rail"
      ref={panelRef}
      className={`rail rail-left ${active ? 'is-open' : ''}`}
      role={isCompact ? 'dialog' : undefined}
      aria-modal={active ? true : undefined}
      aria-label="Aventura e cenas"
      aria-hidden={isCompact && !isOpen ? true : undefined}
      inert={isCompact && !isOpen ? true : undefined}
      tabIndex={isCompact ? -1 : undefined}
    >
      <div className="rail-inner">
        <div className="rail-topline">
          <p className="rail-kicker">A aventura</p>
          <button type="button" className="icon-button rail-close compact-only" onClick={onClose} aria-label="Fechar painel da aventura">
            <IconX />
          </button>
        </div>

        <h2 className="rail-title">{adventure.titulo}</h2>
        <div className="rail-tags">
          <span className="soft-tag">{world.manifesto.titulo}</span>
          <span className="soft-tag soft-tag-brass">Conteúdo placeholder</span>
        </div>
        <p className="rail-synopsis">{world.manifesto.sinopse}</p>

        <section className="rail-section" aria-labelledby="scenes-heading">
          <h3 className="rail-section-title" id="scenes-heading">
            Cenas
          </h3>
          <ol className="scene-list">
            {world.locais.map((location, index) => {
              const isActive = location.id === ACTIVE_SCENE_ID;
              const isLocked = LOCKED_SCENES.has(location.id) || !isActive;
              return (
                <li
                  key={location.id}
                  className={`scene-item ${isActive ? 'is-active' : ''} ${isLocked ? 'is-locked' : ''}`}
                  aria-current={isActive ? 'step' : undefined}
                >
                  <span className="scene-marker" aria-hidden="true">
                    {isActive ? <span className="scene-marker-dot" /> : <IconLock />}
                  </span>
                  <div className="scene-copy">
                    <span className="scene-name">{location.nome}</span>
                    <span className="scene-state">{isActive ? 'Você está aqui' : `Cena ${index + 1} · bloqueada nesta versão`}</span>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="rail-section" aria-labelledby="lore-heading">
          <h3 className="rail-section-title" id="lore-heading">
            O que se diz no vale
          </h3>
          <div className="lore-list">
            {world.lore.map((entry) => (
              <details className="lore-item" key={entry.id}>
                <summary>
                  <span>{entry.titulo}</span>
                  <IconChevronDown className="lore-chevron" />
                </summary>
                <p>{entry.texto}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="phase-card" aria-labelledby="phase-title">
          <div className="phase-card-head">
            <span className="phase-tag">Fase 1B</span>
            <h3 id="phase-title">Turno completo</h3>
          </div>
          <p className="phase-lead">O que já funciona nesta página:</p>
          <ul className="phase-checks">
            <li data-done="true">
              <span className="phase-check" aria-hidden="true">
                <IconCheck />
              </span>
              Ficha criada
            </li>
            <li data-done={hasKey ? 'true' : 'false'}>
              <span className="phase-check" aria-hidden="true">
                {hasKey ? <IconCheck /> : null}
              </span>
              Chave de IA configurada
            </li>
            <li data-done={jsonValidated ? 'true' : 'false'}>
              <span className="phase-check" aria-hidden="true">
                {jsonValidated ? <IconCheck /> : null}
              </span>
              Resposta JSON validada
            </li>
            <li data-done={hasResolvedTest ? 'true' : 'false'}>
              <span className="phase-check" aria-hidden="true">
                {hasResolvedTest ? <IconCheck /> : null}
              </span>
              Teste resolvido pelo Ruleset
            </li>
          </ul>
          <p className="phase-next">
            <IconLock aria-hidden="true" />
            <span>Saves e retomada ficam para a próxima subfase da Fase 1.</span>
          </p>
        </section>

        <p className="rail-foot">Vigília 0.1.0 · Fase 1B — adjudicação e turno completo</p>
      </div>
    </aside>
  );
}
