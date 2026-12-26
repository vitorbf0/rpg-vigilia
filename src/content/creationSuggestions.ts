/**
 * Sugestões locais da criação de personagem (Fase 1A.1 / Q-015; catálogos
 * ampliados e sorteados na 1B.4, D-033).
 * Conteúdo provisório de apoio: não é cânone e nunca preenche nada sem o
 * clique explícito do jogador. A criação funciona por completo sem IA.
 */
import { createCryptoRng } from '../game/rules/rng';
import type { Rng } from '../game/rules/types';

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

/** Quantidade de sugestões exibidas por sorteio em cada passo da criação. */
export const QUANTIDADE_NOMES_SUGERIDOS = 6;
export const QUANTIDADE_APARENCIAS_SUGERIDAS = 3;
export const QUANTIDADE_HISTORIAS_SUGERIDAS = 3;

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
  'Alma',
  'Dária',
  'Edric',
  'Fiora',
  'Gareth',
  'Hilda',
  'Ivo',
  'Jora',
  'Lira',
  'Lucan',
  'Nadia',
  'Orin',
  'Sela',
  'Teren',
  'Yara',
  'Zeno',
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
  {
    id: 'cicatriz-de-batalha',
    rotulo: 'Cicatriz de batalha',
    texto:
      'Cabelo ruivo apagado preso em uma trança curta, mandíbula tensa e uma cicatriz antiga cruzando o queixo. Mantém a mão perto do cinto mesmo quando sorri.',
  },
  {
    id: 'estudiosa-de-olhar-distante',
    rotulo: 'Estudiosa de olhar distante',
    texto:
      'Óculos de armação fina remendados com fita, tinta seca nos dedos e um casaco azul-escuro cheio de bolsos. Costuma repetir palavras baixinho para não esquecer.',
  },
  {
    id: 'saltimbanco-das-estradas',
    rotulo: 'Saltimbanco das estradas',
    texto:
      'Cabelo cacheado bagunçado, roupas coloridas e gastas pelo tempo e um sino pequeno costurado na manga. Tem sempre uma história pronta e um sorriso meio torto.',
  },
  {
    id: 'veterano-taciturno',
    rotulo: 'Veterano taciturno',
    texto:
      'Ombros largos, barba grisalha por fazer e olheiras fundas de quem dorme pouco. Fala raramente, mas quando fala todos na mesa escutam.',
  },
  {
    id: 'jovem-do-campo',
    rotulo: 'Jovem do campo',
    texto:
      'Rosto queimado pelo sol, cabelo claro desalinhado e roupa de linho simples com manchas de terra. Observa tudo com curiosidade e aperta o cinto quando fica nervoso.',
  },
  {
    id: 'nobre-caido',
    rotulo: 'Nobre caído',
    texto:
      'Roupas de corte já desbotadas, mas ainda bem costuradas, e um anel de sinete que insiste em girar no dedo. Postura impecável, mesmo quando não há plateia.',
  },
  {
    id: 'cacadora-de-fronteira',
    rotulo: 'Caçadora de fronteira',
    texto:
      'Capa de couro curtida pela chuva, cabelo escuro em trança prática e um colar de contas que não combina com nada. Move-se sem fazer barulho e raramente pisca primeiro.',
  },
  {
    id: 'curandeiro-de-aldeia',
    rotulo: 'Curandeiro de aldeia',
    texto:
      'Mãos macias de quem prepara ervas, cheiro constante de folha seca e um avental surrado por cima da roupa de viagem. Escuta mais do que fala.',
  },
  {
    id: 'errante-marcado-pelo-fogo',
    rotulo: 'Errante marcado pelo fogo',
    texto:
      'Pele bronzeada, olhos claros e uma queimadura antiga subindo pelo antebraço. Ri fácil para disfarçar o hábito de olhar para a saída antes de entrar.',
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
  {
    id: 'aprendiz-de-forja',
    rotulo: 'Aprendiz de forja',
    texto:
      '{nome} cresceu ouvindo o martelo bater antes do sol nascer. Aprendeu a reconhecer metal bom pelo som e gente ruim pelo aperto de mão, e jurou nunca mais trabalhar para quem esquece de pagar. Chegou ao vale com uma ferramenta velha e a teimosia de quem ainda acredita em trabalho bem feito.',
  },
  {
    id: 'olhos-do-cais',
    rotulo: 'Olhos do cais',
    texto:
      '{nome} passou a infância entre caixotes e redes, aprendendo a ler marés e rostos com a mesma facilidade. Quando um carregamento inteiro sumiu numa noite sem lua, ficou com a culpa e com uma pergunta. Agora segue para o interior em busca de quem lucrou com o silêncio.',
  },
  {
    id: 'busca-por-reliquias',
    rotulo: 'Busca por relíquias',
    texto:
      'Dizem que {nome} nunca voltou de uma ruína de mãos vazias. Aprendeu sozinho a distinguir armadilhas antigas de rabiscos de criança e a desconfiar de mapas bons demais. Chegou ao Vale da Cinza atrás de um objeto que, segundo a lenda, não deveria existir mais.',
  },
  {
    id: 'soldado-licenciado',
    rotulo: 'Soldado licenciado',
    texto:
      '{nome} serviu anos numa companhia que não existe mais nos registros. Sabe marchar, montar acampamento e ficar calado quando a resposta custa caro. Depois da última ordem — que preferiu não cumprir — trocou o estandarte por uma estrada sem destino certo.',
  },
  {
    id: 'cronista-viajante',
    rotulo: 'Cronista viajante',
    texto:
      '{nome} coleciona histórias como outros colecionam moedas: ouve com atenção, anota o essencial e nunca conta a mesma versão duas vezes. Chegou à Taberna do Corvo Torto atrás do relato que falta em seu caderno — e talvez de alguém que prefere que ele continue em branco.',
  },
  {
    id: 'exilado-da-familia',
    rotulo: 'Exilado da família',
    texto:
      '{nome} deixou uma casa grande e um nome respeitado por motivo que não divide com estranhos. Leva pouca bagagem, boas maneiras e uma habilidade suspeita para abrir fechaduras. No Vale da Cinza, ninguém pergunta de onde veio; todos perguntam o que sabe fazer.',
  },
  {
    id: 'guia-de-trilhas',
    rotulo: 'Guia de trilhas',
    texto:
      '{nome} conhece atalhos que não aparecem em mapa nenhum e prefere a companhia de tempestades à de multidões. Foi contratado para atravessar a região, mas o contratante desapareceu antes do combinado. Agora procura o próximo trecho da estrada e uma boa razão para ficar.',
  },
  {
    id: 'promessa-pendente',
    rotulo: 'Promessa pendente',
    texto:
      'Uma vez, {nome} prometeu a alguém que voltaria antes do inverno. O inverno passou, e depois outro, e a promessa virou uma sombra que não larga. Chegou ao vale decidindo que desta vez cumpriria a palavra — mesmo que precisasse descobrir primeiro o que aconteceu com quem a recebeu.',
  },
  {
    id: 'curiosa-das-cinzas',
    rotulo: 'Curiosa das cinzas',
    texto:
      'Desde criança, {nome} faz a mesma pergunta: por que o sino toca antes do amanhecer? Os mais velhos mudam de assunto, os viajantes riem e os sacerdotes oferecem respostas prontas demais. Cansada de ouvir meias verdades, partiu para ver de perto o que a cinza esconde.',
  },
];

/** Preenche a sugestão de história com o nome atual (ou “Viajante” se vazio). */
export function preencherSugestaoHistoria(texto: string, nome: string): string {
  const limpo = nome.trim();
  return texto.replaceAll(MARCADOR_NOME_HISTORIA, limpo.length > 0 ? limpo : 'Viajante');
}

export interface OpcoesSorteio<T> {
  /** Fonte de aleatoriedade; em produção o padrão é `crypto.getRandomValues`. */
  rng?: Rng;
  /** Conjunto exibido antes, para evitar repetir a mesma seleção sem mudança visível. */
  anterior?: readonly T[];
}

function conjuntoIgual<T>(a: readonly T[], b: readonly T[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const base = new Set(a);
  return b.every((item) => base.has(item));
}

function selecaoDeterministica<T>(itens: readonly T[], total: number, anterior: readonly T[]): T[] {
  const ultimo = anterior[anterior.length - 1];
  const indice = ultimo === undefined ? -1 : itens.indexOf(ultimo);
  const inicio = indice >= 0 ? (indice + 1) % itens.length : 0;
  return Array.from({ length: total }, (_, posicao) => itens[(inicio + posicao) % itens.length]!);
}

/**
 * Sorteia `quantidade` itens distintos (amostragem parcial por Fisher-Yates)
 * usando o RNG injetado (sem viés). Se o sorteio repetir exatamente o conjunto
 * `anterior` e houver itens de sobra, troca o último item para garantir mudança
 * visível (também útil com RNG determinístico em testes/E2E). Se o RNG falhar,
 * usa uma rotação determinística. Nunca altera o catálogo original.
 */
export function sortearSemRepetir<T>(
  itens: readonly T[],
  quantidade: number,
  opcoes: OpcoesSorteio<T> = {},
): T[] {
  const total = Math.min(Math.max(Math.trunc(quantidade) || 0, 0), itens.length);
  if (total === 0) {
    return [];
  }
  const anterior = opcoes.anterior ?? [];
  let escolhidos: T[];
  try {
    const rng = opcoes.rng ?? createCryptoRng();
    const pool = [...itens];
    for (let i = 0; i < total; i += 1) {
      const restantes = pool.length - i;
      if (restantes <= 1) {
        break;
      }
      const j = i + rng.roll(restantes) - 1;
      [pool[i], pool[j]] = [pool[j]!, pool[i]!];
    }
    escolhidos = pool.slice(0, total);
  } catch {
    return selecaoDeterministica(itens, total, anterior);
  }
  if (anterior.length > 0 && total < itens.length && conjuntoIgual(escolhidos, anterior)) {
    const fora = itens.find((item) => !escolhidos.includes(item));
    if (fora !== undefined) {
      escolhidos = [...escolhidos.slice(0, total - 1), fora];
    }
  }
  return escolhidos;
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
    placeholderNome: 'Ex.: Maren, a escudeira',
    placeholderDescricao: 'Como essa pessoa se parece, o que faz e por que viaja com você.',
    nomes: ['Maren, a escudeira', 'Velho Anselmo', 'Lia, do porto'],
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
