import type { WorldBundle } from '../content/schema';
import { normalizarChaveTexto } from './rules/catalog';
import type { CampaignState } from './schema';

/** Orçamento documentado e testado do contexto enviado ao Mestre. */
export const LIMITES_CONTEXTO = {
  historicoEntradas: 6,
  historicoCaracteresEntrada: 420,
  historicoCaracteresTotal: 1400,
  loreMaximo: 3,
  minimoTermosParaLore: 2,
  minimoTermosParaSegredo: 2,
} as const;

export type AutorHistorico = 'jogador' | 'mestre' | 'sistema';

export interface EntradaHistorico {
  autor: AutorHistorico;
  texto: string;
}

export interface ContextoMundo {
  id: string;
  titulo: string;
  sinopse: string;
  idioma: string;
  genero: string;
  diretrizes: string;
  limites: string[];
}

export interface ContextoLocal {
  id: string;
  nome: string;
  descricao: string;
  conexoes: Array<{ id: string; nome: string }>;
}

export interface ContextoNpc {
  id: string;
  nome: string;
  papel: string;
  descricao: string;
  maneira: string;
  objetivo: string;
  segredo?: string;
}

export interface ContextoMissao {
  id: string;
  titulo: string;
  resumo: string;
  estagioId: string | null;
  estagioTitulo: string | null;
  estagioObjetivo: string | null;
}

export interface ContextoLore {
  id: string;
  titulo: string;
  texto: string;
}

export interface ContextoSelecionado {
  mundo: ContextoMundo;
  local: ContextoLocal | null;
  npcsPresentes: ContextoNpc[];
  missao: ContextoMissao | null;
  abertura: string[];
  lore: ContextoLore[];
  resumoEstado: string;
  historico: EntradaHistorico[];
}

export interface SelecionarContextoInput {
  bundle: WorldBundle;
  estado: CampaignState;
  resumoEstado: string;
  action: string;
  history?: readonly EntradaHistorico[];
}

const PALAVRAS_VAZIAS = new Set(
  [
    'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na',
    'nos', 'nas', 'por', 'pelo', 'pela', 'pelos', 'pelas', 'para', 'com', 'sem', 'sobre', 'entre', 'ate',
    'que', 'quem', 'qual', 'quais', 'quando', 'onde', 'como', 'porque', 'se', 'nao', 'sim', 'e', 'ou',
    'mas', 'porem', 'entao', 'tambem', 'ja', 'so', 'muito', 'mais', 'menos', 'meu', 'minha', 'meus',
    'minhas', 'seu', 'sua', 'seus', 'suas', 'nosso', 'nossa', 'este', 'esta', 'estes', 'estas', 'esse',
    'essa', 'esses', 'essas', 'isso', 'isto', 'aquele', 'aquela', 'ele', 'ela', 'eles', 'elas', 'eu',
    'voce', 'voces', 'me', 'te', 'lhe', 'ao', 'aos', 'num', 'numa', 'dum', 'duma', 'ser', 'estar', 'sou',
    'somos', 'sao', 'era', 'foi', 'foram', 'seja', 'ter', 'tenho', 'tem', 'temos', 'tinha', 'havia',
    'faco', 'faz', 'fazer', 'fez', 'vou', 'vai', 'vamos', 'ir', 'indo', 'ver', 'vejo', 'olho', 'olhar',
    'olhando', 'pergunto', 'perguntar', 'pergunta', 'digo', 'dizer', 'falo', 'falar', 'fala', 'respondo',
    'responder', 'tento', 'tentar', 'quero', 'querer', 'posso', 'poder', 'sei', 'saber', 'acho', 'achar',
    'pego', 'pegar', 'deixo', 'deixar', 'espero', 'esperar', 'chamo', 'chamar', 'volto', 'voltar', 'sigo',
    'seguir', 'abro', 'abrir', 'fecho', 'fechar', 'uso', 'usar', 'levo', 'levar', 'trago', 'trazer', 'antes',
    'depois', 'agora', 'aqui', 'ali', 'la', 'certo', 'coisa', 'algo', 'alguem', 'ninguem', 'tudo', 'nada',
    'cada', 'outro', 'outra', 'outros', 'outras', 'mesmo', 'mesma', 'apenas', 'ainda', 'sempre', 'nunca',
    'talvez', 'bem', 'mal', 'desse', 'dessa', 'disso', 'dele', 'dela', 'deles', 'delas', 'esta', 'estou',
    'pouco', 'pouca', 'grande', 'pequeno', 'pequena', 'novo', 'nova', 'velho', 'velha', 'baixo', 'alto',
  ].map((palavra) => normalizarChaveTexto(palavra)),
);

/** Quebra um texto em termos normalizados, sem acento, sem palavras vazias. */
export function termosRelevantes(texto: string): string[] {
  return normalizarChaveTexto(texto)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 4 && !PALAVRAS_VAZIAS.has(token));
}

function selecionarHistorico(history: readonly EntradaHistorico[]): EntradaHistorico[] {
  const selecionadas: EntradaHistorico[] = [];
  let total = 0;

  for (let indice = history.length - 1; indice >= 0; indice -= 1) {
    if (selecionadas.length >= LIMITES_CONTEXTO.historicoEntradas) {
      break;
    }
    const entrada = history[indice];
    if (!entrada) {
      continue;
    }
    const texto = entrada.texto.replace(/\s+/g, ' ').trim();
    if (!texto) {
      continue;
    }
    const limite = LIMITES_CONTEXTO.historicoCaracteresEntrada;
    const cortado =
      texto.length > limite ? `${texto.slice(0, Math.max(1, limite - 1)).trimEnd()}…` : texto;
    if (total + cortado.length > LIMITES_CONTEXTO.historicoCaracteresTotal) {
      break;
    }
    selecionadas.push({ autor: entrada.autor, texto: cortado });
    total += cortado.length;
  }

  return selecionadas.reverse();
}

export function selecionarContexto(input: SelecionarContextoInput): ContextoSelecionado {
  const { bundle, estado, resumoEstado, action } = input;
  const { mundo, aventuras } = bundle;
  const history = input.history ?? [];

  const textoMencao = [action, ...history.map((entrada) => entrada.texto)].join(' ');
  const termosMencao = termosRelevantes(textoMencao);
  const conjuntoMencao = new Set(termosMencao);

  const localDef = mundo.locais.find((local) => local.id === estado.localAtualId) ?? null;
  const local: ContextoLocal | null = localDef
    ? {
        id: localDef.id,
        nome: localDef.nome,
        descricao: localDef.descricao,
        conexoes: localDef.conexoes
          .map((id) => mundo.locais.find((candidato) => candidato.id === id))
          .filter((candidato): candidato is NonNullable<typeof candidato> => Boolean(candidato))
          .map((candidato) => ({ id: candidato.id, nome: candidato.nome })),
      }
    : null;

  const idsPresentes: string[] = [];
  for (const npcId of localDef?.npcsPresentes ?? []) {
    if (!idsPresentes.includes(npcId)) {
      idsPresentes.push(npcId);
    }
  }
  for (const npc of mundo.npcs) {
    if (idsPresentes.includes(npc.id)) {
      continue;
    }
    const termosNome = termosRelevantes(npc.nome);
    if (termosNome.some((termo) => conjuntoMencao.has(termo))) {
      idsPresentes.push(npc.id);
    }
  }

  const npcsPresentes: ContextoNpc[] = [];
  for (const npcId of idsPresentes) {
    const npc = mundo.npcs.find((candidato) => candidato.id === npcId);
    if (!npc) {
      continue;
    }
    const termosSegredo = new Set(termosRelevantes(npc.segredo));
    const sobreposicao = [...termosSegredo].filter((termo) => conjuntoMencao.has(termo)).length;
    const base: ContextoNpc = {
      id: npc.id,
      nome: npc.nome,
      papel: npc.papel,
      descricao: npc.descricao,
      maneira: npc.maneira,
      objetivo: npc.objetivo,
    };
    if (sobreposicao >= LIMITES_CONTEXTO.minimoTermosParaSegredo) {
      base.segredo = npc.segredo;
    }
    npcsPresentes.push(base);
  }

  const aventura = aventuras.find((item) => item.mundoId === mundo.manifesto.id) ?? aventuras[0];
  const progressoAtivo = estado.missoes.find((missao) => !missao.concluida) ?? null;
  let missao: ContextoMissao | null = null;
  if (progressoAtivo) {
    const definicao = aventura?.missoes.find((candidata) => candidata.id === progressoAtivo.id);
    if (definicao) {
      const estagio =
        definicao.estagios.find((candidato) => candidato.id === progressoAtivo.estagioAtualId) ??
        definicao.estagios[0] ??
        null;
      missao = {
        id: definicao.id,
        titulo: definicao.titulo,
        resumo: definicao.resumo,
        estagioId: estagio?.id ?? progressoAtivo.estagioAtualId,
        estagioTitulo: estagio?.titulo ?? null,
        estagioObjetivo: estagio?.objetivo ?? null,
      };
    }
  }

  const lore = mundo.lore
    .map((entrada, ordem) => {
      const termosTitulo = termosRelevantes(entrada.titulo);
      const termosTexto = termosRelevantes(entrada.texto);
      let pontos = 0;
      for (const termo of new Set(termosTitulo)) {
        if (conjuntoMencao.has(termo)) {
          pontos += 2;
        }
      }
      for (const termo of new Set(termosTexto)) {
        if (conjuntoMencao.has(termo) && !termosTitulo.includes(termo)) {
          pontos += 1;
        }
      }
      return { entrada, ordem, pontos };
    })
    .filter((item) => item.pontos >= LIMITES_CONTEXTO.minimoTermosParaLore)
    .sort((a, b) => b.pontos - a.pontos || a.ordem - b.ordem)
    .slice(0, LIMITES_CONTEXTO.loreMaximo)
    .map((item) => ({
      id: item.entrada.id,
      titulo: item.entrada.titulo,
      texto: item.entrada.texto,
    }));

  return {
    mundo: {
      id: mundo.manifesto.id,
      titulo: mundo.manifesto.titulo,
      sinopse: mundo.manifesto.sinopse,
      idioma: mundo.manifesto.idioma,
      genero: mundo.manifesto.tom.genero,
      diretrizes: mundo.manifesto.tom.diretrizes,
      limites: [...mundo.manifesto.tom.limites],
    },
    local,
    npcsPresentes,
    missao,
    abertura: aventura ? [...aventura.abertura] : [],
    lore,
    resumoEstado,
    historico: selecionarHistorico(history),
  };
}
