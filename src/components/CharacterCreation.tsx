import { useEffect, useRef, useState, type FormEvent } from 'react';
import { placeholderWorld } from '../content/placeholderWorld';
import {
  ARRAY_PADRAO_ATRIBUTOS,
  calcularDefesa,
  calcularPvMaximo,
  criarFicha,
  rascunhoViajante,
  rascunhoVazio,
  validarRascunho,
  type CampoValidacaoCriacao,
  type CharacterSheet,
  type RascunhoPersonagem,
} from '../game/character';
import {
  ATRIBUTOS,
  PERICIAS,
  atributoDef,
  formatarModificador,
  modificadorAtributo,
  periciaDef,
  proficienciaParaNivel,
  type AttributeId,
  type SkillId,
} from '../game/rules';
import { IconAlert, IconCheck, IconD20, IconInfo, IconShieldCheck } from './Icons';

interface CharacterCreationProps {
  onComplete: (ficha: CharacterSheet) => void;
}

const VALORES_ARRAY = [...ARRAY_PADRAO_ATRIBUTOS];

function primeiroNome(nome: string): string {
  const limpo = nome.trim();
  return limpo.length > 0 ? limpo[0]!.toUpperCase() : '?';
}

export function CharacterCreation({ onComplete }: CharacterCreationProps) {
  const [rascunho, setRascunho] = useState<RascunhoPersonagem>(() => rascunhoVazio());
  const [tentouEnviar, setTentouEnviar] = useState(false);
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const focusSummaryRef = useRef(false);

  const classes = placeholderWorld.classesBase;
  const itensPorId = new Map(placeholderWorld.itens.map((item) => [item.id, item]));
  const classeSelecionada = classes.find((classe) => classe.id === rascunho.classeId) ?? null;

  const erros = tentouEnviar ? validarRascunho(rascunho, classes) : [];
  const errosPorCampo = new Map<CampoValidacaoCriacao, string>();
  for (const erro of erros) {
    if (!errosPorCampo.has(erro.campo)) {
      errosPorCampo.set(erro.campo, erro.mensagem);
    }
  }

  const erroNome = errosPorCampo.get('nome');
  const erroOrigem = errosPorCampo.get('origem');
  const erroClasse = errosPorCampo.get('classe');
  const erroAtributos = errosPorCampo.get('atributos');
  const erroPericias = errosPorCampo.get('pericias');

  const modificadores = Object.fromEntries(
    ATRIBUTOS.map((atributo) => {
      const valor = rascunho.atributos[atributo.id];
      return [atributo.id, valor === null ? null : modificadorAtributo(valor)];
    }),
  ) as Record<AttributeId, number | null>;

  const pvMaximo =
    classeSelecionada && modificadores.con !== null
      ? calcularPvMaximo(classeSelecionada.mecanica, 1, modificadores.con)
      : null;
  const defesa =
    classeSelecionada && modificadores.des !== null
      ? calcularDefesa(classeSelecionada.mecanica, modificadores.des)
      : null;
  const iniciativa = modificadores.des;
  const proficiencia = proficienciaParaNivel(1);

  const periciasTreinadas = new Set<SkillId>([
    ...(classeSelecionada?.mecanica.periciasObrigatorias ?? []),
    ...rascunho.periciasEscolhidas,
  ]);

  const bonusPericias = Object.fromEntries(
    PERICIAS.map((pericia) => {
      const modificador = modificadores[pericia.attribute];
      return [
        pericia.id,
        modificador === null
          ? null
          : modificador + (periciasTreinadas.has(pericia.id) ? proficiencia : 0),
      ];
    }),
  ) as Record<SkillId, number | null>;

  const valoresUsados = new Map<number, AttributeId>();
  for (const atributo of ATRIBUTOS) {
    const valor = rascunho.atributos[atributo.id];
    if (valor !== null) {
      valoresUsados.set(valor, atributo.id);
    }
  }

  const escolhasNecessarias = classeSelecionada?.mecanica.escolhaPericias.quantidade ?? 0;
  const escolhasCompletas =
    classeSelecionada !== null && rascunho.periciasEscolhidas.length === escolhasNecessarias;

  useEffect(() => {
    if (!tentouEnviar || erros.length === 0 || !focusSummaryRef.current) {
      return;
    }
    focusSummaryRef.current = false;
    errorSummaryRef.current?.focus();
  }, [tentouEnviar, erros.length]);

  function selecionarClasse(classeId: string) {
    setRascunho((atual) => ({
      ...atual,
      classeId,
      periciasEscolhidas: [],
    }));
  }

  function selecionarAtributo(atributoId: AttributeId, bruto: string) {
    const valor = bruto === '' ? null : Number(bruto);
    setRascunho((atual) => ({
      ...atual,
      atributos: { ...atual.atributos, [atributoId]: valor },
    }));
  }

  function preencherArrayEmOrdem() {
    setRascunho((atual) => ({
      ...atual,
      atributos: { for: 15, des: 14, con: 13, int: 12, sab: 10, car: 8 },
    }));
  }

  function alternarPericia(periciaId: SkillId) {
    if (!classeSelecionada) {
      return;
    }
    setRascunho((atual) => {
      if (atual.periciasEscolhidas.includes(periciaId)) {
        return {
          ...atual,
          periciasEscolhidas: atual.periciasEscolhidas.filter((id) => id !== periciaId),
        };
      }
      if (atual.periciasEscolhidas.length >= classeSelecionada.mecanica.escolhaPericias.quantidade) {
        return atual;
      }
      return {
        ...atual,
        periciasEscolhidas: [...atual.periciasEscolhidas, periciaId],
      };
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validacao = validarRascunho(rascunho, classes);
    if (validacao.length > 0) {
      setTentouEnviar(true);
      focusSummaryRef.current = true;
      return;
    }
    onComplete(criarFicha(rascunho, placeholderWorld));
  }

  function usarViajante() {
    onComplete(criarFicha(rascunhoViajante(), placeholderWorld));
  }

  const nomeExibido = rascunho.nome.trim() || 'Seu nome';
  const origemExibida = rascunho.origem.trim() || 'Origem a definir';
  const nomeClasse = classeSelecionada ? `${classeSelecionada.nome} · Nível 1` : 'Classe a escolher';

  return (
    <main className="creation" aria-label="Criação de personagem">
      <div className="creation-page">
        <header className="creation-hero">
          <div className="creation-hero-copy">
            <p className="creation-kicker">Abertura da campanha</p>
            <h1 className="creation-title">Quem chega à Taberna do Corvo Torto?</h1>
            <p className="creation-lead">
              Monte sua ficha antes de empurrar a porta. A classe define seu preparo; os atributos e as
              perícias decidem o que você consegue fazer quando a noite aperta.
            </p>
            <div className="creation-tags">
              <span className="soft-tag">{placeholderWorld.manifesto.titulo}</span>
              <span className="soft-tag">Regras d20 médio</span>
              <span className="soft-tag soft-tag-brass">Conteúdo placeholder</span>
            </div>
          </div>

          <aside className="shortcut-card" aria-label="Atalho Viajante">
            <p className="shortcut-kicker">Entrada rápida</p>
            <div className="shortcut-main">
              <span className="shortcut-seal" aria-hidden="true">
                V
              </span>
              <div>
                <h2 className="shortcut-name">Viajante</h2>
                <p className="shortcut-role">Batedor · Nível 1</p>
              </div>
            </div>
            <p className="shortcut-stats">PV 21 · Defesa 13 · Iniciativa +2</p>
            <p className="shortcut-desc">
              Ficha pronta com o pacote provisório de Batedor, quatro perícias treinadas e o mapa rasgado do
              porto.
            </p>
            <button type="button" className="btn btn-secondary shortcut-button" onClick={usarViajante}>
              Usar Viajante (Batedor)
            </button>
          </aside>
        </header>

        <div className="creation-layout">
          <form className="creation-form" aria-label="Criação de personagem" onSubmit={handleSubmit} noValidate>
            <section className="creation-section" aria-labelledby="creation-identity-title">
              <header className="creation-section-head">
                <span className="creation-step" aria-hidden="true">
                  1
                </span>
                <div>
                  <h2 id="creation-identity-title">Quem você é</h2>
                  <p>Como o vale vai se lembrar de você quando a noite terminar.</p>
                </div>
              </header>

              <div className="folio-fields">
                <div className="folio-field">
                  <label htmlFor="character-name">Nome</label>
                  <input
                    id="character-name"
                    type="text"
                    className={`folio-input ${erroNome ? 'has-error' : ''}`}
                    value={rascunho.nome}
                    onChange={(event) =>
                      setRascunho((atual) => ({ ...atual, nome: event.target.value }))
                    }
                    placeholder="Ex.: Viajante"
                    maxLength={40}
                    autoComplete="off"
                    aria-invalid={erroNome ? true : undefined}
                    aria-describedby={erroNome ? 'erro-nome' : 'hint-nome'}
                  />
                  <p className="field-hint" id="hint-nome">
                    2 a 40 caracteres. É o nome que o Mestre usará na crônica.
                  </p>
                  {erroNome && (
                    <p className="field-error" id="erro-nome">
                      {erroNome}
                    </p>
                  )}
                </div>

                <div className="folio-field">
                  <label htmlFor="character-origin">Origem</label>
                  <input
                    id="character-origin"
                    type="text"
                    className={`folio-input ${erroOrigem ? 'has-error' : ''}`}
                    value={rascunho.origem}
                    onChange={(event) =>
                      setRascunho((atual) => ({ ...atual, origem: event.target.value }))
                    }
                    placeholder="Ex.: Vale da Cinza"
                    maxLength={60}
                    autoComplete="off"
                    aria-invalid={erroOrigem ? true : undefined}
                    aria-describedby={erroOrigem ? 'erro-origem' : 'hint-origem'}
                  />
                  <p className="field-hint" id="hint-origem">
                    De onde você vem antes de cruzar a porta da taberna.
                  </p>
                  {erroOrigem && (
                    <p className="field-error" id="erro-origem">
                      {erroOrigem}
                    </p>
                  )}
                </div>
              </div>
            </section>

            <section className="creation-section" id="creation-classe" aria-labelledby="creation-class-title">
              <header className="creation-section-head">
                <span className="creation-step" aria-hidden="true">
                  2
                </span>
                <div>
                  <h2 id="creation-class-title">Escolha seu caminho</h2>
                  <p>Quatro pacotes provisórios de nível 1. Cada um abre um jeito diferente de entrar na cena.</p>
                </div>
              </header>

              <fieldset className="class-fieldset">
                <legend className="sr-only">Classe</legend>
                <div className="class-grid">
                  {classes.map((classe) => {
                    const selecionada = rascunho.classeId === classe.id;
                    const atributoChave = atributoDef(classe.mecanica.atributoChave);
                    return (
                      <label
                        key={classe.id}
                        className={`class-option ${selecionada ? 'is-selected' : ''}`}
                      >
                        <input
                          type="radio"
                          name="classe"
                          value={classe.id}
                          checked={selecionada}
                          onChange={() => selecionarClasse(classe.id)}
                          className="class-input"
                          aria-label={`${classe.nome} — ${classe.papel}`}
                        />
                        <span className="class-option-top">
                          <span className="class-option-name">{classe.nome}</span>
                          <span className="class-option-mark" aria-hidden="true">
                            {selecionada && <IconCheck />}
                          </span>
                        </span>
                        <span className="class-option-role">{classe.papel}</span>
                        <span className="class-option-desc">{classe.descricao}</span>
                        <span className="class-option-meta">
                          <span>{atributoChave.short} como chave</span>
                          <span>PV {classe.mecanica.pvInicial}</span>
                          <span>Defesa {classe.mecanica.defesaBase}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {classeSelecionada && (
                <div className="class-reveal">
                  <div className="class-facts">
                    <div>
                      <span>Atributo-chave</span>
                      <strong>
                        {atributoDef(classeSelecionada.mecanica.atributoChave).label} (
                        {atributoDef(classeSelecionada.mecanica.atributoChave).short})
                      </strong>
                    </div>
                    <div>
                      <span>PV inicial</span>
                      <strong>{classeSelecionada.mecanica.pvInicial}</strong>
                    </div>
                    <div>
                      <span>PV por nível</span>
                      <strong>+{classeSelecionada.mecanica.pvPorNivel}</strong>
                    </div>
                    <div>
                      <span>Defesa base</span>
                      <strong>{classeSelecionada.mecanica.defesaBase}</strong>
                    </div>
                  </div>
                  <p className="class-draft-note">
                    <IconInfo aria-hidden="true" />
                    <span>
                      Pacote provisório de nível 1 (draft). As habilidades de classe ainda são descritivas e
                      não têm efeito mecânico nesta subfase.
                    </span>
                  </p>
                </div>
              )}

              {erroClasse && (
                <p className="field-error" id="erro-classe">
                  {erroClasse}
                </p>
              )}
            </section>

            <section className="creation-section" id="creation-atributos" aria-labelledby="creation-attrs-title">
              <header className="creation-section-head">
                <span className="creation-step" aria-hidden="true">
                  3
                </span>
                <div>
                  <h2 id="creation-attrs-title">Distribua seus atributos</h2>
                  <p>Use cada valor do array uma única vez. O modificador aparece ao lado enquanto você escolhe.</p>
                </div>
              </header>

              <div className="array-toolbar">
                <p className="array-note">
                  Array padrão: <strong>15, 14, 13, 12, 10, 8</strong>
                  <span className="array-formula">modificador = floor((valor − 10) / 2)</span>
                </p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={preencherArrayEmOrdem}>
                  Preencher em ordem
                </button>
              </div>

              <div className="attribute-grid">
                {ATRIBUTOS.map((atributo) => {
                  const valor = rascunho.atributos[atributo.id];
                  const modificador = modificadores[atributo.id];
                  const ehChave = classeSelecionada?.mecanica.atributoChave === atributo.id;
                  return (
                    <div
                      className={`attribute-row ${ehChave ? 'is-key' : ''}`}
                      key={atributo.id}
                    >
                      <label htmlFor={`attr-${atributo.id}`} className="attribute-label">
                        <span className="attribute-name">{atributo.label}</span>
                        <span className="attribute-short" aria-hidden="true">
                          {atributo.short}
                        </span>
                      </label>
                      <div className="attribute-control">
                        <select
                          id={`attr-${atributo.id}`}
                          className="attribute-select"
                          aria-label={atributo.label}
                          value={valor === null ? '' : String(valor)}
                          onChange={(event) => selecionarAtributo(atributo.id, event.target.value)}
                        >
                          <option value="">—</option>
                          {VALORES_ARRAY.map((opcao) => {
                            const dono = valoresUsados.get(opcao);
                            const usadoPorOutro = dono !== undefined && dono !== atributo.id;
                            return (
                              <option key={opcao} value={String(opcao)} disabled={usadoPorOutro}>
                                {opcao}
                              </option>
                            );
                          })}
                        </select>
                        <span
                          className={`attribute-mod ${
                            modificador === null ? 'is-empty' : modificador < 0 ? 'is-negative' : ''
                          }`}
                          aria-label={
                            modificador === null
                              ? 'Modificador a definir'
                              : `Modificador ${formatarModificador(modificador)}`
                          }
                        >
                          {modificador === null ? '—' : formatarModificador(modificador)}
                        </span>
                      </div>
                      {ehChave && <span className="attribute-key">atributo-chave</span>}
                    </div>
                  );
                })}
              </div>

              {erroAtributos && (
                <p className="field-error" id="erro-atributos">
                  {erroAtributos}
                </p>
              )}
            </section>

            <section className="creation-section" id="creation-pericias" aria-labelledby="creation-skills-title">
              <header className="creation-section-head">
                <span className="creation-step" aria-hidden="true">
                  4
                </span>
                <div>
                  <h2 id="creation-skills-title">Escolha suas perícias</h2>
                  <p>A classe traz duas perícias obrigatórias; você completa as quatro treinadas do nível 1.</p>
                </div>
              </header>

              {!classeSelecionada ? (
                <p className="section-empty">
                  <IconInfo aria-hidden="true" />
                  <span>Escolha uma classe acima para ver as perícias obrigatórias e as opções.</span>
                </p>
              ) : (
                <div className="skills-builder">
                  <div className="skill-fixed">
                    <span className="skill-group-label">Sempre treinadas</span>
                    <ul className="fixed-skill-list">
                      {classeSelecionada.mecanica.periciasObrigatorias.map((periciaId) => {
                        const pericia = periciaDef(periciaId);
                        const atributo = atributoDef(pericia.attribute);
                        return (
                          <li key={periciaId}>
                            <span className="fixed-check" aria-hidden="true">
                              <IconCheck />
                            </span>
                            <span className="fixed-skill-name">{pericia.label}</span>
                            <span className="fixed-skill-attr" aria-hidden="true">
                              {atributo.short}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div className="skill-choice">
                    <div className="skill-choice-head">
                      <span className="skill-group-label">
                        Escolha {escolhasNecessarias} entre as opções
                      </span>
                      <span className={`choice-count ${escolhasCompletas ? 'is-complete' : ''}`}>
                        {rascunho.periciasEscolhidas.length} de {escolhasNecessarias} escolhidas
                      </span>
                    </div>
                    <div
                      className="skill-options"
                      role="group"
                      aria-label={`Perícias opcionais de ${classeSelecionada.nome}`}
                    >
                      {classeSelecionada.mecanica.escolhaPericias.opcoes.map((periciaId) => {
                        const pericia = periciaDef(periciaId);
                        const atributo = atributoDef(pericia.attribute);
                        const marcada = rascunho.periciasEscolhidas.includes(periciaId);
                        const bloqueada =
                          !marcada && rascunho.periciasEscolhidas.length >= escolhasNecessarias;
                        return (
                          <label
                            key={periciaId}
                            className={`skill-option ${marcada ? 'is-checked' : ''} ${
                              bloqueada ? 'is-disabled' : ''
                            }`}
                          >
                            <input
                              type="checkbox"
                              name="pericias-opcionais"
                              value={periciaId}
                              checked={marcada}
                              disabled={bloqueada}
                              onChange={() => alternarPericia(periciaId)}
                              className="skill-input"
                              aria-label={`${pericia.label} (${atributo.short})`}
                            />
                            <span className="skill-check" aria-hidden="true">
                              {marcada && <IconCheck />}
                            </span>
                            <span className="skill-option-name">{pericia.label}</span>
                            <span className="skill-option-attr" aria-hidden="true">
                              {atributo.short}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {erroPericias && (
                <p className="field-error" id="erro-pericias">
                  {erroPericias}
                </p>
              )}
            </section>

            <section className="creation-section" id="creation-equipamento" aria-labelledby="creation-gear-title">
              <header className="creation-section-head">
                <span className="creation-step" aria-hidden="true">
                  5
                </span>
                <div>
                  <h2 id="creation-gear-title">Equipamento e habilidade</h2>
                  <p>O que você leva ao atravessar a porta e o que seu treinamento permite fazer.</p>
                </div>
              </header>

              {!classeSelecionada ? (
                <p className="section-empty">
                  <IconInfo aria-hidden="true" />
                  <span>Escolha uma classe para ver o equipamento inicial e a habilidade de nível 1.</span>
                </p>
              ) : (
                <div className="package-grid">
                  <div className="package-block">
                    <h3 className="package-title">Equipamento inicial</h3>
                    <ul className="creation-gear-list">
                      {classeSelecionada.mecanica.equipamentoInicial.map((itemId) => {
                        const item = itensPorId.get(itemId);
                        if (!item) {
                          return null;
                        }
                        return (
                          <li key={itemId}>
                            <span className="gear-mark" aria-hidden="true" />
                            <div>
                              <strong>{item.nome}</strong>
                              <span className="gear-type">{item.tipo}</span>
                              <p>{item.descricao}</p>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div className="package-block">
                    <h3 className="package-title">Habilidade de nível 1</h3>
                    {classeSelecionada.mecanica.habilidades.map((habilidade) => (
                      <article className="ability-card" key={habilidade.id}>
                        <span className="ability-tag">Nível {habilidade.nivel} · descritiva</span>
                        <h4>{habilidade.nome}</h4>
                        <p>{habilidade.descricao}</p>
                      </article>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <div className="creation-submit">
              {erros.length > 0 && (
                <div
                  className="creation-errors"
                  role="alert"
                  tabIndex={-1}
                  ref={errorSummaryRef}
                >
                  <p className="creation-errors-title">
                    <IconAlert aria-hidden="true" />
                    Revise antes de iniciar
                  </p>
                  <ul>
                    {erros.map((erro) => (
                      <li key={erro.campo}>{erro.mensagem}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="creation-submit-row">
                <p className="creation-submit-note">
                  <IconShieldCheck aria-hidden="true" />
                  <span>O Ruleset calcula PV, Defesa, Iniciativa e perícias. Você pode ajustar tudo antes de iniciar.</span>
                </p>
                <button type="submit" className="btn btn-primary creation-start">
                  <IconD20 aria-hidden="true" />
                  Iniciar aventura
                </button>
              </div>
            </div>
          </form>

          <aside className="folio-preview" aria-label="Prévia da ficha">
            <div className="folio-preview-head">
              <p className="folio-preview-kicker">Prévia ao vivo</p>
              <div className="folio-identity">
                <span className="character-monogram folio-monogram" aria-hidden="true">
                  {primeiroNome(rascunho.nome)}
                </span>
                <div className="folio-identity-copy">
                  <h2 className="folio-name">{nomeExibido}</h2>
                  <p className="folio-role">{nomeClasse}</p>
                  <p className="folio-origin">{origemExibida}</p>
                </div>
              </div>
            </div>

            <div className="folio-vitals">
              <div
                className="folio-vital folio-vital-hp"
                role="group"
                aria-label={
                  pvMaximo === null ? 'Pontos de vida: a definir' : `Pontos de vida: ${pvMaximo} de ${pvMaximo}`
                }
              >
                <span>PV</span>
                <strong>{pvMaximo === null ? '—' : `${pvMaximo}/${pvMaximo}`}</strong>
              </div>
              <div
                className="folio-vital"
                role="group"
                aria-label={defesa === null ? 'Defesa: a definir' : `Defesa: ${defesa}`}
              >
                <span>Defesa</span>
                <strong>{defesa === null ? '—' : defesa}</strong>
              </div>
              <div
                className="folio-vital"
                role="group"
                aria-label={
                  iniciativa === null
                    ? 'Iniciativa: a definir'
                    : `Iniciativa: ${formatarModificador(iniciativa)}`
                }
              >
                <span>Iniciativa</span>
                <strong>{iniciativa === null ? '—' : formatarModificador(iniciativa)}</strong>
              </div>
            </div>

            <section className="folio-block" aria-labelledby="preview-attrs-title">
              <div className="folio-block-head">
                <h3 id="preview-attrs-title">Atributos</h3>
                <span>valor · mod</span>
              </div>
              <div className="folio-attrs">
                {ATRIBUTOS.map((atributo) => {
                  const valor = rascunho.atributos[atributo.id];
                  const modificador = modificadores[atributo.id];
                  return (
                    <div
                      className={`folio-attr ${classeSelecionada?.mecanica.atributoChave === atributo.id ? 'is-key' : ''}`}
                      key={atributo.id}
                      role="group"
                      aria-label={`${atributo.label}: ${
                        valor === null ? 'a definir' : valor
                      }, modificador ${
                        modificador === null ? 'a definir' : formatarModificador(modificador)
                      }`}
                    >
                      <span className="folio-attr-short" aria-hidden="true">
                        {atributo.short}
                      </span>
                      <span className="folio-attr-value" aria-hidden="true">
                        {valor ?? '—'}
                      </span>
                      <span
                        className={`folio-attr-mod ${
                          modificador !== null && modificador < 0 ? 'is-negative' : ''
                        }`}
                        aria-hidden="true"
                      >
                        {modificador === null ? '—' : formatarModificador(modificador)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="folio-block" aria-labelledby="preview-skills-title">
              <div className="folio-block-head">
                <h3 id="preview-skills-title">Perícias</h3>
                <span>treinadas em destaque</span>
              </div>
              <ul className="folio-skills">
                {PERICIAS.map((pericia) => {
                  const treinada = periciasTreinadas.has(pericia.id);
                  const bonus = bonusPericias[pericia.id];
                  return (
                    <li
                      key={pericia.id}
                      className={`folio-skill ${treinada ? 'is-trained' : ''}`}
                    >
                      <span className="folio-skill-dot" aria-hidden="true" />
                      <span className="folio-skill-name">
                        {pericia.label}
                        <span className="sr-only">{treinada ? ', treinada' : ', sem treinamento'}</span>
                      </span>
                      <span className="folio-skill-bonus">
                        {bonus === null ? '—' : formatarModificador(bonus)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>

            <p className="folio-memory-note">
              <IconInfo aria-hidden="true" />
              <span>
                A ficha fica em memória nesta versão. Recarregar a página reinicia a criação; os saves entram
                na Fase 1C.
              </span>
            </p>
          </aside>
        </div>
      </div>
    </main>
  );
}
