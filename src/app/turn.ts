import type { DmDecisionResult, DmOutcomeResult } from '../ai/client';
import { toAIRequestError } from '../ai/errors';
import type { DmDecisionInput, DmOutcomeInput } from '../ai/types';
import type { WorldBundle } from '../content/schema';
import { adjudicarTeste } from '../game/adjudicacao';
import { selecionarContexto, type EntradaHistorico } from '../game/contexto';
import type { Ruleset } from '../game/rules/d20Medio';
import type { EfeitoMecanico, Rng } from '../game/rules/types';
import type { CampaignState } from '../game/schema';
import type {
  ChronicleTurn,
  EtapaTurno,
  MetaEtapa,
  ModoTeste,
  TurnErrorInfo,
  TurnMeta,
} from './types';

/** Adaptador de narração por etapa; em produção usa `src/ai/client.ts`. */
export interface Narrador {
  decidir(input: DmDecisionInput): Promise<DmDecisionResult>;
  desfechar(input: DmOutcomeInput): Promise<DmOutcomeResult>;
}

export interface DependenciasTurno {
  narrador: Narrador;
  ruleset: Ruleset;
  bundle: WorldBundle;
  /** RNG injetável para testes determinísticos; em produção vale o RNG do Ruleset. */
  rng?: Rng;
  /** Efeitos determinísticos do Ruleset; na 1B permanece vazio por padrão (Q-008). */
  efeitos?: readonly EfeitoMecanico[];
}

export interface CriarTurnoParams {
  id: string;
  action: string;
  tag: string | null;
  createdAt: string;
  mode: ModoTeste;
}

export function criarTurno(params: CriarTurnoParams): ChronicleTurn {
  return {
    id: params.id,
    action: params.action.trim(),
    tag: params.tag,
    createdAt: params.createdAt,
    mode: params.mode,
    phase: 'pendente-leitura',
  };
}

export function modoDePreferencia(modoEconomico: boolean): ModoTeste {
  return modoEconomico ? 'economico' : 'normal';
}

export interface ExecutarEtapaInput {
  turn: ChronicleTurn;
  estado: CampaignState;
  /** Turnos anteriores (sem o turno atual) usados para montar o histórico. */
  turnsAnteriores: readonly ChronicleTurn[];
}

export interface ResultadoEtapaTurno {
  turn: ChronicleTurn;
  estado: CampaignState;
}

/**
 * Histórico determinístico enviado ao Mestre (Q-009): turnos que têm leitura
 * entram com ação, narração e, quando houve teste, uma linha `sistema` com o
 * resumo mecânico do Ruleset. Turnos que falharam na leitura não entram.
 */
export function construirHistorico(turns: readonly ChronicleTurn[]): EntradaHistorico[] {
  const historico: EntradaHistorico[] = [];
  for (const turn of turns) {
    if (!turn.decision) {
      continue;
    }
    historico.push({ autor: 'jogador', texto: turn.action });
    historico.push({ autor: 'mestre', texto: turn.decision.narracao });
    if (turn.resolution) {
      historico.push({ autor: 'sistema', texto: turn.resolution.resumoMecanico });
    }
    if (turn.outcome) {
      historico.push({ autor: 'mestre', texto: turn.outcome.narracao });
    }
  }
  return historico;
}

function erroInfo(error: unknown, etapa: EtapaTurno): TurnErrorInfo {
  const normalizado = toAIRequestError(error);
  return {
    etapa,
    code: normalizado.code,
    message: normalizado.userMessage,
    ...(normalizado.hint ? { hint: normalizado.hint } : {}),
    ...(normalizado.detail ? { detail: normalizado.detail } : {}),
  };
}

function metaEtapaFrom(meta: DmDecisionResult['meta']): MetaEtapa {
  const routed = meta.routedModel?.trim();
  return {
    latencyMs: meta.latencyMs,
    repaired: meta.repaired,
    ...(routed ? { routedModel: routed } : {}),
    logicalCalls: meta.logicalCalls,
  };
}

function metaInicial(metaResultado: DmDecisionResult['meta'], leitura: MetaEtapa): TurnMeta {
  return {
    provider: metaResultado.provider,
    providerName: metaResultado.providerName,
    model: metaResultado.model,
    latencyMs: leitura.latencyMs,
    repaired: leitura.repaired,
    logicalCalls: leitura.logicalCalls,
    leitura,
  };
}

/**
 * Etapa 1 — leitura. Sem teste, o turno completa; com teste proposto, pausa em
 * `pendente-rolagem` sem rolar nem alterar o estado. Falha aqui não rola nada;
 * retry refaz a leitura.
 */
export async function executarEtapaLeitura(
  deps: DependenciasTurno,
  input: ExecutarEtapaInput,
): Promise<ResultadoEtapaTurno> {
  const base: ChronicleTurn = {
    ...input.turn,
    phase: 'pendente-leitura',
    decision: undefined,
    resolution: undefined,
    outcome: undefined,
    error: undefined,
    meta: undefined,
  };

  const contexto = selecionarContexto({
    bundle: deps.bundle,
    estado: input.estado,
    resumoEstado: deps.ruleset.resumirParaIA(input.estado),
    action: base.action,
    history: construirHistorico(input.turnsAnteriores),
  });

  let resultado: DmDecisionResult;
  try {
    resultado = await deps.narrador.decidir({ contexto, action: base.action });
  } catch (error) {
    return {
      turn: { ...base, phase: 'erro', error: erroInfo(error, 'leitura') },
      estado: input.estado,
    };
  }

  const leitura = metaEtapaFrom(resultado.meta);
  const meta = metaInicial(resultado.meta, leitura);
  const decision = resultado.data;

  if (!decision.teste_proposto) {
    return {
      turn: { ...base, phase: 'completa', decision, meta },
      estado: input.estado,
    };
  }

  return {
    turn: { ...base, phase: 'pendente-rolagem', decision, meta },
    estado: input.estado,
  };
}

/**
 * Etapa de rolagem — disparada pelo jogador quando o turno está em
 * `pendente-rolagem`. Síncrona e local: rola 1× pelo Ruleset, aplica efeitos
 * 1× e segue para `pendente-desfecho` (normal) ou `completa` (econômico).
 * Nunca aceita um turno que já tenha resolução.
 */
export function resolverRolagem(
  deps: DependenciasTurno,
  input: ExecutarEtapaInput,
): ResultadoEtapaTurno {
  const { turn, estado } = input;
  if (turn.resolution) {
    throw new Error('O turno já foi rolado; o resultado não pode ser refeito.');
  }
  if (turn.phase !== 'pendente-rolagem') {
    throw new Error('O turno não está aguardando rolagem.');
  }
  if (!turn.decision?.teste_proposto) {
    throw new Error('O turno aguardando rolagem não tem teste proposto.');
  }

  const { resolucao, estado: proximoEstado } = adjudicarTeste(
    deps.ruleset,
    turn.decision.teste_proposto,
    estado,
    { rng: deps.rng, efeitos: deps.efeitos },
  );

  const phase = turn.mode === 'economico' ? 'completa' : 'pendente-desfecho';
  return {
    turn: { ...turn, phase, resolution: resolucao },
    estado: proximoEstado,
  };
}

/**
 * Etapa 2 — desfecho. Nunca rola dados nem aplica efeitos: reusa a
 * `ResolucaoTeste` já guardada no turno. Falha aqui preserva a rolagem; retry
 * refaz apenas esta etapa com o mesmo payload mecânico.
 */
export async function executarEtapaDesfecho(
  deps: DependenciasTurno,
  input: ExecutarEtapaInput,
): Promise<ResultadoEtapaTurno> {
  const { turn, estado } = input;
  if (!turn.decision || !turn.resolution || !turn.meta) {
    throw new Error('O turno precisa de leitura, resolução e metadados para narrar o desfecho.');
  }

  const base: ChronicleTurn = {
    ...turn,
    phase: 'pendente-desfecho',
    outcome: undefined,
    error: undefined,
  };

  const contexto = selecionarContexto({
    bundle: deps.bundle,
    estado,
    resumoEstado: deps.ruleset.resumirParaIA(estado),
    action: turn.action,
    history: construirHistorico(input.turnsAnteriores),
  });

  try {
    const resultado = await deps.narrador.desfechar({
      contexto,
      action: turn.action,
      leitura: { narracao: turn.decision.narracao },
      resolucao: turn.resolution,
    });

    const desfecho = metaEtapaFrom(resultado.meta);
    const meta: TurnMeta = {
      ...turn.meta,
      latencyMs: turn.meta.leitura.latencyMs + desfecho.latencyMs,
      repaired: turn.meta.leitura.repaired || desfecho.repaired,
      logicalCalls: turn.meta.leitura.logicalCalls + desfecho.logicalCalls,
      desfecho,
    };

    return {
      turn: { ...base, phase: 'completa', outcome: resultado.data, meta },
      estado,
    };
  } catch (error) {
    return {
      turn: { ...base, phase: 'erro', error: erroInfo(error, 'desfecho') },
      estado,
    };
  }
}
