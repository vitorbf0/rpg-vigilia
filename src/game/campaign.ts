import type { AdventureModule, WorldPack } from '../content/schema';
import type { CharacterSheet } from './character';
import { campaignStateSchema, type CampaignState, type RelationState } from './schema';

export const NOTA_RELACAO_INICIAL = 'Ainda não há memória deste encontro.';

/**
 * Estado inicial determinístico da campanha em memória (Fase 1A): personagem,
 * local da abertura, primeira missão/estágio e todos os NPCs do mundo como
 * "desconhecido". Nenhum segredo de NPC entra aqui.
 */
export function criarEstadoInicial(
  ficha: CharacterSheet,
  mundo: Pick<WorldPack, 'locais' | 'npcs'>,
  aventura: Pick<AdventureModule, 'missoes'>,
): CampaignState {
  const relacoes: Record<string, RelationState> = {};
  for (const npc of mundo.npcs) {
    relacoes[npc.id] = { disposicao: 'desconhecido', nota: NOTA_RELACAO_INICIAL };
  }

  const missoes = aventura.missoes.map((missao) => ({
    id: missao.id,
    estagioAtualId: missao.estagios[0]?.id ?? null,
    concluida: false,
  }));

  return campaignStateSchema.parse({
    localAtualId: mundo.locais[0]?.id ?? null,
    flags: {},
    personagem: ficha,
    missoes,
    relacoes,
  });
}
