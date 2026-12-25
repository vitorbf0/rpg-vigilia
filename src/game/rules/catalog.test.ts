import { describe, expect, it } from 'vitest';
import {
  ATRIBUTOS,
  DIFICULDADES,
  PERICIAS,
  cdParaDificuldade,
  modificadorAtributo,
  normalizarDificuldadeId,
  normalizarPericiaId,
  proficienciaParaNivel,
} from './catalog';

describe('catálogo d20 médio', () => {
  it('define os seis atributos e as dez perícias canônicas', () => {
    expect(ATRIBUTOS.map((item) => item.id)).toEqual(['for', 'des', 'con', 'int', 'sab', 'car']);
    expect(PERICIAS).toHaveLength(10);
    expect(PERICIAS.map((item) => item.id)).toEqual([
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
    ]);
    expect(new Set(PERICIAS.map((item) => item.id)).size).toBe(10);
    expect(PERICIAS.find((item) => item.id === 'percepcao')).toMatchObject({
      label: 'Percepção',
      attribute: 'sab',
    });
    expect(PERICIAS.find((item) => item.id === 'furtividade')?.attribute).toBe('des');
    expect(PERICIAS.find((item) => item.id === 'arcanismo')?.attribute).toBe('int');
  });

  it('calcula modificadores com arredondamento para baixo, inclusive negativos', () => {
    expect(modificadorAtributo(1)).toBe(-5);
    expect(modificadorAtributo(8)).toBe(-1);
    expect(modificadorAtributo(9)).toBe(-1);
    expect(modificadorAtributo(10)).toBe(0);
    expect(modificadorAtributo(11)).toBe(0);
    expect(modificadorAtributo(12)).toBe(1);
    expect(modificadorAtributo(15)).toBe(2);
    expect(modificadorAtributo(20)).toBe(5);
    expect(modificadorAtributo(30)).toBe(10);
  });

  it('mapeia as faixas de CD recomendadas', () => {
    expect(DIFICULDADES.map((item) => item.cd)).toEqual([10, 13, 16, 19]);
    expect(cdParaDificuldade('facil')).toBe(10);
    expect(cdParaDificuldade('media')).toBe(13);
    expect(cdParaDificuldade('dificil')).toBe(16);
    expect(cdParaDificuldade('muito_dificil')).toBe(19);
  });

  it('aplica a tabela de proficiência por nível', () => {
    expect([1, 4, 5, 8, 9, 12, 13, 20].map(proficienciaParaNivel)).toEqual([2, 2, 3, 3, 4, 4, 5, 5]);
    expect(() => proficienciaParaNivel(0)).toThrow();
  });

  it('normaliza perícias e dificuldades a partir de IDs ou rótulos pt-BR sem acento', () => {
    expect(normalizarPericiaId('Persuasão')).toBe('persuasao');
    expect(normalizarPericiaId('persuasao')).toBe('persuasao');
    expect(normalizarPericiaId('  PERCEPCAO ')).toBe('percepcao');
    expect(normalizarPericiaId('Intimidação')).toBe('intimidacao');
    expect(normalizarPericiaId('Sobrevivência')).toBe('sobrevivencia');
    expect(normalizarPericiaId('Religião')).toBeNull();
    expect(normalizarPericiaId('')).toBeNull();

    expect(normalizarDificuldadeId('Média')).toBe('media');
    expect(normalizarDificuldadeId('media')).toBe('media');
    expect(normalizarDificuldadeId('Muito difícil')).toBe('muito_dificil');
    expect(normalizarDificuldadeId('muito-dificil')).toBe('muito_dificil');
    expect(normalizarDificuldadeId('impossivel')).toBeNull();
  });
});
