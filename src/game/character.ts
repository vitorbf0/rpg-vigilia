import { z } from 'zod';
import { contentIdSchema, type ClassOption, type WorldPack } from '../content/schema';
import { PERICIA_IDS, ATRIBUTO_IDS, attributeIdSchema, skillIdSchema, type AttributeId, type SkillId } from './rules/types';
import { modificadorAtributo } from './rules/catalog';

/** Array padrão de atributos (Q-003), distribuído livremente na criação. */
export const ARRAY_PADRAO_ATRIBUTOS = [15, 14, 13, 12, 10, 8] as const;
export const PERICIAS_TREINADAS_NO_NIVEL_1 = 4;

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
    origem: z.string().trim().min(2).max(60),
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

export interface RascunhoPersonagem {
  nome: string;
  origem: string;
  classeId: string;
  atributos: Record<AttributeId, number | null>;
  periciasEscolhidas: SkillId[];
}

export type CampoValidacaoCriacao = 'nome' | 'origem' | 'classe' | 'atributos' | 'pericias';

export interface ErroValidacaoCriacao {
  campo: CampoValidacaoCriacao;
  mensagem: string;
}

export function rascunhoVazio(): RascunhoPersonagem {
  return {
    nome: '',
    origem: 'Vale da Cinza',
    classeId: '',
    atributos: { for: null, des: null, con: null, int: null, sab: null, car: null },
    periciasEscolhidas: [],
  };
}

/** Atalho Q-005 ajustado às regras: Batedor com 4 perícias e PV 21 (não 22). */
export function rascunhoViajante(): RascunhoPersonagem {
  return {
    nome: 'Viajante',
    origem: 'Vale da Cinza',
    classeId: 'batedor',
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

export function validarRascunho(
  rascunho: RascunhoPersonagem,
  classes: readonly ClassOption[],
): ErroValidacaoCriacao[] {
  const erros: ErroValidacaoCriacao[] = [];
  const nome = rascunho.nome.trim();
  if (nome.length < 2 || nome.length > 40) {
    erros.push({ campo: 'nome', mensagem: 'Informe um nome de 2 a 40 caracteres.' });
  }

  const origem = rascunho.origem.trim();
  if (origem.length < 2 || origem.length > 60) {
    erros.push({ campo: 'origem', mensagem: 'Informe uma origem de 2 a 60 caracteres.' });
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

  return characterSheetSchema.parse({
    nome: rascunho.nome.trim(),
    origem: rascunho.origem.trim(),
    classe: {
      id: classe.id,
      nome: classe.nome,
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
