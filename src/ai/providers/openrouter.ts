import { AIRequestError, aiErrorFromHttp } from '../errors';
import { extractProviderMessage, isRecord, postJson, type JsonHttpResponse } from '../http';
import type { JsonGenerationRequest, JsonGenerationResult } from '../types';
import { DEFAULT_TIMEOUT_MS, type AIProviderAdapter } from './types';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_LABEL = 'OpenRouter';
const ROUTER_MODEL = 'openrouter/free';
// No OpenRouter, tokens de raciocínio contam dentro de max_tokens. 20% equivale
// a "low" nos modelos que só aceitam effort e reserva a maior parte para o texto.
const REASONING_BUDGET_RATIO = 0.2;

interface OpenRouterErrorInfo {
  message: string;
  detail: string;
  upstream: boolean;
  providerName?: string;
  retryAfterSeconds?: number;
}

function messageMentionsJsonMode(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('response_format') ||
    lower.includes('structured') ||
    lower.includes('json mode') ||
    lower.includes('json_object')
  );
}

function messageMentionsReasoning(message: string): boolean {
  const lower = message.toLowerCase();
  return lower.includes('reasoning') || lower.includes('thinking');
}

function messageMentionsMaxTokens(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('max_tokens') ||
    lower.includes('max_completion_tokens') ||
    lower.includes('max completion tokens') ||
    lower.includes('maximum tokens') ||
    lower.includes('too many tokens') ||
    lower.includes('context length')
  );
}

function stringValue(record: Record<string, unknown> | null | undefined, key: string): string | undefined {
  if (!record) {
    return undefined;
  }
  const value = record[key];
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return undefined;
}

function parseRetryAfterSeconds(headers: Headers): number | undefined {
  const raw = headers.get('retry-after');
  if (!raw) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds > 0) {
    return seconds;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    const diffSeconds = (dateMs - Date.now()) / 1000;
    if (diffSeconds > 0) {
      return diffSeconds;
    }
  }
  return undefined;
}

function extractOpenRouterError(
  data: unknown,
  text: string,
  headers: Headers,
  status: number,
): OpenRouterErrorInfo {
  const fallback = status >= 500 ? 'Erro desconhecido do OpenRouter.' : 'Erro do provedor.';
  const message = extractProviderMessage(data, text, fallback);
  const errorRecord = isRecord(data) && isRecord(data.error) ? data.error : null;
  const metadata = isRecord(errorRecord?.metadata) ? errorRecord.metadata : null;
  const providerName = stringValue(metadata, 'provider_name');
  const providerCode = stringValue(metadata, 'provider_code');
  const rawUpstream = stringValue(metadata, 'raw');
  const hasProviderMetadata = Boolean(providerName || providerCode || rawUpstream);
  // O OpenRouter devolve 429 tanto para as próprias cotas quanto para limites
  // temporários do provedor upstream. provider_* / raw e a mensagem genérica
  // "Provider returned error" indicam a segunda origem.
  const upstream =
    status === 429 &&
    (hasProviderMetadata || message.toLowerCase().includes('provider returned error'));

  const parts: string[] = [];
  const addPart = (value: string | undefined) => {
    if (!value) {
      return;
    }
    const clean = value.replace(/\s+/g, ' ').trim();
    if (clean && !parts.includes(clean)) {
      parts.push(clean);
    }
  };

  addPart(message);
  if (upstream) {
    addPart(providerName);
    addPart(rawUpstream);
    if (!rawUpstream && providerCode) {
      addPart(`provider_code=${providerCode}`);
    }
  }

  return {
    message,
    detail: parts.join(' · '),
    upstream,
    providerName,
    retryAfterSeconds: parseRetryAfterSeconds(headers),
  };
}

function reasoningBudgetFor(maxOutputTokens: number): number {
  return Math.max(1, Math.round(maxOutputTokens * REASONING_BUDGET_RATIO));
}

/**
 * Orçamento ampliado para modelos gratuitos: o dobro do pedido, limitado a
 * 8192. O teto público do modelo que o roteador sorteou no relato real
 * (`liquid/lfm-3-1.7b:free`) é 8192 tokens de saída, e o teto do roteador em si
 * não é publicado; pedidos acima do teto do modelo atendente voltam 400 e a
 * escada reduz para a base. Ampliar mais só alongaria o raciocínio de um
 * modelo que já ignora limites, sem garantir texto.
 */
function boostedTokens(baseTokens: number): number {
  return baseTokens > 8192 ? baseTokens : Math.min(8192, baseTokens * 2);
}

type ReasoningControl =
  | { kind: 'capped' }
  | { kind: 'effort'; effort: 'minimal' | 'low' | 'none' }
  | { kind: 'off' };

interface AttemptStage {
  maxTokens: number;
  reasoning: ReasoningControl;
}

function reasoningPayload(control: ReasoningControl, baseTokens: number): Record<string, unknown> | undefined {
  switch (control.kind) {
    case 'capped':
      return { max_tokens: reasoningBudgetFor(baseTokens) };
    case 'effort':
      return { effort: control.effort };
    case 'off':
      return undefined;
  }
}

/**
 * Escada de tentativas HTTP dentro de uma chamada lógica. O roteador
 * `openrouter/free` sorteia modelos com raciocínio obrigatório que podem
 * ignorar `reasoning.max_tokens` e consumir todo o orçamento pensando;
 * por isso ele começa com `effort: 'minimal'` e orçamento ampliado.
 * Modelos nomeados mantêm o comportamento atual na primeira tentativa e só
 * descem a escada se esgotarem o limite pensando. O preset permanece no
 * catálogo: se todas as tentativas falharem, o erro explica o que houve.
 */
function buildAttemptStages(request: JsonGenerationRequest): AttemptStage[] {
  const base = request.maxOutputTokens;
  const boosted = boostedTokens(base);
  if (request.model.trim() === ROUTER_MODEL) {
    return [
      { maxTokens: boosted, reasoning: { kind: 'effort', effort: 'minimal' } },
      { maxTokens: boosted, reasoning: { kind: 'effort', effort: 'low' } },
      { maxTokens: boosted, reasoning: { kind: 'effort', effort: 'none' } },
      { maxTokens: boosted, reasoning: { kind: 'off' } },
    ];
  }
  return [
    { maxTokens: base, reasoning: { kind: 'capped' } },
    { maxTokens: boosted, reasoning: { kind: 'effort', effort: 'low' } },
    { maxTokens: boosted, reasoning: { kind: 'effort', effort: 'minimal' } },
    { maxTokens: boosted, reasoning: { kind: 'off' } },
  ];
}

/** Teto de requisições HTTP por chamada lógica neste adaptador. */
const MAX_HTTP_ATTEMPTS = 6;

function extractMessageText(message: Record<string, unknown>): string {
  const content = message.content;

  if (typeof content === 'string') {
    return content.trim();
  }

  if (Array.isArray(content)) {
    return content
      .filter(isRecord)
      .map((part) => (typeof part.text === 'string' ? part.text : ''))
      .join('')
      .trim();
  }

  return '';
}

function numericField(record: Record<string, unknown> | null | undefined, key: string): number | undefined {
  if (!record) {
    return undefined;
  }
  const value = record[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function extractUsage(data: Record<string, unknown>): {
  completionTokens?: number;
  reasoningTokens?: number;
} {
  const usage = isRecord(data.usage) ? data.usage : null;
  const completionTokens = numericField(usage, 'completion_tokens');
  const completionDetails =
    usage && isRecord(usage.completion_tokens_details) ? usage.completion_tokens_details : null;
  const outputDetails = usage && isRecord(usage.output_tokens_details) ? usage.output_tokens_details : null;
  const reasoningTokens =
    numericField(completionDetails, 'reasoning_tokens') ?? numericField(outputDetails, 'reasoning_tokens');
  return { completionTokens, reasoningTokens };
}

async function generateWithOpenRouter(request: JsonGenerationRequest): Promise<JsonGenerationResult> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${request.apiKey}`,
    'X-Title': 'Vigilia',
  };

  const timeoutMs = request.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const baseTokens = request.maxOutputTokens;
  const stages = buildAttemptStages(request);

  let stageIndex = 0;
  let includeResponseFormat = true;
  let reasoningOff = false;
  let reducedToBase = false;
  let lastResponse: JsonHttpResponse | null = null;

  for (let attempt = 0; attempt < MAX_HTTP_ATTEMPTS; attempt += 1) {
    const stage = stages[stageIndex]!;
    const maxTokens = reducedToBase ? baseTokens : stage.maxTokens;
    const reasoning = reasoningOff ? undefined : reasoningPayload(stage.reasoning, baseTokens);

    const payload: Record<string, unknown> = {
      model: request.model,
      messages: [
        { role: 'system', content: request.system },
        { role: 'user', content: request.user },
      ],
      temperature: 0.85,
      max_tokens: maxTokens,
    };
    if (reasoning) {
      payload.reasoning = reasoning;
    }
    if (includeResponseFormat) {
      payload.response_format = { type: 'json_object' };
    }

    const response: JsonHttpResponse = await postJson(OPENROUTER_URL, headers, payload, timeoutMs);
    lastResponse = response;

    if (response.status === 400) {
      const message = extractProviderMessage(response.data, response.text, '');

      // Alguns modelos :free não aceitam o modo JSON: remove só esse campo e
      // repete o mesmo estágio (decisão D-018, comportamento preservado).
      if (includeResponseFormat && messageMentionsJsonMode(message)) {
        includeResponseFormat = false;
        continue;
      }

      // Controle de raciocínio recusado (inclusive `effort: 'none'` em modelo
      // de raciocínio obrigatório): repete sem o campo, no mesmo orçamento.
      if (reasoning && messageMentionsReasoning(message)) {
        reasoningOff = true;
        continue;
      }

      // Orçamento ampliado acima do teto do modelo atendente: volta à base.
      if (!reducedToBase && maxTokens > baseTokens && messageMentionsMaxTokens(message)) {
        reducedToBase = true;
        continue;
      }

      break;
    }

    if (!response.ok) {
      const info = extractOpenRouterError(response.data, response.text, response.headers, response.status);
      throw aiErrorFromHttp(response.status, info.message, OPENROUTER_LABEL, {
        upstream: info.upstream,
        providerName: info.providerName,
        detail: info.detail,
        retryAfterSeconds: info.retryAfterSeconds,
      });
    }

    if (!isRecord(response.data)) {
      throw new AIRequestError('empty_response', 'O OpenRouter respondeu em um formato inesperado.', {
        hint: 'Tente novamente ou troque de modelo.',
      });
    }

    const data = response.data;
    const routedModel =
      typeof data.model === 'string' && data.model.trim() ? data.model.trim() : undefined;

    // Alguns provedores parceiros devolvem erro dentro de um HTTP 200.
    if (data.error != null) {
      const errorRecord = isRecord(data.error) ? data.error : null;
      const rawCode = errorRecord?.code;
      const parsedCode =
        typeof rawCode === 'number'
          ? rawCode
          : typeof rawCode === 'string' && /^\d+$/.test(rawCode.trim())
            ? Number(rawCode)
            : Number.NaN;
      const status =
        Number.isFinite(parsedCode) && parsedCode >= 400 && parsedCode <= 599 ? parsedCode : 502;
      const info = extractOpenRouterError(data, response.text, response.headers, status);
      throw aiErrorFromHttp(status, info.message, OPENROUTER_LABEL, {
        upstream: info.upstream,
        providerName: info.providerName,
        detail: info.detail,
        retryAfterSeconds: info.retryAfterSeconds,
      });
    }

    const choices = data.choices;
    if (!Array.isArray(choices) || choices.length === 0) {
      throw new AIRequestError('empty_response', 'O OpenRouter respondeu sem escolhas de texto.', {
        hint: 'Tente novamente ou escolha outro modelo :free.',
      });
    }

    const firstChoice: unknown = choices[0];
    if (!isRecord(firstChoice) || !isRecord(firstChoice.message)) {
      throw new AIRequestError('empty_response', 'O OpenRouter respondeu em um formato inesperado.', {
        hint: 'Tente novamente ou escolha outro modelo :free.',
      });
    }

    const finishReason = typeof firstChoice.finish_reason === 'string' ? firstChoice.finish_reason : '';
    const refusal = firstChoice.message.refusal;
    if (typeof refusal === 'string' && refusal.trim()) {
      throw new AIRequestError('content_blocked', 'O provedor bloqueou esta resposta.', {
        detail: refusal.slice(0, 200),
        hint: 'Reformule a ação ou escolha outro modelo :free.',
      });
    }

    if (finishReason === 'content_filter') {
      throw new AIRequestError('content_blocked', 'O provedor bloqueou esta resposta pelos filtros de conteúdo.', {
        hint: 'Reformule a ação ou escolha outro modelo :free.',
      });
    }

    const text = extractMessageText(firstChoice.message);

    if (text) {
      return routedModel ? { text, routedModel } : { text };
    }

    const { completionTokens, reasoningTokens } = extractUsage(data);
    const model = routedModel ?? request.model;
    const reasoningExhausted =
      finishReason === 'length' &&
      reasoningTokens !== undefined &&
      reasoningTokens > 0 &&
      (completionTokens === undefined || completionTokens - reasoningTokens <= 4);

    if (!reasoningExhausted) {
      throw new AIRequestError('empty_response', 'O Mestre respondeu sem texto.', {
        detail: finishReason ? `finish_reason=${finishReason}` : undefined,
        hint: 'Tente novamente. Se acontecer sempre, escolha outro modelo :free.',
      });
    }

    // O modelo gastou todo o orçamento pensando: desce um degrau da escada
    // (mais orçamento e/ou raciocínio mais curto) se ainda houver tentativas.
    // Estágios "sem raciocínio" são pulados se esse modo já foi tentado via
    // recusa em HTTP 400, para não repetir o mesmo payload.
    let nextStage = stageIndex + 1;
    while (nextStage < stages.length && stages[nextStage]!.reasoning.kind === 'off' && reasoningOff) {
      nextStage += 1;
    }
    if (nextStage < stages.length && attempt < MAX_HTTP_ATTEMPTS - 1) {
      stageIndex = nextStage;
      reasoningOff = false;
      continue;
    }

    const detailParts = [`finish_reason=${finishReason}`];
    if (completionTokens !== undefined) {
      detailParts.push(`completion_tokens=${completionTokens}`);
    }
    detailParts.push(`reasoning_tokens=${reasoningTokens}`);
    detailParts.push(`model=${model}`);
    throw new AIRequestError(
      'empty_response',
      'O modelo gastou todo o limite de resposta pensando e não sobrou texto.',
      {
        detail: detailParts.join(' · '),
        hint: 'Escolha outro modelo :free — este usa raciocínio longo. No roteador, tentar de novo pode sortear outro modelo.',
      },
    );
  }

  // Só sai do laço se um 400 não pôde ser adaptado dentro do teto de tentativas:
  // preserva a classificação HTTP original (ex.: modelo inválido).
  if (lastResponse && lastResponse.status === 400) {
    const info = extractOpenRouterError(lastResponse.data, lastResponse.text, lastResponse.headers, 400);
    throw aiErrorFromHttp(400, info.message, OPENROUTER_LABEL, {
      upstream: info.upstream,
      providerName: info.providerName,
      detail: info.detail,
      retryAfterSeconds: info.retryAfterSeconds,
    });
  }
  throw new AIRequestError('bad_request', 'O provedor recusou a requisição.', {
    hint: 'Confira o nome do modelo e tente novamente. Se persistir, escolha outro preset.',
  });
}

export const openRouterProvider: AIProviderAdapter = {
  id: 'openrouter',
  generateJson: generateWithOpenRouter,
};
