import { AIRequestError, aiErrorFromHttp } from '../errors';
import { extractProviderMessage, isRecord, postJson } from '../http';
import type { JsonGenerationRequest, JsonGenerationResult } from '../types';
import { DEFAULT_TIMEOUT_MS, type AIProviderAdapter } from './types';

const GEMINI_LABEL = 'Google Gemini';
const BLOCKED_FINISH_REASONS = new Set(['SAFETY', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'RECITATION']);

function blockedError(detail?: string): AIRequestError {
  return new AIRequestError('content_blocked', 'O provedor bloqueou esta resposta pelos filtros de segurança.', {
    detail,
    hint: 'Reformule a ação com menos violência explícita, tente outro modelo ou outro provedor.',
  });
}

function extractGeminiText(data: Record<string, unknown>): { text: string; finishReason: string } {
  const candidates = data.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return { text: '', finishReason: '' };
  }

  const candidate: unknown = candidates[0];
  if (!isRecord(candidate)) {
    return { text: '', finishReason: '' };
  }

  const finishReason = typeof candidate.finishReason === 'string' ? candidate.finishReason : '';
  const content = candidate.content;
  const parts = isRecord(content) && Array.isArray(content.parts) ? content.parts : [];

  // Modelos com "thinking" podem devolver partes marcadas com thought=true.
  const text = parts
    .filter(isRecord)
    .filter((part) => part.thought !== true && typeof part.text === 'string')
    .map((part) => part.text as string)
    .join('')
    .trim();

  return { text, finishReason };
}

async function generateWithGemini(request: JsonGenerationRequest): Promise<JsonGenerationResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(request.model)}:generateContent`;

  const response = await postJson(
    url,
    {
      'Content-Type': 'application/json',
      'x-goog-api-key': request.apiKey,
    },
    {
      systemInstruction: { parts: [{ text: request.system }] },
      contents: [{ role: 'user', parts: [{ text: request.user }] }],
      generationConfig: {
        temperature: 0.85,
        maxOutputTokens: request.maxOutputTokens,
        responseMimeType: 'application/json',
      },
    },
    request.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );

  if (!response.ok) {
    throw aiErrorFromHttp(
      response.status,
      extractProviderMessage(response.data, response.text, 'Erro desconhecido do Google Gemini.'),
      GEMINI_LABEL,
    );
  }

  if (!isRecord(response.data)) {
    throw new AIRequestError('empty_response', 'O Google Gemini respondeu em um formato inesperado.', {
      hint: 'Tente novamente ou troque de modelo.',
    });
  }

  const blockReason =
    isRecord(response.data.promptFeedback) && typeof response.data.promptFeedback.blockReason === 'string'
      ? response.data.promptFeedback.blockReason
      : '';

  if (blockReason) {
    throw blockedError(`promptFeedback.blockReason=${blockReason}`);
  }

  const { text, finishReason } = extractGeminiText(response.data);

  if (!text) {
    if (BLOCKED_FINISH_REASONS.has(finishReason)) {
      throw blockedError(`finishReason=${finishReason}`);
    }

    throw new AIRequestError('empty_response', 'O Mestre respondeu sem texto.', {
      detail: finishReason ? `finishReason=${finishReason}` : undefined,
      hint: 'Tente novamente. Se acontecer sempre, escolha um modelo mais leve ou outro provedor.',
    });
  }

  return { text };
}

export const geminiProvider: AIProviderAdapter = {
  id: 'gemini',
  generateJson: generateWithGemini,
};
