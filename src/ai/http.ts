import { networkError, timeoutError } from './errors';

export interface JsonHttpResponse {
  ok: boolean;
  status: number;
  headers: Headers;
  data: unknown;
  text: string;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs: number,
): Promise<JsonHttpResponse> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const text = await response.text();
    let data: unknown = null;
    if (text) {
      try {
        data = JSON.parse(text) as unknown;
      } catch {
        data = null;
      }
    }

    return { ok: response.ok, status: response.status, headers: response.headers, data, text };
  } catch (error) {
    if (controller.signal.aborted) {
      throw timeoutError();
    }
    throw networkError(error);
  } finally {
    clearTimeout(timeoutId);
  }
}

export function extractProviderMessage(data: unknown, text: string, fallback: string): string {
  if (isRecord(data)) {
    const directMessage = data.message ?? data.erro ?? data.detail;
    if (typeof directMessage === 'string' && directMessage.trim()) {
      return directMessage.trim();
    }

    if (isRecord(data.error)) {
      const nested = data.error.message ?? data.error.detail ?? data.error.type;
      if (typeof nested === 'string' && nested.trim()) {
        return nested.trim();
      }
    }
  }

  const snippet = text.replace(/\s+/g, ' ').trim();
  return snippet ? snippet.slice(0, 300) : fallback;
}
