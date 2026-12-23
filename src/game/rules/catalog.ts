import type {
  AttributeDef,
  AttributeId,
  DifficultyDef,
  DifficultyId,
  SkillDef,
  SkillId,
} from './types';

/** Catálogo canônico d20 médio v0.1.0. Único lugar para atributos, perícias e CDs. */
export const ATRIBUTOS: readonly AttributeDef[] = [
  { id: 'for', short: 'FOR', label: 'Força' },
  { id: 'des', short: 'DES', label: 'Destreza' },
  { id: 'con', short: 'CON', label: 'Constituição' },
  { id: 'int', short: 'INT', label: 'Inteligência' },
  { id: 'sab', short: 'SAB', label: 'Sabedoria' },
  { id: 'car', short: 'CAR', label: 'Carisma' },
];

export const PERICIAS: readonly SkillDef[] = [
  { id: 'atletismo', label: 'Atletismo', attribute: 'for' },
  { id: 'acrobacia', label: 'Acrobacia', attribute: 'des' },
  { id: 'furtividade', label: 'Furtividade', attribute: 'des' },
  { id: 'investigacao', label: 'Investigação', attribute: 'int' },
  { id: 'percepcao', label: 'Percepção', attribute: 'sab' },
  { id: 'persuasao', label: 'Persuasão', attribute: 'car' },
  { id: 'intimidacao', label: 'Intimidação', attribute: 'car' },
  { id: 'enganacao', label: 'Enganação', attribute: 'car' },
  { id: 'sobrevivencia', label: 'Sobrevivência', attribute: 'sab' },
  { id: 'arcanismo', label: 'Arcanismo', attribute: 'int' },
];

export const DIFICULDADES: readonly DifficultyDef[] = [
  { id: 'facil', label: 'Fácil', cd: 10 },
  { id: 'media', label: 'Média', cd: 13 },
  { id: 'dificil', label: 'Difícil', cd: 16 },
  { id: 'muito_dificil', label: 'Muito difícil', cd: 19 },
];

/** Modificador d20 médio: floor((valor − 10) / 2). */
export function modificadorAtributo(valor: number): number {
  return Math.floor((valor - 10) / 2);
}

/** Tabela de proficiência (Q-004): +2 (1–4), +3 (5–8), +4 (9–12), +5 (13+). */
export function proficienciaParaNivel(nivel: number): number {
  if (!Number.isInteger(nivel) || nivel < 1) {
    throw new RangeError('O nível precisa ser um inteiro maior ou igual a 1.');
  }
  if (nivel <= 4) {
    return 2;
  }
  if (nivel <= 8) {
    return 3;
  }
  if (nivel <= 12) {
    return 4;
  }
  return 5;
}

export function cdParaDificuldade(id: DifficultyId): number {
  const found = DIFICULDADES.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Dificuldade desconhecida: ${String(id)}`);
  }
  return found.cd;
}

export function atributoDef(id: AttributeId): AttributeDef {
  const found = ATRIBUTOS.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Atributo desconhecido: ${String(id)}`);
  }
  return found;
}

export function periciaDef(id: SkillId): SkillDef {
  const found = PERICIAS.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Perícia desconhecida: ${String(id)}`);
  }
  return found;
}

export function dificuldadeDef(id: DifficultyId): DifficultyDef {
  const found = DIFICULDADES.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Dificuldade desconhecida: ${String(id)}`);
  }
  return found;
}

/** Formata um número com sinal: +2, +0, −1 (menos tipográfico). */
export function formatarModificador(valor: number): string {
  if (valor < 0) {
    return `−${Math.abs(valor)}`;
  }
  return `+${valor}`;
}
