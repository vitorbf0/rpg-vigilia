import { describe, expect, it } from 'vitest';
import { placeholderWorldBundle } from '../content/placeholderWorld';
import { saveV1Fixture, turnoCompletoSemTesteFixture } from './__fixtures__/saveFixture';
import { fichaViajantePlaceholder } from './__fixtures__/characterFixture';
import { d20Medio } from './rules/d20Medio';
import { campaignSaveSchema, contentSnapshotSchema } from './schema';
import {
  atualizarCampanha,
  bundleDaCampanha,
  criarNovaCampanha,
  criarSnapshotConteudo,
  rulesetDaCampanha,
} from './session';

const AGORA = '2026-12-27T10:00:00.000Z';
const ID = 'partida-sessao-0001';

describe('session — snapshot e campanha v1', () => {
  it('cria snapshot com refs coerentes e WorldPack completo a partir do bundle atual', () => {
    const snapshot = criarSnapshotConteudo(placeholderWorldBundle);

    expect(contentSnapshotSchema.parse(snapshot)).toEqual(snapshot);
    expect(snapshot.mundo).toEqual({ id: 'vale-da-cinza', versao: '0.2.2' });
    expect(snapshot.aventura).toEqual({ id: 'o-dizimo-de-cinza', versao: '0.2.0' });
    expect(snapshot.expansoes).toEqual([]);
    expect(snapshot.conteudo.mundo.manifesto.id).toBe('vale-da-cinza');
    expect(snapshot.conteudo.aventura.id).toBe('o-dizimo-de-cinza');
    expect(snapshot.conteudo.expansoes).toEqual([]);
  });

  it('seleciona a aventura pelo id e recusa aventura inexistente', () => {
    const snapshot = criarSnapshotConteudo(placeholderWorldBundle, 'o-dizimo-de-cinza');
    expect(snapshot.aventura.id).toBe('o-dizimo-de-cinza');

    expect(() => criarSnapshotConteudo(placeholderWorldBundle, 'aventura-inexistente')).toThrow(
      /aventura/i,
    );
  });

  it('cria nova campanha v1 válida com estado inicial, ruleset suportado e crônica vazia', () => {
    const save = criarNovaCampanha({
      id: ID,
      agora: AGORA,
      ficha: fichaViajantePlaceholder,
      bundle: placeholderWorldBundle,
    });

    expect(campaignSaveSchema.parse(save)).toEqual(save);
    expect(save.schemaVersion).toBe(1);
    expect(save.id).toBe(ID);
    expect(save.criadaEm).toBe(AGORA);
    expect(save.atualizadaEm).toBe(AGORA);
    expect(save.ruleset).toEqual({ id: 'd20-medio', versao: '0.1.0' });
    expect(save.estado.personagem).toEqual(fichaViajantePlaceholder);
    expect(save.estado.localAtualId).toBe('taberna-corvo-torto');
    expect(save.estado.missoes[0]).toMatchObject({
      id: 'o-dizimo-de-cinza',
      estagioAtualId: 'prologo',
      concluida: false,
    });
    expect(Object.keys(save.estado.relacoes).sort()).toEqual(['breno-cao-magro', 'odila-varga']);
    expect(save.transcricao).toEqual([]);
    expect(save.resumo).toBeNull();
  });

  it('reconstrói o bundle a partir do snapshot gravado (fonte de verdade na retomada)', () => {
    const origem = criarSnapshotConteudo(placeholderWorldBundle);
    const save = campaignSaveSchema.parse({
      ...saveV1Fixture,
      conteudo: origem,
    });

    const bundle = bundleDaCampanha(save);

    expect(bundle.mundo).toEqual(origem.conteudo.mundo);
    expect(bundle.aventuras).toEqual([origem.conteudo.aventura]);
    expect(bundle.expansoes).toEqual(origem.conteudo.expansoes);
    expect(criarSnapshotConteudo(bundle)).toEqual(origem);
  });

  it('resolve o ruleset gravado na campanha e recusa um ruleset não suportado', () => {
    const save = criarNovaCampanha({
      id: ID,
      agora: AGORA,
      ficha: fichaViajantePlaceholder,
      bundle: placeholderWorldBundle,
    });

    expect(rulesetDaCampanha(save)).toBe(d20Medio);
    expect(() =>
      rulesetDaCampanha({ ...save, ruleset: { id: 'd20-medio', versao: '9.9.9' } }),
    ).toThrow(/não suportad/i);
  });

  it('atualiza estado e transcrição preservando identidade e valida o resultado', () => {
    const save = criarNovaCampanha({
      id: ID,
      agora: AGORA,
      ficha: fichaViajantePlaceholder,
      bundle: placeholderWorldBundle,
    });
    const depois = '2026-12-27T10:05:00.000Z';

    const atualizado = atualizarCampanha(
      save,
      {
        transcricao: [turnoCompletoSemTesteFixture],
        estado: {
          ...save.estado,
          flags: { 'ouviu-fofoca-do-porto': true },
        },
      },
      depois,
    );

    expect(campaignSaveSchema.parse(atualizado)).toEqual(atualizado);
    expect(atualizado.id).toBe(ID);
    expect(atualizado.criadaEm).toBe(AGORA);
    expect(atualizado.atualizadaEm).toBe(depois);
    expect(atualizado.transcricao).toHaveLength(1);
    expect(atualizado.estado.flags).toEqual({ 'ouviu-fofoca-do-porto': true });
  });
});
