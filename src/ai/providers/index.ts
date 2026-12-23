import type { AIProviderId } from './catalog';
import { geminiProvider } from './gemini';
import { openRouterProvider } from './openrouter';
import type { AIProviderAdapter } from './types';

const PROVIDERS: Record<AIProviderId, AIProviderAdapter> = {
  gemini: geminiProvider,
  openrouter: openRouterProvider,
};

export function getProviderAdapter(id: AIProviderId): AIProviderAdapter {
  return PROVIDERS[id];
}
