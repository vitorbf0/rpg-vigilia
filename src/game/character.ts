import { z } from 'zod';
import { contentIdSchema, type ClassOption, type WorldPack } from '../content/schema';
import { PERICIA_IDS, ATRIBUTO_IDS, attributeIdSchema, skillIdSchema, type AttributeId, type SkillId } from './rules/types';
import { modificadorAtributo } from './rules/catalog';

/** Array padrão de atributos (Q-003), distribuído automaticamente ou à mão na criação. */
export const ARRAY_PADRAO_ATRIBUTOS = [15, 14, 13, 12, 10, 8] as const;
export const PERICIAS_TREINADAS_NO_NIVEL_1 = 4;
export const LIMITE_APARENCIA = 250;
/** O campo `origem` guarda a história do personagem (Q-015); limite ampliado na 1A.1. */
export const LIMITE_HISTORIA = 600;
export const LIMITE_DESCRICAO_COMPANHEIRO = 250;
export const LIMITE_TEXTO_CLASSE_PERSONALIZADA = 200;
/** Limite de cada arma ou magia inicial narrativa da classe personalizada. */
export const LIMITE_ITEM_NARRATIVO_CLASSE = 60;
export const MAX_ITENS_NARRATIVOS_CLASSE = 4;

export const generoPersonagemSchema = z.enum(['homem', 'mulher', 'nao_informar']);
export type GeneroPersonagem = z.infer<typeof generoPersonagemSchema>;

export const GENEROS_PERSONAGEM: readonly { id: GeneroPersonagem; label: string }[] = [
  { id: 'homem', label: 'Homem' },
  { id: 'mulher', label: 'Mulher' },
  { id: 'nao_informar', label: 'Não informar' },
];

export const companionTypeSchema = z.enum(['pessoa', 'animal']);
export type CompanionType = z.infer<typeof companionTypeSchema>;

export const COMPANHEIRO_TIPOS: readonly { id: CompanionType; label: string }[] = [
  { id: 'pessoa', label: 'Pessoa' },
  { id: 'animal', label: 'Animal' },
];

export const companionSchema = z.object({
  tipo: companionTypeSchema,
  nome: z.string().trim().min(2).max(40),
  descricao: z.string().trim().max(LIMITE_DESCRICAO_COMPANHEIRO).default(''),
});
export type Companion = z.infer<typeof companionSchema>;

export const attributeScoresSchema = z.object({
  for: z.number().int().min(1).max(30),
  des: z.number().int().min(1).max(30),
  con: z.number().int().min(1).max(30),
  int: z.number().int().min(1).max(30),
  sab: z.number().int().min(1).max(30),
  car: z.number().int().min(1).max(30),
});

/** Snapshot mecânico da classe necessário para derivar a ficha sem consultar conteúdo. */
export const characterClassSnapshotSchema = z.object({
  id: contentIdSchema,
  nome: z.string().trim().min(2).max(40),
  /** Verdadeiro quando o jogador criou uma classe narrativa mapeada para este pacote. */
  personalizada: z.boolean().default(false),
  descricao: z.string().trim().min(2).max(240).optional(),
  /** Armas e magias iniciais são narrativas (sem efeito mecânico nesta fase). */
  armasIniciais: z
    .array(z.string().trim().min(2).max(LIMITE_ITEM_NARRATIVO_CLASSE))
    .max(MAX_ITENS_NARRATIVOS_CLASSE)
    .default([]),
  magiasIniciais: z
    .array(z.string().trim().min(2).max(LIMITE_ITEM_NARRATIVO_CLASSE))
    .max(MAX_ITENS_NARRATIVOS_CLASSE)
    .default([]),
  atributoChave: attributeIdSchema,
  pvInicial: z.number().int().min(1).max(100),
  pvPorNivel: z.number().int().min(0).max(50),
  defesaBase: z.number().int().min(1).max(30),
});

export const inventoryItemSchema = z.object({
  id: contentIdSchema.optional(),
  nome: z.string().trim().min(2).max(80),
  quantidade: z.number().int().min(1).max(99).default(1),
  equipado: z.boolean().default(false),
});

export const characterSheetSchema = z
  .object({
    nome: z.string().trim().min(2).max(40),
    genero: generoPersonagemSchema,
    aparencia: z.string().trim().max(LIMITE_APARENCIA).default(''),
    origem: z.string().trim().min(2).max(LIMITE_HISTORIA),
    companheiro: companionSchema.nullable().default(null),
    classe: characterClassSnapshotSchema,
    nivel: z.number().int().min(1).max(20),
    xp: z.number().int().min(0).default(0),
    atributos: attributeScoresSchema,
    periciasTreinadas: z.array(skillIdSchema).length(PERICIAS_TREINADAS_NO_NIVEL_1),
    pvAtual: z.number().int().min(0),
    pvMaximo: z.number().int().min(1),
    defesa: z.number().int().min(1),
    iniciativa: z.number().int(),
    condicoes: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    recursos: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).default({}),
    inventario: z.array(inventoryItemSchema).max(60).default([]),
  })
  .superRefine((ficha, ctx) => {
    if (new Set(ficha.periciasTreinadas).size !== ficha.periciasTreinadas.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['periciasTreinadas'],
        message: 'As perícias treinadas não podem se repetir.',
      });
    }
    if (ficha.pvAtual > ficha.pvMaximo) {
      ctx.addIssue({
        code: 'custom',
        path: ['pvAtual'],
        message: 'Os pontos de vida atuais não podem exceder o máximo.',
      });
    }
  });

export type CharacterSheet = z.infer<typeof characterSheetSchema>;

export interface ClassBaseStats {
  pvInicial: number;
  pvPorNivel: number;
  defesaBase: number;
}

/** Fórmula única de PV máximo: PV inicial + mod(CON) + níveis seguintes × PV por nível. */
export function calcularPvMaximo(classe: ClassBaseStats, nivel: number, modificadorCon: number): number {
  return classe.pvInicial + modificadorCon + Math.max(0, nivel - 1) * classe.pvPorNivel;
}

/** Fórmula única de Defesa: Defesa base da classe + mod(DES). */
export function calcularDefesa(classe: Pick<ClassBaseStats, 'defesaBase'>, modificadorDes: number): number {
  return classe.defesaBase + modificadorDes;
}

export interface CompanheiroRascunho {
  tipo: CompanionType;
  nome: string;
  descricao: string;
}

export interface ClassePersonalizada {
  nome: string;
  descricao: string;
  /** Pacote mecânico `draft` existente que fornece PV, Defesa, atributo-chave e perícias. */
  pacoteId: string;
  forte: string;
  fraco: string;
  /** Armas iniciais narrativas (não entram no inventário nem alteram regras). */
  armasIniciais: string[];
  /** Magias iniciais narrativas (não alteram dados nem regras nesta fase). */
  magiasIniciais: string[];
}

export interface RascunhoPersonagem {
  nome: string;
  genero: GeneroPersonagem | '';
  aparencia: string;
  origem: string;
  companheiro: CompanheiroRascunho | null;
  classeId: string;
  classePersonalizada: ClassePersonalizada | null;
  atributos: Record<AttributeId, number | null>;
  periciasEscolhidas: SkillId[];
}

export type CampoValidacaoCriacao =
  | 'nome'
  | 'genero'
  | 'aparencia'
  | 'origem'
  | 'companheiro'
  | 'classe'
  | 'atributos'
  | 'pericias';

export interface ErroValidacaoCriacao {
  campo: CampoValidacaoCriacao;
  mensagem: string;
}

export function rascunhoVazio(): RascunhoPersonagem {
  return {
    nome: '',
    genero: '',
    aparencia: '',
    origem: 'Vale da Cinza',
    companheiro: null,
    classeId: '',
    classePersonalizada: null,
    atributos: { for: null, des: null, con: null, int: null, sab: null, car: null },
    periciasEscolhidas: [],
  };
}

/** Atalho Q-005 ajustado às regras: Batedor com 4 perícias e PV 21 (não 22). */
export function rascunhoViajante(): RascunhoPersonagem {
  return {
    nome: 'Viajante',
    genero: 'nao_informar',
    aparencia: '',
    origem: 'Vale da Cinza',
    companheiro: null,
    classeId: 'batedor',
    classePersonalizada: null,
    atributos: { for: 10, des: 15, con: 12, int: 13, sab: 14, car: 8 },
    periciasEscolhidas: ['sobrevivencia', 'investigacao'],
  };
}

function atributosFormamArrayPadrao(atributos: RascunhoPersonagem['atributos']): boolean {
  const values = ATRIBUTO_IDS.map((id) => atributos[id]);
  if (values.some((value) => value === null || value === undefined)) {
    return false;
  }
  const ordenados = [...(values as number[])].sort((a, b) => b - a);
  const padrao = [...ARRAY_PADRAO_ATRIBUTOS].sort((a, b) => b - a);
  return ordenados.length === padrao.length && ordenados.every((value, index) => value === padrao[index]);
}

function validarClassePersonalizada(
  personalizada: ClassePersonalizada,
  classeId: string,
  classes: readonly ClassOption[],
): ErroValidacaoCriacao | null {
  const pacote = classes.find((item) => item.id === personalizada.pacoteId);
  if (!pacote || personalizada.pacoteId !== classeId) {
    return { campo: 'classe', mensagem: 'A classe personalizada não corresponde ao pacote escolhido.' };
  }
  const nome = personalizada.nome.trim();
  if (nome.length < 2 || nome.length > 40) {
    return { campo: 'classe', mensagem: 'Informe um nome de 2 a 40 caracteres para a classe personalizada.' };
  }
  const descricao = personalizada.descricao.trim();
  if (descricao.length < 20 || descricao.length > 240) {
    return {
      campo: 'classe',
      mensagem: 'A descrição da classe personalizada deve ter de 20 a 240 caracteres.',
    };
  }
  if (personalizada.forte.trim().length === 0 || personalizada.fraco.trim().length === 0) {
    return { campo: 'classe', mensagem: 'A classe personalizada precisa de um ponto forte e de um limite.' };
  }
  const armas = (personalizada.armasIniciais ?? []).map((item) => item.trim());
  if (armas.length < 1 || armas.length > MAX_ITENS_NARRATIVOS_CLASSE) {
    return {
      campo: 'classe',
      mensagem: `Informe de 1 a ${MAX_ITENS_NARRATIVOS_CLASSE} armas iniciais para a classe personalizada.`,
    };
  }
  if (armas.some((item) => item.length < 2 || item.length > LIMITE_ITEM_NARRATIVO_CLASSE)) {
    return {
      campo: 'classe',
      mensagem: `Cada arma inicial deve ter de 2 a ${LIMITE_ITEM_NARRATIVO_CLASSE} caracteres.`,
    };
  }
  const magias = (personalizada.magiasIniciais ?? []).map((item) => item.trim());
  if (magias.length > MAX_ITENS_NARRATIVOS_CLASSE) {
    return {
      campo: 'classe',
      mensagem: `Informe até ${MAX_ITENS_NARRATIVOS_CLASSE} magias iniciais para a classe personalizada.`,
    };
  }
  if (magias.some((item) => item.length < 2 || item.length > LIMITE_ITEM_NARRATIVO_CLASSE)) {
    return {
      campo: 'classe',
      mensagem: `Cada magia inicial deve ter de 2 a ${LIMITE_ITEM_NARRATIVO_CLASSE} caracteres.`,
    };
  }
  return null;
}

export function validarRascunho(
  rascunho: RascunhoPersonagem,
  classes: readonly ClassOption[],
): ErroValidacaoCriacao[] {
  const erros: ErroValidacaoCriacao[] = [];
  const nome = rascunho.nome.trim();
  if (nome.length < 2 || nome.length > 40) {
    erros.push({ campo: 'nome', mensagem: 'Informe um nome de 2 a 40 caracteres.' });
  }

  if (!GENEROS_PERSONAGEM.some((genero) => genero.id === rascunho.genero)) {
    erros.push({ campo: 'genero', mensagem: 'Escolha uma opção de gênero (ou “Não informar”).' });
  }

  if (rascunho.aparencia.trim().length > LIMITE_APARENCIA) {
    erros.push({ campo: 'aparencia', mensagem: 'A aparência pode ter até 250 caracteres.' });
  }

  const origem = rascunho.origem.trim();
  if (origem.length < 2 || origem.length > LIMITE_HISTORIA) {
    erros.push({ campo: 'origem', mensagem: 'Informe uma origem de 2 a 600 caracteres.' });
  }

  if (rascunho.companheiro) {
    const { tipo, nome: nomeCompanheiro, descricao } = rascunho.companheiro;
    if (!COMPANHEIRO_TIPOS.some((item) => item.id === tipo)) {
      erros.push({ campo: 'companheiro', mensagem: 'Escolha um tipo de companheiro válido.' });
    }
    const nomeLimpo = nomeCompanheiro.trim();
    if (nomeLimpo.length < 2 || nomeLimpo.length > 40) {
      erros.push({ campo: 'companheiro', mensagem: 'Informe o nome do companheiro (2 a 40 caracteres).' });
    }
    if (descricao.trim().length > LIMITE_DESCRICAO_COMPANHEIRO) {
      erros.push({ campo: 'companheiro', mensagem: 'A descrição do companheiro pode ter até 250 caracteres.' });
    }
  }

  if (!atributosFormamArrayPadrao(rascunho.atributos)) {
    erros.push({
      campo: 'atributos',
      mensagem: 'Distribua os seis valores do array padrão (15, 14, 13, 12, 10, 8), sem repetir.',
    });
  }

  const classe = classes.find((item) => item.id === rascunho.classeId);
  if (!classe) {
    erros.push({ campo: 'classe', mensagem: 'Escolha uma classe para continuar.' });
    return erros;
  }

  if (rascunho.classePersonalizada) {
    const erroPersonalizada = validarClassePersonalizada(rascunho.classePersonalizada, rascunho.classeId, classes);
    if (erroPersonalizada) {
      erros.push(erroPersonalizada);
      return erros;
    }
  }

  const { periciasObrigatorias, escolhaPericias } = classe.mecanica;
  const escolhidas = rascunho.periciasEscolhidas;
  const invalida = escolhidas.some(
    (id) => !escolhaPericias.opcoes.includes(id) || periciasObrigatorias.includes(id),
  );
  const repetida = new Set(escolhidas).size !== escolhidas.length;
  if (invalida || repetida || escolhidas.length !== escolhaPericias.quantidade) {
    erros.push({
      campo: 'pericias',
      mensagem: `Escolha ${escolhaPericias.quantidade} perícias diferentes entre as opções de ${classe.nome}.`,
    });
  }

  return erros;
}

/**
 * Constrói a ficha inicial (nível 1) a partir do rascunho validado. Os valores
 * derivados são calculados aqui e conferidos pelo schema antes de retornar.
 */
export function criarFicha(
  rascunho: RascunhoPersonagem,
  mundo: Pick<WorldPack, 'classesBase' | 'itens'>,
): CharacterSheet {
  const erros = validarRascunho(rascunho, mundo.classesBase);
  if (erros.length > 0) {
    throw new Error(erros.map((erro) => erro.mensagem).join(' '));
  }

  const classe = mundo.classesBase.find((item) => item.id === rascunho.classeId);
  if (!classe) {
    throw new Error('Classe não encontrada ao montar a ficha.');
  }

  const personalizada = rascunho.classePersonalizada;
  const atributos = Object.fromEntries(
    ATRIBUTO_IDS.map((id) => [id, rascunho.atributos[id] as number]),
  ) as Record<AttributeId, number>;

  const treinadas = new Set<SkillId>([
    ...classe.mecanica.periciasObrigatorias,
    ...rascunho.periciasEscolhidas,
  ]);
  const periciasTreinadas = PERICIA_IDS.filter((id) => treinadas.has(id));

  const itensPorId = new Map(mundo.itens.map((item) => [item.id, item]));
  const inventario = classe.mecanica.equipamentoInicial.map((itemId) => {
    const item = itensPorId.get(itemId);
    if (!item) {
      throw new Error(`Item inicial ausente no mundo: ${itemId}.`);
    }
    return { id: item.id, nome: item.nome, quantidade: 1, equipado: false };
  });

  const nivel = 1;
  const pvMaximo = calcularPvMaximo(classe.mecanica, nivel, modificadorAtributo(atributos.con));
  const defesa = calcularDefesa(classe.mecanica, modificadorAtributo(atributos.des));
  const iniciativa = modificadorAtributo(atributos.des);
  const companheiro = rascunho.companheiro
    ? {
        tipo: rascunho.companheiro.tipo,
        nome: rascunho.companheiro.nome.trim(),
        descricao: rascunho.companheiro.descricao.trim(),
      }
    : null;

  return characterSheetSchema.parse({
    nome: rascunho.nome.trim(),
    genero: rascunho.genero,
    aparencia: rascunho.aparencia.trim(),
    origem: rascunho.origem.trim(),
    companheiro,
    classe: {
      id: classe.id,
      nome: personalizada ? personalizada.nome.trim() : classe.nome,
      personalizada: Boolean(personalizada),
      descricao: personalizada ? personalizada.descricao.trim() : classe.descricao,
      armasIniciais: personalizada
        ? personalizada.armasIniciais.map((item) => item.trim())
        : [],
      magiasIniciais: personalizada
        ? personalizada.magiasIniciais.map((item) => item.trim())
        : [],
      atributoChave: classe.mecanica.atributoChave,
      pvInicial: classe.mecanica.pvInicial,
      pvPorNivel: classe.mecanica.pvPorNivel,
      defesaBase: classe.mecanica.defesaBase,
    },
    nivel,
    xp: 0,
    atributos,
    periciasTreinadas,
    pvAtual: pvMaximo,
    pvMaximo,
    defesa,
    iniciativa,
    condicoes: [],
    recursos: {},
    inventario,
  });
}

/* -------------------------------------------------------------------------- */
/* Distribuição automática de atributos (Q-015, preserva Q-003)               */
/* -------------------------------------------------------------------------- */

function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function tokenizar(texto: string): string[] {
  return normalizarTexto(texto)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 0);
}

function contarCorrespondencias(tokens: readonly string[], palavras: readonly string[]): number {
  let pontos = 0;
  for (const palavra of palavras) {
    if (tokens.some((token) => token.startsWith(palavra))) {
      pontos += 1;
    }
  }
  return pontos;
}

/**
 * Heurística local e determinística: cada palavra-chave (radical, sem acento)
 * vale um ponto para o atributo; empates seguem a ordem canônica dos atributos.
 */
const PALAVRAS_ATRIBUTO: Record<AttributeId, readonly string[]> = {
  for: ['forca', 'forte', 'fisic', 'muscul', 'lutar', 'luta', 'espada', 'escudo', 'golpe', 'combate', 'guerreir', 'soldad', 'brutal', 'ataque', 'ombro'],
  des: ['agil', 'rapid', 'furtiv', 'escond', 'precis', 'arco', 'arqueir', 'flecha', 'reflex', 'acrobac', 'destreza', 'leve', 'silenci', 'esquiva', 'ladin', 'batedor', 'correr', 'equilibrio', 'rastr'],
  con: ['resist', 'vigor', 'saude', 'robust', 'duro', 'incans', 'folego', 'constitu', 'invern', 'frio', 'aguent', 'sobreviv', 'imune', 'cicatriz'],
  int: ['estud', 'livro', 'conhec', 'magia', 'magic', 'arcan', 'investig', 'memoria', 'astut', 'estrateg', 'runa', 'logica', 'cienc', 'curios', 'escola', 'alquim'],
  sab: ['perceb', 'atent', 'intuic', 'instint', 'natureza', 'olhar', 'calma', 'vigia', 'sabedoria', 'orar', 'reza', 'templo', 'escuta', 'observ', 'cautel', 'sensat'],
  car: ['persuas', 'convers', 'carisma', 'lider', 'encant', 'engana', 'mentir', 'negoci', 'inspira', 'eloquen', 'seduz', 'convenc', 'discurso', 'confian', 'charm'],
};

/**
 * Distribui o array padrão (15, 14, 13, 12, 10, 8) de forma pura e determinística.
 * O atributo-chave sempre recebe 15; o contexto narrativo (aparência, história,
 * companheiro) desempata os demais por palavras-chave, e a ordem canônica dos
 * atributos fecha os empates. O ajuste manual continua disponível na revisão.
 */
export function distribuirAtributosAutomaticamente(
  classe: Pick<ClassOption, 'mecanica'>,
  contextoNarrativo = '',
): Record<AttributeId, number> {
  const chave = classe.mecanica.atributoChave;
  const tokens = tokenizar(contextoNarrativo);
  const restantes = ATRIBUTO_IDS.filter((id) => id !== chave);
  const pontuados = restantes
    .map((id) => ({ id, pontos: contarCorrespondencias(tokens, PALAVRAS_ATRIBUTO[id]) }))
    .sort(
      (a, b) =>
        b.pontos - a.pontos || ATRIBUTO_IDS.indexOf(a.id) - ATRIBUTO_IDS.indexOf(b.id),
    );
  const valoresRestantes = ARRAY_PADRAO_ATRIBUTOS.slice(1);
  const atributos = {} as Record<AttributeId, number>;
  atributos[chave] = ARRAY_PADRAO_ATRIBUTOS[0];
  pontuados.forEach((item, index) => {
    atributos[item.id] = valoresRestantes[index]!;
  });
  return atributos;
}

export type DirecaoPermutaAtributo = 'aumentar' | 'diminuir';

export interface PermutaAtributo {
  atributos: RascunhoPersonagem['atributos'];
  atributoOrigem: AttributeId;
  atributoDestino: AttributeId;
  valorOrigemAnterior: number;
  valorDestinoAnterior: number;
}

/**
 * Ajuste manual por `−`/`+` (1B.4): permuta o valor do atributo com o vizinho
 * imediatamente acima (`aumentar`) ou abaixo (`diminuir`) no array padrão
 * [15, 14, 13, 12, 10, 8]. Nunca sai do array: retorna `null` nos extremos
 * (15 no topo, 8 na base) ou quando os atributos não formam o array. Puro:
 * não muta a entrada.
 */
export function permutarAtributoNoArray(
  atributos: RascunhoPersonagem['atributos'],
  atributoId: AttributeId,
  direcao: DirecaoPermutaAtributo,
): PermutaAtributo | null {
  const atual = atributos[atributoId];
  if (atual === null || atual === undefined) {
    return null;
  }
  const indiceAtual = ARRAY_PADRAO_ATRIBUTOS.indexOf(atual as (typeof ARRAY_PADRAO_ATRIBUTOS)[number]);
  if (indiceAtual < 0) {
    return null;
  }
  const indiceVizinho = direcao === 'aumentar' ? indiceAtual - 1 : indiceAtual + 1;
  if (indiceVizinho < 0 || indiceVizinho >= ARRAY_PADRAO_ATRIBUTOS.length) {
    return null;
  }
  const valorVizinho = ARRAY_PADRAO_ATRIBUTOS[indiceVizinho]!;
  const destino = ATRIBUTO_IDS.find((id) => id !== atributoId && atributos[id] === valorVizinho);
  if (!destino) {
    return null;
  }
  return {
    atributos: { ...atributos, [atributoId]: valorVizinho, [destino]: atual },
    atributoOrigem: atributoId,
    atributoDestino: destino,
    valorOrigemAnterior: atual,
    valorDestinoAnterior: valorVizinho,
  };
}

/* -------------------------------------------------------------------------- */
/* Classe personalizada local (Q-015; mecânica própria só na Fase 3/F3-04)    */
/* -------------------------------------------------------------------------- */

/** Valida o texto livre da classe personalizada (3 a 200 caracteres). */
export function validarTextoClassePersonalizada(texto: string): string | null {
  const limpo = texto.trim();
  if (limpo.length < 3 || limpo.length > LIMITE_TEXTO_CLASSE_PERSONALIZADA) {
    return `Descreva a classe personalizada em 3 a ${LIMITE_TEXTO_CLASSE_PERSONALIZADA} caracteres.`;
  }
  return null;
}

/**
 * Palavras-chave (radicais sem acento) que mapeiam o texto livre para um dos
 * pacotes mecânicos provisórios. Empate mantém a ordem das classes no mundo.
 */
const PALAVRAS_PACOTE: Record<string, readonly string[]> = {
  guerreiro: ['guerra', 'luta', 'espada', 'escudo', 'armadura', 'soldad', 'mercen', 'combat', 'golpe', 'forca', 'forte', 'brutal', 'guarda', 'proteg', 'defend', 'ferro', 'aco', 'punho'],
  batedor: ['batedor', 'ladr', 'ladin', 'furtiv', 'arco', 'arqueir', 'flecha', 'rastr', 'cacador', 'sombra', 'espiao', 'assass', 'agil', 'rua', 'contraband', 'trilha', 'explor', 'leve', 'silenci', 'destreza', 'esconder', 'porto', 'cais'],
  conjurador: ['mago', 'maga', 'magia', 'magic', 'feiticeir', 'brux', 'arcan', 'estud', 'livro', 'runa', 'conjur', 'feitico', 'encant', 'erudit', 'escola', 'alquim', 'sabio', 'ciencia'],
  sacerdote: ['sacerdot', 'padre', 'freira', 'clero', 'divind', 'orar', 'oracao', 'templo', 'promessa', 'promet', 'amparo', 'santo', 'santa', 'rezar', 'reza', 'curar', 'cura', 'curandeir', 'medico', 'medica', 'monge'],
};

const NOMES_CLASSE_PERSONALIZADA: Record<string, readonly string[]> = {
  guerreiro: ['Lâmina do Vale', 'Escudo da Cinza', 'Guarda do Porto', 'Punho de Ferro'],
  batedor: ['Olho da Trilha', 'Sombra do Cais', 'Rastreador de Cinzas', 'Lâmina Silenciosa'],
  conjurador: ['Leitor de Runas', 'Voz das Cinzas', 'Selo Arcano', 'Chama de Estudo'],
  sacerdote: ['Voz do Amparo', 'Mão da Promessa', 'Sino da Fé', 'Guardião do Rito'],
};

/** Armas e magias iniciais narrativas do fallback local, por pacote mecânico. */
const ARMAS_MAGIAS_PACOTE: Record<string, { armas: readonly string[]; magias: readonly string[] }> = {
  guerreiro: { armas: ['Espada curta'], magias: [] },
  batedor: { armas: ['Arco curto', 'Espada curta'], magias: [] },
  conjurador: { armas: ['Cajado de cinza', 'Adaga'], magias: ['Leitura de Cinzas'] },
  sacerdote: { armas: ['Maça de ferro', 'Escudo de madeira'], magias: ['Palavra de Amparo'] },
};

/**
 * Mapeia o texto livre para um dos quatro pacotes `draft` e gera nome, descrição
 * e pontos forte/fraco narrativos. `variacao` alimenta o botão “Gerar de novo”.
 */
export function gerarClassePersonalizada(
  texto: string,
  classes: readonly ClassOption[],
  variacao = 0,
): ClassePersonalizada {
  const erro = validarTextoClassePersonalizada(texto);
  if (erro) {
    throw new RangeError(erro);
  }
  if (classes.length === 0) {
    throw new Error('Nenhuma classe base disponível para mapear a classe personalizada.');
  }

  const textoLimpo = texto.trim();
  const tokens = tokenizar(textoLimpo);
  let pacote = classes[0]!;
  let melhorPontuacao = -1;
  for (const classe of classes) {
    const palavras = PALAVRAS_PACOTE[classe.id] ?? [];
    const pontuacao = contarCorrespondencias(tokens, palavras);
    if (pontuacao > melhorPontuacao) {
      melhorPontuacao = pontuacao;
      pacote = classe;
    }
  }

  const nomes = NOMES_CLASSE_PERSONALIZADA[pacote.id] ?? ['Classe Personalizada'];
  const indice = ((Math.trunc(variacao) % nomes.length) + nomes.length) % nomes.length;
  const bruto = `${pacote.descricao} Leitura do jogador: “${textoLimpo}”.`;
  const descricao = bruto.length > 240 ? `${bruto.slice(0, 239).trimEnd()}…` : bruto;

  const itensNarrativos = ARMAS_MAGIAS_PACOTE[pacote.id] ?? { armas: ['Adaga'], magias: [] };

  return {
    nome: nomes[indice]!,
    descricao,
    pacoteId: pacote.id,
    forte: pacote.forte,
    fraco: pacote.fraco,
    armasIniciais: [...itensNarrativos.armas],
    magiasIniciais: [...itensNarrativos.magias],
  };
}
