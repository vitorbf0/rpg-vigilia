import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

/**
 * Teste de fumaça das Fases 1A/1B/1C com o app de produção (vite preview) e um
 * Gemini simulado via interceptação de rede do Playwright. Cobre criação de
 * personagem (manual e atalho Viajante), abertura, ficha viva, relações e o
 * turno completo (leitura → Ruleset → desfecho): turno sem teste, teste
 * resolvido com dados determinísticos, reparo de formato por etapa, 429 no
 * desfecho com retry sem rolar de novo, modo econômico persistido e, na Fase
 * 1C, autosave, reload/retomada sem chamada automática de IA, reload após
 * falha na etapa 2 sem rerolar, exportar/importar backup (sem a chave),
 * rejeição de arquivo adulterado e retomada offline pelo service worker. Não
 * usa chave real nem valida CORS/cota do provedor de verdade — isso é feito
 * manualmente com uma chave legítima pelo botão "Testar conexão".
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ARTIFACTS = path.join(ROOT, 'artifacts', 'e2e');
const PORT = Number(process.env.E2E_PORT || 4173);
const BASE_URL = process.env.E2E_BASE_URL || `http://localhost:${PORT}`;
const EXTERNAL = Boolean(process.env.E2E_BASE_URL);

const BROWSER_CANDIDATES = [
  process.env.E2E_BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

function findBrowser() {
  const found = BROWSER_CANDIDATES.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error(
      'Nenhum navegador Chromium encontrado. Defina E2E_BROWSER_PATH apontando para Edge/Chrome/Chromium.',
    );
  }
  return found;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForServer(url, timeoutMs = 60_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
    } catch {
      // servidor ainda subindo
    }
    await sleep(250);
  }
  throw new Error(`Servidor não respondeu em ${url} após ${timeoutMs}ms.`);
}

function startPreview() {
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const child = spawn(
    process.execPath,
    [viteBin, 'preview', '--port', String(PORT), '--strictPort', '--host', 'localhost'],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env } },
  );
  let output = '';
  child.stdout.on('data', (chunk) => {
    output += String(chunk);
  });
  child.stderr.on('data', (chunk) => {
    output += String(chunk);
  });
  child.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[preview] saiu com código ${code}\n${output}`);
    }
  });
  return child;
}

/* ---------- Gemini simulado ---------- */

function geminiResponse(payload) {
  return {
    candidates: [
      {
        content: { parts: [{ text: typeof payload === 'string' ? payload : JSON.stringify(payload) }] },
        finishReason: 'STOP',
      },
    ],
  };
}

const FIRST_DECISION = {
  narracao:
    'Odila limpa o balcão com um pano que já foi branco e observa você se aproximar. A luz das velas treme quando a porta range atrás de si.\n\nEla inclina a cabeça na direção da sala dos fundos, onde uma lamparina acesa vaza pela fresta.\n\n“Se veio pelo sino, chegou tarde”, diz, sem parar de limpar o mesmo ponto do balcão.',
  teste_proposto: { pericia: 'Percepção', dificuldade: 'media' },
  sugestoes: [
    { rotulo: 'Percepção', acao: 'Observo a fresta da sala dos fundos em busca de movimento.' },
    { rotulo: 'Persuasão', acao: 'Pergunto a Odila o que ela quer dizer com “chegou tarde”.' },
    { rotulo: 'Sem teste', acao: 'Sento no banco mais próximo e espero ela continuar.' },
  ],
};

const FIRST_OUTCOME = {
  narracao:
    'Você acompanha o gesto de Odila e percebe que a fresta da sala dos fundos está entreaberta. Um fio de fumaça escapa por ela, embora não haja lareira lá dentro.\n\n“Não olhe tanto para a porta”, ela murmura, sem levantar a voz.',
  sugestoes: [
    { rotulo: 'Investigação', acao: 'Pergunto a Odila o que há na sala dos fundos.' },
    { rotulo: 'Sem teste', acao: 'Desvio o olhar e volto a falar do sino.' },
    { rotulo: 'Persuasão', acao: 'Digo que posso ajudar se ela contar o que sabe.' },
  ],
};

const CORVO_DECISION = {
  narracao:
    'Ao ouvir o nome do corvo, Odila para de limpar o balcão. O silêncio na taverna fica espesso como fumaça.\n\nEla guarda o pano devagar, como quem esconde uma faca.',
  teste_proposto: { pericia: 'Intimidação', dificuldade: 'dificil' },
  sugestoes: [
    { rotulo: 'Persuasão', acao: 'Falo que não vim acusá-la de nada.' },
    { rotulo: 'Investigação', acao: 'Reparo se ela olha para a porta dos fundos.' },
    { rotulo: 'Sem teste', acao: 'Recuo um passo e espero ela se acalmar.' },
  ],
};

const CORVO_OUTCOME = {
  narracao:
    'Odila sustenta o seu olhar sem recuar, mas as mãos dela tremem sobre o balcão. Quando fala, a voz sai mais baixa do que antes.\n\n“O corvo não é meu. Só pousa aqui quando o sino toca.”',
  sugestoes: [
    { rotulo: 'Percepção', acao: 'Observo para onde o corvo voa quando sai.' },
    { rotulo: 'Investigação', acao: 'Pergunto desde quando o corvo aparece antes do sino.' },
    { rotulo: 'Sem teste', acao: 'Deixo o assunto de lado por enquanto.' },
  ],
};

const LISTA_DECISION = {
  narracao:
    'Odila passa o pano no balcão mais uma vez antes de responder. O movimento é lento, como se cada volta comprasse tempo.\n\n“Lista de nomes?”, ela repete, e o canto da boca dela se retrai.',
  teste_proposto: { pericia: 'Persuasão', dificuldade: 'media' },
  sugestoes: [
    { rotulo: 'Percepção', acao: 'Observo para onde ela esconde as mãos.' },
    { rotulo: 'Sem teste', acao: 'Digo que só quero entender o dízimo.' },
    { rotulo: 'Intimidação', acao: 'Bato a mão no balcão e exijo a lista.' },
  ],
};

const LISTA_OUTCOME = {
  narracao:
    'Odila solta o pano sobre o balcão e não responde. Os olhos dela vão até a porta dos fundos e voltam, rápidos, como se a resposta estivesse trancada lá.\n\n“Tem coisas que eu não posso dizer”, ela fala por fim.',
  sugestoes: [
    { rotulo: 'Investigação', acao: 'Pergunto quem costumava recolher as listas.' },
    { rotulo: 'Sem teste', acao: 'Digo que entendo o silêncio dela.' },
    { rotulo: 'Persuasão', acao: 'Ofereço ajuda em troca do nome.' },
  ],
};

const DIALOGO_DECISION = {
  narracao:
    'A pergunta fica no ar entre vocês. Odila move os lábios como se fosse responder, mas se contém.\n\nAtrás dela, a porta dos fundos range de leve, como se alguém tivesse encostado nela.',
  teste_proposto: { pericia: 'Investigação', dificuldade: 'media' },
  sugestoes: [
    { rotulo: 'Percepção', acao: 'Observo se a porta dos fundos se mexe de novo.' },
    { rotulo: 'Sem teste', acao: 'Espero em silêncio pela resposta dela.' },
    { rotulo: 'Persuasão', acao: 'Digo que não estou aqui para julgar ninguém.' },
  ],
};

const DIALOGO_OUTCOME = {
  narracao:
    'Você repara que a porta dos fundos foi entreaberta de dentro para fora, e não o contrário. Odila percebe que você viu.\n\n“Não fui eu que escrevi a última lista”, ela admite, quase inaudível.',
  sugestoes: [
    { rotulo: 'Sem teste', acao: 'Pergunto quem escreveu a lista no lugar dela.' },
    { rotulo: 'Percepção', acao: 'Observo o corredor atrás da porta dos fundos.' },
    { rotulo: 'Persuasão', acao: 'Prometo que o nome dela não vai aparecer.' },
  ],
};

const NO_TEST_DECISION = {
  narracao:
    'Você senta no banco mais próximo. Odila continua limpando o mesmo ponto do balcão, e o silêncio entre vocês deixa de ser hostil.\n\nDepois de um tempo, ela empurra um copo pela madeira na sua direção.',
  teste_proposto: null,
  sugestoes: [
    { rotulo: 'Percepção', acao: 'Observo o salão e procuro quem esteja prestando atenção em mim.' },
    { rotulo: 'Persuasão', acao: 'Agradeço o copo e pergunto quem paga o dízimo.' },
    { rotulo: 'Sem teste', acao: 'Bebo em silêncio e escuto a taverna.' },
  ],
};

const ECONOMIA_DECISION = {
  narracao:
    'Você corre os olhos pelo salão. Um homem de casaco cinza olha para você por cima do ombro e desvia rápido demais.\n\nOdila finge não ter notado, mas os dedos dela apertam o pano.',
  teste_proposto: { pericia: 'Percepção', dificuldade: 'media' },
  sugestoes: [
    { rotulo: 'Sem teste', acao: 'Anoto mentalmente o rosto do homem de casaco cinza.' },
    { rotulo: 'Furtividade', acao: 'Sigo o homem até a saída sem ser visto.' },
    { rotulo: 'Persuasão', acao: 'Pergunto a Odila quem é o homem de casaco cinza.' },
  ],
};

const OPENROUTER_DECISION = {
  narracao:
    'O corvo inclina a cabeça para o lado, como se pesasse a pergunta. Depois pula do parapeito e pousa no chão, perto da porta.\n\nEle não fala. Segue alguns passos em direção à rua e para, esperando.',
  teste_proposto: null,
  sugestoes: [
    { rotulo: 'Sem teste', acao: 'Sigo o corvo até a porta.' },
    { rotulo: 'Percepção', acao: 'Observo para onde o corvo aponta o bico.' },
    { rotulo: 'Investigação', acao: 'Pergunto a Odila se o corvo sempre faz isso.' },
  ],
};

function createGeminiMock() {
  const calls = {
    total: 0,
    connection: 0,
    decisions: 0,
    outcomes: 0,
    repairs: 0,
    decisionRepairs: 0,
    outcomeRepairs: 0,
    errors429: 0,
    creation: 0,
    creationAppearance: 0,
    creationHistory: 0,
    creationClass: 0,
    creationMaxTokens: [],
    lastDecisionRepairPrompt: '',
    lastOutcomeRepairPrompt: '',
  };
  const scenario = new Map();
  const stateFor = (key) => {
    if (!scenario.has(key)) {
      scenario.set(key, { invalidDecisions: 0, invalidOutcomes: 0, errors429: 0 });
    }
    return scenario.get(key);
  };
  const cors = (request) => ({
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': request.headers()['access-control-request-headers'] || '*',
    'content-type': 'application/json',
  });

  const handler = async (route) => {
    const request = route.request();
    const headers = cors(request);

    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers, body: '' });
      return;
    }

    calls.total += 1;
    let body;
    try {
      body = JSON.parse(request.postData() || '{}');
    } catch {
      body = {};
    }

    const systemText = body?.systemInstruction?.parts?.[0]?.text ?? '';
    const userText = body?.contents?.[0]?.parts?.[0]?.text ?? '';
    const fulfill = (payload) =>
      route.fulfill({ status: 200, headers, body: JSON.stringify(geminiResponse(payload)) });

    if (systemText.includes('verificador de conexão')) {
      calls.connection += 1;
      const apiKey = request.headers()['x-goog-api-key'];
      if (apiKey === 'chave-invalida-teste') {
        await route.fulfill({
          status: 400,
          headers,
          body: JSON.stringify({ error: { message: 'API key not valid. Please pass a valid API key.' } }),
        });
        return;
      }
      await sleep(280);
      await fulfill({ ok: true, mensagem: 'O Mestre está pronto para narrar.' });
      return;
    }

    if (systemText.includes('assistente de criação de personagem')) {
      calls.creation += 1;
      calls.creationMaxTokens.push(body?.generationConfig?.maxOutputTokens ?? null);
      await sleep(140);
      if (systemText.includes('ideia de aparência')) {
        calls.creationAppearance += 1;
        await fulfill({ texto: 'Olhos cinzentos e casaco de lã gasto, atenta à porta.' });
        return;
      }
      if (systemText.includes('ideia de história')) {
        calls.creationHistory += 1;
        await fulfill({
          texto:
            'Helena foi templária até abandonar a ordem e chegou ao Vale da Cinza com uma pergunta guardada.',
        });
        return;
      }
      calls.creationClass += 1;
      await fulfill({
        nome: 'Arqueiro Arcano',
        descricao:
          'Um arqueiro que canaliza magia pela ponta das flechas e enxerga rastros na cinza.',
        pacoteId: 'batedor',
        armasIniciais: ['Arco élfico', 'Flechas de prata'],
        magiasIniciais: ['Flecha de luz'],
      });
      return;
    }

    const isOutcome = systemText.includes('segunda etapa (desfecho)');
    const isRepair = userText.includes('# Correção obrigatória de formato');
    const actionMatch = userText.match(/# Ação do jogador\s*"""\s*([\s\S]*?)\s*"""/);
    const action = (actionMatch?.[1] ?? '').trim();
    const key = action.toLowerCase();
    const state = stateFor(key);

    if (isRepair) {
      calls.repairs += 1;
      if (isOutcome) {
        calls.outcomeRepairs += 1;
        calls.lastOutcomeRepairPrompt = userText;
        await sleep(350);
        // O único desfecho fora do contrato é o do diálogo; o reparo devolve o desfecho válido.
        await fulfill(DIALOGO_OUTCOME);
        return;
      }
      calls.decisionRepairs += 1;
      calls.lastDecisionRepairPrompt = userText;
      await sleep(450);
      // A única leitura fora do contrato é a do corvo; o reparo devolve a leitura válida.
      await fulfill(CORVO_DECISION);
      return;
    }

    if (isOutcome) {
      calls.outcomes += 1;

      if (key.includes('cota') && state.errors429 === 0) {
        state.errors429 += 1;
        calls.errors429 += 1;
        await sleep(300);
        await route.fulfill({
          status: 429,
          headers,
          body: JSON.stringify({ error: { message: 'Quota exceeded for quota metric. Please retry later.' } }),
        });
        return;
      }

      if (key.includes('quem costumava') && state.invalidOutcomes === 0) {
        state.invalidOutcomes += 1;
        await sleep(250);
        // Desfecho fora do contrato: falta narração longa e sugestões. Deve disparar reparo da etapa.
        await fulfill({ narracao: 'Curto demais.' });
        return;
      }

      let payload = LISTA_OUTCOME;
      let delay = 450;
      if (key.includes('quem está pagando')) {
        payload = FIRST_OUTCOME;
        delay = 1400;
      } else if (key.includes('corvo')) {
        payload = CORVO_OUTCOME;
      } else if (key.includes('quem costumava')) {
        payload = DIALOGO_OUTCOME;
      }
      await sleep(delay);
      await fulfill(payload);
      return;
    }

    calls.decisions += 1;

    if (key.includes('corvo') && state.invalidDecisions === 0) {
      state.invalidDecisions += 1;
      await sleep(350);
      // Leitura fora do contrato: faltam narração longa e sugestões. Deve disparar reparo.
      await fulfill({ narracao: 'O corvo observa.' });
      return;
    }

    let payload = FIRST_DECISION;
    let delay = 1500;
    if (key.includes('corvo')) {
      payload = CORVO_DECISION;
      delay = 400;
    } else if (key.includes('cota')) {
      payload = LISTA_DECISION;
      delay = 300;
    } else if (key.includes('quem costumava')) {
      payload = DIALOGO_DECISION;
      delay = 300;
    } else if (key.includes('sento no banco')) {
      payload = NO_TEST_DECISION;
      delay = 300;
    } else if (key.includes('observo o salão')) {
      payload = ECONOMIA_DECISION;
      delay = 300;
    }
    await sleep(delay);
    await fulfill(payload);
  };

  return { handler, calls };
}

function createOpenRouterMock() {
  const calls = { total: 0, efforts: [], maxTokens: [] };
  const cors = (request) => ({
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': request.headers()['access-control-request-headers'] || '*',
    'content-type': 'application/json',
  });

  const handler = async (route) => {
    const request = route.request();
    const headers = cors(request);

    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers, body: '' });
      return;
    }

    calls.total += 1;
    let body;
    try {
      body = JSON.parse(request.postData() || '{}');
    } catch {
      body = {};
    }
    calls.efforts.push(body?.reasoning?.effort ?? null);
    calls.maxTokens.push(body?.max_tokens ?? null);

    // Primeira tentativa (effort minimal): o modelo sorteado gasta tudo
    // pensando. A escada interna deve repetir com effort low e ter sucesso.
    if (body?.reasoning?.effort === 'minimal' && calls.total === 1) {
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify({
          model: 'liquid/lfm-3-1.7b:free',
          choices: [{ finish_reason: 'length', message: { role: 'assistant', content: '' } }],
          usage: { completion_tokens: 8192, completion_tokens_details: { reasoning_tokens: 8192 } },
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      headers,
      body: JSON.stringify({
        model: 'liquid/lfm-3-1.7b:free',
        choices: [
          { finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(OPENROUTER_DECISION) } },
        ],
        usage: { completion_tokens: 600, completion_tokens_details: { reasoning_tokens: 80 } },
      }),
    });
  };

  return { handler, calls };
}

/* ---------- Utilidades do teste ---------- */

const results = [];
function check(condition, label) {
  results.push({ condition: Boolean(condition), label });
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${label}`);
}

async function noHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    inner: window.innerWidth,
    body: document.body.scrollWidth,
  }));
  check(metrics.doc <= metrics.inner + 1 && metrics.body <= metrics.inner + 1, `${label}: sem overflow horizontal (${JSON.stringify(metrics)})`);
}

async function settleFonts(page) {
  await page.evaluate(() => document.fonts.ready);
  await sleep(150);
}

async function estaVisivel(locator, timeout = 3000) {
  return locator
    .waitFor({ state: 'visible', timeout })
    .then(() => true)
    .catch(() => false);
}

async function screenshot(page, name) {
  await page.screenshot({ path: path.join(ARTIFACTS, name), fullPage: false });
}

async function scrollCreationTop(page) {
  await page.evaluate(() => {
    document.querySelector('.creation')?.scrollTo(0, 0);
  });
}

async function focusNoTexto(page, texto) {
  return page
    .waitForFunction((esperado) => document.activeElement?.textContent === esperado, texto, {
      timeout: 2000,
    })
    .then(() => true)
    .catch(() => false);
}

async function waitForProse(page, trecho, timeout = 15_000) {
  await page.waitForFunction(
    (esperado) => {
      const paragrafos = Array.from(document.querySelectorAll('.master-prose p'));
      return paragrafos.some((paragrafo) => (paragrafo.textContent || '').includes(esperado));
    },
    trecho,
    { timeout },
  );
}

async function waitForProseNoUltimoTurno(page, trecho, timeout = 15_000) {
  await page.waitForFunction(
    (esperado) => {
      const turnos = document.querySelectorAll('.turn');
      const ultimo = turnos[turnos.length - 1];
      if (!ultimo) {
        return false;
      }
      return Array.from(ultimo.querySelectorAll('.master-prose p')).some((paragrafo) =>
        (paragrafo.textContent || '').includes(esperado),
      );
    },
    trecho,
    { timeout },
  );
}

async function waitForProposal(page, pericia, cd) {
  const botao = page.getByRole('button', { name: `Rolar D20 de ${pericia}, CD ${cd}`, exact: true });
  await botao.waitFor({ state: 'visible', timeout: 15_000 });
  return botao;
}

async function rolarESaltar(page, pericia, cd) {
  const botao = await waitForProposal(page, pericia, cd);
  await botao.click();
  const pular = page.getByRole('button', { name: 'Pular animação' });
  await pular.waitFor({ state: 'visible', timeout: 2500 });
  await pular.click();
}

async function aguardarChamada(condicao, timeoutMs = 2000) {
  const inicio = Date.now();
  while (Date.now() - inicio < timeoutMs) {
    if (condicao()) {
      return Date.now() - inicio;
    }
    await sleep(25);
  }
  return -1;
}

async function observarRolagem(page) {
  await page.evaluate(() => {
    const estado = { estagios: [], viuPular: false, viuDadoRolando: false };
    const registrar = () => {
      const cartoes = Array.from(document.querySelectorAll('.roll-card[data-roll-state="resultado"]'));
      const cartao = cartoes[cartoes.length - 1];
      const estagio = cartao?.getAttribute('data-reveal-stage');
      if (estagio && estado.estagios[estado.estagios.length - 1] !== estagio) {
        estado.estagios.push(estagio);
      }
      if (document.querySelector('.roll-reveal-controls button')) {
        estado.viuPular = true;
      }
      if (estagio === 'dado' && cartao?.querySelector('.roll-dice[data-rolling="true"]')) {
        estado.viuDadoRolando = true;
      }
    };
    const observador = new MutationObserver(registrar);
    observador.observe(document.body, {
      attributes: true,
      childList: true,
      subtree: true,
      attributeFilter: ['data-reveal-stage'],
    });
    window.__vigiliaRolagem = { estado, observador };
    registrar();
  });
}

async function encerrarObservacaoRolagem(page) {
  return page.evaluate(() => {
    const registro = window.__vigiliaRolagem;
    registro?.observador?.disconnect();
    return registro?.estado ?? { estagios: [], viuPular: false };
  });
}

/* ---------- Loop completo (F1D-01) ---------- */

async function executarLoopCompleto(nome, viewport) {
  const contexto = await browser.newContext({
    viewport,
    locale: 'pt-BR',
    colorScheme: 'dark',
    reducedMotion: 'no-preference',
  });
  await contexto.addInitScript(() => {
    const original = Crypto.prototype.getRandomValues;
    window.__vigiliaRolagens = 0;
    Crypto.prototype.getRandomValues = function (array) {
      if (array instanceof Uint32Array && array.length === 1) {
        window.__vigiliaRolagens += 1;
        array[0] = 9;
        return array;
      }
      return original.call(this, array);
    };
  });

  const page = await contexto.newPage();
  const erros = [];
  page.on('pageerror', (error) => erros.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      const text = message.text();
      // O 429 do desfecho é provocado de propósito neste cenário.
      if (!text.includes('status of 429')) {
        erros.push(text);
      }
    }
  });

  const gemini = createGeminiMock();
  await contexto.route('https://generativelanguage.googleapis.com/**', gemini.handler);

  const rolagens = () => page.evaluate(() => window.__vigiliaRolagens ?? 0);
  const prefs = () => page.evaluate(() => localStorage.getItem('vigilia.prefs.v1'));
  const chaveSessao = () =>
    page.evaluate(() => sessionStorage.getItem('vigilia.ai.session.v1'));
  const abrirConfiguracoes = async (nomeBotao) => {
    await page.getByRole('button', { name: nomeBotao }).click();
    const dialog = page.getByRole('dialog', { name: 'Sua chave, seu Mestre' });
    await dialog.waitFor({ state: 'visible' });
    return dialog;
  };

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await settleFonts(page);

  // Criar personagem → cena inicial.
  await page.getByRole('button', { name: 'Usar Viajante (Batedor)' }).click();
  await page.getByRole('heading', { name: 'A Taberna do Corvo Torto' }).waitFor({ state: 'visible' });
  await page.evaluate(() => {
    window.__vigiliaRolagens = 0;
  });
  check(
    (await page.locator('.turn').count()) === 0 && gemini.calls.total === 0,
    `${nome}: criar personagem abre a cena inicial sem chamar IA`,
  );
  check(
    await page.locator('.opening').isVisible(),
    `${nome}: abertura da cena inicial visível`,
  );
  await noHorizontalOverflow(page, `${nome}: mesa após criação`);

  if (viewport.width < 1180) {
    check(
      (await page.getByRole('button', { name: 'Abrir painel da aventura' }).isVisible()) &&
        (await page.getByRole('button', { name: 'Abrir ficha e relações' }).isVisible()),
      `${nome}: gavetas da aventura e da ficha disponíveis no layout compacto`,
    );
    await page.getByRole('button', { name: 'Abrir ficha e relações' }).click();
    const gavetaFicha = page.getByRole('dialog', { name: 'Ficha e relações' });
    await gavetaFicha.waitFor({ state: 'visible' });
    await page
      .waitForFunction(
        () => {
          const painel = document.querySelector('#sheet-rail');
          if (!painel) {
            return false;
          }
          const caixa = painel.getBoundingClientRect();
          return caixa.width > 0 && caixa.left >= -1 && caixa.right <= window.innerWidth + 1;
        },
        null,
        { timeout: 2000 },
      )
      .catch(() => {});
    const caixaGaveta = await gavetaFicha.boundingBox();
    check(
      caixaGaveta !== null && caixaGaveta.x >= -1 && caixaGaveta.x + caixaGaveta.width <= viewport.width + 1,
      `${nome}: gaveta da ficha cabe na largura da tela`,
    );
    check(
      await gavetaFicha.getByRole('heading', { name: 'Viajante' }).isVisible(),
      `${nome}: ficha viva acessível pela gaveta`,
    );
    await page.keyboard.press('Escape');
    await gavetaFicha.waitFor({ state: 'hidden' });
    check(
      (await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) ===
        'Abrir ficha e relações',
      `${nome}: foco volta ao gatilho ao fechar a gaveta`,
    );
  } else {
    check(
      await page.getByRole('complementary', { name: 'Ficha e relações' }).isVisible(),
      `${nome}: ficha viva visível na coluna lateral do desktop`,
    );
  }

  // Configurar a chave só na sessão (sem “lembrar”).
  const chaveFicticia = `AIza-loop-${nome}-ficticia`;
  const configDialog = await abrirConfiguracoes('Configurar o Mestre de IA');
  await page.locator('#api-key').fill(chaveFicticia);
  await configDialog.getByRole('button', { name: 'Salvar e usar' }).click();
  await configDialog.waitFor({ state: 'detached' });
  check(gemini.calls.total === 0, `${nome}: salvar a chave não chama o provedor`);

  // Ação sem teste → 1 chamada, 0 rolagens.
  const chamadasInicio = gemini.calls.total;
  const enviarAcao = async (texto) => {
    await page.locator('#action-input').fill(texto);
    await page.waitForFunction(() => {
      const botao = document.querySelector('.send-button');
      return botao instanceof HTMLButtonElement && !botao.disabled;
    });
    await page.locator('#action-input').press('Enter');
  };
  await enviarAcao('Sento no banco mais próximo e espero ela continuar.');
  await waitForProseNoUltimoTurno(page, 'Você senta no banco mais próximo');
  check(
    (await page.locator('.turn').count()) === 1 &&
      gemini.calls.total === chamadasInicio + 1 &&
      (await rolagens()) === 0 &&
      (await page.locator('.roll-card').count()) === 0,
    `${nome}: ação sem teste conclui com 1 chamada e nenhuma rolagem`,
  );

  // Ação com teste → pausa, clique, revelação, desfecho.
  const chamadasAntesTeste = gemini.calls.total;
  await enviarAcao('Pergunto a Odila quem está pagando o dízimo.');
  await waitForProseNoUltimoTurno(page, 'Odila limpa o balcão com um pano que já foi branco');
  const botaoTeste = await waitForProposal(page, 'Percepção', 13);
  check(
    gemini.calls.total === chamadasAntesTeste + 1 && (await rolagens()) === 0,
    `${nome}: ação com teste pausa antes de rolar e de chamar o desfecho`,
  );
  await botaoTeste.click();
  const pularTeste = page.getByRole('button', { name: 'Pular animação' });
  await pularTeste.waitFor({ state: 'visible', timeout: 2500 });
  await pularTeste.click();
  await waitForProseNoUltimoTurno(page, 'Você acompanha o gesto de Odila');
  await page.locator('.master-meta').last().getByText('2 chamadas').waitFor({ state: 'visible' });
  check(
    gemini.calls.total === chamadasAntesTeste + 2 &&
      (await rolagens()) === 1 &&
      (await page.locator('.turn').count()) === 2,
    `${nome}: ação com teste usa leitura + desfecho e rola exatamente uma vez`,
  );
  check(
    await page.locator('.roll-card').last().getByText(/total 14 — Sucesso\./).isVisible(),
    `${nome}: cartão de resultado exibe total e veredito do Ruleset`,
  );
  await settleFonts(page);
  await screenshot(page, `20-loop-${nome}-mesa.png`);

  // Modo econômico → 1 chamada, completa ao rolar.
  await page.getByRole('button', { name: /Configurações do Mestre de IA/ }).click();
  const economicoDialog = page.getByRole('dialog', { name: 'Sua chave, seu Mestre' });
  await economicoDialog.waitFor({ state: 'visible' });
  await economicoDialog.getByRole('checkbox', { name: /Modo econômico/ }).click();
  await economicoDialog.getByRole('button', { name: 'Salvar e usar' }).click();
  await economicoDialog.waitFor({ state: 'detached' });
  check((await prefs()) === '{"modoEconomico":true}', `${nome}: modo econômico persiste em vigilia.prefs.v1`);
  check(await page.locator('.mode-badge').isVisible(), `${nome}: selo de modo econômico visível`);

  const chamadasAntesEconomia = gemini.calls.total;
  const desfechosAntesEconomia = gemini.calls.outcomes;
  await enviarAcao('Observo o salão e procuro quem esteja prestando atenção em mim.');
  await waitForProseNoUltimoTurno(page, 'Você corre os olhos pelo salão');
  const botaoEconomico = await waitForProposal(page, 'Percepção', 13);
  check(
    gemini.calls.total === chamadasAntesEconomia + 1 && (await rolagens()) === 1,
    `${nome}: modo econômico pausa na proposta após uma chamada`,
  );
  await botaoEconomico.click();
  const pularEconomico = page.getByRole('button', { name: 'Pular animação' });
  await pularEconomico.waitFor({ state: 'visible', timeout: 2500 });
  await pularEconomico.click();
  await page.locator('.master-meta').last().getByText('1 chamada').waitFor({ state: 'visible', timeout: 15_000 });
  check(
    gemini.calls.total === chamadasAntesEconomia + 1 &&
      gemini.calls.outcomes === desfechosAntesEconomia &&
      (await rolagens()) === 2 &&
      (await page.locator('.turn').count()) === 3,
    `${nome}: modo econômico conclui ao rolar sem segunda chamada`,
  );
  check(
    await page.locator('.roll-card').last().getByText(/Modo econômico: o Ruleset resolveu o teste/).isVisible(),
    `${nome}: cartão do modo econômico explica que não houve narração separada`,
  );

  // Volta ao modo normal para o cenário de 429.
  await page.getByRole('button', { name: /Configurações do Mestre de IA/ }).click();
  const normalDialog = page.getByRole('dialog', { name: 'Sua chave, seu Mestre' });
  await normalDialog.waitFor({ state: 'visible' });
  await normalDialog.getByRole('checkbox', { name: /Modo econômico/ }).click();
  await normalDialog.getByRole('button', { name: 'Salvar e usar' }).click();
  await normalDialog.waitFor({ state: 'detached' });
  check((await prefs()) === '{"modoEconomico":false}', `${nome}: modo econômico pode ser desligado`);

  // 429 na etapa 2 → retry sem rerolar.
  const chamadasAntesCota = gemini.calls.total;
  const decisoesAntesCota = gemini.calls.decisions;
  const desfechosAntesCota = gemini.calls.outcomes;
  await enviarAcao('Peço a lista de nomes, mesmo sem saber da cota.');
  await waitForProseNoUltimoTurno(page, 'Lista de nomes?');
  const botaoCota = await waitForProposal(page, 'Persuasão', 13);
  await botaoCota.click();
  const pularCota = page.getByRole('button', { name: 'Pular animação' });
  await pularCota.waitFor({ state: 'visible', timeout: 2500 });
  await pularCota.click();
  const erroCota = page.locator('.turn-error[role="alert"]');
  await erroCota.waitFor({ state: 'visible', timeout: 10_000 });
  const rolagensAntesRetry = await rolagens();
  const chamadasAntesRetry = gemini.calls.total;
  const textoErroCota = await erroCota.innerText();
  check(
    rolagensAntesRetry === 3 && /limite gratuito/i.test(textoErroCota),
    `${nome}: 429 na etapa 2 mantém a rolagem já feita`,
  );
  check(
    (await erroCota.innerText()).includes('O limite gratuito do Google Gemini foi atingido.'),
    `${nome}: erro 429 exibido em pt-BR com orientação`,
  );
  await erroCota.getByRole('button', { name: 'Tentar novamente' }).click();
  await waitForProseNoUltimoTurno(page, 'Odila solta o pano sobre o balcão e não responde');
  check(
    (await rolagens()) === rolagensAntesRetry &&
      (await page.locator('.turn-error').count()) === 0 &&
      gemini.calls.decisions === decisoesAntesCota + 1 &&
      gemini.calls.outcomes === desfechosAntesCota + 2 &&
      gemini.calls.total === chamadasAntesRetry + 1 &&
      gemini.calls.total === chamadasAntesCota + 3,
    `${nome}: retry refaz só o desfecho, sem rerolar nem repetir a leitura`,
  );
  check(
    await page.locator('.roll-card').last().getByText(/total 9 — Falha\./).isVisible(),
    `${nome}: cartão mantém o mesmo total após o retry`,
  );
  await page
    .waitForFunction(
      () => {
        const bruto = localStorage.getItem('vigilia.save.active.v1');
        return bruto ? JSON.parse(bruto)?.transcricao?.length === 4 : false;
      },
      null,
      { timeout: 3000 },
    )
    .catch(() => {});

  // Reload → retomada sem IA.
  const chamadasAntesReload = gemini.calls.total;
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'A Taberna do Corvo Torto' }).waitFor({ state: 'visible' });
  check(
    (await page.getByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' }).count()) === 0 &&
      (await page.locator('.turn').count()) === 4 &&
      (await page.locator('.roll-card').last().getByText(/total 9 — Falha\./).isVisible()),
    `${nome}: reload retoma diretamente a campanha com os 4 turnos`,
  );
  const fichaAposReload = page.getByRole('complementary', { name: 'Ficha e relações' });
  const fichaDesktopVisivel =
    (await fichaAposReload.count()) > 0 && (await fichaAposReload.isVisible());
  const fichaCompactaVisivel = await page
    .getByRole('button', { name: 'Abrir ficha e relações' })
    .isVisible();
  check(
    fichaDesktopVisivel || fichaCompactaVisivel,
    `${nome}: retomada mantém acesso à ficha no layout do viewport`,
  );
  check(
    (await page.locator('.save-status').innerText()).startsWith('Salvo às') &&
      gemini.calls.total === chamadasAntesReload,
    `${nome}: retomada exibe o save e não chama a IA automaticamente`,
  );
  await noHorizontalOverflow(page, `${nome}: mesa após retomada`);

  // Exportar backup sem chave.
  await page.getByRole('button', { name: 'Campanha' }).click();
  const campanhaDialog = page.getByRole('dialog', { name: 'Campanha e backups' });
  await campanhaDialog.waitFor({ state: 'visible' });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    campanhaDialog.getByRole('button', { name: 'Exportar backup' }).click(),
  ]);
  const nomeBackup = download.suggestedFilename();
  const textoBackup = readFileSync(await download.path(), 'utf8');
  const backup = JSON.parse(textoBackup);
  check(
    /^vigilia-partida-[0-9a-f-]+-\d{4}-\d{2}-\d{2}\.json$/.test(nomeBackup) &&
      backup.schemaVersion === 1 &&
      backup.estado?.personagem?.nome === 'Viajante' &&
      backup.transcricao?.length === 4 &&
      backup.conteudo?.conteudo?.mundo?.manifesto?.titulo === 'Vale da Cinza' &&
      backup.ruleset?.id === 'd20-medio',
    `${nome}: backup exportado contém snapshot, estado e os 4 turnos`,
  );
  check(
    !textoBackup.includes(chaveFicticia) &&
      !textoBackup.includes('apiKey') &&
      !textoBackup.includes('vigilia.ai.session.v1'),
    `${nome}: backup não contém a chave de IA`,
  );

  // Limpar o storage e recarregar → volta à criação, sem campanha nem chave.
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page
    .getByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' })
    .waitFor({ state: 'visible' });
  check(
    (await page.locator('.turn').count()) === 0 &&
      (await page.evaluate(() => sessionStorage.getItem('vigilia.ai.session.v1'))) === null,
    `${nome}: limpar storage e recarregar volta à criação`,
  );
  await contexto.close();

  // Importar em contexto limpo → retomada sem chave.
  const contextoLimpo = await browser.newContext({
    viewport,
    locale: 'pt-BR',
    colorScheme: 'dark',
    reducedMotion: 'no-preference',
  });
  const paginaLimpa = await contextoLimpo.newPage();
  const errosLimpos = [];
  paginaLimpa.on('pageerror', (error) => errosLimpos.push(error.message));
  paginaLimpa.on('console', (message) => {
    if (message.type() === 'error') {
      errosLimpos.push(message.text());
    }
  });
  const geminiLimpo = createGeminiMock();
  await contextoLimpo.route('https://generativelanguage.googleapis.com/**', geminiLimpo.handler);
  await paginaLimpa.goto(BASE_URL, { waitUntil: 'networkidle' });
  await paginaLimpa.getByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' }).waitFor({ state: 'visible' });
  await paginaLimpa.getByRole('button', { name: 'Campanha' }).click();
  const importarDialog = paginaLimpa.getByRole('dialog', { name: 'Campanha e backups' });
  await importarDialog.waitFor({ state: 'visible' });
  check(
    (await paginaLimpa.evaluate(() => localStorage.getItem('vigilia.save.active.v1'))) === null &&
      (await importarDialog.innerText()).includes('Nenhuma campanha ativa neste navegador'),
    `${nome}: contexto limpo começa sem campanha ativa`,
  );
  await importarDialog.getByLabel('Escolher arquivo de backup').setInputFiles({
    name: nomeBackup,
    mimeType: 'application/json',
    buffer: Buffer.from(textoBackup, 'utf8'),
  });
  await importarDialog.getByRole('heading', { name: 'Confirmar importação' }).waitFor({ state: 'visible' });
  const previa = await importarDialog.innerText();
  check(
    previa.includes('Viajante') &&
      previa.includes('Vale da Cinza') &&
      previa.includes('O Dízimo de Cinza') &&
      previa.includes('Confirmar importação'),
    `${nome}: importação mostra prévia antes de confirmar`,
  );
  await settleFonts(paginaLimpa);
  await screenshot(paginaLimpa, `21-loop-${nome}-importacao.png`);
  await importarDialog.getByRole('button', { name: 'Abrir campanha importada' }).click();
  await importarDialog.waitFor({ state: 'detached' });
  await paginaLimpa.getByRole('heading', { name: 'A Taberna do Corvo Torto' }).waitFor({ state: 'visible' });
  check(
    (await paginaLimpa.locator('.turn').count()) === 4 &&
      (await paginaLimpa.locator('.player-action').first().innerText()).includes('Sento no banco') &&
      (await paginaLimpa.locator('.master-prose').last().innerText()).includes('Odila solta o pano') &&
      geminiLimpo.calls.total === 0,
    `${nome}: campanha importada restaura os 4 turnos sem chamar IA`,
  );
  check(
    (await paginaLimpa.evaluate(() => sessionStorage.getItem('vigilia.ai.session.v1'))) === null &&
      (await paginaLimpa.getByRole('button', { name: 'Configurar o Mestre de IA' }).isVisible()),
    `${nome}: importação não restaura nem embute a chave de IA`,
  );
  const fichaImportada = paginaLimpa.getByRole('complementary', { name: 'Ficha e relações' });
  if ((await fichaImportada.count()) > 0 && (await fichaImportada.isVisible())) {
    check(
      await fichaImportada.getByRole('heading', { name: 'Viajante' }).isVisible(),
      `${nome}: campanha importada restaura a ficha viva`,
    );
  } else {
    await paginaLimpa.getByRole('button', { name: 'Abrir ficha e relações' }).click();
    const gaveta = paginaLimpa.getByRole('dialog', { name: 'Ficha e relações' });
    await gaveta.waitFor({ state: 'visible' });
    check(await gaveta.getByRole('heading', { name: 'Viajante' }).isVisible(), `${nome}: campanha importada restaura a ficha viva`);
    await paginaLimpa.keyboard.press('Escape');
    await gaveta.waitFor({ state: 'hidden' });
  }
  await noHorizontalOverflow(paginaLimpa, `${nome}: mesa após importação`);

  // Remover chave → próxima ação pede configuração sem chamar o provedor.
  await paginaLimpa.getByRole('button', { name: 'Configurar o Mestre de IA' }).click();
  const configLimpo = paginaLimpa.getByRole('dialog', { name: 'Sua chave, seu Mestre' });
  await configLimpo.waitFor({ state: 'visible' });
  await paginaLimpa.locator('#api-key').fill(`AIza-import-${nome}-ficticia`);
  await configLimpo.getByRole('button', { name: 'Salvar e usar' }).click();
  await configLimpo.waitFor({ state: 'detached' });
  await paginaLimpa.getByRole('button', { name: /Configurações do Mestre de IA/ }).click();
  const removerDialog = paginaLimpa.getByRole('dialog', { name: 'Sua chave, seu Mestre' });
  await removerDialog.waitFor({ state: 'visible' });
  await removerDialog.getByRole('button', { name: 'Remover chave' }).click();
  await removerDialog.waitFor({ state: 'detached' });
  check(
    (await paginaLimpa.evaluate(() => sessionStorage.getItem('vigilia.ai.session.v1'))) === null &&
      (await paginaLimpa.getByRole('button', { name: 'Configurar o Mestre de IA' }).isVisible()),
    `${nome}: remover chave limpa a sessão e volta ao estado sem Mestre`,
  );
  await paginaLimpa.locator('.suggestions .suggestion').first().click();
  const pendenteDialog = paginaLimpa.getByRole('dialog', { name: 'Sua chave, seu Mestre' });
  await pendenteDialog.waitFor({ state: 'visible' });
  check(
    (await pendenteDialog.innerText()).includes('Sua ação será enviada ao salvar.') &&
      geminiLimpo.calls.total === 0 &&
      (await paginaLimpa.locator('.turn').count()) === 4,
    `${nome}: sem chave, a ação fica pendente sem chamar o provedor`,
  );
  await paginaLimpa.keyboard.press('Escape');
  await pendenteDialog.waitFor({ state: 'detached' });

  check(erros.length === 0, `${nome}: sem erros de página/console no loop (${erros.join(' | ') || 'nenhum'})`);
  check(errosLimpos.length === 0, `${nome}: sem erros de página/console na importação (${errosLimpos.join(' | ') || 'nenhum'})`);
  await contextoLimpo.close();
}

/**
 * F1D-02: verificação de reflow em 720×450 (equivalente a zoom 200% em 1440×900),
 * foco visível por teclado, gaveta acessível e prefers-reduced-motion.
 */
async function verificarAcessibilidadeEReflow() {
  const viewport = { width: 720, height: 450 };
  const contexto = await browser.newContext({
    viewport,
    locale: 'pt-BR',
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  });
  const page = await contexto.newPage();
  const erros = [];
  page.on('pageerror', (error) => erros.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      erros.push(message.text());
    }
  });

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await settleFonts(page);
  await noHorizontalOverflow(page, 'reflow 720×450 (zoom 200%): criação');
  const overflowCriacao = await page.evaluate(() => {
    const area = document.querySelector('.creation');
    return area ? { scroll: area.scrollWidth, client: area.clientWidth } : null;
  });
  check(
    overflowCriacao !== null && overflowCriacao.scroll <= overflowCriacao.client + 1,
    `reflow 720×450: área de criação sem overflow horizontal (${JSON.stringify(overflowCriacao)})`,
  );

  await page.keyboard.press('Tab');
  const primeiroFoco = await page.evaluate(() => {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement)) {
      return null;
    }
    const estilo = getComputedStyle(el);
    const caixa = el.getBoundingClientRect();
    return {
      classe: el.className,
      outlineStyle: estilo.outlineStyle,
      outlineWidth: estilo.outlineWidth,
      visivel: caixa.width > 0 && caixa.height > 0,
    };
  });
  check(
    primeiroFoco?.classe === 'skip-link' &&
      primeiroFoco.visivel &&
      primeiroFoco.outlineStyle !== 'none' &&
      parseFloat(primeiroFoco.outlineWidth) >= 1,
    `reflow 720×450: primeiro Tab foca o link de pular com contorno visível (${JSON.stringify(primeiroFoco)})`,
  );

  let chegouViajante = false;
  let focoViajante = null;
  for (let i = 0; i < 20; i += 1) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!(el instanceof HTMLElement)) {
        return null;
      }
      const estilo = getComputedStyle(el);
      return {
        texto: (el.textContent ?? '').trim(),
        outlineStyle: estilo.outlineStyle,
        outlineWidth: estilo.outlineWidth,
      };
    });
    if (info && info.texto.startsWith('Usar Viajante (Batedor)')) {
      chegouViajante = true;
      focoViajante = info;
      break;
    }
  }
  check(chegouViajante, 'reflow 720×450: teclado alcança o atalho Viajante');
  check(
    focoViajante !== null &&
      focoViajante.outlineStyle !== 'none' &&
      parseFloat(focoViajante.outlineWidth) >= 1,
    `reflow 720×450: foco visível no atalho Viajante (${JSON.stringify(focoViajante)})`,
  );

  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: 'A Taberna do Corvo Torto' }).waitFor({ state: 'visible' });
  await noHorizontalOverflow(page, 'reflow 720×450 (zoom 200%): mesa');
  const overflowMesa = await page.evaluate(() => {
    const area = document.querySelector('.chronicle-feed');
    return area ? { scroll: area.scrollWidth, client: area.clientWidth } : null;
  });
  check(
    overflowMesa !== null && overflowMesa.scroll <= overflowMesa.client + 1,
    `reflow 720×450: crônica sem overflow horizontal (${JSON.stringify(overflowMesa)})`,
  );

  await page.getByRole('button', { name: 'Abrir ficha e relações' }).click();
  const gaveta = page.getByRole('dialog', { name: 'Ficha e relações' });
  await gaveta.waitFor({ state: 'visible' });
  const caixaGaveta = await gaveta.boundingBox();
  check(
    caixaGaveta !== null &&
      caixaGaveta.x >= -1 &&
      caixaGaveta.x + caixaGaveta.width <= viewport.width + 1 &&
      caixaGaveta.y >= -1 &&
      caixaGaveta.y + caixaGaveta.height <= viewport.height + 1,
    'reflow 720×450: gaveta da ficha cabe na tela',
  );
  await page.keyboard.press('Escape');
  await gaveta.waitFor({ state: 'hidden' });

  await page.getByRole('button', { name: 'Configurar o Mestre de IA' }).click();
  const config = page.getByRole('dialog', { name: 'Sua chave, seu Mestre' });
  await config.waitFor({ state: 'visible' });
  const animacao = await config.evaluate((el) => {
    const estilo = getComputedStyle(el);
    return { duracao: estilo.animationDuration, nome: estilo.animationName };
  });
  check(
    animacao.nome === 'none' || parseFloat(animacao.duracao) <= 0.01,
    `reflow 720×450: prefers-reduced-motion desativa a animação do painel (${JSON.stringify(animacao)})`,
  );
  const caixaConfig = await config.boundingBox();
  check(
    caixaConfig !== null && caixaConfig.width <= viewport.width + 1,
    'reflow 720×450: painel de configurações cabe na largura',
  );
  await page.keyboard.press('Escape');
  await config.waitFor({ state: 'detached' });

  check(
    erros.length === 0,
    `reflow 720×450: sem erros de página/console (${erros.join(' | ') || 'nenhum'})`,
  );
  await screenshot(page, '22-reflow-720x450-mesa.png');
  await contexto.close();
}

/* ---------- Execução ---------- */

let preview = null;
let browser = null;

async function run() {
  rmSync(ARTIFACTS, { recursive: true, force: true });
  mkdirSync(ARTIFACTS, { recursive: true });

  if (!EXTERNAL) {
    preview = startPreview();
  }
  await waitForServer(BASE_URL);
  console.log(`Servidor pronto em ${BASE_URL}`);

  const executablePath = findBrowser();
  console.log(`Navegador: ${executablePath}`);
  browser = await chromium.launch({ executablePath, headless: true });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'pt-BR',
    colorScheme: 'dark',
    reducedMotion: 'no-preference',
  });

  // Dados determinísticos: o RNG do Ruleset usa crypto.getRandomValues; fixa o
  // valor 9 (d20 10) para criptografia de dados e conta cada rolagem feita.
  await context.addInitScript(() => {
    const original = Crypto.prototype.getRandomValues;
    window.__vigiliaRolagens = 0;
    Crypto.prototype.getRandomValues = function (array) {
      if (array instanceof Uint32Array && array.length === 1) {
        window.__vigiliaRolagens += 1;
        array[0] = 9;
        return array;
      }
      return original.call(this, array);
    };
  });

  const rolagensFeitas = () => page.evaluate(() => window.__vigiliaRolagens ?? 0);

  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      const text = message.text();
      // Respostas 400 (chave inválida) e 429 (cota) do Gemini simulado são esperadas.
      const expected = text.includes('status of 400') || text.includes('status of 429');
      if (!expected) {
        consoleErrors.push(text);
      }
    }
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  const gemini = createGeminiMock();
  await page.route('https://generativelanguage.googleapis.com/**', gemini.handler);
  const openrouter = createOpenRouterMock();
  await page.route('https://openrouter.ai/**', openrouter.handler);

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await settleFonts(page);

  // 0. Criação de personagem antes da abertura (wizard em 6 passos)
  const creationHeading = page.getByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' });
  check(await creationHeading.isVisible(), 'tela de criação aberta antes da mesa');
  const creationProgress = page.getByRole('progressbar', { name: 'Progresso da criação' });
  check(
    (await creationProgress.getAttribute('aria-valuenow')) === '1' &&
      (await creationProgress.getAttribute('aria-valuetext')) === 'Passo 1 de 6 — Nome',
    'wizard abre no passo 1 (Nome) com progresso acessível',
  );
  check(
    (await page.locator('[aria-current="step"]').innerText()).includes('Nome'),
    'etapa atual marcada com aria-current="step"',
  );
  check((await page.getByRole('radio').count()) === 0, 'passo 1 não antecipa as classes');
  check(await page.getByRole('complementary', { name: 'Prévia da ficha' }).isVisible(), 'prévia ao vivo visível na criação');
  check(
    await page.getByRole('button', { name: 'Usar Viajante (Batedor)' }).isVisible(),
    'atalho Viajante disponível já no passo 1',
  );
  await noHorizontalOverflow(page, 'desktop criação');
  await settleFonts(page);
  await screenshot(page, '00-desktop-criacao.png');

  await page.getByRole('button', { name: 'Continuar' }).click();
  const creationAlert = page.getByRole('alert');
  check(
    await creationAlert.getByText('Informe um nome de 2 a 40 caracteres.').isVisible(),
    'validação do passo 1 exige nome',
  );

  const chipsNomes = page
    .getByRole('group', { name: 'Nomes sugeridos' })
    .locator('.chip-suggestion:not(.chip-shuffle)');
  const nomesIniciais = await chipsNomes.allTextContents();
  check(
    nomesIniciais.length === 6 && new Set(nomesIniciais).size === 6,
    'sorteio local oferece 6 nomes de fantasia sem IA',
  );
  await page.getByRole('button', { name: 'Novos nomes' }).click();
  const nomesNovos = await chipsNomes.allTextContents();
  check(
    nomesNovos.length === 6 && nomesNovos.join(',') !== nomesIniciais.join(','),
    '“Novos nomes” sorteia outro conjunto de nomes',
  );
  check(
    ((await page.getByRole('group', { name: 'Nomes sugeridos' }).locator('[role="status"]').innerText()) ?? '').startsWith(
      'Novos nomes: ',
    ),
    'aria-live anuncia os novos nomes',
  );
  check(
    (await page.locator('#character-name').inputValue()) === '',
    'sortear nomes não preenche o campo sem clique',
  );
  await page.getByRole('button', { name: nomesNovos[0], exact: true }).click();
  check(
    (await page.locator('#character-name').inputValue()) === nomesNovos[0],
    'chip de nome sugerido preenche o campo',
  );
  await page.locator('#character-name').fill('Bruna');
  await page.getByRole('button', { name: 'Continuar' }).click();
  check(await focusNoTexto(page, 'Como você se apresenta?'), 'foco vai para o título do passo 2');

  // Passo 2 — descrição
  check(
    (await creationProgress.getAttribute('aria-valuenow')) === '2' &&
      (await page.locator('[aria-current="step"]').innerText()).includes('Descrição'),
    'passo 2 (Descrição) marcado no progresso',
  );
  check(
    await page.getByText(/A IA é opcional\. Sem uma chave configurada/).isVisible(),
    'criação sem chave explica que a IA é opcional',
  );
  check(
    (await page.getByRole('button', { name: 'Interpretar aparência com IA' }).count()) === 0,
    'sem chave não oferece interpretação de aparência com IA',
  );
  check(
    (await page.getByText('Detalhes que ajudam o Mestre a descrever você nas cenas. A aparência é opcional.').count()) === 0 &&
      (await page.getByText('Escolha como prefere se apresentar; “Não informar” é válido.').count()) === 0 &&
      (await page.getByText('Opcional. O que alguém nota primeiro ao ver você.').count()) === 0,
    'textos de ajuda removidos do passo de descrição',
  );
  await page.locator('label.segmented-option', { hasText: 'Mulher' }).click();
  const cardsAparencia = page
    .getByRole('group', { name: 'Sugestões de aparência' })
    .locator('.suggestion-card');
  const aparenciasIniciais = await cardsAparencia.locator('.suggestion-card-text').allTextContents();
  check(
    aparenciasIniciais.length === 3 && new Set(aparenciasIniciais).size === 3,
    'passo de descrição sorteia 3 sugestões de aparência',
  );
  await page.getByRole('button', { name: 'Outras sugestões de aparência' }).click();
  const aparenciasNovas = await cardsAparencia.locator('.suggestion-card-text').allTextContents();
  check(
    aparenciasNovas.length === 3 && aparenciasNovas.join('|') !== aparenciasIniciais.join('|'),
    '“Outras sugestões” sorteia novas aparências',
  );
  check(
    ((await page.locator('.suggestion-actions [role="status"]').innerText()) ?? '').startsWith(
      'Novas sugestões de aparência: ',
    ),
    'aria-live anuncia as novas sugestões de aparência',
  );
  check(
    (await page.locator('#character-appearance').inputValue()) === '',
    'sortear aparências não preenche o campo sem clique',
  );
  await cardsAparencia.first().click();
  const aparenciaEscolhida = aparenciasNovas[0] ?? '';
  check(
    (await page.locator('#character-appearance').inputValue()) === aparenciaEscolhida,
    'sugestão de aparência preenche o campo',
  );
  await page.getByRole('button', { name: 'Continuar' }).click();

  // Passo 3 — origem e história
  const cardsHistoria = page
    .getByRole('group', { name: 'Sugestões de história' })
    .locator('.suggestion-card');
  const historiasIniciais = await cardsHistoria.locator('.suggestion-card-text').allTextContents();
  check(
    historiasIniciais.length === 3 &&
      historiasIniciais.every((texto) => texto.includes('Bruna') && !texto.includes('{nome}')),
    'sugestões de história sorteiam 3 opções e substituem {nome}',
  );
  await page.getByRole('button', { name: 'Outras sugestões de história' }).click();
  const historiasNovas = await cardsHistoria.locator('.suggestion-card-text').allTextContents();
  check(
    historiasNovas.length === 3 &&
      historiasNovas.join('|') !== historiasIniciais.join('|') &&
      historiasNovas.every((texto) => texto.includes('Bruna') && !texto.includes('{nome}')),
    '“Outras sugestões” sorteia novas histórias sem deixar {nome}',
  );
  check(
    ((await page.locator('.suggestion-actions [role="status"]').innerText()) ?? '').startsWith(
      'Novas sugestões de história: ',
    ),
    'aria-live anuncia as novas sugestões de história',
  );
  await cardsHistoria.first().click();
  const historiaEscolhida = historiasNovas[0] ?? '';
  const historiaValor = await page.locator('#character-origin').inputValue();
  check(
    historiaValor === historiaEscolhida &&
      historiaValor.includes('Bruna') &&
      !historiaValor.includes('{nome}'),
    'sugestão de história substitui {nome} e preenche o campo',
  );
  await page.getByRole('button', { name: 'Continuar' }).click();

  // Passo 4 — companheiro
  const opcaoNenhum = await page.locator('label.segmented-option', { hasText: 'Nenhum' }).innerText();
  check(
    opcaoNenhum.trim() === 'Nenhum' && (await page.getByText(/lobo solitário/i).count()) === 0,
    'opção “Nenhum” sem o complemento removido',
  );
  await page.locator('label.segmented-option', { hasText: 'Pessoa' }).click();
  check(
    (await page.locator('#companion-name').getAttribute('placeholder')) === 'Ex.: Maren, a escudeira' &&
      (await page.getByText(/Tia Rosa/i).count()) === 0,
    'exemplo de companheiro pessoa atualizado',
  );
  await page.locator('label.segmented-option', { hasText: 'Animal' }).click();
  await page.locator('#companion-name').fill('Corvo');
  await page.locator('#companion-description').fill('Ave de asa marcada que pousa no ombro.');
  await page.getByRole('button', { name: 'Continuar' }).click();

  // Passo 5 — classe base e classe personalizada local
  check(
    (await page.locator('[aria-current="step"]').innerText()).includes('Classe'),
    'passo 5 (Classe) marcado no progresso',
  );
  const classeCards = page.locator('label.class-option');
  check((await classeCards.count()) === 4, 'quatro classes base disponíveis');
  const primeiroCardClasse = (await classeCards.first().innerText()).toLowerCase();
  check(
    primeiroCardClasse.includes('forte') &&
      primeiroCardClasse.includes('fraco') &&
      primeiroCardClasse.includes('draft'),
    'card de classe exibe FORTE, FRACO e draft',
  );

  await page.getByRole('button', { name: 'Crie a sua' }).click();
  const painelClasse = page.locator('.custom-class-panel');
  check(
    await painelClasse.getByText(/A IA é opcional\. Sem uma chave configurada/).isVisible(),
    'classe personalizada sem chave mantém o fallback local',
  );
  check(
    (await page.getByRole('button', { name: 'Interpretar classe com IA' }).count()) === 0 &&
      (await page.getByRole('button', { name: 'Gerar classe', exact: true }).count()) === 0 &&
      (await painelClasse.getByRole('button', { name: 'Criar classe' }).count()) === 1,
    'sem chave, classe personalizada usa um único botão “Criar classe”',
  );
  await page.locator('#custom-class-text').fill('Uma ladina que vive nas sombras, usa arco e segue rastros');
  await painelClasse.getByRole('button', { name: 'Criar classe' }).click();
  const classeGerada = page.getByRole('region', { name: 'Classe personalizada gerada' });
  check(await classeGerada.getByText('Olho da Trilha').isVisible(), 'classe personalizada gera nome próprio');
  check(await classeGerada.getByText('Arco curto').isVisible(), 'classe local exibe armas iniciais narrativas');
  check(await classeGerada.getByText('Nenhuma').isVisible(), 'classe local sem magias exibe “Nenhuma”');
  await page.getByRole('button', { name: 'Gerar de novo' }).click();
  check(await classeGerada.getByText('Sombra do Cais').isVisible(), '“Gerar de novo” percorre variação de nome');

  await page.locator('label.class-option', { hasText: 'Guerreiro' }).click();
  await page.locator('label.skill-option', { hasText: 'Acrobacia' }).click();
  await page.locator('label.skill-option', { hasText: 'Percepção' }).click();
  check((await page.locator('.choice-count').innerText()).includes('2 de 2'), 'limite de perícias da classe respeitado');
  await noHorizontalOverflow(page, 'desktop criação classe');
  await scrollCreationTop(page);
  await settleFonts(page);
  await screenshot(page, '00b-desktop-criacao-classe.png');
  await page.getByRole('button', { name: 'Continuar' }).click();

  // Passo 6 — revisão
  check(await focusNoTexto(page, 'Revise sua ficha'), 'foco vai para o título da revisão');
  check(
    (await creationProgress.getAttribute('aria-valuenow')) === '6' &&
      (await page.locator('[aria-current="step"]').innerText()).includes('Revisão'),
    'passo 6 (Revisão) marcado no progresso',
  );
  const reviewRegion = page.getByRole('region', { name: 'Revise sua ficha' });
  check(await reviewRegion.getByText('Distribuição automática').isVisible(), 'revisão exibe distribuição automática');
  const reviewText = await reviewRegion.innerText();
  check(
    reviewText.includes('Bruna') &&
      reviewText.includes('Mulher') &&
      reviewText.includes(aparenciaEscolhida) &&
      reviewText.includes(historiaEscolhida) &&
      reviewText.includes('Animal: Corvo') &&
      reviewText.includes('Guerreiro'),
    'revisão resume nome, gênero, aparência, história, companheiro e classe',
  );
  const valoresAtributos = () =>
    page.locator('.attribute-value').evaluateAll((nos) =>
      nos.map((no) => {
        const match = (no.textContent ?? '').match(/\d+/);
        return match ? Number(match[0]) : Number.NaN;
      }),
    );
  const valoresOrdenados = (valores) => [...valores].sort((a, b) => a - b).join(',');
  const atributosAntes = await valoresAtributos();
  check(
    atributosAntes.length === 6 && valoresOrdenados(atributosAntes) === '8,10,12,13,14,15',
    'revisão distribui o array padrão completo',
  );
  check(
    (await page.locator('.attribute-select').count()) === 0,
    'revisão troca o seletor antigo por steppers −/+',
  );
  const linhasAtributos = await page.locator('.attribute-row').evaluateAll((linhas) =>
    linhas.map((linha) => ({
      nome: linha.querySelector('.attribute-name')?.textContent?.trim() ?? '',
      valor: Number(
        (linha.querySelector('.attribute-value')?.textContent ?? '').match(/\d+/)?.[0] ?? Number.NaN,
      ),
    })),
  );
  const linhaMaxima = linhasAtributos.find((linha) => linha.valor === 15);
  const linhaMinima = linhasAtributos.find((linha) => linha.valor === 8);
  const linhaAumentavel = linhasAtributos.find((linha) => linha.valor !== 15);
  check(
    linhaMaxima !== undefined &&
      (await page.getByRole('button', { name: `Aumentar ${linhaMaxima.nome}` }).isDisabled()),
    '“+” fica desabilitado no atributo com 15',
  );
  check(
    linhaMinima !== undefined &&
      (await page.getByRole('button', { name: `Diminuir ${linhaMinima.nome}` }).isDisabled()),
    '“−” fica desabilitado no atributo com 8',
  );
  if (linhaAumentavel) {
    await page.getByRole('button', { name: `Aumentar ${linhaAumentavel.nome}` }).click();
    const atributosDepois = await valoresAtributos();
    const anuncioAtributos = await reviewRegion.locator('[role="status"]').innerText();
    check(
      valoresOrdenados(atributosDepois) === '8,10,12,13,14,15' &&
        atributosDepois.join(',') !== atributosAntes.join(','),
      '“+” permuta o valor com o vizinho no array padrão',
    );
    check(
      anuncioAtributos.includes(`${linhaAumentavel.nome}:`) && anuncioAtributos.includes('→'),
      'aria-live anuncia a permuta de atributos',
    );
    check(
      (await reviewRegion.getByText('Ajuste manual ativo').count()) > 0,
      'revisão indica ajuste manual ativo',
    );
    await reviewRegion.getByRole('button', { name: 'Restaurar automática' }).click();
    const atributosRestaurados = await valoresAtributos();
    check(
      (await reviewRegion.getByText('Distribuição automática').count()) > 0 &&
        valoresOrdenados(atributosRestaurados) === '8,10,12,13,14,15',
      '“Restaurar automática” volta à distribuição padrão',
    );
  }
  const desktopPreview = page.getByRole('complementary', { name: 'Prévia da ficha' });
  check((await desktopPreview.innerText()).includes('Guerreiro · Nível 1'), 'prévia ao vivo atualiza a classe');
  check((await desktopPreview.innerText()).includes('Corvo'), 'prévia ao vivo exibe o companheiro');
  await scrollCreationTop(page);
  await settleFonts(page);
  await screenshot(page, '00c-desktop-criacao-revisao.png');

  await page.getByRole('button', { name: 'Usar Viajante (Batedor)' }).click();
  check(await page.getByRole('heading', { name: 'A Taberna do Corvo Torto' }).isVisible(), 'atalho Viajante inicia a aventura');
  // O contador de dados também registrou os sorteios locais da criação (mesma fonte
  // criptográfica); zera aqui para medir apenas rolagens do Ruleset na mesa.
  await page.evaluate(() => {
    window.__vigiliaRolagens = 0;
  });

  // 1. Estado inicial da mesa (personagem Viajante criado, sem chave)
  check(await page.getByRole('heading', { name: 'A Taberna do Corvo Torto' }).isVisible(), 'título da cena de abertura visível');
  const desktopSheet = page.getByRole('complementary', { name: 'Ficha e relações' });
  check(await desktopSheet.getByRole('heading', { name: 'Viajante' }).isVisible(), 'ficha viva substitui a prévia no desktop');
  check(await desktopSheet.getByText('Batedor · Nível 1').isVisible(), 'ficha viva exibe classe e nível');
  check(
    (await desktopSheet.getByRole('group', { name: 'Estatísticas vitais' }).innerText()).includes('21/21'),
    'ficha viva exibe PV derivados do Viajante',
  );
  check((await desktopSheet.getByText(/Prévia ilustrativa/).count()) === 0, 'ficha viva sem aviso de prévia');
  check(await page.getByText('Abertura autoral').first().isVisible(), 'abertura marcada como autoral');
  check(await page.getByRole('heading', { name: 'A mesa está pronta. Falta a sua chave.' }).isVisible(), 'cartão de configuração inicial visível');
  check(await page.getByText('Por onde começar').isVisible(), 'sugestões iniciais rotuladas');
  const initialSuggestions = page.locator('.suggestions .suggestion');
  check((await initialSuggestions.count()) === 3, 'três sugestões iniciais');
  check(await page.getByRole('button', { name: /Configurar o Mestre de IA/ }).isVisible(), 'gatilho de configuração na barra superior');
  await noHorizontalOverflow(page, 'desktop inicial');
  await screenshot(page, '01-desktop-inicial.png');

  // 2. Clicar em sugestão sem chave abre configurações com ação pendente
  await initialSuggestions.first().click();
  const dialog = page.getByRole('dialog', { name: 'Sua chave, seu Mestre' });
  await dialog.waitFor({ state: 'visible' });
  check(await dialog.getByRole('button', { name: 'Salvar e enviar ação' }).isVisible(), 'ação pendente indicada no botão de salvar');
  check(await dialog.getByText('Sua ação será enviada ao salvar.').isVisible(), 'aviso de envio pendente visível');
  check((await page.evaluate(() => document.activeElement?.id)) === 'api-key', 'foco inicial vai para o campo de chave');
  await screenshot(page, '02-desktop-config-inicial.png');

  // 3. Validação: salvar sem chave mostra erro
  await dialog.getByRole('button', { name: 'Testar conexão' }).click();
  check(await dialog.getByText('Informe sua chave de API para continuar.').isVisible(), 'validação impede testar sem chave');

  // 4. Chave inválida no teste de conexão
  await page.locator('#api-key').fill('chave-invalida-teste');
  await dialog.getByRole('button', { name: 'Testar conexão' }).click();
  await dialog.getByText('A chave foi recusada pelo Google Gemini.').waitFor({ timeout: 10_000 });
  check(await dialog.getByText('Detalhes técnicos').isVisible(), 'erro de chave inválida exibe detalhes técnicos');
  const localStorageAposViajante = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
  check(
    Object.keys(localStorageAposViajante).join(',') === 'vigilia.save.active.v1',
    'save da campanha fica isolado em vigilia.save.active.v1',
  );
  check(
    JSON.parse(localStorageAposViajante['vigilia.save.active.v1'] ?? '{}')?.estado?.personagem?.nome === 'Viajante',
    'criação do Viajante grava o save v1 com o personagem',
  );
  check(
    !JSON.stringify(localStorageAposViajante).includes('chave-invalida-teste'),
    'teste com chave inválida não grava a chave em localStorage',
  );

  // 5. Trocar para OpenRouter e voltar limpa o formulário
  await dialog.locator('label.provider-card', { hasText: 'OpenRouter' }).click();
  check((await page.locator('#api-key').inputValue()) === '', 'trocar de provedor limpa a chave digitada');
  check(
    (await page.locator('#model-select').inputValue()) === 'nvidia/nemotron-3.5-super-vl:free',
    'trocar de provedor seleciona Nemotron 3.5 Super VL como padrão do OpenRouter',
  );
  const modelosOpenRouter = await page
    .locator('#model-select option')
    .evaluateAll((options) => options.map((option) => option.value));
  check(
    ['nvidia/nemotron-3.5-super-vl:free', 'nvidia/nemotron-3.5-lightning:free', 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free'].every(
      (id) => modelosOpenRouter.includes(id),
    ),
    'catálogo OpenRouter lista os três modelos Nemotron',
  );
  await dialog.locator('label.provider-card', { hasText: 'Google Gemini' }).click();

  // 6. Chave válida: teste de conexão
  await page.locator('#api-key').fill('AIza-chave-ficticia-de-teste');
  await dialog.getByRole('button', { name: 'Testar conexão' }).click();
  await dialog.getByText(/Conexão validada em/).waitFor({ timeout: 10_000 });
  check(await dialog.getByText('“O Mestre está pronto para narrar.”').isVisible(), 'teste de conexão mostra mensagem em pt-BR');
  await screenshot(page, '03-desktop-config-testada.png');

  // 7. Salvar e enviar ação → leitura pausa na proposta de rolagem (1B.2)
  await dialog.getByRole('button', { name: 'Salvar e enviar ação' }).click();
  await dialog.waitFor({ state: 'detached' });
  check(await page.locator('.suggestions-label').getByText('O Mestre está lendo a cena', { exact: true }).isVisible(), 'compositor informa a etapa de leitura');
  check(await page.locator('.suggestions-skeleton .suggestion.is-skeleton').count() === 3, 'esqueleto de sugestões durante carregamento');
  check(await page.locator('.send-button').isDisabled(), 'envio desabilitado durante carregamento');
  await settleFonts(page);
  await screenshot(page, '04-desktop-carregando.png');

  await waitForProse(page, 'Odila limpa o balcão com um pano que já foi branco');
  const botaoRolar1 = await waitForProposal(page, 'Percepção', 13);
  check(await page.locator('.roll-proposal[data-roll-state="proposta"]').isVisible(), 'proposta de rolagem visível com o teste preparado pelo Ruleset');
  check(await page.getByText('Teste proposto', { exact: true }).isVisible(), 'cartão de proposta identificado como Teste proposto');
  check(await page.getByText('O Ruleset calcula e rola. O resultado é final.').isVisible(), 'microcopy explica que o Ruleset calcula e rola');
  check((await page.locator('.suggestions-label').innerText()).trim() === 'Aguardando sua rolagem', 'compositor informa que aguarda a rolagem');
  check((await page.locator('#composer-hint').innerText()).trim() === 'Role o D20 para continuar.', 'dica orienta a rolar o D20');
  check(await page.locator('.send-button').isDisabled(), 'envio bloqueado enquanto aguarda a rolagem');
  check((await rolagensFeitas()) === 0, 'nenhum dado foi rolado antes do clique do jogador');
  check(gemini.calls.decisions === 1 && gemini.calls.outcomes === 0 && gemini.calls.repairs === 0, 'leitura pausa antes do desfecho: só a chamada de leitura foi feita');
  check((await page.locator('.sr-only[role="status"]').textContent()) === 'Teste proposto de Percepção, CD 13. Role o D20 para continuar.', 'aria-live anuncia a proposta de rolagem');
  check((await page.locator('.master-prose .entity--pessoa').first().textContent()) === 'Odila', 'destaque narrativo marca Odila na prosa da leitura');
  check((await page.locator('.master-prose .entity--pessoa').first().getAttribute('data-categoria')) === 'pessoa', 'entidade destacada expõe data-categoria');
  check((await page.locator('.opening .entity').count()) === 0, 'abertura autoral não recebe destaque narrativo');
  const legenda = page.locator('details.entity-legend');
  check(await legenda.isVisible(), 'legenda de destaques disponível após a narração do Mestre');
  check((await legenda.getAttribute('open')) === null, 'legenda de destaques começa recolhida');
  await noHorizontalOverflow(page, 'desktop proposta de rolagem');
  await settleFonts(page);
  await screenshot(page, '04b-desktop-proposta-rolagem.png');

  // Clique do jogador: revelação em 4 estágios antes de qualquer chamada de desfecho
  await observarRolagem(page);
  const chamadasAntesDaRolagem1 = gemini.calls.total;
  await botaoRolar1.click();
  const cartaoRolagem1 = page.locator('.roll-card[data-roll-state="resultado"]').last();
  await cartaoRolagem1.waitFor({ state: 'visible', timeout: 1500 });
  check((await rolagensFeitas()) === 1, 'clique em Rolar D20 gerou exatamente uma rolagem do Ruleset');
  check(gemini.calls.outcomes === 0 && gemini.calls.total === chamadasAntesDaRolagem1, 'nenhuma chamada de desfecho antes da revelação terminar');
  const estadoInicial = await page.evaluate(() => {
    const cartao = document.querySelector('.roll-card[data-roll-state="resultado"]');
    return {
      ariaBusy: cartao?.getAttribute('aria-busy'),
      label: document.querySelector('.suggestions-label')?.textContent?.trim() ?? '',
      dica: document.querySelector('#composer-hint')?.textContent?.trim() ?? '',
      envioDesabilitado: Boolean(document.querySelector('.send-button')?.hasAttribute('disabled')),
      pularVisivel: Boolean(document.querySelector('.roll-reveal-controls button')),
    };
  });
  check(estadoInicial.ariaBusy === 'true', 'cartão anuncia aria-busy durante a revelação');
  check(estadoInicial.pularVisivel, 'botão Pular animação disponível durante a revelação');
  check(estadoInicial.label === 'Resolvendo o teste', 'compositor informa a resolução do teste');
  check(estadoInicial.dica === 'O Ruleset está resolvendo o teste; aguarde o resultado.', 'dica informa que o Ruleset está resolvendo o teste');
  check(estadoInicial.envioDesabilitado, 'envio bloqueado durante a revelação');
  const focoNoCartao = await page
    .waitForFunction(() => document.activeElement?.getAttribute('data-roll-state') === 'resultado', null, { timeout: 1200 })
    .then(() => true)
    .catch(() => false);
  check(focoNoCartao, 'foco vai para o cartão de rolagem');
  await page.locator('.roll-card[data-roll-state="resultado"][data-reveal-stage="fim"]').waitFor({ timeout: 5000 });
  const observacao1 = await encerrarObservacaoRolagem(page);
  check(
    observacao1.estagios.join(',') === 'dado,modificador,total,veredito,fim',
    `revelação percorreu os 4 estágios (${observacao1.estagios.join(' → ')})`,
  );
  check(observacao1.viuPular, 'controle Pular animação montado durante a revelação');
  check(observacao1.viuDadoRolando, 'dado ciclando no estágio inicial');
  check(
    (await cartaoRolagem1.locator('.roll-verdict').innerText()).trim() === 'Sucesso',
    'veredito com texto e ícone aparece no fim da revelação',
  );
  check(
    (await cartaoRolagem1.locator('.roll-verdict').innerText()).trim() !== '' &&
      (await cartaoRolagem1.locator('.roll-verdict svg').count()) === 1,
    'veredito mantém ícone além do texto (sem depender só de cor)',
  );
  check(((await cartaoRolagem1.locator('.roll-summary').textContent()) ?? '').includes('total 14 — Sucesso.'), 'resumo mecânico exibido ao fim da revelação');
  check(
    (await cartaoRolagem1.locator('.roll-equation').innerText()).trim() === '10 + 4 = 14',
    'conta visível exibe dado + bônus = total ao fim da revelação',
  );
  check(
    (await cartaoRolagem1.locator('.roll-margin').innerText()).trim() === 'CD 13 · margem +1',
    'margem do total contra a CD exibida ao fim da revelação',
  );
  check(
    await cartaoRolagem1.getByText('Por pouco! Passou raspando.').isVisible(),
    'veredito traz frase determinística para margem apertada',
  );
  check(
    (await cartaoRolagem1.locator('.roll-fact', { hasText: 'Modificador' }).innerText()).includes('+2'),
    'modificador exibido ao fim da revelação',
  );
  const esperaDesfecho1 = await aguardarChamada(() => gemini.calls.outcomes === 1, 2000);
  check(esperaDesfecho1 >= 0, `desfecho pedido somente ao fim da revelação (${esperaDesfecho1}ms)`);
  check((await rolagensFeitas()) === 1, 'revelação não rolou dados extras');
  check((await cartaoRolagem1.getAttribute('aria-busy')) === null, 'aria-busy removido ao fim da revelação');
  check((await page.getByRole('button', { name: 'Pular animação' }).count()) === 0, 'botão Pular animação some ao fim da revelação');
  check(await cartaoRolagem1.getByText('O Mestre está narrando o desfecho…').isVisible(), 'cartão mantém leitura e rolagem com aviso de desfecho em andamento');
  check((await page.locator('.suggestions-label').innerText()).trim() === 'O Mestre está narrando o desfecho', 'compositor informa a etapa de desfecho');
  check((await page.locator('#composer-hint').innerText()).trim() === 'A rolagem já foi feita; aguarde o desfecho para enviar outra ação.', 'compositor informa que a rolagem já foi feita');
  check(await page.locator('.send-button').isDisabled(), 'envio continua desabilitado durante o desfecho');
  await settleFonts(page);
  await screenshot(page, '04c-desktop-desfecho-carregando.png');

  await waitForProse(page, 'Você acompanha o gesto de Odila');
  check(await page.locator('.player-action').first().isVisible(), 'ação do jogador registrada na crônica');
  check(await page.getByText('JSON validado').isVisible(), 'metadados exibem JSON validado');
  check(await page.locator('.master-meta').getByText('Google Gemini').isVisible(), 'metadados exibem provedor');
  check(await page.locator('.master-meta').getByText('gemini-3.8-flash', { exact: true }).isVisible(), 'metadados exibem modelo');
  check(await page.locator('.master-meta').getByText('2 chamadas').isVisible(), 'turno com teste exibe 2 chamadas lógicas');
  check((await page.locator('.master-meta').getByText('Formato corrigido').count()) === 0, 'turno normal sem reparo de formato');
  const primeiroCartao = page.locator('.roll-card').first();
  check(await primeiroCartao.getByText('Resultado do teste').isVisible(), 'cartão de resultado do teste visível');
  check(await primeiroCartao.getByText('Percepção', { exact: true }).isVisible(), 'perícia resolvida pelo Ruleset exibida');
  check(await primeiroCartao.getByText('Dificuldade média', { exact: true }).isVisible(), 'dificuldade traduzida no cartão');
  check(await primeiroCartao.getByText('CD 13', { exact: true }).isVisible(), 'CD exibido no cartão');
  check(await primeiroCartao.getByText('d20 10', { exact: true }).isVisible(), 'dado determinístico exibido (d20 10)');
  check(
    (await primeiroCartao.locator('.roll-fact', { hasText: 'Modificador' }).innerText()).includes('+2'),
    'modificador do Viajante exibido',
  );
  check(
    (await primeiroCartao.locator('.roll-fact', { hasText: 'Proficiência' }).innerText()).includes('+2'),
    'proficiência exibida',
  );
  check(await primeiroCartao.getByText('Sucesso', { exact: true }).isVisible(), 'veredito de sucesso exibido com texto');
  check(await primeiroCartao.getByText(/total 14 — Sucesso\./).isVisible(), 'resumo mecânico determinístico do Ruleset exibido');
  check(
    (await primeiroCartao.locator('.roll-equation').innerText()).trim() === '10 + 4 = 14' &&
      (await primeiroCartao.locator('.roll-margin').innerText()).trim() === 'CD 13 · margem +1',
    'conta e margem persistem no cartão após o desfecho',
  );
  check((await page.locator('.roll-card').getByText(/A rolagem entra na Fase 1B/).count()) === 0, 'nota provisória da Fase 1A removida');
  check(await page.getByText('Sugestões do Mestre').isVisible(), 'sugestões atualizadas após resposta');
  check((await page.locator('.suggestions .suggestion').count()) === 3, 'três sugestões do Mestre');
  check(await page.getByRole('button', { name: /Pergunto a Odila o que há na sala dos fundos/ }).isVisible(), 'sugestões vêm do desfecho');
  check(await page.locator('.setup-card').count() === 0, 'cartão de configuração some após configurar');
  check(await page.locator('.phase-card').getByText('Versão 0.2.0').isVisible(), 'cartão da versão 0.2.0 visível');
  check(await page.locator('.phase-checks li[data-done="true"]').count() === 5, 'checklist da base da Fase 1 completo');
  check(
    ((await page.evaluate(() => sessionStorage.getItem('vigilia.ai.session.v1'))) ?? '').includes('AIza-chave-ficticia-de-teste'),
    'chave mantida apenas na sessão por padrão',
  );
  const localStorageAposTurno = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
  check(
    !JSON.stringify(localStorageAposTurno).includes('AIza-chave-ficticia-de-teste') &&
      Object.keys(localStorageAposTurno).every((chave) => !chave.startsWith('vigilia.ai.')),
    'chave não vai para localStorage sem marcar “lembrar”',
  );
  check(
    JSON.parse(localStorageAposTurno['vigilia.save.active.v1'] ?? '{}')?.transcricao?.length === 1,
    'turno concluído fica salvo no save ativo',
  );
  check((await rolagensFeitas()) === 1, 'turno com teste rolou exatamente um dado');
  check((await page.locator('.sr-only[role="status"]').textContent()) === 'Desfecho narrado pelo Mestre.', 'aria-live anuncia o turno concluído sem duplicar a narração');
  const prosaDecisao1 = await page.locator('.master-prose').first().locator('p').allTextContents();
  check(prosaDecisao1.join('\n\n') === FIRST_DECISION.narracao, 'destaque preserva o texto integral da leitura do Mestre');
  const prosaDesfecho1 = await page.locator('.master-prose').nth(1).locator('p').allTextContents();
  check(prosaDesfecho1.join('\n\n') === FIRST_OUTCOME.narracao, 'destaque preserva o texto integral do desfecho do Mestre');
  const entidadesOdila = await page.locator('.master-prose .entity--pessoa').allTextContents();
  check(entidadesOdila.filter((texto) => texto === 'Odila').length >= 2, 'destaque narrativo marca Odila nas duas prosas do Mestre');
  check(await legenda.isVisible(), 'legenda de destaques permanece visível com a crônica');
  await legenda.locator('summary').click();
  check((await legenda.getAttribute('open')) !== null, 'legenda de destaques abre ao clicar no resumo');
  check((await legenda.locator('li').count()) === 6, 'legenda lista as seis categorias de destaque');
  const rotulosLegenda = await legenda.locator('.entity-legend-label').allTextContents();
  check(rotulosLegenda.join(',') === 'Jogador,Pessoa,Lugar,Item,Facção,Saber', `legenda nomeia as categorias (${rotulosLegenda.join(', ')})`);
  await legenda.scrollIntoViewIfNeeded();
  await settleFonts(page);
  await screenshot(page, '05b-desktop-legenda.png');
  await legenda.locator('summary').click();
  check((await legenda.getAttribute('open')) === null, 'legenda volta a ficar recolhida');
  await page.evaluate(() => {
    const feed = document.querySelector('.chronicle-feed');
    if (feed) {
      feed.scrollTop = feed.scrollHeight;
    }
  });
  await sleep(200);
  await noHorizontalOverflow(page, 'desktop após turno');
  await settleFonts(page);
  await screenshot(page, '05-desktop-turno.png');

  // 8. Leitura fora do contrato → reparo único na etapa 1 → pausa → rolagem → desfecho
  await page.locator('#action-input').fill('Pergunto a Odila sobre o corvo.');
  await page.locator('#action-input').press('Enter');
  await waitForProse(page, 'Ao ouvir o nome do corvo, Odila para de limpar o balcão');
  const desfechosAntesCorvo = gemini.calls.outcomes;
  check(gemini.calls.outcomes === 1 && gemini.calls.decisions === 2, 'leitura reparada pausou sem chamar o desfecho');
  const botaoCorvo = await waitForProposal(page, 'Intimidação', 16);
  check(await page.locator('.roll-proposal').getByText('Dificuldade difícil', { exact: true }).isVisible(), 'proposta exibe a dificuldade difícil');
  await botaoCorvo.click();
  const pularCorvo = page.getByRole('button', { name: 'Pular animação' });
  await pularCorvo.waitFor({ state: 'visible', timeout: 2500 });
  await pularCorvo.click();
  const esperaDesfechoCorvo = await aguardarChamada(() => gemini.calls.outcomes === desfechosAntesCorvo + 1, 2000);
  check(esperaDesfechoCorvo >= 0 && esperaDesfechoCorvo < 1000, `Pular animação conclui e pede o desfecho imediatamente (${esperaDesfechoCorvo}ms)`);
  await waitForProse(page, 'Odila sustenta o seu olhar sem recuar');
  check(gemini.calls.decisionRepairs === 1 && gemini.calls.repairs === 1, 'JSON inválido na leitura disparou exatamente um reparo');
  check(gemini.calls.lastDecisionRepairPrompt.includes('# Correção obrigatória de formato — etapa de leitura'), 'reparo da leitura usa o prompt da etapa 1');
  check(await page.locator('.master-meta').last().getByText('Formato corrigido na leitura').isVisible(), 'metadado indica reparo na leitura');
  check(await page.locator('.master-meta').last().getByText('3 chamadas').isVisible(), 'turno com reparo na leitura exibe 3 chamadas lógicas');
  check((await rolagensFeitas()) === 2, 'segundo teste rolou exatamente um dado');
  const segundoCartao = page.locator('.roll-card').last();
  check(await segundoCartao.getByText('Intimidação', { exact: true }).isVisible(), 'perícia do teste reparado exibida');
  check(await segundoCartao.getByText('Dificuldade difícil', { exact: true }).isVisible(), 'dificuldade difícil exibida');
  check(await segundoCartao.getByText(/total 9 — Falha\./).isVisible(), 'falha determinística exibida no cartão');
  check(await segundoCartao.locator('.roll-card, .roll-proposal').count() === 0 && (await page.getByRole('button', { name: 'Rolar D20 de Intimidação, CD 16' }).count()) === 0, 'botão de rolar some após o resultado');
  check((await page.locator('.turn').count()) === 2, 'dois turnos na crônica');
  await settleFonts(page);
  await screenshot(page, '06-desktop-reparo-leitura.png');

  // 9. 429 no desfecho: pausa, rolagem do jogador; a rolagem é mantida e o retry refaz só o desfecho
  await page.locator('#action-input').fill('Peço a lista de nomes, mesmo sem saber da cota.');
  await page.locator('.send-button').click();
  await waitForProse(page, 'Lista de nomes?');
  const desfechosAntesCota = gemini.calls.outcomes;
  const botaoCota = await waitForProposal(page, 'Persuasão', 13);
  check(gemini.calls.outcomes === desfechosAntesCota && (await rolagensFeitas()) === 2, 'teste da cota aguarda o jogador sem pedir desfecho nem rolar');
  await botaoCota.click();
  const pularCota = page.getByRole('button', { name: 'Pular animação' });
  await pularCota.waitFor({ state: 'visible', timeout: 2500 });
  await pularCota.click();
  await page.locator('.turn-error[role="alert"]').waitFor({ timeout: 10_000 });
  check(await page.locator('.turn-error').getByText('O limite gratuito do Google Gemini foi atingido.').isVisible(), 'erro de cota no desfecho exibido com mensagem amigável');
  check((await page.locator('.turn-error .error-hint').textContent()).includes('2 requisições'), 'dica do 429 cita o custo de 2 requisições');
  check((await page.locator('.turn-error .error-hint').textContent()).includes('modo econômico'), 'dica do 429 sugere o modo econômico');
  check((await page.locator('.turn-error .error-roll-note').textContent()).includes('A rolagem já foi feita pelo Ruleset e foi mantida'), 'erro no desfecho avisa que a rolagem foi mantida');
  check(await page.locator('.turn-error').getByRole('button', { name: 'Tentar novamente' }).isVisible(), 'botão de tentar novamente disponível');
  const terceiroCartao = page.locator('.roll-card').last();
  check(await terceiroCartao.getByText('Persuasão', { exact: true }).isVisible(), 'cartão do teste permanece visível após erro no desfecho');
  check(await terceiroCartao.getByText(/total 9 — Falha\./).isVisible(), 'resultado mecânico permanece visível após erro no desfecho');
  check(await page.getByRole('button', { name: /Observo para onde ela esconde as mãos/ }).isVisible(), 'sugestões da leitura continuam disponíveis no erro do desfecho');
  const rolagensAntesDoRetry = await rolagensFeitas();
  const decisoesAntesDoRetry = gemini.calls.decisions;
  const chamadasAntesDoRetry = gemini.calls.total;
  check(rolagensAntesDoRetry === 3, 'três rolagens até aqui (uma por teste)');
  await settleFonts(page);
  await screenshot(page, '07-desktop-erro-desfecho.png');
  await page.locator('.turn-error').getByRole('button', { name: 'Tentar novamente' }).click();
  await waitForProse(page, 'Odila solta o pano sobre o balcão e não responde');
  check((await page.locator('.turn').count()) === 3, 'terceiro turno concluído após nova tentativa');
  check((await page.locator('.turn-error').count()) === 0, 'erro some após nova tentativa');
  check((await rolagensFeitas()) === rolagensAntesDoRetry, 'retry do desfecho não rolou dados de novo');
  check(gemini.calls.decisions === decisoesAntesDoRetry, 'retry do desfecho não refez a leitura');
  check(gemini.calls.total === chamadasAntesDoRetry + 1, 'retry do desfecho fez exatamente uma nova chamada HTTP');
  check(await page.locator('.master-meta').last().getByText('JSON validado').isVisible(), 'resposta da nova tentativa validada');
  check(await page.locator('.master-meta').last().getByText('2 chamadas').isVisible(), 'metadados do turno retomado contam leitura + desfecho');
  const cartaoAposRetry = page.locator('.roll-card').last();
  check(
    (await cartaoAposRetry.getByText('d20 10', { exact: true }).isVisible()) &&
      (await cartaoAposRetry.getByText(/total 9 — Falha\./).isVisible()),
    'cartão mantém o mesmo dado e total após o retry',
  );
  await settleFonts(page);
  await screenshot(page, '07b-desktop-retry-desfecho.png');

  // 9b. Leitura pausa → rolagem → desfecho fora do contrato → reparo único na etapa 2
  await page.locator('#action-input').fill('Pergunto quem costumava recolher as listas.');
  await page.locator('#action-input').press('Enter');
  await waitForProse(page, 'A pergunta fica no ar entre vocês');
  const botaoDialogo = await waitForProposal(page, 'Investigação', 13);
  check(gemini.calls.outcomes === 4 && (await rolagensFeitas()) === 3, 'leitura de diálogo pausa antes de rolar e de pedir o desfecho');
  await botaoDialogo.click();
  const pularDialogo = page.getByRole('button', { name: 'Pular animação' });
  await pularDialogo.waitFor({ state: 'visible', timeout: 2500 });
  await pularDialogo.click();
  await waitForProse(page, 'Você repara que a porta dos fundos foi entreaberta de dentro para fora');
  check(gemini.calls.outcomeRepairs === 1, 'JSON inválido no desfecho disparou exatamente um reparo');
  check(gemini.calls.lastOutcomeRepairPrompt.includes('# Correção obrigatória de formato — etapa de desfecho'), 'reparo do desfecho usa o prompt da etapa 2');
  check(gemini.calls.lastOutcomeRepairPrompt.includes('# Resultado mecânico (já decidido pelo Ruleset'), 'reparo do desfecho recebe o resultado mecânico do Ruleset');
  check(await page.locator('.master-meta').last().getByText('Formato corrigido no desfecho').isVisible(), 'metadado indica reparo no desfecho');
  check(await page.locator('.master-meta').last().getByText('3 chamadas').isVisible(), 'turno com reparo no desfecho exibe 3 chamadas lógicas');
  const quartoCartao = page.locator('.roll-card').last();
  check(await quartoCartao.getByText('Investigação', { exact: true }).isVisible(), 'perícia do teste de diálogo exibida');
  check(await quartoCartao.getByText(/total 13 — Sucesso\./).isVisible(), 'sucesso determinístico exibido no cartão');
  check((await rolagensFeitas()) === 4, 'reparo no desfecho não rolou dados extras');
  check((await page.locator('.turn').count()) === 4, 'quarto turno concluído');
  await settleFonts(page);
  await screenshot(page, '07c-desktop-reparo-desfecho.png');

  // 9c. Turno sem teste: uma única chamada, nenhuma rolagem, nenhum cartão
  const chamadasAntesSemTeste = gemini.calls.total;
  const cartoesAntesSemTeste = await page.locator('.roll-card').count();
  await page.locator('#action-input').fill('Sento no banco mais próximo e espero ela continuar.');
  await page.locator('#action-input').press('Enter');
  await waitForProse(page, 'Você senta no banco mais próximo');
  check(gemini.calls.total === chamadasAntesSemTeste + 1, 'turno sem teste fez uma única chamada');
  check((await page.locator('.roll-card').count()) === cartoesAntesSemTeste, 'turno sem teste não criou cartão de rolagem');
  check((await rolagensFeitas()) === 4, 'turno sem teste não rolou dados');
  check(await page.locator('.master-meta').last().getByText('1 chamada').isVisible(), 'metadados do turno sem teste exibem 1 chamada');
  check((await page.locator('.master-meta').last().getByText('Formato corrigido').count()) === 0, 'turno sem teste sem reparo');
  check(await page.getByRole('button', { name: /Agradeço o copo e pergunto quem paga o dízimo/ }).isVisible(), 'sugestões do turno sem teste exibidas');
  check((await page.locator('.turn').count()) === 5, 'quinto turno concluído');

  // 10. Retomar configurações com chave salva
  await page.getByRole('button', { name: /Configurações do Mestre de IA/ }).click();
  await dialog.waitFor({ state: 'visible' });
  check((await page.locator('#api-key').inputValue()) === 'AIza-chave-ficticia-de-teste', 'painel reabre com a chave da sessão');
  check(await dialog.getByRole('button', { name: 'Remover chave' }).isVisible(), 'opção de remover chave disponível');
  await screenshot(page, '08-desktop-config-salva.png');

  // 10b. Roteador OpenRouter: exaustão de raciocínio desce a escada e conclui
  await dialog.locator('label.provider-card', { hasText: 'OpenRouter' }).click();
  await page.locator('#model-select').selectOption('openrouter/free');
  await page.locator('#api-key').fill('sk-or-chave-ficticia-de-teste');
  await dialog.getByRole('button', { name: 'Salvar e usar' }).click();
  await dialog.waitFor({ state: 'detached' });
  await page.locator('#action-input').fill('Pergunto ao corvo sobre o caminho da mina.');
  await page.locator('.send-button').click();
  // Espera a conclusão DESTE turno (o texto se repete no turno anterior):
  // o metadado com o modelo roteado só aparece na resposta do OpenRouter.
  await page.locator('.master-meta').last().getByText('via liquid/lfm-3-1.7b:free').waitFor({ timeout: 15_000 });
  check(openrouter.calls.total === 2, 'exaustão de raciocínio repetiu internamente uma vez');
  check(openrouter.calls.efforts[0] === 'minimal' && openrouter.calls.efforts[1] === 'low', 'escada usou effort minimal e depois low');
  check(openrouter.calls.maxTokens[0] === 8192, 'roteador pediu orçamento ampliado de 8192 tokens');
  check((await page.locator('.turn').count()) === 6, 'sexto turno concluído via OpenRouter');
  check(await page.locator('.master-meta').last().getByText('via liquid/lfm-3-1.7b:free').isVisible(), 'metadados exibem o modelo roteado');
  check(await page.locator('.master-meta').last().getByText('1 chamada').isVisible(), 'turno sem teste do roteador conta 1 chamada lógica');
  check((await page.locator('.master-meta').last().getByText('Formato corrigido').count()) === 0, 'escada interna não é marcada como reparo de formato');
  check((await rolagensFeitas()) === 4, 'turno sem teste via roteador não rolou dados');
  await settleFonts(page);
  await screenshot(page, '08b-desktop-roteador.png');

  // 10c. Modo econômico: preferência local, 1 chamada em ação com teste
  await page.getByRole('button', { name: /Configurações do Mestre de IA/ }).click();
  await dialog.waitFor({ state: 'visible' });
  check(await dialog.getByRole('checkbox', { name: /Modo econômico/ }).isVisible(), 'opção de modo econômico visível nas configurações');
  check(await dialog.getByText(/1 requisição da sua cota em vez de 2/).isVisible(), 'explicação do modo econômico visível');
  await dialog.getByRole('checkbox', { name: /Modo econômico/ }).click();
  await screenshot(page, '08c-desktop-config-economico.png');
  // Volta ao Gemini para medir o modo econômico contra o mock de duas etapas.
  await dialog.locator('label.provider-card', { hasText: 'Google Gemini' }).click();
  await page.locator('#api-key').fill('AIza-chave-ficticia-de-teste');
  await dialog.getByRole('button', { name: 'Salvar e usar' }).click();
  await dialog.waitFor({ state: 'detached' });
  const prefsSalvas = await page.evaluate(() => localStorage.getItem('vigilia.prefs.v1'));
  check(prefsSalvas === '{"modoEconomico":true}', 'preferência do modo econômico persiste em vigilia.prefs.v1');
  check(await page.locator('.mode-badge').isVisible(), 'selo de modo econômico visível no compositor');
  const chamadasAntesEconomia = gemini.calls.total;
  const desfechosAntesEconomia = gemini.calls.outcomes;
  await page.locator('#action-input').fill('Observo o salão e procuro quem esteja prestando atenção em mim.');
  await page.locator('#action-input').press('Enter');
  await waitForProse(page, 'Você corre os olhos pelo salão');
  const botaoEconomico = await waitForProposal(page, 'Percepção', 13);
  check(gemini.calls.total === chamadasAntesEconomia + 1 && gemini.calls.outcomes === desfechosAntesEconomia, 'modo econômico pausa na proposta após uma única chamada');
  check((await page.locator('.suggestions-label').innerText()).trim() === 'Aguardando sua rolagem', 'modo econômico também aguarda o clique do jogador');
  check((await rolagensFeitas()) === 4, 'modo econômico ainda não rolou antes do clique');
  await botaoEconomico.click();
  const pularEconomico = page.getByRole('button', { name: 'Pular animação' });
  await pularEconomico.waitFor({ state: 'visible', timeout: 2500 });
  await pularEconomico.click();
  await page.locator('.master-meta').last().getByText('1 chamada').waitFor({ timeout: 15_000 });
  check(gemini.calls.total === chamadasAntesEconomia + 1, 'modo econômico usou 1 chamada no turno com teste');
  check(gemini.calls.outcomes === desfechosAntesEconomia, 'modo econômico não chamou a etapa de desfecho');
  check((await rolagensFeitas()) === 5, 'modo econômico ainda rolou o dado pelo Ruleset');
  check((await page.locator('.sr-only[role="status"]').textContent()) === 'Teste de Percepção resolvido: total 14, sucesso.', 'aria-live anuncia o resultado resolvido no modo econômico');
  const cartaoEconomico = page.locator('.roll-card').last();
  check(await cartaoEconomico.getByText(/total 14 — Sucesso\./).isVisible(), 'resultado do teste exibido no modo econômico');
  check(await cartaoEconomico.getByText(/Modo econômico: o Ruleset resolveu o teste/).isVisible(), 'cartão explica o modo econômico');
  check(await page.locator('.master-meta').last().getByText('Modo econômico', { exact: true }).isVisible(), 'metadados marcam modo econômico');
  check(await page.getByRole('button', { name: /Anoto mentalmente o rosto do homem de casaco cinza/ }).isVisible(), 'sugestões do modo econômico vêm da leitura');
  check((await page.locator('.turn').count()) === 7, 'sétimo turno concluído no modo econômico');
  await settleFonts(page);
  await screenshot(page, '08d-desktop-economico.png');

  // 10d. prefers-reduced-motion: resultado e desfecho sem animação nem botão de pular
  await page.getByRole('button', { name: /Configurações do Mestre de IA/ }).click();
  await dialog.waitFor({ state: 'visible' });
  await dialog.getByRole('checkbox', { name: /Modo econômico/ }).click();
  await dialog.getByRole('button', { name: 'Salvar e usar' }).click();
  await dialog.waitFor({ state: 'detached' });
  check((await page.evaluate(() => localStorage.getItem('vigilia.prefs.v1'))) === '{"modoEconomico":false}', 'modo econômico desligado volta a preferência para normal');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await sleep(100);
  const chamadasAntesReduzido = gemini.calls.total;
  const desfechosAntesReduzido = gemini.calls.outcomes;
  await page.locator('#action-input').fill('Ajusto o manto e observo a porta.');
  await page.locator('#action-input').press('Enter');
  await waitForProseNoUltimoTurno(page, 'Odila limpa o balcão com um pano que já foi branco');
  const botaoReduzido = await waitForProposal(page, 'Percepção', 13);
  await observarRolagem(page);
  const inicioReduzido = Date.now();
  await botaoReduzido.click();
  const cartaoReduzido = page.locator('.turn').last().locator('.roll-card[data-roll-state="resultado"]');
  await cartaoReduzido.waitFor({ state: 'visible', timeout: 1500 });
  check((await cartaoReduzido.getAttribute('data-reveal-stage')) === 'fim', 'com reduced motion o cartão já nasce no estágio final');
  check((await cartaoReduzido.getAttribute('aria-busy')) === null, 'com reduced motion o cartão não fica ocupado');
  check((await page.locator('.roll-reveal-controls').count()) === 0, 'com reduced motion não há botão Pular animação');
  check(await cartaoReduzido.getByText('Sucesso', { exact: true }).isVisible(), 'resultado aparece imediatamente com reduced motion');
  const esperaReduzido = await aguardarChamada(() => gemini.calls.outcomes === desfechosAntesReduzido + 1, 1400);
  check(esperaReduzido >= 0, `com reduced motion o desfecho é pedido sem esperar animação (${Date.now() - inicioReduzido}ms)`);
  const observacaoReduzida = await encerrarObservacaoRolagem(page);
  check(observacaoReduzida.estagios.every((estagio) => estagio === 'fim') && !observacaoReduzida.viuPular, `com reduced motion só houve o estágio final (${observacaoReduzida.estagios.join(' → ')})`);
  await waitForProseNoUltimoTurno(page, 'Odila solta o pano sobre o balcão e não responde');
  check((await rolagensFeitas()) === 6, 'turno com reduced motion rolou exatamente um dado');
  check(gemini.calls.total === chamadasAntesReduzido + 2, 'turno com reduced motion usou leitura + desfecho');
  check(await page.locator('.master-meta').last().getByText('2 chamadas').isVisible(), 'metadados do turno com reduced motion exibem 2 chamadas');
  check((await page.locator('.turn').count()) === 8, 'oitavo turno concluído com reduced motion');
  await settleFonts(page);
  await screenshot(page, '08e-desktop-reduced-motion.png');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // 11. Compacto / mobile
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(350);
  // Depois do redimensionamento o layout mobile é mais alto; mantém a crônica no fim.
  await page.evaluate(() => {
    const feed = document.querySelector('.chronicle-feed');
    if (feed) {
      feed.scrollTop = feed.scrollHeight;
    }
  });
  await page.waitForTimeout(250);
  await settleFonts(page);
  await noHorizontalOverflow(page, 'mobile após turno');
  check(await page.getByRole('button', { name: 'Abrir painel da aventura' }).isVisible(), 'gatilho da aventura visível no mobile');
  check(await page.getByRole('button', { name: 'Abrir ficha e relações' }).isVisible(), 'gatilho da ficha visível no mobile');
  await screenshot(page, '09-mobile-turno.png');

  // Gaveta da aventura
  await page.getByRole('button', { name: 'Abrir painel da aventura' }).click();
  const adventureDialog = page.getByRole('dialog', { name: 'Aventura e cenas' });
  await adventureDialog.waitFor({ state: 'visible' });
  await page.waitForTimeout(380);
  const adventureBox = await adventureDialog.boundingBox();
  check(adventureBox !== null && adventureBox.x >= -1 && adventureBox.x + adventureBox.width <= 391, 'gaveta da aventura cabe na tela');
  await settleFonts(page);
  await screenshot(page, '10-mobile-aventura.png');
  await page.keyboard.press('Escape');
  await adventureDialog.waitFor({ state: 'hidden' });

  // Gaveta da ficha + aba Relações
  await page.getByRole('button', { name: 'Abrir ficha e relações' }).click();
  const sheetDialog = page.getByRole('dialog', { name: 'Ficha e relações' });
  await sheetDialog.waitFor({ state: 'visible' });
  await page.waitForTimeout(380);
  check(await sheetDialog.getByRole('heading', { name: 'Viajante' }).isVisible(), 'ficha viva visível no mobile');
  check(
    (await sheetDialog.getByRole('group', { name: 'Estatísticas vitais' }).innerText()).includes('21/21'),
    'ficha viva mobile exibe PV do Viajante',
  );
  await settleFonts(page);
  await screenshot(page, '11-mobile-ficha.png');
  await sheetDialog.getByRole('tab', { name: 'Relações' }).click();
  await sheetDialog.getByRole('heading', { name: 'Odila Varga' }).waitFor({ state: 'visible' });
  check(await sheetDialog.getByRole('heading', { name: 'Breno Cão-Magro' }).isVisible(), 'aba Relações lista os NPCs do mundo');
  check((await sheetDialog.getByText('Desconhecido').count()) === 2, 'relações iniciais mostram NPCs como Desconhecido');
  check(
    await sheetDialog.getByText(/Ainda não há memória deste encontro\./).first().isVisible(),
    'nota inicial de relação visível',
  );
  check((await sheetDialog.getByText(/Prévia ilustrativa/).count()) === 0, 'aba Relações sem aviso de prévia');
  await settleFonts(page);
  await screenshot(page, '12-mobile-relacoes.png');
  await sheetDialog.getByRole('button', { name: 'Fechar ficha e relações' }).click();
  await sheetDialog.waitFor({ state: 'hidden' });

  // Configurações no mobile
  await page.getByRole('button', { name: /Configurações do Mestre de IA/ }).click();
  await dialog.waitFor({ state: 'visible' });
  await page.waitForTimeout(380);
  const settingsBox = await dialog.boundingBox();
  check(settingsBox !== null && settingsBox.width <= 391, 'painel de configurações cabe na tela mobile');
  await settleFonts(page);
  await screenshot(page, '13-mobile-config.png');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });

  // 12. PWA: manifest, service worker e ícones
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  check(Boolean(manifestHref), 'manifest linkado no HTML');
  if (manifestHref) {
    const manifestUrl = new URL(manifestHref, BASE_URL).toString();
    const manifestRes = await page.request.get(manifestUrl);
    check(manifestRes.ok(), 'manifest.webmanifest acessível');
    const manifest = await manifestRes.json();
    check(manifest.name === 'Vigília — RPG narrativo solo', 'nome do app no manifest');
    check(manifest.display === 'standalone', 'display standalone');
    check(manifest.lang === 'pt-BR', 'idioma pt-BR no manifest');
    check(Array.isArray(manifest.icons) && manifest.icons.length === 3, 'ícones 192/512/maskable no manifest');
    for (const icon of manifest.icons ?? []) {
      const iconRes = await page.request.get(new URL(icon.src, manifestUrl).toString());
      check(iconRes.ok(), `ícone acessível: ${icon.src}`);
    }
  }
  const swInfo = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) {
      return { supported: false };
    }
    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((resolve) => setTimeout(() => resolve(null), 8000)),
    ]);
    return { supported: true, active: Boolean(registration?.active), scope: registration?.scope ?? '' };
  });
  check(swInfo.supported && swInfo.active, 'service worker registrado e ativo');

  // 13. Criação manual e ficha viva no mobile (página nova)
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'pt-BR',
    colorScheme: 'dark',
    reducedMotion: 'no-preference',
  });
  const mobilePage = await mobileContext.newPage();
  const mobileErrors = [];
  mobilePage.on('pageerror', (error) => mobileErrors.push(error.message));
  mobilePage.on('console', (message) => {
    if (message.type() === 'error') {
      mobileErrors.push(message.text());
    }
  });

  await mobilePage.goto(BASE_URL, { waitUntil: 'networkidle' });
  await settleFonts(mobilePage);
  check(
    await mobilePage.getByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' }).isVisible(),
    'tela de criação aberta no mobile',
  );
  check(
    (await mobilePage.getByRole('button', { name: 'Abrir ficha e relações' }).count()) === 0,
    'gavetas da mesa só aparecem após criar personagem',
  );
  await noHorizontalOverflow(mobilePage, 'mobile criação');
  await settleFonts(mobilePage);
  await screenshot(mobilePage, '14-mobile-criacao.png');

  await mobilePage.locator('#character-name').fill('Bruna');
  await mobilePage.getByRole('button', { name: 'Continuar' }).click();
  await mobilePage.locator('label.segmented-option', { hasText: 'Não informar' }).click();
  await mobilePage.getByRole('button', { name: 'Continuar' }).click();
  await mobilePage.getByRole('button', { name: 'Continuar' }).click();
  await mobilePage.getByRole('button', { name: 'Continuar' }).click();
  await mobilePage.locator('label.class-option', { hasText: 'Guerreiro' }).click();
  await mobilePage.locator('label.skill-option', { hasText: 'Acrobacia' }).click();
  await mobilePage.locator('label.skill-option', { hasText: 'Percepção' }).click();
  await noHorizontalOverflow(mobilePage, 'mobile criação classe');
  await mobilePage.getByRole('button', { name: 'Continuar' }).click();
  await mobilePage.waitForTimeout(150);
  const mobilePreview = mobilePage.getByRole('complementary', { name: 'Prévia da ficha' });
  check((await mobilePreview.innerText()).includes('25/25'), 'prévia ao vivo atualiza PV no mobile');
  check((await mobilePreview.innerText()).includes('Guerreiro · Nível 1'), 'prévia ao vivo atualiza classe no mobile');
  await noHorizontalOverflow(mobilePage, 'mobile criação revisão');
  await scrollCreationTop(mobilePage);
  await settleFonts(mobilePage);
  await screenshot(mobilePage, '14b-mobile-criacao-revisao.png');
  await mobilePage.getByRole('button', { name: 'Iniciar aventura' }).click();
  check(
    await mobilePage.getByRole('heading', { name: 'A Taberna do Corvo Torto' }).isVisible(),
    'criação manual abre a mesa no mobile',
  );
  await noHorizontalOverflow(mobilePage, 'mobile após criação manual');
  await mobilePage.getByRole('button', { name: 'Abrir ficha e relações' }).click();
  const manualSheet = mobilePage.getByRole('dialog', { name: 'Ficha e relações' });
  await manualSheet.waitFor({ state: 'visible' });
  await mobilePage.waitForTimeout(380);
  check(await manualSheet.getByRole('heading', { name: 'Bruna' }).isVisible(), 'ficha viva mostra o Guerreiro criado manualmente');
  check(
    (await manualSheet.getByRole('group', { name: 'Estatísticas vitais' }).innerText()).includes('25/25'),
    'ficha viva mostra PV derivado do Guerreiro',
  );
  await manualSheet.getByRole('tab', { name: 'Relações' }).click();
  check(
    await manualSheet.getByText(/Ainda não há memória deste encontro\./).first().isVisible(),
    'relações iniciais visíveis no mobile após criação manual',
  );
  await settleFonts(mobilePage);
  await screenshot(mobilePage, '15-mobile-criacao-personagem.png');
  check(mobileErrors.length === 0, `sem erros na criação mobile (${mobileErrors.join(' | ') || 'nenhum'})`);
  await mobileContext.close();

  // 13b. Assistência de IA na criação (rede interceptada; sem provedor real)
  const aiContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'pt-BR',
    colorScheme: 'dark',
    reducedMotion: 'no-preference',
  });
  const aiPage = await aiContext.newPage();
  const aiErrors = [];
  aiPage.on('pageerror', (error) => aiErrors.push(error.message));
  aiPage.on('console', (message) => {
    if (message.type() === 'error') {
      aiErrors.push(message.text());
    }
  });
  const aiGemini = createGeminiMock();
  await aiContext.route('https://generativelanguage.googleapis.com/**', aiGemini.handler);
  await aiPage.goto(BASE_URL, { waitUntil: 'networkidle' });
  await aiPage.evaluate(() => {
    sessionStorage.setItem(
      'vigilia.ai.session.v1',
      JSON.stringify({
        provider: 'gemini',
        apiKey: 'AIza-chave-ficticia-de-teste',
        model: 'gemini-3.8-flash',
      }),
    );
  });
  await aiPage.reload({ waitUntil: 'networkidle' });
  await settleFonts(aiPage);
  check(
    await aiPage.getByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' }).isVisible(),
    'criação com chave configurada abre normalmente',
  );

  const chipsNomesIA = aiPage
    .getByRole('group', { name: 'Nomes sugeridos' })
    .locator('.chip-suggestion:not(.chip-shuffle)');
  const primeiroNomeIA = (await chipsNomesIA.first().innerText()).trim();
  await chipsNomesIA.first().click();
  check(
    (await aiPage.locator('#character-name').inputValue()) === primeiroNomeIA,
    'nome sugerido localmente preenche o campo',
  );
  await aiPage.locator('#character-name').fill('Helena');
  await aiPage.getByRole('button', { name: 'Continuar' }).click();

  const aparenciaIA = aiPage.locator('#character-appearance');
  await aparenciaIA.fill('jovem de olhos cinzentos e casaco gasto');
  await aiPage.getByRole('button', { name: 'Interpretar aparência com IA' }).click();
  const propostaAparencia = aiPage.getByRole('region', { name: 'Proposta de aparência da IA' });
  await propostaAparencia.waitFor({ state: 'visible' });
  check(
    (await propostaAparencia.innerText()).includes('Olhos cinzentos e casaco de lã gasto, atenta à porta.'),
    'IA propõe aparência refinada em pt-BR',
  );
  check(
    (await aparenciaIA.inputValue()) === 'jovem de olhos cinzentos e casaco gasto',
    'proposta de aparência não altera o campo sem confirmação',
  );
  await propostaAparencia.getByRole('button', { name: 'Aplicar à aparência' }).click();
  check(
    (await aparenciaIA.inputValue()) === 'Olhos cinzentos e casaco de lã gasto, atenta à porta.',
    'aparência é aplicada somente após o clique de confirmação',
  );
  check(
    (await aiPage.getByRole('region', { name: 'Proposta de aparência da IA' }).count()) === 0,
    'cartão de proposta de aparência some após aplicar',
  );
  await aiPage.locator('label.segmented-option', { hasText: 'Mulher' }).click();
  await aiPage.getByRole('button', { name: 'Continuar' }).click();

  const historiaIA = aiPage.locator('#character-origin');
  await historiaIA.fill('templária que abandonou a ordem');
  await aiPage.getByRole('button', { name: 'Interpretar história com IA' }).click();
  const propostaHistoria = aiPage.getByRole('region', { name: 'Proposta de história da IA' });
  await propostaHistoria.waitFor({ state: 'visible' });
  check(
    (await propostaHistoria.innerText()).includes('Helena foi templária até abandonar a ordem'),
    'IA propõe história refinada preservando o nome',
  );
  check(
    (await historiaIA.inputValue()) === 'templária que abandonou a ordem',
    'proposta de história não substitui o campo sem confirmação',
  );
  await propostaHistoria.getByRole('button', { name: 'Descartar' }).click();
  check(
    (await aiPage.getByRole('region', { name: 'Proposta de história da IA' }).count()) === 0 &&
      (await historiaIA.inputValue()) === 'templária que abandonou a ordem',
    'descartar proposta de história preserva o texto digitado',
  );
  await aiPage.getByRole('button', { name: 'Interpretar história com IA' }).click();
  await propostaHistoria.waitFor({ state: 'visible' });
  await propostaHistoria.getByRole('button', { name: 'Aplicar à história' }).click();
  check(
    (await historiaIA.inputValue()).startsWith('Helena foi templária até abandonar a ordem'),
    'história é aplicada somente após o clique de confirmação',
  );
  await aiPage.getByRole('button', { name: 'Continuar' }).click();
  await aiPage.getByRole('button', { name: 'Continuar' }).click();

  await aiPage.getByRole('button', { name: 'Crie a sua' }).click();
  const painelClasseIA = aiPage.locator('.custom-class-panel');
  check(
    (await painelClasseIA.getByRole('button', { name: 'Criar classe' }).count()) === 1 &&
      (await aiPage.getByRole('button', { name: 'Interpretar classe com IA' }).count()) === 0,
    'com IA disponível, classe personalizada mantém o botão único “Criar classe”',
  );
  await aiPage.locator('#custom-class-text').fill('arqueiro com poderes mágicos');
  await painelClasseIA.getByRole('button', { name: 'Criar classe' }).click();
  const propostaClasse = aiPage.getByRole('region', { name: 'Proposta de classe da IA' });
  await propostaClasse.waitFor({ state: 'visible' });
  const textoPropostaClasse = await propostaClasse.innerText();
  check(
    textoPropostaClasse.includes('Arqueiro Arcano') &&
      textoPropostaClasse.includes('Base mecânica: Batedor (draft)'),
    'IA interpreta a classe e propõe nome com pacote mecânico do Ruleset',
  );
  check(
    textoPropostaClasse.includes('Arco élfico') &&
      textoPropostaClasse.includes('Flechas de prata') &&
      textoPropostaClasse.includes('Flecha de luz'),
    'proposta de classe exibe armas e magias iniciais narrativas',
  );
  check(
    textoPropostaClasse.includes('Move-se sem ser notado') &&
      textoPropostaClasse.includes('Aguenta poucos golpes'),
    'proposta de classe exibe FORTE e FRACO vindos do pacote local',
  );
  const previewIA = aiPage.getByRole('complementary', { name: 'Prévia da ficha' });
  check(
    (await previewIA.innerText()).includes('Classe a escolher') &&
      (await aiPage.getByRole('region', { name: 'Classe personalizada gerada' }).count()) === 0,
    'proposta de classe não altera a ficha antes da confirmação',
  );
  check(
    (await aiPage.getByRole('button', { name: 'Gerar de novo' }).count()) === 0,
    'proposta da IA não oferece regeneração local “Gerar de novo”',
  );
  await noHorizontalOverflow(aiPage, 'desktop criação IA');
  await settleFonts(aiPage);
  await screenshot(aiPage, '16-desktop-criacao-ia.png');
  await propostaClasse.getByRole('button', { name: 'Aplicar proposta' }).click();
  const classeGeradaIA = aiPage.getByRole('region', { name: 'Classe personalizada gerada' });
  const textoClasseGerada = await classeGeradaIA.innerText();
  check(
    textoClasseGerada.includes('Arqueiro Arcano') &&
      textoClasseGerada.includes('Arco élfico') &&
      textoClasseGerada.includes('Flecha de luz'),
    'classe interpretada pela IA é aplicada com kit narrativo após confirmação',
  );
  check(
    (await previewIA.innerText()).includes('Arqueiro Arcano · Nível 1'),
    'prévia viva atualiza com a classe confirmada',
  );
  await aiPage.locator('label.skill-option', { hasText: 'Acrobacia' }).click();
  await aiPage.locator('label.skill-option', { hasText: 'Atletismo' }).click();
  check(
    (await aiPage.locator('.choice-count').innerText()).includes('2 de 2'),
    'perícias da classe personalizada continuam vindo do pacote local',
  );
  await aiPage.getByRole('button', { name: 'Continuar' }).click();
  const reviewIA = aiPage.getByRole('region', { name: 'Revise sua ficha' });
  check(
    (await reviewIA.innerText()).includes('Arqueiro Arcano') &&
      (await reviewIA.innerText()).includes('Helena'),
    'revisão resume nome local e classe confirmada',
  );
  await aiPage.getByRole('button', { name: 'Iniciar aventura' }).click();
  await aiPage.getByRole('heading', { name: 'A Taberna do Corvo Torto' }).waitFor({ state: 'visible' });
  const fichaIA = aiPage.getByRole('complementary', { name: 'Ficha e relações' });
  const textoFichaIA = await fichaIA.innerText();
  check(textoFichaIA.includes('Arqueiro Arcano · Nível 1'), 'ficha viva mostra a classe personalizada da IA');
  check(
    textoFichaIA.includes('Classe personalizada · base Batedor (draft)'),
    'ficha viva informa a base mecânica vinda do Ruleset',
  );
  const fichaIALower = textoFichaIA.toLowerCase();
  check(
    fichaIALower.includes('armas iniciais') && textoFichaIA.includes('Arco élfico · Flechas de prata'),
    'ficha viva exibe as armas iniciais narrativas',
  );
  check(
    fichaIALower.includes('magias iniciais') && textoFichaIA.includes('Flecha de luz'),
    'ficha viva exibe as magias iniciais narrativas',
  );
  check(
    (await fichaIA.getByRole('group', { name: 'Estatísticas vitais' }).innerText()).includes('21/21'),
    'PV da classe personalizada continuam derivados do pacote mecânico',
  );
  await settleFonts(aiPage);
  await screenshot(aiPage, '16b-desktop-ficha-classe-ia.png');
  check(
    aiGemini.calls.creationAppearance === 1 &&
      aiGemini.calls.creationHistory === 2 &&
      aiGemini.calls.creationClass === 1,
    'assistência de criação fez apenas as chamadas pedidas pelo jogador',
  );
  check(
    aiGemini.calls.creationMaxTokens.length === 4 &&
      aiGemini.calls.creationMaxTokens.every((value) => value === 2048),
    'assistência de criação usa orçamento de 2048 tokens por chamada',
  );

  // Voltar à criação mantendo a chave e simular falta de conexão.
  await fichaIA.getByRole('button', { name: 'Criar outro personagem' }).click();
  const confirmarNova = aiPage.getByRole('dialog', { name: 'Campanha e backups' });
  await confirmarNova.waitFor({ state: 'visible' });
  check(
    (await confirmarNova.innerText()).includes('substitui a campanha salva') &&
      (await confirmarNova.getByRole('button', { name: 'Exportar backup antes' }).isVisible()),
    'nova campanha com progresso salvo exige confirmação e oferece exportar antes',
  );
  await confirmarNova.getByRole('button', { name: 'Iniciar nova campanha' }).click();
  await aiPage.getByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' }).waitFor({ state: 'visible' });
  check(
    (await aiPage.evaluate(() => localStorage.getItem('vigilia.save.active.v1'))) === null &&
      ((await aiPage.evaluate(() => sessionStorage.getItem('vigilia.ai.session.v1'))) ?? '').includes(
        'AIza-chave-ficticia-de-teste',
      ),
    'nova campanha confirmada limpa o save ativo e mantém a chave na sessão',
  );
  await aiContext.setOffline(true);
  check(
    await estaVisivel(aiPage.getByText(/Você está offline\. A criação continua disponível/)),
    'aviso de offline na criação explica que o fallback local segue disponível',
  );
  await aiPage.locator('#character-name').fill('Bruna');
  await aiPage.getByRole('button', { name: 'Continuar' }).click();
  check(
    await estaVisivel(aiPage.getByText(/Você está offline\. A assistência de IA precisa de conexão/)),
    'passo de descrição offline explica a indisponibilidade da IA',
  );
  check(
    (await aiPage.getByRole('button', { name: 'Interpretar aparência com IA' }).count()) === 0,
    'offline não oferece interpretação de aparência com IA',
  );
  const cardsAparenciaOffline = aiPage
    .getByRole('group', { name: 'Sugestões de aparência' })
    .locator('.suggestion-card');
  const aparenciaOffline = (
    await cardsAparenciaOffline.first().locator('.suggestion-card-text').innerText()
  ).trim();
  await cardsAparenciaOffline.first().click();
  check(
    aparenciaOffline.length > 0 &&
      (await aiPage.locator('#character-appearance').inputValue()) === aparenciaOffline,
    'sugestões locais continuam funcionando offline',
  );
  await aiContext.setOffline(false);
  check(aiErrors.length === 0, `sem erros na criação com IA (${aiErrors.join(' | ') || 'nenhum'})`);
  await aiContext.close();

  // 14. Persistência e retomada (Fase 1C): save, reload, retry sem rerolar,
  // exportar/importar, arquivo adulterado e retomada offline.
  const saveContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'pt-BR',
    colorScheme: 'dark',
    reducedMotion: 'no-preference',
  });
  await saveContext.addInitScript(() => {
    const original = Crypto.prototype.getRandomValues;
    window.__vigiliaRolagens = 0;
    Crypto.prototype.getRandomValues = function (array) {
      if (array instanceof Uint32Array && array.length === 1) {
        window.__vigiliaRolagens += 1;
        array[0] = 9;
        return array;
      }
      return original.call(this, array);
    };
  });
  const savePage = await saveContext.newPage();
  const saveErrors = [];
  savePage.on('pageerror', (error) => saveErrors.push(error.message));
  savePage.on('console', (message) => {
    if (message.type() === 'error') {
      const text = message.text();
      // O 429 do desfecho é provocado de propósito neste cenário.
      if (!text.includes('status of 429')) {
        saveErrors.push(text);
      }
    }
  });
  const saveGemini = createGeminiMock();
  await saveContext.route('https://generativelanguage.googleapis.com/**', saveGemini.handler);
  await savePage.goto(BASE_URL, { waitUntil: 'networkidle' });
  await savePage.getByRole('button', { name: 'Usar Viajante (Batedor)' }).click();
  await savePage.getByRole('heading', { name: 'A Taberna do Corvo Torto' }).waitFor({ state: 'visible' });

  const lerSaveLocal = () =>
    savePage.evaluate(() => {
      const bruto = localStorage.getItem('vigilia.save.active.v1');
      return bruto ? JSON.parse(bruto) : null;
    });

  const saveInicial = await lerSaveLocal();
  check(
    saveInicial?.schemaVersion === 1 &&
      saveInicial?.estado?.personagem?.nome === 'Viajante' &&
      saveInicial?.transcricao?.length === 0 &&
      saveInicial?.ruleset?.id === 'd20-medio' &&
      saveInicial?.conteudo?.conteudo?.mundo?.manifesto?.titulo === 'Vale da Cinza',
    'criar personagem grava save v1 com snapshot, ruleset e personagem',
  );
  check(
    (await savePage.evaluate(() => localStorage.length)) === 1,
    'save ativo fica isolado em vigilia.save.active.v1',
  );

  // Configura a chave só na sessão (sem “lembrar”) e joga um turno completo.
  await savePage.getByRole('button', { name: 'Configurar o Mestre de IA' }).click();
  const settingsSaveDialog = savePage.getByRole('dialog', { name: 'Sua chave, seu Mestre' });
  await settingsSaveDialog.waitFor({ state: 'visible' });
  await savePage.locator('#api-key').fill('AIza-chave-ficticia-de-teste');
  await settingsSaveDialog.getByRole('button', { name: 'Salvar e usar' }).click();
  await settingsSaveDialog.waitFor({ state: 'detached' });

  await savePage.locator('.suggestions .suggestion').first().click();
  const botaoSave1 = await waitForProposal(savePage, 'Percepção', 13);
  await botaoSave1.click();
  const pularSave1 = savePage.getByRole('button', { name: 'Pular animação' });
  await pularSave1.waitFor({ state: 'visible', timeout: 2500 });
  await pularSave1.click();
  await waitForProse(savePage, 'Você acompanha o gesto de Odila');
  check((await savePage.locator('.turn').count()) === 1, 'primeiro turno concluído na campanha salva');

  const saveAposTurno = await lerSaveLocal();
  const turnoCompletoSalvo = saveAposTurno?.transcricao?.[0];
  check(
    saveAposTurno?.transcricao?.length === 1 &&
      turnoCompletoSalvo?.phase === 'completa' &&
      turnoCompletoSalvo?.resolution?.total === 14 &&
      turnoCompletoSalvo?.outcome?.narracao?.includes('Você acompanha o gesto de Odila') &&
      saveAposTurno?.estado?.localAtualId === 'taberna-corvo-torto',
    'autosave grava o turno completo com rolagem, desfecho e estado',
  );
  check(
    (await savePage.locator('.save-status').innerText()).startsWith('Salvo às'),
    'indicador de autosave exibe “Salvo às”',
  );
  const localStorageDoSave = await savePage.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
  check(
    !JSON.stringify(localStorageDoSave).includes('AIza-chave-ficticia-de-teste') &&
      Object.keys(localStorageDoSave).every((chave) => !chave.startsWith('vigilia.ai.')),
    'chave de IA não é gravada no localStorage',
  );
  check(
    ((await savePage.evaluate(() => sessionStorage.getItem('vigilia.ai.session.v1'))) ?? '').includes(
      'AIza-chave-ficticia-de-teste',
    ),
    'chave de IA fica somente no keyStore da sessão',
  );

  // Reload com save válido → retomada sem chamada automática de IA.
  const chamadasAntesDoReload = saveGemini.calls.total;
  await savePage.reload({ waitUntil: 'networkidle' });
  await savePage.getByRole('heading', { name: 'A Taberna do Corvo Torto' }).waitFor({ state: 'visible' });
  check(
    (await savePage.getByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' }).count()) === 0,
    'reload com save válido retoma direto a campanha sem abrir a criação',
  );
  check(
    (await savePage.locator('.turn').count()) === 1 &&
      (await savePage.locator('.player-action').first().innerText()).includes('quem está pagando') &&
      (await savePage.locator('.master-prose').last().innerText()).includes('Você acompanha o gesto de Odila'),
    'reload restaura a crônica com ação e desfecho do turno',
  );
  const sheetRetomada = savePage.getByRole('complementary', { name: 'Ficha e relações' });
  check(
    (await sheetRetomada.getByRole('heading', { name: 'Viajante' }).isVisible()) &&
      (await sheetRetomada.getByRole('group', { name: 'Estatísticas vitais' }).innerText()).includes('21/21'),
    'reload restaura a ficha viva e as estatísticas',
  );
  check(
    (await savePage.locator('.save-status').innerText()).startsWith('Salvo às'),
    'retomada exibe o horário do último save',
  );
  check(saveGemini.calls.total === chamadasAntesDoReload, 'retomada não chama a IA automaticamente');

  // Falha na etapa 2 (429) → save guarda a rolagem → reload → retry não rerola.
  await savePage.locator('#action-input').fill('Peço a lista de nomes, mesmo sem saber da cota.');
  await savePage.locator('.send-button').click();
  await waitForProse(savePage, 'Lista de nomes?');
  const botaoCotaSalvo = await waitForProposal(savePage, 'Persuasão', 13);
  await botaoCotaSalvo.click();
  const pularCotaSalvo = savePage.getByRole('button', { name: 'Pular animação' });
  await pularCotaSalvo.waitFor({ state: 'visible', timeout: 2500 });
  await pularCotaSalvo.click();
  await savePage.locator('.turn-error[role="alert"]').waitFor({ timeout: 10_000 });
  check(
    (await savePage.evaluate(() => window.__vigiliaRolagens ?? 0)) === 1,
    'falha na etapa 2 ocorreu após exatamente uma rolagem',
  );
  const saveComErro = await lerSaveLocal();
  const turnoComErro = saveComErro?.transcricao?.[1];
  check(
    turnoComErro?.phase === 'erro' &&
      turnoComErro?.error?.etapa === 'desfecho' &&
      turnoComErro?.resolution?.total === 9 &&
      turnoComErro?.resolution?.sucesso === false,
    'save guarda a falha da etapa 2 com a rolagem já resolvida',
  );

  await savePage.reload({ waitUntil: 'networkidle' });
  await savePage.locator('.turn-error[role="alert"]').waitFor({ state: 'visible' });
  check(
    (await savePage.locator('.turn-error').innerText()).includes('O limite gratuito do Google Gemini foi atingido.') &&
      (await savePage.locator('.roll-card').last().getByText(/total 9 — Falha\./).isVisible()),
    'reload mantém o erro da etapa 2 e o resultado mecânico rolado',
  );
  check(
    (await savePage.evaluate(() => window.__vigiliaRolagens ?? 0)) === 0,
    'reload não dispara rolagem automática',
  );
  const chamadasAntesDoRetrySalvo = saveGemini.calls.total;
  const decisoesAntesDoRetrySalvo = saveGemini.calls.decisions;
  const desfechosAntesDoRetrySalvo = saveGemini.calls.outcomes;
  await savePage.locator('.turn-error').getByRole('button', { name: 'Tentar novamente' }).click();
  await waitForProse(savePage, 'Odila solta o pano sobre o balcão e não responde');
  check(
    (await savePage.evaluate(() => window.__vigiliaRolagens ?? 0)) === 0,
    'retomar após reload refaz o desfecho sem rolar de novo',
  );
  check(
    saveGemini.calls.decisions === decisoesAntesDoRetrySalvo &&
      saveGemini.calls.outcomes === desfechosAntesDoRetrySalvo + 1 &&
      saveGemini.calls.total === chamadasAntesDoRetrySalvo + 1,
    'retry após reload chama somente a etapa de desfecho',
  );
  check(
    (await savePage.locator('.turn').count()) === 2 && (await savePage.locator('.turn-error').count()) === 0,
    'segundo turno concluído após reload e retry',
  );
  await savePage
    .waitForFunction(
      () => {
        const bruto = localStorage.getItem('vigilia.save.active.v1');
        if (!bruto) {
          return false;
        }
        return JSON.parse(bruto)?.transcricao?.[1]?.phase === 'completa';
      },
      null,
      { timeout: 3000 },
    )
    .catch(() => {});
  const saveAposRetry = await lerSaveLocal();
  check(
    saveAposRetry?.transcricao?.[1]?.phase === 'completa' &&
      saveAposRetry?.transcricao?.[1]?.resolution?.total === 9,
    'autosave grava o turno retomado como completo mantendo o mesmo total',
  );

  // Exportar backup (download real) → conferir arquivo sem chave → limpar storage → importar.
  await savePage.getByRole('button', { name: 'Campanha' }).click();
  const campaignDialogSave = savePage.getByRole('dialog', { name: 'Campanha e backups' });
  await campaignDialogSave.waitFor({ state: 'visible' });
  const painelCampanhaTexto = await campaignDialogSave.innerText();
  check(
    painelCampanhaTexto.includes('Viajante') &&
      painelCampanhaTexto.includes('Vale da Cinza') &&
      painelCampanhaTexto.includes('O Dízimo de Cinza'),
    'painel de campanha resume personagem, mundo e aventura',
  );
  await settleFonts(savePage);
  await screenshot(savePage, '17-desktop-campanha.png');
  const [downloadBackup] = await Promise.all([
    savePage.waitForEvent('download'),
    campaignDialogSave.getByRole('button', { name: 'Exportar backup' }).click(),
  ]);
  const nomeBackup = downloadBackup.suggestedFilename();
  const caminhoBackup = await downloadBackup.path();
  const textoBackup = readFileSync(caminhoBackup, 'utf8');
  const backup = JSON.parse(textoBackup);
  const dataBackup = String(saveAposRetry?.atualizadaEm ?? backup.atualizadaEm ?? '').slice(0, 10);
  check(
    /^vigilia-partida-[0-9a-f-]+-\d{4}-\d{2}-\d{2}\.json$/.test(nomeBackup) &&
      nomeBackup === `vigilia-${backup.id}-${dataBackup}.json`,
    `download do backup usa o nome vigilia-<id>-<AAAA-MM-DD>.json (${nomeBackup})`,
  );
  check(
    backup.schemaVersion === 1 &&
      backup.id === saveAposRetry?.id &&
      backup.estado?.personagem?.nome === 'Viajante' &&
      backup.transcricao?.length === 2 &&
      backup.conteudo?.conteudo?.mundo?.manifesto?.titulo === 'Vale da Cinza' &&
      backup.ruleset?.id === 'd20-medio',
    'backup exportado contém schemaVersion, snapshot, estado e transcrição',
  );
  check(
    !textoBackup.includes('AIza-chave-ficticia-de-teste') &&
      !textoBackup.includes('apiKey') &&
      !textoBackup.includes('vigilia.ai.session.v1') &&
      !textoBackup.includes('vigilia.prefs.v1'),
    'backup não inclui a chave de IA nem configurações do app',
  );
  check(
    await campaignDialogSave.getByRole('status').getByText(/Backup exportado/).isVisible(),
    'painel confirma exportação do backup',
  );

  await savePage.keyboard.press('Escape');
  await campaignDialogSave.waitFor({ state: 'detached' });
  await savePage.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await savePage.reload({ waitUntil: 'networkidle' });
  await savePage.getByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' }).waitFor({ state: 'visible' });
  check(
    (await savePage.evaluate(() => localStorage.getItem('vigilia.save.active.v1'))) === null &&
      (await savePage.getByRole('heading', { name: 'A Taberna do Corvo Torto' }).count()) === 0,
    'storage limpo sem save válido abre a criação de personagem',
  );

  await savePage.getByRole('button', { name: 'Campanha' }).click();
  const importDialogSave = savePage.getByRole('dialog', { name: 'Campanha e backups' });
  await importDialogSave.waitFor({ state: 'visible' });
  check(
    (await importDialogSave.innerText()).includes('Nenhuma campanha ativa neste navegador'),
    'painel sem save oferece importar backup',
  );
  await importDialogSave.getByLabel('Escolher arquivo de backup').setInputFiles({
    name: nomeBackup,
    mimeType: 'application/json',
    buffer: Buffer.from(textoBackup, 'utf8'),
  });
  await importDialogSave.getByRole('heading', { name: 'Confirmar importação' }).waitFor({ state: 'visible' });
  const previaImportacao = await importDialogSave.innerText();
  check(
    previaImportacao.includes('Viajante') &&
      previaImportacao.includes('Vale da Cinza') &&
      previaImportacao.includes('O Dízimo de Cinza') &&
      previaImportacao.includes('Confirmar importação'),
    'importação mostra resumo (personagem, mundo, aventura) antes de confirmar',
  );
  check(
    (await savePage.evaluate(() => localStorage.getItem('vigilia.save.active.v1'))) === null,
    'prévia de importação não substitui a campanha antes da confirmação',
  );
  await settleFonts(savePage);
  await screenshot(savePage, '18-desktop-importacao-previa.png');
  await importDialogSave.getByRole('button', { name: 'Abrir campanha importada' }).click();
  await importDialogSave.waitFor({ state: 'detached' });
  await savePage.getByRole('heading', { name: 'A Taberna do Corvo Torto' }).waitFor({ state: 'visible' });
  check(
    (await savePage.locator('.turn').count()) === 2 &&
      (await savePage.locator('.player-action').first().innerText()).includes('quem está pagando') &&
      (await savePage.locator('.master-prose').last().innerText()).includes('Odila solta o pano sobre o balcão'),
    'campanha importada restaura a crônica com os dois turnos',
  );
  check(
    (await savePage
      .getByRole('complementary', { name: 'Ficha e relações' })
      .getByRole('heading', { name: 'Viajante' })
      .isVisible()),
    'campanha importada restaura a ficha viva',
  );
  check(
    (await savePage.evaluate(() => sessionStorage.getItem('vigilia.ai.session.v1'))) === null &&
      (await savePage.getByRole('button', { name: 'Configurar o Mestre de IA' }).isVisible()),
    'importação não restaura nem embute a chave de IA',
  );
  const saveImportado = await lerSaveLocal();
  check(
    saveImportado?.id === backup.id && saveImportado?.transcricao?.length === 2,
    'importação grava o save restaurado como campanha ativa',
  );

  // Arquivo adulterado, corrompido, versão futura e ruleset incompatível são rejeitados sem tocar a campanha.
  const idAntesDosArquivosRuins = saveImportado?.id;
  await savePage.getByRole('button', { name: 'Campanha' }).click();
  const tamperDialogSave = savePage.getByRole('dialog', { name: 'Campanha e backups' });
  await tamperDialogSave.waitFor({ state: 'visible' });
  const uploadBackup = (nome, conteudo) =>
    tamperDialogSave.getByLabel('Escolher arquivo de backup').setInputFiles({
      name: nome,
      mimeType: 'application/json',
      buffer: Buffer.from(conteudo, 'utf8'),
    });
  const alertaImportacao = () => tamperDialogSave.getByRole('alert');

  await uploadBackup('adulterado.json', '{"schemaVersion":1,"id":"campanha-adulterada"}');
  const alertaAdulterado = alertaImportacao().filter({ hasText: 'O save contém dados inválidos ou incompletos.' });
  await alertaAdulterado.waitFor({ state: 'visible' });
  check(
    (await alertaAdulterado.innerText()).includes('O save contém dados inválidos ou incompletos.'),
    'arquivo adulterado é rejeitado com mensagem de dados inválidos',
  );

  await uploadBackup('corrompido.json', '{isto não é json');
  const alertaCorrompido = alertaImportacao().filter({ hasText: 'O conteúdo não contém um JSON válido.' });
  await alertaCorrompido.waitFor({ state: 'visible' });
  check(
    (await alertaCorrompido.innerText()).includes('O conteúdo não contém um JSON válido.'),
    'arquivo corrompido é rejeitado com mensagem de JSON inválido',
  );

  await uploadBackup('futuro.json', JSON.stringify({ ...backup, schemaVersion: 99 }));
  const alertaFuturo = alertaImportacao().filter({ hasText: /versão mais nova do Vigília/ });
  await alertaFuturo.waitFor({ state: 'visible' });
  check(
    /versão mais nova do Vigília/.test(await alertaFuturo.innerText()),
    'arquivo de versão futura é rejeitado com orientação de atualizar o app',
  );

  await uploadBackup(
    'incompativel.json',
    JSON.stringify({ ...backup, ruleset: { id: 'outro-sistema', versao: '9.9.9' } }),
  );
  const alertaIncompativel = alertaImportacao().filter({ hasText: /conjunto de regras desconhecido/ });
  await alertaIncompativel.waitFor({ state: 'visible' });
  check(
    /conjunto de regras desconhecido/.test(await alertaIncompativel.innerText()),
    'ruleset desconhecido é rejeitado sem conserto silencioso',
  );

  check(
    (await tamperDialogSave.getByRole('heading', { name: 'Confirmar importação' }).count()) === 0 &&
      (await lerSaveLocal())?.id === idAntesDosArquivosRuins,
    'arquivos rejeitados não alteram a campanha ativa',
  );
  await savePage.keyboard.press('Escape');
  await tamperDialogSave.waitFor({ state: 'detached' });
  check((await savePage.locator('.turn').count()) === 2, 'campanha ativa permanece intacta após as rejeições');

  // Retomada offline: service worker ativo + cache servem o app; campanha e crônica seguem legíveis.
  const swProntoSave = await savePage.evaluate(async () => {
    if (!('serviceWorker' in navigator)) {
      return false;
    }
    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((resolve) => setTimeout(() => resolve(null), 8000)),
    ]);
    return Boolean(registration?.active);
  });
  check(swProntoSave, 'service worker ativo antes de simular a falta de conexão');
  await saveContext.setOffline(true);
  await savePage
    .getByText(/Você está offline\. A crônica continua legível/)
    .waitFor({ state: 'visible', timeout: 5000 });
  await savePage.reload({ waitUntil: 'domcontentloaded' });
  await savePage.getByRole('heading', { name: 'A Taberna do Corvo Torto' }).waitFor({ state: 'visible', timeout: 10_000 });
  check(
    (await savePage.locator('.turn').count()) === 2 &&
      (await savePage.locator('.master-prose').last().innerText()).includes('Odila solta o pano sobre o balcão'),
    'retomada offline restaura a campanha salva a partir do cache do service worker',
  );
  check(
    await estaVisivel(savePage.getByText(/Você está offline\. A crônica continua legível/)),
    'retomada offline mantém o aviso de conexão e a crônica legível',
  );
  await screenshot(savePage, '19-desktop-retomada-offline.png');
  await saveContext.setOffline(false);
  await savePage.locator('.offline-banner').waitFor({ state: 'detached', timeout: 5000 });
  check((await savePage.locator('.offline-banner').count()) === 0, 'aviso de offline some ao voltar a conexão');

  check(saveErrors.length === 0, `sem erros na persistência/retomada (${saveErrors.join(' | ') || 'nenhum'})`);
  await saveContext.close();

  // 15. Sem erros de console/página
  check(pageErrors.length === 0, `sem erros de página (${pageErrors.join(' | ') || 'nenhum'})`);
  check(consoleErrors.length === 0, `sem erros inesperados de console (${consoleErrors.join(' | ') || 'nenhum'})`);

  await context.close();

  // 16. Loop completo em desktop, tablet e mobile (F1D-01)
  await executarLoopCompleto('desktop', { width: 1440, height: 900 });
  await executarLoopCompleto('tablet', { width: 820, height: 1180 });
  await executarLoopCompleto('mobile', { width: 390, height: 844 });
  await verificarAcessibilidadeEReflow();
}

try {
  await run();
} catch (error) {
  console.error('\nERRO NO TESTE E2E:', error);
  results.push({ condition: false, label: `execução interrompida: ${error instanceof Error ? error.message : String(error)}` });
} finally {
  if (browser) {
    await Promise.race([
      browser.close().catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 5000)),
    ]);
  }
  if (preview) {
    preview.kill();
  }
}

const failed = results.filter((result) => !result.condition);
console.log(`\n${results.length - failed.length}/${results.length} verificações passaram.`);
if (failed.length > 0) {
  console.error('Falhas:');
  for (const failure of failed) {
    console.error(` - ${failure.label}`);
  }
}
// Encerra explicitamente: em alguns ambientes o Playwright deixa o processo vivo após os testes.
process.exit(failed.length > 0 ? 1 : 0);
