import type { Rng } from './types';

export type RandomFill = (array: Uint32Array) => void;

const UINT32_RANGE = 0x1_0000_0000;
const MAX_ATTEMPTS = 10_000;

function cryptoFill(array: Uint32Array): void {
  if (typeof globalThis.crypto === 'undefined' || typeof globalThis.crypto.getRandomValues !== 'function') {
    throw new Error('Gerador criptográfico indisponível neste navegador.');
  }
  globalThis.crypto.getRandomValues(array as Uint32Array<ArrayBuffer>);
}

/**
 * Cria um RNG uniforme a partir de uma fonte de 32 bits. Usa amostragem por
 * rejeição para não introduzir viés quando `2^32` não é múltiplo de `sides`.
 * `fill` é injetável apenas para testes determinísticos.
 */
export function createCryptoRng(fill: RandomFill = cryptoFill): Rng {
  return {
    roll(sides: number): number {
      if (!Number.isInteger(sides) || sides < 2) {
        throw new RangeError('O dado precisa ter um número inteiro de lados maior ou igual a 2.');
      }

      const limit = Math.floor(UINT32_RANGE / sides) * sides;
      const buffer = new Uint32Array(1);

      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
        fill(buffer);
        const value = buffer[0] ?? 0;
        if (value < limit) {
          return (value % sides) + 1;
        }
      }

      throw new Error('Não foi possível gerar um número aleatório sem viés.');
    },
  };
}

/** RNG de produção: `crypto.getRandomValues`, sem aleatoriedade não criptográfica. */
export const cryptoRng: Rng = createCryptoRng();
