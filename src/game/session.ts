import { worldBundleSchema, type WorldBundle } from '../content/schema';
import { criarEstadoInicial } from './campaign';
import type { CharacterSheet } from './character';
import { d20Medio, type Ruleset } from './rules/d20Medio';
import { RULESET_SUPORTADO } from './saveStore';
import {
  campaignSaveSchema,
  contentSnapshotSchema,
  SAVE_SCHEMA_VERSION,
  type CampaignResumo,
  type CampaignSave,
  type CampaignState,
  type ChronicleTurn,
  type ContentSnapshot,
} from './schema';

export interface NovaCampanhaParams {
  id: string;
  /** Instante ISO usado em `criadaEm` e `atualizadaEm`. */
  agora: string;
  ficha: CharacterSheet;
  /** Conteúdo mais recente do app: novas campanhas congelam este snapshot. */
  bundle: WorldBundle;
  /** Permite escolher outra aventura do bundle; padrão é a primeira. */
  aventuraId?: string;
}

/**
 * Empacota o conteúdo vigente como snapshot persistível, com refs de mundo,
 * aventura e expansões coerentes com o conteúdo completo.
 */
export function criarSnapshotConteudo(bundle: WorldBundle, aventuraId?: string): ContentSnapshot {
  const validado = worldBundleSchema.parse(bundle);
  const aventura = aventuraId
    ? validado.aventuras.find((item) => item.id === aventuraId)
    : validado.aventuras[0];
  if (!aventura) {
    throw new Error(
      aventuraId
        ? `Aventura "${aventuraId}" não existe no pacote de mundo.`
        : 'O pacote de mundo não contém nenhuma aventura.',
    );
  }

  return contentSnapshotSchema.parse({
    mundo: {
      id: validado.mundo.manifesto.id,
      versao: validado.mundo.manifesto.versao,
    },
    aventura: { id: aventura.id, versao: aventura.versao },
    expansoes: validado.expansoes.map((expansao) => ({
      id: expansao.id,
      versao: expansao.versao,
    })),
    conteudo: {
      mundo: validado.mundo,
      aventura,
      expansoes: validado.expansoes,
    },
  });
}

/** Cria o save v1 de uma campanha nova (personagem recém-criado, sem turnos). */
export function criarNovaCampanha(params: NovaCampanhaParams): CampaignSave {
  const conteudo = criarSnapshotConteudo(params.bundle, params.aventuraId);
  const estado = criarEstadoInicial(
    params.ficha,
    conteudo.conteudo.mundo,
    conteudo.conteudo.aventura,
  );

  return campaignSaveSchema.parse({
    schemaVersion: SAVE_SCHEMA_VERSION,
    id: params.id,
    criadaEm: params.agora,
    atualizadaEm: params.agora,
    ruleset: { ...RULESET_SUPORTADO },
    conteudo,
    estado,
    transcricao: [],
    resumo: null,
  });
}

/**
 * Resolve o Ruleset a partir da referência gravada no save. A retomada nunca
 * troca silenciosamente o ruleset por outro: versões não suportadas falham.
 */
export function rulesetDaCampanha(save: Pick<CampaignSave, 'ruleset'>): Ruleset {
  if (
    save.ruleset.id !== RULESET_SUPORTADO.id ||
    save.ruleset.versao !== RULESET_SUPORTADO.versao
  ) {
    throw new Error(
      `Conjunto de regras não suportado: ${save.ruleset.id} ${save.ruleset.versao}.`,
    );
  }
  return d20Medio;
}

/** Recompõe o bundle (mundo + aventura + expansões) a partir do snapshot gravado. */
export function bundleDaCampanha(save: CampaignSave): WorldBundle {
  return {
    mundo: save.conteudo.conteudo.mundo,
    aventuras: [save.conteudo.conteudo.aventura],
    expansoes: save.conteudo.conteudo.expansoes,
  };
}

export interface MudancasCampanha {
  estado?: CampaignState;
  transcricao?: ChronicleTurn[];
  resumo?: CampaignResumo | null;
}

/** Atualiza campos mutáveis do save e valida o contrato v1 antes de devolver. */
export function atualizarCampanha(
  save: CampaignSave,
  mudancas: MudancasCampanha,
  agora: string,
): CampaignSave {
  const atualizadaEm =
    Date.parse(agora) < Date.parse(save.criadaEm) ? save.criadaEm : agora;
  return campaignSaveSchema.parse({
    ...save,
    estado: mudancas.estado ?? save.estado,
    transcricao: mudancas.transcricao ?? save.transcricao,
    resumo: mudancas.resumo === undefined ? save.resumo : mudancas.resumo,
    atualizadaEm,
  });
}
