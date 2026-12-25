import { z } from 'zod';

export const ATRIBUTO_IDS = ['for', 'des', 'con', 'int', 'sab', 'car'] as const;
export type AttributeId = (typeof ATRIBUTO_IDS)[number];

export const PERICIA_IDS = [
  'atletismo',
  'acrobacia',
  'furtividade',
  'investigacao',
  'percepcao',
  'persuasao',
  'intimidacao',
  'enganacao',
  'sobrevivencia',
  'arcanismo',
] as const;
export type SkillId = (typeof PERICIA_IDS)[number];

export const DIFICULDADE_IDS = ['facil', 'media', 'dificil', 'muito_dificil'] as const;
export type DifficultyId = (typeof DIFICULDADE_IDS)[number];

export const attributeIdSchema = z.enum(ATRIBUTO_IDS);
export const skillIdSchema = z.enum(PERICIA_IDS);
export const difficultyIdSchema = z.enum(DIFICULDADE_IDS);

export interface AttributeDef {
  readonly id: AttributeId;
  readonly short: string;
  readonly label: string;
}

export interface SkillDef {
  readonly id: SkillId;
  readonly label: string;
  readonly attribute: AttributeId;
}

export interface DifficultyDef {
  readonly id: DifficultyId;
  readonly label: string;
  readonly cd: number;
}

/** Gerador de dados injetável. Em produção, usa `crypto.getRandomValues`. */
export interface Rng {
  /** Retorna um inteiro uniforme entre 1 e `sides` (inclusive). */
  roll(sides: number): number;
}

export interface CheckRequest {
  pericia: SkillId;
  dificuldade: DifficultyId;
}

export interface CheckOptions {
  rng?: Rng;
  /** Fontes de vantagem decididas pelo Ruleset a partir do estado. Não empilham. */
  vantagens?: number;
  /** Fontes de desvantagem decididas pelo Ruleset a partir do estado. Não empilham. */
  desvantagens?: number;
}

export type CheckMode = 'normal' | 'vantagem' | 'desvantagem';
export type CriticalKind = 'sucesso' | 'falha' | null;

/** Tudo o que o Ruleset deriva antes de rolar — exibido no cartão pré-rolagem. */
export interface CheckPreparation {
  pericia: SkillId;
  periciaLabel: string;
  atributo: AttributeId;
  dificuldade: DifficultyId;
  cd: number;
  modificador: number;
  /** Bônus de proficiência somado (0 quando não treinada). */
  proficiencia: number;
  /** modificador + proficiência. */
  bonus: number;
  modo: CheckMode;
}

export interface CheckResult {
  pericia: SkillId;
  periciaLabel: string;
  atributo: AttributeId;
  dificuldade: DifficultyId;
  cd: number;
  /** Dados brutos rolados (1 em modo normal; 2 em vantagem/desvantagem). */
  dados: number[];
  /** Dado escolhido após vantagem/desvantagem. */
  dado: number;
  modificador: number;
  /** Bônus de proficiência somado (0 quando não treinada). */
  proficiencia: number;
  /** modificador + proficiência. */
  bonus: number;
  total: number;
  modo: CheckMode;
  sucesso: boolean;
  critico: CriticalKind;
}

export interface DerivedStats {
  pvMaximo: number;
  defesa: number;
  iniciativa: number;
  proficiencia: number;
  modificadores: Record<AttributeId, number>;
  bonusPericias: Record<SkillId, number>;
}

/**
 * Efeitos mecânicos genéricos aplicados exclusivamente pelo Ruleset. Nesta
 * subfase somente o contrato e operações básicas de estado existem; condições,
 * recursos e itens com efeito pleno pertencem à Fase 2/3.
 */
export type EfeitoMecanico =
  | { tipo: 'pv'; delta: number }
  | { tipo: 'condicao'; id: string; adicionar: boolean }
  | { tipo: 'flag'; chave: string; valor: boolean | number | string }
  | { tipo: 'item'; itemId?: string; nome: string; delta: number; equipado?: boolean };
