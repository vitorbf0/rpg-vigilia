/**
 * Tipos do turno persistível. As definições canônicas vivem nos schemas Zod de
 * `src/game/schema.ts` (save v1 congelado); aqui ficam só os tipos de apoio da
 * interface e os reexports usados pelo app.
 */
export type {
  ChronicleTurn,
  EtapaTurno,
  FaseTurno,
  MetaEtapa,
  ModoTeste,
  TurnErrorInfo,
  TurnMeta,
} from '../game/schema';

export interface PendingAction {
  action: string;
  tag: string | null;
}
