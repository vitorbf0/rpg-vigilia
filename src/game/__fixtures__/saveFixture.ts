import { placeholderWorldBundle } from '../../content/placeholderWorld';
import { worldBundleSchema } from '../../content/schema';
import type { ChronicleTurn } from '../schema';
import { fichaViajantePlaceholder } from './characterFixture';

/**
 * Fixture de teste do save v1 congelado (1C). Os dados de turno/estado são
 * literais independentes do código de produção; o snapshot usa o pacote
 * placeholder vigente (mundo 0.2.2 / aventura 0.2.0). Não é cânone.
 */

const bundle = worldBundleSchema.parse(placeholderWorldBundle);
const aventura = bundle.aventuras[0]!;

export const CRIADA_EM_V1 = '2026-12-26T21:00:00.000Z';
export const ATUALIZADA_EM_V1 = '2026-12-26T21:04:00.000Z';

export const snapshotV1Fixture = {
  mundo: { id: bundle.mundo.manifesto.id, versao: bundle.mundo.manifesto.versao },
  aventura: { id: aventura.id, versao: aventura.versao },
  expansoes: [],
  conteudo: {
    mundo: bundle.mundo,
    aventura,
    expansoes: [],
  },
};

export const estadoV1Fixture = {
  localAtualId: 'taberna-corvo-torto',
  flags: { 'ouviu-fofoca-do-porto': true, 'moedas-de-prata': 2 },
  personagem: fichaViajantePlaceholder,
  missoes: [{ id: 'o-dizimo-de-cinza', estagioAtualId: 'prologo', concluida: false }],
  relacoes: {
    'odila-varga': { disposicao: 'amigavel', nota: 'Ela respondeu sem pressa.' },
    'breno-cao-magro': { disposicao: 'desconhecido', nota: 'Ainda não há memória deste encontro.' },
  },
};

export const decisaoSemTesteFixture = {
  narracao:
    'Você deixa a moeda de prata no balcão. Odila olha para ela sem tocá-la por um longo instante, e o salão parece prender a respiração.',
  teste_proposto: null,
  sugestoes: [
    { rotulo: 'Percepção', acao: 'Observo a reação dos outros clientes.' },
    { rotulo: 'Sem teste', acao: 'Pergunto o preço da passagem para o porto.' },
    { rotulo: 'Persuasão', acao: 'Digo que a moeda é dela se ela responder uma pergunta.' },
  ],
} satisfies NonNullable<ChronicleTurn['decision']>;

export const decisaoComTesteFixture = {
  narracao:
    'Odila continua secando o copo, mas os dedos dela param por um instante. Quando finalmente ergue os olhos, há mais cansaço do que surpresa.\n\nEla não responde de imediato.',
  teste_proposto: { pericia: 'persuasao', dificuldade: 'media' },
  sugestoes: [
    { rotulo: 'Percepção', acao: 'Reparo no pano que ela usa para secar as mãos.' },
    { rotulo: 'Sem teste', acao: 'Deixo uma moeda de prata no balcão.' },
    { rotulo: 'Intimidação', acao: 'Digo que não saio daqui sem uma resposta.' },
  ],
} satisfies NonNullable<ChronicleTurn['decision']>;

export const desfechoFixture = {
  narracao:
    'Odila solta o ar devagar e pousa o copo sobre o balcão. "Não é o prefeito quem paga", ela diz baixo. "É quem compra o silêncio de quem ainda tem medo de falar."',
  sugestoes: [
    { rotulo: 'Percepção', acao: 'Procuro o rosto de quem pagou entre os clientes.' },
    { rotulo: 'Sem teste', acao: 'Agradeço e guardo o nome que ela não disse.' },
    { rotulo: 'Intimidação', acao: 'Insisto para ouvir o nome de quem paga.' },
  ],
} satisfies NonNullable<ChronicleTurn['outcome']>;

export const resolucaoPersuasaoFixture = {
  pericia: 'persuasao',
  periciaLabel: 'Persuasão',
  atributo: 'car',
  dificuldade: 'media',
  cd: 13,
  dados: [3],
  dado: 3,
  modificador: -1,
  proficiencia: 0,
  bonus: -1,
  total: 2,
  modo: 'normal',
  sucesso: false,
  critico: null,
  resumoMecanico:
    'Teste de Persuasão (dificuldade média, CD 13): d20 3 −1 (modificador) = total 2 — Falha.',
  efeitosAplicados: [],
} satisfies NonNullable<ChronicleTurn['resolution']>;

export const metaLeituraFixture = {
  provider: 'gemini',
  providerName: 'Google Gemini',
  model: 'gemini-3.8-flash',
  latencyMs: 1400,
  repaired: false,
  logicalCalls: 1,
  leitura: { latencyMs: 1400, repaired: false, logicalCalls: 1 },
} satisfies NonNullable<ChronicleTurn['meta']>;

export const metaComDesfechoFixture = {
  ...metaLeituraFixture,
  latencyMs: 2600,
  logicalCalls: 2,
  desfecho: { latencyMs: 1200, repaired: false, logicalCalls: 1 },
} satisfies NonNullable<ChronicleTurn['meta']>;

export const turnoCompletoSemTesteFixture = {
  id: 'turno-completo-sem-teste',
  action: 'Deixo uma moeda de prata no balcão.',
  tag: 'Sem teste',
  createdAt: '2026-12-26T21:01:00.000Z',
  mode: 'normal',
  phase: 'completa',
  decision: decisaoSemTesteFixture,
  meta: metaLeituraFixture,
} satisfies ChronicleTurn;

export const turnoCompletoComTesteFixture = {
  id: 'turno-completo-com-teste',
  action: 'Pergunto a Odila quem está pagando pelo silêncio.',
  tag: 'Persuasão',
  createdAt: '2026-12-26T21:02:00.000Z',
  mode: 'normal',
  phase: 'completa',
  decision: decisaoComTesteFixture,
  resolution: resolucaoPersuasaoFixture,
  outcome: desfechoFixture,
  meta: metaComDesfechoFixture,
} satisfies ChronicleTurn;

export const turnoPendenteLeituraFixture = {
  id: 'turno-pendente-leitura',
  action: 'Olho para a porta antes de responder.',
  tag: null,
  createdAt: '2026-12-26T21:03:00.000Z',
  mode: 'normal',
  phase: 'pendente-leitura',
} satisfies ChronicleTurn;

export const turnoPendenteRolagemFixture = {
  id: 'turno-pendente-rolagem',
  action: 'Insisto com Odila sobre a mina.',
  tag: 'Persuasão',
  createdAt: '2026-12-26T21:03:10.000Z',
  mode: 'normal',
  phase: 'pendente-rolagem',
  decision: decisaoComTesteFixture,
  meta: metaLeituraFixture,
} satisfies ChronicleTurn;

export const turnoPendenteDesfechoFixture = {
  id: 'turno-pendente-desfecho',
  action: 'Insisto com Odila sobre a mina.',
  tag: 'Persuasão',
  createdAt: '2026-12-26T21:03:20.000Z',
  mode: 'normal',
  phase: 'pendente-desfecho',
  decision: decisaoComTesteFixture,
  resolution: resolucaoPersuasaoFixture,
  meta: metaLeituraFixture,
} satisfies ChronicleTurn;

export const turnoEconomicoComTesteFixture = {
  id: 'turno-economico-com-teste',
  action: 'Pergunto a Odila quem paga pelo silêncio.',
  tag: 'Persuasão',
  createdAt: '2026-12-26T21:03:30.000Z',
  mode: 'economico',
  phase: 'completa',
  decision: decisaoComTesteFixture,
  resolution: resolucaoPersuasaoFixture,
  meta: metaLeituraFixture,
} satisfies ChronicleTurn;

export const turnoErroLeituraFixture = {
  id: 'turno-erro-leitura',
  action: 'Pergunto a Odila sobre o sino.',
  tag: null,
  createdAt: '2026-12-26T21:03:40.000Z',
  mode: 'normal',
  phase: 'erro',
  error: {
    etapa: 'leitura',
    code: 'network',
    message: 'Não foi possível alcançar o provedor.',
    hint: 'Verifique sua conexão e tente novamente.',
  },
} satisfies ChronicleTurn;

export const turnoErroDesfechoFixture = {
  id: 'turno-erro-desfecho',
  action: 'Pergunto a Odila sobre o sino.',
  tag: 'Persuasão',
  createdAt: '2026-12-26T21:03:50.000Z',
  mode: 'normal',
  phase: 'erro',
  decision: decisaoComTesteFixture,
  resolution: resolucaoPersuasaoFixture,
  meta: metaLeituraFixture,
  error: {
    etapa: 'desfecho',
    code: 'rate_limit',
    message: 'O limite gratuito do Google Gemini foi atingido.',
    hint: 'Aguarde alguns minutos ou tente novamente.',
    detail: 'RESOURCE_EXHAUSTED',
  },
} satisfies ChronicleTurn;

export const resumoV1Fixture = {
  texto: 'Turnos 1–25: Odila revelou que a Casa do Dízimo compra o silêncio dos mineiros.',
  turnosCompactados: 25,
  atualizadoEm: '2026-12-26T21:04:00.000Z',
};

export const saveV1Fixture = {
  schemaVersion: 1,
  id: 'partida-v1-fixture-0001',
  criadaEm: CRIADA_EM_V1,
  atualizadaEm: ATUALIZADA_EM_V1,
  ruleset: { id: 'd20-medio', versao: '0.1.0' },
  conteudo: snapshotV1Fixture,
  estado: estadoV1Fixture,
  transcricao: [turnoCompletoSemTesteFixture, turnoCompletoComTesteFixture],
  resumo: null,
};
