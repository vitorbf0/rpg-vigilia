// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { AI_STORAGE_KEYS } from './ai/keyStore';
import type { AIConfig } from './ai/types';

const GEMINI_CONFIG: AIConfig = {
  provider: 'gemini',
  apiKey: 'AIza-chave-ficticia-de-teste',
  model: 'gemini-3.8-flash',
};

const VALID_DM = {
  narracao:
    'Odila continua secando o copo, mas os dedos dela param por um instante. Quando finalmente ergue os olhos, há mais cansaço do que surpresa.\n\nEla não responde de imediato.',
  teste_proposto: { pericia: 'Persuasão', dificuldade: 'media' },
  sugestoes: [
    { rotulo: 'Percepção', acao: 'Reparo no pano que ela usa para secar as mãos.' },
    { rotulo: 'Sem teste', acao: 'Deixo uma moeda de prata no balcão.' },
    { rotulo: 'Intimidação', acao: 'Digo que não saio daqui sem uma resposta.' },
  ],
};

function geminiHttpResponse(payload: unknown, status = 200): Response {
  return new Response(
    JSON.stringify({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(payload) }] } }],
    }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
}

function geminiConnectionResponse(): Response {
  return new Response(
    JSON.stringify({
      candidates: [
        {
          finishReason: 'STOP',
          content: { parts: [{ text: JSON.stringify({ ok: true, mensagem: 'O Mestre está pronto.' }) }] },
        },
      ],
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

function bodyOf(init: RequestInit | undefined): Record<string, unknown> {
  return JSON.parse(String(init?.body)) as Record<string, unknown>;
}

function stubFetch(implementation: (url: string, init?: RequestInit) => Promise<Response>) {
  const mock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => implementation(String(input), init));
  vi.stubGlobal('fetch', mock);
  return mock;
}

function seedSession(config: AIConfig = GEMINI_CONFIG) {
  window.sessionStorage.setItem(AI_STORAGE_KEYS.session, JSON.stringify(config));
}

async function createViajante(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Usar Viajante (Batedor)' }));
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  // jsdom usa viewport 1024px; fixa o layout desktop para os testes de App.
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App — Mesa de prova', () => {
  it('sem chave, clicar numa sugestão abre as configurações e salvar envia a ação automaticamente', async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch(async () => geminiHttpResponse(VALID_DM));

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

    await waitFor(() => {
      expect(document.querySelector('.master-prose')?.textContent).toContain(
        'Odila continua secando o copo, mas os dedos dela param por um instante.',
      );
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain('/models/gemini-3.8-flash:generateContent');
    expect(String(url)).not.toContain(GEMINI_CONFIG.apiKey);
    expect(new Headers(init?.headers).get('x-goog-api-key')).toBe(GEMINI_CONFIG.apiKey);
    const body = bodyOf(init);
    const userPrompt = (
      body.contents as Array<{ parts: Array<{ text: string }> }>
    )[0]?.parts[0]?.text;
    expect(userPrompt).toContain('Pergunto a Odila, sem pressa, quem está pagando');
    expect(userPrompt).toContain('Taberna do Corvo Torto');
    expect((body.generationConfig as Record<string, unknown>).responseMimeType).toBe('application/json');

    expect(screen.getByText('JSON validado')).toBeInTheDocument();
    expect(screen.getByText('Google Gemini')).toBeInTheDocument();
    expect(screen.getByText('Dificuldade média')).toBeInTheDocument();
    expect(screen.getByText(/A rolagem entra na Fase 1/)).toBeInTheDocument();
    expect(screen.getByText('Sugestões do Mestre')).toBeInTheDocument();
    expect(screen.getByText('Reparo no pano que ela usa para secar as mãos.')).toBeInTheDocument();
    expect(screen.getByText('Persuasão', { selector: '.tag' })).toBeInTheDocument();
    expect(screen.queryByText('A mesa está pronta. Falta a sua chave.')).not.toBeInTheDocument();

    // Privacidade: por padrão a chave fica só em sessionStorage.
    expect(window.sessionStorage.getItem(AI_STORAGE_KEYS.session)).toContain(GEMINI_CONFIG.apiKey);
    expect(window.localStorage.getItem(AI_STORAGE_KEYS.local)).toBeNull();
  });

  it('JSON fora do contrato dispara um reparo; se falhar de novo, mostra erro e permite tentar novamente', async () => {
    const user = userEvent.setup();
    seedSession();
    let call = 0;
    const fetchMock = stubFetch(async () => {
      call += 1;
      if (call <= 2) {
        return geminiHttpResponse({ narracao: 'curta demais' });
      }
      return geminiHttpResponse(VALID_DM);
    });

    render(<App />);
    await createViajante(user);
    const input = screen.getByLabelText('Sua ação');
    await user.type(input, 'Pergunto sobre o sino.');
    await user.click(screen.getByRole('button', { name: 'Enviar ação ao Mestre' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('A resposta do Mestre não seguiu o formato esperado.');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const repairBody = bodyOf(fetchMock.mock.calls[1]?.[1]);
    const repairPrompt = (
      repairBody.contents as Array<{ parts: Array<{ text: string }> }>
    )[0]?.parts[0]?.text;
    expect(repairPrompt).toContain('# Correção obrigatória de formato');
    expect(repairPrompt).toContain('curta demais');

    expect(within(alert).getByText('invalid_response')).toBeInTheDocument();

    await user.click(within(alert).getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => {
      expect(document.querySelector('.master-prose')?.textContent).toContain('Odila continua secando o copo');
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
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
    expect(within(dialog).getByLabelText('Modelo', { selector: 'select' })).toHaveValue('z-ai/glm-5.3:free');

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

    expect(
      screen.getByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'A Taberna do Corvo Torto' })).not.toBeInTheDocument();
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
});
