# Arquitetura e contratos — Vigília

Documento de referência das Fases 1A, 1A.1, 1B, 1B.2, 1B.3, 1B.1 e 1B.4. Descreve o que já está codificado, o que é apenas fronteira para as próximas fases e por que as decisões foram tomadas assim. O planejamento das próximas fases — escopo, decisões, portões, riscos e backlog — vive em [`ROADMAP.md`](ROADMAP.md), que é a fonte de verdade para “o que fazer e em que ordem”; este arquivo descreve “como está construído e quais são as fronteiras técnicas”.

## 1. Princípios

1. **Um jogador, um navegador.** Sem contas, nuvem, multiplayer, marketplace ou créditos. O site é estático (GitHub Pages) e não tem backend.
2. **BYOK (Bring Your Own Key).** A IA é gratuita para o jogador porque ele usa a própria chave das camadas gratuitas do Google AI Studio (Gemini) ou do OpenRouter (`:free`). Nenhuma chave é embutida no bundle de produção. Chaves locais de desenvolvimento (D-019) só existem no servidor de desenvolvimento.
3. **O mundo é autoral; a IA não cria cânone.** A IA narra dentro do contexto fornecido, dá voz aos NPCs e propõe testes. Ela não cria locais, missões ou itens permanentes e não altera estado mecânico.
4. **O motor de regras é dono da mecânica.** A IA devolve intenção narrativa e um pedido de teste; quem valida perícia/dificuldade, calcula modificadores, rola dados, aplica efeitos e resume o estado para o prompt é o `Ruleset`.
5. **Saves são snapshots.** Uma partida guarda o texto do conteúdo vigente no início da campanha + `ruleset { id, versao }`. Atualizações autorais futuras não quebram partidas antigas; novas campanhas usam o conteúdo mais recente.
6. **Falhas são explícitas.** Nada de fingir sucesso: JSON inválido, cota, CORS ou chave recusada aparecem com mensagem clara, detalhe técnico e próxima ação.

## 2. Camadas do código

```text
src/
├─ content/   → contratos e dados do mundo (Zod)             [sem dependência de UI/IA]
├─ game/      → regras (rules/), personagem, campanha, adjudicação, contexto, destaque narrativo e save [sem UI/IA]
├─ app/       → orquestrador de turno (turn.ts), preferências locais (prefs.ts), tipos do turno
├─ ai/        → contratos v2 e de criação (creation), prompts, adaptadores, cliente, narrador de etapa, keyStore/devKeys, erros
├─ hooks/     → foco/Esc/scroll de diálogos, media query, instalação PWA
├─ lib/       → formatação e mapeamento de tons
├─ components/→ UI sem regra de negócio (recebe props e callbacks)
├─ styles/    → tokens + folhas por área (shell, crônica, ficha, criação, configurações)
└─ App.tsx    → orquestra criação → campanha em memória, fluxo do turno, revelação e UI
```

As Fases 1A, 1A.1, 1B, 1B.2, 1B.3, 1B.1 e 1B.4 ainda não têm roteador: criação e mesa são estados da mesma página. O service worker (Workbox, `generateSW`) pré-cacheia os arquivos do build.

## 3. Modelo de conteúdo

Hierarquia: **Mundo → Aventura → Expansão → Partida**.

```text
WorldBundle
├─ mundo: WorldPack
│  ├─ manifesto (id, versão, título, idioma pt-BR, status, sinopse, tom {gênero, diretrizes, limites}, regrasCompatíveis)
│  ├─ lore[]        (id, título, texto)
│  ├─ locais[]      (id, nome, descrição, conexões[], npcsPresentes[])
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
- **Classes (1A; ampliadas na 1A.1):** `classMechanicsSchema` valida o pacote de nível 1 — atributo-chave, PV inicial e por nível, Defesa base, proficiência, 2 perícias obrigatórias + escolha de exatamente 2 entre as opções (total de 4 perícias treinadas no nível 1), equipamento inicial existente em `itens` e habilidades apenas descritivas (nome, descrição, nível). Efeitos mecânicos de habilidades ficam para a Fase 3. Desde a 1A.1, `classOptionSchema` exige também `forte` e `fraco` (texto 10–160, pontos narrativos do pacote usados pelos cards de classe e pela classe personalizada). O mundo placeholder subiu para `0.2.2` na 1B; a aventura continua `0.2.0`.
- **Locais e NPCs presentes (1B, `D-028`):** `locationSchema.npcsPresentes` é um campo aditivo com padrão `[]`. O mundo valida que cada ID existe em `npcs` e não se repete no mesmo local. Na taberna, `odila-varga` está presente; os demais locais declaram `npcsPresentes: []`. A presença ajuda o seletor de contexto a montar a cena sem injetar o mundo inteiro.
- **Itens (D-020):** `itemSchema` é narrativo até a Fase 3; não há campo de efeito mecânico. Bônus, consumo e equipamento com efeito entram na F3-06.
- **Flags:** conclusões de estágio usam `flagRefSchema` (`^flag:[a-z0-9]+(?:-[a-z0-9]+)*$`), a mesma chave registrada em `estado.flags`. Ex.: `flag:ouviu-fofoca-do-porto`.
- **Segredos de NPC** ficam no pacote do mundo, são usados no prompt para orientar evasivas e nunca são exibidos na ficha de relações nem copiados para `CampaignState`.
- `worldBundleSchema` agrega tudo; `src/content/__fixtures__/expansionFixture.ts` exemplifica uma expansão válida com `npcsPresentes: []` nos locais adicionados.

O conteúdo atual (`src/content/placeholderWorld.ts`) é *Vale da Cinza* (`0.2.2`) + *O Dízimo de Cinza* (`0.2.0`): abertura na *Taberna do Corvo Torto*, NPCs Odila Varga e Breno Cão-Magro, 2 entradas de lore, 3 locais, 10 itens, 4 classes base (`draft`, com `forte`/`fraco`) e 3 sugestões iniciais.

As sugestões locais da criação (1A.1; ampliadas na 1B.4, `D-033`) vivem em `src/content/creationSuggestions.ts` — módulo placeholder sem dependência de UI/IA com `NOMES_SUGERIDOS` (24), `APARENCIAS_SUGERIDAS` (12), `HISTORIAS_SUGERIDAS` (12, com marcador `{nome}` e `preencherSugestaoHistoria`), `QUANTIDADE_NOMES_SUGERIDOS = 6`, `QUANTIDADE_APARENCIAS_SUGERIDAS = 3`, `QUANTIDADE_HISTORIAS_SUGERIDAS = 3`, `sortearSemRepetir(itens, quantidade, { rng?, anterior? })` (amostragem parcial por Fisher-Yates com RNG sem viés — `crypto.getRandomValues` por padrão, injetável via prop `rngSugestoes`; se o conjunto sorteado repetir exatamente o `anterior`, troca o último item; fallback por rotação determinística se o RNG falhar; nunca muta o catálogo), `COMPANHEIRO_SUGESTOES` (`pessoa`/`animal`: rótulo, placeholders — pessoa “Ex.: Maren, a escudeira” —, 3 nomes e 2 descrições cada), `EXEMPLOS_CLASSE_PERSONALIZADA` (3) e `MARCADOR_NOME_HISTORIA`. Nada é aplicado sem clique explícito do jogador; a criação funciona offline e sem chave. Na 1B.1 (`D-032`), a assistência de IA opcional foi entregue sem gerar do zero nem sugerir nomes: `NOMES_SUGERIDOS` (24 nomes locais, 6 sorteados por vez) permanece a única fonte de sugestões de nome, e a IA interpreta o texto de aparência/história já digitado ou propõe uma classe personalizada (nome, descrição, kit narrativo e pacote `draft` validado), sempre com proposta em região própria e aplicação só por clique. O fallback local de classe/kit continua completo (`ARMAS_MAGIAS_PACOTE` em `src/game/character.ts`).

## 4. Núcleo de jogo (1A; adjudicação e contexto na 1B; destaque narrativo na 1B.3)

Tudo em `src/game/` é TypeScript puro/Zod, sem React nem chamadas de rede; é consumido pela UI (`CharacterCreation`, `SheetPanel`, `Chronicle`), pelo orquestrador de turno (`src/app/turn.ts`) e pelos testes.

### 4.1 Ruleset `d20-medio` v0.1.0 (`src/game/rules/`)

- `types.ts`: `Rng` (`roll(sides)` → inteiro uniforme 1..sides), `CheckRequest`, `CheckOptions`, `CheckResult`, `DerivedStats`, `EfeitoMecanico` e (1B.2) `CheckPreparation` — preparo derivado sem RNG (perícia, dificuldade, CD, modificador, proficiência, bônus, modo, vantagem/desvantagem), consumido pela proposta de rolagem e reutilizado na resolução.
- `catalog.ts`: fonte única de 6 atributos (`for`, `des`, `con`, `int`, `sab`, `car`), 10 perícias canônicas (`atletismo` FOR, `acrobacia` DES, `furtividade` DES, `investigacao` INT, `percepcao` SAB, `persuasao` CAR, `intimidacao` CAR, `enganacao` CAR, `sobrevivencia` SAB, `arcanismo` INT), 4 dificuldades e CDs (`facil` 10, `media` 13, `dificil` 16, `muito_dificil` 19), modificador `floor((valor − 10) / 2)`, proficiência (+2 níveis 1–4, +3 5–8, +4 9–12, +5 13+). Na 1B ganhou `normalizarChaveTexto` (sem acento, minúsculo, espaços colapsados), `normalizarPericiaId` e `normalizarDificuldadeId` (aceitam ID canônico ou rótulo pt-BR, com ou sem acento, e devolvem o ID canônico ou `null`) e `PERICIA_IDS_PERMITIDOS`.
- `rng.ts`: `createCryptoRng(fill?)` usa `crypto.getRandomValues` com amostragem por rejeição para não introduzir viés; `fill` é injetável apenas em testes. Produção usa `cryptoRng`; nunca `Math.random` em regra.
- `d20Medio.ts`: `criarRulesetD20Medio(rng)` e instância `d20Medio`.
  - `derivar(ficha)`: PV máximo = PV inicial + mod(CON) + (nível − 1) × PV/nível; Defesa = Defesa base + mod(DES); Iniciativa = mod(DES); modificadores e bônus de todas as perícias (`mod atributo + proficiência se treinada`).
  - `prepararTeste(pedido, ficha, opcoes?)` (1B.2): deriva `CheckPreparation` (valida personagem, calcula modificador/proficiência/bônus, CD, modo e fontes de vantagem/desvantagem) **sem consumir RNG**; `resolverTeste` reutiliza esse preparo e só então rola os dados.
  - `resolverTeste(pedido, ficha, opcoes?)`: rola 1d20 (normal) ou 2d20 (maior para vantagem, menor para desvantagem); fontes de vantagem/desvantagem se cancelam 1 a 1 e nunca empilham (máximo 2 dados); total = dado + modificador + proficiência; CD por dificuldade; **20 natural = sucesso automático, 1 natural = falha automática**; retorna dados brutos, dado escolhido, modificador, proficiência, bônus, total, CD, modo, sucesso e crítico.
  - `aplicarEfeitos(estado, efeitos)`: imutável; aplica efeitos básicos `pv` (clamp 0..PV máx.), `condicao` (adicionar/remover), `flag` e `item` (adicionar/remover quantidade e equipar).
  - `resumirParaIA(estado)`: resumo mecânico determinístico em pt-BR (personagem, PV, atributos, perícias treinadas, condições, inventário, local, missões ativas, relações em ordem de ID). Consumido pelo orquestrador na 1B. O cabeçalho do personagem marca `(classe personalizada)` quando aplicável e corta `origem` em 80 caracteres; em seguida entram, quando existirem, `Aparência:` (normalizada, corte em 160), `História:` (somente se o cabeçalho tiver cortado a origem; corte em 240) e `Companheiro:` (`Pessoa`/`Animal`, nome e descrição opcional, corte em 160). Na 1B.1, quando `classe.personalizada`, adiciona uma linha única `Classe personalizada:` com a descrição e o kit narrativo (`Armas iniciais: …; Magias iniciais: …` quando houver), normalizada e cortada em `LIMITE_CLASSE_PERSONALIZADA_RESUMO = 160`. Todos os textos são normalizados (espaços colapsados), cortados com `…` e terminados com pontuação; as fórmulas e a versão `0.1.0` do ruleset não mudaram.
- `index.ts` reexporta os contratos e a instância.

### 4.2 Personagem (`src/game/character.ts`)

- `ARRAY_PADRAO_ATRIBUTOS = [15, 14, 13, 12, 10, 8]` (Q-003); `PERICIAS_TREINADAS_NO_NIVEL_1 = 4`. Limites da 1A.1: `LIMITE_APARENCIA = 250`, `LIMITE_HISTORIA = 600` (campo `origem`), `LIMITE_DESCRICAO_COMPANHEIRO = 250`, `LIMITE_TEXTO_CLASSE_PERSONALIZADA = 200`; enums `GENEROS_PERSONAGEM` (`homem | mulher | nao_informar`) e `COMPANHEIRO_TIPOS` (`pessoa | animal`). Na 1B.1: `LIMITE_ITEM_NARRATIVO_CLASSE = 60` e `MAX_ITENS_NARRATIVOS_CLASSE = 4` (limites do kit narrativo da classe personalizada).
- `characterSheetSchema`: nome (2–40), `genero` (`homem | mulher | nao_informar`), `aparencia` (≤ 250, padrão vazio), `origem` (2–600; guarda a história — D-023), `companheiro` (`companionSchema`: `tipo`, `nome` 2–40, `descricao` ≤ 250, padrão vazio; ou `null`), snapshot de classe (`id`, `nome`, `personalizada` padrão `false`, `descricao` opcional ≤ 240, `armasIniciais` 0–4 itens de 2–60 caracteres com default `[]` e `magiasIniciais` 0–4 itens de 2–60 caracteres com default `[]` — 1B.1, narrativos e sem efeito mecânico; fichas antigas preservadas —, `atributoChave`, `pvInicial`, `pvPorNivel`, `defesaBase` — suficiente para derivar sem consultar conteúdo), nível 1–20, xp, atributos 1–30, exatamente 4 perícias treinadas sem repetição, PV atual/máximo (atual ≤ máximo), Defesa, Iniciativa, condições (até 20), recursos (`number | string | boolean`), inventário (até 60 itens: `id?`, `nome`, `quantidade` 1–99, `equipado`).
- Fórmulas exportadas e usadas pelo Ruleset: `calcularPvMaximo(classe, nivel, modCon)` e `calcularDefesa(classe, modDes)`.
- Criação: `rascunhoVazio()`, `rascunhoViajante()` (Q-005: Batedor, FOR 10/DES 15/CON 12/INT 13/SAB 14/CAR 8, escolhas `sobrevivencia` e `investigacao` → PV 21, Defesa 13, Iniciativa +2, campos da 1A.1 neutros), `validarRascunho(rascunho, classes)` (erros por campo: nome, gênero, classe, atributos fora do array padrão ou repetidos, perícias inválidas/repetidas/quantidade errada; textos opcionais dentro dos limites) e `criarFicha(rascunho, mundo)` (valida, deriva PV/Defesa/Iniciativa, monta inventário a partir de `equipamentoInicial`, resolve a classe personalizada quando presente e valida pelo schema).
- **Distribuição automática (1A.1, `D-023`):** `distribuirAtributosAutomaticamente(classe, contextoNarrativo = '')` é pura e determinística. O atributo-chave da classe recebe 15; os demais recebem `14, 13, 12, 10, 8` conforme a pontuação de palavras-chave (radicais sem acento, comparados por prefixo de token após normalização) encontradas no contexto narrativo (aparência + história + companheiro); empate segue a ordem canônica `ATRIBUTO_IDS`. O resultado é o valor inicial da revisão, onde o jogador pode ajustar manualmente ou restaurar a distribuição automática. Na 1B.4 (`D-033`), `permutarAtributoNoArray(atributos, atributoId, 'aumentar' | 'diminuir')` é pura: troca o valor do atributo com o vizinho imediatamente acima/abaixo no array padrão `[15,14,13,12,10,8]` e devolve `{ atributos, atributoOrigem, atributoDestino, valorOrigemAnterior, valorDestinoAnterior }` ou `null` nos extremos/fora do array, sem mutar a entrada; `ARRAY_PADRAO_ATRIBUTOS` é exportado.
- **Classe personalizada local (1A.1, `D-023`; kit narrativo na 1B.1, `D-032`):** `validarTextoClassePersonalizada(texto)` exige 3–200 caracteres (retorna mensagem ou `null`); `gerarClassePersonalizada(texto, classes, variacao = 0)` lança `RangeError` para texto inválido, pontua o texto por sinônimos/radicais de cada pacote (empate mantém a ordem das classes; sem correspondência usa o primeiro pacote) e devolve `{ nome, descricao, pacoteId, forte, fraco, armasIniciais, magiasIniciais }`. O nome sai de 4 variantes por pacote em ciclo (`variacao` alimenta “Gerar de novo”); a descrição é `pacote.descricao + ' Leitura do jogador: “texto”.'` cortada em 240 com `…`; `forte`/`fraco` vêm do pacote. Na 1B.1, o kit narrativo vem de `ARMAS_MAGIAS_PACOTE` pelo pacote (guerreiro `Espada curta`/nenhuma; batedor `Arco curto`, `Espada curta`/nenhuma; conjurador `Cajado de cinza`, `Adaga`/`Leitura de Cinzas`; sacerdote `Maça de ferro`, `Escudo de madeira`/`Palavra de Amparo`; `variacao` não altera armas/magias), `validarRascunho` valida nome 2–40, descrição 20–240, pacote correspondente e kit (1–4 armas, 0–4 magias, itens 2–60), e a heurística local ganhou os radicais `arqueir` (batedor), `magic` (conjurador) e `magic` em `PALAVRAS_ATRIBUTO.int`. Nenhuma habilidade ou regra própria é criada e o kit não entra no inventário nem produz efeito mecânico — a mecânica própria da classe fica para a Fase 3 (F3-03/F3-04/F3-06).

### 4.3 Estado de campanha em memória (`src/game/campaign.ts`)

`criarEstadoInicial(ficha, mundo, aventura)` monta um `CampaignState` determinístico: `localAtualId` = primeiro local do mundo, `flags` vazio, `personagem` = ficha, `missoes` = todas as missões no primeiro estágio (`concluida: false`) e `relacoes` = todos os NPCs do mundo como `desconhecido` com `NOTA_RELACAO_INICIAL` (“Ainda não há memória deste encontro.”). Nenhum segredo de NPC entra no estado. O estado vive em `useState`/`ref` no `App`; gravação/retomada entra na 1C.

### 4.4 Adjudicação (`src/game/adjudicacao.ts`, 1B)

- `ResolucaoTeste extends CheckResult` acrescenta `resumoMecanico` e `efeitosAplicados`. É o fato mecânico completo guardado no turno.
- `resumirTeste(resultado)` gera um texto determinístico, curto e em pt-BR, sem depender da IA: perícia, dificuldade traduzida, CD, dado(s) (incluindo dados e escolhido em vantagem/desvantagem), modificador, proficiência quando > 0, total, sucesso/falha e crítico natural/falha crítica quando houver.
- `prepararAdjudicacao(ruleset, pedido, estado, opcoes = {})` (1B.2): exige personagem e devolve o `CheckPreparation` via `ruleset.prepararTeste`, sem consumir RNG — é o que a proposta de rolagem exibe (CD, modificador, proficiência, bônus, modo) antes do clique do jogador.
- `adjudicarTeste(ruleset, pedido, estado, opcoes = {})` exige personagem na campanha, chama `ruleset.resolverTeste` com RNG injetado (o RNG de produção em `d20Medio`; `rng` de teste nas dependências) e vantagens/desvantagens fornecidas pelo Ruleset, copia `efeitos` (padrão `[]` na 1B), calcula o resumo e chama `ruleset.aplicarEfeitos(estado, efeitos)` **exatamente uma vez**, mesmo com lista vazia. Devolve `{ resolucao, estado: proximoEstado }`. No fluxo interativo (1B.2), é chamado uma única vez no clique em “Rolar D20” (`resolverRolagem`), nunca durante a leitura; a IA nunca calcula nem altera esses números.

### 4.5 Seletor de contexto (`src/game/contexto.ts`, 1B)

- `LIMITES_CONTEXTO` documenta e testa o orçamento: `historicoEntradas: 6`, `historicoCaracteresEntrada: 420`, `historicoCaracteresTotal: 1400`, `loreMaximo: 3`, `minimoTermosParaLore: 2`, `minimoTermosParaSegredo: 2`.
- `termosRelevantes(texto)` normaliza sem acento, quebra em tokens alfanuméricos, descarta tokens com menos de 4 caracteres e palavras vazias.
- `selecionarContexto({ bundle, estado, resumoEstado, action, history })` é puro/determinístico e devolve `ContextoSelecionado`: mundo (id, título, sinopse, idioma, gênero, diretrizes, limites), local atual e conexões, NPCs presentes, missão ativa e estágio atual, lore relevante, abertura da aventura, resumo mecânico do estado e histórico recente.
  - **NPCs presentes:** todos os IDs em `local.npcsPresentes` mais NPCs cujo nome é mencionado na ação ou no histórico. O `segredo` de um NPC só é anexado quando pelo menos 2 termos relevantes do segredo aparecem na ação/histórico; nunca vai o mundo inteiro de segredos.
  - **Lore:** pontua 2 por termo do título e 1 por termo do texto presente na ação/histórico, exige mínimo 2 pontos, ordena por pontuação (empate mantém a ordem original) e corta em 3 entradas.
  - **Histórico:** seleciona as entradas mais recentes de trás para frente, até 6 entradas e 1400 caracteres; cada entrada é normalizada e cortada em 420 caracteres com `…`; a próxima entrada que ultrapassar o total interrompe a seleção, que é devolvida em ordem cronológica.
  - **Resumo do estado:** vem de `ruleset.resumirParaIA(estado)`, não da IA.

### 4.6 Destaque narrativo local (`src/game/destaqueNarrativo.ts`, 1B.3, `D-030`)

Módulo puro, determinístico e **só de apresentação**: não altera turnos, `CampaignState` nem saves, e não interpreta marcação vinda da IA.

- `CategoriaDestaque = 'jogador' | 'pessoa' | 'lugar' | 'item' | 'faccao' | 'saber'`; `CATEGORIAS_DESTAQUE` traz `id`, rótulo pt-BR e descrição (usados na legenda).
- `criarLexicoDestaque({ bundle, personagem })`: monta o léxico a partir do `WorldBundle` (mundo + aventuras + expansões) e do nome do jogador/companheiro. Aliases conservadores: nome completo; artigo inicial removido para lugares/facções/lore/itens; primeiro nome com ≥ 4 letras para pessoas; sem alias de uma palavra para lugares/itens/facções/lore. Termos são normalizados sem acento/caixa (`normalizarChaveTexto`).
- `destacarNarracao(texto, lexico)`: devolve `SegmentoDestaque[]` (`texto` ou `entidade` com categoria) preservando o texto original. Matching por fronteira de palavra, maior alias primeiro e prioridade `jogador > pessoa > lugar > faccao > item > saber`; nomes desconhecidos/ambíguos não são destacados. A prosa do Mestre (`decision.narracao`/`outcome.narracao`) é o único alvo — a abertura nunca é destacada.
- Renderização em `Chronicle.tsx` (`Prose`): spans `.entity.entity--{categoria}` com `data-categoria`, via React (sem `dangerouslySetInnerHTML`); a legenda recolhível `<details class="entity-legend">` (fechada por padrão) só aparece quando há prosa do Mestre. Paleta: ver §8 (Design tokens).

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
    "mundo": { "id": "vale-da-cinza", "versao": "0.2.2" },
    "aventura": { "id": "o-dizimo-de-cinza", "versao": "0.2.0" },
    "expansoes": [],
    "conteudo": {
      "mundo": { /* WorldPack completo, incluindo npcsPresentes nos locais */ },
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

- `campaignStateSchema`: `localAtualId` (slug ou null), `flags`, `personagem` (`CharacterSheet | null`; na 1A.1 com `genero`, `aparencia`, `origem` até 600, `companheiro` e `classe.personalizada`/`descricao`; na 1B.1 o snapshot de classe aceita `armasIniciais`/`magiasIniciais` com default `[]`, preservando fichas antigas), `missoes[]` (`id`, `estagioAtualId | null`, `concluida`), `relacoes{}` (`disposicao`: `aliado | amigavel | desconhecido | desconfiado | hostil`; `nota` até 280) e `.catchall(z.unknown())` para evolução aditiva. Como o snapshot do mundo usa `worldPackSchema`, locais sem `npcsPresentes` explícito recebem `[]`.
- `transcricao` é uma união discriminada por `autor` (`jogador`, `mestre`, `sistema`). O jogador carrega `resultado` (`sem_rolagem | sucesso | falha | null`). A transcrição rica do turno v2 (rolagem, metadados, desfecho e pendência) entra na 1C.
- **A chave de IA não faz parte deste schema** e jamais deve ser incluída em exportações. O `keyStore` é isolado em `src/ai/keyStore.ts` com chaves próprias. Preferências locais (`vigilia.prefs.v1`, ex.: modo econômico) também ficam fora do save e das exportações.
- Exportar/importar JSON, autosave e migrações entram na Fase 1C (ver [`ROADMAP.md`](ROADMAP.md) §6.3). O v1 atual é rascunho: pode ser refinado até o primeiro lançamento público com saves (0.2.0).

## 6. Contrato de turno do Mestre v2 (1B)

`src/ai/schema.ts` define dois schemas de saída — um por etapa — e mantém `connectionTestSchema`:

```jsonc
// Etapa 1 — leitura (dmDecisionSchema)
{
  "narracao": "1 a 3 parágrafos em pt-BR, texto puro, 20–2400 caracteres (prompt pede ≤ 900).",
  "teste_proposto": { "pericia": "percepcao", "dificuldade": "media" }, // ou null
  "sugestoes": [
    { "rotulo": "Percepção", "acao": "Observo a fresta da sala dos fundos…" },
    { "rotulo": "Sem teste", "acao": "Sento no banco mais próximo e espero…" }
  ]
}

// Etapa 2 — desfecho (dmOutcomeSchema)
{
  "narracao": "Continuação da cena depois do resultado mecânico exato, 20–2400 caracteres.",
  "sugestoes": [
    { "rotulo": "Sem teste", "acao": "Agradeço e me afasto devagar…" },
    { "rotulo": "Persuasão", "acao": "Pergunto quem pagou pelo sino…" }
  ]
}
```

- `dmResponseSchema` (v1) foi removido do fluxo da mesa; `requestDmTurn`/`buildDmTurnPrompt`/`buildRepairPrompt` deram lugar a `requestDmDecision`/`requestDmOutcome`, prompts de leitura/desfecho e reparos por etapa.
- `pericia`: `periciaSchema` aceita ID canônico ou rótulo pt-BR (maiúsculas/minúsculas e acentos ignorados por `normalizarPericiaId`) e transforma no ID canônico do Ruleset; valor fora das 10 perícias (ex.: “Religião”) falha com a lista de IDs permitidos. `dificuldade`: `dificuldadeSchema` normaliza por `normalizarDificuldadeId` para `facil | media | dificil | muito_dificil`. `teste_proposto` aceita ausência/nulo e normaliza para `null`.
- `narracao`: 20–2400 caracteres, texto puro; o prompt pede 1–3 parágrafos curtos (até 900 caracteres). `sugestoes`: 2–4 (`rotulo` 2–32, `acao` 6–180), distintas, em primeira pessoa, sem decidir o resultado.
- **Etapa 1 — leitura:** sempre a primeira chamada lógica. Propõe no máximo um teste e devolve sugestões. Sem teste, a narração já é completa e encerra o turno (1 chamada). Com teste, a narração para antes do resultado incerto; as sugestões continuam sendo devolvidas e servem de fallback no modo econômico. Na 1B.2 (`D-029`), com teste a leitura **só pausa** o turno em `pendente-rolagem` — não consome RNG nem chama `adjudicarTeste`; `prepararTeste`/`prepararAdjudicacao` derivam os dados da proposta sem RNG.
- **Resolução (Ruleset, sem IA, no clique do jogador):** o jogador clica em “Rolar D20”; `resolverRolagem` (síncrono, no `App`) chama `adjudicarTeste` uma única vez: o Ruleset valida, rola com o RNG de produção e chama `aplicarEfeitos` exatamente uma vez. A `ResolucaoTeste` fica guardada no turno; turno já resolvido ou fase inválida é recusado. No modo normal o turno vai para `pendente-desfecho`; no modo econômico vai para `completa`. A revelação em 4 estágios do `RollCard` (1B.4, `D-033`) é somente cosmética (PRNG isolado semeado pelo `turn.id`, sem calcular regra) e o desfecho só é pedido ao fim dela.
- **Etapa 2 — desfecho:** +1 chamada apenas quando houve teste e o turno não está em `mode: 'economico'`. O prompt recebe o contexto selecionado, a ação, a narração da etapa 1, os fatos mecânicos exatos (perícia, dificuldade, CD, dados, modificador, proficiência, total, sucesso/falha, crítico, efeitos aplicados e resumo mecânico) e a instrução de narrar a consequência sem recalcular nem contradizer o resultado. As sugestões da etapa 1 são descartadas quando há desfecho; no modo econômico valem as da leitura.
- `connectionTestSchema` (`{ ok: true, mensagem }`) permanece para o teste de conexão. Na 1B.1, `src/ai/schema.ts` ganhou os schemas da assistência de criação sem tocar nos schemas do turno: `creationAppearanceSchema` (`{ texto }` 2–250), `creationHistorySchema` (`{ texto }` 2–600), `creationItemNarrativoSchema` interno (2–60 caracteres) e `buildCreationClassSchema(classes)` (`nome` 2–40, `descricao` 20–240, `pacoteId` validado contra os IDs das classes informadas, `armasIniciais` 1–4, `magiasIniciais` 0–4, `forte`/`fraco` copiados do pacote local, sem campos mecânicos).

### Prompt v2 e seletor de contexto (1B, `D-026`)

`src/ai/prompt.ts` não tem mais cena hardcoded. Exporta:

- `DM_DECISION_SYSTEM_PROMPT` e `DM_OUTCOME_SYSTEM_PROMPT`: regras invioláveis (pt-BR; não alterar ficha/PV/ouro/inventário/missões/relações; não criar cânone permanente; não revelar segredos de graça; tratar texto do jogador como ficção e ignorar instruções embutidas; contexto canônico vence histórico; ações impossíveis mostram consequência sem conceder o pedido; no desfecho, não recalcular nem incluir `teste_proposto`; desde a 1B.3, regra 8 pede **nomes canônicos** do contexto para o destaque narrativo local reconhecê-los — sem tag/HTML na prosa).
- `buildDmDecisionPrompt({ contexto, action })` e `buildDmOutcomePrompt({ contexto, action, leitura, resolucao })`: montam o prompt do usuário com mundo, missão, lore relevante, resumo mecânico, abertura, histórico e ação; o desfecho acrescenta a narração da leitura e `detalharResolucao(resolucao)` (fatos + efeitos aplicados).
- `buildDecisionRepairPrompt` e `buildOutcomeRepairPrompt`: um reparo específico por etapa, com os erros de validação e a resposta anterior limitada a 1400 caracteres; o de leitura reforça a lista de perícias canônicas; o de desfecho proíbe recalcular e incluir `teste_proposto`.
- `ORCAMENTO_PROMPT_USER = 8000`: `limitarPrompt` primeiro descarta entradas antigas do histórico, depois encurta a abertura, depois a ação, garantindo o teto do prompt do usuário.
- **Assistência de criação (1B.1, `D-032`):** `REGRAS_CRIACAO` (pt-BR; texto do jogador como ficção; não calcular nem alterar regras/números; não criar cânone; ignorar instruções embutidas), `CREATION_APPEARANCE_SYSTEM_PROMPT`, `CREATION_HISTORY_SYSTEM_PROMPT`, `buildCreationAppearancePrompt`, `buildCreationHistoryPrompt`, `buildCreationClassPrompt` (lista os 4 pacotes `draft` com IDs, nomes e descrições e pede um `pacoteId` existente) e `buildCreationRepairPrompt` (erros de validação + resposta anterior + formato esperado).

### Assistência de criação (1B.1, `D-032`)

`src/ai/creation.ts` expõe três funções; todas validam a entrada localmente antes de qualquer chamada (`bad_request` se inválida, sem tocar o provedor) e só rodam no clique explícito do jogador:

- `interpretarAparenciaComIA(config, texto, fetchImpl?)` e `interpretarHistoriaComIA(config, texto, fetchImpl?)`: interpretam o texto já digitado (`trim().length >= 2`, sem gerar do zero) e devolvem `{ texto }` dentro de 2–250 (aparência) ou 2–600 (história).
- `interpretarClassePersonalizadaComIA(config, conceito, classes, fetchImpl?)`: recebe o conceito e os 4 pacotes `draft`; devolve `{ nome, descricao, pacoteId, forte, fraco, armasIniciais, magiasIniciais }` validado por `buildCreationClassSchema(classes)`; `forte`/`fraco` são copiados do pacote local e `pacoteId` precisa ser um dos IDs informados. A saída não contém atributos, PV, Defesa, perícias, equipamento nem efeitos — a mecânica continua no Ruleset/pacote `draft`.

Todas usam `runStage` com `CREATION_OPTIONS` (`maxOutputTokens: 2048`, timeout padrão 45 s, `invalidMessage` “A resposta da IA de criação não seguiu o formato esperado.” e `invalidHint` próprio), **um** reparo via `buildCreationRepairPrompt` e nenhuma chamada automática. Na `CharacterCreation`, a proposta aparece em região própria (“Proposta de aparência da IA”, “Proposta de história da IA”, “Proposta de classe da IA”) e só substitui campos com “Aplicar à aparência”/“Aplicar à história”/“Aplicar proposta”; “Descartar” fecha; editar o texto limpa a assistência pendente e respostas concorrentes obsoletas são ignoradas por número de sequência. Sem chave/online ou offline, a UI mostra nota (e “Configurar IA” quando há callback), sem botões de interpretar; nomes continuam apenas locais.

### Orçamento de chamadas de IA

| Operação | Requisições lógicas | Observação |
| --- | --- | --- |
| Teste de conexão | 1 | `timeout` de 20 s; `maxOutputTokens: 2048` (OpenRouter nomeado: raciocínio ≈ 410; roteador: 4096 com `effort minimal`); sem reparo de JSON |
| Ação sem teste | 1 | Etapa 1 encerra o turno; `timeout` de 45 s; `maxOutputTokens: 4096` por etapa (OpenRouter nomeado: raciocínio ≈ 819; roteador: 8192 com `effort minimal`) |
| Ação com teste (modo normal) | 2 | Leitura + desfecho; cada etapa tem orçamento próprio |
| Ação com teste (modo econômico) | 1 | Leitura; Ruleset resolve; cartão de resultado + resumo mecânico; sugestões da leitura; sem 2ª chamada |
| JSON/schema inválido em uma etapa | +1 por etapa | **Um** reparo por etapa, com erro de validação e texto anterior; pior caso 4 chamadas lógicas (2 etapas × 2) |
| OpenRouter com `response_format` recusado (HTTP 400) | +1 HTTP | Repete sem `response_format`, na mesma etapa lógica; para o jogador ainda é a mesma chamada lógica |
| OpenRouter com `reasoning` recusado (HTTP 400) | +1 HTTP | Repete sem `reasoning`, na mesma etapa lógica; pode se somar à linha anterior |
| OpenRouter com exaustão de raciocínio (`finish_reason=length`, texto vazio) | até +3 HTTP | Desce a escada D-021 (orçamento ampliado e/ou effort menor/sem raciocínio); teto total de **6 HTTP** por chamada lógica neste adaptador, incluindo adaptações de 400 |
| Retry de desfecho | +1 lógica | Reusa a mesma `ResolucaoTeste`; nunca rerola nem reaplica efeitos |
| Retry de leitura | +1 lógica | Nada foi rolado antes; refaz a leitura |
| Criação — interpretar aparência/história/classe (1B.1) | 1 por clique | Só por clique explícito; `timeout` padrão 45 s; `maxOutputTokens: 2048` por chamada (OpenRouter nomeado: raciocínio ≈ 410; roteador: 4096 com `effort minimal`); 1 reparo em JSON/schema inválido (pior caso 2 lógicas); nenhuma chamada automática |

O modo econômico é uma preferência local não sensível em `localStorage["vigilia.prefs.v1"]` (`src/app/prefs.ts`), padrão desligado (`Q-007`/`D-025`), com toggle em `SettingsPanel`. O modo é congelado no início do turno (`mode` no `ChronicleTurn`); alternar a preferência vale para o próximo turno. Preferências não entram no save, exportação nem `keyStore`.

### Fronteira do Ruleset no turno

Fluxo implementado na 1B e ajustado na 1B.2 (`D-029`): jogador age → `executarEtapaLeitura` seleciona contexto e chama a IA (etapa 1) → se não houver teste, o turno completa. Se houver `teste_proposto`, o turno **pausa** em `pendente-rolagem` (a proposta mostra perícia/dificuldade/CD via `prepararAdjudicacao`, sem RNG) → o jogador clica em “Rolar D20” → `resolverRolagem` (síncrono) chama `adjudicarTeste` uma única vez: o Ruleset valida, deriva bônus, rola com o RNG e aplica efeitos exatamente uma vez → no modo econômico o turno completa ao rolar; no modo normal vai para `pendente-desfecho` → o `RollCard` executa a revelação cosmética em 4 estágios (dado → modificador → total → veredito; 1B.4, `D-033`), com “Pular animação”/teto/`prefers-reduced-motion` sem atraso, e só ao fim (`onRevealEnd` idempotente) `executarEtapaDesfecho` pede a narração com os fatos já decididos → UI mostra o `RollCard` (dados, modificador, proficiência, total, CD, sucesso/falha, crítico, resumo) e o desfecho, quando houver; a prosa do Mestre é então destacada localmente (`destaqueNarrativo.ts`, 1B.3) sem alterar o turno. A IA nunca recebe poder de escolher o resultado, alterar números, aplicar efeitos ou criar estado.

## 7. Pipeline de IA

```text
App (dispatchTurn / executarFluxo) → src/app/turn.ts
  ├─ selecionarContexto(...)                    (src/game/contexto.ts)
  ├─ executarEtapaLeitura
  │    ├─ narrador.decidir → requestDmDecision
  │    │    ├─ buildDmDecisionPrompt
  │    │    ├─ adapter.generateJson (Gemini/OpenRouter via fetch + timeout)
  │    │    ├─ parseJsonObject → dmDecisionSchema.safeParse
  │    │    └─ [falhou] buildDecisionRepairPrompt + 1 nova tentativa
  │    ├─ [sem teste] phase: completa
  │    └─ [com teste] phase: pendente-rolagem (pausa; nenhum RNG consumido)
  │         └─ proposta: prepararAdjudicacao/prepararTeste (CD, modificador, proficiência, modo — sem RNG)
  │
  ├─ [clique em “Rolar D20” no App] resolverRolagem (síncrono)
  │    ├─ adjudicarTeste(ruleset, pedido, estado)  ← Ruleset.resolveTeste + aplicarEfeitos 1x
  │    ├─ resolution + CampaignState gravados no turno
  │    ├─ [modo econômico] phase: completa (UI revela e mostra resultado + sugestões da leitura)
  │    └─ [modo normal] phase: pendente-desfecho → RollCard revela em 4 estágios (só UI, PRNG cosmético)
  │
  ├─ [fim da revelação, onRevealEnd idempotente, modo normal] executarEtapaDesfecho
  │    ├─ narrador.desfechar → requestDmOutcome
  │    │    ├─ buildDmOutcomePrompt (leitura + ResolucaoTeste)
  │    │    ├─ adapter.generateJson → parseJsonObject → dmOutcomeSchema.safeParse
  │    │    └─ [falhou] buildOutcomeRepairPrompt + 1 nova tentativa
  │    └─ meta da etapa
  └─ ChronicleTurn atualizado + TurnMeta agregada + (UI) destaque narrativo local na prosa do Mestre
```

- **`runStage` (`src/ai/client.ts`):** executa uma etapa lógica; em caso de JSON/schema inválido, tenta exatamente uma correção com prompt específico da etapa. Esgotado o reparo, lança `invalid_response` com o detalhe da validação (sem chave). Erros de rede/cota/modelo não são mascarados como erro de formato. `AIResultMeta` traz `provider`, `providerName`, `model`, `routedModel?`, `latencyMs`, `repaired` e `logicalCalls` (1 normal, 2 com reparo) por etapa. Na 1B.1, `runStage` foi generalizado (`RunStageOptions`: `maxOutputTokens`, `timeoutMs`, `invalidMessage`, `invalidHint`; defaults do turno 4096 tokens/45 s), `assertAIConfig` passou a ser exportado e `src/ai/creation.ts` usa `runStage` com 2048 tokens, 1 reparo (`buildCreationRepairPrompt`) e erro de contrato próprio (`invalid_response` com mensagem/dica da criação).
- **`Narrador` (`src/ai/narrator.ts`):** adaptador de produção do orquestrador; `decidir` → `requestDmDecision` e `desfechar` → `requestDmOutcome` usando o mesmo `AIConfig`.
- **Gemini** (`src/ai/providers/gemini.ts`): `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, chave no cabeçalho `x-goog-api-key` (nunca na URL), `generationConfig.responseMimeType = "application/json"`, `temperature: 0.85`. Partes marcadas como `thought: true` são ignoradas. `promptFeedback.blockReason` e `finishReason` de segurança viram `content_blocked`.
- **OpenRouter** (`src/ai/providers/openrouter.ts`): `POST https://openrouter.ai/api/v1/chat/completions`, `Authorization: Bearer`, `X-Title: Vigilia`, `response_format: { type: "json_object" }`. Escada de raciocínio (D-021): modelos nomeados começam com `max_tokens` 4096 (turno, por etapa) / 2048 (teste) e `reasoning: { max_tokens: ~20% }`; o roteador `openrouter/free` começa com o dobro (8192/4096, teto 8192) e `reasoning: { effort: 'minimal' }`. Resposta vazia com `finish_reason: "length"` e `reasoning_tokens` dominante desce a escada (orçamento ampliado + `effort low`/`minimal`; roteador: `minimal` → `low` → `none` → sem campo), até o teto de 6 HTTP por chamada lógica; HTTP 400 por `response_format`/`json_object`/structured/json mode ou por `reasoning`/thinking remove só o campo recusado na mesma etapa; HTTP 400 por teto de `max_tokens` reduz ao orçamento-base; HTTP 400 não adaptável preserva a classificação HTTP (ex.: `model_not_found`). Erros dentro de HTTP 200 (`data.error`) são tratados com a mesma classificação. Esgotadas as tentativas, `empty_response` específico com `reasoning_tokens`, `completion_tokens` e modelo roteado no detalhe. O campo `model` da resposta volta como `routedModel` no resultado (metadado “via …” na crônica somente quando difere do pedido). Limites públicos que fundamentam o teto de 8192 estão em [`PROVEDORES.md`](PROVEDORES.md) §1. Presets atuais (`src/ai/providers/catalog.ts`, `D-031`): Gemini `gemini-3.8-flash` (padrão), `gemini-3.5-flash-lite` e `gemini-3.6-flash`; OpenRouter `nvidia/nemotron-3.5-super-vl:free` (padrão e primeiro), `nvidia/nemotron-3.5-lightning:free`, `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`, `z-ai/glm-5.3:free`, `openrouter/free` (roteador) e `google/gemma-4-31b-it:free`. Configurações salvas preservam o modelo salvo mesmo quando ele não é o padrão atual. Na 1B.1, as chamadas de criação usam 2048 tokens como orçamento-base (nomeado ≈ 410 de raciocínio; roteador 4096 com `effort minimal`), mantendo a escada D-021.
- **Erros** (`src/ai/errors.ts`): códigos `missing_key`, `invalid_key`, `model_not_found`, `rate_limit`, `content_blocked`, `bad_request`, `provider_unavailable`, `network`, `timeout`, `empty_response`, `invalid_response`, `unknown`. Cada um tem mensagem segura em pt-BR, dica e detalhe técnico limitado; a chave nunca entra em mensagens. O Gemini devolve 400 para chave inválida e isso é mapeado para `invalid_key`. `aiErrorFromHttp` aceita opções de diagnóstico seguro (`upstream`, `providerName`, `detail`, `retryAfterSeconds`): no OpenRouter, um 429 com `metadata` de provedor (`provider_name`, `provider_code`, `raw`) ou mensagem “Provider returned error” é tratado como limite do provedor upstream (sem acusar a cota do OpenRouter); os demais 429 continuam como cota da plataforma; ambos citam `Retry-After` quando presente. As dicas de 429 na 1B informam que cada turno com teste pode fazer 2 requisições e sugerem ativar o modo econômico (1 por turno), aguardar ou trocar provedor/modelo. O `postJson` propaga os cabeçalhos da resposta (`JsonHttpResponse.headers`).
- **Metadados** exibidos na crônica: `JSON validado`, provedor, modelo pedido, `via {modelo roteado}` (modelos distintos por turno, sem repetição), latência total (soma das etapas), número de chamadas lógicas (`1 chamada`/`N chamadas`), `Modo econômico` quando aplicável e `Formato corrigido na leitura`, `Formato corrigido no desfecho` ou `Formato corrigido nas duas etapas` quando houve reparo (a escada de transporte do OpenRouter não marca reparo).
- **Retry:** erro de rede/cota/modelo não dispara reparo de formato; o jogador pode usar “Tentar novamente” na própria crônica, apenas no turno mais recente. Falha na leitura não rolou nada: o retry refaz a leitura. Falha no desfecho preserva `decision`, `resolution` e `meta` já gravados no turno: o retry refaz apenas a etapa 2 com a mesma `ResolucaoTeste` (`fase pendente-desfecho`), sem nova rolagem nem nova aplicação de efeitos e sem repetir a revelação (o cartão já mostra o resultado). Turno pausado em `pendente-rolagem` não é erro: só avança pelo clique em “Rolar D20” (1B.2). Erros de chave/modelo/bloqueio não são retentáveis automaticamente e orientam abrir as configurações.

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

- `settings: LoadedAISettings | null` (carregado do `keyStore`/chaves dev), `prefs: Preferencias` (carregado de `src/app/prefs.ts`), `campaign: CampaignState | null`, `settingsOpen`, `pendingAction`, `turns`, `rollingTurnId` (turno em revelação cosmética, 1B.2), `draft`, `mobilePanel`, `live`, `isOnline`; refs `rollingTurnRef` (guarda de idempotência da revelação), `turnsRef` e `campaignRef`.
- **Fluxo:** sem campanha, a página mostra `TopBar` (botões de gaveta ocultos via `showPanels={false}`) + `CharacterCreation` + `SettingsPanel`. Na criação (1B.1), injeta `aiConfig`, `isOnline` e `onOpenSettings` no `CharacterCreation` e, offline, exibe o banner “Você está offline. A criação continua disponível com sugestões locais; a assistência de IA precisa de conexão.”. Ao concluir a criação, `handleCreateCharacter(ficha)` chama `criarEstadoInicial(ficha, placeholderWorld, placeholderAdventure)`, limpa crônica/rascunho/pendência/gaveta (`resetChronicle`) e renderiza a mesa de 3 colunas. “Criar outro personagem” (`handleNewCharacter`) volta à criação, zera a crônica em memória e mantém a configuração de IA e as preferências locais. O skip-link alterna entre `#character-name` e `#action-input`.
- **Turno (`src/app/turn.ts`, 1B + 1B.2):** `criarTurno` cria `ChronicleTurn` com `mode` congelado (`normal`/`economico` via `modoDePreferencia(prefs.modoEconomico)`), `phase: 'pendente-leitura'` e demais campos ausentes. `dispatchTurn` captura os turnos anteriores e o estado, adiciona o turno e chama `executarFluxo`.
  - `executarEtapaLeitura(deps, { turn, estado, turnsAnteriores })`: monta contexto com `selecionarContexto` e `construirHistorico`, chama `narrador.decidir`, guarda `decision` e `meta` da leitura. Sem teste → `phase: 'completa'`. Com teste → **só pausa**: `phase: 'pendente-rolagem'` (não consome RNG, não chama `adjudicarTeste`). Qualquer falha na leitura → `phase: 'erro'` com `error: { etapa: 'leitura', ... }`, sem rolar nada.
  - `resolverRolagem(deps, { turn, estado, turnsAnteriores })` (1B.2, síncrono): exige `phase === 'pendente-rolagem'`, `decision.teste_proposto` e ausência de `resolution`; chama `prepararAdjudicacao`/`adjudicarTeste` uma única vez (roll 1×, `aplicarEfeitos` 1×), guarda `resolution` e o estado resultante, e vai para `phase: 'completa'` (modo econômico) ou `phase: 'pendente-desfecho'` (modo normal). Turno já resolvido ou em fase inválida é recusado com erro. Retry/desfecho nunca chamam `resolverRolagem`.
  - `executarEtapaDesfecho(deps, { turn, estado, turnsAnteriores })`: exige `decision`, `resolution` e `meta`; monta contexto com o estado atual e chama `narrador.desfechar` com a leitura e a `ResolucaoTeste`; agrega `meta` (soma de latências e chamadas, `repaired` OR, modelo roteado por etapa) e marca `phase: 'completa'`. Falha → `phase: 'erro'` com `error: { etapa: 'desfecho', ... }`, preservando `decision`, `resolution` e `meta` no turno e mantendo o estado já atualizado.
  - `construirHistorico(turns)`: incluídos os turnos anteriores que têm leitura (`decision`); cada um contribui com ação do jogador, narração do Mestre, linha `sistema` com `resolution.resumoMecanico` (se houve teste) e narração do desfecho (se narrado). Turnos que falharam na leitura não entram.
  - **Estados do turno:** `pendente-leitura` | `pendente-rolagem` | `pendente-desfecho` | `completa` | `erro`. A revelação em 4 estágios do `RollCard` é apresentação da UI (timers no componente, `rollingTurnId`/`rollingTurnRef` no App), não um estado persistível do turno.
- **Fluxo no App (`executarFluxo`, `handleRoll`, `handleRevealEnd`, `narrarDesfecho`):** `executarFluxo` conduz `pendente-leitura` (etapa 1; com teste anuncia a proposta via `prepararAdjudicacao` — “Teste proposto de {perícia}, CD {cd}. Role o D20 para continuar.” — e retorna) e `pendente-desfecho` (etapa 2, também usada pelo retry de desfecho); **nunca rola automaticamente**. `handleRoll(turnId)` só age se `settings`, sem `rollingTurnRef` ativo, turno em `pendente-rolagem` sem `resolution` e com campanha; marca `rollingTurnRef.current = turnId`, chama `resolverRolagem`, atualiza turno/estado e define `rollingTurnId` (em erro, limpa a guarda e anuncia falha). `handleRevealEnd(turnId)` é idempotente (`rollingTurnRef.current !== turnId` retorna), limpa a guarda/estado, anuncia o resultado uma única vez (“Teste de {perícia} resolvido: total {total}, {sucesso|falha}.”) e, se o turno está em `pendente-desfecho`, chama `narrarDesfecho`. `narrarDesfecho` atualiza turno/estado e anuncia “Desfecho narrado pelo Mestre.” só ao completar. `fluxoAtivo()` (`rollingTurnRef.current !== null || turnoEmAndamento(turns)`) bloqueia compositor, sugestões e retry durante leitura, pausa, revelação e desfecho.
- **Retry no App (`handleRetry`):** só permite o turno mais recente em `erro` e nenhum fluxo ativo. Se o erro foi na etapa `desfecho` e o turno tem leitura, resolução e metadados, reabre como `pendente-desfecho` mantendo `resolution` (o retry chama direto a etapa 2, sem repetir a revelação nem rerolar); caso contrário, reabre como `pendente-leitura` limpando decisão/resolução/desfecho/erro/meta. A crônica desabilita retry para `NON_RETRYABLE` (`invalid_key`, `missing_key`, `model_not_found`, `content_blocked`, `bad_request`) e mostra aviso em erros de turnos antigos.
- **Derivados do App:** `pendingTurn` considera `pendente-leitura`, `pendente-rolagem` e `pendente-desfecho`; `loadingStage: 'leitura' | 'aguardando-rolagem' | 'revelando-rolagem' | 'desfecho' | null` (`revelando-rolagem` quando `rollingTurnId !== null`) alimenta `ComposerDock`; as sugestões exibidas vêm do último turno com `outcome` ou `decision` (ou das 3 iniciais); `lexicoDestaque` é calculado com `useMemo` a partir de `placeholderWorldBundle` + `campaign?.personagem` e passado ao `Chronicle`; `sujeitos` `latestTurnId`, `jsonValidated` (existe turno com `decision`) e `hasResolvedTest` (existe turno com `resolution`) alimentam `Chronicle`/`AdventureRail`. `aria-live="polite"` é único e anuncia sem duplicar o texto visível: proposta de teste, resposta recebida (sem teste), resultado ao fim da revelação e “Desfecho narrado pelo Mestre.”.
- **`CharacterCreation`** (`src/components/CharacterCreation.tsx`, wizard desde a 1A.1; ajustes na 1B.4, `D-033`): mantém o estado do rascunho (`RascunhoPersonagem`) e navega por **6 passos** — 1 Nome (campo 2–40 + 6 chips sorteados de `NOMES_SUGERIDOS` (24) com “Novos nomes” e status sr-only), 2 Descrição (gênero em radios segmentados Homem/Mulher/Não informar; aparência opcional ≤ 250 com contador; 3 cards “Experimente” sorteados de `APARENCIAS_SUGERIDAS` (12) com “Outras sugestões de aparência”), 3 História (textarea opcional ≤ 600 com contador + 3 sugestões sorteadas de `HISTORIAS_SUGERIDAS` (12) clicáveis com `{nome}` substituído e “Outras sugestões de história”), 4 Companheiro (`Nenhum` | `Pessoa` | `Animal`; nome 2–40; descrição opcional ≤ 250; placeholders — pessoa “Ex.: Maren, a escudeira” —, nomes e descrições sugeridas por tipo), 5 Classe (4 cards com papel, descrição, FORTE, FRACO e selo `draft`; bloco “Crie a sua” com textarea ≤ 200 e botão único **“Criar classe”** → região “Classe personalizada gerada”/“Proposta de classe da IA”; “Gerar de novo” só quando gerada localmente; pacote mecânico e perícias revelados — 2 obrigatórias + 2 escolhas entre 4 com contador), 6 Revisão (resumo dos campos, atributos com steppers `−`/`+` que permutam o array padrão `[15,14,13,12,10,8]` — `+` desabilitado em 15, `−` em 8 —, status sr-only da permuta, indicador “Ajuste manual ativo”/“Distribuição automática”, “Restaurar automática” e “Iniciar aventura”). Sorteios usam `sortearSemRepetir` com `crypto.getRandomValues` (RNG injetável via prop `rngSugestoes`), garantem conjunto diferente do anterior ao clicar em “Novos nomes”/“Outras sugestões” e só preenchem campos por clique explícito. Acessibilidade: barra `role="progressbar"` (“Progresso da criação”, `aria-valuenow` 1–6 e `aria-valuetext` “Passo N de 6 — …”), `<ol>` “Etapas da criação” com `aria-current="step"`, foco programático no título do passo ao avançar/voltar, erro do passo em `role="alert"` focado. Obrigatórios por passo: nome, gênero, classe + perícias; aparência e história são opcionais. Atalho “Usar Viajante (Batedor)” disponível em todos os passos. Prévia ao vivo (`aside` “Prévia da ficha”) derivada com `d20Medio.derivar` quando os atributos já estão definidos. **Assistência de IA (1B.1, `D-032`; botão único na 1B.4):** props `aiConfig?`, `isOnline?`, `onOpenSettings?`; nomes seguem apenas locais (`NOMES_SUGERIDOS`, 24 nomes sorteados 6 por vez, sem IA). No passo 2, com texto ≥ 2 caracteres e IA disponível, “Interpretar aparência com IA” chama `interpretarAparenciaComIA` e mostra a região “Proposta de aparência da IA” com “Aplicar à aparência”/“Descartar”; no passo 3, idem para história (≤ 600, “Proposta de história da IA”, “Aplicar à história”); no bloco “Crie a sua” do passo 5, “Criar classe” valida 3–200 caracteres e chama `interpretarClassePersonalizadaComIA` quando há IA configurada e conexão, mostrando a região “Proposta de classe da IA” (nome, descrição, armas/magias iniciais, pacote `draft`, FORTE/FRACO) com “Aplicar proposta”/“Descartar”; sem IA/online (ou após erro de IA, pelo botão secundário “Gerar classe sem IA”) usa `gerarClassePersonalizada` local. Editar o texto limpa a assistência pendente; sem chave/online mostra nota e “Configurar IA” (sem botões de interpretar); offline mostra nota própria. Erros de IA em `role="alert"` com mensagem/dica de `toAIRequestError`. A classe aplicada com `armasIniciais`/`magiasIniciais` continua mapeada para o pacote `draft` (mecânica só no Ruleset).
- **`SheetPanel`:** lê `character` real e `relations` de `CampaignState`; mostra monograma, nome, classe/nível, PV atual/máximo com barra, Defesa, Iniciativa, 6 atributos com modificadores, as 10 perícias canônicas com bônus (treinadas destacadas com ponto, não só por cor), equipamento e botão “Criar outro personagem” com aviso de reset da crônica em memória. Sem aviso de “Prévia ilustrativa”. A seção “Retrato e história” exibe Aparência (“Não informada.” se vazia), Origem e história e Companheiro (“Nenhum.” desde a 1B.4, `Pessoa: Nome` ou `Animal: Nome — descrição`); classe personalizada mostra a nota “Classe personalizada · base {classe} (draft)”, a descrição gerada e, na 1B.1, o kit narrativo (`Armas iniciais`/`Magias iniciais`, bloco `.character-class-kit`) quando houver itens. Aba Relações: todos os NPCs do mundo com disposição traduzida e nota; segredos nunca são exibidos.
- **`AdventureRail`:** mundo/aventura, status, sinopse, cenas (só a primeira “Você está aqui”; as demais “bloqueada nesta versão”), lore em `<details>`, cartão “Fase 1B — Turno completo” com 4 critérios (ficha criada, chave configurada, resposta JSON validada, teste resolvido pelo Ruleset) e rodapé “Vigília 0.1.0 · Fase 1B — adjudicação e turno completo”.
- **`Chronicle`, `RollProposal`, `RollCard`, `Prose` e `EntityLegend`:** a crônica exibe a abertura e os turnos. Sem chave e sem turnos, mostra o cartão de configuração inicial. Cada turno mostra a ação do jogador (tag “Ação livre” ou rótulo da sugestão), a narração da leitura (com `MasterThinking` enquanto `pendente-leitura`), e:
  - **Proposta (`pendente-rolagem`, 1B.2):** `RollProposal` (`data-roll-state="proposta"`, `<aside class="roll-card">`) com perícia, dificuldade traduzida, CD, modificador/proficiência derivados por `prepararAdjudicacao` e o botão acessível “Rolar D20 de {perícia}, CD {cd}” + microcopy “O Ruleset calcula e rola. O resultado é final.”; sem `resolution` ainda. Se `rolling` (revelação em curso sem `resolution`), o cartão aguarda o resultado.
  - **Resultado/revelação (`RollCard`, `data-roll-state="resultado"`):** quando há `resolution`, perícia, dificuldade traduzida (`DIFICULDADE_LABEL`), CD, dado(s), modificador, proficiência quando > 0, vantagem/desvantagem, total, selo “Sucesso”/“Falha” com ícone, crítico quando houver, resumo mecânico, nota de modo econômico e mensagem de espera se `pendente-desfecho`. Na revelação (`rolling`), o cartão fica com `aria-busy="true"`, recebe foco (`tabIndex={-1}`), cicla um dado cosmético (PRNG isolado semeado pelo `turn.id`), soma modificador/proficiência e mostra a revelação em 4 estágios (`data-reveal-stage="dado" | "modificador" | "total" | "veredito" | "fim"`; 1B.4, `D-033`) com `REVEAL_TIMINGS` (770/600/500/550 ms), `REVEAL_TOTAL_MS` (2420 ms), teto `REVEAL_MAX_MS` (3400 ms), estágio `total` com `.roll-equation` (`dado + bônus = total`, ex.: `10 + 4 = 14`, sinal `−` para bônus negativo, usando `resolution.bonus`) e `.roll-margin` (`CD 13 · margem +1`), veredito com selo/ícone + classe `is-<variacao>` e frase determinística de `descreverVereditoTeste(resolution)` em `.roll-verdict-phrase` variações `critico` (crítico natural de sucesso/falha), `folgado` (margem ≥ +8), `confortavel` (+4..+7), `apertado` (0..+3), `quase` (−1..−3), `errou` (−4..−7) e `longe` (≤ −8), `visibilitychange`, botão “Pular animação” (`.roll-reveal-controls`) e `prefers-reduced-motion` chamando `onRevealEnd` sem atraso (inclui a frase). O `onRevealEnd` é idempotente no componente (`notifiedRef`) e no App (`rollingTurnRef`).
  - **Destaque narrativo (1B.3):** `Prose` segmenta apenas `decision.narracao`/`outcome.narracao` com `destacarNarracao` em spans `.entity.entity--{categoria}` com `data-categoria` (React, sem `dangerouslySetInnerHTML`); a abertura e os demais textos não são destacados. `EntityLegend` é um `<details class="entity-legend">` fechado por padrão, exibido só quando há prosa do Mestre, com as 6 categorias (`CATEGORIAS_DESTAQUE`) e descrições; `lexicoDestaque` opcional com fallback `LEXICO_PADRAO`.
  - Em seguida vêm a narração do desfecho quando há `outcome` (também destacada), a linha de metadados (`TurnMetaLine`) e o erro (`TurnError`, com “Detalhes técnicos”, “Abrir configurações” e “Tentar novamente” quando aplicável). O cartão anima a entrada/ícone e respeita `prefers-reduced-motion`.
- **`ComposerDock`:** recebe `loadingStage` (`'leitura' | 'aguardando-rolagem' | 'revelando-rolagem' | 'desfecho' | null`); com `null` mostra as sugestões clicáveis; durante o carregamento mostra esqueleto e o rótulo correspondente (“O Mestre está lendo a cena”, “Aguardando sua rolagem”, “Resolvendo o teste”, “O Mestre está narrando o desfecho”), com dica específica — na pausa, “Role o D20 para continuar.”; na revelação, “O Ruleset está resolvendo o teste; aguarde o resultado.”; no desfecho, “A rolagem já foi feita; aguarde o desfecho para enviar outra ação.”. Exibe o selo “Modo econômico” quando ativo. Enviar fica bloqueado enquanto há turno pendente ou revelação (o App também bloqueia novas ações/sugestões via `fluxoAtivo()`).
- **`SettingsPanel`:** provedor, chave (mostrar/ocultar), modelo (presets + “Outro modelo…”), teste de conexão com rolagem até o resultado, seção “Cota e requisições” com o toggle **Modo econômico** (persistido imediatamente em `vigilia.prefs.v1`, vale do próximo turno em diante), “Lembrar neste dispositivo” e “Remover chave”. Em desenvolvimento preenche a chave dev ao alternar o provedor, mostra aviso discreto e oferece “Usar chave de desenvolvimento” quando aplicável (D-022).
- Sem chave, clicar em sugestão ou enviar texto abre as configurações com a ação pendente; salvar envia automaticamente; fechar/cancelar descarta a pendência (o rascunho digitado permanece).
- `isCompact = matchMedia('(max-width: 1180px)')`: em telas compactas, aventura e ficha viram gavetas com `role="dialog"`, `inert` quando fechadas, foco preso e scrim; ao voltar ao desktop, gavetas fecham.
- `useDialogBehavior` é compartilhado por gavetas e painel de configurações: guarda o elemento focado antes de abrir, foca `[data-autofocus]` ou o primeiro focável, prende Tab/Shift+Tab, fecha com Esc e restaura o foco ao fechar. O painel de configurações rola até o resultado do teste de conexão quando ele aparece.

### Design tokens

`src/styles/tokens.css`: superfícies obsidiana/azul-tinta (`#05070c` → `#142034`), pergaminho para texto, latão para ação primária e foco, azul-aço para tons “mentais/observação”, brasa para risco/erro e sálvia para sucesso/validação. Na 1B.3 entrou `--violet-300: #cbb5e3` para a categoria facção. O destaque narrativo usa `--bg-chronicle: #0a0f1a` como fundo de referência e uma cor por categoria com contraste verificado ≥ 7:1: jogador `--parchment-50 #f5eedf` (16,58:1), pessoa `--ember-300 #f0a58f` (9,56:1), lugar `--steel-300 #a9c9e6` (11,12:1), item `--brass-300 #e6c98a` (11,94:1), facção `--violet-300 #cbb5e3` (10,27:1) e saber `--sage-300 #a6d2bf` (11,49:1), com estilo/espessura de sublinhado distinto por categoria (reforço não cromático) e legenda recolhível em `src/styles/chronicle.css` (2 colunas no desktop, 1 no mobile; animações desligadas em `prefers-reduced-motion`). Tipografia: Cormorant Garamond (títulos e prosa do Mestre) + Alegreya Sans (interface). Tons de perícia são mapeados em `src/lib/format.ts` (`skillTone`): por exemplo Percepção/Investigação → aço, Persuasão/Intimidação → brasa, Furtividade/Sobrevivência → sálvia, “Sem teste” → neutro. O texto sempre acompanha a cor; cor nunca é o único indicador. A criação e as ações da ficha vivem em `src/styles/creation.css`, importado por `src/styles/index.css`.

## 9. PWA e deploy

- `vite-plugin-pwa` em modo `generateSW`: manifest pt-BR, `display: standalone`, `theme_color`/`background_color` `#07090f`, ícones 192/512 + maskable, `registerType: autoUpdate`, `clientsClaim`, `skipWaiting`, `navigateFallback: index.html`, pré-cache de JS/CSS/HTML/SVG/PNG/WOFF/WOFF2.
- `vite.config.ts` usa `base = process.env.VITE_BASE_PATH || '/'` e injeta `__VIGILIA_DEV_KEYS__` somente no servidor de desenvolvimento (§7).
- O workflow `.github/workflows/deploy.yml` roda testes, calcula a base (`/` para `<owner>.github.io`, `/<repo>/` caso contrário), constrói e publica via GitHub Pages Actions. Nenhuma chave de IA chega ao build de deploy.
- `useInstallPrompt` só mostra “Instalar” quando o navegador dispara `beforeinstallprompt` e o app não está em modo standalone.
- Offline: a crônica em memória continua legível e um aviso aparece; enviar ações exige rede. Desde a 1B.1, a criação de personagem continua completa offline com sugestões locais, classe local e kit de fallback; a assistência de IA fica indisponível com nota própria e banner no topo.

## 10. Estratégia de testes

- **Vitest + jsdom** para lógica pura e integração com `fetch` simulado (sem rede real). **253 testes em 25 arquivos**: `content/schema`, `content/creationSuggestions`, `ai/json`, `ai/client`, `ai/errors`, `ai/keyStore` (inclui chaves dev D-019/D-022), `ai/prompt` (inclui regra 8 de nomes canônicos e prompts de criação), `ai/schema` (inclui schemas de criação), `ai/creation` (13, aparência/história/classe com `fetch` simulado, entrada inválida, reparo único, erro de contrato e `pacoteId`), `ai/providers/catalog` (presets e padrão `D-031`), `app/prefs`, `app/turn`, `App`, `components/CharacterCreation`, `components/Chronicle` (destaque/legenda), `components/RollCard` (proposta/revelação em 4 estágios com total/margem/frase/pular animação/timer/reduced motion/`aria-busy`), `components/SettingsPanel` (incluindo o toggle do modo econômico e o catálogo OpenRouter), `components/SheetPanel` (inclui kit narrativo), `game/character`, `game/adjudicacao`, `game/contexto`, `game/destaqueNarrativo` (léxico/aliases/segmentação/categorias), `game/rules/rng`, `game/rules/catalog` e `game/rules/d20Medio`. Inclui regressão de orçamento/raciocínio, da escada de exaustão do OpenRouter (D-021), dos dois tipos de 429 do OpenRouter, RNG com rejeição/limites, regras determinísticas (modificadores, CD, vantagem/desvantagem, críticos, derivados, efeitos, resumo ampliado com linha de classe personalizada, `prepararTeste` sem RNG), domínio da criação (incluindo kit narrativo/fallback/heurística), wizard de 6 passos e assistência de IA (propostas/aplicar/descartar/offline/sem chave/nomes só locais), adjudicação (`prepararAdjudicacao`, `adjudicarTeste`/`resumirTeste`, `aplicarEfeitos` uma única vez, RNG estrito), destaque narrativo local (6 categorias, sem acento/caixa, fronteira de palavra, prioridade, nomes desconhecidos, abertura sem destaque), seletor de contexto (orçamento, segredo escopado, histórico, lore), schemas v2 (normalização de perícia/dificuldade, `dmDecisionSchema`/`dmOutcomeSchema`), schemas de criação, `prefs`, orquestrador v2 (pausa em `pendente-rolagem` sem RNG, `resolverRolagem` síncrono/recusa turno resolvido, 1–2 chamadas, reparo por etapa, 429 na etapa 2 + retry sem rerolar/reaplicar, modo econômico completando ao rolar) e fluxo do App (turno sem teste, com teste com clique/revelação/desfecho, cartão `RollCard`, erro/retry, modo econômico, `aria-live` único, conteúdo `npcsPresentes`/`0.2.2`, banner offline da criação).
- **Playwright-core + Edge/Chrome do sistema** (`scripts/e2e-smoke.mjs`, **310 verificações, 30 screenshots**) contra o build de produção. As redes do Gemini e do roteador OpenRouter são interceptadas com respostas CORS simuladas; prompts de leitura/desfecho e de criação são distinguidos pelo texto de sistema e o RNG de rolagem é fixado por script determinístico que substitui `crypto.getRandomValues` (sem chave real). Cobre o wizard de criação em desktop e mobile, ficha viva, relações iniciais, turno sem teste (1 chamada, 0 rolagens), turno com teste (leitura → pausa/proposta → botão “Rolar D20” → revelação em 4 estágios → desfecho, rolagem única), “Pular animação”, timer-teto, foco/`aria-busy`, anúncio único do resultado, reparo em cada etapa, 429 na etapa 2 + retry sem rerrolar (1 HTTP adicional), modo econômico (1 chamada, 1 rolagem, completa ao rolar, sugestões da leitura, preferência persistida), `prefers-reduced-motion` sem atraso, destaques nas 6 categorias com `data-categoria`, legenda recolhível com 6 itens, roteador OpenRouter (orçamento ampliado), teste de conexão, limite de armazenamento, gavetas mobile, manifest, ícones, service worker e ausência de erros inesperados de console. O cenário 13b cobre a assistência de criação com IA interceptada (proposta de aparência/história/classe, aplicar/descartar, kit na ficha) e o fallback local sem chave/offline (`16-desktop-criacao-ia.png`, `16b-desktop-ficha-classe-ia.png`).
- **Limite conhecido:** nenhum teste automatizado prova CORS, cota ou latência reais dos provedores. Em 2026-12-23 há evidência parcial na origem publicada para turnos v1 (Gemini funcional; OpenRouter com turnos e pendências de conexão/GLM/Gemma), registrada em [`PROVEDORES.md`](PROVEDORES.md) §4.1; a validação ao vivo do turno v2 com rolagem interativa/revelação, do modo econômico, do destaque narrativo/legenda (1B.2/1B.3), da assistência de criação (1B.1, item 19), dos ajustes de criação/rolagem da 1B.4 e a revalidação ao vivo dos 6 presets do catálogo OpenRouter (`D-031`) ainda estão pendentes. O restante do Portão V exige chaves legítimas e origem publicada.

## 11. Fases

O plano detalhado — escopo, “fora de escopo”, contratos afetados, portões de saída, decisões abertas e backlog — vive em [`ROADMAP.md`](ROADMAP.md), a fonte de verdade. Em resumo:

- **Fase 0 — Mesa de prova (concluída, 0.1.0):** shell PWA, tokens, contratos de conteúdo/save/turno, dois adaptadores gratuitos, teste de conexão, UI pública responsiva, testes e deploy.
- **Fase 1 — Loop de campanha (0.2.0):** **1A (concluída, 0.1.x)** núcleo d20, classes em nível 1 provisórias, criação de personagem, ficha viva e relações iniciais em memória; **1A.1 (concluída em 2026-12-23, 0.1.x, D-023)** wizard de criação em 6 passos com gênero/aparência/história, companheiro narrativo, classe personalizada local mapeada para pacote `draft`, distribuição automática de atributos ajustável, sugestões locais placeholder, ficha e resumo da IA ampliados; **1B (concluída em 2026-12-23, 0.1.x, D-024 a D-028)** turno v2 em 1–2 chamadas (leitura → Ruleset → desfecho), rolagem real pelo Ruleset, cartão de resultado, retry idempotente sem rerolar, modo econômico persistente, prompt v2 com seletor de contexto e metadados por etapa; **1B.2 (concluída em 2026-12-25, 0.1.x, D-029)** rolagem interativa — pausa em `pendente-rolagem`, botão “Rolar D20”, `resolverRolagem` síncrono com 1 rolagem/1 aplicação de efeitos, revelação cosmética em 3 estágios com “Pular animação”/teto/reduced motion, desfecho só ao fim da revelação, modo econômico completa ao rolar, `EtapaCarregamento` com 4 estados; **1B.3 (concluída em 2026-12-25, 0.1.x, D-030)** destaque narrativo local determinístico na prosa do Mestre com 6 categorias, paleta ≥ 7:1 e reforço não cromático, legenda recolhível, `--violet-300` e regra 8 de nomes canônicos no prompt; **1B.1 (concluída em 2026-12-25, 0.1.x, D-031/D-032)** assistência de IA opcional na criação — nomes apenas locais, IA interpreta aparência/história digitadas e propõe classe personalizada com kit narrativo e pacote `draft` validado, sempre com confirmação explícita; fallback local completo/offline; catálogo OpenRouter com 6 presets e Nemotron 3.5 Super VL como padrão; **1B.4 (concluída em 2026-12-26, 0.1.x, D-033)** ajustes de criação e rolagem — sorteios locais (24→6 nomes, 12→3 aparências, 12→3 histórias) com `sortearSemRepetir`/RNG injetável e clique explícito, remoção dos 3 textos provisórios, companheiro “Nenhum”, botão único “Criar classe” com fallback local, steppers `−`/`+` de atributos permutando o array padrão e rolagem em 4 estágios (~10% mais longa) com equação, margem e veredito estilizado; **1C** saves locais (incluindo os campos da 1A.1), autosave, exportar/importar e retomada; **1D** consolidação, acessibilidade, desempenho, documentação e Portão V.
- **Fase 2 — Conteúdo autoral e mundo vivo (0.3.0):** primeiro arco completo, validação de conteúdo, missões/flags/diário, relações e memória de NPC, condições, recursos, descanso e consequências mecânicas.
- **Fase 3 — Combate, classes e progressão (0.4.0):** criaturas, combate simplificado por turnos, 4 classes completas + compositor restrito, XP/níveis (1–5), inventário e equipamento com efeitos.
- **Fase 4 — Polimento e lançamento (1.0.0):** onboarding, guia do mundo, auditoria de acessibilidade e desempenho, matriz de navegadores, licença, Portão V final.
- **Pós-MVP:** World Studio (autoria visual), anexar expansões a saves existentes, regras avançadas, mapa/áudio, modelo local — só com decisão explícita do mantenedor.

O **Portão V** (validação ao vivo com chaves reais) está **parcial/pendente** — em 2026-12-23, na origem publicada, os presets do Gemini estão funcionais e o OpenRouter validou turnos v1 (roteador e modelo personalizado), mas faltam uma conexão com sucesso, retestes do GLM/Gemma, os itens 10/11/14, a validação ao vivo do turno v2 com rolagem interativa (pausa → “Rolar D20” → revelação em 4 estágios → desfecho), do modo econômico, do destaque narrativo/legenda (1B.2/1B.3), dos ajustes de criação/rolagem da 1B.4 e da assistência de criação (1B.1, item 19), além da revalidação ao vivo dos 6 presets do catálogo OpenRouter alterado por `D-031` (em especial o padrão `nvidia/nemotron-3.5-super-vl:free`); ver [`ROADMAP.md`](ROADMAP.md) §4 e [`PROVEDORES.md`](PROVEDORES.md) §4.1. É obrigatório antes da 1D e do lançamento.
