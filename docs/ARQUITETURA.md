# Arquitetura e contratos — Vigília

Documento de referência das Fases 1A e 1A.1. Descreve o que já está codificado, o que é apenas fronteira para as próximas fases e por que as decisões foram tomadas assim. O planejamento das próximas fases — escopo, decisões, portões, riscos e backlog — vive em [`ROADMAP.md`](ROADMAP.md), que é a fonte de verdade para “o que fazer e em que ordem”; este arquivo descreve “como está construído e quais são as fronteiras técnicas”.

## 1. Princípios

1. **Um jogador, um navegador.** Sem contas, nuvem, multiplayer, marketplace ou créditos. O site é estático (GitHub Pages) e não tem backend.
2. **BYOK (Bring Your Own Key).** A IA é gratuita para o jogador porque ele usa a própria chave das camadas gratuitas do Google AI Studio (Gemini) ou do OpenRouter (`:free`). Nenhuma chave é embutida no bundle de produção. Chaves locais de desenvolvimento (D-019) só existem no servidor de desenvolvimento.
3. **O mundo é autoral; a IA não cria cânone.** A IA narra dentro do contexto fornecido, dá voz aos NPCs e propõe testes. Ela não cria locais, missões ou itens permanentes e não altera estado mecânico.
4. **O motor de regras é dono da mecânica.** A IA devolve intenção narrativa e um pedido de teste; quem calcula modificadores, rola dados, aplica efeitos e resume o estado para o prompt é o `Ruleset`.
5. **Saves são snapshots.** Uma partida guarda o texto do conteúdo vigente no início da campanha + `ruleset { id, versao }`. Atualizações autorais futuras não quebram partidas antigas; novas campanhas usam o conteúdo mais recente.
6. **Falhas são explícitas.** Nada de fingir sucesso: JSON inválido, cota, CORS ou chave recusada aparecem com mensagem clara, detalhe técnico e próxima ação.

## 2. Camadas do código

```text
src/
├─ content/   → contratos e dados do mundo (Zod)             [sem dependência de UI/IA]
├─ game/      → regras (rules/), personagem, campanha e contratos de save [sem dependência de UI/IA]
├─ ai/        → contrato do turno, prompts, adaptadores, cliente, keyStore/devKeys, erros
├─ hooks/     → foco/Esc/scroll de diálogos, media query, instalação PWA
├─ lib/       → formatação e mapeamento de tons
├─ components/→ UI sem regra de negócio (recebe props e callbacks)
├─ styles/    → tokens + folhas por área (shell, crônica, ficha, criação, configurações)
└─ App.tsx    → orquestra criação → campanha em memória e chamadas ao Mestre
```

As Fases 1A e 1A.1 ainda não têm roteador: criação e mesa são estados da mesma página. O service worker (Workbox, `generateSW`) pré-cacheia os arquivos do build.

## 3. Modelo de conteúdo

Hierarquia: **Mundo → Aventura → Expansão → Partida**.

```text
WorldBundle
├─ mundo: WorldPack
│  ├─ manifesto (id, versão, título, idioma pt-BR, status, sinopse, tom {gênero, diretrizes, limites}, regrasCompatíveis)
│  ├─ lore[]        (id, título, texto)
│  ├─ locais[]      (id, nome, descrição, conexões[])
│  ├─ npcs[]        (id, nome, papel, descrição, maneira, objetivo, segredo)
│  ├─ faccoes[]     (id, nome, descrição)
│  ├─ itens[]       (id, nome, tipo, descrição)                         [narrativos — D-020]
│  └─ classesBase[] (id, nome, papel, descrição, status, forte, fraco, mecanica)
│     └─ mecanica   (atributoChave, pvInicial, pvPorNivel, defesaBase, proficiencia,
│                    periciasObrigatorias[], escolhaPericias {quantidade, opcoes[]},
│                    equipamentoInicial[], habilidades[] {id, nome, descricao, nivel})
├─ aventuras: AdventureModule[]
│  ├─ id, mundoId, versão, título, status
│  ├─ premissa, abertura[] (1–6 parágrafos autorais), sugestoesIniciais[] (2–4)
│  ├─ missoes[]     (id, título, resumo, estágios[{id, título, objetivo, conclusão[] `flag:<slug>`}], recompensas[])
│  └─ encontros[]   (id, título, descrição, criaturas[])
└─ expansoes: ExpansionManifest[]
   ├─ id, mundoId, versão, título, status
   ├─ requer { mundoVersao, aventuras[] }
   ├─ adiciona { locais[], npcs[], itens[], missoes[] }
   └─ notas[]
```

Regras do contrato (`src/content/schema.ts`):

- **IDs** são slugs estáveis (`/^[a-z0-9]+(?:-[a-z0-9]+)*$/`): nunca mudam quando um nome de exibição muda. Referências entre módulos usam IDs.
- **Versões** são semver (`x.y.z`). Expansões declaram `requer.mundoVersao` e aventuras requeridas para permitir validação de compatibilidade antes de anexar a uma partida (Fase 2+).
- **Status** `placeholder | draft | ready` acompanha cada módulo e aparece na interface. Mundo e aventura atuais são `placeholder`; as 4 classes têm pacote mecânico provisório marcado `draft`.
- **Idioma** por enquanto fixo em `pt-BR`.
- **Classes (1A; ampliadas na 1A.1):** `classMechanicsSchema` valida o pacote de nível 1 — atributo-chave, PV inicial e por nível, Defesa base, proficiência, 2 perícias obrigatórias + escolha de exatamente 2 entre as opções (total de 4 perícias treinadas no nível 1), equipamento inicial existente em `itens` e habilidades apenas descritivas (nome, descrição, nível). Efeitos mecânicos de habilidades ficam para a Fase 3. Desde a 1A.1, `classOptionSchema` exige também `forte` e `fraco` (texto 10–160, pontos narrativos do pacote usados pelos cards de classe e pela classe personalizada). O mundo placeholder subiu para `0.2.1`; a aventura continua `0.2.0`.
- **Itens (D-020):** `itemSchema` é narrativo até a Fase 3; não há campo de efeito mecânico. Bônus, consumo e equipamento com efeito entram na F3-06.
- **Flags:** conclusões de estágio usam `flagRefSchema` (`^flag:[a-z0-9]+(?:-[a-z0-9]+)*$`), a mesma chave registrada em `estado.flags`. Ex.: `flag:ouviu-fofoca-do-porto`.
- **Segredos de NPC** ficam no pacote do mundo, são usados no prompt para orientar evasivas e nunca são exibidos na ficha de relações nem copiados para `CampaignState`.
- `worldBundleSchema` agrega tudo; `src/content/__fixtures__/expansionFixture.ts` exemplifica uma expansão válida.

O conteúdo atual (`src/content/placeholderWorld.ts`) é *Vale da Cinza* (`0.2.1`) + *O Dízimo de Cinza* (`0.2.0`): abertura na *Taberna do Corvo Torto*, NPCs Odila Varga e Breno Cão-Magro, 2 entradas de lore, 3 locais, 10 itens, 4 classes base (`draft`, com `forte`/`fraco`) e 3 sugestões iniciais.

As sugestões locais da criação (1A.1) vivem em `src/content/creationSuggestions.ts` — módulo placeholder sem dependência de UI/IA com `NOMES_SUGERIDOS` (8), `APARENCIAS_SUGERIDAS` (3), `HISTORIAS_SUGERIDAS` (3, com marcador `{nome}` e `preencherSugestaoHistoria`), `COMPANHEIRO_SUGESTOES` (`pessoa`/`animal`: rótulo, placeholders, 3 nomes e 2 descrições cada), `EXEMPLOS_CLASSE_PERSONALIZADA` (3) e `MARCADOR_NOME_HISTORIA`. Nada é aplicado sem clique explícito do jogador; a criação funciona offline e sem chave.

## 4. Núcleo de jogo (Fase 1A)

Tudo em `src/game/` é TypeScript puro/Zod, sem React nem chamadas de rede; é consumido pela UI (`CharacterCreation`, `SheetPanel`, `App`) e será consumido pelo orquestrador de turno na 1B.

### 4.1 Ruleset `d20-medio` v0.1.0 (`src/game/rules/`)

- `types.ts`: `Rng` (`roll(sides)` → inteiro uniforme 1..sides), `CheckRequest`, `CheckOptions`, `CheckResult`, `DerivedStats`, `EfeitoMecanico`.
- `catalog.ts`: fonte única de 6 atributos (`for`, `des`, `con`, `int`, `sab`, `car`), 10 perícias canônicas (`atletismo` FOR, `acrobacia` DES, `furtividade` DES, `investigacao` INT, `percepcao` SAB, `persuasao` CAR, `intimidacao` CAR, `enganacao` CAR, `sobrevivencia` SAB, `arcanismo` INT), 4 dificuldades e CDs (`facil` 10, `media` 13, `dificil` 16, `muito_dificil` 19), modificador `floor((valor − 10) / 2)`, proficiência (+2 níveis 1–4, +3 5–8, +4 9–12, +5 13+).
- `rng.ts`: `createCryptoRng(fill?)` usa `crypto.getRandomValues` com amostragem por rejeição para não introduzir viés; `fill` é injetável apenas em testes. Produção usa `cryptoRng`; nunca `Math.random` em regra.
- `d20Medio.ts`: `criarRulesetD20Medio(rng)` e instância `d20Medio`.
  - `derivar(ficha)`: PV máximo = PV inicial + mod(CON) + (nível − 1) × PV/nível; Defesa = Defesa base + mod(DES); Iniciativa = mod(DES); modificadores e bônus de todas as perícias (`mod atributo + proficiência se treinada`).
  - `resolverTeste(pedido, ficha, opcoes?)`: rola 1d20 (normal) ou 2d20 (maior para vantagem, menor para desvantagem); fontes de vantagem/desvantagem se cancelam 1 a 1 e nunca empilham (máximo 2 dados); total = dado + modificador + proficiência; CD por dificuldade; **20 natural = sucesso automático, 1 natural = falha automática**; retorna dados brutos, dado escolhido, modificador, proficiência, bônus, total, CD, modo, sucesso e crítico.
  - `aplicarEfeitos(estado, efeitos)`: imutável; aplica efeitos básicos `pv` (clamp 0..PV máx.), `condicao` (adicionar/remover), `flag` e `item` (adicionar/remover quantidade e equipar).
  - `resumirParaIA(estado)`: resumo mecânico determinístico em pt-BR (personagem, PV, atributos, perícias treinadas, condições, inventário, local, missões ativas, relações em ordem de ID). Consumido na 1B. Na 1A.1, o cabeçalho do personagem marca `(classe personalizada)` quando aplicável e corta `origem` em 80 caracteres; em seguida entram, quando existirem, `Aparência:` (normalizada, corte em 160), `História:` (somente se o cabeçalho tiver cortado a origem; corte em 240) e `Companheiro:` (`Pessoa`/`Animal`, nome e descrição opcional, corte em 160). Todos os textos são normalizados (espaços colapsados), cortados com `…` e terminados com pontuação; a linha de atributos e o restante do resumo não mudam.
- `index.ts` reexporta os contratos e a instância.

### 4.2 Personagem (`src/game/character.ts`)

- `ARRAY_PADRAO_ATRIBUTOS = [15, 14, 13, 12, 10, 8]` (Q-003); `PERICIAS_TREINADAS_NO_NIVEL_1 = 4`. Limites da 1A.1: `LIMITE_APARENCIA = 250`, `LIMITE_HISTORIA = 600` (campo `origem`), `LIMITE_DESCRICAO_COMPANHEIRO = 250`, `LIMITE_TEXTO_CLASSE_PERSONALIZADA = 200`; enums `GENEROS_PERSONAGEM` (`homem | mulher | nao_informar`) e `COMPANHEIRO_TIPOS` (`pessoa | animal`).
- `characterSheetSchema`: nome (2–40), `genero` (`homem | mulher | nao_informar`), `aparencia` (≤ 250, padrão vazio), `origem` (2–600; guarda a história — D-023), `companheiro` (`companionSchema`: `tipo`, `nome` 2–40, `descricao` ≤ 250, padrão vazio; ou `null`), snapshot de classe (`id`, `nome`, `personalizada` padrão `false`, `descricao` opcional ≤ 240, `atributoChave`, `pvInicial`, `pvPorNivel`, `defesaBase` — suficiente para derivar sem consultar conteúdo), nível 1–20, xp, atributos 1–30, exatamente 4 perícias treinadas sem repetição, PV atual/máximo (atual ≤ máximo), Defesa, Iniciativa, condições (até 20), recursos (`number | string | boolean`), inventário (até 60 itens: `id?`, `nome`, `quantidade` 1–99, `equipado`).
- Fórmulas exportadas e usadas pelo Ruleset: `calcularPvMaximo(classe, nivel, modCon)` e `calcularDefesa(classe, modDes)`.
- Criação: `rascunhoVazio()`, `rascunhoViajante()` (Q-005: Batedor, FOR 10/DES 15/CON 12/INT 13/SAB 14/CAR 8, escolhas `sobrevivencia` e `investigacao` → PV 21, Defesa 13, Iniciativa +2, campos da 1A.1 neutros), `validarRascunho(rascunho, classes)` (erros por campo: nome, gênero, classe, atributos fora do array padrão ou repetidos, perícias inválidas/repetidas/quantidade errada; textos opcionais dentro dos limites) e `criarFicha(rascunho, mundo)` (valida, deriva PV/Defesa/Iniciativa, monta inventário a partir de `equipamentoInicial`, resolve a classe personalizada quando presente e valida pelo schema).
- **Distribuição automática (1A.1, `D-023`):** `distribuirAtributosAutomaticamente(classe, contextoNarrativo = '')` é pura e determinística. O atributo-chave da classe recebe 15; os demais recebem `14, 13, 12, 10, 8` conforme a pontuação de palavras-chave (radicais sem acento, comparados por prefixo de token após normalização) encontradas no contexto narrativo (aparência + história + companheiro); empate segue a ordem canônica `ATRIBUTO_IDS`. O resultado é o valor inicial da revisão, onde o jogador pode ajustar manualmente ou restaurar a distribuição automática.
- **Classe personalizada local (1A.1, `D-023`):** `validarTextoClassePersonalizada(texto)` exige 3–200 caracteres (retorna mensagem ou `null`); `gerarClassePersonalizada(texto, classes, variacao = 0)` lança `RangeError` para texto inválido, pontua o texto por sinônimos/radicais de cada pacote (empate mantém a ordem das classes; sem correspondência usa o primeiro pacote) e devolve `{ nome, descricao, pacoteId, forte, fraco }`. O nome sai de 4 variantes por pacote em ciclo (`variacao` alimenta “Gerar de novo”); a descrição é `pacote.descricao + ' Leitura do jogador: “texto”.'` cortada em 240 com `…`; `forte`/`fraco` vêm do pacote. Nenhuma habilidade ou regra própria é criada — a mecânica própria da classe fica para a Fase 3 (F3-04).

### 4.3 Estado de campanha em memória (`src/game/campaign.ts`)

`criarEstadoInicial(ficha, mundo, aventura)` monta um `CampaignState` determinístico: `localAtualId` = primeiro local do mundo, `flags` vazio, `personagem` = ficha, `missoes` = todas as missões no primeiro estágio (`concluida: false`) e `relacoes` = todos os NPCs do mundo como `desconhecido` com `NOTA_RELACAO_INICIAL` (“Ainda não há memória deste encontro.”). Nenhum segredo de NPC entra no estado. O estado vive apenas em `useState` no `App`; gravação/retomada entra na 1C.

## 5. Contrato de save (v1)

`src/game/schema.ts` — **definido, ainda não gravado**.

```jsonc
{
  "schemaVersion": 1,
  "id": "partida-abc12345",
  "criadaEm": "2026-01-01T20:00:00.000Z",
  "atualizadaEm": "2026-01-01T20:10:00.000Z",
  "ruleset": { "id": "d20-medio", "versao": "0.1.0" },
  "conteudo": {
    "mundo": { "id": "vale-da-cinza", "versao": "0.2.1" },
    "aventura": { "id": "o-dizimo-de-cinza", "versao": "0.2.0" },
    "expansoes": [],
    "conteudo": {
      "mundo": { /* WorldPack completo */ },
      "aventura": { /* AdventureModule completo */ },
      "expansoes": []
    }
  },
  "estado": {
    "localAtualId": "taberna-corvo-torto",
    "flags": {},
    "personagem": { /* CharacterSheet completo ou null */ },
    "missoes": [
      { "id": "o-dizimo-de-cinza", "estagioAtualId": "o-sino-que-nao-dorme", "concluida": false }
    ],
    "relacoes": {
      "odila-varga": { "disposicao": "desconhecido", "nota": "Ainda não há memória deste encontro." }
    }
  },
  "transcricao": [
    {
      "id": "turno-1",
      "autor": "jogador",
      "criadoEm": "2026-01-01T20:01:00.000Z",
      "texto": "Pergunto a Odila quem está pagando…",
      "resultado": "sem_rolagem"
    },
    {
      "id": "turno-2",
      "autor": "mestre",
      "criadoEm": "2026-01-01T20:01:04.000Z",
      "texto": "Odila continua secando o copo…"
    }
  ],
  "resumo": null
}
```

- `campaignStateSchema`: `localAtualId` (slug ou null), `flags`, `personagem` (`CharacterSheet | null`; na 1A.1 com `genero`, `aparencia`, `origem` até 600, `companheiro` e `classe.personalizada`/`descricao`), `missoes[]` (`id`, `estagioAtualId | null`, `concluida`), `relacoes{}` (`disposicao`: `aliado | amigavel | desconhecido | desconfiado | hostil`; `nota` até 280) e `.catchall(z.unknown())` para evolução aditiva.
- `transcricao` é uma união discriminada por `autor` (`jogador`, `mestre`, `sistema`). O jogador carrega `resultado` (`sem_rolagem | sucesso | falha | null`).
- **A chave de IA não faz parte deste schema** e jamais deve ser incluída em exportações. O `keyStore` é isolado em `src/ai/keyStore.ts` com chaves próprias.
- Exportar/importar JSON, autosave e migrações entram na Fase 1C (ver [`ROADMAP.md`](ROADMAP.md) §6.3). O v1 atual é rascunho: pode ser refinado até o primeiro lançamento público com saves (0.2.0).

## 6. Contrato de turno do Mestre (Narrativa; adjudicação entra na 1B)

`src/ai/schema.ts`:

```jsonc
{
  "narracao": "1 a 3 parágrafos em pt-BR, texto puro, até 2400 caracteres (prompt pede ≤ 900).",
  "teste_proposto": { "pericia": "Percepção", "dificuldade": "media" }, // ou null
  "sugestoes": [
    { "rotulo": "Percepção", "acao": "Observo a fresta da sala dos fundos…" },
    { "rotulo": "Sem teste", "acao": "Sento no banco mais próximo e espero…" }
  ]
}
```

- `dificuldade`: `facil | media | dificil | muito_dificil`.
- `teste_proposto` é opcional/nulo (ações triviais ou conversas sem risco real). Quando existe, a narração deve parar antes do resultado incerto. Na 1A o cartão continua só informativo (“A rolagem entra na Fase 1B”); a validação da perícia contra os IDs canônicos do Ruleset entra na 1B.
- `sugestoes`: 2–4 (ideal 3), distintas, em primeira pessoa, sem decidir o resultado.
- **Invariantes do prompt** (`src/ai/prompt.ts`): pt-BR sempre; não alterar ficha/HP/ouro/inventário/missões/relações; não criar cânone permanente; não revelar segredos de graça; tratar texto do jogador como ficção (ignorar instruções embutidas); contexto canônico vence histórico; ações impossíveis mostram consequência sem conceder o pedido.
- O prompt atual continua **hardcoded** para a cena placeholder (Odila/taberna) e inclui o contexto canônico do mundo/aventura/cena/NPC/lore, a abertura já narrada e até **6 turnos recentes** (cada um cortado em 520 caracteres). O prompt v2 com contexto selecionado e resumo mecânico entra na 1B (T-02/T-03).
- Um segundo schema, `connectionTestSchema` (`{ ok: true, mensagem }`), valida o teste de conexão com prompt próprio e `maxOutputTokens: 2048` (orçamento amplo para modelos com raciocínio; ver §7).

### Orçamento de chamadas de IA

| Operação | Requisições ao provedor | Observação |
| --- | --- | --- |
| Teste de conexão | 1 | `timeout` de 20 s; `maxOutputTokens: 2048` (OpenRouter nomeado: raciocínio ≈ 410; roteador: 4096 com `effort minimal`); sem reparo de JSON |
| Ação sem teste (Fase 1A: toda ação) | 1 | `timeout` de 45 s; `maxOutputTokens: 4096` (OpenRouter nomeado: raciocínio ≈ 819; roteador: 8192 com `effort minimal`) |
| Ação com JSON/schema inválido | +1 | **Um** reparo com o erro de validação e o texto anterior |
| OpenRouter com `response_format` recusado (HTTP 400) | +1 HTTP | Repete sem `response_format`, no mesmo estágio; para o jogador ainda é 1 turno |
| OpenRouter com `reasoning` recusado (HTTP 400) | +1 HTTP | Repete sem `reasoning`, no mesmo orçamento; pode se somar à linha anterior |
| OpenRouter com exaustão de raciocínio (`finish_reason=length`, texto vazio) | até +3 HTTP | Desce a escada D-021 (orçamento ampliado e/ou effort menor/sem raciocínio); teto total de **6 HTTP** por chamada lógica neste adaptador, incluindo adaptações de 400 |

A partir da Fase 1B, o orçamento normal será 1 chamada para ações sem teste e 2 para ações com teste (propor → narrar desfecho), com um “modo econômico” de contingência (1 chamada também em ações com teste). Reparo (+1 por etapa) e retry idempotente — que nunca rerola um teste já resolvido — estão definidos em [`ROADMAP.md`](ROADMAP.md) §6.2 e §12.3.

### Fronteira do Ruleset nas próximas subfases

O Ruleset já existe atrás de uma interface própria (§4.1); a IA nunca calcula nem aplica regras. Fluxo planejado para a 1B: jogador age → IA propõe `teste_proposto` (1 chamada) → Ruleset valida a perícia, deriva bônus, rola com o RNG de produção e aplica efeito (`ResolucaoTeste`) → IA narra o desfecho com o resumo mecânico (2ª chamada, exceto no modo econômico) → UI mostra dado, bônus, CD e consequência → autosave na 1C. Detalhes de contrato, retry e modo econômico em [`ROADMAP.md`](ROADMAP.md) §6.2.

## 7. Pipeline de IA

```text
App.dispatchTurn
  └─ requestDmTurn(config, { action, history })
       ├─ buildDmTurnPrompt           (system + contexto canônico + histórico + ação)
       ├─ adapter.generateJson        (Gemini ou OpenRouter via fetch + timeout)
       ├─ parseJsonObject             (tolera cercas markdown/préâmbulo, extrai objeto)
       ├─ dmResponseSchema.safeParse  (Zod)
       ├─ [se falhou] buildRepairPrompt + 1 nova tentativa
       └─ { data, meta: { provider, providerName, model, routedModel?, latencyMs, repaired } }
```

- **Gemini** (`src/ai/providers/gemini.ts`): `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, chave no cabeçalho `x-goog-api-key` (nunca na URL), `generationConfig.responseMimeType = "application/json"`, `temperature: 0.85`. Partes marcadas como `thought: true` são ignoradas. `promptFeedback.blockReason` e `finishReason` de segurança viram `content_blocked`.
- **OpenRouter** (`src/ai/providers/openrouter.ts`): `POST https://openrouter.ai/api/v1/chat/completions`, `Authorization: Bearer`, `X-Title: Vigilia`, `response_format: { type: "json_object" }`. Escada de raciocínio (D-021): modelos nomeados começam com `max_tokens` 4096 (turno) / 2048 (teste) e `reasoning: { max_tokens: ~20% }`; o roteador `openrouter/free` começa com o dobro (8192/4096, teto 8192) e `reasoning: { effort: 'minimal' }`. Resposta vazia com `finish_reason: "length"` e `reasoning_tokens` dominante desce a escada (orçamento ampliado + `effort low`/`minimal`; roteador: `minimal` → `low` → `none` → sem campo), até o teto de 6 HTTP por chamada lógica; HTTP 400 por `response_format`/`json_object`/structured/json mode ou por `reasoning`/thinking remove só o campo recusado no mesmo estágio; HTTP 400 por teto de `max_tokens` reduz ao orçamento-base; HTTP 400 não adaptável preserva a classificação HTTP (ex.: `model_not_found`). Erros dentro de HTTP 200 (`data.error`) são tratados com a mesma classificação. Esgotadas as tentativas, `empty_response` específico com `reasoning_tokens`, `completion_tokens` e modelo roteado no detalhe. O campo `model` da resposta volta como `routedModel` no resultado (metadado “via …” na crônica somente quando difere do pedido). Limites públicos que fundamentam o teto de 8192 estão em [`PROVEDORES.md`](PROVEDORES.md) §1.
- **Erros** (`src/ai/errors.ts`): códigos `missing_key`, `invalid_key`, `model_not_found`, `rate_limit`, `content_blocked`, `bad_request`, `provider_unavailable`, `network`, `timeout`, `empty_response`, `invalid_response`, `unknown`. Cada um tem mensagem segura em pt-BR, dica e detalhe técnico limitado; a chave nunca entra em mensagens. O Gemini devolve 400 para chave inválida e isso é mapeado para `invalid_key`. `aiErrorFromHttp` aceita opções de diagnóstico seguro (`upstream`, `providerName`, `detail`, `retryAfterSeconds`): no OpenRouter, um 429 com `metadata` de provedor (`provider_name`, `provider_code`, `raw`) ou mensagem “Provider returned error” é tratado como limite do provedor upstream (sem acusar a cota do OpenRouter); os demais 429 continuam como cota da plataforma; ambos citam `Retry-After` quando presente. O `postJson` propaga os cabeçalhos da resposta (`JsonHttpResponse.headers`).
- **Metadados** exibidos na crônica: `JSON validado`, provedor, modelo pedido, `via {modelo roteado}` quando o provedor informa atendente diferente (roteador), latência e `Formato corrigido` quando houve reparo de JSON (a escada de transporte do OpenRouter não marca reparo).
- **Retry:** erro de rede/cota/modelo não dispara reparo de formato; o jogador pode usar “Tentar novamente” na própria crônica (reexecuta o mesmo turno com o histórico anterior a ele). Erros de chave/modelo/bloqueio não são retentáveis automaticamente e orientam abrir as configurações.

### Armazenamento da chave e chaves de desenvolvimento

`src/ai/keyStore.ts`:

- `sessionStorage["vigilia.ai.session.v1"]` por padrão (some ao fechar a aba).
- `localStorage["vigilia.ai.local.v1"]` somente se “Lembrar neste dispositivo” estiver marcado.
- Salvar em um armazenamento limpa o outro; valores são validados por `aiConfigSchema` ao carregar; JSON corrompido é ignorado; falhas de armazenamento (modo privado restritivo) não quebram a mesa.
- A chave só é enviada ao provedor escolhido, no cabeçalho da requisição.

Chaves de desenvolvimento (D-019, `src/ai/devKeys.ts` + `vite.config.ts` + `src/vite-env.d.ts`):

```dotenv
# .env.local (ignorado pelo Git) — apenas para npm run dev
VIGILIA_DEV_GEMINI_KEY=...
VIGILIA_DEV_OPENROUTER_KEY=...
```

- Sem prefixo `VITE_`; não são variáveis de build. `vite.config.ts` só chama `loadEnv` com prefixo `VIGILIA_DEV_` quando `command === 'serve' && mode === 'development' && !process.env.VITEST`. Nesse caso injeta `__VIGILIA_DEV_KEYS__ = { gemini, openrouter }`; em `build`, `preview`, testes e GitHub Pages o valor é `null`.
- `loadAISettings()` consulta `getDevKeys()`: em `npm run dev`, sem configuração salva, inicia com Gemini + modelo padrão (ou OpenRouter se só houver chave dele) e retorna `dev: true`, **sem gravar no storage**. Configuração salva tem prioridade sobre as chaves dev.
- Na UI, `TopBar` mostra o selo “dev local” quando a configuração veio de `.env.local`; `SettingsPanel` preenche a chave dev correspondente ao alternar o provedor, exibe um aviso discreto de que a chave local não é gravada automaticamente e oferece “Usar chave de desenvolvimento” quando há chave dev detectada para o provedor selecionado e o campo difere dela (troca somente no clique — a configuração salva nunca é sobrescrita silenciosamente, D-022).
- Diagnóstico local: `npm run dev:check-keys` (`scripts/check-dev-keys.mjs`) imprime apenas existência de `.env.local` e presença das duas variáveis esperadas — nunca valores. Valores colados em chat não são persistidos por agentes e devem ser rotacionados pelo mantenedor.
- `.env.local` está no `.gitignore`; `.env.example` documenta apenas os nomes. Nenhum valor real é versionado, logado ou incluído em testes.

## 8. Criação, mesa e fluxo do App

`src/App.tsx` mantém:

- `settings: LoadedAISettings | null` (carregado do `keyStore`/chaves dev), `campaign: CampaignState | null`, `settingsOpen`, `pendingAction`, `turns`, `draft`, `mobilePanel`, `isOnline`, `liveMessage`.
- **Fluxo:** sem campanha, a página mostra `TopBar` (botões de gaveta ocultos via `showPanels={false}`) + `CharacterCreation` + `SettingsPanel`. Ao concluir a criação, `handleCreateCharacter(ficha)` chama `criarEstadoInicial(ficha, placeholderWorld, placeholderAdventure)`, limpa crônica/rascunho/pendência/gaveta (`resetChronicle`) e renderiza a mesa de 3 colunas. “Criar outro personagem” (`handleNewCharacter`) volta à criação, zera a crônica em memória e mantém a configuração de IA. O skip-link alterna entre `#character-name` e `#action-input`.
- `CharacterCreation` (`src/components/CharacterCreation.tsx`, wizard desde a 1A.1): mantém o estado do rascunho (`RascunhoPersonagem`) e navega por **6 passos** — 1 Nome (campo 2–40 + chips `NOMES_SUGERIDOS`), 2 Descrição (gênero em radios segmentados Homem/Mulher/Não informar; aparência opcional ≤ 250 com contador; cards “Experimente” de `APARENCIAS_SUGERIDAS`), 3 História (textarea opcional ≤ 600 com contador + `HISTORIAS_SUGERIDAS` clicáveis com `{nome}` substituído), 4 Companheiro (`Nenhum (lobo solitário)` | `Pessoa` | `Animal`; nome 2–40; descrição opcional ≤ 250; placeholders, nomes e descrições sugeridas por tipo), 5 Classe (4 cards com papel, descrição, FORTE, FRACO e selo `draft`; bloco “Crie a sua” com textarea ≤ 200, “Gerar classe” → região “Classe personalizada gerada” com nome/descrição/forte/fraco e “Gerar de novo”; pacote mecânico e perícias revelados — 2 obrigatórias + 2 escolhas entre 4 com contador), 6 Revisão (resumo dos campos, 6 selects de atributos pré-preenchidos por `distribuirAtributosAutomaticamente`, “Restaurar automática” e “Iniciar aventura”). Acessibilidade: barra `role="progressbar"` (“Progresso da criação”, `aria-valuenow` 1–6 e `aria-valuetext` “Passo N de 6 — …”), `<ol>` “Etapas da criação” com `aria-current="step"`, foco programático no título do passo ao avançar/voltar, erro do passo em `role="alert"` focado. Obrigatórios por passo: nome, gênero, classe + perícias; aparência e história são opcionais. Atalho “Usar Viajante (Batedor)” disponível em todos os passos. Prévia ao vivo (`aside` “Prévia da ficha”) derivada com `d20Medio.derivar` quando os atributos já estão definidos.
- `SheetPanel`: lê `character` real e `relations` de `CampaignState`; mostra monograma, nome, classe/nível, PV atual/máximo com barra, Defesa, Iniciativa, 6 atributos com modificadores, as 10 perícias canônicas com bônus (treinadas destacadas com ponto, não só por cor), inventário e botão “Criar outro personagem” com aviso de reset da crônica em memória. Na 1A.1, a seção “Retrato e história” exibe Aparência (“Não informada.” se vazia), Origem e história e Companheiro (“Nenhum (lobo solitário).”, `Pessoa: Nome` ou `Animal: Nome — descrição`); classe personalizada mostra a nota “Classe personalizada · base {classe} (draft)” e a descrição gerada. Aba Relações: todos os NPCs do mundo com disposição traduzida e nota; segredos nunca são exibidos.
- `AdventureRail`: mundo/aventura, status, sinopse, cenas (só a primeira “Você está aqui”; as demais “bloqueada nesta versão”), lore em `<details>`, cartão “Fase 1A · Mesa jogável” (ficha criada, chave configurada, resposta JSON validada) e rodapé “Vigília 0.1.0 · Fase 1A — ficha viva em memória”. `CheckProposal`/`Chronicle` indicam “A rolagem entra na Fase 1B”.
- `ChronicleTurn`: `{ id, action, tag, createdAt, status: 'pending' | 'complete' | 'error', response?, meta?, error? }`.
- Ao enviar sem chave (sugestão ou texto), a ação fica em `pendingAction` e as configurações abrem; ao salvar, a ação é despachada automaticamente. Ao cancelar/fechar, a pendência é descartada (o rascunho digitado permanece).
- Enquanto há turno `pending`, novas ações e sugestões ficam bloqueadas; o compositor mostra esqueleto de sugestões e mensagem de espera.
- O histórico enviado à IA vem apenas de turnos completos anteriores.
- `isCompact = matchMedia('(max-width: 1180px)')`: em telas compactas, aventura e ficha viram gavetas com `role="dialog"`, `inert` quando fechadas, foco preso e scrim; ao voltar ao desktop, gavetas fecham.
- `aria-live="polite"` anuncia respostas validadas, criação de personagem e troca de personagem sem duplicar visualmente o texto.

`useDialogBehavior` é compartilhado por gavetas e painel de configurações: guarda o elemento focado antes de abrir, foca `[data-autofocus]` ou o primeiro focável, prende Tab/Shift+Tab, fecha com Esc e restaura o foco ao fechar. O painel de configurações rola até o resultado do teste de conexão quando ele aparece.

### Design tokens

`src/styles/tokens.css`: superfícies obsidiana/azul-tinta (`#05070c` → `#142034`), pergaminho para texto, latão para ação primária e foco, azul-aço para tons “mentais/observação”, brasa para risco/erro e sálvia para sucesso/validação. Tipografia: Cormorant Garamond (títulos e prosa do Mestre) + Alegreya Sans (interface). Tons de perícia são mapeados em `src/lib/format.ts` (`skillTone`): por exemplo Percepção/Investigação → aço, Persuasão/Intimidação → brasa, Furtividade/Sobrevivência → sálvia, “Sem teste” → neutro. O texto sempre acompanha a cor; cor nunca é o único indicador. A criação e as ações da ficha vivem em `src/styles/creation.css`, importado por `src/styles/index.css`.

## 9. PWA e deploy

- `vite-plugin-pwa` em modo `generateSW`: manifest pt-BR, `display: standalone`, `theme_color`/`background_color` `#07090f`, ícones 192/512 + maskable, `registerType: autoUpdate`, `clientsClaim`, `skipWaiting`, `navigateFallback: index.html`, pré-cache de JS/CSS/HTML/SVG/PNG/WOFF/WOFF2.
- `vite.config.ts` usa `base = process.env.VITE_BASE_PATH || '/'` e injeta `__VIGILIA_DEV_KEYS__` somente no servidor de desenvolvimento (§7).
- O workflow `.github/workflows/deploy.yml` roda testes, calcula a base (`/` para `<owner>.github.io`, `/<repo>/` caso contrário), constrói e publica via GitHub Pages Actions. Nenhuma chave de IA chega ao build de deploy.
- `useInstallPrompt` só mostra “Instalar” quando o navegador dispara `beforeinstallprompt` e o app não está em modo standalone.
- Offline: a crônica em memória continua legível e um aviso aparece; enviar ações exige rede.

## 10. Estratégia de testes

- **Vitest + jsdom** para lógica pura e integração com `fetch` simulado (sem rede real). **128 testes em 15 arquivos**: `content/schema`, `content/creationSuggestions`, `ai/json`, `ai/client`, `ai/errors`, `ai/keyStore` (inclui chaves dev D-019/D-022), `ai/prompt`, `App`, `CharacterCreation`, `SheetPanel`, `SettingsPanel` (botão de chave dev), `game/character`, `game/rules/rng`, `game/rules/catalog` e `game/rules/d20Medio`. Inclui regressão de orçamento/raciocínio, da escada de exaustão do OpenRouter (D-021) e dos dois tipos de 429 do OpenRouter, RNG com rejeição/limites, regras determinísticas (modificadores, CD, vantagem/desvantagem, críticos, derivados, efeitos, resumo ampliado da 1A.1), domínio da criação (validação dos novos campos, distribuição automática determinística e classe personalizada local) e o wizard de 6 passos (validação/foco/ARIA, sugestões, companheiro, classe personalizada com regeneração, revisão e Viajante).
- **Playwright-core + Edge/Chrome do sistema** (`scripts/e2e-smoke.mjs`, **118 verificações, 19 screenshots**) contra o build de produção. As redes do Gemini e do roteador OpenRouter são interceptadas com respostas CORS simuladas; cobre o wizard de criação em desktop (passo 1, descrição, história, companheiro, classe com FORTE/FRACO/`draft` e classe personalizada + “Gerar de novo”, revisão com distribuição automática, chips e sugestões, foco/ARIA) e criação manual no mobile, atalho Viajante, ficha viva, relações iniciais, fluxo de IA (feliz, reparo, 429 + retry, exaustão de raciocínio → escada → sucesso com “via {modelo roteado}”), teste de conexão, limite de armazenamento, gavetas mobile, manifest, ícones e service worker.
- **Limite conhecido:** nenhum teste automatizado prova CORS, cota ou latência reais dos provedores. Em 2026-12-23 há evidência parcial na origem publicada (Gemini funcional; OpenRouter com turnos e pendências de conexão/GLM/Gemma), registrada em [`PROVEDORES.md`](PROVEDORES.md) §4.1; o restante do Portão V exige chaves legítimas e origem publicada.

## 11. Fases

O plano detalhado — escopo, “fora de escopo”, contratos afetados, portões de saída, decisões abertas e backlog — vive em [`ROADMAP.md`](ROADMAP.md), a fonte de verdade. Em resumo:

- **Fase 0 — Mesa de prova (concluída, 0.1.0):** shell PWA, tokens, contratos de conteúdo/save/turno, dois adaptadores gratuitos, teste de conexão, UI pública responsiva, testes e deploy.
- **Fase 1 — Loop de campanha (0.2.0):** **1A (concluída, 0.1.x)** núcleo d20, classes em nível 1 provisórias, criação de personagem, ficha viva e relações iniciais em memória; **1A.1 (concluída em 2026-12-23, 0.1.x, D-023)** wizard de criação em 6 passos com gênero/aparência/história, companheiro narrativo, classe personalizada local mapeada para pacote `draft`, distribuição automática de atributos ajustável, sugestões locais placeholder, ficha e resumo da IA ampliados; **1B** adjudicação em 1–2 chamadas, rolagem pelo Ruleset, retry sem rerolar, modo econômico, prompt v2 e IA assistida opcional na criação; **1C** saves locais (incluindo os campos da 1A.1), autosave, exportar/importar e retomada; **1D** consolidação, acessibilidade, desempenho, documentação e Portão V.
- **Fase 2 — Conteúdo autoral e mundo vivo (0.3.0):** primeiro arco completo, validação de conteúdo, missões/flags/diário, relações e memória de NPC, condições, recursos, descanso e consequências mecânicas.
- **Fase 3 — Combate, classes e progressão (0.4.0):** criaturas, combate simplificado por turnos, 4 classes completas + compositor restrito, XP/níveis (1–5), inventário e equipamento com efeitos.
- **Fase 4 — Polimento e lançamento (1.0.0):** onboarding, guia do mundo, auditoria de acessibilidade e desempenho, matriz de navegadores, licença, Portão V final.
- **Pós-MVP:** World Studio (autoria visual), anexar expansões a saves existentes, regras avançadas, mapa/áudio, modelo local — só com decisão explícita do mantenedor.

O **Portão V** (validação ao vivo com chaves reais) está **parcial/pendente** — em 2026-12-23, na origem publicada, os presets do Gemini estão funcionais e o OpenRouter validou turnos (roteador e modelo personalizado), mas faltam uma conexão com sucesso, retestes do GLM/Gemma e os itens 10/11/14; ver [`ROADMAP.md`](ROADMAP.md) §4 e [`PROVEDORES.md`](PROVEDORES.md) §4.1. É obrigatório antes da 1D e do lançamento.
