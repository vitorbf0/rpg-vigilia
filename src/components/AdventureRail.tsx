import { useRef } from 'react';
import type { WorldBundle } from '../content/schema';
import { useDialogBehavior } from '../hooks/useDialogBehavior';
import { IconCheck, IconChevronDown, IconInfo, IconLock, IconX } from './Icons';

interface AdventureRailProps {
  isCompact: boolean;
  isOpen: boolean;
  onClose: () => void;
  bundle: WorldBundle;
  localAtualId: string;
  hasKey: boolean;
  jsonValidated: boolean;
  hasResolvedTest: boolean;
  campaignSaved: boolean;
}

export function AdventureRail({
  isCompact,
  isOpen,
  onClose,
  bundle,
  localAtualId,
  hasKey,
  jsonValidated,
  hasResolvedTest,
  campaignSaved,
}: AdventureRailProps) {
  const panelRef = useRef<HTMLElement>(null);
  const active = isCompact && isOpen;
  useDialogBehavior(active, panelRef, onClose);

  const world = bundle.mundo;
  const adventure = bundle.aventuras[0];
  const activeSceneId = world.locais.some((location) => location.id === localAtualId)
    ? localAtualId
    : world.locais[0]?.id;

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

        <h2 className="rail-title">{adventure?.titulo ?? 'Aventura'}</h2>
        <div className="rail-tags">
          <span className="soft-tag">{world.manifesto.titulo}</span>
          {world.manifesto.status === 'placeholder' && (
            <span className="soft-tag soft-tag-brass">Conteúdo placeholder</span>
          )}
        </div>
        <p className="rail-synopsis">{world.manifesto.sinopse}</p>

        <section className="rail-section" aria-labelledby="scenes-heading">
          <h3 className="rail-section-title" id="scenes-heading">
            Cenas
          </h3>
          <ol className="scene-list">
            {world.locais.map((location, index) => {
              const isActive = location.id === activeSceneId;
              const isLocked = !isActive;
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
            <span className="phase-tag">Fase 1C</span>
            <h3 id="phase-title">Persistência e retomada</h3>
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
            <li data-done={campaignSaved ? 'true' : 'false'}>
              <span className="phase-check" aria-hidden="true">
                {campaignSaved ? <IconCheck /> : null}
              </span>
              Campanha salva neste navegador
            </li>
          </ul>
          <p className="phase-next">
            <IconInfo aria-hidden="true" />
            <span>Exporte um backup ou inicie uma nova campanha pelo botão Campanha.</span>
          </p>
        </section>

        <p className="rail-foot">Vigília 0.1.0 · Fase 1C — persistência e retomada</p>
      </div>
    </aside>
  );
}
