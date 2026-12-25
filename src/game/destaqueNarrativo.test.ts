import { describe, expect, it } from 'vitest';
import { placeholderWorldBundle } from '../content/placeholderWorld';
import type { WorldBundle } from '../content/schema';
import { fichaViajantePlaceholder } from './__fixtures__/characterFixture';
import {
  CATEGORIAS_DESTAQUE,
  criarLexicoDestaque,
  destacarNarracao,
  type CategoriaDestaque,
} from './destaqueNarrativo';

const FICHA_COM_NOMES = {
  ...fichaViajantePlaceholder,
  nome: 'Bruna',
  companheiro: { tipo: 'pessoa' as const, nome: 'Tia Rosa', descricao: '' },
};

function lexicoPadrao(ficha = FICHA_COM_NOMES) {
  return criarLexicoDestaque({ bundle: placeholderWorldBundle, personagem: ficha });
}

function entidadesDe(texto: string, lexico = lexicoPadrao()): Array<[string, CategoriaDestaque]> {
  return destacarNarracao(texto, lexico)
    .filter((segmento): segmento is { texto: string; categoria: CategoriaDestaque } => segmento.categoria !== null)
    .map((segmento) => [segmento.texto, segmento.categoria]);
}

describe('destaqueNarrativo — léxico e marcação local', () => {
  it('expõe as seis categorias na ordem documentada', () => {
    expect(CATEGORIAS_DESTAQUE.map((categoria) => categoria.id)).toEqual([
      'jogador',
      'pessoa',
      'lugar',
      'item',
      'faccao',
      'saber',
    ]);
  });

  it('destaca nomes canônicos do mundo e da ficha com a categoria certa e preserva o texto', () => {
    const texto =
      'Bruna e Tia Rosa encontram Odila Varga na Taberna do Corvo Torto, com a Moeda de prata fria, diante da Casa do Dízimo. O sino da mina toca ao longe.';
    const segmentos = destacarNarracao(texto, lexicoPadrao());

    expect(segmentos.map((segmento) => segmento.texto).join('')).toBe(texto);
    expect(entidadesDe(texto)).toEqual([
      ['Bruna', 'jogador'],
      ['Tia Rosa', 'pessoa'],
      ['Odila Varga', 'pessoa'],
      ['Taberna do Corvo Torto', 'lugar'],
      ['Moeda de prata fria', 'item'],
      ['Casa do Dízimo', 'faccao'],
      ['O sino da mina', 'saber'],
    ]);
  });

  it('prefere o maior alias e desempata pela prioridade jogador > pessoa > lugar > faccao > item > saber', () => {
    const ficha = {
      ...FICHA_COM_NOMES,
      nome: 'Odila Varga',
    };
    const lexico = lexicoPadrao(ficha);
    expect(entidadesDe('Odila Varga seca o copo.', lexico)).toEqual([['Odila Varga', 'jogador']]);
    expect(entidadesDe('Odila não levanta os olhos.', lexico)).toEqual([['Odila', 'jogador']]);

    const fichaMoeda = { ...FICHA_COM_NOMES, nome: 'Moeda de prata' };
    const lexicoMoeda = lexicoPadrao(fichaMoeda);
    // "Moeda de prata fria" (item, 18) vence "Moeda de prata" (jogador, 14) pelo maior alias.
    expect(entidadesDe('A Moeda de prata fria some na palma.', lexicoMoeda)).toEqual([
      ['Moeda de prata fria', 'item'],
    ]);
    expect(entidadesDe('A Moeda de prata some na palma.', lexicoMoeda)).toEqual([
      ['Moeda de prata', 'jogador'],
    ]);
  });

  it('ignora acentos e caixa, exige fronteira de palavra e não destaca nomes desconhecidos', () => {
    const lexico = lexicoPadrao();

    expect(entidadesDe('odila varga observa.', lexico)).toEqual([['odila varga', 'pessoa']]);
    expect(entidadesDe('ODILA VARGA observa.', lexico)).toEqual([['ODILA VARGA', 'pessoa']]);
    expect(entidadesDe('Breno Cao-Magro entra.', lexico)).toEqual([['Breno Cao-Magro', 'pessoa']]);
    expect(entidadesDe('A TABERNA DO CORVO TORTO está cheia.', lexico)).toEqual([
      ['A TABERNA DO CORVO TORTO', 'lugar'],
    ]);
    expect(entidadesDe('na Taberna do Corvo Torto há fumaça.', lexico)).toEqual([
      ['Taberna do Corvo Torto', 'lugar'],
    ]);
    expect(entidadesDe('Casa do Dizimo range.', lexico)).toEqual([['Casa do Dizimo', 'faccao']]);

    expect(entidadesDe('Kael Ferro olha ao redor.', lexico)).toEqual([]);
    expect(entidadesDe('Odilamente e Odilado não são Odila.', lexico)).toEqual([['Odila', 'pessoa']]);
    expect(entidadesDe('Os sinos da mina tocam.', lexico)).toEqual([]);
    expect(entidadesDe('XTaberna do Corvo Torto', lexico)).toEqual([]);
    expect(entidadesDe('Odila Vargaz', lexico)).toEqual([['Odila', 'pessoa']]);
    expect(entidadesDe('OdilaX', lexico)).toEqual([]);
  });

  it('não cria alias de uma palavra para lugar, item, facção ou saber e exige 4+ letras no primeiro nome', () => {
    const lexico = lexicoPadrao();

    const texto =
      'A mina está vazia, o sino toca, a adaga brilha, a casa range, o dízimo pesa e Tia espera.';
    expect(entidadesDe(texto, lexico)).toEqual([]);

    expect(entidadesDe('A Mina Selada está fechada.', lexico)).toEqual([['A Mina Selada', 'lugar']]);
    expect(entidadesDe('na Mina Selada ninguém entra.', lexico)).toEqual([['Mina Selada', 'lugar']]);
    expect(entidadesDe('A Espada curta está na mesa.', lexico)).toEqual([['Espada curta', 'item']]);
    expect(entidadesDe('Breno observa.', lexico)).toEqual([['Breno', 'pessoa']]);
    expect(entidadesDe('Tia Rosa chama.', lexico)).toEqual([['Tia Rosa', 'pessoa']]);
  });

  it('não interpreta marcação: só destaca o texto canônico e devolve o restante literal', () => {
    const texto = 'Kael olha para **Odila** e <b>Breno</b>.';
    const segmentos = destacarNarracao(texto, lexicoPadrao());

    expect(segmentos.map((segmento) => segmento.texto).join('')).toBe(texto);
    expect(segmentos.filter((segmento) => segmento.categoria !== null)).toEqual([
      { texto: 'Odila', categoria: 'pessoa' },
      { texto: 'Breno', categoria: 'pessoa' },
    ]);
    expect(destacarNarracao('', lexicoPadrao())).toEqual([]);
  });

  it('inclui nomes adicionados por expansões', () => {
    const bundleComExpansao: WorldBundle = {
      ...placeholderWorldBundle,
      expansoes: [
        {
          id: 'porto-de-cinza',
          mundoId: 'vale-da-cinza',
          versao: '0.1.0',
          titulo: 'Porto de Cinza',
          status: 'draft',
          requer: { mundoVersao: '0.2.2', aventuras: [] },
          adiciona: {
            locais: [
              {
                id: 'porto-de-cinza',
                nome: 'O Porto de Cinza',
                descricao: 'Um cais de madeira escura onde os barcos chegam antes do sino.',
                conexoes: [],
                npcsPresentes: [],
              },
            ],
            npcs: [
              {
                id: 'kael-ferro',
                nome: 'Kael Ferro',
                papel: 'Estivador',
                descricao: 'Homem calado que conhece todas as amarras do cais.',
                maneira: 'Fala pouco e olha para as mãos.',
                objetivo: 'Sair do porto antes do inverno.',
                segredo: 'Guarda uma chave do armazém antigo.',
              },
            ],
            itens: [
              {
                id: 'chave-de-bronze',
                nome: 'Chave de bronze',
                tipo: 'chave',
                descricao: 'Chave pesada com a marca de um armazém esquecido.',
              },
            ],
            missoes: [],
          },
          notas: [],
        },
      ],
    };

    const lexico = criarLexicoDestaque({ bundle: bundleComExpansao, personagem: FICHA_COM_NOMES });
    expect(entidadesDe('Kael Ferro chega ao Porto de Cinza com a Chave de bronze.', lexico)).toEqual([
      ['Kael Ferro', 'pessoa'],
      ['Porto de Cinza', 'lugar'],
      ['Chave de bronze', 'item'],
    ]);
  });

  it('funciona sem personagem (apenas o mundo)', () => {
    const lexico = criarLexicoDestaque({ bundle: placeholderWorldBundle, personagem: null });
    expect(entidadesDe('Odila Varga serve a casa.', lexico)).toEqual([['Odila Varga', 'pessoa']]);
    expect(entidadesDe('Viajante observa.', lexico)).toEqual([]);
  });
});
