import type { Narrador } from '../app/turn';
import { requestDmDecision, requestDmOutcome } from './client';
import type { AIConfig } from './types';

/** Adaptador de produção do orquestrador: cada etapa é uma chamada lógica. */
export function criarNarradorIA(config: AIConfig): Narrador {
  return {
    decidir: (input) => requestDmDecision(config, input),
    desfechar: (input) => requestDmOutcome(config, input),
  };
}
