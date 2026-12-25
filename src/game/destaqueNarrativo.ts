import type { WorldBundle } from '../content/schema';
import type { CharacterSheet } from './character';
import { normalizarChaveTexto } from './rules/catalog';

/**
 * Destaque narrativo 100% local e determinístico (Fase 1B.3).
 *
 * A IA nunca marca entidades; este módulo só reconhece nomes canônicos do
 * pacote de mundo e da ficha dentro da prosa do Mestre, preservando o texto
 * original. O resultado é apenas de apresentação: não altera turnos nem saves.
 */
export type CategoriaDestaque = 'jogador' | 'pessoa' | 'lugar' | 'item' | 'faccao' | 'saber';

export interface CategoriaDestaqueInfo {
  id: CategoriaDestaque;
  rotulo: string;
  descricao: string;
}

export const CATEGORIAS_DESTAQUE: readonly CategoriaDestaqueInfo[] = [
  { id: 'jogador', rotulo: 'Jogador', descricao: 'Seu personagem' },
  { id: 'pessoa', rotulo: 'Pessoa', descricao: 'NPCs e companheiros' },
  { id: 'lugar', rotulo: 'Lugar', descricao: 'Locais do mundo' },
  { id: 'item', rotulo: 'Item', descricao: 'Itens e objetos' },
  { id: 'faccao', rotulo: 'Facção', descricao: 'Grupos e casas' },
  { id: 'saber', rotulo: 'Saber', descricao: 'Lore e fatos canônicos' },
];

/** Desempate quando dois nomes do mesmo tamanho se sobrepõem. */
const PRIORIDADE_CATEGORIA: Record<CategoriaDestaque, number> = {
  jogador: 0,
  pessoa: 1,
  lugar: 2,
  faccao: 3,
  item: 4,
  saber: 5,
};

export interface EntradaDestaque {
  readonly alias: string;
  readonly categoria: CategoriaDestaque;
  readonly prioridade: number;
}

export interface LexicoDestaque {
  readonly entradas: readonly EntradaDestaque[];
}

export interface FontesLexicoDestaque {
  bundle: WorldBundle;
  personagem?: Pick<CharacterSheet, 'nome' | 'companheiro'> | null;
}

export interface SegmentoDestaque {
  texto: string;
  categoria: CategoriaDestaque | null;
}

function contarPalavras(texto: string): number {
  return texto.trim().split(/\s+/).filter(Boolean).length;
}

function removerArtigoInicial(texto: string): string {
  return texto.replace(/^(umas|uma|uns|um|as|os|a|o)\s+/i, '').trim();
}

function adicionarAlias(
  aliases: Map<string, EntradaDestaque>,
  bruto: string,
  categoria: CategoriaDestaque,
) {
  const alias = normalizarChaveTexto(bruto);
  if (!alias) {
    return;
  }
  const prioridade = PRIORIDADE_CATEGORIA[categoria];
  const existente = aliases.get(alias);
  if (!existente || prioridade < existente.prioridade) {
    aliases.set(alias, { alias, categoria, prioridade });
  }
}

/**
 * Aliases conservadores:
 * - pessoas (jogador, NPCs, companheiro): nome completo e primeiro nome com 4+ letras;
 * - lugares, itens, facções e saber: só nomes com 2+ palavras, com e sem artigo inicial.
 */
function adicionarNome(
  aliases: Map<string, EntradaDestaque>,
  nome: string | null | undefined,
  categoria: CategoriaDestaque,
) {
  const base = (nome ?? '').trim().replace(/\s+/g, ' ');
  if (!base) {
    return;
  }

  const pessoa = categoria === 'jogador' || categoria === 'pessoa';
  if (pessoa) {
    const normalizado = normalizarChaveTexto(base);
    if (normalizado.length >= 2) {
      adicionarAlias(aliases, base, categoria);
    }
    const primeiro = base.split(/\s+/)[0] ?? '';
    const primeiroNormalizado = normalizarChaveTexto(primeiro);
    if (primeiroNormalizado.length >= 4 && primeiroNormalizado !== normalizado) {
      adicionarAlias(aliases, primeiro, categoria);
    }
    return;
  }

  if (contarPalavras(base) >= 2) {
    adicionarAlias(aliases, base, categoria);
  }
  const semArtigo = removerArtigoInicial(base);
  if (semArtigo !== base && contarPalavras(semArtigo) >= 2) {
    adicionarAlias(aliases, semArtigo, categoria);
  }
}

export function criarLexicoDestaque({ bundle, personagem }: FontesLexicoDestaque): LexicoDestaque {
  const aliases = new Map<string, EntradaDestaque>();
  const { mundo } = bundle;
  const expansoes = bundle.expansoes ?? [];

  adicionarNome(aliases, personagem?.nome, 'jogador');
  adicionarNome(aliases, personagem?.companheiro?.nome, 'pessoa');

  for (const npc of mundo.npcs) {
    adicionarNome(aliases, npc.nome, 'pessoa');
  }
  for (const expansion of expansoes) {
    for (const npc of expansion.adiciona.npcs) {
      adicionarNome(aliases, npc.nome, 'pessoa');
    }
  }

  for (const local of mundo.locais) {
    adicionarNome(aliases, local.nome, 'lugar');
  }
  for (const expansion of expansoes) {
    for (const local of expansion.adiciona.locais) {
      adicionarNome(aliases, local.nome, 'lugar');
    }
  }

  for (const faccao of mundo.faccoes) {
    adicionarNome(aliases, faccao.nome, 'faccao');
  }

  for (const item of mundo.itens) {
    adicionarNome(aliases, item.nome, 'item');
  }
  for (const expansion of expansoes) {
    for (const item of expansion.adiciona.itens) {
      adicionarNome(aliases, item.nome, 'item');
    }
  }

  for (const lore of mundo.lore) {
    adicionarNome(aliases, lore.titulo, 'saber');
  }

  const entradas = [...aliases.values()].sort(
    (a, b) => b.alias.length - a.alias.length || a.prioridade - b.prioridade,
  );
  return { entradas };
}

interface MapaNormalizado {
  normalizado: string;
  inicio: number[];
  fim: number[];
}

/** Normaliza sem acento/caixa mantendo o mapa de índices para o texto original. */
function normalizarComMapa(texto: string): MapaNormalizado {
  let normalizado = '';
  const inicio: number[] = [];
  const fim: number[] = [];
  let espacoAnterior = false;

  for (let indice = 0; indice < texto.length; ) {
    const codePoint = texto.codePointAt(indice);
    if (codePoint === undefined) {
      break;
    }
    const caractere = String.fromCodePoint(codePoint);
    const tamanho = caractere.length;
    const decomposto = caractere
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    for (const unidade of decomposto) {
      if (/\s/.test(unidade)) {
        if (normalizado.length === 0 || espacoAnterior) {
          continue;
        }
        normalizado += ' ';
        inicio.push(indice);
        fim.push(indice + tamanho);
        espacoAnterior = true;
        continue;
      }
      for (let parte = 0; parte < unidade.length; parte += 1) {
        normalizado += unidade[parte];
        inicio.push(indice);
        fim.push(indice + tamanho);
      }
      espacoAnterior = false;
    }
    indice += tamanho;
  }

  return { normalizado, inicio, fim };
}

function caractereDePalavra(caractere: string | undefined): boolean {
  return caractere !== undefined && /[a-z0-9]/.test(caractere);
}

interface Candidato {
  inicio: number;
  fim: number;
  categoria: CategoriaDestaque;
  prioridade: number;
  comprimento: number;
}

function encontrarCandidatos(
  normalizado: string,
  entradas: readonly EntradaDestaque[],
): Candidato[] {
  const candidatos: Candidato[] = [];
  for (const entrada of entradas) {
    const { alias } = entrada;
    if (!alias || alias.length > normalizado.length) {
      continue;
    }
    let desde = 0;
    while (desde <= normalizado.length - alias.length) {
      const posicao = normalizado.indexOf(alias, desde);
      if (posicao < 0) {
        break;
      }
      const fim = posicao + alias.length;
      if (!caractereDePalavra(normalizado[posicao - 1]) && !caractereDePalavra(normalizado[fim])) {
        candidatos.push({
          inicio: posicao,
          fim,
          categoria: entrada.categoria,
          prioridade: entrada.prioridade,
          comprimento: alias.length,
        });
      }
      desde = posicao + 1;
    }
  }
  return candidatos;
}

/**
 * Segmenta a prosa em texto simples e entidades conhecidas. Não interpreta
 * marcação (markdown/HTML) e não altera o texto recebido.
 */
export function destacarNarracao(texto: string, lexico: LexicoDestaque): SegmentoDestaque[] {
  if (!texto) {
    return [];
  }
  if (lexico.entradas.length === 0) {
    return [{ texto, categoria: null }];
  }

  const mapa = normalizarComMapa(texto);
  const candidatos = encontrarCandidatos(mapa.normalizado, lexico.entradas);
  if (candidatos.length === 0) {
    return [{ texto, categoria: null }];
  }

  candidatos.sort(
    (a, b) =>
      b.comprimento - a.comprimento ||
      a.prioridade - b.prioridade ||
      a.inicio - b.inicio,
  );

  const escolhidos: Candidato[] = [];
  for (const candidato of candidatos) {
    const sobrepoe = escolhidos.some(
      (escolhido) => candidato.inicio < escolhido.fim && candidato.fim > escolhido.inicio,
    );
    if (!sobrepoe) {
      escolhidos.push(candidato);
    }
  }
  escolhidos.sort((a, b) => a.inicio - b.inicio);

  const segmentos: SegmentoDestaque[] = [];
  let cursor = 0;
  for (const escolhido of escolhidos) {
    const inicioOriginal = mapa.inicio[escolhido.inicio];
    const fimOriginal = mapa.fim[escolhido.fim - 1];
    if (inicioOriginal === undefined || fimOriginal === undefined) {
      continue;
    }
    if (inicioOriginal > cursor) {
      segmentos.push({ texto: texto.slice(cursor, inicioOriginal), categoria: null });
    }
    segmentos.push({
      texto: texto.slice(inicioOriginal, fimOriginal),
      categoria: escolhido.categoria,
    });
    cursor = fimOriginal;
  }
  if (cursor < texto.length) {
    segmentos.push({ texto: texto.slice(cursor), categoria: null });
  }
  return segmentos;
}
