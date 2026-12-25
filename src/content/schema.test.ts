import { describe, expect, it } from 'vitest';
import { expansionFixture } from './__fixtures__/expansionFixture';
import { placeholderWorldBundle } from './placeholderWorld';
import {
  adventureModuleSchema,
  contentIdSchema,
  contentVersionSchema,
  expansionManifestSchema,
  worldBundleSchema,
} from './schema';
import { campaignSaveSchema } from '../game/schema';

function assertUnique(ids: string[]): void {
  expect(new Set(ids).size).toBe(ids.length);
}

describe('contratos de conteúdo', () => {
  it('o mundo placeholder passa pelo schema e mantém referências internas válidas', () => {
    const bundle = worldBundleSchema.parse(placeholderWorldBundle);
    const { mundo, aventuras } = bundle;

    expect(mundo.manifesto.id).toBe('vale-da-cinza');
    expect(mundo.manifesto.idioma).toBe('pt-BR');
    expect(mundo.manifesto.status).toBe('placeholder');
    expect(mundo.manifesto.versao).toBe('0.2.2');
    expect(mundo.classesBase).toHaveLength(4);
    for (const classe of mundo.classesBase) {
      expect(classe.status).toBe('draft');
      expect(classe.forte.length, `${classe.id} forte`).toBeGreaterThanOrEqual(10);
      expect(classe.forte.length, `${classe.id} forte`).toBeLessThanOrEqual(160);
      expect(classe.fraco.length, `${classe.id} fraco`).toBeGreaterThanOrEqual(10);
      expect(classe.fraco.length, `${classe.id} fraco`).toBeLessThanOrEqual(160);
    }
    expect(aventuras).toHaveLength(1);

    assertUnique([
      ...mundo.lore.map((entry) => entry.id),
      ...mundo.locais.map((loc) => loc.id),
      ...mundo.npcs.map((npc) => npc.id),
      ...mundo.faccoes.map((faction) => faction.id),
      ...mundo.itens.map((item) => item.id),
    ]);

    const locationIds = new Set(mundo.locais.map((loc) => loc.id));
    const npcIds = new Set(mundo.npcs.map((npc) => npc.id));
    for (const loc of mundo.locais) {
      for (const connection of loc.conexoes) {
        expect(locationIds.has(connection), `conexão ausente: ${connection}`).toBe(true);
      }
      for (const npcId of loc.npcsPresentes) {
        expect(npcIds.has(npcId), `NPC ausente em ${loc.id}: ${npcId}`).toBe(true);
      }
      expect(connection_idsFor(loc.id)).toBeDefined();
    }
    expect(mundo.locais.find((loc) => loc.id === 'taberna-corvo-torto')?.npcsPresentes).toEqual(['odila-varga']);

    const adventure = aventuras[0];
    expect(adventure).toBeDefined();
    expect(adventure?.mundoId).toBe(mundo.manifesto.id);
    expect(adventure?.abertura.length).toBeGreaterThanOrEqual(2);
    expect(adventure?.sugestoesIniciais.length).toBeGreaterThanOrEqual(2);
    expect(aventureModuleParses(adventure)).toBe(true);
  });

  it('a expansão de teste é aditiva, declara dependências e não colide com IDs do mundo base', () => {
    const base = placeholderWorldBundle.mundo;
    const expansion = expansionManifestSchema.parse(expansionFixture);

    expect(expansion.mundoId).toBe(base.manifesto.id);
    expect(expansion.requer.aventuras).toContain('o-dizimo-de-cinza');
    expect(expansion.adiciona.locais.length + expansion.adiciona.npcs.length).toBeGreaterThan(0);

    const baseIds = new Set([
      ...base.locais.map((item) => item.id),
      ...base.npcs.map((item) => item.id),
      ...base.itens.map((item) => item.id),
    ]);
    const addedIds = [
      ...expansion.adiciona.locais.map((item) => item.id),
      ...expansion.adiciona.npcs.map((item) => item.id),
      ...expansion.adiciona.itens.map((item) => item.id),
      ...expansion.adiciona.missoes.map((item) => item.id),
    ];

    assertUnique(addedIds);
    for (const id of addedIds) {
      expect(baseIds.has(id), `ID em colisão com o mundo base: ${id}`).toBe(false);
    }
  });

  it('rejeita classe sem FORTE ou FRACO e preserva a referência de versão do mundo', () => {
    const base = placeholderWorldBundle.mundo;
    const semForte = {
      ...placeholderWorldBundle,
      mundo: {
        ...base,
        classesBase: base.classesBase.map((classe, index) => (index === 0 ? { ...classe, forte: '' } : classe)),
      },
    };
    const semFraco = {
      ...placeholderWorldBundle,
      mundo: {
        ...base,
        classesBase: base.classesBase.map((classe, index) => (index === 0 ? { ...classe, fraco: '' } : classe)),
      },
    };

    expect(worldBundleSchema.safeParse(semForte).success).toBe(false);
    expect(worldBundleSchema.safeParse(semFraco).success).toBe(false);
    expect(expansionManifestSchema.parse(expansionFixture).requer.mundoVersao).toBe('>=0.1.0');
  });

  it('rejeita IDs e versões fora do padrão', () => {
    expect(contentIdSchema.safeParse('Vale da Cinza').success).toBe(false);
    expect(contentIdSchema.safeParse('vale-da-cinza').success).toBe(true);
    expect(contentVersionSchema.safeParse('0.1').success).toBe(false);
    expect(contentVersionSchema.safeParse('0.1.0').success).toBe(true);
  });

  it('aplica npcsPresentes padrão vazio e rejeita NPC desconhecido no local', () => {
    const base = placeholderWorldBundle.mundo;
    const semCampo = {
      ...placeholderWorldBundle,
      mundo: {
        ...base,
        locais: base.locais.map((loc) => {
          const { npcsPresentes: _ignored, ...rest } = loc;
          return loc.id === 'taberna-corvo-torto' ? { ...rest, npcsPresentes: ['odila-varga'] } : rest;
        }),
      },
    };
    const desconhecido = {
      ...placeholderWorldBundle,
      mundo: {
        ...base,
        locais: base.locais.map((loc, index) =>
          index === 0 ? { ...loc, npcsPresentes: ['npcs-fantasma'] } : loc,
        ),
      },
    };

    const parsed = worldBundleSchema.parse(semCampo);
    expect(parsed.mundo.locais.find((loc) => loc.id === 'caminho-da-cinza')?.npcsPresentes).toEqual([]);
    expect(worldBundleSchema.safeParse(desconhecido).success).toBe(false);
  });
});

describe('contrato inicial de save', () => {
  it('aceita uma partida com snapshot de conteúdo e ruleset versionado', () => {
    const bundle = worldBundleSchema.parse(placeholderWorldBundle);
    const adventure = bundle.aventuras[0];
    if (!adventure) {
      throw new Error('Aventura placeholder ausente.');
    }

    const now = new Date().toISOString();
    const save = campaignSaveSchema.parse({
      schemaVersion: 1,
      id: 'partida-de-teste-0001',
      criadaEm: now,
      atualizadaEm: now,
      ruleset: { id: 'd20-medio', versao: '0.1.0' },
      conteudo: {
        mundo: { id: bundle.mundo.manifesto.id, versao: bundle.mundo.manifesto.versao },
        aventura: { id: adventure.id, versao: adventure.versao },
        expansoes: [],
        conteudo: { mundo: bundle.mundo, aventura: adventure, expansoes: [] },
      },
      estado: { localAtualId: 'taberna-corvo-torto', flags: {} },
      transcricao: [
        { id: 'm1', autor: 'mestre', criadoEm: now, texto: 'A chuva bate no telhado.' },
        {
          id: 'j1',
          autor: 'jogador',
          criadoEm: now,
          texto: 'Pergunto a Odila sobre a mina.',
          resultado: null,
        },
      ],
      resumo: null,
    });

    expect(save.conteudo.mundo.id).toBe('vale-da-cinza');
    expect(save.ruleset.id).toBe('d20-medio');
    expect(save.transcricao).toHaveLength(2);
  });
});

function connection_idsFor(id: string): string | undefined {
  return placeholderWorldBundle.mundo.locais.find((loc) => loc.id === id)?.conexoes.join(',');
}

function aventureModuleParses(adventure: unknown): boolean {
  return adventureModuleSchema.safeParse(adventure).success;
}
