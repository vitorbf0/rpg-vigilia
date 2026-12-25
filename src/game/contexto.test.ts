import { describe, expect, it } from 'vitest';
import { placeholderAdventure, placeholderWorldBundle } from '../content/placeholderWorld';
import type { WorldBundle } from '../content/schema';
import { fichaViajantePlaceholder } from './__fixtures__/characterFixture';
import { criarEstadoInicial } from './campaign';
import {
  LIMITES_CONTEXTO,
  selecionarContexto,
  type EntradaHistorico,
} from './contexto';

function estadoPadrao() {
  return criarEstadoInicial(fichaViajantePlaceholder, placeholderWorldBundle.mundo, placeholderAdventure);
}

function selecionar(overrides: Partial<Parameters<typeof selecionarContexto>[0]> = {}) {
  const estado = overrides.estado ?? estadoPadrao();
  return selecionarContexto({
    bundle: placeholderWorldBundle,
    estado,
    resumoEstado: 'Personagem: Viajante — Batedor nível 1; PV 21/21.',
    action: 'Olho ao redor da taverna com calma.',
    ...overrides,
  });
}

describe('selecionarContexto', () => {
  it('seleciona local atual com conexões, NPC presente no local, missão/estágio e tom/limites', () => {
    const contexto = selecionar();

    expect(contexto.mundo.titulo).toBe('Vale da Cinza');
    expect(contexto.mundo.limites.length).toBeGreaterThan(0);
    expect(contexto.local).toMatchObject({
      id: 'taberna-corvo-torto',
      nome: 'A Taberna do Corvo Torto',
    });
    expect(contexto.local?.conexoes).toEqual([{ id: 'caminho-da-cinza', nome: 'Caminho da Cinza' }]);
    expect(contexto.npcsPresentes.map((npc) => npc.id)).toEqual(['odila-varga']);
    expect(contexto.missao).toMatchObject({
      id: 'o-dizimo-de-cinza',
      estagioId: 'prologo',
      estagioTitulo: 'O que se diz no balcão',
    });
    expect(contexto.abertura.length).toBe(placeholderAdventure.abertura.length);
    expect(contexto.resumoEstado).toContain('Viajante');
    expect(contexto.historico).toEqual([]);
  });

  it('só inclui o segredo de NPC presente e quando a cena toca no tema', () => {
    const semTema = selecionar({ action: 'Olho ao redor da taverna com calma.' });
    expect(semTema.npcsPresentes[0]?.segredo).toBeUndefined();

    const comTema = selecionar({
      action: 'Pergunto baixo quem comprou o silêncio dos mineiros e paga por ele.',
    });
    expect(comTema.npcsPresentes[0]?.segredo).toContain('silêncio dos mineiros');

    const outroNpcSemTema = selecionar({ action: 'Chamo Breno Cão-Magro para conversar.' });
    expect(outroNpcSemTema.npcsPresentes.map((npc) => npc.id)).toEqual(['odila-varga', 'breno-cao-magro']);
    expect(outroNpcSemTema.npcsPresentes.find((npc) => npc.id === 'breno-cao-magro')?.segredo).toBeUndefined();

    const outroNpcComTema = selecionar({
      action: 'Pergunto a Breno Cão-Magro sobre a chave que ele trouxe da mina.',
    });
    expect(outroNpcComTema.npcsPresentes.find((npc) => npc.id === 'breno-cao-magro')?.segredo).toContain(
      'chave que não deveria existir',
    );
  });

  it('nunca inclui segredo de NPC ausente, mesmo que o texto cite o tema', () => {
    const semOdila: WorldBundle = {
      ...placeholderWorldBundle,
      mundo: {
        ...placeholderWorldBundle.mundo,
        locais: placeholderWorldBundle.mundo.locais.map((local) =>
          local.id === 'taberna-corvo-torto' ? { ...local, npcsPresentes: [] } : local,
        ),
      },
    };
    const contexto = selecionar({
      bundle: semOdila,
      action: 'Pergunto quem comprou o silêncio dos mineiros.',
    });

    expect(contexto.npcsPresentes).toEqual([]);
    expect(JSON.stringify(contexto)).not.toContain('silêncio dos mineiros');
  });

  it('seleciona lore relevante por sobreposição determinística de termos', () => {
    const sino = selecionar({ action: 'Pergunto sobre o sino que toca antes do amanhecer.' });
    expect(sino.lore.map((entry) => entry.id)).toEqual(['o-sino-da-mina']);

    const dizimo = selecionar({ action: 'Pergunto quem paga o dízimo de cinza às famílias do vale.' });
    expect(dizimo.lore.map((entry) => entry.id)).toEqual(['o-dizimo-de-cinza']);

    const ambos = selecionar({ action: 'Pergunto sobre o sino e o dízimo de cinza.' });
    expect(ambos.lore.map((entry) => entry.id).sort()).toEqual(['o-dizimo-de-cinza', 'o-sino-da-mina']);

    const nenhum = selecionar({ action: 'Olho ao redor da taverna com calma.' });
    expect(nenhum.lore).toEqual([]);
  });

  it('limita o histórico recente e o orçamento total preservando os turnos mais novos', () => {
    const history: EntradaHistorico[] = Array.from({ length: 10 }, (_, index) => ({
      autor: (['jogador', 'mestre', 'sistema'] as const)[index % 3]!,
      texto: `turno ${index} ${'x'.repeat(800)}`,
    }));

    const contexto = selecionar({ action: 'Ação atual.', history });

    expect(contexto.historico.length).toBeLessThanOrEqual(LIMITES_CONTEXTO.historicoEntradas);
    expect(contexto.historico.length).toBeGreaterThan(0);
    expect(contexto.historico.every((entrada) => entrada.texto.length <= LIMITES_CONTEXTO.historicoCaracteresEntrada)).toBe(
      true,
    );
    const total = contexto.historico.reduce((soma, entrada) => soma + entrada.texto.length, 0);
    expect(total).toBeLessThanOrEqual(LIMITES_CONTEXTO.historicoCaracteresTotal);
    expect(contexto.historico.at(-1)?.texto).toContain('turno 9');
    expect(contexto.historico.join(' ')).not.toContain('turno 0');
  });

  it('funciona com qualquer bundle, sem hardcode do mundo placeholder', () => {
    const bundle: WorldBundle = {
      mundo: {
        manifesto: {
          id: 'outro-mundo',
          versao: '0.1.0',
          titulo: 'Outro Mundo',
          subtitulo: 'Teste',
          idioma: 'pt-BR',
          status: 'placeholder',
          sinopse: 'Um mundo fictício qualquer para provar que o seletor não é hardcoded.',
          tom: { genero: 'aventura', diretrizes: 'Prosa direta e clara.', limites: ['Sem violência explícita.'] },
          regrasCompativeis: ['d20-medio'],
        },
        lore: [{ id: 'torre', titulo: 'A torre', texto: 'Uma torre antiga vigia a praia e some na maré.' }],
        locais: [
          { id: 'praia', nome: 'Praia', descricao: 'Areia molhada e vento forte.', conexoes: [], npcsPresentes: ['marinheiro'] },
        ],
        npcs: [
          {
            id: 'marinheiro',
            nome: 'Marinheiro',
            papel: 'Pescador',
            descricao: 'Homem velho de mãos grossas.',
            maneira: 'Fala rápido e ri pouco.',
            objetivo: 'Consertar o barco antes da tempestade.',
            segredo: 'Esconde um mapa dentro da bota.',
          },
        ],
        faccoes: [],
        itens: [],
        classesBase: [],
      },
      aventuras: [
        {
          id: 'aventura-teste',
          mundoId: 'outro-mundo',
          versao: '0.1.0',
          titulo: 'Aventura Teste',
          status: 'placeholder',
          premissa: 'Uma premissa qualquer de teste com tamanho suficiente.',
          abertura: ['A maré sobe devagar enquanto o vento muda.'],
          sugestoesIniciais: [
            { rotulo: 'Sem teste', acao: 'Observo o mar.' },
            { rotulo: 'Sem teste', acao: 'Volto para a vila.' },
          ],
          missoes: [],
          encontros: [],
        },
      ],
      expansoes: [],
    };
    const estado = criarEstadoInicial(fichaViajantePlaceholder, bundle.mundo, bundle.aventuras[0]!);
    const contexto = selecionarContexto({
      bundle,
      estado,
      resumoEstado: 'Personagem: teste.',
      action: 'Pergunto ao marinheiro sobre a tempestade.',
    });

    expect(contexto.mundo.titulo).toBe('Outro Mundo');
    expect(contexto.local?.nome).toBe('Praia');
    expect(contexto.npcsPresentes.map((npc) => npc.id)).toEqual(['marinheiro']);
    expect(contexto.abertura).toEqual(['A maré sobe devagar enquanto o vento muda.']);
    expect(contexto.lore).toEqual([]);
    expect(JSON.stringify(contexto)).not.toContain('Vale da Cinza');
  });
});
