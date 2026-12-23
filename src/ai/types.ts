import { z } from 'zod';
import { AI_PROVIDER_IDS, type AIProviderId } from './providers/catalog';

export const aiConfigSchema = z.object({
  provider: z.enum(AI_PROVIDER_IDS),
  apiKey: z.string().trim().min(1, 'Informe sua chave de API.'),
  model: z.string().trim().min(1, 'Informe o modelo que será usado.'),
});

export type AIConfig = z.infer<typeof aiConfigSchema>;
export type { AIProviderId };

export interface HistoryTurn {
  autor: 'jogador' | 'mestre';
  texto: string;
}

export interface DmTurnInput {
  action: string;
  history?: HistoryTurn[];
}

export interface JsonGenerationRequest {
  apiKey: string;
  model: string;
  system: string;
  user: string;
  maxOutputTokens: number;
  timeoutMs?: number;
}

export interface JsonGenerationResult {
  text: string;
  /** Modelo que realmente respondeu, quando o provedor informa (ex.: modelo sorteado pelo roteador gratuito). */
  routedModel?: string;
}
