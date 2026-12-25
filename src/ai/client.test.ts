import { afterEach, describe, expect, it, vi } from 'vitest';
import { placeholderAdventure, placeholderWorldBundle } from '../content/placeholderWorld';
import { fichaViajantePlaceholder } from '../game/__fixtures__/characterFixture';
import { adjudicarTeste, type ResolucaoTeste } from '../game/adjudicacao';
import { criarEstadoInicial } from '../game/campaign';
import { selecionarContexto } from '../game/contexto';
import { criarRulesetD20Medio } from '../game/rules/d20Medio';
import { requestDmDecision, requestDmOutcome, testConnection } from './client';
import { AIRequestError } from './errors';
import type { AIConfig } from './types';

const GEMINI_CONFIG: AIConfig = {
  provider: 'gemini',
  apiKey: 'chave-gratuita-de-teste',
  model: 'gemini-3.8-flash',
};

const OPENROUTER_CONFIG: AIConfig = {
  provider: 'openrouter',
  apiKey: 'sk-or-v1-teste',
  model: 'z-ai/glm-5.3:free',
};

const OPENROUTER_ROUTER_CONFIG: AIConfig = {
  ...OPENROUTER_CONFIG,
  model: 'openrouter/free',
};

const OPENROUTER_GEMMA_CONFIG: AIConfig = {
  ...OPENROUTER_CONFIG,
  model: 'google/gemma-4-31b-it:free',
};

const VALID_DM = {
  narracao:
    'Odila continua secando o copo, mas os dedos dela param por um instante. Quando finalmente ergue os olhos, há mais cansaço do que surpresa.',
  teste_proposto: { pericia: 'Persuasão', dificuldade: 'media' },
  sugestoes: [
    { rotulo: 'Percepção', acao: 'Reparo no pano que ela usa para secar as mãos.' },
    { rotulo: 'Sem teste', acao: 'Deixo uma moeda de prata no balcão.' },
    { rotulo: 'Intimidação', acao: 'Digo que não saio daqui sem uma resposta.' },
  ],
};

const PARSED_DECISION = {
  ...VALID_DM,
  teste_proposto: { pericia: 'persuasao', dificuldade: 'media' },
};

const VALID_OUTCOME = {
  narracao:
    'Odila solta o pano devagar. O olhar dela pesa um pouco mais que antes, como se você tivesse acertado uma conta que ela preferia manter aberta.',
  sugestoes: VALID_DM.sugestoes,
};

function contextoPadrao(action: string) {
  const estado = criarEstadoInicial(
    fichaViajantePlaceholder,
    placeholderWorldBundle.mundo,
    placeholderAdventure,
  );
  return selecionarContexto({
    bundle: placeholderWorldBundle,
    estado,
    resumoEstado: 'Personagem: Viajante — Batedor nível 1; PV 21/21; Defesa 13.',
    action,
  });
}

function resolucaoPadrao(): ResolucaoTeste {
  const estado = criarEstadoInicial(
    fichaViajantePlaceholder,
    placeholderWorldBundle.mundo,
    placeholderAdventure,
  );
  const ruleset = criarRulesetD20Medio({ roll: () => 12 });
  return adjudicarTeste(ruleset, { pericia: 'percepcao', dificuldade: 'media' }, estado).resolucao;
}

function runDecision(config: AIConfig, input: { action: string }) {
  return requestDmDecision(config, { contexto: contextoPadrao(input.action), action: input.action });
}

function runOutcome(config: AIConfig, input: { action: string }) {
  return requestDmOutcome(config, {
    contexto: contextoPadrao(input.action),
    action: input.action,
    leitura: { narracao: VALID_DM.narracao },
    resolucao: resolucaoPadrao(),
  });
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function geminiPayload(text: string): unknown {
  return {
    candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }],
  };
}

function openRouterPayload(content: string): unknown {
  return {
    choices: [{ finish_reason: 'stop', message: { role: 'assistant', content } }],
  };
}

function openRouterExhausted(model: string, completionTokens = 4096, reasoningTokens = 4096): unknown {
  return {
    model,
    choices: [{ finish_reason: 'length', message: { role: 'assistant', content: '' } }],
    usage: {
      completion_tokens: completionTokens,
      completion_tokens_details: { reasoning_tokens: reasoningTokens },
    },
  };
}

function stubFetch(implementation: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  const mock = vi.fn(implementation);
  vi.stubGlobal('fetch', mock);
  return mock;
}

function parsedBody(init: RequestInit | undefined): Record<string, unknown> {
  return JSON.parse(String(init?.body)) as Record<string, unknown>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('requestDmDecision — Gemini', () => {
  it('chama a API com a chave no cabeçalho, exige JSON e valida o turno em pt-BR', async () => {
    const fetchMock = stubFetch(async () => jsonResponse(geminiPayload(JSON.stringify(VALID_DM))));

    const result = await runDecision(GEMINI_CONFIG, {
      action: 'Pergunto a Odila quem paga para ninguém falar da mina.',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
    );
    expect(String(url)).not.toContain(GEMINI_CONFIG.apiKey);
    const headers = new Headers(init?.headers);
    expect(headers.get('x-goog-api-key')).toBe(GEMINI_CONFIG.apiKey);

    const body = parsedBody(init);
    const generationConfig = body.generationConfig as Record<string, unknown>;
    expect(generationConfig.responseMimeType).toBe('application/json');
    expect(body.systemInstruction).toBeDefined();

    expect(result.data).toEqual(PARSED_DECISION);
    expect(result.meta).toMatchObject({
      provider: 'gemini',
      providerName: 'Google Gemini',
      model: 'gemini-3.8-flash',
      repaired: false,
      logicalCalls: 1,
    });
    expect(JSON.stringify(result.meta)).not.toContain(GEMINI_CONFIG.apiKey);
  });

  it('pede uma única correção quando o modelo devolve JSON fora do contrato', async () => {
    const invalid = { ...VALID_DM, sugestoes: [] };
    const fetchMock = stubFetch(async () => {
      const callIndex = fetchMock.mock.calls.length;
      return jsonResponse(
        geminiPayload(JSON.stringify(callIndex === 1 ? invalid : VALID_DM)),
      );
    });

    const result = await runDecision(GEMINI_CONFIG, { action: 'Observo o salão com atenção.' });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.meta.repaired).toBe(true);
    expect(result.meta.logicalCalls).toBe(2);
    expect(result.data.sugestoes).toHaveLength(3);

    const secondBody = parsedBody(fetchMock.mock.calls[1]?.[1]);
    const contents = secondBody.contents as Array<{ parts: Array<{ text: string }> }>;
    expect(contents[0]?.parts[0]?.text).toContain('Correção obrigatória de formato');
  });

  it('falha com invalid_response quando a correção também não obedece ao contrato', async () => {
    stubFetch(async () => jsonResponse(geminiPayload('não é json')));

    await expect(
      runDecision(GEMINI_CONFIG, { action: 'Deixo uma moeda no balcão.' }),
    ).rejects.toMatchObject({
      name: 'AIRequestError',
      code: 'invalid_response',
    });
  });

  it('mapeia 429 para limite gratuito e 401 para chave inválida', async () => {
    stubFetch(async () =>
      jsonResponse({ error: { code: 429, message: 'Resource exhausted', status: 'RESOURCE_EXHAUSTED' } }, 429),
    );

    await expect(
      runDecision(GEMINI_CONFIG, { action: 'Pergunto sobre o sino.' }),
    ).rejects.toMatchObject({
      code: 'rate_limit',
      status: 429,
    });

    stubFetch(async () => jsonResponse({ error: { code: 401, message: 'API key not valid' } }, 401));

    await expect(
      runDecision(GEMINI_CONFIG, { action: 'Pergunto sobre o sino.' }),
    ).rejects.toMatchObject({
      code: 'invalid_key',
      status: 401,
    });
  });

  it('mapeia bloqueio de segurança sem tentar reparo', async () => {
    const fetchMock = stubFetch(async () =>
      jsonResponse({ promptFeedback: { blockReason: 'SAFETY' } }),
    );

    await expect(
      runDecision(GEMINI_CONFIG, { action: 'Ação violenta demais.' }),
    ).rejects.toMatchObject({
      code: 'content_blocked',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('requestDmDecision — OpenRouter', () => {
  it('usa o endpoint OpenAI-compatible e devolve o turno validado', async () => {
    const fetchMock = stubFetch(async () =>
      jsonResponse(openRouterPayload(JSON.stringify(VALID_DM))),
    );

    const result = await runDecision(OPENROUTER_CONFIG, { action: 'Observo quem entra na taverna.' });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe('https://openrouter.ai/api/v1/chat/completions');
    const headers = new Headers(init?.headers);
    expect(headers.get('authorization')).toBe(`Bearer ${OPENROUTER_CONFIG.apiKey}`);

    const body = parsedBody(init);
    expect(body.model).toBe(OPENROUTER_CONFIG.model);
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(result.data).toEqual(PARSED_DECISION);
    expect(result.meta.providerName).toBe('OpenRouter');
  });

  it('limita o raciocínio e reserva orçamento amplo para o turno', async () => {
    const fetchMock = stubFetch(async () =>
      jsonResponse(openRouterPayload(JSON.stringify(VALID_DM))),
    );

    await runDecision(OPENROUTER_CONFIG, { action: 'Observo o salão com atenção.' });

    const body = parsedBody(fetchMock.mock.calls[0]?.[1]);
    expect(body.max_tokens).toBe(4096);
    expect(body.reasoning).toEqual({ max_tokens: 819 });
  });

  it('tenta de novo sem response_format quando o modelo :free não aceita o modo JSON', async () => {
    const fetchMock = stubFetch(async (_url, init) => {
      const body = parsedBody(init);
      if ('response_format' in body) {
        return jsonResponse(
          { error: { message: 'response_format is not supported by this model', code: 400 } },
          400,
        );
      }
      return jsonResponse(openRouterPayload(JSON.stringify(VALID_DM)));
    });

    const result = await runDecision(OPENROUTER_CONFIG, { action: 'Espero a resposta dela.' });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect('response_format' in parsedBody(fetchMock.mock.calls[0]?.[1])).toBe(true);
    expect('response_format' in parsedBody(fetchMock.mock.calls[1]?.[1])).toBe(false);
    const retryBody = parsedBody(fetchMock.mock.calls[1]?.[1]);
    expect(retryBody.max_tokens).toBe(4096);
    expect(retryBody.reasoning).toEqual({ max_tokens: 819 });
    expect(result.meta.repaired).toBe(false);
    expect(result.data.narracao).toBe(VALID_DM.narracao);
  });

  it('repete sem o controle de raciocínio quando o modelo o recusa', async () => {
    const fetchMock = stubFetch(async (_url, init) => {
      const body = parsedBody(init);
      if ('reasoning' in body) {
        return jsonResponse(
          { error: { message: 'reasoning is not supported by this model', code: 400 } },
          400,
        );
      }
      return jsonResponse(openRouterPayload(JSON.stringify(VALID_DM)));
    });

    const result = await runDecision(OPENROUTER_CONFIG, { action: 'Espero a resposta dela.' });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(parsedBody(fetchMock.mock.calls[0]?.[1]).reasoning).toEqual({ max_tokens: 819 });
    const retryBody = parsedBody(fetchMock.mock.calls[1]?.[1]);
    expect('reasoning' in retryBody).toBe(false);
    expect(retryBody.response_format).toEqual({ type: 'json_object' });
    expect(retryBody.max_tokens).toBe(4096);
    expect(result.data).toEqual(PARSED_DECISION);
  });

  it('explica quando o raciocínio consumiu todo o orçamento de resposta', async () => {
    stubFetch(async () =>
      jsonResponse({
        model: 'nvidia/nemotron-3.5-super-vl:free',
        choices: [{ finish_reason: 'length', message: { role: 'assistant', content: '' } }],
        usage: {
          completion_tokens: 1600,
          completion_tokens_details: { reasoning_tokens: 1598 },
        },
      }),
    );

    const error = await runDecision(OPENROUTER_ROUTER_CONFIG, {
      action: 'Pergunto sobre o sino.',
    }).then(
      () => null,
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(AIRequestError);
    const aiError = error as AIRequestError;
    expect(aiError.code).toBe('empty_response');
    expect(aiError.userMessage).toMatch(/gastou todo o limite.*pensando/i);
    expect(aiError.hint).toMatch(/outro modelo :free/);
    expect(aiError.detail).toContain('finish_reason=length');
    expect(aiError.detail).toContain('reasoning_tokens=1598');
    expect(aiError.detail).toContain('model=nvidia/nemotron-3.5-super-vl:free');
  });

  it('usa orçamento ampliado e effort mínimo na primeira chamada ao roteador openrouter/free', async () => {
    const fetchMock = stubFetch(async () =>
      jsonResponse({
        model: 'liquid/lfm-3-1.7b:free',
        choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(VALID_DM) } }],
        usage: { completion_tokens: 900, completion_tokens_details: { reasoning_tokens: 120 } },
      }),
    );

    const result = await runDecision(OPENROUTER_ROUTER_CONFIG, { action: 'Observo o salão.' });

    const body = parsedBody(fetchMock.mock.calls[0]?.[1]);
    expect(body.model).toBe('openrouter/free');
    expect(body.max_tokens).toBe(8192);
    expect(body.reasoning).toEqual({ effort: 'minimal' });
    expect(result.data).toEqual(PARSED_DECISION);
    expect(result.meta.routedModel).toBe('liquid/lfm-3-1.7b:free');
  });

  it('tenta de novo com effort low quando o roteador esgota o limite pensando', async () => {
    const fetchMock = stubFetch(async (_url, init) => {
      const body = parsedBody(init);
      const reasoning = body.reasoning as { effort?: string } | undefined;
      if (reasoning?.effort === 'minimal') {
        return jsonResponse(openRouterExhausted('liquid/lfm-3-1.7b:free'));
      }
      return jsonResponse({
        model: 'liquid/lfm-3-1.7b:free',
        choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(VALID_DM) } }],
      });
    });

    const result = await runDecision(OPENROUTER_ROUTER_CONFIG, { action: 'Pergunto sobre o sino.' });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retryBody = parsedBody(fetchMock.mock.calls[1]?.[1]);
    expect(retryBody.max_tokens).toBe(8192);
    expect(retryBody.reasoning).toEqual({ effort: 'low' });
    expect(result.data).toEqual(PARSED_DECISION);
  });

  it('desce a escada de raciocínio e só desiste após esgotar as tentativas internas', async () => {
    const fetchMock = stubFetch(async (_url, init) => {
      const body = parsedBody(init);
      const reasoning = body.reasoning as { effort?: string } | undefined;
      if (reasoning?.effort === 'none') {
        return jsonResponse(
          { error: { message: 'reasoning effort none is not allowed: reasoning is mandatory', code: 400 } },
          400,
        );
      }
      return jsonResponse(openRouterExhausted('liquid/lfm-3-1.7b:free'));
    });

    const error = await runDecision(OPENROUTER_ROUTER_CONFIG, {
      action: 'Pergunto sobre o sino.',
    }).then(
      () => null,
      (caught: unknown) => caught,
    );

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(parsedBody(fetchMock.mock.calls[2]?.[1]).reasoning).toEqual({ effort: 'none' });
    expect('reasoning' in parsedBody(fetchMock.mock.calls[3]?.[1])).toBe(false);
    expect(error).toBeInstanceOf(AIRequestError);
    const aiError = error as AIRequestError;
    expect(aiError.code).toBe('empty_response');
    expect(aiError.detail).toContain('model=liquid/lfm-3-1.7b:free');
    expect(aiError.detail).toContain('reasoning_tokens=4096');
  });

  it('reduz max_tokens quando o modelo roteado rejeita o orçamento ampliado', async () => {
    const fetchMock = stubFetch(async (_url, init) => {
      const body = parsedBody(init);
      if (Number(body.max_tokens) > 4096) {
        return jsonResponse(
          { error: { message: 'max_tokens must be less than or equal to 4096 for this model', code: 400 } },
          400,
        );
      }
      return jsonResponse(openRouterPayload(JSON.stringify(VALID_DM)));
    });

    const result = await runDecision(OPENROUTER_ROUTER_CONFIG, { action: 'Observo o salão.' });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retryBody = parsedBody(fetchMock.mock.calls[1]?.[1]);
    expect(retryBody.max_tokens).toBe(4096);
    expect(retryBody.reasoning).toEqual({ effort: 'minimal' });
    expect(result.data).toEqual(PARSED_DECISION);
  });

  it('amplia o orçamento com effort low na nova tentativa de modelo não roteador', async () => {
    const fetchMock = stubFetch(async (_url, init) => {
      const body = parsedBody(init);
      if (Number(body.max_tokens) === 4096) {
        return jsonResponse(openRouterExhausted('nvidia/nemotron-3.5-super-vl:free', 1600, 1598));
      }
      return jsonResponse(openRouterPayload(JSON.stringify(VALID_DM)));
    });

    const result = await runDecision(OPENROUTER_CONFIG, { action: 'Pergunto sobre o sino.' });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retryBody = parsedBody(fetchMock.mock.calls[1]?.[1]);
    expect(retryBody.max_tokens).toBe(8192);
    expect(retryBody.reasoning).toEqual({ effort: 'low' });
    expect(result.data).toEqual(PARSED_DECISION);
  });

  it('mantém a mensagem genérica quando não houve consumo de raciocínio', async () => {
    stubFetch(async () =>
      jsonResponse({
        choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: '' } }],
        usage: { completion_tokens: 0, completion_tokens_details: { reasoning_tokens: 0 } },
      }),
    );

    await expect(
      runDecision(OPENROUTER_CONFIG, { action: 'Pergunto sobre o sino.' }),
    ).rejects.toMatchObject({
      code: 'empty_response',
      userMessage: 'O Mestre respondeu sem texto.',
    });
  });

  it('trata 429 do provedor upstream sem acusar a cota diária do OpenRouter', async () => {
    stubFetch(async () =>
      jsonResponse(
        {
          error: {
            message: 'Provider returned error',
            code: 429,
            metadata: {
              raw: 'google/gemma-4-31b-it:free is temporarily rate-limited upstream. Please retry shortly, or add your own key to accumulate your rate limits.',
              provider_name: 'Google AI Studio',
            },
          },
        },
        429,
        { 'Retry-After': '30' },
      ),
    );

    const error = await runDecision(OPENROUTER_GEMMA_CONFIG, {
      action: 'Pergunto sobre o sino.',
    }).then(
      () => null,
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(AIRequestError);
    const aiError = error as AIRequestError;
    expect(aiError.code).toBe('rate_limit');
    expect(aiError.status).toBe(429);
    expect(aiError.userMessage).toBe(
      'O provedor do modelo (Google AI Studio) está temporariamente limitado.',
    );
    expect(aiError.userMessage).not.toMatch(/limite gratuito do OpenRouter/i);
    expect(aiError.hint).toMatch(/não quer dizer que a sua cota do OpenRouter acabou/i);
    expect(aiError.hint).toMatch(/30 s/);
    expect(aiError.hint).toMatch(/outro modelo :free/);
    expect(aiError.detail).toContain('temporarily rate-limited upstream');
    expect(aiError.detail).toContain('Google AI Studio');
    expect(aiError.detail).not.toContain(OPENROUTER_CONFIG.apiKey);
  });

  it('mantém a mensagem de cota para 429 da plataforma OpenRouter', async () => {
    stubFetch(async () =>
      jsonResponse(
        {
          error: {
            code: 429,
            message: 'Rate limit exceeded: free-models-per-day.',
            metadata: { error_type: 'rate_limit_exceeded' },
          },
        },
        429,
      ),
    );

    const error = await runDecision(OPENROUTER_CONFIG, {
      action: 'Pergunto sobre o sino.',
    }).then(
      () => null,
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(AIRequestError);
    const aiError = error as AIRequestError;
    expect(aiError.code).toBe('rate_limit');
    expect(aiError.userMessage).toBe('O limite gratuito do OpenRouter foi atingido.');
    expect(aiError.hint).toMatch(/Aguarde alguns minutos/);
    expect(aiError.detail).toContain('free-models-per-day');
  });

  it('classifica 429 dentro de HTTP 200 como limite do provedor upstream', async () => {
    stubFetch(async () =>
      jsonResponse({
        error: {
          message: 'Provider returned error',
          code: 429,
          metadata: {
            raw: 'google/gemma-4-31b-it:free is temporarily rate-limited upstream.',
            provider_name: 'Google AI Studio',
          },
        },
      }),
    );

    await expect(
      runDecision(OPENROUTER_GEMMA_CONFIG, { action: 'Pergunto sobre o sino.' }),
    ).rejects.toMatchObject({
      code: 'rate_limit',
      userMessage: 'O provedor do modelo (Google AI Studio) está temporariamente limitado.',
    });
  });

  it('converte erro 400 de modelo inválido em model_not_found', async () => {
    stubFetch(async () =>
      jsonResponse({ error: { message: 'z-ai/modelo-inexistente is not a valid model ID', code: 400 } }, 400),
    );

    await expect(
      runDecision(OPENROUTER_CONFIG, { action: 'Pergunto sobre o sino.' }),
    ).rejects.toMatchObject({
      code: 'model_not_found',
    });
  });
});

describe('requestDmOutcome e etapas separadas', () => {
  it('envia o resultado mecânico já decidido e valida desfecho sem campo de teste', async () => {
    const fetchMock = stubFetch(async () => jsonResponse(geminiPayload(JSON.stringify(VALID_OUTCOME))));

    const result = await runOutcome(GEMINI_CONFIG, { action: 'Observo o salão com atenção.' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.data).toEqual(VALID_OUTCOME);
    expect(result.meta).toMatchObject({ repaired: false, logicalCalls: 1 });
    const body = parsedBody(fetchMock.mock.calls[0]?.[1]);
    const contents = body.contents as Array<{ parts: Array<{ text: string }> }>;
    const userText = contents[0]?.parts[0]?.text ?? '';
    expect(userText).toContain('Resultado mecânico');
    expect(userText).toContain('d20 12');
    expect(userText).toContain('total 16');
    expect(userText).toContain('Sucesso');
    expect(userText).toContain(VALID_DM.narracao);
    expect(JSON.stringify(body.systemInstruction)).toContain('Não proponha teste');
  });

  it('faz no máximo um reparo de formato na etapa de desfecho', async () => {
    const fetchMock = stubFetch(async () => {
      const callIndex = fetchMock.mock.calls.length;
      return jsonResponse(
        geminiPayload(
          JSON.stringify(callIndex === 1 ? { narracao: VALID_OUTCOME.narracao, sugestoes: [] } : VALID_OUTCOME),
        ),
      );
    });

    const result = await runOutcome(GEMINI_CONFIG, { action: 'Observo o salão com atenção.' });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.meta).toMatchObject({ repaired: true, logicalCalls: 2 });
    const repairBody = parsedBody(fetchMock.mock.calls[1]?.[1]);
    const contents = repairBody.contents as Array<{ parts: Array<{ text: string }> }>;
    expect(contents[0]?.parts[0]?.text).toContain('etapa de desfecho');
    expect(contents[0]?.parts[0]?.text).toContain('não inclua "teste_proposto"');
  });

  it('rejeita perícia fora do catálogo após o reparo único, sem aceitar texto livre', async () => {
    const invalida = { ...VALID_DM, teste_proposto: { pericia: 'Religião', dificuldade: 'media' } };
    const fetchMock = stubFetch(async () => jsonResponse(geminiPayload(JSON.stringify(invalida))));

    const error = await runDecision(GEMINI_CONFIG, { action: 'Pergunto sobre o sino.' }).then(
      () => null,
      (caught: unknown) => caught,
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(error).toBeInstanceOf(AIRequestError);
    const aiError = error as AIRequestError;
    expect(aiError.code).toBe('invalid_response');
    expect(aiError.detail).toContain('Perícia inválida');
    expect(aiError.detail).toContain('percepcao');
  });

  it('conta chamadas lógicas e latência por etapa sem expor a chave', async () => {
    const fetchMock = stubFetch(async () => jsonResponse(openRouterPayload(JSON.stringify(VALID_OUTCOME))));

    const result = await runOutcome(OPENROUTER_CONFIG, { action: 'Pergunto sobre o sino.' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.meta.logicalCalls).toBe(1);
    expect(result.meta.latencyMs).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(result.meta)).not.toContain(OPENROUTER_CONFIG.apiKey);
  });
});

describe('testConnection e validação de configuração', () => {
  it('valida uma conexão gratuita com JSON mínimo', async () => {
    stubFetch(async () =>
      jsonResponse(geminiPayload(JSON.stringify({ ok: true, mensagem: 'O Mestre está pronto.' }))),
    );

    const outcome = await testConnection(GEMINI_CONFIG);

    expect(outcome.result).toEqual({ ok: true, mensagem: 'O Mestre está pronto.' });
    expect(outcome.meta.repaired).toBe(false);
    expect(outcome.meta.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('envia orçamento maior e teto de raciocínio também no teste de conexão OpenRouter', async () => {
    const fetchMock = stubFetch(async () =>
      jsonResponse({
        choices: [
          {
            finish_reason: 'stop',
            message: { role: 'assistant', content: JSON.stringify({ ok: true, mensagem: 'O Mestre está pronto.' }) },
          },
        ],
      }),
    );

    const outcome = await testConnection(OPENROUTER_CONFIG);

    const body = parsedBody(fetchMock.mock.calls[0]?.[1]);
    expect(body.max_tokens).toBe(2048);
    expect(body.reasoning).toEqual({ max_tokens: 410 });
    expect(outcome.result).toEqual({ ok: true, mensagem: 'O Mestre está pronto.' });
  });

  it('usa orçamento ampliado e effort mínimo no teste de conexão do roteador openrouter/free', async () => {
    const fetchMock = stubFetch(async () =>
      jsonResponse(openRouterPayload(JSON.stringify({ ok: true, mensagem: 'O Mestre está pronto.' }))),
    );

    await testConnection(OPENROUTER_ROUTER_CONFIG);

    const body = parsedBody(fetchMock.mock.calls[0]?.[1]);
    expect(body.max_tokens).toBe(4096);
    expect(body.reasoning).toEqual({ effort: 'minimal' });
  });

  it('recusa configurar sem chave antes de chamar a rede', async () => {
    const fetchMock = stubFetch(async () => jsonResponse({}));

    await expect(
      runDecision({ ...GEMINI_CONFIG, apiKey: '   ' }, { action: 'Olho ao redor.' }),
    ).rejects.toBeInstanceOf(AIRequestError);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('transforma falha de rede em erro compreensível', async () => {
    stubFetch(async () => {
      throw new TypeError('Failed to fetch');
    });

    await expect(
      runDecision(GEMINI_CONFIG, { action: 'Olho ao redor.' }),
    ).rejects.toMatchObject({
      code: 'network',
    });
  });
});
