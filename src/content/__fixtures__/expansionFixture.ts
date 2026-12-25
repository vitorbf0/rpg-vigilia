import type { ExpansionManifest } from '../schema';

/**
 * Fixture usada apenas em testes. Ela prova que uma expansão consegue adicionar
 * local, NPC e missão ao mundo base usando só dados e IDs com namespace próprio.
 */
export const expansionFixture = {
  id: 'ecos-da-fundacao',
  mundoId: 'vale-da-cinza',
  versao: '0.1.0',
  titulo: 'Ecos da Fundação',
  status: 'placeholder',
  requer: {
    mundoVersao: '>=0.1.0',
    aventuras: ['o-dizimo-de-cinza'],
  },
  adiciona: {
    locais: [
      {
        id: 'cripta-do-sino',
        nome: 'A Cripta do Sino',
        descricao:
          'Uma galeria inundada sob a mina, onde ferramentas antigas aparecem arrumadas em círculo todas as manhãs.',
        conexoes: ['mina-selada'],
        npcsPresentes: [],
      },
    ],
    npcs: [
      {
        id: 'o-coveiro',
        nome: 'O Coveiro',
        papel: 'Zelador da cripta',
        descricao:
          'Ninguém lembra de tê-lo contratado, mas ele conhece cada corredor da mina e cobra em silêncio pelo que ouve.',
        maneira: 'Responde com gestos e frases pela metade; nunca olha para a luz de frente.',
        objetivo: 'Manter o sino tocando para que algo maior continue dormindo.',
        segredo: 'Foi ele quem ensinou a Odila o preço exato do dízimo.',
      },
    ],
    itens: [
      {
        id: 'badalo-de-bronze',
        nome: 'Badalo de bronze',
        tipo: 'relíquia',
        descricao: 'Um badalo fundido com cinza e cera. Ainda vibra quando o sino principal se cala.',
      },
    ],
    missoes: [
      {
        id: 'o-preco-do-sino',
        titulo: 'O Preço do Sino',
        resumo: 'Descer à cripta e descobrir por que o sino precisa tocar todas as noites.',
        estagios: [
          {
            id: 'descida',
            titulo: 'A galeria inundada',
            objetivo: 'Encontrar a passagem sob a Mina Selada sem acordar o que dorme ali.',
            conclusao: ['flag:encontrou-a-cripta'],
          },
        ],
        recompensas: ['O badalo de bronze'],
      },
    ],
  },
  notas: ['Expansão de teste da Fase 0; não faz parte da campanha inicial.'],
} satisfies ExpansionManifest;
