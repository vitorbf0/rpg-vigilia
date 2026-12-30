import { useRef, useState, type KeyboardEvent } from 'react';
import type { WorldPack } from '../content/schema';
import { NOTA_RELACAO_INICIAL } from '../game/campaign';
import type { CharacterSheet } from '../game/character';
import {
  ATRIBUTOS,
  PERICIAS,
  atributoDef,
  d20Medio,
  formatarModificador,
  periciaDef,
} from '../game/rules';
import type { RelationDisposition, RelationState } from '../game/schema';
import { useDialogBehavior } from '../hooks/useDialogBehavior';
import type { SkillTone } from '../lib/format';
import { IconUser, IconUsers, IconX } from './Icons';

interface SheetPanelProps {
  isCompact: boolean;
  isOpen: boolean;
  onClose: () => void;
  character: CharacterSheet;
  relations: Record<string, RelationState>;
  world: WorldPack;
  onNewCharacter: () => void;
}

type SheetTab = 'sheet' | 'relations';

const DISPOSITION_META: Record<RelationDisposition, { label: string; tone: SkillTone }> = {
  aliado: { label: 'Aliado', tone: 'brass' },
  amigavel: { label: 'Amigável', tone: 'sage' },
  desconhecido: { label: 'Desconhecido', tone: 'steel' },
  desconfiado: { label: 'Desconfiado', tone: 'ember' },
  hostil: { label: 'Hostil', tone: 'ember' },
};

function initialsFor(name: string): string {
  return name
    .split(/\s+/)
    .filter((part) => part.length > 2)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function characterInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed.length > 0 ? trimmed[0]!.toUpperCase() : '?';
}

function rotuloCompanheiro(companheiro: CharacterSheet['companheiro']): string {
  if (!companheiro) {
    return 'Nenhum.';
  }
  const tipo = companheiro.tipo === 'pessoa' ? 'Pessoa' : 'Animal';
  const descricao = companheiro.descricao.trim();
  return descricao.length > 0
    ? `${tipo}: ${companheiro.nome} — ${descricao}`
    : `${tipo}: ${companheiro.nome}`;
}

export function SheetPanel({
  isCompact,
  isOpen,
  onClose,
  character,
  relations,
  world,
  onNewCharacter,
}: SheetPanelProps) {
  const panelRef = useRef<HTMLElement>(null);
  const sheetTabRef = useRef<HTMLButtonElement>(null);
  const relationsTabRef = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState<SheetTab>('sheet');
  const active = isCompact && isOpen;
  useDialogBehavior(active, panelRef, onClose);

  function handleTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const abas: SheetTab[] = ['sheet', 'relations'];
    const atual = abas.indexOf(tab);
    let proxima: SheetTab | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      proxima = abas[(atual + 1) % abas.length]!;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      proxima = abas[(atual - 1 + abas.length) % abas.length]!;
    } else if (event.key === 'Home') {
      proxima = abas[0]!;
    } else if (event.key === 'End') {
      proxima = abas[abas.length - 1]!;
    }
    if (!proxima) {
      return;
    }
    event.preventDefault();
    setTab(proxima);
    (proxima === 'sheet' ? sheetTabRef.current : relationsTabRef.current)?.focus();
  }

  const derived = d20Medio.derivar(character);
  const hpPercent = Math.max(0, Math.min(100, (character.pvAtual / derived.pvMaximo) * 100));
  const classeBase = world.classesBase.find((classe) => classe.id === character.classe.id);
  const armasClasse = character.classe.armasIniciais
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  const magiasClasse = character.classe.magiasIniciais
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return (
    <aside
      id="sheet-rail"
      ref={panelRef}
      className={`rail rail-right ${active ? 'is-open' : ''}`}
      role={isCompact ? 'dialog' : undefined}
      aria-modal={active ? true : undefined}
      aria-label="Ficha e relações"
      aria-hidden={isCompact && !isOpen ? true : undefined}
      inert={isCompact && !isOpen ? true : undefined}
      tabIndex={isCompact ? -1 : undefined}
    >
      <div className="sheet-shell">
        <div className="sheet-topbar">
          <div className="sheet-tabs" role="tablist" aria-label="Ficha e relações" onKeyDown={handleTabKeyDown}>
            <button
              type="button"
              role="tab"
              id="tab-sheet"
              ref={sheetTabRef}
              aria-selected={tab === 'sheet'}
              aria-controls="panel-sheet"
              tabIndex={tab === 'sheet' ? 0 : -1}
              className={`sheet-tab ${tab === 'sheet' ? 'is-active' : ''}`}
              onClick={() => setTab('sheet')}
            >
              <IconUser aria-hidden="true" />
              Ficha
            </button>
            <button
              type="button"
              role="tab"
              id="tab-relations"
              ref={relationsTabRef}
              aria-selected={tab === 'relations'}
              aria-controls="panel-relations"
              tabIndex={tab === 'relations' ? 0 : -1}
              className={`sheet-tab ${tab === 'relations' ? 'is-active' : ''}`}
              onClick={() => setTab('relations')}
            >
              <IconUsers aria-hidden="true" />
              Relações
            </button>
          </div>
          <button type="button" className="icon-button rail-close compact-only" onClick={onClose} aria-label="Fechar ficha e relações">
            <IconX />
          </button>
        </div>

        {tab === 'sheet' ? (
          <div
            className="sheet-body"
            id="panel-sheet"
            role="tabpanel"
            aria-labelledby="tab-sheet"
            tabIndex={0}
          >
            <section className="character-card" aria-label="Personagem atual">
              <span className="character-monogram character-seal" aria-hidden="true">
                {characterInitial(character.nome)}
              </span>
              <div className="character-copy">
                <h2 className="character-name">{character.nome}</h2>
                <p className="character-role">
                  {character.classe.nome} · Nível {character.nivel}
                </p>
                {character.classe.personalizada && (
                  <>
                    <p className="character-class-note">
                      Classe personalizada · base {classeBase?.nome ?? character.classe.id} (draft)
                    </p>
                    {character.classe.descricao && (
                      <p className="character-class-desc">{character.classe.descricao}</p>
                    )}
                    {(armasClasse.length > 0 || magiasClasse.length > 0) && (
                      <dl className="character-class-kit">
                        {armasClasse.length > 0 && (
                          <div className="character-class-kit-row">
                            <dt>Armas iniciais</dt>
                            <dd>{armasClasse.join(' · ')}</dd>
                          </div>
                        )}
                        {magiasClasse.length > 0 && (
                          <div className="character-class-kit-row">
                            <dt>Magias iniciais</dt>
                            <dd>{magiasClasse.join(' · ')}</dd>
                          </div>
                        )}
                      </dl>
                    )}
                  </>
                )}
              </div>
            </section>

            <div className="vitals" role="group" aria-label="Estatísticas vitais">
              <div className="vital vital-hp">
                <span className="vital-label">Pontos de vida</span>
                <span className="vital-value">
                  {character.pvAtual}
                  <span className="vital-slash">/</span>
                  {derived.pvMaximo}
                </span>
                <span className="hp-track" aria-hidden="true">
                  <span className="hp-fill" style={{ width: `${hpPercent}%` }} />
                </span>
              </div>
              <div className="vital">
                <span className="vital-label">Defesa</span>
                <span className="vital-value">{derived.defesa}</span>
              </div>
              <div className="vital">
                <span className="vital-label">Iniciativa</span>
                <span className="vital-value">{formatarModificador(derived.iniciativa)}</span>
              </div>
            </div>

            <section className="sheet-section" aria-labelledby="story-heading">
              <div className="sheet-section-head">
                <h3 id="story-heading">Retrato e história</h3>
              </div>
              <dl className="sheet-story">
                <div className="sheet-story-row">
                  <dt>Aparência</dt>
                  <dd>{character.aparencia.trim() || 'Não informada.'}</dd>
                </div>
                <div className="sheet-story-row">
                  <dt>Origem e história</dt>
                  <dd>{character.origem}</dd>
                </div>
                <div className="sheet-story-row">
                  <dt>Companheiro</dt>
                  <dd>{rotuloCompanheiro(character.companheiro)}</dd>
                </div>
              </dl>
            </section>

            <section className="sheet-section" aria-labelledby="attributes-heading">
              <div className="sheet-section-head">
                <h3 id="attributes-heading">Atributos</h3>
                <span className="section-note">valor · modificador</span>
              </div>
              <div className="stat-grid">
                {ATRIBUTOS.map((attribute) => {
                  const value = character.atributos[attribute.id];
                  const modifier = derived.modificadores[attribute.id];
                  return (
                    <div
                      className="stat"
                      key={attribute.id}
                      role="group"
                      aria-label={`${attribute.label}: ${value}, modificador ${formatarModificador(modifier)}`}
                    >
                      <span className="stat-short" aria-hidden="true">
                        {attribute.short}
                      </span>
                      <span className="stat-value" aria-hidden="true">
                        {value}
                      </span>
                      <span className={`stat-mod ${modifier < 0 ? 'is-negative' : ''}`} aria-hidden="true">
                        {formatarModificador(modifier)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="sheet-section" aria-labelledby="skills-heading">
              <div className="sheet-section-head">
                <h3 id="skills-heading">Perícias</h3>
                <span className="section-note">ponto = treinada</span>
              </div>
              <ul className="skill-list">
                {PERICIAS.map((skill) => {
                  const proficient = character.periciasTreinadas.includes(skill.id);
                  const bonus = derived.bonusPericias[skill.id];
                  return (
                    <li className="skill-row" key={skill.id}>
                      <span className={`skill-dot ${proficient ? 'is-trained' : ''}`} aria-hidden="true" />
                      <span className="skill-name">
                        {skill.label}
                        <span className="sr-only">{proficient ? ', treinada' : ', sem treinamento'}</span>
                      </span>
                      <span className="skill-attr" aria-hidden="true">
                        {atributoDef(periciaDef(skill.id).attribute).short}
                      </span>
                      <span className="skill-bonus">{formatarModificador(bonus)}</span>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="sheet-section" aria-labelledby="gear-heading">
              <div className="sheet-section-head">
                <h3 id="gear-heading">Equipamento</h3>
              </div>
              <ul className="gear-list">
                {character.inventario.map((item, index) => (
                  <li key={item.id ?? `${item.nome}-${index}`}>
                    {item.quantidade > 1 ? `${item.nome} (${item.quantidade})` : item.nome}
                  </li>
                ))}
              </ul>
            </section>

            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm sheet-new-character"
                onClick={onNewCharacter}
              >
                <IconUser aria-hidden="true" />
                Criar outro personagem
              </button>
              <p className="sheet-reset-note">
                Criar outro personagem inicia uma nova campanha, substitui a campanha salva neste
                navegador e mantém sua chave de IA.
              </p>
            </div>
          </div>
        ) : (
          <div
            className="sheet-body"
            id="panel-relations"
            role="tabpanel"
            aria-labelledby="tab-relations"
            tabIndex={0}
          >
            <ul className="relation-list">
              {world.npcs.map((npc) => {
                const relation = relations[npc.id] ?? {
                  disposicao: 'desconhecido' as const,
                  nota: NOTA_RELACAO_INICIAL,
                };
                const meta = DISPOSITION_META[relation.disposicao];
                return (
                  <li className="relation-card" key={npc.id}>
                    <div className="relation-head">
                      <span className={`relation-seal tone-${meta.tone}`} aria-hidden="true">
                        {initialsFor(npc.nome)}
                      </span>
                      <div className="relation-title">
                        <h2>{npc.nome}</h2>
                        <p>{npc.papel}</p>
                      </div>
                      <span className={`tone-pill tone-${meta.tone}`}>{meta.label}</span>
                    </div>
                    <p className="relation-desc">{npc.descricao}</p>
                    <p className="relation-note">
                      <span className="relation-note-mark" aria-hidden="true">
                        “
                      </span>
                      {relation.nota}
                    </p>
                  </li>
                );
              })}
            </ul>

            <p className="sheet-footnote">
              Os segredos dos NPCs ficam guardados no pacote do mundo e não são exibidos aqui.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
