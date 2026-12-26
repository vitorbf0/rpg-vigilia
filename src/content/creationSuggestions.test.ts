import { describe, expect, it } from 'vitest';
import type { Rng } from '../game/rules/types';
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
} from './creationSuggestions';

function rngConstante(valor: number): Rng {
  return { roll: () => valor };
}

describe('sugestões locais da criação (placeholder)', () => {
  it('oferece nomes, aparências e histórias dentro dos limites da ficha', () => {
    expect(NOMES_SUGERIDOS.length).toBeGreaterThanOrEqual(6);
    expect(new Set(NOMES_SUGERIDOS).size).toBe(NOMES_SUGERIDOS.length);
    for (const nome of NOMES_SUGERIDOS) {
      expect(nome.trim().length, nome).toBeGreaterThanOrEqual(2);
      expect(nome.trim().length, nome).toBeLessThanOrEqual(40);
    }

    expect(APARENCIAS_SUGERIDAS.length).toBeGreaterThanOrEqual(3);
    expect(new Set(APARENCIAS_SUGERIDAS.map((item) => item.id)).size).toBe(APARENCIAS_SUGERIDAS.length);
    for (const sugestao of APARENCIAS_SUGERIDAS) {
      expect(sugestao.rotulo.trim().length, sugestao.id).toBeGreaterThanOrEqual(2);
      expect(sugestao.texto.trim().length, sugestao.id).toBeGreaterThanOrEqual(20);
      expect(sugestao.texto.trim().length, sugestao.id).toBeLessThanOrEqual(250);
    }

    expect(HISTORIAS_SUGERIDAS.length).toBeGreaterThanOrEqual(3);
    expect(new Set(HISTORIAS_SUGERIDAS.map((item) => item.id)).size).toBe(HISTORIAS_SUGERIDAS.length);
    for (const sugestao of HISTORIAS_SUGERIDAS) {
      expect(sugestao.texto, sugestao.id).toContain('{nome}');
      expect(sugestao.texto.trim().length, sugestao.id).toBeGreaterThanOrEqual(20);
      expect(sugestao.texto.trim().length, sugestao.id).toBeLessThanOrEqual(600);
    }
  });

  it('substitui {nome} nas histórias com o nome digitado ou com um fallback', () => {
    const modelo = HISTORIAS_SUGERIDAS[0]!.texto;
    const comNome = preencherSugestaoHistoria(modelo, '  Bruna  ');
    expect(comNome).toContain('Bruna');
    expect(comNome).not.toContain('{nome}');

    const semNome = preencherSugestaoHistoria(modelo, '   ');
    expect(semNome).toContain('Viajante');
    expect(semNome).not.toContain('{nome}');
  });

  it('amplia os catálogos locais para sortear subconjuntos variados sem inventar cânone', () => {
    expect(NOMES_SUGERIDOS.length).toBeGreaterThanOrEqual(24);
    expect(APARENCIAS_SUGERIDAS.length).toBeGreaterThanOrEqual(12);
    expect(HISTORIAS_SUGERIDAS.length).toBeGreaterThanOrEqual(12);
    expect(QUANTIDADE_NOMES_SUGERIDOS).toBe(6);
    expect(QUANTIDADE_APARENCIAS_SUGERIDAS).toBe(3);
    expect(QUANTIDADE_HISTORIAS_SUGERIDAS).toBe(3);

    for (const sugestao of HISTORIAS_SUGERIDAS) {
      expect(sugestao.texto, sugestao.id).toContain('{nome}');
      const preenchida = preencherSugestaoHistoria(sugestao.texto, 'A'.repeat(40));
      expect(preenchida.length, sugestao.id).toBeLessThanOrEqual(600);
      expect(sugestao.texto.trim().length, sugestao.id).toBeGreaterThanOrEqual(20);
    }
  });

  it('sorteia sem repetir, respeita o RNG injetado e nunca altera o catálogo', () => {
    const catalogo = ['a', 'b', 'c', 'd', 'e'];
    const copia = [...catalogo];
    const primeira = sortearSemRepetir(catalogo, 3, { rng: rngConstante(1) });
    const segunda = sortearSemRepetir(catalogo, 3, { rng: rngConstante(1), anterior: primeira });
    expect(catalogo).toEqual(copia);
    expect(primeira).toEqual(['a', 'b', 'c']);
    expect(new Set(primeira).size).toBe(3);
    expect(segunda).not.toEqual(primeira);
    expect(segunda).toHaveLength(3);
    expect(new Set(segunda).size).toBe(3);
    expect(segunda.every((item) => catalogo.includes(item))).toBe(true);
  });

  it('quando o sorteio repetiria o conjunto anterior, troca um item se houver sobra', () => {
    const catalogo = ['a', 'b', 'c', 'd', 'e'];
    const anterior = ['a', 'b', 'c'];
    const proximo = sortearSemRepetir(catalogo, 3, { rng: rngConstante(1), anterior });
    expect(proximo).not.toEqual(anterior);
    expect(proximo).toHaveLength(3);
    expect(proximo).toContain('d');
    expect(proximo).not.toContain('e');

    const tudo = sortearSemRepetir(['x', 'y'], 5, { rng: rngConstante(1) });
    expect(tudo.sort()).toEqual(['x', 'y']);
  });

  it('traz sugestões de companheiro para pessoa e animal e exemplos de classe personalizada', () => {
    for (const tipo of ['pessoa', 'animal'] as const) {
      const sugestoes = COMPANHEIRO_SUGESTOES[tipo];
      expect(sugestoes.rotulo.trim().length, tipo).toBeGreaterThanOrEqual(2);
      expect(sugestoes.placeholderNome.trim().length, tipo).toBeGreaterThanOrEqual(2);
      expect(sugestoes.placeholderDescricao.trim().length, tipo).toBeGreaterThanOrEqual(10);
      expect(sugestoes.nomes.length, tipo).toBeGreaterThanOrEqual(2);
      expect(sugestoes.descricoes.length, tipo).toBeGreaterThanOrEqual(2);
      for (const nome of sugestoes.nomes) {
        expect(nome.trim().length, `${tipo}: ${nome}`).toBeGreaterThanOrEqual(2);
        expect(nome.trim().length, `${tipo}: ${nome}`).toBeLessThanOrEqual(40);
      }
      for (const descricao of sugestoes.descricoes) {
        expect(descricao.trim().length, `${tipo}: descrição`).toBeGreaterThanOrEqual(10);
        expect(descricao.trim().length, `${tipo}: descrição`).toBeLessThanOrEqual(250);
      }
    }
    expect(COMPANHEIRO_SUGESTOES.pessoa.placeholderNome).not.toContain('Tia Rosa');
    expect(COMPANHEIRO_SUGESTOES.pessoa.nomes).not.toContain('Tia Rosa');

    expect(EXEMPLOS_CLASSE_PERSONALIZADA.length).toBeGreaterThanOrEqual(2);
    for (const exemplo of EXEMPLOS_CLASSE_PERSONALIZADA) {
      expect(exemplo.trim().length, exemplo).toBeGreaterThanOrEqual(10);
      expect(exemplo.trim().length, exemplo).toBeLessThanOrEqual(200);
    }
  });
});
