import type { z } from 'zod';
import { AIRequestError, isAIRequestError } from './errors';
import { formatSchemaIssues, parseJsonObject } from './json';
import {
  buildConnectionPrompt,
  buildDecisionRepairPrompt,
  buildDmDecisionPrompt,
  buildDmOutcomePrompt,
  buildOutcomeRepairPrompt,
} from './prompt';
import { getProviderAdapter } from './providers';
import { getProviderInfo } from './providers/catalog';
import {
  connectionTestSchema,
  dmDecisionSchema,
  dmOutcomeSchema,
  type ConnectionTestResult,
  type DmDecision,
  type DmOutcome,
} from './schema';
import {
  aiConfigSchema,
  type AIConfig,
  type DmDecisionInput,
  type DmOutcomeInput,
} from './types';

// Modelos com raciocínio descontam os tokens "pensados" do limite de saída.
// Um teto amplo evita que o texto final fique sem orçamento.
const DM_MAX_OUTPUT_TOKENS = 4096;
const CONNECTION_MAX_OUTPUT_TOKENS = 2048;
const DM_TIMEOUT_MS = 45_000;
const CONNECTION_TIMEOUT_MS = 20_000;

export interface AIResultMeta {
  provider: AIConfig['provider'];
  providerName: string;
  model: string;
  /** Modelo atendente quando difere do pedido (ex.: sorteio do roteador gratuito). */
  routedModel?: string;
  latencyMs: number;
  repaired: boolean;
  /** Chamadas lógicas desta etapa: 1 normal, 2 com reparo de formato. */
  logicalCalls: number;
}

export interface DmDecisionResult {
  data: DmDecision;
  meta: AIResultMeta;
}

export interface DmOutcomeResult {
  data: DmOutcome;
  meta: AIResultMeta;
}

export interface ConnectionTestOutcome {
  result: ConnectionTestResult;
  meta: AIResultMeta;
}

type StructuredAttempt<T> =
  | { ok: true; value: T; raw: string; routedModel?: string }
  | { ok: false; issues: string; raw: string; routedModel?: string };

export type RepairPromptBuilder = (
  originalUser: string,
  previousRawOutput: string,
  validationIssues: string,
) => { system: string; user: string };

export interface RunStageOptions {
  maxOutputTokens?: number;
  timeoutMs?: number;
  /** Mensagem amigável quando o reparo único também falha. */
  invalidMessage?: string;
  invalidHint?: string;
}

export function assertAIConfig(config: AIConfig): AIConfig {
  const parsed = aiConfigSchema.safeParse(config);
  if (parsed.success) {
    return parsed.data;
  }

  throw new AIRequestError('missing_key', 'Informe sua chave de API para conectar a IA.', {
    hint: 'Você pode obter uma chave gratuita no provedor escolhido. A chave fica só neste navegador.',
  });
}

async function attemptStructured<T>(
  config: AIConfig,
  system: string,
  user: string,
  schema: z.ZodType<T>,
  maxOutputTokens: number,
  timeoutMs: number,
): Promise<StructuredAttempt<T>> {
  const adapter = getProviderAdapter(config.provider);
  const output = await adapter.generateJson({
    apiKey: config.apiKey,
    model: config.model,
    system,
    user,
    maxOutputTokens,
    timeoutMs,
  });

  let parsed: unknown;
  try {
    parsed = parseJsonObject(output.text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'JSON inválido.';
    return { ok: false, issues: `JSON inválido: ${reason}`, raw: output.text, routedModel: output.routedModel };
  }

  const validated = schema.safeParse(parsed);
  if (!validated.success) {
    return { ok: false, issues: formatSchemaIssues(validated.error.issues), raw: output.text, routedModel: output.routedModel };
  }

  return { ok: true, value: validated.data, raw: output.text, routedModel: output.routedModel };
}

function invalidResponseError(
  issues: string,
  message = 'A resposta do Mestre não seguiu o formato esperado.',
  hint = 'O jogo já tentou uma correção automática. Tente de novo ou escolha outro modelo gratuito nas configurações.',
): AIRequestError {
  return new AIRequestError('invalid_response', message, {
    detail: issues,
    hint,
  });
}

function metaFor(
  config: AIConfig,
  latencyMs: number,
  repaired: boolean,
  routedModel?: string,
): AIResultMeta {
  const routed = routedModel?.trim();
  return {
    provider: config.provider,
    providerName: getProviderInfo(config.provider).nome,
    model: config.model,
    ...(routed && routed !== config.model ? { routedModel: routed } : {}),
    latencyMs: Math.max(0, Math.round(latencyMs)),
    repaired,
    logicalCalls: repaired ? 2 : 1,
  };
}

/**
 * Executa uma etapa lógica estruturada (leitura, desfecho ou assistência de
 * criação). Em caso de JSON/schema inválido, tenta exatamente uma correção de
 * formato antes de desistir. Erros de rede ou cota não são mascarados como erro
 * de formato.
 */
export async function runStage<T>(
  config: AIConfig,
  prompt: { system: string; user: string },
  schema: z.ZodType<T>,
  buildRepair: RepairPromptBuilder,
  options: RunStageOptions = {},
): Promise<{ data: T; meta: AIResultMeta }> {
  const startedAt = performance.now();
  const maxOutputTokens = options.maxOutputTokens ?? DM_MAX_OUTPUT_TOKENS;
  const timeoutMs = options.timeoutMs ?? DM_TIMEOUT_MS;

  let attempt = await attemptStructured<T>(
    config,
    prompt.system,
    prompt.user,
    schema,
    maxOutputTokens,
    timeoutMs,
  );
  let repaired = false;

  if (!attempt.ok) {
    repaired = true;
    const repairPrompt = buildRepair(prompt.user, attempt.raw, attempt.issues);
    attempt = await attemptStructured<T>(
      config,
      repairPrompt.system,
      repairPrompt.user,
      schema,
      maxOutputTokens,
      timeoutMs,
    );
  }

  if (!attempt.ok) {
    throw invalidResponseError(attempt.issues, options.invalidMessage, options.invalidHint);
  }

  return {
    data: attempt.value,
    meta: metaFor(config, performance.now() - startedAt, repaired, attempt.routedModel),
  };
}

/** Etapa 1 — leitura: narração, teste proposto (ou nulo) e sugestões. */
export async function requestDmDecision(
  configInput: AIConfig,
  input: DmDecisionInput,
): Promise<DmDecisionResult> {
  const config = assertAIConfig(configInput);
  const action = input.action.trim();

  if (action.length < 2) {
    throw new AIRequestError('bad_request', 'Escreva uma ação antes de enviar.', {
      hint: 'Uma frase curta já basta para o Mestre responder.',
    });
  }

  const prompt = buildDmDecisionPrompt({ contexto: input.contexto, action });
  return runStage(config, prompt, dmDecisionSchema, buildDecisionRepairPrompt);
}

/** Etapa 2 — desfecho: continuação narrativa após o resultado mecânico do Ruleset. */
export async function requestDmOutcome(
  configInput: AIConfig,
  input: DmOutcomeInput,
): Promise<DmOutcomeResult> {
  const config = assertAIConfig(configInput);
  const action = input.action.trim();

  if (action.length < 2) {
    throw new AIRequestError('bad_request', 'Escreva uma ação antes de enviar.', {
      hint: 'Uma frase curta já basta para o Mestre responder.',
    });
  }

  const prompt = buildDmOutcomePrompt({
    contexto: input.contexto,
    action,
    leitura: input.leitura,
    resolucao: input.resolucao,
  });
  return runStage(config, prompt, dmOutcomeSchema, buildOutcomeRepairPrompt);
}

/**
 * Teste rápido de chave/modelo: exige uma resposta JSON mínima em pt-BR.
 * Não usa a cota em dobro com reparo automático; serve como sonda de conexão.
 */
export async function testConnection(configInput: AIConfig): Promise<ConnectionTestOutcome> {
  const config = assertAIConfig(configInput);
  const startedAt = performance.now();
  const prompt = buildConnectionPrompt();

  const attempt = await attemptStructured<ConnectionTestResult>(
    config,
    prompt.system,
    prompt.user,
    connectionTestSchema,
    CONNECTION_MAX_OUTPUT_TOKENS,
    CONNECTION_TIMEOUT_MS,
  );

  if (!attempt.ok) {
    throw invalidResponseError(attempt.issues);
  }

  return {
    result: attempt.value,
    meta: metaFor(config, performance.now() - startedAt, false, attempt.routedModel),
  };
}

export { isAIRequestError };
