export const AI_ERROR_CODES = [
  'missing_key',
  'invalid_key',
  'model_not_found',
  'rate_limit',
  'content_blocked',
  'bad_request',
  'provider_unavailable',
  'network',
  'timeout',
  'empty_response',
  'invalid_response',
  'unknown',
] as const;

export type AIErrorCode = (typeof AI_ERROR_CODES)[number];

export interface AIRequestErrorOptions {
  hint?: string;
  status?: number;
  detail?: string;
  cause?: unknown;
}

export interface AIErrorFromHttpOptions {
  /** O 429 veio do provedor upstream do modelo, não da cota da plataforma. */
  upstream?: boolean;
  providerName?: string;
  detail?: string;
  retryAfterSeconds?: number;
}

/** Erro de domínio com mensagem segura para a interface (nunca inclui a chave). */
export class AIRequestError extends Error {
  readonly code: AIErrorCode;
  readonly userMessage: string;
  readonly hint?: string;
  readonly status?: number;
  readonly detail?: string;

  constructor(code: AIErrorCode, userMessage: string, options: AIRequestErrorOptions = {}) {
    super(userMessage, { cause: options.cause });
    this.name = 'AIRequestError';
    this.code = code;
    this.userMessage = userMessage;
    this.hint = options.hint;
    this.status = options.status;
    this.detail = options.detail;
  }
}

export function isAIRequestError(error: unknown): error is AIRequestError {
  return error instanceof AIRequestError;
}

export function toAIRequestError(error: unknown): AIRequestError {
  if (error instanceof AIRequestError) {
    return error;
  }

  const message = error instanceof Error ? error.message : String(error);
  return new AIRequestError('unknown', 'Algo deu errado ao falar com a IA.', {
    hint: 'Tente novamente. Se persistir, troque de provedor ou modelo nas configurações.',
    detail: message.slice(0, 240),
    cause: error,
  });
}

function cleanDetail(message: string): string | undefined {
  const trimmed = message.replace(/\s+/g, ' ').trim();
  return trimmed ? trimmed.slice(0, 280) : undefined;
}

function normalizeWaitSeconds(value: number | undefined): number | undefined {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return Math.max(1, Math.ceil(value));
}

export function aiErrorFromHttp(
  status: number,
  providerMessage: string,
  providerLabel: string,
  options: AIErrorFromHttpOptions = {},
): AIRequestError {
  const detail = cleanDetail(options.detail ?? providerMessage);
  const lower = providerMessage.toLowerCase();

  if (status === 401 || status === 403) {
    return new AIRequestError('invalid_key', `A chave foi recusada pelo ${providerLabel}.`, {
      status,
      detail,
      hint: 'Confira se copiou a chave inteira, se ela está ativa e se pertence ao provedor selecionado.',
    });
  }

  if (
    status === 404 ||
    lower.includes('not found') ||
    lower.includes('does not exist') ||
    lower.includes('unknown model') ||
    lower.includes('is not a valid model')
  ) {
    return new AIRequestError('model_not_found', 'O modelo escolhido não está disponível para esta chave.', {
      status,
      detail,
      hint: 'Confira o nome do modelo ou selecione outro preset. Modelos gratuitos mudam com frequência.',
    });
  }

  if (status === 429) {
    const waitSeconds = normalizeWaitSeconds(options.retryAfterSeconds);

    if (options.upstream) {
      const providerName = options.providerName?.trim();
      const waitHint =
        waitSeconds !== undefined
          ? `Tente novamente em cerca de ${waitSeconds} s ou escolha outro modelo :free.`
          : 'Tente novamente em instantes ou escolha outro modelo :free.';
      return new AIRequestError(
        'rate_limit',
        providerName
          ? `O provedor do modelo (${providerName}) está temporariamente limitado.`
          : 'O provedor do modelo está temporariamente limitado.',
        {
          status,
          detail,
          hint: `Isso não quer dizer que a sua cota do ${providerLabel} acabou: o provedor do modelo está temporariamente limitado. ${waitHint} Cada turno com teste pode fazer 2 requisições ao provedor; ative o modo econômico nas configurações para usar 1 por turno.`,
        },
      );
    }

    const waitHint =
      waitSeconds !== undefined
        ? `Aguarde cerca de ${waitSeconds} s ou a renovação da cota diária.`
        : 'Aguarde alguns minutos ou a renovação da cota diária.';
    return new AIRequestError('rate_limit', `O limite gratuito do ${providerLabel} foi atingido.`, {
      status,
      detail,
      hint: `${waitHint} Cada turno com teste pode fazer 2 requisições ao provedor; ative o modo econômico nas configurações para usar 1 por turno, ou troque de provedor ou modelo.`,
    });
  }

  if (status === 400) {
    // O Google Gemini devolve 400 (e não 401/403) para chave inválida.
    const isInvalidKey =
      lower.includes('api key not valid') ||
      lower.includes('api_key_invalid') ||
      lower.includes('invalid api key') ||
      lower.includes('incorrect api key');
    if (isInvalidKey) {
      return new AIRequestError('invalid_key', `A chave foi recusada pelo ${providerLabel}.`, {
        status,
        detail,
        hint: 'Confira se copiou a chave inteira, se ela está ativa e se pertence ao provedor selecionado.',
      });
    }

    const isSafety = lower.includes('safety') || lower.includes('blocked') || lower.includes('content policy');
    if (isSafety) {
      return new AIRequestError('content_blocked', 'O provedor bloqueou esta resposta pelos filtros de segurança.', {
        status,
        detail,
        hint: 'Reformule a ação com menos violência explícita, tente outro modelo ou outro provedor.',
      });
    }

    return new AIRequestError('bad_request', 'O provedor recusou a requisição.', {
      status,
      detail,
      hint: 'Confira o nome do modelo e tente novamente. Se persistir, escolha outro preset.',
    });
  }

  if (status >= 500) {
    return new AIRequestError('provider_unavailable', `O ${providerLabel} está indisponível no momento.`, {
      status,
      detail,
      hint: 'Tente novamente em alguns instantes ou troque de provedor.',
    });
  }

  return new AIRequestError('unknown', `O ${providerLabel} respondeu com um erro inesperado.`, {
    status,
    detail,
    hint: 'Tente novamente ou troque de provedor/modelo nas configurações.',
  });
}

export function networkError(cause: unknown): AIRequestError {
  return new AIRequestError('network', 'Não foi possível alcançar o provedor.', {
    hint: 'Verifique sua conexão, bloqueadores de conteúdo ou VPN e tente novamente.',
    cause,
  });
}

export function timeoutError(): AIRequestError {
  return new AIRequestError('timeout', 'O provedor demorou demais para responder.', {
    hint: 'Tente novamente. Se demorar sempre, escolha um modelo mais leve.',
  });
}
