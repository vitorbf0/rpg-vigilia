import type { AIErrorCode } from '../ai/errors';
import type { AIProviderId } from '../ai/providers/catalog';
import type { DmDecision, DmOutcome } from '../ai/schema';
import type { ResolucaoTeste } from '../game/adjudicacao';

export interface PendingAction {
  action: string;
  tag: string | null;
}

/** Modo congelado no início do turno: não muda em retries nem ao alternar a preferência. */
export type ModoTeste = 'normal' | 'economico';

/**
 * Fases persistíveis do turno. `pendente-rolagem` é a pausa em que o jogador
 * dispara a rolagem do D20; a animação do cartão é só apresentação da UI, sem
 * timers aqui.
 */
export type FaseTurno =
  | 'pendente-leitura'
  | 'pendente-rolagem'
  | 'pendente-desfecho'
  | 'completa'
  | 'erro';

export type EtapaTurno = 'leitura' | 'desfecho';

export interface TurnErrorInfo {
  etapa: EtapaTurno;
  code: AIErrorCode;
  message: string;
  hint?: string;
  detail?: string;
}

/** Metadados de uma etapa lógica (com reparo único embutido quando houve). */
export interface MetaEtapa {
  latencyMs: number;
  repaired: boolean;
  routedModel?: string;
  logicalCalls: number;
}

export interface TurnMeta {
  provider: AIProviderId;
  providerName: string;
  model: string;
  /** Soma das latências das etapas executadas. */
  latencyMs: number;
  /** Verdadeiro se qualquer etapa precisou de reparo de formato. */
  repaired: boolean;
  /** Total de chamadas lógicas do turno (1 a 4). */
  logicalCalls: number;
  leitura: MetaEtapa;
  desfecho?: MetaEtapa;
}

/** Registro serializável do turno (sem chaves de API, funções ou promessas). */
export interface ChronicleTurn {
  id: string;
  action: string;
  tag: string | null;
  createdAt: string;
  mode: ModoTeste;
  phase: FaseTurno;
  decision?: DmDecision;
  resolution?: ResolucaoTeste;
  outcome?: DmOutcome;
  error?: TurnErrorInfo;
  meta?: TurnMeta;
}
