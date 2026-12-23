import { z } from 'zod';
import {
  adventureModuleSchema,
  contentIdSchema,
  contentVersionSchema,
  expansionManifestSchema,
  worldPackSchema,
} from '../content/schema';
import { characterSheetSchema } from './character';

/**
 * Contratos iniciais de persistência. A Fase 0 ainda não grava partidas:
 * estes schemas existem para fixar as fronteiras de versão antes do motor.
 */
export const rulesetRefSchema = z.object({
  id: contentIdSchema,
  versao: contentVersionSchema,
});

export const contentModuleRefSchema = z.object({
  id: contentIdSchema,
  versao: contentVersionSchema,
});

export const contentSnapshotSchema = z.object({
  mundo: contentModuleRefSchema,
  aventura: contentModuleRefSchema,
  expansoes: z.array(contentModuleRefSchema),
  conteudo: z.object({
    mundo: worldPackSchema,
    aventura: adventureModuleSchema,
    expansoes: z.array(expansionManifestSchema),
  }),
});

export const transcriptEntrySchema = z.discriminatedUnion('autor', [
  z.object({
    id: z.string().min(1),
    autor: z.literal('mestre'),
    criadoEm: z.iso.datetime(),
    texto: z.string().min(1),
  }),
  z.object({
    id: z.string().min(1),
    autor: z.literal('jogador'),
    criadoEm: z.iso.datetime(),
    texto: z.string().min(1),
    resultado: z.enum(['sem_rolagem', 'sucesso', 'falha']).nullable(),
  }),
  z.object({
    id: z.string().min(1),
    autor: z.literal('sistema'),
    criadoEm: z.iso.datetime(),
    texto: z.string().min(1),
  }),
]);

export const relationDispositionSchema = z.enum([
  'aliado',
  'amigavel',
  'desconhecido',
  'desconfiado',
  'hostil',
]);

export const relationStateSchema = z.object({
  disposicao: relationDispositionSchema,
  nota: z.string().trim().max(280).default(''),
});

export const questProgressSchema = z.object({
  id: contentIdSchema,
  estagioAtualId: contentIdSchema.nullable(),
  concluida: z.boolean(),
});

export const campaignStateSchema = z
  .object({
    localAtualId: contentIdSchema.nullable(),
    flags: z.record(z.string(), z.union([z.boolean(), z.number(), z.string()])),
    /** Ficha viva em memória na Fase 1A; será persistida na 1C. */
    personagem: characterSheetSchema.nullable().default(null),
    missoes: z.array(questProgressSchema).default([]),
    relacoes: z.record(z.string(), relationStateSchema).default({}),
  })
  .catchall(z.unknown());

export const campaignSaveSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(8),
  criadaEm: z.iso.datetime(),
  atualizadaEm: z.iso.datetime(),
  ruleset: rulesetRefSchema,
  conteudo: contentSnapshotSchema,
  estado: campaignStateSchema,
  transcricao: z.array(transcriptEntrySchema),
  resumo: z.string().nullable(),
});

export type RulesetRef = z.infer<typeof rulesetRefSchema>;
export type ContentSnapshot = z.infer<typeof contentSnapshotSchema>;
export type TranscriptEntry = z.infer<typeof transcriptEntrySchema>;
export type CampaignSave = z.infer<typeof campaignSaveSchema>;
export type RelationDisposition = z.infer<typeof relationDispositionSchema>;
export type RelationState = z.infer<typeof relationStateSchema>;
export type QuestProgress = z.infer<typeof questProgressSchema>;
export type CampaignState = z.infer<typeof campaignStateSchema>;
