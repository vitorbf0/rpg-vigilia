/**
 * Sugestões locais da criação de personagem (Fase 1A.1 / Q-015).
 * Conteúdo provisório de apoio: não é cânone e nunca preenche nada sem o
 * clique explícito do jogador. A criação funciona por completo sem IA.
 */

export interface SugestaoAparencia {
  id: string;
  rotulo: string;
  texto: string;
}

export interface SugestaoHistoria {
  id: string;
  rotulo: string;
  texto: string;
}

/** Marcador substituído pelo nome digitado nas sugestões de história. */
export const MARCADOR_NOME_HISTORIA = '{nome}';

/** Nomes locais de fantasia, sem IA: sugestões opcionais para um RPG inspirado em D&D. */
export const NOMES_SUGERIDOS = [
  'Aldric',
  'Bruna',
  'Corvin',
  'Helena',
  'Isolda',
  'Mirela',
  'Tobias',
  'Vasco',
] as const;

export const APARENCIAS_SUGERIDAS: readonly SugestaoAparencia[] = [
  {
    id: 'cansado-do-porto',
    rotulo: 'Cansado do porto',
    texto:
      'Olhos cinzentos e fundos, cabelo escuro preso às pressas e um casaco de lã gasto nas dobras dos cotovelos. Cheira a chuva, corda molhada e fumaça de lampião.',
  },
  {
    id: 'marcas-da-mina',
    rotulo: 'Marcas da mina',
    texto:
      'Pele marcada pela poeira clara da escavação, mãos firmes com calos antigos e uma cicatriz fina atravessando a sobrancelha. Fala baixo e observa antes de sorrir.',
  },
  {
    id: 'forasteiro-polidos',
    rotulo: 'Forasteiro de modos',
    texto:
      'Roupas escuras bem cortadas, mas gastas na barra das botas de tanto caminhar. Postura ereta, voz pausada e o hábito de medir a porta antes de entrar em qualquer lugar.',
  },
];

export const HISTORIAS_SUGERIDAS: readonly SugestaoHistoria[] = [
  {
    id: 'divida-no-porto',
    rotulo: 'Dívida no porto',
    texto:
      '{nome} chegou ao Vale da Cinza com uma dívida pequena e um nome que não abre portas. Trabalhou alguns invernos nos armazéns do cais, aprendeu a reconhecer quem paga em prata e quem paga em promessas, e partiu quando percebeu que o dízimo de cinza também cobrava dos que nada tinham a dar.',
  },
  {
    id: 'ultima-do-oficio',
    rotulo: 'Última do ofício',
    texto:
      '{nome} foi criado entre ferramentas e turnos antes do amanhecer. Quando o sino da Mina Selada mudou de hora, percebeu que o ofício da família tinha acabado — e que alguém no vale sabia exatamente por quê. Agora procura uma resposta que não custe outra geração.',
  },
  {
    id: 'juramento-quebrado',
    rotulo: 'Juramento quebrado',
    texto:
      '{nome} deixou para trás uma promessa feita em voz alta e um lugar onde o nome ainda pesa. Chegou à Taberna do Corvo Torto sem bagagem demais e com uma pergunta guardada: por que o sino da mina toca antes do amanhecer? Talvez a resposta valha mais do que o próprio juramento.',
  },
];

/** Preenche a sugestão de história com o nome atual (ou “Viajante” se vazio). */
export function preencherSugestaoHistoria(texto: string, nome: string): string {
  const limpo = nome.trim();
  return texto.replaceAll(MARCADOR_NOME_HISTORIA, limpo.length > 0 ? limpo : 'Viajante');
}

export interface SugestoesCompanheiro {
  rotulo: string;
  placeholderNome: string;
  placeholderDescricao: string;
  nomes: readonly string[];
  descricoes: readonly string[];
}

export const COMPANHEIRO_SUGESTOES: Record<'pessoa' | 'animal', SugestoesCompanheiro> = {
  pessoa: {
    rotulo: 'Pessoa',
    placeholderNome: 'Ex.: Tia Rosa',
    placeholderDescricao: 'Como essa pessoa se parece, o que faz e por que viaja com você.',
    nomes: ['Tia Rosa', 'Velho Anselmo', 'Lia, do porto'],
    descricoes: [
      'Mais velha, prática e difícil de impressionar. Conhece todo mundo no vale e nunca diz o que sabe de graça.',
      'Calado, de mãos rápidas e olhar atento. Segue você menos por lealdade do que por curiosidade.',
    ],
  },
  animal: {
    rotulo: 'Animal',
    placeholderNome: 'Ex.: Corvo',
    placeholderDescricao: 'Que bicho é, como é o temperamento e como ele segue você.',
    nomes: ['Corvo', 'Cadela Cinza', 'Mula Teimosa'],
    descricoes: [
      'Um cão magro de pelo curto que fareja cinza antes de todos e rosna para quem chega perto demais.',
      'Um corvo de asa marcada que pousa no seu ombro quando a noite fica quieta demais.',
    ],
  },
};

export const EXEMPLOS_CLASSE_PERSONALIZADA = [
  'Um vigia que conhece cada beco do porto e protege quem carrega o dízimo.',
  'Uma curandeira que aprendeu a ler febres e mentiras antes de aprender a rezar.',
  'Um caçador de cinzas que segue rastros que ninguém mais consegue ver.',
] as const;
