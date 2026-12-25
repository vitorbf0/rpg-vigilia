import { z } from 'zod';
import { attributeIdSchema, skillIdSchema } from '../game/rules/types';

/** IDs de conteúdo são slugs estáveis: nunca mudam quando um nome de exibição muda. */
export const contentIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use apenas minúsculas, números e hífens.');

export const contentVersionSchema = z
  .string()
  .regex(/^\d+\.\d+\.\d+$/, 'Use versionamento semântico (ex.: 0.1.0).');

export const contentStatusSchema = z.enum(['placeholder', 'draft', 'ready']);
export const contentLanguageSchema = z.enum(['pt-BR']);

export const toneSchema = z.object({
  genero: z.string().min(2),
  diretrizes: z.string().min(10),
  limites: z.array(z.string().min(3)).default([]),
});

export const worldManifestSchema = z.object({
  id: contentIdSchema,
  versao: contentVersionSchema,
  titulo: z.string().min(2),
  subtitulo: z.string().min(2),
  idioma: contentLanguageSchema,
  status: contentStatusSchema,
  sinopse: z.string().min(20),
  tom: toneSchema,
  regrasCompativeis: z.array(z.string().min(2)).min(1),
});

export const loreEntrySchema = z.object({
  id: contentIdSchema,
  titulo: z.string().min(2),
  texto: z.string().min(20),
});

export const locationSchema = z.object({
  id: contentIdSchema,
  nome: z.string().min(2),
  descricao: z.string().min(20),
  conexoes: z.array(contentIdSchema).default([]),
  /** NPCs realmente presentes neste local (aditivo na 1B; padrão vazio). */
  npcsPresentes: z.array(contentIdSchema).default([]),
});

export const npcSchema = z.object({
  id: contentIdSchema,
  nome: z.string().min(2),
  papel: z.string().min(2),
  descricao: z.string().min(20),
  maneira: z.string().min(10),
  objetivo: z.string().min(10),
  segredo: z.string().min(10),
});

export const factionSchema = z.object({
  id: contentIdSchema,
  nome: z.string().min(2),
  descricao: z.string().min(20),
});

/**
 * Itens são narrativos até a Fase 3 (decisão D-020): não há campo de efeito
 * mecânico no schema. Bônus, consumo e equipamento com efeito entram depois.
 */
export const itemSchema = z.object({
  id: contentIdSchema,
  nome: z.string().min(2),
  tipo: z.string().min(2),
  descricao: z.string().min(10),
});

export const classAbilitySchema = z.object({
  id: contentIdSchema,
  nome: z.string().min(2).max(60),
  descricao: z.string().min(20).max(400),
  nivel: z.number().int().min(1).max(5),
});

/**
 * Pacote mecânico provisório de uma classe (nível 1 na Fase 1A). Habilidades
 * são apenas descritivas nesta subfase; efeitos mecânicos ficam para a Fase 3.
 */
export const classMechanicsSchema = z
  .object({
    atributoChave: attributeIdSchema,
    pvInicial: z.number().int().min(1).max(100),
    pvPorNivel: z.number().int().min(0).max(50),
    defesaBase: z.number().int().min(1).max(30),
    proficiencia: z.number().int().min(1).max(10),
    periciasObrigatorias: z.array(skillIdSchema).min(1).max(4),
    escolhaPericias: z.object({
      quantidade: z.number().int().min(0).max(4),
      opcoes: z.array(skillIdSchema).min(1).max(10),
    }),
    equipamentoInicial: z.array(contentIdSchema).min(1),
    habilidades: z.array(classAbilitySchema).min(1),
  })
  .superRefine((mecanica, ctx) => {
    const obrigatorias = mecanica.periciasObrigatorias;
    const opcoes = mecanica.escolhaPericias.opcoes;

    if (new Set(obrigatorias).size !== obrigatorias.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['periciasObrigatorias'],
        message: 'As perícias obrigatórias não podem se repetir.',
      });
    }
    if (new Set(opcoes).size !== opcoes.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['escolhaPericias', 'opcoes'],
        message: 'As opções de perícia não podem se repetir.',
      });
    }
    if (opcoes.some((id) => obrigatorias.includes(id))) {
      ctx.addIssue({
        code: 'custom',
        path: ['escolhaPericias', 'opcoes'],
        message: 'Uma perícia obrigatória não pode aparecer nas opções de escolha.',
      });
    }
    if (opcoes.length < mecanica.escolhaPericias.quantidade) {
      ctx.addIssue({
        code: 'custom',
        path: ['escolhaPericias', 'opcoes'],
        message: 'É preciso haver opções suficientes para a quantidade de escolhas.',
      });
    }
    if (obrigatorias.length + mecanica.escolhaPericias.quantidade !== 4) {
      ctx.addIssue({
        code: 'custom',
        path: ['escolhaPericias', 'quantidade'],
        message: 'A classe deve totalizar 4 perícias treinadas no nível 1.',
      });
    }
  });

export const classOptionSchema = z.object({
  id: contentIdSchema,
  nome: z.string().min(2),
  papel: z.string().min(2),
  descricao: z.string().min(20),
  /** Ponto forte narrativo do pacote provisório (Fase 1A.1 / Q-015). */
  forte: z.string().trim().min(10).max(160),
  /** Limitação narrativa do pacote provisório (Fase 1A.1 / Q-015). */
  fraco: z.string().trim().min(10).max(160),
  status: contentStatusSchema,
  mecanica: classMechanicsSchema,
});

export const worldPackSchema = z
  .object({
    manifesto: worldManifestSchema,
    lore: z.array(loreEntrySchema).min(1),
    locais: z.array(locationSchema).min(1),
    npcs: z.array(npcSchema).min(1),
    faccoes: z.array(factionSchema).default([]),
    itens: z.array(itemSchema).default([]),
    classesBase: z.array(classOptionSchema).default([]),
  })
  .superRefine((mundo, ctx) => {
    const itemIds = new Set(mundo.itens.map((item) => item.id));
    for (const classe of mundo.classesBase) {
      for (const itemId of classe.mecanica.equipamentoInicial) {
        if (!itemIds.has(itemId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['classesBase', mundo.classesBase.indexOf(classe), 'mecanica', 'equipamentoInicial'],
            message: `Equipamento inicial ausente em itens: ${itemId}.`,
          });
        }
      }
    }

    const npcIds = new Set(mundo.npcs.map((npc) => npc.id));
    for (const local of mundo.locais) {
      if (new Set(local.npcsPresentes).size !== local.npcsPresentes.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['locais', mundo.locais.indexOf(local), 'npcsPresentes'],
          message: 'Um NPC não pode aparecer duplicado no mesmo local.',
        });
      }
      for (const npcId of local.npcsPresentes) {
        if (!npcIds.has(npcId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['locais', mundo.locais.indexOf(local), 'npcsPresentes'],
            message: `NPC ausente no mundo: ${npcId}.`,
          });
        }
      }
    }
  });

export const initialSuggestionSchema = z.object({
  rotulo: z.string().min(2).max(32),
  acao: z.string().min(6).max(180),
});

/**
 * Convenção de conclusão de estágio: cada item usa `flag:<slug>` (minúsculas,
 * números e hífens), a mesma chave registrada em `estado.flags`. Ex.:
 * `flag:ouviu-fofoca-do-porto`.
 */
export const flagRefSchema = z
  .string()
  .regex(/^flag:[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use a convenção flag:<slug> (minúsculas, números e hífens).');

export const questStageSchema = z.object({
  id: contentIdSchema,
  titulo: z.string().min(2),
  objetivo: z.string().min(10),
  conclusao: z.array(flagRefSchema).min(1),
});

export const questSchema = z.object({
  id: contentIdSchema,
  titulo: z.string().min(2),
  resumo: z.string().min(20),
  estagios: z.array(questStageSchema).min(1),
  recompensas: z.array(z.string().min(2)).default([]),
});

export const encounterSchema = z.object({
  id: contentIdSchema,
  titulo: z.string().min(2),
  descricao: z.string().min(20),
  criaturas: z.array(contentIdSchema).default([]),
});

export const adventureModuleSchema = z.object({
  id: contentIdSchema,
  mundoId: contentIdSchema,
  versao: contentVersionSchema,
  titulo: z.string().min(2),
  status: contentStatusSchema,
  premissa: z.string().min(20),
  abertura: z.array(z.string().min(20)).min(1).max(6),
  sugestoesIniciais: z.array(initialSuggestionSchema).min(2).max(4),
  missoes: z.array(questSchema).default([]),
  encontros: z.array(encounterSchema).default([]),
});

/**
 * Expansões são aditivas por padrão. Dependências declaradas permitem validar
 * compatibilidade antes de anexar o módulo a uma partida.
 */
export const expansionManifestSchema = z.object({
  id: contentIdSchema,
  mundoId: contentIdSchema,
  versao: contentVersionSchema,
  titulo: z.string().min(2),
  status: contentStatusSchema,
  requer: z.object({
    mundoVersao: z.string().min(1),
    aventuras: z.array(contentIdSchema).default([]),
  }),
  adiciona: z.object({
    locais: z.array(locationSchema).default([]),
    npcs: z.array(npcSchema).default([]),
    itens: z.array(itemSchema).default([]),
    missoes: z.array(questSchema).default([]),
  }),
  notas: z.array(z.string()).default([]),
});

export const worldBundleSchema = z.object({
  mundo: worldPackSchema,
  aventuras: z.array(adventureModuleSchema),
  expansoes: z.array(expansionManifestSchema).default([]),
});

export type ContentStatus = z.infer<typeof contentStatusSchema>;
export type WorldManifest = z.infer<typeof worldManifestSchema>;
export type Location = z.infer<typeof locationSchema>;
export type Npc = z.infer<typeof npcSchema>;
export type LoreEntry = z.infer<typeof loreEntrySchema>;
export type ClassOption = z.infer<typeof classOptionSchema>;
export type ClassMechanics = z.infer<typeof classMechanicsSchema>;
export type ClassAbility = z.infer<typeof classAbilitySchema>;
export type Item = z.infer<typeof itemSchema>;
export type Quest = z.infer<typeof questSchema>;
export type QuestStage = z.infer<typeof questStageSchema>;
export type AdventureModule = z.infer<typeof adventureModuleSchema>;
export type ExpansionManifest = z.infer<typeof expansionManifestSchema>;
export type WorldPack = z.infer<typeof worldPackSchema>;
export type WorldBundle = z.infer<typeof worldBundleSchema>;
