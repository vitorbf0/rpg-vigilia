# Provedores de IA — chaves grátis, teste ao vivo e problemas comuns

A Vigília é um site estático com **BYOK**: você usa sua própria chave gratuita e ela vai do seu navegador direto ao provedor. Não há chave da Vigília, servidor intermediário nem cobrança.

> **Status de verificação:** os adaptadores e a interface foram testados com `fetch` simulado (Vitest) e com Gemini/OpenRouter interceptados no Playwright. Em 2026-12-22, testes simulados de regressão cobriram respostas vazias por raciocínio, a **escada de tentativas** do OpenRouter (D-021, após relato real de exaustão no roteador gratuito) e os dois tipos de 429 do OpenRouter. **Evidência ao vivo parcial ampliada em 2026-12-23, na origem publicada do mantenedor** (ver §4.1): turnos v1 reais validados nos dois provedores — OpenRouter (roteador com modelo de raciocínio sorteado devolvendo texto em 31,3 s; modelo personalizado em 19,0 s) e Gemini (todos os presets funcionais na origem publicada: `gemini-3.5-flash-lite` conexão+turno, `gemini-3.6-flash` turno+conexão, `gemini-3.8-flash` com uso bem-sucedido após um 503 transitório) —, caminhos de erro reais (`invalid_key` nos dois provedores, `model_not_found`, 429 upstream do Gemma classificado corretamente), observações dos turnos atestadas (itens 4–8) e navegador/PWA. **O Portão V continua pendente**: faltam retestes pontuais do OpenRouter (uma conexão com sucesso; GLM tomou 429 na sessão e Gemma estava limitado pelo provedor — reagendados pelo mantenedor), os itens 10, 11 e 14 do checklist e a **validação ao vivo do turno v2 com rolagem interativa (1B.2: pausa em `pendente-rolagem` → botão “Rolar D20” → revelação em 3 estágios → desfecho, 2 chamadas), do modo econômico (1 chamada, completa ao rolar) e do destaque narrativo/legenda (1B.3)** na origem publicada. Nada disto autoriza divulgar publicamente ainda.

## 1. Obtendo as chaves

### Google Gemini — provedor principal

1. Acesse <https://aistudio.google.com/app/apikey> com uma conta Google.
2. Crie a chave em um projeto **sem faturamento** (para ficar na camada gratuita; não ative cobrança).
3. Copie a chave (costuma começar com `AIza`).

- **Mecanismo:** API `generateContent` do Gemini com `responseMimeType: "application/json"`.
- **Presets na Fase 0:** `gemini-3.8-flash` (padrão), `gemini-3.5-flash-lite`, `gemini-3.6-flash`.
- **Cota:** cotas gratuitas variam por modelo, país e conta; modelos Flash-Lite costumam ser mais leves. Limites podem ser bem baixos (por minuto e por dia). Um 429 aparece como “O limite gratuito do Google Gemini foi atingido.”, com botão para tentar de novo mais tarde ou trocar de modelo/provedor.
- **Segurança:** uma chave criada no AI Studio pode ser restrita; se você publicar o site, monitore o uso da chave no console do Google. Nunca use uma chave de projeto com faturamento alto.

### OpenRouter — alternativa com modelos `:free`

1. Acesse <https://openrouter.ai/settings/keys> e crie uma chave (começa com `sk-or-`).
2. Opcionalmente, defina um limite de créditos e regras de privacidade na conta.
3. Na Vigília, escolha **OpenRouter** e um preset `:free`.

- **Mecanismo:** API compatível com OpenAI (`/api/v1/chat/completions`) com `response_format: { type: "json_object" }`. Na 1B, cada etapa do turno (leitura ou desfecho) tem orçamento de saída de **4096 tokens**; o teste de conexão usa **2048**. Como tokens de raciocínio contam dentro de `max_tokens`, o adaptador envia `reasoning: { max_tokens: ~20% do orçamento }` (819/410) para modelos nomeados; o roteador `openrouter/free` começa com o dobro (8192 por etapa / 4096 no teste) e `effort minimal`. A pausa para o clique em “Rolar D20” e a revelação em 3 estágios (1B.2) são só de interface — timers locais e PRNG cosmético isolado — e **não geram chamadas extras**; o destaque narrativo (1B.3) é 100% local.
- **Repetições internas:** se o modelo `:free` recusar o modo JSON (HTTP 400 citando `response_format`/`json_object`/structured/json mode) ou o controle de raciocínio (HTTP 400 citando `reasoning`/thinking), o adaptador remove **apenas o campo recusado** e repete a requisição no mesmo estágio (para o jogador ainda é 1 turno). Isso não consome o reparo automático de JSON. Se o modelo atendente rejeitar um `max_tokens` ampliado por estar acima do seu teto (HTTP 400 citando `max_tokens`/contexto), a repetição volta ao orçamento-base.
- **Resposta vazia por raciocínio — escada de tentativas (D-021):** se o modelo devolver `finish_reason: "length"` sem texto e `usage.completion_tokens_details.reasoning_tokens` tiver consumido o orçamento, o adaptador **não desiste na primeira vez**: desce uma escada interna de novas tentativas com orçamento ampliado (dobro, teto de 8192) e raciocínio mais curto — modelos nomeados: `effort low` → `minimal` → sem o campo; roteador `openrouter/free`: começa em `effort minimal` com 8192 (turno) / 4096 (teste) e segue `low` → `none` → sem o campo. O teto é de **6 requisições HTTP por chamada lógica** neste adaptador (incluindo as adaptações de HTTP 400 acima); tentativas da escada não são marcadas como `Formato corrigido` e não contam como nova chamada lógica. Se todas falharem, o erro explica que o modelo gastou o limite pensando (detalhe técnico com `reasoning_tokens`, `completion_tokens` e o modelo roteado).
- **Por que 8192 é o teto do orçamento ampliado:** os limites de saída dos modelos gratuitos variam por modelo atendente (consulta pública `GET https://openrouter.ai/api/v1/models` feita em 2026-12-22: `liquid/lfm-3-1.7b:free` — o modelo sorteado no relato de exaustão — declara `max_completion_tokens` 8192 e raciocínio **obrigatório**, o que rejeita `effort: 'none'`; `z-ai/glm-5.3:free` declara teto muito maior; `google/gemma-4-31b-it:free`, 32768). O roteador em si não publica um teto único. Pedir acima de 8192 arrisca HTTP 400 por modelo atendente (a escada reduz à base nesses casos) e, nos modelos que ignoram tetos de raciocínio, só alongaria o tempo pensando sem garantir texto. Por decisão do mantenedor, o preset `openrouter/free` **permanece no catálogo** mesmo com essa instabilidade — a escada reduz as falhas, mas o roteador continua não-determinístico (cada chamada pode sortear outro modelo; no sucesso, a crônica mostra “via {modelo roteado}”).
- **Presets na Fase 0:** `z-ai/glm-5.3:free` (padrão), `openrouter/free` (roteador gratuito que sorteia modelos `:free`, incluindo modelos com raciocínio), `google/gemma-4-31b-it:free`.
- **Cota e 429:** limites por minuto/dia por modelo ou por conta; modelos gratuitos mudam de disponibilidade com frequência. Um HTTP 429 do OpenRouter pode vir de **dois lugares diferentes** — veja §5.1. O `Retry-After` (segundos ou data HTTP) é lido e citado na dica quando presente. Na 1B, a dica de 429 lembra que cada turno com teste pode fazer **2 requisições** e sugere ativar o **modo econômico** (1 chamada por turno), aguardar ou trocar provedor/modelo.
- **Privacidade:** políticas de dados do OpenRouter e dos provedores parceiros variam; para modelos `:free`, verifique as configurações de privacidade da conta e aceite apenas o que fizer sentido para você. O texto das suas ações e o contexto do mundo são enviados ao provedor para gerar a resposta.

### Chaves locais de desenvolvimento (`npm run dev`)

Para não redigitar a chave a cada atualização durante o desenvolvimento local, crie na raiz um `.env.local` (já coberto pelo `.gitignore`) com **nomes sem prefixo `VITE_`**:

```dotenv
VIGILIA_DEV_GEMINI_KEY=...
VIGILIA_DEV_OPENROUTER_KEY=...
```

- Só o servidor local de desenvolvimento (`npm run dev`, `serve` + `development`, fora de `VITEST`) recebe esses valores (D-019). `npm run build`, `npm run preview`, testes e GitHub Pages recebem `null` — nenhuma chave dev vai para o bundle.
- Em dev, sem configuração salva, a mesa inicia com Gemini + modelo padrão (ou OpenRouter se só houver chave dele), sem gravar nada no `localStorage`/`sessionStorage`; uma configuração já salva tem prioridade. Ao alternar o provedor nas configurações, a chave dev correspondente é preenchida no formulário (o rótulo “dev local” aparece na barra superior). Se o campo tiver outra chave (ex.: a salva anteriormente), as configurações oferecem **“Usar chave de desenvolvimento”** — a troca só acontece no clique, nunca silenciosamente.
- **Diagnóstico sem expor valores:** `npm run dev:check-keys` imprime apenas se `.env.local` existe e se cada variável esperada está presente/vazia (e nomes não reconhecidos, como `VITE_...`). Rode-o você mesmo; agentes não leem nem imprimem os valores. Diagnóstico de 2026-12-22: o arquivo estava **ausente** — as chaves informadas só em conversa nunca chegam ao `.env.local`, e a digitação manual no navegador é o comportamento esperado até você criar o arquivo com chaves **novas** (rotacione qualquer chave já exposta em chat/print).
- **Depois de criar/editar o `.env.local`, reinicie o `npm run dev`** (o Vite lê o arquivo apenas na inicialização) e confirme o selo “dev local”. Para remover no futuro: apague as linhas (ou o arquivo) e reinicie o servidor — nada fica no build publicado.
- `.env.example` documenta apenas os nomes. Nunca versione `.env.local`, nunca use chaves com faturamento habilitado e não compartilhe chaves em conversas, prints ou issues. Se uma chave for exposta, revogue-a no provedor e crie outra.

## 2. Presets e modelos personalizados

Os presets ficam em [`src/ai/providers/catalog.ts`](../src/ai/providers/catalog.ts) — é o único lugar a atualizar quando um modelo gratuito muda de nome ou é descontinuado. Na interface, “Outro modelo (digitar ID)…” aceita qualquer ID aceito pelo provedor.

Antes de trocar um preset padrão, valide o candidato com “Testar conexão” e um turno real: alguns modelos `:free` não suportam `response_format`, têm contexto pequeno ou devolvem JSON fora do contrato com frequência (o reparo automático ajuda, mas consome mais cota).

Para adicionar um **novo provedor** (planejado para o futuro): implementar `AIProviderAdapter` em `src/ai/providers/`, registrá-lo em `src/ai/providers/index.ts`, adicionar ID/catálogo em `catalog.ts` (o tipo `AIProviderId` e `aiConfigSchema` derivam de `AI_PROVIDER_IDS`). A UI de provedores é gerada a partir do catálogo.

## 3. O que o “Testar conexão” faz

- Envia **1 requisição lógica** ao provedor escolhido com o prompt de sistema: “Você é um verificador de conexão… Responda SOMENTE com um objeto JSON válido… `{"ok":true,"mensagem":"uma frase curta em português confirmando que o Mestre está pronto"}`”. No OpenRouter, um 400 de `response_format`/raciocínio ou uma exaustão de raciocínio pode gerar repetições internas da escada (D-021) sem o campo recusado ou com effort menor — continua sendo 1 teste lógico, sem reparo de JSON.
- Valida a resposta com Zod (`ok: true` e `mensagem` de 1–160 caracteres). Não há segunda tentativa de reparo nesse teste, para não gastar cota em dobro.
- Timeout de 20 s; `maxOutputTokens: 2048` (OpenRouter nomeado: `reasoning.max_tokens` ≈ 410; roteador: 4096 com `effort minimal`; nas etapas do turno na 1B: 4096 e ≈ 819 por etapa, roteador: 8192 com `effort minimal`, timeout de 45 s por etapa).
- Em sucesso, mostra a mensagem devolvida, provedor, modelo e latência, e rola o painel até o resultado.
- Em falha, mostra a mensagem amigável, a dica, e “Detalhes técnicos” com código e mensagem do provedor (até 280 caracteres; a chave nunca é exibida). Em 429 upstream do OpenRouter, o detalhe inclui o nome do provedor e a mensagem bruta (`metadata.raw`).

A chave usada no teste é apenas a que está no formulário (digitada por você ou, em `npm run dev`, preenchida pela chave local); nada é salvo até você clicar em **Salvar e usar** / **Salvar e enviar ação**.

## 4. Checklist de verificação ao vivo

Faça no site publicado (ex.: `https://<usuario>.github.io/<repo>/`) e, se possível, também em outra rede (4G). Anote os resultados:

| # | Verificação | Gemini | OpenRouter |
| --- | --- | --- | --- |
| 1 | “Testar conexão” retorna “Conexão validada em …” | [x] | [ ] |
| 2 | Funciona no domínio do GitHub Pages (sem erro de CORS) | [x] | [x] |
| 3 | Funciona em janela anônima/privada | [x] | [x] |
| 4 | Uma sugestão inicial gera narração em pt-BR, `JSON validado`, provedor/modelo/latência | [x] | [x] |
| 5 | A narração respeita a cena (Odila, taberna, sino) e não inventa cânone permanente | [x] | [x] |
| 6 | `teste_proposto` aparece com perícia e dificuldade plausíveis (desde a 1B.2, o turno pausa e mostra a proposta com CD e o botão “Rolar D20”; o teste só é resolvido pelo Ruleset no clique — ver itens 16–18) | [x] | [x] |
| 7 | 3 sugestões do Mestre aparecem e são clicáveis | [x] | [x] |
| 8 | Ação livre longa (até 600 caracteres) e Enter/Shift+Enter funcionam | [x] | [x] |
| 9 | Latência típica anotada (ms) | [x] | [x] |
| 10 | Após quantas ações seguidas surge o 429? A mensagem é clara? | [ ] | [ ] |
| 11 | “Tentar novamente” após 429/rede funciona | [ ] | [ ] |
| 12 | “Lembrar neste dispositivo” mantém a chave ao reabrir; “Remover chave” apaga e volta ao cartão inicial | [x] | [x] |
| 13 | Instalar como PWA funciona (ícone, janela standalone) e o app abre offline | [x] | [x] |
| 14 | Modelos com raciocínio (ex.: `openrouter/free`, Nemotron) devolvem texto no teste e em um turno; se o raciocínio estourar, a mensagem explica isso | — | [ ] |
| 15 | Um 429 do OpenRouter mostra corretamente se o limite é do provedor do modelo ou da cota da plataforma, com dica útil | — | [x] |
| 16 | **1B + 1B.2 — turno v2 com rolagem interativa:** ação com teste pausa em `pendente-rolagem` na leitura (proposta com perícia, dificuldade, CD e botão “Rolar D20”, **sem rolar ainda**); o clique dispara 1 rolagem do Ruleset e a revelação em 3 estágios (dado → modificador/proficiência → veredito com ícone + texto), com “Pular animação” e `prefers-reduced-motion` sem atraso; só então o Mestre narra o desfecho na origem publicada (2 chamadas), mostra `RollCard` com dados/total/CD e `JSON validado` nas duas etapas; foco/`aria-busy`, anúncio único do resultado; reparo por etapa e retry de falha no desfecho sem rerolar nem repetir a revelação | [ ] | [ ] |
| 17 | **1B — modo econômico:** com o toggle ativo, ação com teste faz 1 chamada, **completa ao rolar** (1 rolagem, sem 2ª chamada), mostra cartão + resumo mecânico + sugestões da leitura, persiste a preferência (`vigilia.prefs.v1`) e a dica de 429 cita “2 requisições”/modo econômico | [ ] | [ ] |
| 18 | **1B.3 — destaque narrativo e legenda:** na prosa do Mestre (leitura e desfecho) os nomes canônicos do mundo/ficha aparecem destacados nas 6 categorias (Jogador, Pessoa, Lugar, Item, Facção, Saber) com cor ≥ 7:1 + sublinhado distinto; a abertura e termos desconhecidos não são destacados; a legenda recolhível lista as 6 categorias; o destaque não persiste no save | [ ] | [ ] |

_Relato de 2026-12-23:_ item 1 do Gemini validado via `gemini-3.5-flash-lite` (e conexão do `gemini-3.6-flash` confirmada depois, no mesmo dia); itens 3, 12 e 13 validados uma vez com a configuração ativa na sessão (o relato não especifica o provedor nesses itens); item 9 com latências em §4.1; item 15 pelo 429 upstream do Gemma. Itens 4–8 foram atestados pelo mantenedor para os turnos v1 realizados nos dois provedores (sugestão inicial coerente com a cena, `teste_proposto` plausível, sugestões clicáveis, ação longa testada). Seguem pendentes os itens 10, 11, 14 (ver “Ainda pendente” em §4.1) e os itens 16–18, que exigem um **turno v2 com rolagem interativa/revelação** (1B.2), um **turno em modo econômico** e um turno com **destaque narrativo/legenda** (1B.3) na versão publicada (a evidência de 2026-12-23 é do turno v1).

Se o OpenRouter recusar um modelo `:free` com erro de modelo inexistente, tente outro preset ou `openrouter/free`; modelos gratuitos são removidos/renomeados com frequência.

### 4.1 Resultados ao vivo registrados

> **Evidência parcial — não aprova o Portão V.** Registro baseado nos relatos do mantenedor em 2026-12-22 (sessão real na mesa após a Fase 1A) e 2026-12-23 (site publicado em `*.github.io`, com DevTools). Apenas data, provedor, modelo, resultado, latência e observações são registrados; nenhuma chave é reproduzida. Exportações HAR de rede **não** são utilizadas como evidência (contêm cabeçalhos de autorização) — valem os metadados exibidos, as mensagens e os códigos de status relatados.

| Data | Provedor | Modelo | Verificação | Resultado | Latência | Observações |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-22 | OpenRouter | `nvidia/nemotron-3.5-super-vl:free` (fora do catálogo atual) | Abertura autoral “A Taberna do Corvo Torto” + turno 1 real | Narração em pt-BR, `JSON validado`, `Formato corrigido` (reparo automático) | 33,1 s | Primeiro turno da sessão; modelo aparece pelo campo “Outro modelo”, não como preset. |
| 2026-12-22 | OpenRouter | `z-ai/glm-5.3:free` (preset padrão) | Turno 2 real (ação: oferecer duas moedas) | Narração em pt-BR, `JSON validado` sem reparo | 14,3 s | Comprovante de que o fluxo de turno v1 funciona ao vivo no OpenRouter em pelo menos 2 chamadas. |
| 2026-12-23 | OpenRouter | `openrouter/free` → via `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` | Turno real no site publicado | `JSON validado` | 31,3 s | Modelo de raciocínio sorteado pelo roteador devolveu texto (após a escada D-021); metadado “via …” exibido. Console registrou apenas o aviso informativo do `beforeinstallprompt` (banner do navegador suprimido por desenho; instalação feita pelo ícone). |
| 2026-12-23 | OpenRouter | `nvidia/nemotron-3.5-lightning:free` (personalizado) | Turno real no site publicado | `JSON validado` | 19,0 s | Valida o campo “Outro modelo…”; modelo fora do catálogo. |
| 2026-12-23 | OpenRouter | `z-ai/glm-5.3:free` (preset padrão) | “Testar conexão” no site publicado | **429** (`POST .../chat/completions 429` no console, duas ocorrências) | — | Mensagem/detalhe técnico do 429 não transcritos no relato → classificação plataforma × upstream pendente; retestar após a janela da cota. |
| 2026-12-23 | OpenRouter | `google/gemma-4-31b-it:free` | Tentativa de uso no site publicado | `rate_limit` upstream: “O provedor do modelo (Google AI Studio) está temporariamente limitado.” + dica de aguardar/trocar | — | Classificação correta do 429 upstream (item 15 ✓); preset indisponível na data por limite do provedor — retestar em nova sessão. |
| 2026-12-23 | Google Gemini | `gemini-3.8-flash` (preset padrão) | “Testar conexão” no site publicado | `provider_unavailable` (HTTP 503): “This model is currently experiencing high demand…” | — | Falha transitória de demanda do modelo, não de CORS/chave; retestar conexão + turno. |
| 2026-12-23 | Google Gemini | `gemini-3.5-flash-lite` | “Testar conexão” + turno no site publicado | “Conexão validada” e `JSON validado` | 2,2 s (conexão) · 1,5 s (turno) | Único preset com conexão+turno validados na sessão. |
| 2026-12-23 | Google Gemini | `gemini-3.6-flash` | Turno no site publicado | `JSON validado` | 41,9 s | Latência alta na amostra; “Testar conexão” deste preset não relatado. |
| 2026-12-23 | Google Gemini | `gemini-3.8-flash` (preset padrão) | Uso no site publicado após o 503 transitório | **Bem-sucedido** (“consegui usar”; metadados/latência não transcritos) | — | Supera a indisponibilidade momentânea da sessão anterior; todos os presets do Gemini funcionais na origem publicada. |
| 2026-12-23 | Google Gemini | `gemini-3.6-flash` | “Testar conexão” no site publicado | **Conexão validada** (“tudo ok”) | — | Complementa o turno de 41,9 s deste preset. |
| 2026-12-23 | Google Gemini + OpenRouter | presets usados nos turnos | Observações dos turnos (atestado do mantenedor) | Sugestão inicial coerente com a cena; `teste_proposto` plausível; sugestões clicáveis; ação longa testada | — | Fecha os itens 4–8 do checklist para os turnos realizados (relato sem separação por provedor). |
| 2026-12-23 | OpenRouter | — (chave inválida fictícia) | “Testar conexão” | `invalid_key` — “Missing Authentication header” (HTTP 401) | — | Mensagem/dica em pt-BR corretas; chave não exibida. |
| 2026-12-23 | OpenRouter | `modelo-que-nao-existe-123` (personalizado) | “Testar conexão” com chave válida | `model_not_found` — “…is not a valid model ID” (HTTP 400) | — | Classificação correta. |
| 2026-12-23 | Google Gemini | — (chave inválida fictícia) | “Testar conexão” | `invalid_key` — “API key not valid…” (HTTP 400) | — | Mapeamento do 400 do Gemini correto. |
| 2026-12-23 | Navegador (provedor não especificado no relato) | — | Janela anônima/privada | 1 turno real concluído | — | Item 3 ✓ (uma vez). |
| 2026-12-23 | Navegador (provedor não especificado no relato) | — | “Lembrar neste dispositivo” + “Remover chave”; instalar PWA | Chave permaneceu ao reabrir e foi removida com retorno ao cartão inicial; PWA instalado pelo ícone, abre em standalone e offline | — | Itens 12–13 ✓ (uma vez). |

**Correção implementada em 2026-12-22 e reteste parcial ao vivo em 2026-12-23:** após o relato de exaustão no roteador (`liquid/lfm-3-1.7b:free`, 4096/4096 tokens em raciocínio), o adaptador passou a usar a escada D-021 (orçamento ampliado até 8192, `effort minimal/low/none`, teto de 6 HTTP). No site publicado, um turno do roteador sorteou um modelo de raciocínio (`nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`) e **devolveu texto validado em 31,3 s** — evidência de que a escada não impediu esse caso; amostras adicionais e o “Testar conexão” do roteador seguem pendentes (o roteador sorteia modelos diferentes a cada chamada).

**Ainda pendente para fechar o Portão V:**

- **OpenRouter:** um “Testar conexão” com sucesso (roteador, GLM após a janela do 429 ou Gemma após o limite upstream); retestar `z-ai/glm-5.3:free` (429 na sessão, sem detalhe transcrito — confirmar a mensagem/classificação e concluir um turno na origem publicada) e `google/gemma-4-31b-it:free` (indisponível na data por limite upstream); mais 1–2 amostras do roteador registrando “via …”; decidir se modelos personalizados validados (`nvidia/nemotron-3.5-super-vl:free`, `nvidia/nemotron-3.5-lightning:free`) entram no catálogo.
- **Google Gemini:** presets funcionais na origem publicada (3.8 com uso bem-sucedido após o 503 transitório; 3.6 com turno + conexão; 3.5-lite com conexão + turno). Resta apenas, se desejado, anotar latência/metadados do uso do 3.8 em nova sessão.
- **Observações dos turnos:** itens 4–8 atestados pelo mantenedor em 2026-12-23 (turnos v1). Para o item 10, ainda falta quantas ações precederam o 429 do GLM (e a mensagem/detalhe dele).
- **Itens 11 e 14:** um “Tentar novamente” bem-sucedido após um 429 real (com a rolagem/turno preservados quando aplicável) e “Testar conexão” de um modelo com raciocínio devolvendo texto.
- **Turno v2, rolagem interativa, modo econômico e destaques (1B/1B.2/1B.3, itens 16–18):** na origem publicada com chaves reais, validar um turno v2 com teste (leitura → **pausa em `pendente-rolagem` com proposta e botão “Rolar D20”** → clique → **revelação em 3 estágios**, “Pular animação”, `prefers-reduced-motion` sem atraso, foco/`aria-busy` e anúncio único → desfecho, 2 chamadas, `RollCard`, `JSON validado` nas duas etapas), um reparo por etapa e um retry de falha no desfecho sem rerolar nem repetir a revelação; um turno em modo econômico (1 chamada, **completa ao rolar**, cartão + resumo mecânico + sugestões da leitura, preferência persistida, dica de 429 citando “2 requisições”); e o **destaque narrativo/legenda** na prosa do Mestre (6 categorias com `data-categoria`, abertura/termos desconhecidos sem destaque, legenda recolhível). A evidência de 2026-12-23 registrada acima é do turno v1 e não cobre a 1B/1B.2/1B.3.
- **Opcional:** turno em rede móvel/4G; repetir janela anônima/PWA identificando o provedor, se desejado para fechar os itens 3/12/13 por provedor.

## 5. Problemas comuns

| Sintoma na interface | Código | Causa provável | O que fazer |
| --- | --- | --- | --- |
| “A chave foi recusada pelo Google Gemini/OpenRouter.” | `invalid_key` | Chave copiada pela metade, revogada, de outro provedor ou sem permissão. O Gemini devolve HTTP 400 para chave inválida. | Copie a chave inteira; confira no console do provedor se está ativa; recrie se preciso. |
| “O modelo escolhido não está disponível para esta chave.” | `model_not_found` | Preset antigo, modelo `:free` descontinuado ou ID digitado errado. | Escolha outro preset ou “Outro modelo”; atualize o catálogo. |
| “O limite gratuito do … foi atingido.” | `rate_limit` | Cota gratuita da plataforma por minuto/dia (Gemini ou limite do próprio OpenRouter). | Aguarde a renovação (veja `Retry-After`/`X-RateLimit-Reset`), ative o modo econômico (1 chamada por turno com teste), use um modelo Flash-Lite/`:free` mais leve ou troque de provedor. |
| “O provedor do modelo (Nome) está temporariamente limitado.” | `rate_limit` | 429 do **provedor upstream** no OpenRouter (ex.: Google AI Studio para o Gemma), não da sua cota do OpenRouter. O fallback já tentou outros provedores do mesmo modelo. | Aguarde o tempo indicado (`Retry-After`, se houver), ative o modo econômico ou escolha outro modelo `:free`; sua cota do OpenRouter pode continuar disponível. |
| “O provedor bloqueou esta resposta pelos filtros de segurança.” | `content_blocked` | Conteúdo sensível bloqueado. | Reformule com menos violência explícita ou troque de modelo/provedor. |
| “O provedor recusou a requisição.” | `bad_request` | Parâmetro inválido (por exemplo, modelo que não aceita `response_format` sem a mensagem esperada). | Troque de modelo; se persistir, use o outro provedor. |
| “Não foi possível alcançar o provedor.” | `network` | Sem rede, CORS bloqueado, VPN/extensão, bloqueador de conteúdo ou origem não permitida. | Teste outra rede, desative bloqueadores/VPN e compare Gemini x OpenRouter. Se só um falhar, use o outro e registre o bloqueio de CORS. |
| “O provedor demorou demais para responder.” | `timeout` | Modelo lento/lotado (45 s por etapa do turno; 20 s no teste). | Tente novamente; prefira modelo mais leve ou ative o modo econômico. |
| “O Mestre respondeu sem texto.” / “O modelo gastou todo o limite de resposta pensando e não sobrou texto.” | `empty_response` | Resposta vazia. No OpenRouter/Gemini, modelo com raciocínio pode ter consumido todo o `max_tokens` (`finish_reason: "length"` / `MAX_TOKENS`; detalhe mostra `reasoning_tokens`). No OpenRouter, antes de mostrar o erro o app já desce a escada interna (D-021: orçamento ampliado e effort menor, até 6 HTTP). | Se o erro aparecer mesmo após a escada, troque para outro modelo `:free`/mais leve (no roteador, tentar de novo pode sortear outro modelo). Se persistir no mesmo preset nomeado, use “Outro modelo” ou outro provedor. |
| “A resposta do Mestre não seguiu o formato esperado.” | `invalid_response` | Mesmo após o reparo automático o JSON ficou fora do schema. | Clique em “Tentar novamente” ou escolha outro modelo; “Detalhes técnicos” mostra o erro de validação. |
| “O provedor está indisponível no momento.” | `provider_unavailable` | HTTP 5xx do provedor. | Aguarde e tente novamente ou troque de provedor. |
| “O provedor recusou…” / “Não foi possível alcançar…” mesmo com chave certa, só no site publicado | — | CORS da origem publicada ou política do provedor. | Verifique o console do navegador (preflight OPTIONS e cabeçalhos `Access-Control-Allow-Origin`); troque de provedor; registre o ocorrido. |

“Detalhes técnicos” na crônica e no teste de conexão mostra o código e a mensagem do provedor (limitada), sem nunca incluir a chave.

### 5.1 OpenRouter: 429 de cota da plataforma × 429 do provedor upstream

O OpenRouter usa o mesmo HTTP 429 para dois casos distintos; a interface agora os separa:

| Origem | Sinais no corpo/resposta | Mensagem na Vigília | O que fazer |
| --- | --- | --- | --- |
| **Plataforma OpenRouter** (cota gratuita por minuto/dia, limite por IP etc.) | `message` como `Rate limit exceeded: free-models-per-day`; `metadata.error_type: "rate_limit_exceeded"`; cabeçalhos `X-RateLimit-Limit/Remaining/Reset`; `Retry-After` em limites por IP | “O limite gratuito do OpenRouter foi atingido.” | Aguardar a renovação (minutos ou cota diária), trocar de modelo `:free` mais leve ou usar o Gemini. |
| **Provedor upstream** (capacidade/limite do parceiro que serve o modelo) | `message: "Provider returned error"`; `metadata.raw` (ex.: `... is temporarily rate-limited upstream`), `metadata.provider_name` e/ou `metadata.provider_code`; `Retry-After` só quando todos os provedores tentados enviaram um | “O provedor do modelo (Nome) está temporariamente limitado.” | Não é necessariamente a sua cota do OpenRouter. Aguardar o `Retry-After` (se houver) ou escolher outro modelo `:free`; o roteamento de fallback já tentou outros provedores do mesmo modelo. |

Os mesmos sinais são aplicados quando o OpenRouter devolve um erro dentro de um HTTP 200 (`data.error`). O `Retry-After` é lido do cabeçalho e aparece na dica (“Tente novamente em cerca de N s…”). O detalhe técnico nunca inclui a chave.

## 6. Privacidade e segurança

- **Armazenamento:** `sessionStorage` por padrão (some ao fechar a aba) ou `localStorage` se você marcar “Lembrar neste dispositivo”. Nada é enviado para a Vigília; não há servidor. Preferências locais não sensíveis (`vigilia.prefs.v1`, como o modo econômico) ficam em `localStorage`, separadas da chave e fora de saves/exportações.
- **Chaves de desenvolvimento:** ficam apenas em `.env.local` (fora do Git) e são injetadas exclusivamente no servidor local de `npm run dev`; não entram no build de produção nem são gravadas automaticamente no storage. Use chaves gratuitas dedicadas ao desenvolvimento e revogue qualquer chave que tenha sido exposta.
- **Exportações:** a chave não faz parte do contrato de save (`campaignSaveSchema`) e não será incluída em exports JSON das próximas fases.
- **Cabeçalhos:** a chave vai no cabeçalho `x-goog-api-key` (Gemini) ou `Authorization: Bearer` (OpenRouter), nunca na URL. O `index.html` usa `referrer: no-referrer`.
- **No seu dispositivo:** qualquer pessoa com acesso ao seu navegador/perfil pode usar uma chave salva em `localStorage`. Em computadores compartilhados, deixe “Lembrar” desmarcado, use janela anônima ou remova a chave ao terminar.
- **Custo:** a Vigília não cobra e não tem como impedir que você use uma chave com faturamento habilitado. Use chaves de projetos gratuitos e monitore o consumo no provedor.
- **Conteúdo enviado:** a ação do jogador e o contexto do mundo placeholder (incluindo o campo `segredo` dos NPCs, usado para orientar respostas) são enviados ao provedor escolhido. Não digite dados pessoais ou segredos reais na caixa de ação.
