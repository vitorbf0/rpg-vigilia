import type { AIProviderId } from './catalog';
import type { JsonGenerationRequest, JsonGenerationResult } from '../types';

export interface AIProviderAdapter {
  id: AIProviderId;
  generateJson(request: JsonGenerationRequest): Promise<JsonGenerationResult>;
}

export const DEFAULT_TIMEOUT_MS = 45_000;
