import { describe, expect, it } from 'vitest';
import { createCryptoRng } from './rng';

describe('RNG injetável', () => {
  it('mapeia valores do gerador para 1..lados', () => {
    const values = [0, 1, 19];
    let index = 0;
    const rng = createCryptoRng((array) => {
      array[0] = values[index++] ?? 0;
    });

    expect(rng.roll(20)).toBe(1);
    expect(rng.roll(20)).toBe(2);
    expect(rng.roll(20)).toBe(20);
  });

  it('rejeita valores acima do limite para não enviesar a amostragem', () => {
    const values = [0xffffffff, 0xffffffff, 0xfffffff0, 7];
    let calls = 0;
    const rng = createCryptoRng((array) => {
      array[0] = values[calls++] ?? 0;
    });

    // 2^32 - 1 e 2^32 - 16 (= limite de 20 lados) são rejeitados; 7 é aceito.
    expect(rng.roll(20)).toBe(8);
    expect(calls).toBe(4);
  });

  it('aceita o maior valor abaixo do limite (limite - 1)', () => {
    const rng = createCryptoRng((array) => {
      array[0] = 0xffffffef; // 4294967279 = limite(20) - 1
    });

    expect(rng.roll(20)).toBe(20);
  });

  it('funciona para dados de outros tamanhos e rejeita lados inválidos', () => {
    const rng = createCryptoRng((array) => {
      array[0] = 4;
    });

    expect(rng.roll(6)).toBe(5);
    expect(() => rng.roll(1)).toThrow();
    expect(() => rng.roll(20.5)).toThrow();
  });

  it('desiste com erro explícito se o gerador só devolver valores rejeitados', () => {
    const rng = createCryptoRng((array) => {
      array[0] = 0xffffffff;
    });

    expect(() => rng.roll(20)).toThrow(/sem viés/);
  });
});
