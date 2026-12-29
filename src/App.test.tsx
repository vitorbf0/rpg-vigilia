// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { AI_STORAGE_KEYS } from './ai/keyStore';
import type { AIConfig } from './ai/types';
import { PREFS_STORAGE_KEY } from './app/prefs';
import {
  saveV1Fixture,
  turnoCompletoSemTesteFixture,
  turnoPendenteDesfechoFixture,
  turnoPendenteLeituraFixture,
  turnoPendenteRolagemFixture,
} from './game/__fixtures__/saveFixture';
import {
  LIMITE_IMPORT_BYTES,
  LIMITE_SAVE_BYTES,
  SAVE_STORAGE_KEY,
} from './game/saveStore';
import { campaignSaveSchema, type CampaignSave } from './game/schema';
import { pwaMock } from './test/pwaRegisterMock';

const GEMINI_CONFIG: AIConfig = {
  provider: 'gemini',
  apiKey: 'AIza-chave-ficticia-de-teste',
  model: 'gemini-3.8-flash',
};

const VALID_DECISION = {
  narracao:
    'Odila continua secando o copo, mas os dedos dela param por um instante. Quando finalmente ergue os olhos, há mais cansaço do que surpresa.\n\nEla não responde de imediato.',
  teste_proposto: { pericia: 'Persuasão', dificuldade: 'media' },
  sugestoes: [
    { rotulo: 'Percepção', acao: 'Reparo no pano que ela usa para secar as mãos.' },
    { rotulo: 'Sem teste', acao: 'Deixo uma moeda de prata no balcão.' },
    { rotulo: 'Intimidação', acao: 'Digo que não saio daqui sem uma resposta.' },
  ],
};

const VALID_DECISION_NO_TEST = {
  narracao:
    'Você deixa a moeda de prata no balcão. Odila olha para ela sem tocá-la por um longo instante, e o salão parece prender a respiração.',
  teste_proposto: null,
  sugestoes: [
    { rotulo: 'Percepção', acao: 'Observo a reação dos outros clientes.' },
    { rotulo: 'Sem teste', acao: 'Pergunto o preço da passagem para o porto.' },
    { rotulo: 'Persuasão', acao: 'Digo que a moeda é dela se ela responder uma pergunta.' },
  ],
};

const VALID_OUTCOME = {
  narracao:
    'Odila solta o ar devagar e pousa o copo sobre o balcão. "Não é o prefeito quem paga", ela diz baixo. "É quem compra o silêncio de quem ainda tem medo de falar."',
  sugestoes: [
    { rotulo: 'Percepção', acao: 'Procuro o rosto de quem pagou entre os clientes.' },
    { rotulo: 'Sem teste', acao: 'Agradeço e guardo o nome que ela não disse.' },
    { rotulo: 'Intimidação', acao: 'Insisto para ouvir o nome de quem paga.' },
  ],
};

type EtapaPedido = 'leitura' | 'desfecho' | 'conexao' | 'outra';

function geminiHttpResponse(payload: unknown, status = 200): Response {
  return new Response(
    JSON.stringify({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(payload) }] } }],
    }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
}

function geminiErrorResponse(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function geminiConnectionResponse(): Response {
  return geminiHttpResponse({ ok: true, mensagem: 'O Mestre está pronto.' });
}

function bodyOf(init: RequestInit | undefined): Record<string, unknown> {
  return JSON.parse(String(init?.body)) as Record<string, unknown>;
}

function promptDe(init: RequestInit | undefined): string {
  const body = bodyOf(init);
  return (body.contents as Array<{ parts: Array<{ text: string }> }>)[0]?.parts[0]?.text ?? '';
}

function sistemaDe(init: RequestInit | undefined): string {
  const body = bodyOf(init);
  return (body.systemInstruction as { parts: Array<{ text: string }> } | undefined)?.parts[0]?.text ?? '';
}

function etapaDoPedido(init: RequestInit | undefined): EtapaPedido {
  const system = sistemaDe(init);
  if (system.includes('verificador de conexão')) {
    return 'conexao';
  }
  if (system.includes('segunda etapa (desfecho)')) {
    return 'desfecho';
  }
  if (system.includes('primeira etapa (leitura)')) {
    return 'leitura';
  }
  return 'outra';
}

function stubFetch(implementation: (url: string, init?: RequestInit) => Promise<Response>) {
  const mock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => implementation(String(input), init));
  vi.stubGlobal('fetch', mock);
  return mock;
}

function stubGemini(
  handler: (etapa: EtapaPedido, init: RequestInit | undefined, chamada: number) => Response | Promise<Response>,
) {
  let chamada = 0;
  return stubFetch(async (_url, init) => {
    chamada += 1;
    return handler(etapaDoPedido(init), init, chamada);
  });
}

let reiniciarDados: (() => void) | null = null;

/** Fixa os valores de `crypto.getRandomValues` para rolagens determinísticas (valor 2 → d20 3). */
function fixarDados(...valores: number[]) {
  let indice = 0;
  const spy = vi.spyOn(window.crypto, 'getRandomValues').mockImplementation(((array: Uint32Array) => {
    const valor = valores[Math.min(indice, valores.length - 1)] ?? 0;
    indice += 1;
    array[0] = valor;
    return array;
  }) as typeof window.crypto.getRandomValues);
  // As sugestões locais da criação sorteiam com `crypto.getRandomValues` ao montar;
  // os testes de rolagem medem só as chamadas feitas depois de deixar a criação.
  reiniciarDados = () => {
    indice = 0;
    spy.mockClear();
  };
  return spy;
}

function seedSession(config: AIConfig = GEMINI_CONFIG) {
  window.sessionStorage.setItem(AI_STORAGE_KEYS.session, JSON.stringify(config));
}

async function createViajante(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Usar Viajante (Batedor)' }));
  reiniciarDados?.();
}

async function enviarAcao(user: ReturnType<typeof userEvent.setup>, texto: string) {
  await user.type(screen.getByLabelText('Sua ação'), texto);
  await user.click(screen.getByRole('button', { name: 'Enviar ação ao Mestre' }));
}

async function rolarDado(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /^Rolar D20 de / }));
}

async function pularRevelacao(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Pular animação' }));
}

function stubMatchMedia({
  compact = false,
  reduceMotion = false,
}: { compact?: boolean; reduceMotion?: boolean } = {}) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reduceMotion : compact,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function cartoesDeRolagem(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('.roll-card'));
}

function turnos(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('.turn'));
}

function regiaoLive(): HTMLElement {
  return document.querySelector<HTMLElement>('.sr-only[role="status"]') as HTMLElement;
}

/** Texto integral da prosa do Mestre (atravessa spans do destaque narrativo). */
function prosaMestre(): string[] {
  return Array.from(document.querySelectorAll<HTMLElement>('.master-prose p')).map(
    (paragrafo) => paragrafo.textContent ?? '',
  );
}

function prosaContem(trecho: string | RegExp): boolean {
  return prosaMestre().some((texto) =>
    typeof trecho === 'string' ? texto.includes(trecho) : trecho.test(texto),
  );
}

async function aguardarProsa(trecho: string | RegExp): Promise<void> {
  await waitFor(() => expect(prosaContem(trecho)).toBe(true));
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  pwaMock.reset();
  // jsdom usa viewport 1024px; fixa o layout desktop e movimento normal para os testes de App.
  stubMatchMedia();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('App — Mesa de prova', () => {
  it('sem chave, clicar numa sugestão abre as configurações; salvar envia a ação, o Ruleset rola e o Mestre narra o desfecho', async () => {
    const user = userEvent.setup();
    const rolagem = fixarDados(2); // d20 3 com modificador -1 → total 2, falha contra CD 13
    const fetchMock = stubGemini((etapa) =>
      geminiHttpResponse(etapa === 'desfecho' ? VALID_OUTCOME : VALID_DECISION),
    );

    render(<App />);
    await createViajante(user);

    expect(screen.getByRole('heading', { name: 'A mesa está pronta. Falta a sua chave.' })).toBeInTheDocument();
    const suggestionGroup = screen.getByRole('group', { name: 'Sugestões de ação' });
    const firstSuggestion = within(suggestionGroup).getAllByRole('button')[0];
    expect(firstSuggestion).toHaveTextContent('Pergunto a Odila, sem pressa, quem está pagando');

    await user.click(firstSuggestion as HTMLElement);

    const dialog = screen.getByRole('dialog', { name: 'Sua chave, seu Mestre' });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Salvar e enviar ação' })).toBeInTheDocument();
    expect(within(dialog).getByText('Sua ação será enviada ao salvar.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText('Chave de API', { selector: 'input' }), GEMINI_CONFIG.apiKey);
    await user.click(within(dialog).getByRole('button', { name: 'Salvar e enviar ação' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await aguardarProsa(/Odila continua secando o copo/);
    // Leitura com teste pausa antes de rolar ou chamar o desfecho.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(rolagem).not.toHaveBeenCalled();
    const proposta = cartoesDeRolagem()[0] as HTMLElement;
    expect(proposta).toHaveAttribute('data-roll-state', 'proposta');
    expect(within(proposta).getByText('Teste proposto')).toBeInTheDocument();
    expect(within(proposta).getByRole('button', { name: 'Rolar D20 de Persuasão, CD 13' })).toBeInTheDocument();
    expect(screen.getByText('Aguardando sua rolagem')).toBeInTheDocument();
    expect(screen.getByText('Role o D20 para continuar.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Digo que não saio daqui sem uma resposta/ })).not.toBeInTheDocument();
    expect(regiaoLive()).toHaveTextContent('Teste proposto de Persuasão, CD 13. Role o D20 para continuar.');
    expect(prosaContem('Odila solta o ar devagar')).toBe(false);

    await rolarDado(user);
    expect(rolagem).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const emRevelacao = cartoesDeRolagem()[0] as HTMLElement;
    expect(emRevelacao).toHaveAttribute('data-roll-state', 'resultado');
    expect(emRevelacao).toHaveAttribute('data-reveal-stage', 'dado');
    expect(within(emRevelacao).getByRole('button', { name: 'Pular animação' })).toBeInTheDocument();
    expect(screen.getByText('Resolvendo o teste')).toBeInTheDocument();
    expect(screen.getByText('O Ruleset está resolvendo o teste; aguarde o resultado.')).toBeInTheDocument();
    expect(regiaoLive()).not.toHaveTextContent('Teste de Persuasão resolvido');

    await pularRevelacao(user);
    await aguardarProsa(/Odila solta o ar devagar/);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain('/models/gemini-3.8-flash:generateContent');
    expect(String(url)).not.toContain(GEMINI_CONFIG.apiKey);
    expect(new Headers(init?.headers).get('x-goog-api-key')).toBe(GEMINI_CONFIG.apiKey);
    const body = bodyOf(init);
    const userPrompt = promptDe(init);
    expect(userPrompt).toContain('Pergunto a Odila, sem pressa, quem está pagando');
    expect(userPrompt).toContain('Taberna do Corvo Torto');
    expect(userPrompt).toContain('Odila Varga');
    expect((body.generationConfig as Record<string, unknown>).responseMimeType).toBe('application/json');

    // Etapa 2: recebe a narração da leitura e o resultado mecânico exato do Ruleset.
    const [, initDesfecho] = fetchMock.mock.calls[1] ?? [];
    expect(etapaDoPedido(initDesfecho)).toBe('desfecho');
    const promptDesfecho = promptDe(initDesfecho);
    expect(promptDesfecho).toContain('# Narração da leitura');
    expect(promptDesfecho).toContain('Odila continua secando o copo');
    expect(promptDesfecho).toContain('# Resultado mecânico (já decidido pelo Ruleset');
    expect(promptDesfecho).toContain('d20 3');
    expect(promptDesfecho).toContain('total 2 — Falha');
    expect(rolagem).toHaveBeenCalledTimes(1);

    const cartoes = cartoesDeRolagem();
    expect(cartoes).toHaveLength(1);
    const cartao = cartoes[0] as HTMLElement;
    expect(within(cartao).getByText('Resultado do teste')).toBeInTheDocument();
    expect(within(cartao).getByText('Persuasão')).toBeInTheDocument();
    expect(within(cartao).getByText('Dificuldade média')).toBeInTheDocument();
    expect(within(cartao).getByText('CD 13')).toBeInTheDocument();
    expect(within(cartao).getByText('d20 3')).toBeInTheDocument();
    expect(within(cartao).getByText('−1')).toBeInTheDocument();
    expect(within(cartao).getByText('Falha')).toBeInTheDocument();
    expect(within(cartao).getByText(/total 2 — Falha\./)).toBeInTheDocument();

    expect(screen.getByText('JSON validado')).toBeInTheDocument();
    expect(screen.getByText('Google Gemini')).toBeInTheDocument();
    expect(screen.getByText('2 chamadas')).toBeInTheDocument();
    expect(screen.getByText('Sugestões do Mestre')).toBeInTheDocument();
    expect(screen.getByText('Procuro o rosto de quem pagou entre os clientes.')).toBeInTheDocument();
    expect(screen.getByText('Persuasão', { selector: '.tag' })).toBeInTheDocument();
    expect(screen.queryByText(/A rolagem entra na Fase 1/)).not.toBeInTheDocument();
    expect(screen.queryByText('A mesa está pronta. Falta a sua chave.')).not.toBeInTheDocument();

    // aria-live anuncia o turno concluído sem repetir o texto visível da narração.
    const live = regiaoLive();
    expect(live).toHaveTextContent('Desfecho narrado pelo Mestre.');
    expect(live.textContent ?? '').not.toContain('Odila continua secando o copo');
    expect(live.textContent ?? '').not.toContain('Odila solta o ar devagar');

    // Privacidade: por padrão a chave fica só em sessionStorage.
    expect(window.sessionStorage.getItem(AI_STORAGE_KEYS.session)).toContain(GEMINI_CONFIG.apiKey);
    expect(window.localStorage.getItem(AI_STORAGE_KEYS.local)).toBeNull();
  }, 15_000);

  it('JSON fora do contrato dispara um reparo; se falhar de novo, mostra erro sem rolar nada e permite tentar novamente', async () => {
    const user = userEvent.setup();
    seedSession();
    const rolagem = fixarDados(2);
    const fetchMock = stubGemini((etapa, _init, chamada) => {
      if (chamada <= 2) {
        return geminiHttpResponse({ narracao: 'curta demais' });
      }
      return geminiHttpResponse(etapa === 'desfecho' ? VALID_OUTCOME : VALID_DECISION);
    });

    render(<App />);
    await createViajante(user);
    await enviarAcao(user, 'Pergunto sobre o sino.');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('A resposta do Mestre não seguiu o formato esperado.');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const repairBody = bodyOf(fetchMock.mock.calls[1]?.[1]);
    const repairPrompt = promptDe(fetchMock.mock.calls[1]?.[1]);
    expect(repairBody.systemInstruction).toBeDefined();
    expect(repairPrompt).toContain('# Correção obrigatória de formato — etapa de leitura');
    expect(repairPrompt).toContain('curta demais');

    expect(within(alert).getByText('invalid_response')).toBeInTheDocument();
    expect(within(alert).getByText(/Nada foi rolado nem alterado/)).toBeInTheDocument();
    // Falha na leitura não rola dados nem cria cartão de resultado.
    expect(rolagem).not.toHaveBeenCalled();
    expect(cartoesDeRolagem()).toHaveLength(0);

    await user.click(within(alert).getByRole('button', { name: 'Tentar novamente' }));

    await aguardarProsa(/Odila continua secando o copo/);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(etapaDoPedido(fetchMock.mock.calls[2]?.[1])).toBe('leitura');
    expect(rolagem).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Rolar D20 de Persuasão, CD 13' })).toBeInTheDocument();

    await rolarDado(user);
    await pularRevelacao(user);

    await aguardarProsa(/Odila solta o ar devagar/);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(etapaDoPedido(fetchMock.mock.calls[3]?.[1])).toBe('desfecho');
    expect(rolagem).toHaveBeenCalledTimes(1);
    expect(cartoesDeRolagem()).toHaveLength(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('JSON validado')).toBeInTheDocument();
  });

  it('testa a conexão, salva com “Lembrar neste dispositivo” e remove a chave depois', async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch(async () => geminiConnectionResponse());

    render(<App />);
    await createViajante(user);
    await user.click(screen.getByRole('button', { name: 'Configurar o Mestre de IA' }));

    const dialog = screen.getByRole('dialog', { name: 'Sua chave, seu Mestre' });
    await user.type(within(dialog).getByLabelText('Chave de API', { selector: 'input' }), GEMINI_CONFIG.apiKey);
    await user.click(within(dialog).getByRole('button', { name: 'Testar conexão' }));

    expect(await within(dialog).findByText(/Conexão validada em/)).toBeInTheDocument();
    expect(within(dialog).getByText('“O Mestre está pronto.”')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const connectionBody = bodyOf(fetchMock.mock.calls[0]?.[1]);
    const connectionSystem = (
      connectionBody.systemInstruction as { parts: Array<{ text: string }> }
    ).parts[0]?.text;
    expect(connectionSystem).toContain('verificador de conexão');

    await user.click(within(dialog).getByRole('checkbox', { name: /Lembrar neste dispositivo/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar e usar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(AI_STORAGE_KEYS.local)).toContain(GEMINI_CONFIG.apiKey);
    expect(window.sessionStorage.getItem(AI_STORAGE_KEYS.session)).toBeNull();
    expect(screen.getByRole('button', { name: /Configurações do Mestre de IA/ })).toHaveTextContent('Gemini');

    await user.click(screen.getByRole('button', { name: /Configurações do Mestre de IA/ }));
    const reopened = screen.getByRole('dialog', { name: 'Sua chave, seu Mestre' });
    expect(within(reopened).getByLabelText('Chave de API', { selector: 'input' })).toHaveValue(GEMINI_CONFIG.apiKey);
    expect(within(reopened).getByRole('checkbox', { name: /Lembrar neste dispositivo/ })).toBeChecked();

    await user.click(within(reopened).getByRole('button', { name: 'Remover chave' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(AI_STORAGE_KEYS.local)).toBeNull();
    expect(window.sessionStorage.getItem(AI_STORAGE_KEYS.session)).toBeNull();
    expect(screen.getByRole('heading', { name: 'A mesa está pronta. Falta a sua chave.' })).toBeInTheDocument();
  });

  it('permite escolher OpenRouter com um modelo personalizado e não chama a rede ao salvar', async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch(async () => {
      throw new Error('fetch não deveria ser chamado neste teste');
    });

    render(<App />);
    await createViajante(user);
    await user.click(screen.getByRole('button', { name: 'Configurar o Mestre de IA' }));
    const dialog = screen.getByRole('dialog', { name: 'Sua chave, seu Mestre' });

    await user.click(within(dialog).getByRole('radio', { name: /OpenRouter/ }));
    expect(within(dialog).getByLabelText('Chave de API', { selector: 'input' })).toHaveValue('');
    expect(within(dialog).getByLabelText('Modelo', { selector: 'select' })).toHaveValue(
      'nvidia/nemotron-3.5-super-vl:free',
    );

    await user.selectOptions(within(dialog).getByLabelText('Modelo', { selector: 'select' }), '__custom__');
    const customInput = within(dialog).getByLabelText('ID do modelo personalizado');
    await user.type(customInput, 'meu/modelo:free');
    await user.type(within(dialog).getByLabelText('Chave de API', { selector: 'input' }), 'sk-or-v1-ficticia');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar e usar' }));

    expect(fetchMock).not.toHaveBeenCalled();
    const stored = JSON.parse(window.sessionStorage.getItem(AI_STORAGE_KEYS.session) ?? '{}') as AIConfig;
    expect(stored).toEqual({
      provider: 'openrouter',
      apiKey: 'sk-or-v1-ficticia',
      model: 'meu/modelo:free',
    });
    expect(screen.getByRole('button', { name: /Configurações do Mestre de IA/ })).toHaveTextContent('OpenRouter');
    expect(screen.getByRole('button', { name: /Configurações do Mestre de IA/ })).toHaveTextContent('meu/modelo:free');
  });

  it('valida campos obrigatórios antes de testar ou salvar', async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch(async () => geminiConnectionResponse());

    render(<App />);
    await createViajante(user);
    await user.click(screen.getByRole('button', { name: 'Configurar o Mestre de IA' }));
    const dialog = screen.getByRole('dialog', { name: 'Sua chave, seu Mestre' });

    await user.click(within(dialog).getByRole('button', { name: 'Testar conexão' }));
    expect(within(dialog).getByText('Informe sua chave de API para continuar.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText('Chave de API', { selector: 'input' }), 'AIza-teste');
    await user.selectOptions(within(dialog).getByLabelText('Modelo', { selector: 'select' }), '__custom__');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar e usar' }));

    expect(within(dialog).getByText('Informe o ID do modelo personalizado.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('abre na criação, inicia com o Viajante e mostra ficha viva, relações iniciais e troca de personagem', async () => {
    const user = userEvent.setup();
    stubFetch(async () => {
      throw new Error('fetch não deveria ser chamado neste teste');
    });

    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'A Taberna do Corvo Torto' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abrir ficha e relações' })).not.toBeInTheDocument();

    await createViajante(user);

    expect(screen.getByRole('heading', { name: 'A Taberna do Corvo Torto' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' })).not.toBeInTheDocument();

    const sheet = screen.getByRole('complementary', { name: 'Ficha e relações' });
    expect(within(sheet).getByRole('heading', { name: 'Viajante' })).toBeInTheDocument();
    expect(within(sheet).getByText('Batedor · Nível 1')).toBeInTheDocument();
    expect(within(sheet).getByText('Vale da Cinza')).toBeInTheDocument();
    expect(within(sheet).queryByText(/Prévia ilustrativa/)).not.toBeInTheDocument();

    const vitals = within(sheet).getByRole('group', { name: 'Estatísticas vitais' });
    expect(vitals).toHaveTextContent('21/21');
    expect(vitals).toHaveTextContent('13');
    expect(vitals).toHaveTextContent('+2');

    const perceptionRow = within(sheet).getByText('Percepção').closest('li');
    expect(perceptionRow?.querySelector('.skill-dot')).toHaveClass('is-trained');
    expect(perceptionRow?.querySelector('.skill-bonus')).toHaveTextContent('+4');
    expect(within(sheet).getByText('Mapa rasgado do porto')).toBeInTheDocument();

    await user.click(within(sheet).getByRole('tab', { name: 'Relações' }));
    expect(within(sheet).getByRole('heading', { name: 'Odila Varga' })).toBeInTheDocument();
    expect(within(sheet).getByRole('heading', { name: 'Breno Cão-Magro' })).toBeInTheDocument();
    expect(within(sheet).getAllByText('Desconhecido')).toHaveLength(2);
    expect(within(sheet).getAllByText(/Ainda não há memória deste encontro\./)).toHaveLength(2);
    expect(within(sheet).queryByText(/comprou o silêncio dos mineiros/)).not.toBeInTheDocument();

    await user.click(within(sheet).getByRole('tab', { name: 'Ficha' }));
    await user.click(within(sheet).getByRole('button', { name: 'Criar outro personagem' }));

    const confirmacao = screen.getByRole('dialog', { name: 'Campanha e backups' });
    expect(confirmacao).toHaveTextContent(/substitui a campanha salva/);
    expect(screen.getByRole('heading', { name: 'A Taberna do Corvo Torto' })).toBeInTheDocument();
    await user.click(within(confirmacao).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'A Taberna do Corvo Torto' })).toBeInTheDocument();
  });

  it('cria um personagem manualmente pela interface antes de abrir a mesa', async () => {
    const user = userEvent.setup();
    stubFetch(async () => {
      throw new Error('fetch não deveria ser chamado neste teste');
    });

    render(<App />);

    await user.type(screen.getByLabelText('Nome'), 'Bruna');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await user.click(screen.getByRole('radio', { name: 'Mulher' }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await user.click(screen.getByRole('radio', { name: /Guerreiro —/ }));
    await user.click(screen.getByRole('checkbox', { name: /Acrobacia/ }));
    await user.click(screen.getByRole('checkbox', { name: /Percepção/ }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await user.click(screen.getByRole('button', { name: 'Iniciar aventura' }));

    expect(screen.getByRole('heading', { name: 'A Taberna do Corvo Torto' })).toBeInTheDocument();
    const sheet = screen.getByRole('complementary', { name: 'Ficha e relações' });
    expect(within(sheet).getByRole('heading', { name: 'Bruna' })).toBeInTheDocument();
    expect(within(sheet).getByText('Guerreiro · Nível 1')).toBeInTheDocument();
    expect(within(sheet).getByRole('group', { name: 'Estatísticas vitais' })).toHaveTextContent('25/25');
    expect(within(sheet).getByRole('group', { name: 'Estatísticas vitais' })).toHaveTextContent('15');
    expect(within(sheet).getByText('Escudo de madeira')).toBeInTheDocument();
    expect(within(sheet).getByText('Intimidação').closest('li')?.querySelector('.skill-dot')).toHaveClass(
      'is-trained',
    );
  });

  it('abre as configurações pela criação e usa a assistência de IA de aparência com confirmação', async () => {
    const user = userEvent.setup();
    const refinada = 'Olhos cinzentos e casaco de lã gasto, atenta à porta.';
    const fetchMock = stubFetch(async (_url, init) => {
      const system = sistemaDe(init);
      if (system.includes('assistente de criação')) {
        return geminiHttpResponse({ texto: refinada });
      }
      throw new Error('chamada inesperada ao provedor');
    });

    render(<App />);
    await user.type(screen.getByLabelText('Nome'), 'Bruna');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    const aparencia = screen.getByLabelText('Aparência');
    await user.type(aparencia, 'jovem de olhos cinzentos');
    await user.click(screen.getByRole('button', { name: 'Configurar IA' }));

    const dialog = screen.getByRole('dialog', { name: 'Sua chave, seu Mestre' });
    await user.type(
      within(dialog).getByLabelText('Chave de API', { selector: 'input' }),
      GEMINI_CONFIG.apiKey,
    );
    await user.click(within(dialog).getByRole('button', { name: 'Salvar e usar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Interpretar aparência com IA' }));
    const proposta = await screen.findByRole('region', { name: 'Proposta de aparência da IA' });
    expect(aparencia).toHaveValue('jovem de olhos cinzentos');
    expect(within(proposta).getByText(refinada)).toBeInTheDocument();
    await user.click(within(proposta).getByRole('button', { name: 'Aplicar à aparência' }));
    expect(aparencia).toHaveValue(refinada);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = bodyOf(fetchMock.mock.calls[0]?.[1]);
    expect((body.generationConfig as Record<string, unknown>).maxOutputTokens).toBe(2048);
  });
});

describe('App — turno completo (Fase 1B)', () => {
  it('turno sem teste faz uma única chamada, não rola dados e completa com a leitura', async () => {
    const user = userEvent.setup();
    seedSession();
    const rolagem = fixarDados(2);
    const fetchMock = stubGemini(() => geminiHttpResponse(VALID_DECISION_NO_TEST));

    render(<App />);
    await createViajante(user);
    await enviarAcao(user, 'Deixo uma moeda de prata no balcão.');

    await aguardarProsa(/Você deixa a moeda de prata no balcão/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(etapaDoPedido(fetchMock.mock.calls[0]?.[1])).toBe('leitura');
    expect(rolagem).not.toHaveBeenCalled();
    expect(cartoesDeRolagem()).toHaveLength(0);
    expect(screen.queryByText('Resultado do teste')).not.toBeInTheDocument();
    expect(screen.getByText('1 chamada')).toBeInTheDocument();
    expect(screen.getByText('JSON validado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Observo a reação dos outros clientes/ })).toBeInTheDocument();
    expect(regiaoLive()).toHaveTextContent('Resposta do Mestre recebida.');
  });

  it('enquanto o desfecho carrega, a leitura e o cartão ficam visíveis com o estado de narração', async () => {
    const user = userEvent.setup();
    seedSession();
    const rolagem = fixarDados(18); // d20 19 com modificador -1 → total 18, sucesso contra CD 13
    const pendente = deferred<Response>();
    const fetchMock = stubGemini((etapa) => {
      if (etapa === 'desfecho') {
        return pendente.promise;
      }
      return geminiHttpResponse(VALID_DECISION);
    });

    render(<App />);
    await createViajante(user);
    await enviarAcao(user, 'Pergunto a Odila quem está pagando.');

    await aguardarProsa(/Odila continua secando o copo/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(rolagem).not.toHaveBeenCalled();

    await rolarDado(user);
    expect(rolagem).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cartoesDeRolagem()[0]).toHaveAttribute('data-reveal-stage', 'dado');
    expect(screen.getByRole('button', { name: 'Pular animação' })).toBeInTheDocument();

    await pularRevelacao(user);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const cartao = cartoesDeRolagem()[0] as HTMLElement;
    expect(cartao).toHaveAttribute('data-reveal-stage', 'fim');
    expect(within(cartao).getByText('Sucesso')).toBeInTheDocument();
    expect(within(cartao).getByText('d20 19')).toBeInTheDocument();
    expect(within(cartao).getByText(/total 18 — Sucesso\./)).toBeInTheDocument();
    expect(within(cartao).getByText('O Mestre está narrando o desfecho…')).toBeInTheDocument();
    expect(within(cartao).queryByRole('button', { name: 'Pular animação' })).not.toBeInTheDocument();
    expect(rolagem).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(regiaoLive()).toHaveTextContent('Teste de Persuasão resolvido: total 18, sucesso.');

    // O compositor indica a etapa e bloqueia novo envio enquanto o desfecho não chega.
    expect(screen.getByText('O Mestre está narrando o desfecho')).toBeInTheDocument();
    expect(
      screen.getByText('A rolagem já foi feita; aguarde o desfecho para enviar outra ação.'),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('Sua ação'), 'Aguardo');
    expect(screen.getByRole('button', { name: 'Enviar ação ao Mestre' })).toBeDisabled();
    expect(prosaContem('Odila solta o ar devagar')).toBe(false);

    await act(async () => {
      pendente.resolve(geminiHttpResponse(VALID_OUTCOME));
    });

    await aguardarProsa(/Odila solta o ar devagar/);
    expect(screen.queryByText('O Mestre está narrando o desfecho…')).not.toBeInTheDocument();
    expect(screen.queryByText(/narrando o desfecho/)).not.toBeInTheDocument();
    expect(within(cartoesDeRolagem()[0] as HTMLElement).getByText('Sucesso')).toBeInTheDocument();
    expect(screen.getByText('2 chamadas')).toBeInTheDocument();
    expect(regiaoLive()).toHaveTextContent('Desfecho narrado pelo Mestre.');
  });

  it('falha no desfecho mantém a rolagem, cita o custo de 2 requisições e o retry refaz só o desfecho sem rolar de novo', async () => {
    const user = userEvent.setup();
    seedSession();
    const rolagem = fixarDados(2);
    let falhou = false;
    const retryPendente = deferred<Response>();
    const fetchMock = stubGemini((etapa) => {
      if (etapa === 'leitura') {
        return geminiHttpResponse(VALID_DECISION);
      }
      if (!falhou) {
        falhou = true;
        return geminiErrorResponse(
          { error: { code: 429, message: 'Resource exhausted', status: 'RESOURCE_EXHAUSTED' } },
          429,
        );
      }
      return retryPendente.promise;
    });

    render(<App />);
    await createViajante(user);
    await enviarAcao(user, 'Pergunto a Odila quem está pagando.');
    expect(await screen.findByRole('button', { name: 'Rolar D20 de Persuasão, CD 13' })).toBeInTheDocument();
    await rolarDado(user);
    await pularRevelacao(user);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('O limite gratuito do Google Gemini foi atingido.');
    const hint = alert.querySelector('.error-hint')?.textContent ?? '';
    expect(hint).toContain('2 requisições');
    expect(hint).toContain('modo econômico');
    expect(within(alert).getByText('rate_limit')).toBeInTheDocument();
    expect(within(alert).getByText(/A rolagem já foi feita pelo Ruleset e foi mantida/)).toBeInTheDocument();
    expect(within(alert).getByText(/sem rolar de novo/)).toBeInTheDocument();

    // A rolagem e o cartão continuam visíveis; sugestões vêm da leitura.
    expect(cartoesDeRolagem()).toHaveLength(1);
    const cartaoAntes = cartoesDeRolagem()[0] as HTMLElement;
    expect(cartaoAntes).toHaveAttribute('data-reveal-stage', 'fim');
    expect(within(cartaoAntes).queryByRole('button', { name: 'Pular animação' })).not.toBeInTheDocument();
    expect(within(cartaoAntes).getByText('d20 3')).toBeInTheDocument();
    expect(within(cartaoAntes).getByText(/total 2 — Falha\./)).toBeInTheDocument();
    expect(rolagem).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // O resultado mecânico já foi anunciado mesmo com a falha no desfecho.
    expect(regiaoLive()).toHaveTextContent('Teste de Persuasão resolvido: total 2, falha.');
    expect(screen.getByText('Reparo no pano que ela usa para secar as mãos.')).toBeInTheDocument();
    expect(prosaContem('Odila solta o ar devagar')).toBe(false);

    await user.click(within(alert).getByRole('button', { name: 'Tentar novamente' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    // O retry retoma direto no desfecho: sem animação, sem botão de pular e sem rerrolar.
    const cartaoDuranteRetry = cartoesDeRolagem()[0] as HTMLElement;
    expect(cartaoDuranteRetry).toHaveAttribute('data-reveal-stage', 'fim');
    expect(within(cartaoDuranteRetry).queryByRole('button', { name: 'Pular animação' })).not.toBeInTheDocument();
    expect(within(cartaoDuranteRetry).getByText('O Mestre está narrando o desfecho…')).toBeInTheDocument();
    expect(rolagem).toHaveBeenCalledTimes(1);

    await act(async () => {
      retryPendente.resolve(geminiHttpResponse(VALID_OUTCOME));
    });

    await aguardarProsa(/Odila solta o ar devagar/);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // Retry refaz só o desfecho: 3 chamadas no total e nenhuma rolagem nova.
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(etapaDoPedido(fetchMock.mock.calls[2]?.[1])).toBe('desfecho');
    expect(rolagem).toHaveBeenCalledTimes(1);
    const cartaoDepois = cartoesDeRolagem()[0] as HTMLElement;
    expect(within(cartaoDepois).getByText('d20 3')).toBeInTheDocument();
    expect(within(cartaoDepois).getByText(/total 2 — Falha\./)).toBeInTheDocument();
    expect(screen.getByText('2 chamadas')).toBeInTheDocument();
    expect(regiaoLive()).toHaveTextContent('Desfecho narrado pelo Mestre.');

    // O payload reenviado traz o mesmo resultado mecânico e a mesma leitura.
    const promptRetry = promptDe(fetchMock.mock.calls[2]?.[1]);
    expect(promptRetry).toContain('# Resultado mecânico (já decidido pelo Ruleset');
    expect(promptRetry).toContain('d20 3');
    expect(promptRetry).toContain('total 2 — Falha');
    expect(promptRetry).toContain('# Narração da leitura');
    expect(promptRetry).toContain('Odila continua secando o copo');
  });

  it('seguir com nova ação após erro no desfecho mantém o resultado mecânico no histórico e desabilita o retry antigo', async () => {
    const user = userEvent.setup();
    seedSession();
    const rolagem = fixarDados(2);
    let falhou = false;
    const fetchMock = stubGemini((etapa, init) => {
      if (etapa === 'leitura') {
        return geminiHttpResponse(
          promptDe(init).includes('Dou as costas') ? VALID_DECISION_NO_TEST : VALID_DECISION,
        );
      }
      if (!falhou) {
        falhou = true;
        return geminiErrorResponse(
          { error: { code: 429, message: 'Resource exhausted', status: 'RESOURCE_EXHAUSTED' } },
          429,
        );
      }
      return geminiHttpResponse(VALID_OUTCOME);
    });

    render(<App />);
    await createViajante(user);
    await enviarAcao(user, 'Pergunto a Odila quem está pagando.');
    await screen.findByRole('button', { name: 'Rolar D20 de Persuasão, CD 13' });
    await rolarDado(user);
    await pularRevelacao(user);
    await screen.findByRole('alert');
    expect(cartoesDeRolagem()).toHaveLength(1);

    // Sem tentar de novo, o jogador segue com outra ação.
    await enviarAcao(user, 'Dou as costas e saio sem esperar resposta.');

    await aguardarProsa(/Você deixa a moeda de prata no balcão/);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(rolagem).toHaveBeenCalledTimes(1);
    expect(turnos()).toHaveLength(2);

    // O turno antigo permanece visível com o cartão e o aviso, mas sem botão de retry.
    const alertAntigo = screen.getByRole('alert');
    expect(alertAntigo).toBeInTheDocument();
    expect(within(alertAntigo).queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    expect(
      within(alertAntigo).getByText(/O resultado mecânico deste turno continua valendo no histórico/),
    ).toBeInTheDocument();
    expect(cartoesDeRolagem()).toHaveLength(1);

    // O novo turno recebe, no histórico, a linha mecânica do Ruleset sem desfecho narrado.
    const promptNovo = promptDe(fetchMock.mock.calls[2]?.[1]);
    expect(promptNovo).toContain('# Turnos recentes');
    expect(promptNovo).toContain(
      'Sistema: Teste de Persuasão (dificuldade média, CD 13): d20 3 −1 (modificador) = total 2 — Falha.',
    );
    expect(promptNovo).toContain('Ela não responde de imediato.');
    expect(promptNovo).not.toContain('Odila solta o ar devagar');
    expect(screen.getByRole('button', { name: /Observo a reação dos outros clientes/ })).toBeInTheDocument();
  });

  it('modo econômico persiste em vigilia.prefs.v1, vale só do próximo turno em diante e usa 1 chamada por teste', async () => {
    const user = userEvent.setup();
    seedSession();
    const rolagem = fixarDados(2);
    const fetchMock = stubGemini((etapa) =>
      geminiHttpResponse(etapa === 'desfecho' ? VALID_OUTCOME : VALID_DECISION),
    );

    render(<App />);
    await createViajante(user);

    // Turno 1 no modo normal (padrão): pausa, rolagem do jogador, 2 chamadas e desfecho narrado.
    await enviarAcao(user, 'Pergunto a Odila quem está pagando.');
    expect(await screen.findByRole('button', { name: 'Rolar D20 de Persuasão, CD 13' })).toBeInTheDocument();
    await rolarDado(user);
    await pularRevelacao(user);
    await aguardarProsa(/Odila solta o ar devagar/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText('2 chamadas')).toBeInTheDocument();
    expect(document.querySelector('.meta-economy')).toBeNull();
    expect(document.querySelector('.mode-badge')).toBeNull();

    // Liga o modo econômico nas configurações e fecha sem salvar chave.
    await user.click(screen.getByRole('button', { name: /Configurações do Mestre de IA/ }));
    const dialog = screen.getByRole('dialog', { name: 'Sua chave, seu Mestre' });
    const toggle = within(dialog).getByRole('checkbox', { name: /Modo econômico/ });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    expect(toggle).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Fechar configurações' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(PREFS_STORAGE_KEY)).toBe('{"modoEconomico":true}');
    expect(document.querySelector('.mode-badge')).toHaveTextContent('Modo econômico');

    // Turno 2 no modo econômico: leitura pausa, rolagem local e 1 chamada no total.
    await enviarAcao(user, 'Deixo uma moeda de prata no balcão.');
    await waitFor(() => expect(turnos()).toHaveLength(2));
    await waitFor(() => expect(cartoesDeRolagem()).toHaveLength(2));
    const propostaEconomica = cartoesDeRolagem()[1] as HTMLElement;
    expect(propostaEconomica).toHaveAttribute('data-roll-state', 'proposta');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(rolagem).toHaveBeenCalledTimes(1);

    await rolarDado(user);
    expect(rolagem).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(cartoesDeRolagem()[1]).toHaveAttribute('data-reveal-stage', 'dado');
    const emRevelacaoEconomica = cartoesDeRolagem()[1] as HTMLElement;
    expect(within(emRevelacaoEconomica).getByRole('button', { name: 'Pular animação' })).toBeInTheDocument();
    expect(document.querySelector('.meta-economy')).toBeNull();

    await pularRevelacao(user);
    expect(cartoesDeRolagem()[1]).toHaveAttribute('data-reveal-stage', 'fim');
    // Nenhum desfecho novo foi narrado: o texto de VALID_OUTCOME aparece só no turno 1.
    expect(prosaMestre().filter((texto) => texto.includes('Odila solta o ar devagar'))).toHaveLength(1);

    const [primeiro, segundo] = turnos() as [HTMLElement, HTMLElement];
    // O turno anterior continua com os metadados e a fase congelados no modo normal.
    expect(within(primeiro).getByText('2 chamadas')).toBeInTheDocument();
    expect(primeiro.querySelector('.meta-economy')).toBeNull();
    expect(primeiro.querySelector('.mode-badge')).toBeNull();

    const cartaoEconomico = cartoesDeRolagem()[1] as HTMLElement;
    expect(within(cartaoEconomico).getByText(/total 2 — Falha\./)).toBeInTheDocument();
    expect(within(cartaoEconomico).getByText(/Modo econômico: o Ruleset resolveu o teste/)).toBeInTheDocument();
    expect(within(segundo).getByText(/Dificuldade média/)).toBeInTheDocument();
    expect(within(segundo).getByText('Modo econômico')).toBeInTheDocument();
    expect(segundo.querySelector('.meta-economy')).not.toBeNull();
    expect(within(segundo).getByText('1 chamada')).toBeInTheDocument();
    expect(within(segundo).getByText('JSON validado')).toBeInTheDocument();
    expect(regiaoLive()).toHaveTextContent('Teste de Persuasão resolvido: total 2, falha.');
    // Sugestões do turno econômico vêm da leitura.
    expect(
      screen.getByRole('button', { name: /Digo que não saio daqui sem uma resposta/ }),
    ).toBeInTheDocument();

    // A preferência é local e não sensível; recarregar o app retoma a campanha salva com o selo.
    cleanup();
    render(<App />);
    expect(screen.getByRole('heading', { name: 'A Taberna do Corvo Torto' })).toBeInTheDocument();
    expect(document.querySelector('.mode-badge')).toHaveTextContent('Modo econômico');
  });

  it('com prefers-reduced-motion entrega resultado e desfecho sem animação nem botão de pular', async () => {
    stubMatchMedia({ reduceMotion: true });
    const user = userEvent.setup();
    seedSession();
    const rolagem = fixarDados(18);
    const fetchMock = stubGemini((etapa) =>
      geminiHttpResponse(etapa === 'desfecho' ? VALID_OUTCOME : VALID_DECISION),
    );

    render(<App />);
    await createViajante(user);
    await enviarAcao(user, 'Pergunto a Odila quem está pagando.');
    expect(await screen.findByRole('button', { name: 'Rolar D20 de Persuasão, CD 13' })).toBeInTheDocument();

    await rolarDado(user);

    expect(screen.queryByRole('button', { name: 'Pular animação' })).not.toBeInTheDocument();
    await aguardarProsa(/Odila solta o ar devagar/);
    expect(rolagem).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const cartao = cartoesDeRolagem()[0] as HTMLElement;
    expect(cartao).toHaveAttribute('data-reveal-stage', 'fim');
    expect(within(cartao).getByText('Sucesso')).toBeInTheDocument();
    expect(within(cartao).getByText('d20 19')).toBeInTheDocument();
    expect(regiaoLive()).toHaveTextContent('Desfecho narrado pelo Mestre.');
  });

  it('clique duplo no botão de rolar produz uma única rolagem e uma única chamada de desfecho', async () => {
    const user = userEvent.setup();
    seedSession();
    const rolagem = fixarDados(2);
    const fetchMock = stubGemini((etapa) =>
      geminiHttpResponse(etapa === 'desfecho' ? VALID_OUTCOME : VALID_DECISION),
    );

    render(<App />);
    await createViajante(user);
    await enviarAcao(user, 'Pergunto a Odila quem está pagando.');
    const botao = await screen.findByRole('button', { name: 'Rolar D20 de Persuasão, CD 13' });

    act(() => {
      botao.click();
      botao.click();
    });

    expect(rolagem).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cartoesDeRolagem()).toHaveLength(1);
    expect(cartoesDeRolagem()[0]).toHaveAttribute('data-roll-state', 'resultado');

    await pularRevelacao(user);

    await aguardarProsa(/Odila solta o ar devagar/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(rolagem).toHaveBeenCalledTimes(1);
  });

  it('destaca nomes canônicos na prosa do Mestre com o léxico do mundo e da ficha', async () => {
    const user = userEvent.setup();
    seedSession();
    fixarDados(18);
    const decisaoComNomes = {
      ...VALID_DECISION,
      narracao:
        'Odila para de secar o copo e encara Viajante. Lá fora, o sino da mina range uma vez.',
    };
    const desfechoComNomes = {
      ...VALID_OUTCOME,
      narracao:
        'Viajante sustenta o olhar. Odila solta o ar devagar e pousa o copo sobre o balcão.',
    };
    stubGemini((etapa) =>
      geminiHttpResponse(etapa === 'desfecho' ? desfechoComNomes : decisaoComNomes),
    );

    render(<App />);
    await createViajante(user);
    await enviarAcao(user, 'Pergunto a Odila quem está pagando.');
    expect(
      await screen.findByRole('button', { name: 'Rolar D20 de Persuasão, CD 13' }),
    ).toBeInTheDocument();
    await rolarDado(user);
    await pularRevelacao(user);
    await aguardarProsa(/Odila solta o ar devagar/);

    const jogador = Array.from(
      document.querySelectorAll<HTMLElement>('.master-prose .entity--jogador'),
    );
    expect(jogador.map((elemento) => elemento.textContent)).toEqual(['Viajante', 'Viajante']);
    const pessoa = Array.from(document.querySelectorAll<HTMLElement>('.master-prose .entity--pessoa'));
    expect(pessoa.map((elemento) => elemento.textContent)).toEqual(['Odila', 'Odila']);
    const saber = Array.from(document.querySelectorAll<HTMLElement>('.master-prose .entity--saber'));
    expect(saber.map((elemento) => elemento.textContent)).toEqual(['o sino da mina']);
    expect(screen.getByText('Legenda de destaques')).toBeInTheDocument();
  });
});

function salvarFixture(overrides: Partial<CampaignSave> = {}): CampaignSave {
  return campaignSaveSchema.parse({ ...saveV1Fixture, ...overrides });
}

function saveGravado(): CampaignSave {
  const bruto = window.localStorage.getItem(SAVE_STORAGE_KEY);
  if (!bruto) {
    throw new Error('Nenhum save gravado em localStorage.');
  }
  return campaignSaveSchema.parse(JSON.parse(bruto));
}

describe('App — persistência e retomada (Fase 1C)', () => {
  it('salva a campanha ao criar o personagem e após cada turno, sem incluir a chave de IA', async () => {
    const user = userEvent.setup();
    seedSession();
    fixarDados(2);
    stubGemini(() => geminiHttpResponse(VALID_DECISION_NO_TEST));

    render(<App />);
    await createViajante(user);

    const aposCriacao = saveGravado();
    expect(aposCriacao.schemaVersion).toBe(1);
    expect(aposCriacao.estado.personagem.nome).toBe('Viajante');
    expect(aposCriacao.transcricao).toEqual([]);
    expect(aposCriacao.resumo).toBeNull();
    expect(window.localStorage.getItem(SAVE_STORAGE_KEY)).not.toContain(GEMINI_CONFIG.apiKey);
    expect(window.localStorage.getItem(SAVE_STORAGE_KEY)).not.toContain(
      AI_STORAGE_KEYS.session,
    );
    expect(screen.getByText(/^Salvo às \d{2}:\d{2}$/)).toBeInTheDocument();

    await enviarAcao(user, 'Deixo uma moeda de prata no balcão.');
    await aguardarProsa(/Você deixa a moeda de prata no balcão/);

    await waitFor(() => {
      const salvo = saveGravado();
      expect(salvo.transcricao).toHaveLength(1);
      expect(salvo.transcricao[0]?.phase).toBe('completa');
      expect(salvo.transcricao[0]?.decision?.narracao).toContain('Você deixa a moeda de prata');
    });
    expect(window.localStorage.getItem(SAVE_STORAGE_KEY)).not.toContain(GEMINI_CONFIG.apiKey);
    expect(screen.getByText(/^Salvo às \d{2}:\d{2}$/)).toBeInTheDocument();
  });

  it('retoma ao montar a campanha salva, sem chamar a IA automaticamente', async () => {
    const fetchMock = stubFetch(async () => {
      throw new Error('fetch não deveria ser chamado neste teste');
    });
    seedSession();
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(salvarFixture()));

    render(<App />);

    expect(screen.getByRole('heading', { name: 'A Taberna do Corvo Torto' })).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' }),
    ).not.toBeInTheDocument();
    expect(prosaContem(/Você deixa a moeda de prata no balcão/)).toBe(true);
    expect(prosaContem(/Odila solta o ar devagar/)).toBe(true);
    const sheet = screen.getByRole('complementary', { name: 'Ficha e relações' });
    expect(within(sheet).getByRole('heading', { name: 'Viajante' })).toBeInTheDocument();
    expect(screen.getByText(/^Salvo às \d{2}:\d{2}$/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('retoma turno pendente de desfecho com “Tentar novamente” reusando a rolagem sem rerolar', async () => {
    const user = userEvent.setup();
    seedSession();
    const rolagem = fixarDados(2);
    const resposta = deferred<Response>();
    const fetchMock = stubGemini(() => resposta.promise);
    window.localStorage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify(
        salvarFixture({
          transcricao: [turnoCompletoSemTesteFixture, turnoPendenteDesfechoFixture],
        }),
      ),
    );

    render(<App />);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(rolagem).not.toHaveBeenCalled();
    const cartao = cartoesDeRolagem()[0] as HTMLElement;
    expect(within(cartao).getByText('d20 3')).toBeInTheDocument();
    expect(within(cartao).getByText(/total 2 — Falha\./)).toBeInTheDocument();
    expect(screen.getByText('Desfecho em pausa')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(etapaDoPedido(fetchMock.mock.calls[0]?.[1])).toBe('desfecho');
    expect(promptDe(fetchMock.mock.calls[0]?.[1])).toContain('d20 3');
    const cartaoDurante = cartoesDeRolagem()[0] as HTMLElement;
    expect(within(cartaoDurante).queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    expect(within(cartaoDurante).getByText('O Mestre está narrando o desfecho…')).toBeInTheDocument();

    await act(async () => {
      resposta.resolve(geminiHttpResponse(VALID_OUTCOME));
    });
    await aguardarProsa(/Odila solta o ar devagar/);
    expect(rolagem).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    await waitFor(() => {
      const salvo = saveGravado();
      expect(salvo.transcricao[1]?.phase).toBe('completa');
      expect(salvo.transcricao[1]?.resolution?.dado).toBe(3);
    });
  });

  it('retoma turno pendente de rolagem, rola localmente ao clicar e só chama a IA no desfecho', async () => {
    const user = userEvent.setup();
    seedSession();
    const rolagem = fixarDados(2);
    const fetchMock = stubGemini(() => geminiHttpResponse(VALID_OUTCOME));
    window.localStorage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify(salvarFixture({ transcricao: [turnoPendenteRolagemFixture] })),
    );

    render(<App />);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(rolagem).not.toHaveBeenCalled();
    expect(screen.getByText('Aguardando sua rolagem')).toBeInTheDocument();

    await rolarDado(user);

    expect(rolagem).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();

    await pularRevelacao(user);
    await aguardarProsa(/Odila solta o ar devagar/);

    expect(rolagem).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(etapaDoPedido(fetchMock.mock.calls[0]?.[1])).toBe('desfecho');
    const salvo = saveGravado();
    expect(salvo.transcricao[0]?.phase).toBe('completa');
    expect(salvo.transcricao[0]?.resolution?.dado).toBe(3);
  });

  it('retoma turno pendente de leitura com “Continuar leitura” e só chama a IA quando o jogador continua', async () => {
    const user = userEvent.setup();
    seedSession();
    fixarDados(2);
    const fetchMock = stubGemini(() => geminiHttpResponse(VALID_DECISION_NO_TEST));
    window.localStorage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify(salvarFixture({ transcricao: [turnoPendenteLeituraFixture] })),
    );

    render(<App />);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(prosaContem(/Você deixa a moeda de prata no balcão/)).toBe(false);
    expect(screen.getByText('Leitura em pausa')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Continuar leitura' }));

    await aguardarProsa(/Você deixa a moeda de prata no balcão/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(etapaDoPedido(fetchMock.mock.calls[0]?.[1])).toBe('leitura');
    expect(promptDe(fetchMock.mock.calls[0]?.[1])).toContain('Olho para a porta antes de responder.');
    expect(screen.queryByRole('button', { name: 'Continuar leitura' })).not.toBeInTheDocument();
    const salvo = saveGravado();
    expect(salvo.transcricao[0]?.phase).toBe('completa');
    expect(salvo.transcricao[0]?.decision?.narracao).toContain('Você deixa a moeda de prata');
  });

  it('compacta a crônica acima de 40 turnos, avisa e mantém apenas os 20 mais recentes no save', async () => {
    const user = userEvent.setup();
    seedSession();
    fixarDados(2);
    stubGemini(() => geminiHttpResponse(VALID_DECISION_NO_TEST));
    const transcricao = Array.from({ length: 40 }, (_, index) => ({
      ...turnoCompletoSemTesteFixture,
      id: `turno-antigo-${index + 1}`,
      action: `Ação antiga ${index + 1}.`,
    }));
    window.localStorage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify(salvarFixture({ transcricao })),
    );

    render(<App />);
    expect(turnos()).toHaveLength(40);

    await enviarAcao(user, 'Deixo uma moeda de prata no balcão.');
    expect(
      await screen.findByRole('button', { name: /Observo a reação dos outros clientes/ }),
    ).toBeInTheDocument();

    expect(
      await screen.findByText(/21 turnos antigos foram compactados em um resumo/),
    ).toBeInTheDocument();
    expect(turnos()).toHaveLength(20);
    const salvo = saveGravado();
    expect(salvo.transcricao).toHaveLength(20);
    expect(salvo.resumo?.turnosCompactados).toBe(21);
    expect(salvo.resumo?.texto).toContain('Turno 1: Ação antiga 1.');
    expect(salvo.resumo?.texto).toContain('Turno 21: Ação antiga 21.');
    expect(screen.getByText(/^Salvo às \d{2}:\d{2}$/)).toBeInTheDocument();
  });

  it('avisa quando o armazenamento recusa o save sem quebrar a mesa', async () => {
    const user = userEvent.setup();
    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key === SAVE_STORAGE_KEY) {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    });
    stubFetch(async () => {
      throw new Error('fetch não deveria ser chamado neste teste');
    });

    render(<App />);
    await createViajante(user);

    expect(screen.getByRole('heading', { name: 'A Taberna do Corvo Torto' })).toBeInTheDocument();
    expect(screen.getByText('Não foi possível salvar')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'O armazenamento local está cheio. Exporte a campanha e libere espaço para continuar salvando.',
    );
  });
});

function prepararDownload() {
  const estado = { nome: '', cliques: 0, blob: null as Blob | null };
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn((blob: Blob) => {
      estado.blob = blob;
      return 'blob:vigilia-backup';
    }),
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    estado.nome = this.download;
    estado.cliques += 1;
  });
  return estado;
}

function textoDoBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result ?? ''));
    leitor.onerror = () => reject(leitor.error ?? new Error('Falha ao ler o blob.'));
    leitor.readAsText(blob);
  });
}

describe('App — campanha, backups e importação (Fase 1C)', () => {
  it('mostra mensagem explicativa para save corrompido e permite iniciar nova campanha', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(SAVE_STORAGE_KEY, '{corrompido');
    render(<App />);

    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent('A campanha salva não pôde ser aberta.');
    expect(alerta).toHaveTextContent('O conteúdo não contém um JSON válido.');
    expect(screen.getByRole('button', { name: 'Importar backup' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Iniciar nova campanha' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(SAVE_STORAGE_KEY)).toBeNull();
    expect(
      screen.getByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' }),
    ).toBeInTheDocument();
  });

  it('recusa save com versão futura e explica o que fazer sem alterar o arquivo', () => {
    const futuro = JSON.stringify({ ...saveV1Fixture, schemaVersion: 99 });
    window.localStorage.setItem(SAVE_STORAGE_KEY, futuro);
    render(<App />);

    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent(/versão mais nova do Vigília/);
    expect(screen.getByRole('button', { name: 'Importar backup' })).toBeInTheDocument();
    expect(window.localStorage.getItem(SAVE_STORAGE_KEY)).toBe(futuro);
  });

  it('recusa save com ruleset incompatível com mensagem clara', () => {
    const incompativel = JSON.stringify({
      ...saveV1Fixture,
      ruleset: { id: 'outro-sistema', versao: '9.9.9' },
    });
    window.localStorage.setItem(SAVE_STORAGE_KEY, incompativel);
    render(<App />);

    expect(screen.getByRole('alert')).toHaveTextContent(/conjunto de regras desconhecido/);
  });

  it('pede confirmação antes de iniciar nova campanha, mantém a chave e permite cancelar', async () => {
    const user = userEvent.setup();
    seedSession();
    render(<App />);
    await createViajante(user);
    const sheet = screen.getByRole('complementary', { name: 'Ficha e relações' });

    await user.click(within(sheet).getByRole('button', { name: 'Criar outro personagem' }));
    let dialog = screen.getByRole('dialog', { name: 'Campanha e backups' });
    expect(dialog).toHaveTextContent(/substitui a campanha salva de Viajante/);
    expect(screen.getByRole('heading', { name: 'A Taberna do Corvo Torto' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(SAVE_STORAGE_KEY)).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Campanha' }));
    dialog = screen.getByRole('dialog', { name: 'Campanha e backups' });
    await user.click(within(dialog).getByRole('button', { name: 'Nova campanha' }));
    await user.click(within(dialog).getByRole('button', { name: 'Iniciar nova campanha' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' }),
    ).toBeInTheDocument();
    expect(window.localStorage.getItem(SAVE_STORAGE_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(AI_STORAGE_KEYS.session)).toContain(GEMINI_CONFIG.apiKey);
  });

  it('exporta backup JSON formatado com nome vigilia-<id>-<AAAA-MM-DD>.json e sem a chave de IA', async () => {
    const user = userEvent.setup();
    seedSession();
    const fixture = salvarFixture({
      id: 'partida-export-0001',
      atualizadaEm: '2026-12-27T12:34:00.000Z',
    });
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(fixture));
    const download = prepararDownload();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Campanha' }));
    const dialog = screen.getByRole('dialog', { name: 'Campanha e backups' });
    await user.click(within(dialog).getByRole('button', { name: 'Exportar backup' }));

    expect(download.nome).toBe('vigilia-partida-export-0001-2026-12-27.json');
    expect(download.cliques).toBe(1);
    expect(download.blob).not.toBeNull();
    const texto = await textoDoBlob(download.blob as Blob);
    expect(texto).toContain('\n  "schemaVersion": 1,');
    const exportado = JSON.parse(texto) as CampaignSave;
    expect(exportado.id).toBe('partida-export-0001');
    expect(texto).not.toContain(GEMINI_CONFIG.apiKey);
    expect(texto).not.toContain(AI_STORAGE_KEYS.session);
    expect(within(dialog).getByRole('status')).toHaveTextContent('Backup exportado');
  });

  it('importa backup somente após mostrar resumo e confirmar, substituindo a campanha ativa', async () => {
    const user = userEvent.setup();
    seedSession();
    stubFetch(async () => {
      throw new Error('fetch não deveria ser chamado neste teste');
    });
    window.localStorage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify(salvarFixture({ id: 'partida-ativa-0001' })),
    );
    const baseImportada = salvarFixture({
      id: 'partida-importada-0001',
      atualizadaEm: '2026-12-27T09:15:00.000Z',
      transcricao: [turnoCompletoSemTesteFixture],
    });
    const importada = campaignSaveSchema.parse({
      ...baseImportada,
      estado: {
        ...baseImportada.estado,
        personagem: { ...baseImportada.estado.personagem, nome: 'Bruna' },
      },
    });
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Viajante' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Campanha' }));
    const dialog = screen.getByRole('dialog', { name: 'Campanha e backups' });
    const input = within(dialog).getByLabelText('Escolher arquivo de backup') as HTMLInputElement;

    await user.upload(
      input,
      new File([JSON.stringify(importada)], 'backup.json', { type: 'application/json' }),
    );

    expect(
      await within(dialog).findByRole('heading', { name: 'Confirmar importação' }),
    ).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Vale da Cinza');
    expect(dialog).toHaveTextContent('O Dízimo de Cinza');
    expect(dialog).toHaveTextContent('Bruna');
    expect(dialog).toHaveTextContent(/27\/12\/2026/);
    expect(saveGravado().id).toBe('partida-ativa-0001');

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(saveGravado().id).toBe('partida-ativa-0001');
    expect(
      within(dialog).queryByRole('heading', { name: 'Confirmar importação' }),
    ).not.toBeInTheDocument();

    await user.upload(
      within(dialog).getByLabelText('Escolher arquivo de backup'),
      new File([JSON.stringify(importada)], 'backup.json', { type: 'application/json' }),
    );
    await within(dialog).findByRole('heading', { name: 'Confirmar importação' });
    await user.click(within(dialog).getByRole('button', { name: 'Substituir campanha' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Bruna' })).toBeInTheDocument();
    expect(prosaContem(/Você deixa a moeda de prata no balcão/)).toBe(true);
    expect(screen.getByText('Deixo uma moeda de prata no balcão.')).toBeInTheDocument();
    const salvo = saveGravado();
    expect(salvo.id).toBe('partida-importada-0001');
    expect(salvo.estado.personagem.nome).toBe('Bruna');
    expect(window.sessionStorage.getItem(AI_STORAGE_KEYS.session)).toContain(GEMINI_CONFIG.apiKey);
  });

  it('rejeita backup adulterado, versão futura e arquivo grande demais com erro claro', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify(salvarFixture({ id: 'partida-ativa-0002' })),
    );
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Campanha' }));
    const dialog = screen.getByRole('dialog', { name: 'Campanha e backups' });

    const upload = async (conteudo: string, nome = 'backup.json') => {
      const input = within(dialog).getByLabelText('Escolher arquivo de backup') as HTMLInputElement;
      await user.upload(input, new File([conteudo], nome, { type: 'application/json' }));
    };

    await upload('{"schemaVersion": 1, "id": "sem-resto"}');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'O save contém dados inválidos ou incompletos.',
    );

    await upload(JSON.stringify({ ...saveV1Fixture, schemaVersion: 99 }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/versão mais nova do Vigília/);

    await upload('{isto não é json');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'O conteúdo não contém um JSON válido.',
    );

    await upload('x'.repeat(2_097_153), 'grande.json');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/limite de 2 MiB/);

    expect(
      within(dialog).queryByRole('heading', { name: 'Confirmar importação' }),
    ).not.toBeInTheDocument();
    expect(saveGravado().id).toBe('partida-ativa-0002');
  });

  it('rejeita backup válido acima de 1,5 MiB antes da prévia, preservando a campanha ativa', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify(salvarFixture({ id: 'partida-ativa-0003' })),
    );
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Campanha' }));
    const dialog = screen.getByRole('dialog', { name: 'Campanha e backups' });
    const grande = structuredClone(saveV1Fixture);
    grande.conteudo.conteudo.mundo.manifesto.sinopse = 'x'.repeat(LIMITE_SAVE_BYTES - 1000);
    const json = JSON.stringify(grande);
    const bytes = new TextEncoder().encode(json).length;
    expect(bytes).toBeGreaterThan(LIMITE_SAVE_BYTES);
    expect(bytes).toBeLessThan(LIMITE_IMPORT_BYTES);

    await user.upload(
      within(dialog).getByLabelText('Escolher arquivo de backup'),
      new File([json], 'grande.json', { type: 'application/json' }),
    );

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/limite de 1,5 MiB/);
    expect(
      within(dialog).queryByRole('heading', { name: 'Confirmar importação' }),
    ).not.toBeInTheDocument();
    expect(saveGravado().id).toBe('partida-ativa-0003');
  });

  it('fecha o painel de campanha com Esc e devolve o foco ao gatilho', async () => {
    const user = userEvent.setup();
    render(<App />);
    const trigger = screen.getByRole('button', { name: 'Campanha' });
    await user.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Campanha e backups' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});

describe('App — substituição de campanha durante fluxo ativo (1C)', () => {
  it('descarta leitura antiga ao importar backup e não limpa a etapa de um novo turno', async () => {
    const user = userEvent.setup();
    seedSession();
    fixarDados(2);
    const leituraAntiga = deferred<Response>();
    const leituraNova = deferred<Response>();
    const fetchMock = stubGemini((_etapa, _init, chamada) => {
      if (chamada === 1) {
        return leituraAntiga.promise;
      }
      if (chamada === 2) {
        return leituraNova.promise;
      }
      return geminiHttpResponse(VALID_OUTCOME);
    });
    const decisaoAntiga = { ...VALID_DECISION_NO_TEST, narracao: 'Narração antiga que não pode vingar.' };
    const decisaoNova = { ...VALID_DECISION_NO_TEST, narracao: 'Narração nova da Bruna.' };

    render(<App />);
    await createViajante(user);
    await enviarAcao(user, 'Ação da campanha antiga.');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.getByText('O Mestre está lendo a cena')).toBeInTheDocument();

    const baseImportada = salvarFixture({
      id: 'partida-importada-0001',
      atualizadaEm: '2026-12-27T09:15:00.000Z',
      transcricao: [turnoCompletoSemTesteFixture],
    });
    const importada = campaignSaveSchema.parse({
      ...baseImportada,
      estado: {
        ...baseImportada.estado,
        personagem: { ...baseImportada.estado.personagem, nome: 'Bruna' },
      },
    });
    await user.click(screen.getByRole('button', { name: 'Campanha' }));
    const dialog = screen.getByRole('dialog', { name: 'Campanha e backups' });
    await user.upload(
      within(dialog).getByLabelText('Escolher arquivo de backup'),
      new File([JSON.stringify(importada)], 'backup.json', { type: 'application/json' }),
    );
    await within(dialog).findByRole('heading', { name: 'Confirmar importação' });
    await user.click(within(dialog).getByRole('button', { name: 'Substituir campanha' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Bruna' })).toBeInTheDocument();
    expect(saveGravado().id).toBe('partida-importada-0001');

    await enviarAcao(user, 'Ação da campanha nova.');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.getByText('O Mestre está lendo a cena')).toBeInTheDocument();
    expect(saveGravado().transcricao).toHaveLength(2);
    expect(saveGravado().transcricao[1]?.phase).toBe('pendente-leitura');

    await act(async () => {
      leituraAntiga.resolve(geminiHttpResponse(decisaoAntiga));
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByRole('heading', { name: 'Bruna' })).toBeInTheDocument();
    expect(screen.getByText('O Mestre está lendo a cena')).toBeInTheDocument();
    expect(screen.queryByText('Leitura em pausa')).not.toBeInTheDocument();
    const salvoIntermediario = saveGravado();
    expect(salvoIntermediario.id).toBe('partida-importada-0001');
    expect(salvoIntermediario.estado.personagem.nome).toBe('Bruna');
    expect(salvoIntermediario.transcricao).toHaveLength(2);
    expect(salvoIntermediario.transcricao[1]?.phase).toBe('pendente-leitura');
    expect(prosaContem(/Narração antiga que não pode vingar/)).toBe(false);

    await act(async () => {
      leituraNova.resolve(geminiHttpResponse(decisaoNova));
    });
    await aguardarProsa(/Narração nova da Bruna/);
    expect(screen.getByRole('heading', { name: 'Bruna' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await waitFor(() => {
      const salvo = saveGravado();
      expect(salvo.transcricao[1]?.phase).toBe('completa');
      expect(salvo.transcricao[1]?.decision?.narracao).toContain('Narração nova da Bruna');
    });
  });
});

describe('App — atualização do PWA (Fase 1C)', () => {
  it('mostra o banner de nova versão e atualiza pelo service worker ao confirmar', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.queryByText('Nova versão do Vigília disponível.')).not.toBeInTheDocument();

    act(() => pwaMock.setNeedRefresh(true));
    expect(screen.getByText('Nova versão do Vigília disponível.')).toBeInTheDocument();
    expect(
      screen.getByText(/Atualize agora para carregar as melhorias mais recentes/),
    ).toBeInTheDocument();
    const atualizar = screen.getByRole('button', { name: 'Atualizar agora' });
    expect(atualizar).toBeEnabled();

    await user.click(atualizar);
    expect(pwaMock.updateCalls).toEqual([true]);
    expect(screen.queryByText('Nova versão do Vigília disponível.')).not.toBeInTheDocument();
  });

  it('adia a atualização sem recarregar e mantém o banner escondido', async () => {
    const user = userEvent.setup();
    render(<App />);
    act(() => pwaMock.setNeedRefresh(true));

    await user.click(screen.getByRole('button', { name: 'Depois' }));

    expect(pwaMock.updateCalls).toEqual([]);
    expect(screen.queryByText('Nova versão do Vigília disponível.')).not.toBeInTheDocument();
  });

  it('bloqueia a atualização durante a leitura do Mestre e libera quando o turno termina', async () => {
    const user = userEvent.setup();
    const leitura = deferred<Response>();
    stubGemini((etapa) => {
      if (etapa === 'leitura') {
        return leitura.promise;
      }
      return geminiHttpResponse(VALID_OUTCOME);
    });
    seedSession();
    render(<App />);
    await createViajante(user);

    await enviarAcao(user, 'Deixo uma moeda de prata no balcão.');
    act(() => pwaMock.setNeedRefresh(true));

    const atualizar = await screen.findByRole('button', { name: 'Atualizar agora' });
    expect(atualizar).toBeDisabled();
    expect(
      screen.getByText(/Termine o turno atual para atualizar sem perder o progresso/),
    ).toBeInTheDocument();
    await user.click(atualizar);
    expect(pwaMock.updateCalls).toEqual([]);

    await act(async () => {
      leitura.resolve(geminiHttpResponse(VALID_DECISION_NO_TEST));
    });
    await aguardarProsa(/Você deixa a moeda de prata no balcão/);

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Atualizar agora' })).toBeEnabled(),
    );
    await user.click(screen.getByRole('button', { name: 'Atualizar agora' }));
    expect(pwaMock.updateCalls).toEqual([true]);
  });
});
