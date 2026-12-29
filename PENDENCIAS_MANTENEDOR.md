# Pendências do mantenedor — Vigília

**Propósito:** reunir, em um só lugar, tudo o que depende da sua ação para o projeto seguir. Quando você me questionar sobre uma pendência, eu executo a parte técnica (código, testes, build, deploy, documentação) e você foca apenas no que só você pode fazer (chaves reais, testes ao vivo, decisões de conteúdo/licença/cânone).

**Como usar:** cada item tem Prioridade (P1 = bloqueia o andamento, P2 = importante, P3 = opcional/contínuo), a ação esperada de você, o motivo e o critério de encerramento. Itens marcados **Portão V** exigem chaves reais e site publicado — nenhum teste automatizado os substitui.

> **Contexto em 2026-12-28:** as Fases 1A, 1A.1, 1B, **1B.2** (rolagem interativa, `D-029`), **1B.3** (destaque narrativo local, `D-030`), **1B.1** (assistência de IA opcional na criação e catálogo OpenRouter, `D-031`/`D-032`), **1B.4** (ajustes de criação e rolagem, `D-033` — sorteios, “Criar classe” único, steppers de atributos e rolagem em 4 estágios com total/margem/veredito) e **1C** (persistência e retomada, `D-034` a `D-037` — save v1 congelado, autosave síncrono, retomada sem IA, Campanha e backups com exportar/importar, compactação com aviso e PWA `prompt`) foram concluídas. A próxima entrega técnica é a **1D** (0.2.0). O Portão V segue **parcial/pendente** e é obrigatório antes da 1D e de qualquer divulgação pública — e inclui a validação ao vivo do turno v2 com rolagem interativa/revelação em 4 estágios (pausa → “Rolar D20” → dado → modificador → total → veredito → desfecho), do modo econômico (1 chamada, completa ao rolar), do destaque narrativo/legenda (1B.2/1B.3), dos ajustes 1B.4, da **assistência de criação (1B.1, item 19)**, a **revalidação ao vivo dos 6 presets do catálogo OpenRouter (`D-031`)** e os **fluxos da 1C ao vivo** (retomar sem IA; 429 na etapa 2 → reload → retry sem rerolar; exportar → limpar storage → importar; offline via SW instalado; banner de atualização só ao aceitar).

---

## P1 — Bloqueantes do andamento (fazer antes da 1D e da divulgação pública)

### P1-1. Portão V — OpenRouter: “Testar conexão” com sucesso
**Onde está registrado:** `docs/ROADMAP.md` §4 (status atual e critério de saída), `docs/PROVEDORES.md` §4 checklist item 1 e §4.1 (linha de 2026-12-23 com 429 no GLM sem detalhe transcrito).

**Ação esperada de você:** no site publicado (`https://vitorbf0.github.io/rpg-vigilia/`), com sua chave OpenRouter gratuita, clicar em **“Testar conexão”** no preset padrão (`nvidia/nemotron-3.5-super-vl:free`, desde `D-031`) ou em outro dos 6 presets (`nvidia/nemotron-3.5-lightning:free`, `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`, `z-ai/glm-5.3:free`, `openrouter/free`, `google/gemma-4-31b-it:free`) até obter **“Conexão validada em …”**. Anote provedor, modelo e latência.

**Motivo:** o Portão V é o único critério de aceite da Fase 0 ainda aberto e é obrigatório antes de fechar a Fase 1D (release 0.2.0) e antes de qualquer divulgação pública. Sem ele, o CORS e a cota real do OpenRouter na origem publicada não estão provados.

**Critério de encerramento:** item 1 do checklist de OpenRouter marcado `[x]` em `PROVEDORES.md` §4, com data, provedor, modelo, resultado e latência registrados em §4.1.

---

### P1-2. Portão V — OpenRouter: reteste do GLM (`z-ai/glm-5.3:free`) após a janela do 429
**Onde está registrado:** `docs/ROADMAP.md` §4 (pendências exatas), `docs/PROVEDORES.md` §4.1 (linha de 2026-12-23: 429 no teste de conexão, detalhe não transcrito) e §3.4 T-12.

**Ação esperada de você:** aguardar a renovação da cota/janela do GLM e repetir o “Testar conexão” e, se possível, um turno real com esse preset. Transcrever a mensagem/detalhe do 429 se aparecer novamente.

**Motivo:** o GLM teve 429 na sessão de 2026-12-23 e o detalhe não foi transcrito. Sem esse reteste, não se sabe se o 429 foi cota da plataforma ou limite upstream, nem se o preset continua funcional ao vivo hoje. Desde `D-031` o GLM não é mais o padrão do OpenRouter (o padrão passou a ser `nvidia/nemotron-3.5-super-vl:free`), mas segue no catálogo e precisa de validação ao vivo.

**Critério de encerramento:** GLM com conexão e/ou turno validados na origem publicada, com resultado e (se houver) classificação do 429 registrados em `PROVEDORES.md` §4.1.

---

### P1-3. Portão V — OpenRouter: reteste do Gemma (`google/gemma-4-31b-it:free`) após o limite upstream
**Onde está registrado:** `docs/ROADMAP.md` §4, `docs/PROVEDORES.md` §4.1 (linha de 2026-12-23: 429 upstream do Google AI Studio, classificação correta do item 15) e §3.4 T-12.

**Ação esperada de você:** em uma nova sessão, tentar usar o preset Gemma no site publicado. Se estiver disponível, validar conexão e turno; se continuar limitado, aguardar e retestar depois.

**Motivo:** o Gemma estava indisponível na sessão por limite do provedor upstream. É um dos seis presets do catálogo OpenRouter (`D-031`) e precisa de validação ao vivo.

**Critério de encerramento:** Gemma testado novamente (funcional ou ainda limitado, com o motivo registrado) em `PROVEDORES.md` §4.1.

---

### P1-4. Portão V — Itens 10, 11 e 14 do checklist ao vivo
**Onde está registrado:** `docs/PROVEDORES.md` §4 (tabela itens 10, 11, 14) e `docs/ROADMAP.md` §4 (pendências exatas).

**Ação esperada de você:**
- **Item 10:** anotar após quantas ações seguidas surge o 429 e se a mensagem é clara (especialmente no GLM). Na 1B a dica deve citar que um turno com teste pode fazer **2 requisições** e sugerir o modo econômico (1 por turno), aguardar ou trocar provedor/modelo.
- **Item 11:** clicar em **“Tentar novamente”** após um 429 real e confirmar que funciona. Na 1B o retry aparece só no turno mais recente; falha na leitura refaz a leitura e falha no desfecho reusa a mesma `ResolucaoTeste` (sem rerolar dados nem reaplicar efeitos).
- **Item 14:** fazer o “Testar conexão” de um modelo com raciocínio (ex.: `openrouter/free` ou Nemotron) e confirmar que devolve texto no teste e em um turno; se o raciocínio estourar, que a mensagem explique isso.

**Motivo:** são itens do checklist de OpenRouter ainda não fechados. Sem eles, o Portão V não atinge o critério de saída.

**Critério de encerramento:** itens 10, 11 e 14 marcados `[x]` em `PROVEDORES.md` §4, com observações registradas.

---

### P1-5. Portão V — Validar ao vivo o turno v2, a rolagem interativa, o modo econômico e os destaques (1B/1B.2/1B.3)
**Onde está registrado:** `docs/PROVEDORES.md` §4 itens 16–18 e §4.1 (“Ainda pendente”), `docs/ROADMAP.md` §4 e §3.2.

**Ação esperada de você:** no site publicado, com chave real (Gemini ou OpenRouter):
- **Turno v2 com rolagem interativa (modo normal):** enviar uma ação que leve o Mestre a propor um teste e conferir a **pausa** em `pendente-rolagem` — a leitura narra, a proposta mostra perícia, dificuldade, CD e o botão **“Rolar D20”**, e o turno ainda **não** rolou. Clicar no botão e conferir a **revelação em 4 estágios** (dado ciclando → modificador/proficiência somando → total com equação e margem → veredito com ícone + texto + frase estilizada), o botão **“Pular animação”**, o foco/`aria-busy` e o anúncio único do resultado; só depois o Mestre narra o desfecho (2 chamadas lógicas no total), com `RollCard` completo (perícia, dificuldade, CD, dados, modificador, proficiência, total, sucesso/falha, crítico quando houver) e `JSON validado` nas duas etapas. Se possível, forçar uma falha/429 na etapa 2 e usar “Tentar novamente” para confirmar que **não rerola**, não reaplica efeitos e não repete a revelação. Repetir brevemente com `prefers-reduced-motion` ativo (resultado deve aparecer sem atraso).
- **Modo econômico:** ativar o toggle em Configurações, enviar outra ação com teste e conferir **1 chamada** (leitura) e que o turno **completa ao rolar** (sem 2ª chamada), com cartão de resultado + resumo mecânico + sugestões da leitura, selo “Modo econômico” e persistência da preferência (`vigilia.prefs.v1`) ao recarregar. Confirmar também que um 429 real exibe a dica citando “2 requisições”/modo econômico, se ocorrer.
- **Destaque narrativo e legenda (1B.3):** na prosa do Mestre (leitura e desfecho), conferir nomes canônicos destacados nas 6 categorias (Jogador, Pessoa, Lugar, Item, Facção, Saber) com cor legível + sublinhado distinto, que a abertura e termos desconhecidos não são destacados, e que a legenda recolhível lista as 6 categorias quando há prosa do Mestre.

**Motivo:** toda a evidência ao vivo registrada em 2026-12-22/23 é do **turno v1** (uma chamada, sem rolagem nem destaques). A 1B mudou o contrato (dois schemas por etapa), o orçamento (1–2 chamadas) e a interface (`RollCard`, modo econômico); a 1B.2 tornou a rolagem interativa com revelação cosmética e a 1B.3 acrescentou o destaque local/legenda; nada disso foi exercitado ainda contra os provedores reais.

**Critério de encerramento:** itens 16–18 marcados `[x]` em `PROVEDORES.md` §4, com data, provedor, modelo, resultado, latência e observações registrados em §4.1.

---

### P1-6. Portão V — Validar ao vivo a assistência de criação (1B.1, item 19) e revalidar o catálogo OpenRouter (`D-031`)
**Onde está registrado:** `docs/PROVEDORES.md` §4 item 19 e §4.1 (“Ainda pendente”), `docs/ROADMAP.md` §4 (item 9 do procedimento / item 19 do checklist).

**Ação esperada de você:** no site publicado, com chave real (Gemini ou OpenRouter):
- **Assistência de criação:** digitar uma ideia curta de aparência e de história e clicar em **“Interpretar aparência com IA”** e **“Interpretar história com IA”**; conferir propostas dentro dos limites (≤ 250/≤ 600), que nada é aplicado sem clicar em **“Aplicar à aparência”/“Aplicar à história”** e que **“Descartar”** funciona. No passo 5, em **“Crie a sua”**, clicar em **“Criar classe”** com um conceito próprio (ex.: “arqueiro com poderes mágicos”) e conferir que, com IA, aparece uma proposta com nome, descrição, armas/magias iniciais narrativas e um pacote `draft` válido (PV/Defesa/atributos/perícias seguem vindo do Ruleset), aplicada só em **“Aplicar proposta”** e com o kit exibido na ficha; sem chave/offline, o mesmo botão gera localmente com “Gerar de novo”; em erro de IA, aparece “Gerar classe sem IA”. Confirmar que os nomes sugeridos (6 sorteados de 24, com “Novos nomes”) não têm botão de IA e que a criação continua completa com o fallback local e o aviso de indisponibilidade. Conferir também os demais ajustes 1B.4: aparências (3 de 12) e histórias (3 de 12) sorteadas, remoção dos 3 textos provisórios, companheiro “Nenhum” sem “lobo solitário”/“Tia Rosa”, steppers `−`/`+` de atributos com extremos desabilitados e “Restaurar automática”, e a rolagem em 4 estágios com conta (`dado + bônus = total`), margem e frase de veredito.
- **Catálogo OpenRouter (`D-031`):** revalidar ao vivo os 6 presets — em especial o novo padrão `nvidia/nemotron-3.5-super-vl:free` —, anotando conexão/turno, latência e observações. As evidências de 2026-12-22/23 são de turnos v1 (os Nemotron Super VL/Lightning como personalizados fora do catálogo à época; o Nano Omni via roteador).

**Motivo:** a 1B.1 foi entregue com testes/`fetch` simulados e E2E com rede interceptada; nenhuma chamada real foi feita, e os testes automatizados não provam CORS, cota, latência nem se o modelo segue o contrato JSON da criação. O catálogo novo também ainda não foi revalidado ao vivo.

**Critério de encerramento:** item 19 marcado `[x]` em `PROVEDORES.md` §4 e resultados datados (provedor, modelo, resultado, latência, observações) registrados em §4.1, incluindo a revalidação dos 6 presets OpenRouter.

---

### P1-7. Portão V — Validar ao vivo os fluxos de persistência e retomada (1C, item 10)
**Onde está registrado:** `docs/PROVEDORES.md` §4 (checklist 1C) e §4.1 (“Ainda pendente”), `docs/ROADMAP.md` §4 (item 10) e §3.2.

**Ação esperada de você:** no site publicado, com chave real (Gemini ou OpenRouter):
- **Retomada sem IA:** criar uma campanha, jogar pelo menos um turno, **recarregar a página** (e fechar/reabrir a aba) e conferir que crônica, ficha, relações e estado voltam iguais, com o indicador “Salvo às HH:MM”, sem nenhuma chamada automática de IA ao abrir.
- **Pendências:** interromper um turno em `pendente-leitura` (ex.: recarregar antes da leitura/ao fechar durante a leitura), em `pendente-rolagem` (antes de clicar “Rolar D20”) e em `pendente-desfecho` (forçar um 429 real na etapa 2 → recarregar). Conferir “Continuar leitura”, “Rolar D20” local e “Tentar novamente” reusando a mesma `ResolucaoTeste` — sem rerolar dados nem reaplicar efeitos (no 429, o retry deve fazer só 1 chamada adicional).
- **Exportar/importar:** clicar em **Campanha → Exportar backup**, conferir o arquivo `vigilia-<id>-<AAAA-MM-DD>.json` sem a chave, limpar o storage do site, importar o arquivo (prévia de mundo/aventura/personagem/data + confirmação) e ver a campanha restaurada; testar também um arquivo adulterado/inválido e confirmar a recusa clara sem substituir a partida.
- **Offline e PWA:** com o service worker instalado, abrir o app offline, ler a crônica e retomar a campanha salva; tentar enviar uma ação e conferir o aviso de rede. Com uma nova versão publicada, confirmar que o banner de atualização aparece, fica bloqueado durante um turno/fluxo ativo e só recarrega ao clicar “Atualizar agora” (“Depois” dispensa sem atualizar).

**Motivo:** a 1C foi validada por testes unitários e E2E locais com storage e recarga reais, mas nenhum teste automatizado prova esses fluxos na origem publicada, com chaves reais, service worker instalado e um 429 real.

**Critério de encerramento:** linhas 1C do checklist de `PROVEDORES.md` §4 marcadas `[x]` e resultados datados registrados em §4.1.

---

## P2 — Importantes para o andamento (fazer antes da Fase 4 / lançamento público)

### P2-1. Portão V — Catálogo OpenRouter ampliado (`D-031`): revalidar ao vivo os 6 presets
**Onde está registrado:** `docs/PROVEDORES.md` §1/§4.1, `docs/ROADMAP.md` §4 e decisão `D-031`.

**Ação esperada de você:** o catálogo já foi atualizado (6 presets, `nvidia/nemotron-3.5-super-vl:free` como padrão e primeiro; configs salvas preservam o modelo salvo). Falta revalidar ao vivo cada preset na origem publicada, em especial o padrão; os resultados podem ser registrados junto com o P1-6. Se algum preset falhar de forma consistente, decidir mantê-lo (como alternativa) ou ajustar o catálogo com um novo `D-xxx`.

**Motivo:** o catálogo é a fonte de verdade dos presets (ROADMAP §2). Modelos `:free` mudam com frequência; os Nemotron Super VL/Lightning só foram vistos em turnos v1 como personalizados e o Nano Omni via roteador.

**Critério de encerramento:** resultados datados dos 6 presets registrados em `PROVEDORES.md` §4.1 (ou decisão registrada e `catalog.ts`/docs sincronizados).

---

### P2-2. Q-013 — Definir a licença do projeto
**Onde está registrado:** `docs/ROADMAP.md` §12.2 (Q-013, status **aberta**, bloqueia Fase 4/publicação) e `docs/ROADMAP.md` §14 T-16 (Licença do projeto não definida — impede publicação como open source).

**Ação esperada de você:** decidir a licença antes de tornar o repositório público. Recomendação padrão (Q-013): código aberto (ex.: MIT) e conteúdo autoral com licença própria (ex.: CC BY-NC-SA 4.0) ou outro arranjo. Registrar a decisão como `D-xxx` novo.

**Motivo:** sem licença definida, não é correto publicar o repositório como open source nem divulgar publicamente. Bloqueia a Fase 4 (F4-07).

**Critério de encerramento:** licença definida, registrada como `D-xxx`, arquivo de licença adicionado ao repositório e `README.md` atualizado.

---

### P2-3. Portão V — Gemini: anotar latência/metadados do `gemini-3.8-flash` (opcional)
**Onde está registrado:** `docs/PROVEDORES.md` §4.1 (“Ainda pendente”: se desejado, anotar latência/metadados do uso do 3.8 em nova sessão).

**Ação esperada de você:** se quiser, fazer um turno com `gemini-3.8-flash` e anotar latência/metadados. Os presets do Gemini já estão todos funcionais na origem publicada.

**Motivo:** complementa a evidência do Portão V para o Gemini, mas não é bloqueante (todos os presets já validados).

**Critério de encerramento:** observação registrada em `PROVEDORES.md` §4.1, se você optar por fazer.

---

## P3 — Opcionais / contínuos (fazer quando tiver oportunidade)

### P3-1. Turno em rede móvel/4G
**Onde está registrado:** `docs/PROVEDORES.md` §4.1 (“Opcional: turno em rede móvel/4G”).

**Ação esperada de você:** testar o site publicado em rede 4G/móvel e comparar com Wi-Fi.

**Motivo:** valida CORS/latência fora da rede fixa, útil para o Portão V final na Fase 4.

**Critério de encerramento:** resultado anotado (informal, em conversa ou em `PROVEDORES.md` se desejar).

---

### P3-2. Repetir janela anônima/PWA identificando o provedor
**Onde está registrado:** `docs/PROVEDORES.md` §4.1 (itens 3/12/13 validados uma vez, sem separação por provedor; opcional repetir por provedor).

**Ação esperada de você:** se quiser fechar os itens 3 (anônimo), 12 (lembrar/remover) e 13 (PWA) por provedor específico.

**Motivo:** já validados uma vez no relato de 2026-12-23, mas não identificados por provedor.

**Critério de encerramento:** itens confirmados por provedor, se você optar por fazer.

---

## Riscos e dívidas que você deve estar ciente (não exigem ação imediata, mas podem exigir depois)

| ID | O que é | Onde registrado | Impacto se não tratado | Quando pode exigir sua ação |
|----|---------|-----------------|------------------------|-----------------------------|
| T-03 | Histórico limitado (6 entradas / 420 + 1400 caracteres); sem resumo de campanha por IA | ROADMAP §3.4 | Perda de continuidade em campanhas longas | **Parcial na 1C**: compactação determinística (`Q-009`) com `resumo` ≤ 12k; resumo por IA (`Q-014`) segue na Fase 2 |
| T-04 | `transcricao` do save ainda é rasa; `ResolucaoTeste`/metadados vivem só no turno em memória; revelação e destaque são só apresentação (não persistem) | ROADMAP §3.4 | Sem persistência de turno/rolagem no save | **Resolvida na 1C (`D-034`)**: save v1 com transcrição rica (`chronicleTurnSchema` com `ResolucaoTeste`/erro/metadados) e pendências persistidas; revelação e destaque continuam só apresentação |
| T-09 | Service worker `autoUpdate` pode recarregar a aba durante o uso | ROADMAP §3.4 | Pode interromper um turno em andamento na 1C+ | **Resolvida na 1C (`D-037`)**: `registerType: 'prompt'` + `UpdateBanner` bloqueado durante fluxo ativo; só recarrega ao aceitar; reavaliar na Fase 4 |
| T-12 | Validação ao vivo parcial (turnos v1); falta validar turno v2 com rolagem interativa/revelação (1B.2), modo econômico, destaque/legenda (1B.3), assistência de criação (1B.1, item 19), fluxos 1C ao vivo (item 10: retomar sem IA, 429 na etapa 2 → reload → retry, exportar/importar, offline via SW, banner só ao aceitar) e revalidar os 6 presets OpenRouter do catálogo `D-031`; catálogo pode envelhecer | ROADMAP §3.4 | “Testar conexão”/turno pode falhar para presets específicos | Portão V (contínuo + P1-1 a P1-7) |
| T-21 | Assistência de IA na criação (1B.1) depende de chave/rede e de o modelo seguir o contrato JSON (1 reparo; depois `invalid_response` próprio); propostas de classe/kit são texto da IA, não cânone nem mecânica | ROADMAP §3.4 | Sem chave/offline ou com modelo instável, o jogador preenche manualmente/usa o fallback local; texto varia entre modelos | Fallback sempre disponível; Portão V (item 19) |
| T-14 | E2E não roda no CI; só local | ROADMAP §3.4 | Regressões de fluxo só aparecem se rodado localmente | Fase 4 (avaliar CI) |
| T-16 | Licença não definida | ROADMAP §3.4 / Q-013 | Impede publicação como open source | Fase 4 (P2-2 acima) |
| T-17 | Sem resumo de campanha gerado por IA (há resumo determinístico em `resumo` desde a 1C) | ROADMAP §3.4 | Continuidade longa depende do histórico limitado | **Parcial na 1C** (`D-035`: `compactarTurnos`/`resumo` determinístico com aviso); resumo por IA (`Q-014`) na Fase 2 |
| T-18 | Cobertura de acessibilidade limitada | ROADMAP §3.4 | Barreiras de a11y podem passar despercebidas | Fase 4 |
| T-20 | Classe personalizada (com kit narrativo `armasIniciais`/`magiasIniciais`, sem efeito mecânico) e companheiro são narrativos; IA assistida entregue na 1B.1 (`D-032`) como opcional e sem gerar mecânica | ROADMAP §3.4 / Q-015 | Jogador pode esperar mecânica própria de classe/kit/companheiro ou que a IA altere a ficha | Fases 2/3 (mecânica própria e kit com efeito) |
| R-21 | Conteúdo de classe/kit gerado por IA ser confundido com mecânica ou aplicado por acidente | ROADMAP §14 | Jogador pode aceitar uma proposta pensando que é regra | Mitigado na 1B.1 (campos narrativos, `pacoteId` validado, preview + confirmação explícita, testes/E2E); validação ao vivo no item 19 |
| R-01 | CORS/política de provedor bloqueia a origem publicada | ROADMAP §14 | Turno para de funcionar na origem pública | Portão V / Fase 4 |
| R-02 | Presets/modelos gratuitos mudam ou são descontinuados | ROADMAP §14 | Preset para de funcionar | Contínuo (revalidar no Portão V) |
| R-03 | Cota gratuita baixa (429 frequente), agravada por 2 chamadas por turno com teste | ROADMAP §14 | Turnos falham por cota | Mitigado na 1B pelo modo econômico (1 chamada) e pela dica de 429; contínuo |

_Resolvidas na 1B:_ T-02 (prompt hardcoded) e T-06 (perícia em texto livre) — ver `docs/ROADMAP.md` §3.4.

---

## Segredos (nunca fazer)

- Nunca ler, imprimir, copiar, versionar ou usar valores de `vbfkey.txt`, `.env*`, `*.key`, `*.pem` ou qualquer arquivo de chave local.
- Nunca registrar uma chave real em `PROVEDORES.md` ou em qualquer documento: o Portão V registra apenas data, provedor, modelo, resultado, latência e observações.
- Não abrir `C:\Users\Adilson\Downloads\vitorbf0.github.io.har` (contém cabeçalhos de autorização/cookies) — recomendo excluí-lo.
- Chaves informadas apenas em chat nunca chegam ao `.env.local`; se expostas, rotacioná-las no provedor.

---

## Como encerrar uma pendência (fluxo)

1. Você me questiona sobre o item (ou eu trago quando for relevante).
2. Você executa a ação que só você pode fazer (chave real, teste ao vivo, decisão de conteúdo/licença).
3. Eu executo a parte técnica: ajusto código/testes/docs, registro o resultado datado, rodo `typecheck`, `test`, `build` e `test:e2e`, atualizo `PROVEDORES.md` §4/§4.1 e `ROADMAP.md` §4, e commito.
4. Quando todas as P1 e P2 estiverem encerradas, o Portão V atinge o critério de saída e podemos fechar a Fase 1D (0.2.0) e seguir para a divulgação pública. A Fase **1B.1** (IA assistida na criação + catálogo OpenRouter) foi concluída em 2026-12-25; a **1C** (persistência e retomada, `D-034` a `D-037`) foi concluída em 2026-12-28; a **1D** (consolidação, 0.2.0) vem em seguida, com o Portão V obrigatório antes da 1D.

**Não há push automático:** qualquer deploy no GitHub Pages só acontece com seu pedido explícito de push para `main` (o workflow `.github/workflows/deploy.yml` dispara no push).
