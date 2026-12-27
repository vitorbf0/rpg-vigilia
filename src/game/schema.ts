import { z } from 'zod';
import { AI_ERROR_CODES } from '../ai/errors';
import { AI_PROVIDER_IDS } from '../ai/providers/catalog';
import { dmDecisionSchema, dmOutcomeSchema } from '../ai/schema';
import {
  adventureModuleSchema,
  contentIdSchema,
  contentVersionSchema,
  expansionManifestSchema,
  worldPackSchema,
} from '../content/schema';
import { characterSheetSchema } from './character';
import { attributeIdSchema, difficultyIdSchema, skillIdSchema } from './rules/types';

/**
 * Save v1 congelado na Fase 1C (D-034). Antes do primeiro lançamento público
 * com saves (0.2.0), este contrato pode ser refinado; depois disso, qualquer
 * mudança exige `schemaVersion` novo e migrador testado com fixtures.
 */
export const SAVE_SCHEMA_VERSION = 1 as const;
export const LIMITE_TEXTO_RESUMO = 12_000;

export const rulesetRefSchema = z.strictObject({
  id: contentIdSchema,
  versao: contentVersionSchema,
});

export const contentModuleRefSchema = z.strictObject({
  id: contentIdSchema,
  versao: contentVersionSchema,
});

export const contentSnapshotSchema = z
  .strictObject({
    mundo: contentModuleRefSchema,
    aventura: contentModuleRefSchema,
    expansoes: z.array(contentModuleRefSchema),
    conteudo: z.strictObject({
      mundo: worldPackSchema,
      aventura: adventureModuleSchema,
      expansoes: z.array(expansionManifestSchema),
    }),
  })
  .superRefine((snapshot, ctx) => {
    const { mundo, aventura, expansoes, conteudo } = snapshot;
    if (mundo.id !== conteudo.mundo.manifesto.id || mundo.versao !== conteudo.mundo.manifesto.versao) {
      ctx.addIssue({
        code: 'custom',
        path: ['mundo'],
        message: 'A referência do mundo não corresponde ao snapshot gravado.',
      });
    }
    if (
      aventura.id !== conteudo.aventura.id ||
      aventura.versao !== conteudo.aventura.versao
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['aventura'],
        message: 'A referência da aventura não corresponde ao snapshot gravado.',
      });
    }
    const refsExpansoes = expansoes.map((expansao) => `${expansao.id}@${expansao.versao}`);
    const conteudoExpansoes = conteudo.expansoes.map(
      (expansao) => `${expansao.id}@${expansao.versao}`,
    );
    if (
      refsExpansoes.length !== conteudoExpansoes.length ||
      refsExpansoes.some((ref, index) => ref !== conteudoExpansoes[index])
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['expansoes'],
        message: 'As referências das expansões não correspondem ao snapshot gravado.',
      });
    }
  });

/* -------------------------------------------------------------------------- */
/* Turnos ricos da crônica (espelho persistido de ChronicleTurn)              */
/* -------------------------------------------------------------------------- */

export const checkModeSchema = z.enum(['normal', 'vantagem', 'desvantagem']);
export const criticalKindSchema = z.enum(['sucesso', 'falha']).nullable();

const checkResultFields = {
  pericia: skillIdSchema,
  periciaLabel: z.string().trim().min(1).max(60),
  atributo: attributeIdSchema,
  dificuldade: difficultyIdSchema,
  cd: z.number().int().min(1).max(100),
  /** Dados brutos rolados (1 em modo normal; 2 em vantagem/desvantagem). */
  dados: z.array(z.number().int().min(1).max(20)).min(1).max(2),
  dado: z.number().int().min(1).max(20),
  modificador: z.number().int().min(-30).max(30),
  proficiencia: z.number().int().min(0).max(20),
  bonus: z.number().int().min(-30).max(50),
  total: z.number().int().min(-29).max(70),
  modo: checkModeSchema,
  sucesso: z.boolean(),
  critico: criticalKindSchema,
};

function validarResultadoMecanico(
  resultado: z.infer<z.ZodObject<typeof checkResultFields>>,
  ctx: z.RefinementCtx,
): void {
  const quantidadeEsperada = resultado.modo === 'normal' ? 1 : 2;
  if (resultado.dados.length !== quantidadeEsperada) {
    ctx.addIssue({
      code: 'custom',
      path: ['dados'],
      message: 'A quantidade de dados não corresponde ao modo do teste.',
    });
  }
  if (!resultado.dados.includes(resultado.dado)) {
    ctx.addIssue({
      code: 'custom',
      path: ['dado'],
      message: 'O dado escolhido precisa ser um dos dados rolados.',
    });
  }
  if (resultado.bonus !== resultado.modificador + resultado.proficiencia) {
    ctx.addIssue({
      code: 'custom',
      path: ['bonus'],
      message: 'O bônus não corresponde à soma do modificador e da proficiência.',
    });
  }
  if (resultado.total !== resultado.dado + resultado.bonus) {
    ctx.addIssue({
      code: 'custom',
      path: ['total'],
      message: 'O total não corresponde ao dado escolhido somado ao bônus.',
    });
  }
}

export const checkResultSchema = z
  .strictObject(checkResultFields)
  .superRefine(validarResultadoMecanico);

export const efeitoMecanicoSchema = z.discriminatedUnion('tipo', [
  z.strictObject({
    tipo: z.literal('pv'),
    delta: z.number().int(),
  }),
  z.strictObject({
    tipo: z.literal('condicao'),
    id: z.string().trim().min(1).max(40),
    adicionar: z.boolean(),
  }),
  z.strictObject({
    tipo: z.literal('flag'),
    chave: z.string().trim().min(1).max(120),
    valor: z.union([z.boolean(), z.number(), z.string()]),
  }),
  z.strictObject({
    tipo: z.literal('item'),
    itemId: contentIdSchema.optional(),
    nome: z.string().trim().min(1).max(80),
    delta: z.number().int(),
    equipado: z.boolean().optional(),
  }),
]);

export const resolucaoTesteSchema = z
  .strictObject({
    ...checkResultFields,
    resumoMecanico: z.string().trim().min(1),
    efeitosAplicados: z.array(efeitoMecanicoSchema),
  })
  .superRefine(validarResultadoMecanico);

export const metaEtapaSchema = z.strictObject({
  latencyMs: z.number().int().min(0),
  repaired: z.boolean(),
  routedModel: z.string().trim().min(1).optional(),
  logicalCalls: z.number().int().min(1).max(2),
});

export const turnMetaSchema = z.strictObject({
  provider: z.enum(AI_PROVIDER_IDS),
  providerName: z.string().trim().min(1).max(120),
  model: z.string().trim().min(1).max(200),
  latencyMs: z.number().int().min(0),
  repaired: z.boolean(),
  logicalCalls: z.number().int().min(1).max(4),
  leitura: metaEtapaSchema,
  desfecho: metaEtapaSchema.optional(),
});

export const turnErrorInfoSchema = z.strictObject({
  etapa: z.enum(['leitura', 'desfecho']),
  code: z.enum(AI_ERROR_CODES),
  message: z.string().trim().min(1),
  hint: z.string().trim().min(1).optional(),
  detail: z.string().trim().min(1).optional(),
});

export const turnPhaseSchema = z.enum([
  'pendente-leitura',
  'pendente-rolagem',
  'pendente-desfecho',
  'completa',
  'erro',
]);

export const turnModeSchema = z.enum(['normal', 'economico']);

type TurnoParaValidar = {
  mode: z.infer<typeof turnModeSchema>;
  phase: z.infer<typeof turnPhaseSchema>;
  decision?: z.infer<typeof dmDecisionSchema> | undefined;
  resolution?: z.infer<typeof resolucaoTesteSchema> | undefined;
  outcome?: z.infer<typeof dmOutcomeSchema> | undefined;
  error?: z.infer<typeof turnErrorInfoSchema> | undefined;
  meta?: z.infer<typeof turnMetaSchema> | undefined;
};

function validarTurno(turno: TurnoParaValidar, ctx: z.RefinementCtx): void {
  const temDecisao = turno.decision !== undefined;
  const temTeste = Boolean(turno.decision?.teste_proposto);
  const temResolucao = turno.resolution !== undefined;
  const temDesfecho = turno.outcome !== undefined;
  const temErro = turno.error !== undefined;
  const temMeta = turno.meta !== undefined;

  const exigir = (condicao: boolean, path: string, message: string) => {
    if (!condicao) {
      ctx.addIssue({ code: 'custom', path: [path], message });
    }
  };
  const proibir = (presente: boolean, path: string, message: string) => {
    if (presente) {
      ctx.addIssue({ code: 'custom', path: [path], message });
    }
  };

  switch (turno.phase) {
    case 'pendente-leitura': {
      proibir(temDecisao, 'decision', 'Turno aguardando leitura não pode ter decisão.');
      proibir(temResolucao, 'resolution', 'Turno aguardando leitura não pode ter resolução.');
      proibir(temDesfecho, 'outcome', 'Turno aguardando leitura não pode ter desfecho.');
      proibir(temErro, 'error', 'Turno aguardando leitura não pode ter erro.');
      proibir(temMeta, 'meta', 'Turno aguardando leitura não pode ter metadados de IA.');
      break;
    }
    case 'pendente-rolagem': {
      exigir(temDecisao, 'decision', 'Turno aguardando rolagem precisa da leitura do Mestre.');
      exigir(temTeste, 'decision', 'Turno aguardando rolagem precisa de um teste proposto.');
      exigir(temMeta, 'meta', 'Turno aguardando rolagem precisa dos metadados da leitura.');
      proibir(temResolucao, 'resolution', 'Turno aguardando rolagem ainda não pode ter resolução.');
      proibir(temDesfecho, 'outcome', 'Turno aguardando rolagem ainda não pode ter desfecho.');
      proibir(temErro, 'error', 'Turno aguardando rolagem não pode ter erro.');
      break;
    }
    case 'pendente-desfecho': {
      exigir(temDecisao, 'decision', 'Turno aguardando desfecho precisa da leitura do Mestre.');
      exigir(temTeste, 'decision', 'Turno aguardando desfecho precisa de um teste proposto.');
      exigir(temResolucao, 'resolution', 'Turno aguardando desfecho precisa da resolução do teste.');
      exigir(temMeta, 'meta', 'Turno aguardando desfecho precisa dos metadados de IA.');
      proibir(temDesfecho, 'outcome', 'Turno aguardando desfecho ainda não pode ter desfecho.');
      proibir(temErro, 'error', 'Turno aguardando desfecho não pode ter erro.');
      break;
    }
    case 'completa': {
      exigir(temDecisao, 'decision', 'Turno completo precisa da leitura do Mestre.');
      exigir(temMeta, 'meta', 'Turno completo precisa dos metadados de IA.');
      proibir(temErro, 'error', 'Turno completo não pode ter erro.');
      if (temTeste) {
        exigir(temResolucao, 'resolution', 'Turno completo com teste precisa da resolução.');
        if (turno.mode === 'economico') {
          proibir(temDesfecho, 'outcome', 'Turno em modo econômico não tem etapa de desfecho.');
        } else {
          exigir(temDesfecho, 'outcome', 'Turno completo com teste precisa do desfecho do Mestre.');
        }
      } else {
        proibir(temResolucao, 'resolution', 'Turno sem teste não pode ter resolução.');
        proibir(temDesfecho, 'outcome', 'Turno sem teste não pode ter desfecho.');
      }
      break;
    }
    case 'erro': {
      exigir(temErro, 'error', 'Turno com erro precisa dos detalhes do erro.');
      proibir(temDesfecho, 'outcome', 'Turno com erro não pode ter desfecho.');
      if (turno.error?.etapa === 'leitura') {
        proibir(temDecisao, 'decision', 'Erro na leitura não pode ter decisão.');
        proibir(temMeta, 'meta', 'Erro na leitura não pode ter metadados de IA.');
        proibir(temResolucao, 'resolution', 'Erro na leitura não pode ter resolução.');
      } else if (turno.error?.etapa === 'desfecho') {
        exigir(temDecisao, 'decision', 'Erro no desfecho precisa da leitura do Mestre.');
        exigir(temTeste, 'decision', 'Erro no desfecho precisa de um teste proposto.');
        exigir(temResolucao, 'resolution', 'Erro no desfecho precisa preservar a resolução.');
        exigir(temMeta, 'meta', 'Erro no desfecho precisa dos metadados de IA.');
      }
      break;
    }
  }
}

export const chronicleTurnSchema = z
  .strictObject({
    id: z.string().trim().min(1),
    action: z.string().trim().min(1).max(600),
    tag: z.string().trim().min(1).max(32).nullable(),
    createdAt: z.iso.datetime(),
    mode: turnModeSchema,
    phase: turnPhaseSchema,
    decision: dmDecisionSchema.optional(),
    resolution: resolucaoTesteSchema.optional(),
    outcome: dmOutcomeSchema.optional(),
    error: turnErrorInfoSchema.optional(),
    meta: turnMetaSchema.optional(),
  })
  .superRefine(validarTurno);

/* -------------------------------------------------------------------------- */
/* Estado e save                                                              */
/* -------------------------------------------------------------------------- */

export const relationDispositionSchema = z.enum([
  'aliado',
  'amigavel',
  'desconhecido',
  'desconfiado',
  'hostil',
]);

export const relationStateSchema = z.strictObject({
  disposicao: relationDispositionSchema,
  nota: z.string().trim().max(280),
});

export const questProgressSchema = z.strictObject({
  id: contentIdSchema,
  estagioAtualId: contentIdSchema.nullable(),
  concluida: z.boolean(),
});

const campaignStateFields = {
  localAtualId: contentIdSchema.nullable(),
  flags: z.record(z.string(), z.union([z.boolean(), z.number(), z.string()])),
  /** Estado em memória do motor aceita ausência de personagem (ex.: resumo de IA). */
  personagem: characterSheetSchema.nullable(),
  missoes: z.array(questProgressSchema),
  relacoes: z.record(z.string(), relationStateSchema),
};

/** Estado tipado do motor, sem catchall e sem defaults frouxos. */
export const campaignStateSchema = z.strictObject(campaignStateFields);

/** No save, a campanha ativa sempre tem personagem; não se grava estado vazio. */
export const campaignSaveStateSchema = z.strictObject({
  ...campaignStateFields,
  personagem: characterSheetSchema,
});

export const campaignResumoSchema = z.strictObject({
  texto: z.string().trim().min(1).max(LIMITE_TEXTO_RESUMO),
  turnosCompactados: z.number().int().min(1),
  atualizadoEm: z.iso.datetime(),
});

export const campaignSaveSchema = z
  .strictObject({
    schemaVersion: z.literal(SAVE_SCHEMA_VERSION),
    id: z.string().trim().min(8),
    criadaEm: z.iso.datetime(),
    atualizadaEm: z.iso.datetime(),
    ruleset: rulesetRefSchema,
    conteudo: contentSnapshotSchema,
    estado: campaignSaveStateSchema,
    transcricao: z.array(chronicleTurnSchema),
    resumo: campaignResumoSchema.nullable(),
  })
  .superRefine((save, ctx) => {
    if (Date.parse(save.atualizadaEm) < Date.parse(save.criadaEm)) {
      ctx.addIssue({
        code: 'custom',
        path: ['atualizadaEm'],
        message: 'A data de atualização não pode ser anterior à criação da campanha.',
      });
    }
  });

export type RulesetRef = z.infer<typeof rulesetRefSchema>;
export type ContentSnapshot = z.infer<typeof contentSnapshotSchema>;
export type CheckResult = z.infer<typeof checkResultSchema>;
export type EfeitoMecanico = z.infer<typeof efeitoMecanicoSchema>;
export type ResolucaoTeste = z.infer<typeof resolucaoTesteSchema>;
export type MetaEtapa = z.infer<typeof metaEtapaSchema>;
export type TurnMeta = z.infer<typeof turnMetaSchema>;
export type TurnErrorInfo = z.infer<typeof turnErrorInfoSchema>;
export type FaseTurno = z.infer<typeof turnPhaseSchema>;
export type ModoTeste = z.infer<typeof turnModeSchema>;
export type EtapaTurno = TurnErrorInfo['etapa'];
export type ChronicleTurn = z.infer<typeof chronicleTurnSchema>;
export type CampaignResumo = z.infer<typeof campaignResumoSchema>;
export type CampaignSave = z.infer<typeof campaignSaveSchema>;
export type RelationDisposition = z.infer<typeof relationDispositionSchema>;
export type RelationState = z.infer<typeof relationStateSchema>;
export type QuestProgress = z.infer<typeof questProgressSchema>;
export type CampaignState = z.infer<typeof campaignStateSchema>;
export type CampaignSaveState = z.infer<typeof campaignSaveStateSchema>;
