import { z } from 'zod';
import type { ResolucaoTeste } from '../game/adjudicacao';
import type { ContextoSelecionado } from '../game/contexto';
import { AI_PROVIDER_IDS, type AIProviderId } from './providers/catalog';
import type { DmDecision } from './schema';

export const aiConfigSchema = z.object({
  provider: z.enum(AI_PROVIDER_IDS),
  apiKey: z.string().trim().min(1, 'Informe sua chave de API.'),
  model: z.string().trim().min(1, 'Informe o modelo que será usado.'),
});

export type AIConfig = z.infer<typeof aiConfigSchema>;
export type { AIProviderId };

export interface DmDecisionInput {
  contexto: ContextoSelecionado;
  action: string;
}

export interface DmOutcomeInput {
  contexto: ContextoSelecionado;
  action: string;
  leitura: Pick<DmDecision, 'narracao'>;
  resolucao: ResolucaoTeste;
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
