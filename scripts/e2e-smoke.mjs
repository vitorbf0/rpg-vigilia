import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

/**
 * Teste de fumaça da Fase 1A com o app de produção (vite preview) e um Gemini
 * simulado via interceptação de rede do Playwright. Cobre criação de personagem
 * (manual e atalho Viajante), abertura, ficha viva e relações em desktop e
 * mobile. Não usa chave real nem valida CORS/cota do provedor de verdade — isso
 * é feito manualmente com uma chave legítima pelo botão "Testar conexão".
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

const FIRST_SCENE = {
  narracao:
    'Odila limpa o balcão com um pano que já foi branco e observa você se aproximar. A luz das velas treme quando a porta range atrás de si.\n\nEla inclina a cabeça na direção da sala dos fundos, onde uma lamparina acesa vaza pela fresta.\n\n“Se veio pelo sino, chegou tarde”, diz, sem parar de limpar o mesmo ponto do balcão.',
  teste_proposto: { pericia: 'Percepção', dificuldade: 'media' },
  sugestoes: [
    { rotulo: 'Percepção', acao: 'Observo a fresta da sala dos fundos em busca de movimento.' },
    { rotulo: 'Persuasão', acao: 'Pergunto a Odila o que ela quer dizer com “chegou tarde”.' },
    { rotulo: 'Sem teste', acao: 'Sento no banco mais próximo e espero ela continuar.' },
  ],
};

const FOLLOW_UP = {
  narracao:
    'Odila encosta o pano no ombro e apoia as duas mãos no balcão. Pela primeira vez, olha direto nos seus olhos.\n\n“O dízimo deste mês veio errado. Faltou um nome na lista, e não fui eu que escrevi.”',
  teste_proposto: null,
  sugestoes: [
    { rotulo: 'Investigação', acao: 'Peço para ver a lista do dízimo.' },
    { rotulo: 'Intimidação', acao: 'Digo que ela terá que explicar isso ao conselho.' },
    { rotulo: 'Sem teste', acao: 'Pergunto quem costumava recolher as listas.' },
  ],
};

const REPAIRED_SCENE = {
  narracao:
    'Ao ouvir o nome do corvo, Odila para de limpar o balcão. O silêncio na taverna fica espesso como fumaça.\n\nEla guarda o pano devagar, como quem esconde uma faca.',
  teste_proposto: { pericia: 'Intimidação', dificuldade: 'dificil' },
  sugestoes: [
    { rotulo: 'Persuasão', acao: 'Falo que não vim acusá-la de nada.' },
    { rotulo: 'Investigação', acao: 'Reparo se ela olha para a porta dos fundos.' },
  ],
};

function createGeminiMock() {
  const calls = { total: 0, connection: 0, turns: 0, repairs: 0, errors429: 0 };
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
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify(geminiResponse({ ok: true, mensagem: 'O Mestre está pronto para narrar.' })),
      });
      return;
    }

    const isRepair = userText.includes('# Correção obrigatória de formato');
    const actionMatch = userText.match(/# Ação do jogador\s*"""\s*([\s\S]*?)\s*"""/);
    const action = (actionMatch?.[1] ?? '').trim();

    if (isRepair) {
      calls.repairs += 1;
      await sleep(450);
      await route.fulfill({ status: 200, headers, body: JSON.stringify(geminiResponse(REPAIRED_SCENE)) });
      return;
    }

    if (action.toLowerCase().includes('cota') && calls.errors429 === 0) {
      calls.errors429 += 1;
      await sleep(300);
      await route.fulfill({
        status: 429,
        headers,
        body: JSON.stringify({ error: { message: 'Quota exceeded for quota metric. Please retry later.' } }),
      });
      return;
    }

    calls.turns += 1;
    if (action.toLowerCase().includes('corvo')) {
      await sleep(350);
      // JSON fora do contrato: faltam narração longa e sugestões. Deve disparar reparo.
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify(geminiResponse({ narracao: 'O corvo observa.' })),
      });
      return;
    }

    await sleep(calls.turns === 1 ? 1200 : 500);
    const payload = action.length > 0 && calls.turns === 1 ? FIRST_SCENE : FOLLOW_UP;
    await route.fulfill({ status: 200, headers, body: JSON.stringify(geminiResponse(payload)) });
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
          { finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(FOLLOW_UP) } },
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

  await page.getByRole('button', { name: 'Bruna', exact: true }).click();
  check((await page.locator('#character-name').inputValue()) === 'Bruna', 'chip de nome sugerido preenche o campo');
  await page.getByRole('button', { name: 'Continuar' }).click();
  check(await focusNoTexto(page, 'Como você se apresenta?'), 'foco vai para o título do passo 2');

  // Passo 2 — descrição
  check(
    (await creationProgress.getAttribute('aria-valuenow')) === '2' &&
      (await page.locator('[aria-current="step"]').innerText()).includes('Descrição'),
    'passo 2 (Descrição) marcado no progresso',
  );
  await page.locator('label.segmented-option', { hasText: 'Mulher' }).click();
  await page.getByRole('button', { name: 'Usar sugestão: Cansado do porto' }).click();
  check(
    (await page.locator('#character-appearance').inputValue()).startsWith('Olhos cinzentos'),
    'sugestão de aparência preenche o campo',
  );
  await page.getByRole('button', { name: 'Continuar' }).click();

  // Passo 3 — origem e história
  await page.getByRole('button', { name: 'Usar sugestão: Dívida no porto' }).click();
  const historiaValor = await page.locator('#character-origin').inputValue();
  check(
    historiaValor.startsWith('Bruna chegou ao Vale da Cinza') && !historiaValor.includes('{nome}'),
    'sugestão de história substitui {nome}',
  );
  await page.getByRole('button', { name: 'Continuar' }).click();

  // Passo 4 — companheiro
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
  await page.locator('#custom-class-text').fill('Uma ladina que vive nas sombras, usa arco e segue rastros');
  await page.getByRole('button', { name: 'Gerar classe' }).click();
  const classeGerada = page.getByRole('region', { name: 'Classe personalizada gerada' });
  check(await classeGerada.getByText('Olho da Trilha').isVisible(), 'classe personalizada gera nome próprio');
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
      reviewText.includes('Olhos cinzentos') &&
      reviewText.includes('Bruna chegou ao Vale da Cinza') &&
      reviewText.includes('Animal: Corvo') &&
      reviewText.includes('Guerreiro'),
    'revisão resume nome, gênero, aparência, história, companheiro e classe',
  );
  const atributosRevisao = await page
    .locator('.attribute-select')
    .evaluateAll((selects) => selects.map((select) => select.value));
  check(
    atributosRevisao.length === 6 && [...atributosRevisao].sort().join(',') === '10,12,13,14,15,8',
    'revisão distribui o array padrão completo',
  );
  const desktopPreview = page.getByRole('complementary', { name: 'Prévia da ficha' });
  check((await desktopPreview.innerText()).includes('Guerreiro · Nível 1'), 'prévia ao vivo atualiza a classe');
  check((await desktopPreview.innerText()).includes('Corvo'), 'prévia ao vivo exibe o companheiro');
  await scrollCreationTop(page);
  await settleFonts(page);
  await screenshot(page, '00c-desktop-criacao-revisao.png');

  await page.getByRole('button', { name: 'Usar Viajante (Batedor)' }).click();
  check(await page.getByRole('heading', { name: 'A Taberna do Corvo Torto' }).isVisible(), 'atalho Viajante inicia a aventura');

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
  check((await page.evaluate(() => localStorage.length)) === 0, 'nada é gravado em localStorage durante o teste');

  // 5. Trocar para OpenRouter e voltar limpa o formulário
  await dialog.locator('label.provider-card', { hasText: 'OpenRouter' }).click();
  check((await page.locator('#api-key').inputValue()) === '', 'trocar de provedor limpa a chave digitada');
  check((await page.locator('#model-select').inputValue()).startsWith('z-ai/'), 'trocar de provedor seleciona o modelo padrão do OpenRouter');
  await dialog.locator('label.provider-card', { hasText: 'Google Gemini' }).click();

  // 6. Chave válida: teste de conexão
  await page.locator('#api-key').fill('AIza-chave-ficticia-de-teste');
  await dialog.getByRole('button', { name: 'Testar conexão' }).click();
  await dialog.getByText(/Conexão validada em/).waitFor({ timeout: 10_000 });
  check(await dialog.getByText('“O Mestre está pronto para narrar.”').isVisible(), 'teste de conexão mostra mensagem em pt-BR');
  await screenshot(page, '03-desktop-config-testada.png');

  // 7. Salvar e enviar ação → estado de carregamento → resposta validada
  await dialog.getByRole('button', { name: 'Salvar e enviar ação' }).click();
  await dialog.waitFor({ state: 'detached' });
  await page.getByText('O Mestre está lendo a cena…').waitFor({ timeout: 5000 });
  check(await page.locator('.suggestions-skeleton .suggestion.is-skeleton').count() === 3, 'esqueleto de sugestões durante carregamento');
  check(await page.locator('.send-button').isDisabled(), 'envio desabilitado durante carregamento');
  await settleFonts(page);
  await screenshot(page, '04-desktop-carregando.png');

  await page.locator('.master-prose').getByText('Odila limpa o balcão com um pano que já foi branco').waitFor({ timeout: 15_000 });
  check(await page.locator('.player-action').first().isVisible(), 'ação do jogador registrada na crônica');
  check(await page.getByText('JSON validado').isVisible(), 'metadados exibem JSON validado');
  check(await page.locator('.master-meta').getByText('Google Gemini').isVisible(), 'metadados exibem provedor');
  check(await page.locator('.master-meta').getByText('gemini-3.8-flash', { exact: true }).isVisible(), 'metadados exibem modelo');
  check(await page.locator('.check-card').isVisible(), 'cartão de teste proposto visível');
  check(await page.locator('.check-card').getByText('Percepção', { exact: true }).isVisible(), 'perícia do teste proposto');
  check(await page.locator('.check-card').getByText('Dificuldade média').isVisible(), 'dificuldade traduzida');
  check(await page.locator('.check-card').getByText(/A rolagem entra na Fase 1B/).isVisible(), 'nota de que a rolagem entra na Fase 1B');
  check(await page.getByText('Sugestões do Mestre').isVisible(), 'sugestões atualizadas após resposta');
  check((await page.locator('.suggestions .suggestion').count()) === 3, 'três sugestões do Mestre');
  check(await page.locator('.setup-card').count() === 0, 'cartão de configuração some após configurar');
  check(await page.locator('.phase-checks li[data-done="true"]').count() === 3, 'checklist da Fase 1A completo');
  check((await page.evaluate(() => sessionStorage.length)) > 0, 'chave mantida apenas na sessão por padrão');
  check((await page.evaluate(() => localStorage.length)) === 0, 'chave não vai para localStorage sem marcar “lembrar”');
  await noHorizontalOverflow(page, 'desktop após turno');
  await settleFonts(page);
  await screenshot(page, '05-desktop-turno.png');

  // 8. Ação livre com resposta fora do contrato → reparo automático
  await page.locator('#action-input').fill('Pergunto a Odila sobre o corvo.');
  await page.locator('#action-input').press('Enter');
  await page.locator('.master-prose').getByText('Ao ouvir o nome do corvo, Odila para de limpar o balcão').waitFor({ timeout: 15_000 });
  check(gemini.calls.repairs === 1, 'JSON inválido disparou exatamente uma tentativa de reparo');
  check(await page.locator('.master-meta').last().getByText('Formato corrigido').isVisible(), 'metadado “Formato corrigido” exibido');
  check(await page.locator('.check-card').last().getByText('Dificuldade difícil').isVisible(), 'segundo teste proposto exibido');
  check(await page.locator('.turn').count() === 2, 'dois turnos na crônica');
  await settleFonts(page);
  await screenshot(page, '06-desktop-reparo.png');

  // 9. Erro 429 e nova tentativa
  await page.locator('#action-input').fill('Peço a lista de nomes, mesmo sem saber da cota.');
  await page.locator('.send-button').click();
  await page.locator('.turn-error[role="alert"]').waitFor({ timeout: 10_000 });
  check(await page.locator('.turn-error').getByText('O limite gratuito do Google Gemini foi atingido.').isVisible(), 'erro de cota exibido com mensagem amigável');
  check(await page.locator('.turn-error').getByRole('button', { name: 'Tentar novamente' }).isVisible(), 'botão de tentar novamente disponível');
  await settleFonts(page);
  await screenshot(page, '07-desktop-erro.png');
  await page.locator('.turn-error').getByRole('button', { name: 'Tentar novamente' }).click();
  await page.locator('.master-prose').getByText('Odila encosta o pano no ombro').waitFor({ timeout: 15_000 });
  check((await page.locator('.turn').count()) === 3, 'terceiro turno concluído após nova tentativa');
  check((await page.locator('.turn-error').count()) === 0, 'erro some após nova tentativa');
  check(await page.locator('.master-reply').last().getByText('JSON validado').isVisible(), 'resposta da nova tentativa validada');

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
  check((await page.locator('.turn').count()) === 4, 'quarto turno concluído via OpenRouter');
  check(await page.locator('.master-meta').last().getByText('via liquid/lfm-3-1.7b:free').isVisible(), 'metadados exibem o modelo roteado');
  check((await page.locator('.master-meta').last().getByText('Formato corrigido').count()) === 0, 'escada interna não é marcada como reparo de formato');
  await settleFonts(page);
  await screenshot(page, '08b-desktop-roteador.png');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });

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

  // 14. Sem erros de console/página
  check(pageErrors.length === 0, `sem erros de página (${pageErrors.join(' | ') || 'nenhum'})`);
  check(consoleErrors.length === 0, `sem erros inesperados de console (${consoleErrors.join(' | ') || 'nenhum'})`);

  await context.close();
}

try {
  await run();
} catch (error) {
  console.error('\nERRO NO TESTE E2E:', error);
  results.push({ condition: false, label: `execução interrompida: ${error instanceof Error ? error.message : String(error)}` });
} finally {
  if (browser) {
    await browser.close().catch(() => {});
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
  process.exitCode = 1;
}
