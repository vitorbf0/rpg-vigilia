# Vigília

**RPG narrativo solo, em português, com Mestre de IA e mundo autoral.**  
Dark fantasy inspirado em mecânicas de d20, com a sua própria chave gratuita de IA — sem cadastro, sem créditos, sem servidor da Vigília.

> **Versão 0.1.0 (app) — Fases 1A, 1A.1, 1B, 1B.2 e 1B.3 concluídas.**  
> Esta é uma página pública e instalável (PWA). A Fase 1A trouxe o **núcleo d20** (`d20-medio` v0.1.0 com RNG verificável), a criação de personagem, a ficha viva e as relações iniciais; a Fase 1A.1 (`D-023`) transformou a criação em um **wizard de 6 passos** com classe personalizada local e distribuição automática de atributos; a Fase 1B (`D-024` a `D-028`) fechou o **turno completo**: leitura → teste validado e rolado pelo Ruleset → narração do desfecho (1–2 chamadas), cartão de resultado, retry idempotente, modo econômico persistente, seletor de contexto e prompts v2. A Fase 1B.2 (`D-029`) trouxe a **rolagem interativa**: com teste proposto o turno pausa, você clica em **Rolar D20** e vê a revelação em 3 estágios (dado → modificador → veredito) antes de o Mestre narrar o desfecho; a Fase 1B.3 (`D-030`) acrescentou o **destaque narrativo local** na prosa do Mestre, com 6 categorias acessíveis e legenda recolhível. Ainda **não é um jogo completo**: a geração por IA opcional na criação é a próxima subfase, a **1B.1** (`Q-015`, `D-027`, `B-14`), os saves entram na **1C** e o fechamento da Fase 1 (0.2.0) na **1D**. Veja o plano em [`docs/ROADMAP.md`](docs/ROADMAP.md).

---

## O que já funciona (Fases 1A, 1A.1, 1B, 1B.2 e 1B.3)

- **Criação de personagem em wizard (6 passos)** antes da mesa: **1 Nome** (com nomes sugeridos), **2 Descrição** (gênero Homem/Mulher/Não informar; aparência opcional com contador e sugestões), **3 História** (opcional, até 600 caracteres, com sugestões que substituem `{nome}`), **4 Companheiro** (nenhum, pessoa ou animal; nome e descrição opcionais — narrativo, sem mecânica), **5 Classe** (4 cards — Guerreiro, Batedor, Conjurador e Sacerdote — pacotes mecânicos provisórios marcados `draft`, com **FORTE** e **FRACO**; ou **“Crie a sua”** para uma classe personalizada local a partir de uma descrição livre, com “Gerar de novo”; escolha de 4 perícias treinadas: 2 obrigatórias + 2 escolhas da classe) e **6 Revisão** (prévia dos campos, **distribuição automática** do array padrão 15, 14, 13, 12, 10, 8 com ajuste manual opcional e “Restaurar automática”; **prévia ao vivo** dos derivados). Barra de progresso e etapas com ARIA, foco no título ao avançar/voltar, validação acessível em pt-BR por passo e erro em `role="alert"` focado. Atalho **“Usar Viajante (Batedor)”** disponível já no passo 1. Sugestões locais são **placeholder** e só preenchem com clique explícito; a criação funciona sem IA e offline. A geração por IA na criação fica para a 1B.1 (`D-027`).
- **Classe personalizada local (`D-023`)**: o texto livre (3–200 caracteres) é mapeado por palavras-chave para um dos 4 pacotes `draft` (com fallback seguro), gerando nome próprio (4 variantes por pacote), descrição com a leitura do jogador e os pontos forte/fraco do pacote. A ficha deixa claro que é uma **classe personalizada · base {classe} (draft)**; mecânica própria só na Fase 3 (F3-04).
- **Ruleset determinístico (`d20-medio` v0.1.0)**: 6 atributos, 10 perícias canônicas, 4 dificuldades (CDs 10/13/16/19), proficiência (+2 níveis 1–4), modificadores, PV/Defesa/Iniciativa centralizados em fórmulas únicas, vantagem/desvantagem sem empilhamento, 20 natural = sucesso automático e 1 natural = falha automática. RNG injetável com `crypto.getRandomValues` e rejeição sem viés nas regras (nunca `Math.random`).
- **Adjudicação pelo Ruleset (`D-024`)**: o Mestre propõe no máximo um teste; o Ruleset normaliza perícia/dificuldade para IDs canônicos, calcula bônus, rola os dados com o RNG de produção, aplica efeitos **exatamente uma vez** (`adjudicarTeste`) e gera um **resumo mecânico determinístico** (`resumirTeste`). A IA nunca calcula, altera ou aplica regra.
- **Ficha viva**: o painel de ficha lê o personagem real em memória — nome, classe/nível, PV atual/máximo com barra, Defesa, Iniciativa, 6 atributos com modificadores, as 10 perícias (treinadas em destaque com bônus), equipamento, **Retrato e história** (aparência, origem/história e companheiro) e, quando houver, a nota/descrição da classe personalizada, além do botão “Criar outro personagem” (avisa que a crônica em memória será reiniciada).
- **Relações iniciais**: a aba Relações lista todos os NPCs do mundo com disposição inicial determinística (“Desconhecido”) e a nota “Ainda não há memória deste encontro.”; segredos dos NPCs nunca aparecem na interface.
- **Mesa de prova interativa** (preservada da Fase 0): abertura autoral em pt-BR (“A Taberna do Corvo Torto”, no mundo placeholder *Vale da Cinza* `0.2.2`), agora exibida **depois** da criação de personagem.
- **Mestre de IA via BYOK**: conecte sua própria chave gratuita do **Google Gemini** (via Google AI Studio, provedor principal) ou do **OpenRouter** (`:free`, alternativa). A chave fica só no seu navegador e vai direto ao provedor.
- **Turno v2 completo em 1–2 chamadas (`D-024`)**: a ação livre (ou uma sugestão clicável) dispara a **etapa 1 — leitura**, que só narra e pode propor um teste. Sem teste, o turno termina em **1 chamada**. Com teste, o turno **pausa** e aguarda o seu clique em **Rolar D20** (1B.2, `D-029`); o Ruleset resolve uma única vez no clique e, no modo normal, uma **etapa 2 — desfecho** narra a consequência com os fatos mecânicos exatos (2ª chamada, `maxOutputTokens` 4096 por etapa) — apenas depois da revelação do cartão. A crônica mostra a ação, a leitura, o cartão, o desfecho e os metadados da resposta (`JSON validado`, provedor/modelo, `via {modelo roteado}`, latência, chamadas lógicas e reparo por etapa).
- **Rolagem interativa (`D-029`, 1B.2)**: quando o Mestre propõe um teste, o cartão de proposta mostra perícia, dificuldade, CD e o botão acessível **“Rolar D20 de {perícia}, CD {cd}”** (“O Ruleset calcula e rola. O resultado é final.”). No clique, o Ruleset rola 1× e aplica efeitos 1×; o `RollCard` revela o resultado em **3 estágios** (dado ciclando → modificador/proficiência → veredito com ícone + texto), com botão **“Pular animação”**, teto de 2,6 s e `prefers-reduced-motion` sem atraso. O desfecho só é pedido ao fim da revelação; retry de desfecho nunca rerola. No **modo econômico**, o turno completa ao rolar (sem 2ª chamada). O compositor informa as 4 etapas: “O Mestre está lendo a cena”, “Aguardando sua rolagem”, “Resolvendo o teste” e “O Mestre está narrando o desfecho”.
- **Cartão de resultado (`RollCard`)**: exibe perícia, dificuldade, CD, dados (incluindo vantagem/desvantagem), modificador, proficiência, total, selo de sucesso/falha, crítico quando houver, resumo mecânico e a nota de modo econômico quando aplicável. Texto + ícone acompanham a cor; durante a revelação o cartão fica com `aria-busy` e recebe foco; o resultado é anunciado uma única vez em `aria-live` ao fim da revelação.
- **Destaque narrativo local (`D-030`, 1B.3)**: a prosa do Mestre (leitura e desfecho; nunca a abertura) destaca nomes canônicos do mundo/ficha em **6 categorias** — Jogador, Pessoa, Lugar, Item, Facção e Saber — com cores verificadas ≥ 7:1 sobre o fundo da crônica e sublinhado de estilo/espessura distinto (cor nunca é o único indicador). É 100% local e determinístico, não usa `dangerouslySetInnerHTML`, não interpreta marcação da IA e não persiste em turno/save; nomes desconhecidos não são destacados. Uma **legenda recolhível** (fechada por padrão) explica as categorias quando há prosa do Mestre.
- **Retry idempotente**: “Tentar novamente” aparece só no turno mais recente com erro. Falha na leitura refaz a leitura; falha no desfecho **reusa a mesma `ResolucaoTeste`**, sem rerolar dados nem reaplicar efeitos. Erros não retentáveis (chave/modelo/bloqueio/requisição inválida) orientam abrir as configurações.
- **Modo econômico (`D-025`, `Q-007`)**: preferência local não sensível em `vigilia.prefs.v1` (`localStorage`), desligada por padrão e alternável em **Configurações**. Congelada no início de cada turno: com teste, faz **1 chamada** (leitura + Ruleset + cartão + resumo mecânico + sugestões da leitura, sem desfecho). Fica fora de saves, exportações e `keyStore`.
- **Contexto e prompts v2 (`D-026`)**: `selecionarContexto` monta a cena com mundo, local, NPCs presentes (campo `npcsPresentes`), missão/estágio, lore relevante (máx. 3), histórico recente (6 entradas / 420 caracteres cada / 1400 no total) e resumo mecânico do Ruleset; segredos de NPC só entram com sobreposição mínima de 2 termos. Os prompts de leitura e desfecho não têm cena hardcoded, têm orçamento de 8000 caracteres no prompt do usuário e reparo específico por etapa (1 tentativa).
- **Resposta estruturada v2 e erros**: contratos `dmDecisionSchema` (leitura) e `dmOutcomeSchema` (desfecho) validados com Zod, normalização canônica de perícia/dificuldade e um reparo automático por etapa. Mensagens em pt-BR para chave inválida, cota (429, citando “2 requisições” por turno com teste e sugerindo modo econômico, aguardar ou trocar provedor/modelo), limite do provedor upstream no OpenRouter (429 próprio, sem acusar sua cota), resposta vazia por raciocínio (escada de novas tentativas no OpenRouter antes do erro), modelo inexistente, bloqueio de segurança, rede, timeout e JSON inválido — com dica, detalhes técnicos e sem nunca exibir a chave.
- **Configurações do Mestre**: troca de provedor, chave (mostrar/ocultar), presets de modelos ou ID personalizado, teste de conexão real (1 chamada, 20 s, sem reparo de JSON), **toggle do modo econômico**, “Lembrar neste dispositivo” (desmarcada por padrão) e “Remover chave”.
- **Chaves locais de desenvolvimento**: com um `.env.local` (fora do Git), `npm run dev` já inicia configurado, sem redigitar a chave a cada atualização. `build`, `preview`, testes e GitHub Pages nunca recebem essas chaves (detalhes abaixo e em [`docs/ROADMAP.md`](docs/ROADMAP.md) `D-019`).
- **Layout responsivo**: três colunas no desktop (aventura · crônica · ficha/relações); abaixo de 1180px, gavetas laterais com foco preso, Esc e restauração de foco. O wizard empilha em tablet e mobile, com a prévia da ficha ao lado no desktop. Barra superior com status da IA, selo “dev local” quando aplicável, botão de instalar e aviso offline.
- **PWA instalável**: manifest, ícones 192/512/maskable, service worker com pré-cache dos arquivos do app e funcionamento offline para leitura da crônica.
- **Privacidade em primeiro lugar**: nenhuma chave embutida no bundle, nenhum backend, `referrer` desativado, chave fora de saves/exports futuros.

## O que ainda é estático ou entra nas próximas subfases

| Item | Estado atual |
| --- | --- |
| Abertura, mundo, NPCs, lore, itens e sugestões iniciais | **Placeholder** (mundo `0.2.2`, aventura `0.2.0`), marcados na interface (“Conteúdo placeholder”, “Abertura autoral”); o cânone final é autoral e entra na Fase 2 |
| Classes base e habilidades | Pacotes mecânicos **provisórios (`draft`)** de nível 1, com pontos narrativos FORTE/FRACO; habilidades são apenas descritivas; classes completas e efeitos na Fase 3 |
| Classe personalizada e companheiro | **Narrativos** (`D-023`): a classe personalizada é mapeada para um pacote `draft` existente (mecânica própria na Fase 3/F3-04) e o companheiro é só um campo de história (sem criatura nem efeito; relações na Fase 2) |
| IA assistida na criação | **Próxima subfase — Fase 1B.1** (`Q-015`, `D-027`, `B-14`), depois da 1B.2/1B.3 e antes da 1C, com fallback local já existente; sugestões da criação continuam placeholder locais (`src/content/creationSuggestions.ts`) e só preenchem com clique explícito |
| Itens | Apenas narrativos até a Fase 3 (decisão `D-020`) |
| Relações | Mostram disposição inicial determinística; memória de NPC, mudanças de disposição e fatos conhecidos entram na Fase 2 |
| Saves, autosave, exportar/importar JSON, retomada de campanha | Contrato `campaignSaveSchema` definido; **gravação entra na Fase 1C**. Recarregar a página volta à criação de personagem |
| Histórico do Mestre e ficha | Só na memória da aba; persistência na Fase 1C |
| Combate, progressão, missões com efeitos | Planejados para as Fases 2–3; os contratos e o Ruleset já existem em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) |
| Validação ao vivo dos provedores | **Parcial** — em 2026-12-23, na origem publicada: presets do Gemini funcionais (`gemini-3.5-flash-lite` conexão+turno; `gemini-3.6-flash` turno + conexão; `gemini-3.8-flash` uso bem-sucedido após 503 transitório); no OpenRouter, turnos v1 validados (roteador via modelo de raciocínio, 31,3 s; personalizado, 19,0 s), erros reais de chave/modelo e 429 upstream do Gemma classificado. Faltam uma conexão com sucesso do OpenRouter, retestes do GLM/Gemma, os itens 10/11/14 e a **validação ao vivo do turno v2 com rolagem interativa/revelação, do modo econômico e do destaque narrativo/legenda (1B.2/1B.3)** — Portão V obrigatório antes da 1D e da divulgação pública (veja abaixo e [`docs/PROVEDORES.md`](docs/PROVEDORES.md) §4.1) |

---

## Rodando localmente

Requisitos: **Node.js ≥ 22.12** (recomendado Node 24 LTS) e npm.

```bash
npm install
npm run dev        # servidor de desenvolvimento em http://localhost:5173
npm run build      # typecheck + build de produção em dist/
npm run preview    # serve o build em http://localhost:4173
```

Não há `.env` obrigatório. O único parâmetro de build é `VITE_BASE_PATH` (veja [Deploy](#deploy-no-github-pages)); **nunca** coloque chaves de API em variáveis `VITE_*` — tudo que começa com `VITE_` vai para o bundle público.

### Chaves locais só para desenvolvimento (opcional)

Para não redigitar a chave a cada atualização em `npm run dev`, crie um `.env.local` na raiz (já ignorado pelo Git):

```dotenv
VIGILIA_DEV_GEMINI_KEY=sua-chave-gratuita-do-gemini
VIGILIA_DEV_OPENROUTER_KEY=sua-chave-gratuita-do-openrouter
```

- Os nomes **não** têm prefixo `VITE_`. O `vite.config.ts` injeta essas chaves apenas em `serve` + `development` e fora de `VITEST`; `npm run build`, `npm run preview`, testes e GitHub Pages recebem `null`.
- Em dev, sem configuração salva, a mesa inicia com Gemini + modelo padrão (ou OpenRouter se só houver chave dele), **sem gravar no `localStorage`/`sessionStorage`**; uma configuração salva tem prioridade. Ao trocar de provedor nas configurações, a chave dev correspondente é preenchida no formulário; a barra superior mostra “dev local”. Se o campo tiver outra chave, as configurações oferecem **“Usar chave de desenvolvimento”** (a troca só ocorre nesse clique).
- **Depois de criar/editar o arquivo, reinicie `npm run dev`** — o Vite lê o `.env.local` só na inicialização. Para conferir sem expor valores, rode `npm run dev:check-keys` (imprime apenas presença/ausência de cada variável). Para remover no futuro: apague as linhas ou o arquivo e reinicie o servidor.
- `.env.example` lista só os nomes, sem valores. **Nunca versione `.env.local`** nem use chaves com faturamento habilitado. Se uma chave for exposta (inclusive colada em conversa), revogue-a no provedor, crie outra e coloque-a você mesmo no arquivo.

### Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Desenvolvimento com HMR (aceita as chaves `VIGILIA_DEV_*` do `.env.local`) |
| `npm run typecheck` | `tsc --noEmit` (TypeScript estrito, `noUncheckedIndexedAccess`) |
| `npm test` | Vitest: conteúdo, regras/RNG, personagem, adjudicação/contexto, destaque narrativo, IA v2, armazenamento de chave, erros, preferências e integração da UI (jsdom) |
| `npm run build` | Typecheck + build Vite + geração do service worker (PWA) |
| `npm run preview` | Serve `dist/` localmente |
| `npm run test:e2e` | Teste de fumaça em navegador real (Playwright + Edge/Chrome) contra `vite preview` |
| `npm run icons` | Regera favicon e ícones PWA a partir de `scripts/generate-icons.mjs` |
| `npm run dev:check-keys` | Diagnóstico das chaves dev: existência de `.env.local` e presença das variáveis (nunca imprime valores) |

### Testes

- **Unitários e de integração (`npm test`)** — **211 testes em 23 arquivos**: validação dos schemas de conteúdo/save (incluindo `forte`/`fraco` das classes, `npcsPresentes` e o mundo `0.2.2`), sugestões locais da criação (`creationSuggestions`), extração e reparo de JSON, adaptadores Gemini/OpenRouter com `fetch` simulado (incluindo orçamento/raciocínio, a escada de exaustão do roteador e os dois tipos de 429 do OpenRouter), `keyStore` (incluindo as chaves dev), `SettingsPanel` (incluindo o toggle do modo econômico), schemas v2 (`dmDecisionSchema`/`dmOutcomeSchema`, normalização de perícia/dificuldade), prompts v2 (incluindo a regra 8 de nomes canônicos) e reparo por etapa, papel do narrador, erros, regras `d20-medio` (catalog, RNG com rejeição/limites, derivados, testes, vantagens/desvantagens, críticos, efeitos, resumo ampliado e `prepararTeste` sem RNG), adjudicação (`prepararAdjudicacao`, `adjudicarTeste`/`resumirTeste`, `aplicarEfeitos` uma única vez, RNG estrito), destaque narrativo (`destaqueNarrativo`, 8 testes: léxico do mundo/ficha/expansões, aliases conservadores, acentos/caixa, fronteira de palavra, prioridade das 6 categorias, nomes desconhecidos e abertura sem destaque), seletor de contexto (orçamento, segredo escopado, histórico, lore), preferências (`prefs`), orquestrador v2 (`turn`, pausa em `pendente-rolagem` sem consumir RNG, `resolverRolagem` síncrono/recusa turno já resolvido, 1–2 chamadas, reparo por etapa, 429 na etapa 2 + retry sem rerolar/reaplicar, modo econômico completando ao rolar), `character` (19 testes: validação dos novos campos, fórmulas, Viajante, distribuição automática determinística, classe personalizada local e limites), ficha viva (`SheetPanel`, incluindo “Retrato e história” e classe personalizada), criação em wizard (`CharacterCreation`, 9 testes dos 6 passos, validação/foco/ARIA, sugestões, companheiro, classe personalizada e distribuição/ajuste manual), crônica/destaque (`Chronicle`, 5 testes de renderização de entidades e legenda), `RollCard` (10 testes de proposta, revelação em 3 estágios, “Pular animação”, timers/teto, reduced motion e `aria-busy`) e fluxo completo do `App` (15 testes: criação em 6 passos → mesa → ficha → relações; turno sem/com teste com pausa, clique, revelação e desfecho; clique duplo; retry sem rerolar; modo econômico; destaque; 429; `aria-live` único; teste de conexão; lembrar/remover chave).
- **Fumaça em navegador real (`npm run test:e2e`)** — sobe o build de produção e abre o **Microsoft Edge** (ou Chrome/Chromium) via `playwright-core`. Cobre desktop 1440×900 e mobile 390×844: wizard de criação (passo 1 com progresso e `aria-current="step"`, validação, chips de nome, descrição com sugestão e gênero, história com `{nome}` substituído, companheiro, 4 classes com FORTE/FRACO/`draft`, classe personalizada com “Gerar de novo”, revisão com distribuição automática e prévia ao vivo), atalho Viajante, criação manual completa no mobile, ficha viva, relações iniciais, turno sem teste (1 chamada, 0 rolagens), turno com teste (leitura → pausa/proposta → clique em “Rolar D20” → revelação em 3 estágios → desfecho, rolagem única), “Pular animação”, foco/`aria-busy`/anúncio único do resultado, reparo por etapa, 429 na etapa 2 + retry sem rerrolar (1 HTTP adicional), **modo econômico** (1 chamada com teste, completa ao rolar, cartão + resumo, preferência persistida), `prefers-reduced-motion` sem atraso, **destaque narrativo** nas 6 categorias com `data-categoria` e legenda recolhível com 6 itens, roteador OpenRouter com orçamento ampliado, teste de conexão, limite de armazenamento, gavetas, foco, manifest, ícones e service worker. Roteiros de rede **interceptam** o Google Gemini e o OpenRouter (por etapa) e o RNG de rolagem é fixado por script determinístico; nenhuma chave real é usada. São **244 verificações** e **28 screenshots** salvos em `artifacts/e2e/` (ignorado pelo Git).

```bash
npm run build && npm run test:e2e
# Navegador em local padrão? O script procura Edge/Chrome. Para apontar outro:
# PowerShell: $env:E2E_BROWSER_PATH = 'C:\caminho\para\chrome.exe'; npm run test:e2e
# Contra um site já publicado: $env:E2E_BASE_URL = 'https://usuario.github.io/rpg-ia/'; npm run test:e2e
```

> O teste E2E **simula** o provedor. Ele valida o app, não o CORS, a cota nem a latência reais do Gemini/OpenRouter. Essa validação é manual, com a sua chave — veja a seção seguinte.

---

## Configurando o Mestre de IA (grátis, com sua chave)

1. **Obtenha uma chave gratuita** no provedor escolhido:
   - **Google Gemini (principal):** crie em <https://aistudio.google.com/app/apikey>, de preferência em um projeto **sem faturamento**. A chave costuma começar com `AIza`.
   - **OpenRouter (alternativa):** crie em <https://openrouter.ai/settings/keys>. A chave começa com `sk-or-`. Os modelos usados têm sufixo `:free`.
2. Na Vigília, clique em **Configurar Mestre** (barra superior) ou **Configurar chave gratuita**.
3. Escolha o provedor, cole a chave, escolha um modelo (ou “Outro modelo (digitar ID)…”) e clique em **Testar conexão**. Isso envia uma mensagem mínima em pt-BR e exige de volta um JSON `{"ok":true,"mensagem":"…"}` — consome **1 requisição lógica** da sua cota (no OpenRouter, pode haver repetições internas sem o campo recusado ou diante de exaustão de raciocínio; o teto é de 6 HTTP por chamada lógica).
4. Clique em **Salvar e usar**. Se você clicou numa sugestão antes de configurar, o botão vira **Salvar e enviar ação** e a ação é enviada automaticamente.

### Onde a chave fica guardada

| Opção | Armazenamento | Some quando |
| --- | --- | --- |
| **Desmarcada (padrão)** | `sessionStorage` (`vigilia.ai.session.v1`) | A aba é fechada |
| **“Lembrar neste dispositivo”** | `localStorage` (`vigilia.ai.local.v1`) | Você clica em “Remover chave” ou limpa os dados do site |
| **Chave dev (só `npm run dev`)** | `.env.local` (fora do Git), injetada no servidor local; **não é gravada no storage** | Ao parar o servidor ou remover a linha do `.env.local` |

A chave **nunca** é incluída em exports de partida (contrato das próximas fases), nem enviada a qualquer servidor além do provedor escolhido. As preferências locais (`vigilia.prefs.v1`, como o modo econômico) são um armazenamento separado e não sensível, fora do save, das exportações e do `keyStore`. O código inteiro roda no seu navegador; não existe backend da Vigília. Ainda assim, o texto das suas ações e o contexto do mundo são enviados ao provedor de IA para gerar a resposta — vale conhecer as políticas de dados de cada provedor (o OpenRouter, por exemplo, tem regras próprias de privacidade para modelos `:free`).

### Verificação ao vivo — o que os testes automáticos não cobrem

Os testes automatizados usam rede interceptada. Evidência ao vivo **parcial** do mantenedor: em 2026-12-22, 2 turnos v1 validados no OpenRouter (33,1 s com `Formato corrigido`; 14,3 s sem reparo); em **2026-12-23, na origem publicada**, os presets do Gemini ficaram funcionais (`gemini-3.5-flash-lite` conexão+turno; `gemini-3.6-flash` turno + conexão confirmada; `gemini-3.8-flash` uso bem-sucedido após 503 transitório) e o OpenRouter validou turnos v1 (roteador via modelo de raciocínio sorteado, 31,3 s; personalizado, 19,0 s), além de erros reais de chave/modelo e 429 upstream do Gemma classificado corretamente. **O Portão V continua pendente**: faltam uma conexão com sucesso do OpenRouter (GLM tomou 429 na conexão e Gemma estava limitado pelo provedor — reagendados), a classificação do 429 do GLM, os itens 10/11/14 do checklist e a **validação ao vivo do turno v2 com rolagem interativa/revelação, do modo econômico e do destaque narrativo/legenda (1B.2/1B.3)** com as suas chaves. Antes de divulgar o link publicamente, faça a verificação completa e, se possível, de uma rede diferente (Wi-Fi e 4G). Detalhe datado em [`docs/PROVEDORES.md`](docs/PROVEDORES.md) §4.1:

| Verificação | Gemini | OpenRouter |
| --- | --- | --- |
| “Testar conexão” retorna sucesso | [x] | [ ] |
| CORS funciona no domínio publicado (ex.: `https://usuario.github.io/rpg-ia/`) | [x] | [x] |
| Turno real retorna JSON validado, narração em pt-BR e coerência com a cena | [x] | [x] |
| Latência aceitável em modelo gratuito (anote o valor do metadado) | [x] | [x] |
| Cota gratuita: quantas requisições antes do 429? A mensagem de erro ficou clara? | [ ] | [ ] |
| “Lembrar neste dispositivo” e “Remover chave” funcionam no navegador real | [x] | [x] |
| Instalação como PWA funciona no seu navegador/dispositivo | [x] | [x] |
| Turno v2 na origem publicada: leitura → pausa/proposta → “Rolar D20” → revelação em 3 estágios → desfecho (2 chamadas), `RollCard`, `JSON validado` e retry de desfecho sem rerolar | [ ] | [ ] |
| Modo econômico: 1 chamada com teste, completa ao rolar, cartão + resumo e preferência persistida | [ ] | [ ] |
| 1B.2: “Pular animação”, `prefers-reduced-motion` sem atraso, foco/`aria-busy` e anúncio único do resultado | [ ] | [ ] |
| 1B.3: destaques na prosa do Mestre nas 6 categorias (sem marcar abertura/termos desconhecidos) e legenda recolhível | [ ] | [ ] |

Checklist detalhado, resultados datados, solução de problemas e como atualizar presets: [`docs/PROVEDORES.md`](docs/PROVEDORES.md).

**Sobre CORS:** os dois provedores são feitos para chamadas de navegador com chave do usuário; ainda assim, CORS é uma propriedade do provedor e da origem, não algo que o frontend possa garantir. Se um deles bloquear a origem publicada, a Vigília mostra “Não foi possível alcançar o provedor” com dica sobre VPN/extensões; troque para o outro provedor e registre o ocorrido.

### Cotas, custos e limites

- A Vigília **não cobra nada** e não intermedia tokens: você usa a cota gratuita da sua própria conta.
- Camadas gratuitas mudam com frequência e variam por modelo, país e conta. Podem ser bem baixas (poucas requisições por minuto/dia). No OpenRouter, um 429 pode ser da sua cota ou do provedor upstream do modelo; a Vigília diferencia os dois casos e sugere aguardar ou trocar provedor/modelo.
- Na 1B, cada turno gasta **1 chamada lógica** sem teste, **2** com teste no modo normal (leitura + desfecho) ou **1** com teste no **modo econômico**; cada etapa pode pedir **+1 reparo** se o JSON vier fora do contrato (pior caso 4 chamadas lógicas em um turno normal). A pausa para o clique em “Rolar D20” e a revelação em 3 estágios são só de interface (timers locais, PRNG cosmético isolado) e **não adicionam chamadas**; o destaque narrativo é 100% local. A mensagem de 429 cita “2 requisições” e sugere ativar o modo econômico, aguardar ou trocar provedor/modelo. O OpenRouter pode repetir internamente a mesma etapa sem `response_format` ou sem o controle de raciocínio se o modelo `:free` recusar um desses campos (até uma repetição por campo) e usa a escada D-021 diante de exaustão de raciocínio (teto de 6 HTTP por chamada lógica).
- Os presets atuais (Gemini 3.8 Flash, Gemini 3.5 Flash-Lite, Gemini 3.6 Flash; GLM 5.3 free, `openrouter/free`, Gemma 4 31B free) ficam centralizados em [`src/ai/providers/catalog.ts`](src/ai/providers/catalog.ts). Se um modelo for descontinuado, escolha “Outro modelo” ou atualize o catálogo.

---

## Deploy no GitHub Pages

O workflow [`deploy.yml`](.github/workflows/deploy.yml) roda a cada push em `main` (ou manualmente em **Actions → Deploy no GitHub Pages → Run workflow**):

1. Crie um repositório e envie o projeto (`git init`, commit, `git branch -M main`, `git remote add origin …`, `git push -u origin main`).
2. No GitHub, abra **Settings → Pages → Build and deployment** e escolha **Source: GitHub Actions**.
3. O workflow roda `npm ci`, `npm test`, calcula o caminho base (`/<repositorio>/` para sites de projeto, `/` para `<usuario>.github.io`), executa `npm run build` com `VITE_BASE_PATH` e publica `dist/` com `actions/deploy-pages`. As chaves de `.env.local` não existem no runner e nunca entram no build.
4. Acesse `https://<usuario>.github.io/<repositorio>/`.

Para simular o build de um site de projeto localmente:

```powershell
$env:VITE_BASE_PATH = '/rpg-ia/'; npm run build; npm run preview
# abra http://localhost:4173/rpg-ia/
```

Detalhes: o service worker e o manifest usam o caminho base; os ícones e o favicon são referenciados com `%BASE_URL%`; `public/.nojekyll` evita o processamento Jekyll. Em domínio próprio, configure o `CNAME` apenas se for usar um domínio próprio na aba Pages.

---

## Estrutura do projeto

```text
.
├─ .github/workflows/deploy.yml    # CI + deploy no GitHub Pages
├─ AGENTS.md                       # guia curto para agentes de IA
├─ docs/
│  ├─ ROADMAP.md                   # plano canônico: fases, decisões, portões, riscos, backlog
│  ├─ ARQUITETURA.md               # camadas, modelo de conteúdo, contratos v2 e fluxos
│  └─ PROVEDORES.md                # chaves grátis, verificação ao vivo, troubleshooting
├─ public/                         # favicon, ícones PWA, .nojekyll
├─ scripts/
│  ├─ generate-icons.mjs           # gera ícones com sharp
│  ├─ check-dev-keys.mjs           # diagnóstico das chaves dev (sem valores)
│  └─ e2e-smoke.mjs                # teste de fumaça em navegador real (Playwright)
├─ src/
│  ├─ ai/                          # contratos v2, prompts/contexto de prompt, adaptadores, cliente por etapa, narrador, keyStore/devKeys, erros
│  ├─ app/                         # orquestrador de turno (turn.ts), preferências locais (prefs.ts), tipos do turno
│  ├─ components/                  # CharacterCreation, TopBar, AdventureRail, Chronicle (Prose/EntityLegend), RollCard (proposta/revelação), ComposerDock, SheetPanel, SettingsPanel…
│  ├─ content/                     # schemas Zod de Mundo/Aventura/Expansão, mundo placeholder (0.2.2) e sugestões locais da criação
│  ├─ game/                        # rules/ (Ruleset d20 médio), character.ts, campaign.ts, adjudicacao.ts, contexto.ts, destaqueNarrativo.ts, schema.ts, fixtures
│  ├─ hooks/                       # diálogo (foco/Esc/scroll), media query, instalação PWA
│  ├─ lib/                         # formatação de latência e tons de perícia
│  ├─ styles/                      # tokens, base, shell, crônica, criação, configurações
│  ├─ App.tsx                      # orquestração criação → mesa → fluxo do turno, rolagem e revelação
│  └─ main.tsx                     # entrada + fontes (Cormorant Garamond, Alegreya Sans)
├─ index.html
├─ vite.config.ts                  # Vite + PWA (manifest/service worker) + chaves dev-only
└─ vitest.config.ts
```

### Contratos em uma olhada

- **Conteúdo** (`src/content/schema.ts`, `src/content/creationSuggestions.ts`): `WorldPack` (manifesto, lore, locais com `npcsPresentes[]`, NPCs com segredo, facções, itens narrativos, classes base com pacote mecânico provisório `draft` e pontos narrativos `forte`/`fraco`) → `AdventureModule` (premissa, abertura autoral, sugestões iniciais, missões com estágios `flag:<slug>`, encontros) → `ExpansionManifest` (aditiva) → `WorldBundle`. IDs são slugs estáveis; versões são semver; todo conteúdo tem status `placeholder | draft | ready`; o mundo placeholder está em `0.2.2` (com `odila-varga` nos `npcsPresentes` da taberna) e a aventura em `0.2.0`. As sugestões locais da criação (nomes, aparências, histórias, companheiro, exemplos de classe) são placeholder e não dependem de IA.
- **Regras** (`src/game/rules/`, `src/game/adjudicacao.ts`, `src/game/contexto.ts`, `src/game/destaqueNarrativo.ts`): `d20-medio` v0.1.0 com `derivar(ficha)`, `prepararTeste(pedido, ficha, opcoes)` (preparo sem RNG: modificador, proficiência, bônus, CD, modo e vantagem/desvantagem), `resolverTeste(pedido, ficha, opcoes)`, `aplicarEfeitos(estado, efeitos)` e `resumirParaIA(estado)`, RNG criptográfico injetável e catálogo único de atributos, perícias e CDs. A 1B acrescentou `normalizarPericiaId`/`normalizarDificuldadeId`, `adjudicarTeste`/`resumirTeste` (aplica efeitos exatamente uma vez; a IA nunca calcula nem aplica regra) e `selecionarContexto` (mundo/local/NPCs presentes/missão/lore/histórico com orçamentos explícitos e segredo escopado). A 1B.2 acrescentou `prepararAdjudicacao` (proposta de rolagem sem RNG). A 1B.3 acrescentou `criarLexicoDestaque`/`destacarNarracao` (destaque local e determinístico da prosa do Mestre em 6 categorias, a partir do `WorldBundle` + jogador/companheiro; nunca altera turno ou save).
- **Personagem e campanha** (`src/game/character.ts`, `src/game/campaign.ts`): `CharacterSheet` (identidade, gênero, aparência ≤ 250, origem/história 2–600, companheiro narrativo ou nenhum, snapshot de classe — com `personalizada`/`descricao` —, nível, atributos, 4 perícias treinadas, PV, Defesa, Iniciativa, condições, recursos, inventário), fórmulas `calcularPvMaximo`/`calcularDefesa`, `validarRascunho`/`criarFicha`, `rascunhoViajante`, `distribuirAtributosAutomaticamente`, `validarTextoClassePersonalizada`, `gerarClassePersonalizada` e `criarEstadoInicial` (local inicial, missões no primeiro estágio, relações `desconhecido` para todos os NPCs). Tudo vive em memória até a 1C.
- **Save** (`src/game/schema.ts`): `campaignSaveSchema` v1 guarda `ruleset { id, versao }`, um **snapshot do conteúdo textual** (mundo, aventura e expansões), `estado` (`localAtualId`, `flags`, `personagem`, `missoes`, `relacoes`) e a transcrição. Partidas existentes continuarão legíveis mesmo quando o catálogo autoral mudar; novas campanhas usam o conteúdo mais recente. A chave de IA e as preferências locais (`vigilia.prefs.v1`) não fazem parte do save.
- **Turno do Mestre v2** (`src/ai/schema.ts`, `src/app/turn.ts`): a **etapa de leitura** devolve `{ narracao, teste_proposto, sugestoes }` (no máximo um teste, ou `null`); sem teste, o turno encerra na leitura (1 chamada). Se houver teste, o turno **pausa em `pendente-rolagem`** sem consumir RNG; o clique em “Rolar D20” chama `resolverRolagem` (síncrono, rola 1×, aplica efeitos 1×) e leva a `pendente-desfecho` (modo normal) ou `completa` (modo econômico). Só ao fim da revelação cosmética do `RollCard` a **etapa de desfecho** devolve `{ narracao, sugestoes }` com os fatos mecânicos já decididos. O Mestre **não** altera ficha, PV, inventário, missões ou relações. Retry de desfecho reusa a mesma `ResolucaoTeste` sem rerolar nem repetir a revelação; turno já resolvido/fase inválida é recusado por `resolverRolagem`.
- **IA** (`src/ai/`): contrato `AIProviderAdapter` com `generateJson`; Gemini usa `responseMimeType: application/json`; OpenRouter usa `response_format: { type: "json_object" }`, orçamento de 4096 tokens por etapa (2048 no teste), teto de raciocínio de ~20% (roteador: 8192 com `effort minimal`) e nova tentativa sem o campo recusado (`response_format` ou `reasoning`) ou pela escada D-021 (até 6 HTTP por chamada lógica). Extração tolerante a cercas markdown, validação Zod e **um** reparo automático **por etapa**, com prompt de reparo específico. Erros nunca expõem a chave e a dica de 429 cita as 2 requisições por turno com teste.

Mais detalhes de arquitetura e contratos: [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md). Plano das fases, decisões, portões e backlog: [`docs/ROADMAP.md`](docs/ROADMAP.md).

---

## Roadmap

O plano completo — estado das Fases 1A, 1A.1, 1B, 1B.2 e 1B.3, Portão V (validação ao vivo), Fase 1 em subfases, decisões registradas e abertas, riscos, backlog e critérios de saída — é mantido em [`docs/ROADMAP.md`](docs/ROADMAP.md), a fonte de verdade para as próximas fases.

Resumo: **Fase 0** concluída (0.1.0) → **Portão V** (parcial em 2026-12-23: Gemini funcional na origem publicada; OpenRouter com turnos v1 validados e pendências de conexão/GLM/Gemma, itens 10/11/14 e validação ao vivo do turno v2 com rolagem interativa/revelação, modo econômico e destaque/legenda — obrigatório antes da 1D e do lançamento) → **1A** núcleo d20 e personagem (**concluída**) → **1A.1** wizard de criação (`D-023`, **concluída**) → **1B** adjudicação e turno completo (`D-024` a `D-028`, **concluída**) → **1B.2** rolagem interativa com pausa, botão D20 e revelação em 3 estágios (`D-029`, **concluída**) → **1B.3** destaque narrativo local com 6 categorias e legenda (`D-030`, **concluída**) → **1B.1** IA assistida opcional na criação (`Q-015`/`D-027`/`B-14`) → **1C** persistência e retomada → **1D** consolidação (0.2.0) → **Fase 2** conteúdo autoral e mundo vivo (0.3.0) → **Fase 3** combate, classes e progressão (0.4.0) → **Fase 4** polimento e lançamento (1.0.0) → **Pós-MVP**.

## Decisões e limites desta fase

- **Sem multiplayer, contas, nuvem, marketplace ou paywall.** Um jogador, um navegador, sua chave.
- **Sem dependência de D&D 5e/SRD.** O sistema é um d20 médio próprio (seis atributos, perícias, proficiência, dificuldades, vantagem/desvantagem, PV/Defesa/Iniciativa, condições, descanso, XP e classes), inspirado no gênero e não afiliado à Wizards of the Coast.
- **Mundo autoral, IA narra, Ruleset decide.** O conteúdo atual é placeholder (mundo `0.2.2`, aventura `0.2.0`) e as classes têm pacotes provisórios `draft`; nada disso é cânone final. A IA não inventa cânone, não calcula regras e não altera estado.
- **Classe personalizada e companheiro são narrativos** (`D-023`): a classe personalizada mapeia para um pacote `draft` existente (mecânica própria só na Fase 3/F3-04) e o companheiro é um campo de história sem efeito mecânico. A geração por IA na criação foi adiada para a 1B.1 (`D-027`) e a criação continua funcionando sem IA.
- **Modo econômico é preferência local** (`D-025`, `Q-007`): padrão desligado, congelado por turno, fora de saves/exportações.
- **Itens narrativos até a Fase 3** (`D-020`); efeitos mecânicos de itens entram com o inventário/equipamento na Fase 3.
- **Marca e arte originais.** O emblema é uma chama dentro de um arco de guarita; a paleta usa obsidiana, pergaminho, latão, azul-aço, brasa, sálvia e (desde a 1B.3) violeta para facções. Fontes: Cormorant Garamond (display) e Alegreya Sans (interface), empacotadas via Fontsource.
- **Destaque narrativo é só apresentação** (`D-030`): o realce é local/determinístico, usa React sem `dangerouslySetInnerHTML`, não interpreta marcação da IA, não persiste em turno ou save e não altera regras — a IA só é instruída (regra 8) a usar os nomes canônicos do contexto.
- **Acessibilidade.** Diálogos com `role="dialog"`, foco preso e restaurado, fechamento com Esc, rótulos ARIA, regiões `aria-live`, foco visível, respeito a `prefers-reduced-motion` (inclusive revelação da rolagem e animações do destaque sem atraso), alvos de toque confortáveis e contraste revisado (paleta de destaque verificada ≥ 7:1 com reforço não cromático).
- **Navegadores.** Builds modernos (ES2022): Chrome/Edge, Firefox e Safari atuais, desktop e móvel.

## Próximos passos

O plano detalhado (escopo, “fora de escopo”, contratos afetados, testes e portões de saída) está em [`docs/ROADMAP.md`](docs/ROADMAP.md). Em resumo:

1. **Portão V — validação ao vivo (pendente):** concluir o checklist com chaves reais na origem publicada — falta uma conexão com sucesso do OpenRouter, os retestes do GLM (após o 429) e do Gemma (após o limite upstream), os itens 10/11/14 e a validação ao vivo do **turno v2 com rolagem interativa/revelação** (pausa, botão “Rolar D20”, 3 estágios, “Pular animação”, reduced motion, retry de desfecho sem rerolar), do **modo econômico** (1 chamada, completa ao rolar, preferência persistida) e do **destaque narrativo/legenda** (1B.2/1B.3) — registrando os resultados em [`docs/PROVEDORES.md`](docs/PROVEDORES.md). Obrigatório antes da 1D e de qualquer divulgação pública.
2. **Fase 1B.1 — IA assistida na criação (`Q-015`, `D-027`, `B-14`):** geração opcional por IA na criação (nomes, aparência, história, companheiro, classe personalizada), com fallback local já existente e sem bloquear a criação sem chave.
3. **Fase 1C — Persistência e retomada:** save local com snapshot do conteúdo, autosave, Continuar/Nova campanha, exportar/importar JSON sem a chave e migrações.
4. **Fase 1D — Consolidação (0.2.0):** E2E do loop completo, revisão de acessibilidade e desempenho, documentação e Portão V aprovado.
5. **Fase 2 — Conteúdo autoral e mundo vivo:** texto canônico do *Vale da Cinza* e do primeiro arco de *O Dízimo de Cinza*, missões, relações, condições/recursos/descanso e consequências mecânicas.
6. **Fase 3 — Combate, classes e progressão:** criaturas, combate simplificado, 4 classes completas, compositor restrito, XP/níveis e itens com efeito.

---

Projeto pessoal em desenvolvimento. Antes de publicar como open source, defina uma licença.
