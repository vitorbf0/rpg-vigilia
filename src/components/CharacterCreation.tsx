import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  interpretarAparenciaComIA,
  interpretarClassePersonalizadaComIA,
  interpretarHistoriaComIA,
} from '../ai/creation';
import { toAIRequestError } from '../ai/errors';
import type { AIConfig } from '../ai/types';
import {
  APARENCIAS_SUGERIDAS,
  COMPANHEIRO_SUGESTOES,
  EXEMPLOS_CLASSE_PERSONALIZADA,
  HISTORIAS_SUGERIDAS,
  NOMES_SUGERIDOS,
  QUANTIDADE_APARENCIAS_SUGERIDAS,
  QUANTIDADE_HISTORIAS_SUGERIDAS,
  QUANTIDADE_NOMES_SUGERIDOS,
  preencherSugestaoHistoria,
  sortearSemRepetir,
  type SugestaoAparencia,
  type SugestaoHistoria,
} from '../content/creationSuggestions';
import { placeholderWorld } from '../content/placeholderWorld';
import {
  ARRAY_PADRAO_ATRIBUTOS,
  COMPANHEIRO_TIPOS,
  GENEROS_PERSONAGEM,
  LIMITE_APARENCIA,
  LIMITE_DESCRICAO_COMPANHEIRO,
  LIMITE_HISTORIA,
  LIMITE_TEXTO_CLASSE_PERSONALIZADA,
  calcularDefesa,
  calcularPvMaximo,
  criarFicha,
  distribuirAtributosAutomaticamente,
  gerarClassePersonalizada,
  permutarAtributoNoArray,
  type DirecaoPermutaAtributo,
  rascunhoViajante,
  rascunhoVazio,
  validarRascunho,
  validarTextoClassePersonalizada,
  type CampoValidacaoCriacao,
  type CharacterSheet,
  type ClassePersonalizada,
  type CompanheiroRascunho,
  type CompanionType,
  type ErroValidacaoCriacao,
  type GeneroPersonagem,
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
import type { Rng } from '../game/rules/types';
import { IconAlert, IconCheck, IconD20, IconInfo, IconShieldCheck, IconSparkles } from './Icons';

interface CharacterCreationProps {
  onComplete: (ficha: CharacterSheet) => void;
  /** Configuração de IA salva pelo jogador; ausente mantém a criação 100% local. */
  aiConfig?: AIConfig | null;
  isOnline?: boolean;
  onOpenSettings?: () => void;
  /** RNG cosmético das sugestões (injetável em testes; nunca alimenta regras). */
  rngSugestoes?: Rng;
}

interface AssistenciaErro {
  mensagem: string;
  dica?: string;
}

interface AssistenciaEstado<T> {
  carregando: boolean;
  proposta: T | null;
  erro: AssistenciaErro | null;
}

function criarAssistenciaInicial<T>(): AssistenciaEstado<T> {
  return { carregando: false, proposta: null, erro: null };
}

interface AIDisponibilidadeProps {
  aiConfig: AIConfig | null;
  isOnline: boolean;
  onOpenSettings?: () => void;
}

/** Explica por que a IA não está disponível; o fallback local continua visível. */
function AIDisponibilidadeInfo({ aiConfig, isOnline, onOpenSettings }: AIDisponibilidadeProps) {
  if (!isOnline) {
    return (
      <p className="creation-ai-note">
        Você está offline. A assistência de IA precisa de conexão; as sugestões locais e o gerador local
        continuam funcionando.
      </p>
    );
  }
  if (!aiConfig) {
    return (
      <div className="creation-ai-unavailable">
        <p className="creation-ai-note">
          A IA é opcional. Sem uma chave configurada, use as sugestões locais ou escreva do seu jeito.
        </p>
        {onOpenSettings && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenSettings}>
            Configurar IA
          </button>
        )}
      </div>
    );
  }
  return null;
}

function AIErro({ erro }: { erro: AssistenciaErro }) {
  return (
    <div className="creation-ai-error" role="alert">
      <p className="creation-ai-error-message">{erro.mensagem}</p>
      {erro.dica && <p className="creation-ai-error-hint">{erro.dica}</p>}
    </div>
  );
}

function KitClasse({ armas, magias }: { armas: readonly string[]; magias: readonly string[] }) {
  return (
    <div className="custom-class-kit">
      <div>
        <span className="custom-class-kit-label">Armas iniciais</span>
        <ul className="custom-class-kit-list" aria-label="Armas iniciais">
          {armas.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
      <div>
        <span className="custom-class-kit-label">Magias iniciais</span>
        {magias.length > 0 ? (
          <ul className="custom-class-kit-list" aria-label="Magias iniciais">
            {magias.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : (
          <span className="custom-class-kit-empty">Nenhuma</span>
        )}
      </div>
    </div>
  );
}

type PassoId = 'nome' | 'descricao' | 'origem' | 'companheiro' | 'classe' | 'revisao';

interface PassoConfig {
  id: PassoId;
  curto: string;
  titulo: string;
  descricao?: string;
  campos: readonly CampoValidacaoCriacao[];
}

const PASSOS: readonly PassoConfig[] = [
  {
    id: 'nome',
    curto: 'Nome',
    titulo: 'Qual é o seu nome?',
    descricao: 'Como o vale vai se lembrar de você quando a noite terminar.',
    campos: ['nome'],
  },
  {
    id: 'descricao',
    curto: 'Descrição',
    titulo: 'Como você se apresenta?',
    campos: ['genero', 'aparencia'],
  },
  {
    id: 'origem',
    curto: 'História',
    titulo: 'De onde você vem?',
    descricao: 'Comece pelo Vale da Cinza ou conte uma história de até 600 caracteres.',
    campos: ['origem'],
  },
  {
    id: 'companheiro',
    curto: 'Companheiro',
    titulo: 'Quem viaja com você?',
    descricao: 'Opcional. Uma pessoa, um animal — ou ninguém: o caminho também é seu.',
    campos: ['companheiro'],
  },
  {
    id: 'classe',
    curto: 'Classe',
    titulo: 'Qual caminho você segue?',
    descricao: 'Escolha um dos quatro pacotes provisórios ou crie a sua classe narrativa.',
    campos: ['classe', 'pericias'],
  },
  {
    id: 'revisao',
    curto: 'Revisão',
    titulo: 'Revise sua ficha',
    descricao: 'Confira os detalhes, ajuste os atributos se quiser e comece a aventura.',
    campos: ['nome', 'genero', 'aparencia', 'origem', 'companheiro', 'classe', 'pericias', 'atributos'],
  },
];

const TOTAL_PASSOS = PASSOS.length;

function primeiroNome(nome: string): string {
  const limpo = nome.trim();
  return limpo.length > 0 ? limpo[0]!.toUpperCase() : '?';
}

function rotuloGenero(genero: RascunhoPersonagem['genero']): string {
  return GENEROS_PERSONAGEM.find((item) => item.id === genero)?.label ?? '—';
}

function montarContextoNarrativo(rascunho: RascunhoPersonagem): string {
  const partes = [rascunho.aparencia, rascunho.origem];
  if (rascunho.companheiro) {
    partes.push(rascunho.companheiro.nome, rascunho.companheiro.descricao);
  }
  return partes.filter((parte) => parte.trim().length > 0).join(' ');
}

function rotuloCompanheiro(companheiro: CompanheiroRascunho | null): string {
  if (!companheiro) {
    return 'Nenhum';
  }
  const tipo = companheiro.tipo === 'pessoa' ? 'Pessoa' : 'Animal';
  const nome = companheiro.nome.trim() || 'sem nome';
  const descricao = companheiro.descricao.trim();
  return descricao.length > 0 ? `${tipo}: ${nome} — ${descricao}` : `${tipo}: ${nome}`;
}

export function CharacterCreation({
  onComplete,
  aiConfig = null,
  isOnline = true,
  onOpenSettings,
  rngSugestoes,
}: CharacterCreationProps) {
  const [rascunho, setRascunho] = useState<RascunhoPersonagem>(() => rascunhoVazio());
  const [passoIndex, setPassoIndex] = useState(0);
  const [errosPasso, setErrosPasso] = useState<ErroValidacaoCriacao[]>([]);
  const [ajusteManualAtributos, setAjusteManualAtributos] = useState(false);
  const [modoPersonalizada, setModoPersonalizada] = useState(false);
  const [textoClassePersonalizada, setTextoClassePersonalizada] = useState('');
  const [variacaoClassePersonalizada, setVariacaoClassePersonalizada] = useState(0);
  /** Origem da última classe personalizada aplicada: só a local pode ser regenerada no cliente. */
  const [classeGeradaLocalmente, setClasseGeradaLocalmente] = useState(false);
  const [iaAparencia, setIaAparencia] = useState<AssistenciaEstado<string>>(criarAssistenciaInicial);
  const [iaHistoria, setIaHistoria] = useState<AssistenciaEstado<string>>(criarAssistenciaInicial);
  const [iaClasse, setIaClasse] = useState<AssistenciaEstado<ClassePersonalizada>>(criarAssistenciaInicial);
  const [nomesSorteados, setNomesSorteados] = useState<string[]>(() =>
    sortearSemRepetir([...NOMES_SUGERIDOS], QUANTIDADE_NOMES_SUGERIDOS, { rng: rngSugestoes }),
  );
  const [aparenciasSorteadas, setAparenciasSorteadas] = useState<SugestaoAparencia[]>(() =>
    sortearSemRepetir(APARENCIAS_SUGERIDAS, QUANTIDADE_APARENCIAS_SUGERIDAS, { rng: rngSugestoes }),
  );
  const [historiasSorteadas, setHistoriasSorteadas] = useState<SugestaoHistoria[]>(() =>
    sortearSemRepetir(HISTORIAS_SUGERIDAS, QUANTIDADE_HISTORIAS_SUGERIDAS, { rng: rngSugestoes }),
  );
  const [anuncioNomes, setAnuncioNomes] = useState('');
  const [anuncioAparencia, setAnuncioAparencia] = useState('');
  const [anuncioHistoria, setAnuncioHistoria] = useState('');
  const [anuncioAtributos, setAnuncioAtributos] = useState('');

  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const focarTituloRef = useRef(false);
  const focarErroRef = useRef(false);
  const iaAparenciaSeqRef = useRef(0);
  const iaHistoriaSeqRef = useRef(0);
  const iaClasseSeqRef = useRef(0);

  const passo = PASSOS[passoIndex]!;
  const classes = placeholderWorld.classesBase;
  const itensPorId = new Map(placeholderWorld.itens.map((item) => [item.id, item]));
  const classeSelecionada = classes.find((classe) => classe.id === rascunho.classeId) ?? null;
  const classePersonalizada = rascunho.classePersonalizada;
  const exibirPacote = classeSelecionada !== null && (!modoPersonalizada || classePersonalizada !== null);
  const iaDisponivel = aiConfig !== null && isOnline;
  const propostaClasseIA = iaClasse.proposta;
  const pacotePropostaClasse =
    propostaClasseIA !== null
      ? (classes.find((classe) => classe.id === propostaClasseIA.pacoteId) ?? null)
      : null;

  useEffect(() => {
    if (focarTituloRef.current) {
      focarTituloRef.current = false;
      headingRef.current?.focus();
    }
  }, [passoIndex]);

  useEffect(() => {
    if (focarErroRef.current && errosPasso.length > 0) {
      focarErroRef.current = false;
      errorSummaryRef.current?.focus();
    }
  }, [errosPasso]);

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
    ...(exibirPacote ? classeSelecionada.mecanica.periciasObrigatorias : []),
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

  const escolhasNecessarias = classeSelecionada?.mecanica.escolhaPericias.quantidade ?? 0;
  const escolhasCompletas =
    classeSelecionada !== null && rascunho.periciasEscolhidas.length === escolhasNecessarias;

  const temErro = (campo: CampoValidacaoCriacao) => errosPasso.some((erro) => erro.campo === campo);
  const descritoPor = (campo: CampoValidacaoCriacao, hintId: string) =>
    temErro(campo) ? 'creation-step-errors' : hintId;

  function limparErrosCampos(...campos: CampoValidacaoCriacao[]) {
    setErrosPasso((atuais) =>
      atuais.length === 0 ? atuais : atuais.filter((erro) => !campos.includes(erro.campo)),
    );
  }

  function limparAssistenciaAparencia() {
    iaAparenciaSeqRef.current += 1;
    setIaAparencia((atual) =>
      atual.carregando || atual.proposta !== null || atual.erro !== null
        ? criarAssistenciaInicial<string>()
        : atual,
    );
  }

  function limparAssistenciaHistoria() {
    iaHistoriaSeqRef.current += 1;
    setIaHistoria((atual) =>
      atual.carregando || atual.proposta !== null || atual.erro !== null
        ? criarAssistenciaInicial<string>()
        : atual,
    );
  }

  function limparAssistenciaClasse() {
    iaClasseSeqRef.current += 1;
    setIaClasse((atual) =>
      atual.carregando || atual.proposta !== null || atual.erro !== null
        ? criarAssistenciaInicial<ClassePersonalizada>()
        : atual,
    );
  }

  function errosDoPasso(passoId: PassoId): ErroValidacaoCriacao[] {
    if (passoId === 'classe' && modoPersonalizada && !rascunho.classePersonalizada) {
      return [{ campo: 'classe', mensagem: 'Descreva sua classe e clique em “Criar classe” para continuar.' }];
    }
    const todos = validarRascunho(rascunho, classes);
    if (passoId === 'revisao') {
      return todos;
    }
    const config = PASSOS.find((item) => item.id === passoId)!;
    return todos.filter((erro) => config.campos.includes(erro.campo));
  }

  function avancarPara(indice: number) {
    focarTituloRef.current = true;
    setErrosPasso([]);
    setPassoIndex(indice);
  }

  function tentarContinuar() {
    const erros = errosDoPasso(passo.id);
    if (erros.length > 0) {
      focarErroRef.current = true;
      setErrosPasso(erros);
      return;
    }
    if (passo.id === 'classe' && classeSelecionada && !ajusteManualAtributos) {
      const atributos = distribuirAtributosAutomaticamente(classeSelecionada, montarContextoNarrativo(rascunho));
      setRascunho((atual) => ({ ...atual, atributos }));
    }
    avancarPara(passoIndex + 1);
  }

  function voltar() {
    if (passoIndex === 0) {
      return;
    }
    avancarPara(passoIndex - 1);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passo.id !== 'revisao') {
      tentarContinuar();
      return;
    }
    const validacao = validarRascunho(rascunho, classes);
    if (validacao.length > 0) {
      focarErroRef.current = true;
      setErrosPasso(validacao);
      return;
    }
    onComplete(criarFicha(rascunho, placeholderWorld));
  }

  function sortearNomes() {
    const proximos = sortearSemRepetir([...NOMES_SUGERIDOS], QUANTIDADE_NOMES_SUGERIDOS, {
      rng: rngSugestoes,
      anterior: nomesSorteados,
    });
    setNomesSorteados(proximos);
    setAnuncioNomes(`Novos nomes: ${proximos.join(', ')}.`);
  }

  function sortearAparencias() {
    const proximas = sortearSemRepetir(APARENCIAS_SUGERIDAS, QUANTIDADE_APARENCIAS_SUGERIDAS, {
      rng: rngSugestoes,
      anterior: aparenciasSorteadas,
    });
    setAparenciasSorteadas(proximas);
    setAnuncioAparencia(
      `Novas sugestões de aparência: ${proximas.map((sugestao) => sugestao.rotulo).join(', ')}.`,
    );
  }

  function sortearHistorias() {
    const proximas = sortearSemRepetir(HISTORIAS_SUGERIDAS, QUANTIDADE_HISTORIAS_SUGERIDAS, {
      rng: rngSugestoes,
      anterior: historiasSorteadas,
    });
    setHistoriasSorteadas(proximas);
    setAnuncioHistoria(
      `Novas sugestões de história: ${proximas.map((sugestao) => sugestao.rotulo).join(', ')}.`,
    );
  }

  function atualizarNome(nome: string) {
    setRascunho((atual) => ({ ...atual, nome }));
    limparErrosCampos('nome');
  }

  function atualizarGenero(genero: GeneroPersonagem) {
    setRascunho((atual) => ({ ...atual, genero }));
    limparErrosCampos('genero');
  }

  function atualizarAparencia(aparencia: string) {
    setRascunho((atual) => ({ ...atual, aparencia }));
    limparErrosCampos('aparencia');
    limparAssistenciaAparencia();
  }

  function atualizarOrigem(origem: string) {
    setRascunho((atual) => ({ ...atual, origem }));
    limparErrosCampos('origem');
    limparAssistenciaHistoria();
  }

  async function interpretarAparenciaIA() {
    if (!aiConfig || !isOnline) {
      return;
    }
    const seq = iaAparenciaSeqRef.current + 1;
    iaAparenciaSeqRef.current = seq;
    setIaAparencia({ carregando: true, proposta: null, erro: null });
    try {
      const { data } = await interpretarAparenciaComIA(aiConfig, rascunho.aparencia);
      if (iaAparenciaSeqRef.current !== seq) {
        return;
      }
      setIaAparencia({ carregando: false, proposta: data.texto, erro: null });
    } catch (error) {
      if (iaAparenciaSeqRef.current !== seq) {
        return;
      }
      const aiError = toAIRequestError(error);
      setIaAparencia({
        carregando: false,
        proposta: null,
        erro: { mensagem: aiError.userMessage, dica: aiError.hint },
      });
    }
  }

  function aplicarAparenciaIA() {
    if (iaAparencia.proposta === null) {
      return;
    }
    atualizarAparencia(iaAparencia.proposta);
  }

  async function interpretarHistoriaIA() {
    if (!aiConfig || !isOnline) {
      return;
    }
    const seq = iaHistoriaSeqRef.current + 1;
    iaHistoriaSeqRef.current = seq;
    setIaHistoria({ carregando: true, proposta: null, erro: null });
    try {
      const { data } = await interpretarHistoriaComIA(aiConfig, rascunho.origem);
      if (iaHistoriaSeqRef.current !== seq) {
        return;
      }
      setIaHistoria({ carregando: false, proposta: data.texto, erro: null });
    } catch (error) {
      if (iaHistoriaSeqRef.current !== seq) {
        return;
      }
      const aiError = toAIRequestError(error);
      setIaHistoria({
        carregando: false,
        proposta: null,
        erro: { mensagem: aiError.userMessage, dica: aiError.hint },
      });
    }
  }

  function aplicarHistoriaIA() {
    if (iaHistoria.proposta === null) {
      return;
    }
    atualizarOrigem(iaHistoria.proposta);
  }

  async function interpretarClasseIA() {
    if (!aiConfig || !isOnline) {
      return;
    }
    const erro = validarTextoClassePersonalizada(textoClassePersonalizada);
    if (erro) {
      focarErroRef.current = true;
      setErrosPasso([{ campo: 'classe', mensagem: erro }]);
      return;
    }
    const seq = iaClasseSeqRef.current + 1;
    iaClasseSeqRef.current = seq;
    setIaClasse({ carregando: true, proposta: null, erro: null });
    try {
      const { data } = await interpretarClassePersonalizadaComIA(aiConfig, {
        texto: textoClassePersonalizada,
        classes,
      });
      if (iaClasseSeqRef.current !== seq) {
        return;
      }
      setIaClasse({ carregando: false, proposta: data, erro: null });
    } catch (error) {
      if (iaClasseSeqRef.current !== seq) {
        return;
      }
      const aiError = toAIRequestError(error);
      setIaClasse({
        carregando: false,
        proposta: null,
        erro: { mensagem: aiError.userMessage, dica: aiError.hint },
      });
    }
  }

  function aplicarClasseIA() {
    if (!iaClasse.proposta) {
      return;
    }
    const proposta = iaClasse.proposta;
    limparAssistenciaClasse();
    setClasseGeradaLocalmente(false);
    aplicarClassePersonalizada(proposta);
  }

  function aplicarClassePersonalizada(gerada: ClassePersonalizada) {
    setModoPersonalizada(true);
    setAjusteManualAtributos(false);
    setRascunho((atual) => {
      const mesmoPacote =
        atual.classePersonalizada?.pacoteId === gerada.pacoteId && atual.classeId === gerada.pacoteId;
      return {
        ...atual,
        classeId: gerada.pacoteId,
        classePersonalizada: gerada,
        periciasEscolhidas: mesmoPacote ? atual.periciasEscolhidas : [],
      };
    });
    setErrosPasso([]);
  }

  function selecionarSemCompanheiro() {
    setRascunho((atual) => ({ ...atual, companheiro: null }));
    limparErrosCampos('companheiro');
  }

  function selecionarTipoCompanheiro(tipo: CompanionType) {
    setRascunho((atual) => ({
      ...atual,
      companheiro: {
        tipo,
        nome: atual.companheiro?.nome ?? '',
        descricao: atual.companheiro?.descricao ?? '',
      },
    }));
    limparErrosCampos('companheiro');
  }

  function atualizarCompanheiro(campo: 'nome' | 'descricao', valor: string) {
    setRascunho((atual) => {
      if (!atual.companheiro) {
        return atual;
      }
      return { ...atual, companheiro: { ...atual.companheiro, [campo]: valor } };
    });
    limparErrosCampos('companheiro');
  }

  function selecionarClasseBase(classeId: string) {
    setModoPersonalizada(false);
    setClasseGeradaLocalmente(false);
    setAjusteManualAtributos(false);
    limparAssistenciaClasse();
    setRascunho((atual) => ({
      ...atual,
      classeId,
      classePersonalizada: null,
      periciasEscolhidas: [],
    }));
    limparErrosCampos('classe', 'pericias');
  }

  function ativarClassePersonalizada() {
    if (modoPersonalizada) {
      return;
    }
    setModoPersonalizada(true);
    setClasseGeradaLocalmente(false);
    setAjusteManualAtributos(false);
    limparAssistenciaClasse();
    setRascunho((atual) => ({
      ...atual,
      classeId: '',
      classePersonalizada: null,
      periciasEscolhidas: [],
    }));
    setErrosPasso([]);
  }

  function gerarClasse(regenerar: boolean) {
    const erro = validarTextoClassePersonalizada(textoClassePersonalizada);
    if (erro) {
      focarErroRef.current = true;
      setErrosPasso([{ campo: 'classe', mensagem: erro }]);
      return;
    }
    const variacao = regenerar ? variacaoClassePersonalizada + 1 : variacaoClassePersonalizada;
    const gerada = gerarClassePersonalizada(textoClassePersonalizada, classes, variacao);
    setVariacaoClassePersonalizada(variacao);
    limparAssistenciaClasse();
    setClasseGeradaLocalmente(true);
    aplicarClassePersonalizada(gerada);
  }

  function criarClasse() {
    if (iaDisponivel) {
      void interpretarClasseIA();
      return;
    }
    gerarClasse(false);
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
    limparErrosCampos('pericias');
  }

  function ajustarAtributoManual(atributoId: AttributeId, direcao: DirecaoPermutaAtributo) {
    const permuta = permutarAtributoNoArray(rascunho.atributos, atributoId, direcao);
    if (!permuta) {
      return;
    }
    const rotulo = (id: AttributeId) => atributoDef(id).label;
    setAjusteManualAtributos(true);
    setRascunho((atual) => ({ ...atual, atributos: permuta.atributos }));
    setAnuncioAtributos(
      `${rotulo(permuta.atributoOrigem)}: ${permuta.valorOrigemAnterior} → ${permuta.valorDestinoAnterior}; ${rotulo(permuta.atributoDestino)}: ${permuta.valorDestinoAnterior} → ${permuta.valorOrigemAnterior}.`,
    );
    limparErrosCampos('atributos');
  }

  function restaurarDistribuicaoAutomatica() {
    if (!classeSelecionada) {
      return;
    }
    const atributos = distribuirAtributosAutomaticamente(classeSelecionada, montarContextoNarrativo(rascunho));
    setRascunho((atual) => ({ ...atual, atributos }));
    setAjusteManualAtributos(false);
    limparErrosCampos('atributos');
  }

  function usarViajante() {
    onComplete(criarFicha(rascunhoViajante(), placeholderWorld));
  }

  const nomeExibido = rascunho.nome.trim() || 'Seu nome';
  const origemExibida = rascunho.origem.trim() || 'Origem a definir';
  const nomeClasseExibido = classePersonalizada
    ? `${classePersonalizada.nome} · Nível 1`
    : classeSelecionada
      ? `${classeSelecionada.nome} · Nível 1`
      : 'Classe a escolher';

  const sugestoesCompanheiro = rascunho.companheiro
    ? COMPANHEIRO_SUGESTOES[rascunho.companheiro.tipo]
    : null;
  const treinadasRotulos = PERICIAS.filter((pericia) => periciasTreinadas.has(pericia.id)).map(
    (pericia) => pericia.label,
  );
  const progresso = Math.round(((passoIndex + 1) / TOTAL_PASSOS) * 100);

  return (
    <main className="creation" aria-label="Criação de personagem">
      <div className="creation-page">
        <header className="creation-hero">
          <div className="creation-hero-copy">
            <p className="creation-kicker">Abertura da campanha</p>
            <h1 className="creation-title">Quem chega à Taberna do Corvo Torto?</h1>
            <p className="creation-lead">
              Monte sua ficha em seis passos antes de empurrar a porta. A classe define seu preparo; a
              história e os detalhes ajudam o Mestre a dar rosto a quem entra na cena.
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
            <div className="wizard-progress">
              <div className="wizard-progress-top">
                <p className="wizard-progress-label">
                  Passo {passoIndex + 1} de {TOTAL_PASSOS} — {passo.curto}
                </p>
                <span className="wizard-progress-percent">{progresso}%</span>
              </div>
              <div
                className="wizard-progress-track"
                role="progressbar"
                aria-label="Progresso da criação"
                aria-valuemin={1}
                aria-valuemax={TOTAL_PASSOS}
                aria-valuenow={passoIndex + 1}
                aria-valuetext={`Passo ${passoIndex + 1} de ${TOTAL_PASSOS} — ${passo.curto}`}
              >
                <span className="wizard-progress-fill" style={{ width: `${progresso}%` }} />
              </div>
              <ol className="wizard-steps" aria-label="Etapas da criação">
                {PASSOS.map((item, index) => {
                  const atual = index === passoIndex;
                  const concluido = index < passoIndex;
                  return (
                    <li
                      key={item.id}
                      className={`wizard-step ${atual ? 'is-current' : ''} ${concluido ? 'is-done' : ''}`}
                      aria-current={atual ? 'step' : undefined}
                    >
                      <span className="wizard-step-index" aria-hidden="true">
                        {concluido ? <IconCheck /> : index + 1}
                      </span>
                      <span className="wizard-step-name">{item.curto}</span>
                    </li>
                  );
                })}
              </ol>
            </div>

            <section
              className="creation-section wizard-panel"
              role={passo.id === 'revisao' ? 'region' : undefined}
              aria-labelledby={`creation-${passo.id}-title`}
            >
              <header className="creation-section-head">
                <span className="creation-step" aria-hidden="true">
                  {passoIndex + 1}
                </span>
                <div>
                  <h2 id={`creation-${passo.id}-title`} ref={headingRef} tabIndex={-1}>
                    {passo.titulo}
                  </h2>
                  {passo.descricao && <p>{passo.descricao}</p>}
                </div>
              </header>

              {passo.id === 'nome' && (
                <div className="wizard-step-body">
                  <div className="folio-field">
                    <label htmlFor="character-name">Nome</label>
                    <input
                      id="character-name"
                      type="text"
                      className={`folio-input ${temErro('nome') ? 'has-error' : ''}`}
                      value={rascunho.nome}
                      onChange={(event) => atualizarNome(event.target.value)}
                      placeholder="Ex.: Viajante"
                      maxLength={40}
                      autoComplete="off"
                      aria-invalid={temErro('nome') ? true : undefined}
                      aria-describedby={descritoPor('nome', 'hint-nome')}
                    />
                    <p className="field-hint" id="hint-nome">
                      2 a 40 caracteres. É o nome que o Mestre usará na crônica.
                    </p>
                  </div>

                  <div className="choice-chips" role="group" aria-label="Nomes sugeridos">
                    <span className="choice-chips-label">Sugestões:</span>
                    {nomesSorteados.map((nome) => (
                      <button
                        key={nome}
                        type="button"
                        className={`chip-suggestion ${rascunho.nome.trim() === nome ? 'is-selected' : ''}`}
                        onClick={() => atualizarNome(nome)}
                      >
                        {nome}
                      </button>
                    ))}
                    <button type="button" className="chip-suggestion chip-shuffle" onClick={sortearNomes}>
                      Novos nomes
                    </button>
                    <span className="sr-only" role="status">
                      {anuncioNomes}
                    </span>
                  </div>
                </div>
              )}

              {passo.id === 'descricao' && (
                <div className="wizard-step-body">
                  <fieldset className="segmented-fieldset">
                    <legend>Gênero</legend>
                    <div className="segmented-options">
                      {GENEROS_PERSONAGEM.map((genero) => {
                        const selecionado = rascunho.genero === genero.id;
                        return (
                          <label
                            key={genero.id}
                            className={`segmented-option ${selecionado ? 'is-selected' : ''}`}
                          >
                            <input
                              type="radio"
                              name="genero"
                              value={genero.id}
                              checked={selecionado}
                              onChange={() => atualizarGenero(genero.id)}
                              className="segmented-input"
                            />
                            <span>{genero.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  <div className="folio-field">
                    <label htmlFor="character-appearance">Aparência</label>
                    <textarea
                      id="character-appearance"
                      className={`folio-input folio-textarea ${temErro('aparencia') ? 'has-error' : ''}`}
                      value={rascunho.aparencia}
                      onChange={(event) => atualizarAparencia(event.target.value)}
                      maxLength={LIMITE_APARENCIA}
                      rows={4}
                      placeholder="Ex.: Olhos cinzentos, casaco de lã gasto e o hábito de observar a porta."
                      aria-invalid={temErro('aparencia') ? true : undefined}
                      aria-describedby={temErro('aparencia') ? 'creation-step-errors' : undefined}
                    />
                    <div className="field-meta">
                      <span className="char-counter" aria-hidden="true">
                        {rascunho.aparencia.length}/{LIMITE_APARENCIA}
                      </span>
                    </div>
                  </div>

                  <section className="creation-ai-panel" aria-label="Assistência de IA para aparência">
                    <div className="creation-ai-head">
                      <p className="creation-ai-kicker">
                        <IconSparkles aria-hidden="true" />
                        <span>Assistência de IA (opcional)</span>
                      </p>
                      <p className="creation-ai-copy">
                        Escreva sua ideia no campo acima e peça uma descrição de fantasia. A IA propõe uma
                        versão e você decide se quer aplicá-la.
                      </p>
                    </div>
                    {iaDisponivel ? (
                      rascunho.aparencia.trim().length >= 2 ? (
                        <div className="creation-ai-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void interpretarAparenciaIA()}
                            disabled={iaAparencia.carregando}
                            aria-busy={iaAparencia.carregando ? true : undefined}
                          >
                            <IconSparkles aria-hidden="true" />
                            {iaAparencia.carregando
                              ? 'Interpretando aparência…'
                              : 'Interpretar aparência com IA'}
                          </button>
                        </div>
                      ) : (
                        <p className="creation-ai-note">
                          Escreva ao menos duas letras no campo de aparência para habilitar a interpretação.
                        </p>
                      )
                    ) : (
                      <AIDisponibilidadeInfo
                        aiConfig={aiConfig}
                        isOnline={isOnline}
                        onOpenSettings={onOpenSettings}
                      />
                    )}
                    {iaAparencia.erro && <AIErro erro={iaAparencia.erro} />}
                    {iaAparencia.proposta !== null && (
                      <div
                        className="creation-ai-proposal"
                        role="region"
                        aria-label="Proposta de aparência da IA"
                      >
                        <p className="creation-ai-proposal-kicker">
                          Proposta da IA — confira antes de aplicar
                        </p>
                        <p className="creation-ai-proposal-text">{iaAparencia.proposta}</p>
                        <div className="creation-ai-proposal-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={aplicarAparenciaIA}
                          >
                            Aplicar à aparência
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={limparAssistenciaAparencia}
                          >
                            Descartar
                          </button>
                        </div>
                      </div>
                    )}
                  </section>

                  <div className="suggestion-grid" role="group" aria-label="Sugestões de aparência">
                    {aparenciasSorteadas.map((sugestao) => (
                      <button
                        key={sugestao.id}
                        type="button"
                        className="suggestion-card"
                        aria-label={`Usar sugestão: ${sugestao.rotulo}`}
                        onClick={() => atualizarAparencia(sugestao.texto)}
                      >
                        <span className="suggestion-card-kicker">Experimente</span>
                        <span className="suggestion-card-title">{sugestao.rotulo}</span>
                        <span className="suggestion-card-text">{sugestao.texto}</span>
                      </button>
                    ))}
                  </div>
                  <div className="suggestion-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={sortearAparencias}
                      aria-label="Outras sugestões de aparência"
                    >
                      <IconSparkles aria-hidden="true" />
                      Outras sugestões
                    </button>
                    <span className="sr-only" role="status">
                      {anuncioAparencia}
                    </span>
                  </div>
                </div>
              )}

              {passo.id === 'origem' && (
                <div className="wizard-step-body">
                  <div className="folio-field">
                    <label htmlFor="character-origin">Origem e história</label>
                    <textarea
                      id="character-origin"
                      className={`folio-input folio-textarea ${temErro('origem') ? 'has-error' : ''}`}
                      value={rascunho.origem}
                      onChange={(event) => atualizarOrigem(event.target.value)}
                      maxLength={LIMITE_HISTORIA}
                      rows={6}
                      placeholder="Ex.: De onde você vem antes de cruzar a porta da taberna."
                      autoComplete="off"
                      aria-invalid={temErro('origem') ? true : undefined}
                      aria-describedby={descritoPor('origem', 'hint-origem')}
                    />
                    <div className="field-meta">
                      <p className="field-hint" id="hint-origem">
                        Você pode manter o padrão ou escrever até 600 caracteres.
                      </p>
                      <span className="char-counter" aria-hidden="true">
                        {rascunho.origem.length}/{LIMITE_HISTORIA}
                      </span>
                    </div>
                  </div>

                  <section className="creation-ai-panel" aria-label="Assistência de IA para história">
                    <div className="creation-ai-head">
                      <p className="creation-ai-kicker">
                        <IconSparkles aria-hidden="true" />
                        <span>Assistência de IA (opcional)</span>
                      </p>
                      <p className="creation-ai-copy">
                        Escreva sua ideia no campo acima e peça uma história de fantasia. A IA propõe uma
                        versão e você decide se quer aplicá-la.
                      </p>
                    </div>
                    {iaDisponivel ? (
                      rascunho.origem.trim().length >= 2 ? (
                        <div className="creation-ai-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void interpretarHistoriaIA()}
                            disabled={iaHistoria.carregando}
                            aria-busy={iaHistoria.carregando ? true : undefined}
                          >
                            <IconSparkles aria-hidden="true" />
                            {iaHistoria.carregando
                              ? 'Interpretando história…'
                              : 'Interpretar história com IA'}
                          </button>
                        </div>
                      ) : (
                        <p className="creation-ai-note">
                          Escreva ao menos duas letras no campo de história para habilitar a interpretação.
                        </p>
                      )
                    ) : (
                      <AIDisponibilidadeInfo
                        aiConfig={aiConfig}
                        isOnline={isOnline}
                        onOpenSettings={onOpenSettings}
                      />
                    )}
                    {iaHistoria.erro && <AIErro erro={iaHistoria.erro} />}
                    {iaHistoria.proposta !== null && (
                      <div
                        className="creation-ai-proposal"
                        role="region"
                        aria-label="Proposta de história da IA"
                      >
                        <p className="creation-ai-proposal-kicker">
                          Proposta da IA — confira antes de aplicar
                        </p>
                        <p className="creation-ai-proposal-text">{iaHistoria.proposta}</p>
                        <div className="creation-ai-proposal-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={aplicarHistoriaIA}
                          >
                            Aplicar à história
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={limparAssistenciaHistoria}
                          >
                            Descartar
                          </button>
                        </div>
                      </div>
                    )}
                  </section>

                  <div className="suggestion-grid" role="group" aria-label="Sugestões de história">
                    {historiasSorteadas.map((sugestao) => (
                      <button
                        key={sugestao.id}
                        type="button"
                        className="suggestion-card"
                        aria-label={`Usar sugestão: ${sugestao.rotulo}`}
                        onClick={() =>
                          atualizarOrigem(preencherSugestaoHistoria(sugestao.texto, rascunho.nome))
                        }
                      >
                        <span className="suggestion-card-kicker">Sugestão</span>
                        <span className="suggestion-card-title">{sugestao.rotulo}</span>
                        <span className="suggestion-card-text">
                          {preencherSugestaoHistoria(sugestao.texto, rascunho.nome)}
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="suggestion-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={sortearHistorias}
                      aria-label="Outras sugestões de história"
                    >
                      <IconSparkles aria-hidden="true" />
                      Outras sugestões
                    </button>
                    <span className="sr-only" role="status">
                      {anuncioHistoria}
                    </span>
                  </div>
                </div>
              )}

              {passo.id === 'companheiro' && (
                <div className="wizard-step-body">
                  <fieldset className="segmented-fieldset">
                    <legend>Companheiro de viagem</legend>
                    <div className="segmented-options segmented-options-wide">
                      <label
                        className={`segmented-option ${rascunho.companheiro === null ? 'is-selected' : ''}`}
                      >
                        <input
                          type="radio"
                          name="companheiro"
                          value="nenhum"
                          checked={rascunho.companheiro === null}
                          onChange={selecionarSemCompanheiro}
                          className="segmented-input"
                        />
                        <span>Nenhum</span>
                      </label>
                      {COMPANHEIRO_TIPOS.map((tipo) => {
                        const selecionado = rascunho.companheiro?.tipo === tipo.id;
                        return (
                          <label
                            key={tipo.id}
                            className={`segmented-option ${selecionado ? 'is-selected' : ''}`}
                          >
                            <input
                              type="radio"
                              name="companheiro"
                              value={tipo.id}
                              checked={selecionado}
                              onChange={() => selecionarTipoCompanheiro(tipo.id)}
                              className="segmented-input"
                            />
                            <span>{tipo.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  {rascunho.companheiro && sugestoesCompanheiro && (
                    <div className="folio-fields folio-fields-single">
                      <div className="folio-field">
                        <label htmlFor="companion-name">Nome do companheiro</label>
                        <input
                          id="companion-name"
                          type="text"
                          className={`folio-input ${temErro('companheiro') ? 'has-error' : ''}`}
                          value={rascunho.companheiro.nome}
                          onChange={(event) => atualizarCompanheiro('nome', event.target.value)}
                          placeholder={sugestoesCompanheiro.placeholderNome}
                          maxLength={40}
                          autoComplete="off"
                          aria-invalid={temErro('companheiro') ? true : undefined}
                          aria-describedby={descritoPor('companheiro', 'hint-companheiro')}
                        />
                      </div>
                      <div className="folio-field">
                        <label htmlFor="companion-description">Descrição do companheiro</label>
                        <textarea
                          id="companion-description"
                          className="folio-input folio-textarea"
                          value={rascunho.companheiro.descricao}
                          onChange={(event) => atualizarCompanheiro('descricao', event.target.value)}
                          placeholder={sugestoesCompanheiro.placeholderDescricao}
                          maxLength={LIMITE_DESCRICAO_COMPANHEIRO}
                          rows={3}
                        />
                        <div className="field-meta">
                          <p className="field-hint" id="hint-companheiro">
                            Opcional. Como ele se parece e por que viaja com você.
                          </p>
                          <span className="char-counter" aria-hidden="true">
                            {rascunho.companheiro.descricao.length}/{LIMITE_DESCRICAO_COMPANHEIRO}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {passo.id === 'classe' && (
                <div className="wizard-step-body">
                  <fieldset className="class-fieldset">
                    <legend className="sr-only">Classe</legend>
                    <div className="class-grid class-grid-detailed">
                      {classes.map((classe) => {
                        const selecionada =
                          !modoPersonalizada && rascunho.classeId === classe.id && !rascunho.classePersonalizada;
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
                              onChange={() => selecionarClasseBase(classe.id)}
                              className="class-input"
                              aria-label={`${classe.nome} — ${classe.papel}`}
                            />
                            <span className="class-option-top">
                              <span className="class-option-name">{classe.nome}</span>
                              <span className="class-option-mark" aria-hidden="true">
                                {selecionada && <IconCheck />}
                              </span>
                            </span>
                            <span className="class-option-role">
                              {classe.papel} · <span className="class-option-draft">draft</span>
                            </span>
                            <span className="class-option-desc">{classe.descricao}</span>
                            <span className="class-option-trait">
                              <span className="class-option-trait-label">FORTE</span>
                              <span>{classe.forte}</span>
                            </span>
                            <span className="class-option-trait class-option-trait-weak">
                              <span className="class-option-trait-label">FRACO</span>
                              <span>{classe.fraco}</span>
                            </span>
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

                  <button
                    type="button"
                    className={`custom-class-toggle ${modoPersonalizada ? 'is-selected' : ''}`}
                    aria-label="Crie a sua"
                    aria-pressed={modoPersonalizada}
                    onClick={ativarClassePersonalizada}
                  >
                    <IconSparkles aria-hidden="true" />
                    <span>
                      <strong>Crie a sua</strong>
                      <span>
                        Descreva uma classe em poucas palavras; o Ruleset mapeia para um pacote provisório.
                      </span>
                    </span>
                  </button>

                  {modoPersonalizada && (
                    <div className="custom-class-panel">
                      <div className="folio-field">
                        <label htmlFor="custom-class-text">Descreva sua classe</label>
                        <textarea
                          id="custom-class-text"
                          className={`folio-input folio-textarea ${temErro('classe') ? 'has-error' : ''}`}
                          value={textoClassePersonalizada}
                          onChange={(event) => {
                            setTextoClassePersonalizada(event.target.value);
                            limparAssistenciaClasse();
                            setErrosPasso([]);
                          }}
                          maxLength={LIMITE_TEXTO_CLASSE_PERSONALIZADA}
                          rows={3}
                          placeholder={EXEMPLOS_CLASSE_PERSONALIZADA[0]}
                          autoComplete="off"
                          aria-invalid={temErro('classe') ? true : undefined}
                          aria-describedby={descritoPor('classe', 'hint-classe-personalizada')}
                        />
                        <div className="field-meta">
                          <p className="field-hint" id="hint-classe-personalizada">
                            Até 200 caracteres. A mecânica vem de um pacote draft existente; a IA não inventa
                            regras.
                          </p>
                          <span className="char-counter" aria-hidden="true">
                            {textoClassePersonalizada.length}/{LIMITE_TEXTO_CLASSE_PERSONALIZADA}
                          </span>
                        </div>
                        <div className="custom-class-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={criarClasse}
                            disabled={iaClasse.carregando}
                            aria-busy={iaClasse.carregando ? true : undefined}
                          >
                            <IconSparkles aria-hidden="true" />
                            {iaClasse.carregando ? 'Criando classe…' : 'Criar classe'}
                          </button>
                        </div>
                        {iaDisponivel ? (
                          <p className="creation-ai-note">
                            A IA interpreta o conceito e propõe nome, descrição, armas e magias iniciais; você
                            confirma antes de aplicar. O pacote mecânico e as perícias continuam vindo do
                            Ruleset.
                          </p>
                        ) : (
                          <AIDisponibilidadeInfo
                            aiConfig={aiConfig}
                            isOnline={isOnline}
                            onOpenSettings={onOpenSettings}
                          />
                        )}
                      </div>

                      {iaClasse.erro && (
                        <div className="custom-class-fallback">
                          <AIErro erro={iaClasse.erro} />
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => gerarClasse(false)}
                          >
                            Gerar classe sem IA
                          </button>
                        </div>
                      )}

                      {propostaClasseIA && (
                        <section
                          className="custom-class-result creation-ai-proposal"
                          role="region"
                          aria-label="Proposta de classe da IA"
                        >
                          <div className="custom-class-result-head">
                            <div>
                              <p className="custom-class-kicker">
                                Proposta da IA — confira antes de aplicar
                              </p>
                              <h3>{propostaClasseIA.nome}</h3>
                              <p className="custom-class-base">
                                Base mecânica: {pacotePropostaClasse?.nome ?? propostaClasseIA.pacoteId}{' '}
                                (draft)
                              </p>
                            </div>
                          </div>
                          <p className="custom-class-desc">{propostaClasseIA.descricao}</p>
                          <dl className="custom-class-traits">
                            <div>
                              <dt>FORTE</dt>
                              <dd>{propostaClasseIA.forte}</dd>
                            </div>
                            <div>
                              <dt>FRACO</dt>
                              <dd>{propostaClasseIA.fraco}</dd>
                            </div>
                          </dl>
                          <KitClasse
                            armas={propostaClasseIA.armasIniciais}
                            magias={propostaClasseIA.magiasIniciais}
                          />
                          <div className="creation-ai-proposal-actions">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={aplicarClasseIA}
                            >
                              Aplicar proposta
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={limparAssistenciaClasse}
                            >
                              Descartar
                            </button>
                          </div>
                        </section>
                      )}

                      {classePersonalizada && classeSelecionada && (
                        <section
                          className="custom-class-result"
                          role="region"
                          aria-label="Classe personalizada gerada"
                        >
                          <div className="custom-class-result-head">
                            <div>
                              <p className="custom-class-kicker">Classe personalizada</p>
                              <h3>{classePersonalizada.nome}</h3>
                              <p className="custom-class-base">
                                Base mecânica: {classeSelecionada.nome} (draft)
                              </p>
                            </div>
                            {classeGeradaLocalmente && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => gerarClasse(true)}
                              >
                                Gerar de novo
                              </button>
                            )}
                          </div>
                          <p className="custom-class-desc">{classePersonalizada.descricao}</p>
                          <dl className="custom-class-traits">
                            <div>
                              <dt>FORTE</dt>
                              <dd>{classePersonalizada.forte}</dd>
                            </div>
                            <div>
                              <dt>FRACO</dt>
                              <dd>{classePersonalizada.fraco}</dd>
                            </div>
                          </dl>
                          <KitClasse
                            armas={classePersonalizada.armasIniciais}
                            magias={classePersonalizada.magiasIniciais}
                          />
                        </section>
                      )}
                    </div>
                  )}

                  {exibirPacote && classeSelecionada && (
                    <>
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
                            Pacote provisório de nível 1 (draft). As habilidades de classe ainda são descritivas
                            e não têm efeito mecânico nesta versão.
                          </span>
                        </p>
                      </div>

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
                    </>
                  )}

                  <div className="skills-section">
                    <h3 className="package-title">Perícias de nível 1</h3>
                    {exibirPacote && classeSelecionada ? (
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
                    ) : (
                      <p className="section-empty">
                        <IconInfo aria-hidden="true" />
                        <span>
                          {modoPersonalizada
                            ? 'Gere sua classe personalizada para ver as perícias obrigatórias e as opções.'
                            : 'Escolha uma classe acima para ver as perícias obrigatórias e as opções.'}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              )}

              {passo.id === 'revisao' && (
                <div className="wizard-step-body">
                  <dl className="review-summary">
                    <div className="review-item">
                      <dt>Nome</dt>
                      <dd>{rascunho.nome.trim() || '—'}</dd>
                    </div>
                    <div className="review-item">
                      <dt>Gênero</dt>
                      <dd>{rotuloGenero(rascunho.genero)}</dd>
                    </div>
                    <div className="review-item review-item-wide">
                      <dt>Aparência</dt>
                      <dd>{rascunho.aparencia.trim() || 'Não informada'}</dd>
                    </div>
                    <div className="review-item review-item-wide">
                      <dt>História</dt>
                      <dd>{rascunho.origem.trim()}</dd>
                    </div>
                    <div className="review-item review-item-wide">
                      <dt>Companheiro</dt>
                      <dd>{rotuloCompanheiro(rascunho.companheiro)}</dd>
                    </div>
                    <div className="review-item review-item-wide">
                      <dt>Classe</dt>
                      <dd className="review-class">
                        {classePersonalizada && classeSelecionada ? (
                          <>
                            <strong>{classePersonalizada.nome}</strong>{' '}
                            <span className="soft-tag soft-tag-brass">Classe personalizada</span>
                            <span className="review-class-base">
                              Base mecânica: {classeSelecionada.nome} (draft)
                            </span>
                          </>
                        ) : classeSelecionada ? (
                          <>
                            <strong>{classeSelecionada.nome}</strong>
                            <span className="review-class-base">{classeSelecionada.papel} · pacote draft</span>
                          </>
                        ) : (
                          '—'
                        )}
                      </dd>
                    </div>
                    <div className="review-item review-item-wide">
                      <dt>Perícias treinadas</dt>
                      <dd>{treinadasRotulos.length > 0 ? treinadasRotulos.join(', ') : '—'}</dd>
                    </div>
                  </dl>

                  <section className="review-attributes" aria-labelledby="review-attrs-title">
                    <div className="review-attributes-head">
                      <div>
                        <h3 id="review-attrs-title">Atributos</h3>
                        <p className="review-attributes-mode">
                          {ajusteManualAtributos ? 'Ajuste manual ativo' : 'Distribuição automática'}
                        </p>
                      </div>
                      {ajusteManualAtributos && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={restaurarDistribuicaoAutomatica}
                        >
                          Restaurar automática
                        </button>
                      )}
                    </div>
                    <p className="array-note">
                      Array padrão: <strong>15, 14, 13, 12, 10, 8</strong>. O atributo-chave recebe 15; o
                      contexto da sua história ajuda a ordenar os demais. Use <strong>−</strong> ou{' '}
                      <strong>+</strong> para trocar um valor com o vizinho imediatamente acima ou abaixo no
                      array.
                    </p>
                    <div className="attribute-grid">
                      {ATRIBUTOS.map((atributo) => {
                        const valor = rascunho.atributos[atributo.id];
                        const modificador = modificadores[atributo.id];
                        const ehChave = classeSelecionada?.mecanica.atributoChave === atributo.id;
                        const indice = valor === null ? -1 : ARRAY_PADRAO_ATRIBUTOS.indexOf(valor as (typeof ARRAY_PADRAO_ATRIBUTOS)[number]);
                        const podeAumentar = indice > 0;
                        const podeDiminuir = indice >= 0 && indice < ARRAY_PADRAO_ATRIBUTOS.length - 1;
                        return (
                          <div className={`attribute-row ${ehChave ? 'is-key' : ''}`} key={atributo.id}>
                            <span className="attribute-label">
                              <span className="attribute-name">{atributo.label}</span>
                              <span className="attribute-short" aria-hidden="true">
                                {atributo.short}
                              </span>
                            </span>
                            <div className="attribute-control">
                              <button
                                type="button"
                                className="attribute-step"
                                onClick={() => ajustarAtributoManual(atributo.id, 'diminuir')}
                                disabled={!podeDiminuir}
                                aria-label={`Diminuir ${atributo.label}`}
                              >
                                <span aria-hidden="true">−</span>
                              </button>
                              <span className="attribute-value">
                                <span className="sr-only">Valor de {atributo.label}: </span>
                                {valor === null ? '—' : valor}
                              </span>
                              <button
                                type="button"
                                className="attribute-step"
                                onClick={() => ajustarAtributoManual(atributo.id, 'aumentar')}
                                disabled={!podeAumentar}
                                aria-label={`Aumentar ${atributo.label}`}
                              >
                                <span aria-hidden="true">+</span>
                              </button>
                              <span
                                className={`attribute-mod ${
                                  modificador === null ? 'is-empty' : modificador < 0 ? 'is-negative' : ''
                                }`}
                              >
                                <span className="sr-only">
                                  {modificador === null
                                    ? 'Modificador a definir: '
                                    : 'Modificador: '}
                                </span>
                                {modificador === null ? '—' : formatarModificador(modificador)}
                              </span>
                            </div>
                            {ehChave && <span className="attribute-key">atributo-chave</span>}
                          </div>
                        );
                      })}
                    </div>
                    <span className="sr-only" role="status">
                      {anuncioAtributos}
                    </span>
                  </section>
                </div>
              )}
            </section>

            {errosPasso.length > 0 && (
              <div
                className="creation-errors"
                id="creation-step-errors"
                role="alert"
                tabIndex={-1}
                ref={errorSummaryRef}
              >
                <p className="creation-errors-title">
                  <IconAlert aria-hidden="true" />
                  <span>Revise antes de continuar</span>
                </p>
                <ul>
                  {errosPasso.map((erro, index) => (
                    <li key={`${erro.campo}-${index}`}>{erro.mensagem}</li>
                  ))}
                </ul>
              </div>
            )}

            <footer className="wizard-nav">
              {passoIndex > 0 ? (
                <button type="button" className="btn btn-ghost wizard-back" onClick={voltar}>
                  Voltar
                </button>
              ) : (
                <span className="wizard-nav-spacer" />
              )}
              <p className="creation-submit-note">
                <IconShieldCheck aria-hidden="true" />
                <span>
                  O Ruleset calcula PV, Defesa, Iniciativa e perícias. Nada é enviado a nenhum servidor nesta
                  etapa.
                </span>
              </p>
              {passo.id === 'revisao' ? (
                <button type="submit" className="btn btn-primary creation-start">
                  <IconD20 aria-hidden="true" />
                  Iniciar aventura
                </button>
              ) : (
                <button type="submit" className="btn btn-primary creation-start">
                  Continuar
                </button>
              )}
            </footer>
          </form>

          <aside className="folio-preview" aria-label="Prévia da ficha">
            <div className="folio-preview-head">
              <p className="folio-preview-kicker">Prévia ao vivo</p>
              <div className="folio-identity">
                <span className="character-monogram" aria-hidden="true">
                  {primeiroNome(rascunho.nome)}
                </span>
                <div className="folio-identity-copy">
                  <h2 className="folio-name">{nomeExibido}</h2>
                  <p className="folio-role">{nomeClasseExibido}</p>
                  {classePersonalizada && classeSelecionada && (
                    <p className="folio-role-note">Classe personalizada (base {classeSelecionada.nome})</p>
                  )}
                  <p className="folio-origin">{origemExibida}</p>
                  {rascunho.companheiro && rascunho.companheiro.nome.trim().length > 0 && (
                    <p className="folio-origin">Companheiro: {rascunho.companheiro.nome.trim()}</p>
                  )}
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
                    <li key={pericia.id} className={`folio-skill ${treinada ? 'is-trained' : ''}`}>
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
                Esta é só uma prévia da ficha. Ao iniciar a aventura, a campanha passa a ser salva
                automaticamente neste navegador; recarregar durante a criação reinicia o formulário.
              </span>
            </p>
          </aside>
        </div>
      </div>
    </main>
  );
}
