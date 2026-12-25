import { describe, expect, it } from 'vitest';
import { AIRequestError, aiErrorFromHttp, toAIRequestError } from './errors';

describe('aiErrorFromHttp', () => {
  it('reconhece chave inválida tanto em 401/403 quanto no 400 do Gemini', () => {
    const unauthorized = aiErrorFromHttp(401, 'Unauthorized', 'OpenRouter');
    const forbidden = aiErrorFromHttp(403, 'Forbidden', 'Google Gemini');
    const geminiBadKey = aiErrorFromHttp(400, 'API key not valid. Please pass a valid API key.', 'Google Gemini');
    const openRouterBadKey = aiErrorFromHttp(400, 'Incorrect API key provided.', 'OpenRouter');

    for (const error of [unauthorized, forbidden, geminiBadKey, openRouterBadKey]) {
      expect(error).toBeInstanceOf(AIRequestError);
      expect(error.code).toBe('invalid_key');
      expect(error.userMessage).toMatch(/chave foi recusada/);
      expect(error.hint).toMatch(/copiou a chave inteira/);
    }
  });

  it('não confunde erro genérico de 400 com chave inválida', () => {
    const error = aiErrorFromHttp(400, 'Invalid JSON payload received.', 'Google Gemini');

    expect(error.code).toBe('bad_request');
    expect(error.userMessage).toBe('O provedor recusou a requisição.');
  });

  it('identifica bloqueio de segurança em 400', () => {
    const error = aiErrorFromHttp(400, 'Request blocked by content policy.', 'Google Gemini');

    expect(error.code).toBe('content_blocked');
  });

  it('traduz cota (429) e modelo inexistente (404)', () => {
    const rateLimit = aiErrorFromHttp(429, 'Quota exceeded', 'Google Gemini');
    const notFound = aiErrorFromHttp(404, 'models/xyz is not found', 'Google Gemini');

    expect(rateLimit.code).toBe('rate_limit');
    expect(rateLimit.userMessage).toBe('O limite gratuito do Google Gemini foi atingido.');
    expect(rateLimit.hint).toMatch(/Aguarde alguns minutos/);
    expect(notFound.code).toBe('model_not_found');
    expect(notFound.userMessage).toBe('O modelo escolhido não está disponível para esta chave.');
  });

  it('traduz indisponibilidade do provedor (5xx) e corta detalhes longos', () => {
    const longMessage = 'x'.repeat(500);
    const error = aiErrorFromHttp(503, longMessage, 'OpenRouter');

    expect(error.code).toBe('provider_unavailable');
    expect(error.detail).toHaveLength(280);
  });

  it('normaliza erros desconhecidos sem expor a chave', () => {
    const normalized = toAIRequestError(new Error('falha interna'));

    expect(normalized.code).toBe('unknown');
    expect(normalized.userMessage).toBe('Algo deu errado ao falar com a IA.');
    expect(normalized.detail).toBe('falha interna');
  });

  it('diferencia limite do provedor upstream de cota do OpenRouter em 429', () => {
    const upstream = aiErrorFromHttp(429, 'Provider returned error', 'OpenRouter', {
      upstream: true,
      providerName: 'Google AI Studio',
      detail:
        'Provider returned error · Google AI Studio · google/gemma-4-31b-it:free is temporarily rate-limited upstream.',
      retryAfterSeconds: 30,
    });

    expect(upstream.code).toBe('rate_limit');
    expect(upstream.status).toBe(429);
    expect(upstream.userMessage).toBe(
      'O provedor do modelo (Google AI Studio) está temporariamente limitado.',
    );
    expect(upstream.userMessage).not.toMatch(/limite gratuito/i);
    expect(upstream.hint).toMatch(/não quer dizer que a sua cota do OpenRouter acabou/i);
    expect(upstream.hint).toMatch(/30 s/);
    expect(upstream.detail).toContain('temporarily rate-limited upstream');
    expect(upstream.detail).toContain('Google AI Studio');
    expect(upstream.hint).toContain('2 requisições');
    expect(upstream.hint).toContain('modo econômico');
  });

  it('dá mensagem clara para 429 upstream mesmo sem nome do provedor', () => {
    const upstream = aiErrorFromHttp(429, 'Rate limit exceeded', 'OpenRouter', {
      upstream: true,
      retryAfterSeconds: 12,
    });

    expect(upstream.userMessage).toBe('O provedor do modelo está temporariamente limitado.');
    expect(upstream.hint).toMatch(/12 s/);
    expect(upstream.hint).toMatch(/outro modelo :free/);
  });

  it('mantém a mensagem de cota para 429 da plataforma e cita o Retry-After quando presente', () => {
    const limited = aiErrorFromHttp(429, 'Rate limit exceeded', 'OpenRouter', { retryAfterSeconds: 45 });

    expect(limited.code).toBe('rate_limit');
    expect(limited.userMessage).toBe('O limite gratuito do OpenRouter foi atingido.');
    expect(limited.hint).toMatch(/45 s/);
    expect(limited.hint).toMatch(/troque de provedor ou modelo/);
    expect(limited.hint).toContain('2 requisições');
    expect(limited.hint).toContain('modo econômico');
  });
});
