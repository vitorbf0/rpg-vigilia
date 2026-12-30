# AGENTS.md — Vigília

Guia curto para agentes de IA que trabalham neste repositório. As instruções completas, decisões e critérios estão em [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Leitura obrigatória antes de qualquer tarefa

1. [`docs/ROADMAP.md`](docs/ROADMAP.md) — §0 (como usar e manter), §1 (princípios), §3 (estado atual — Fases 1A, 1A.1, 1B, 1B.2, 1B.3, 1B.1, 1B.4, 1C e consolidação técnica da 1D), §4 (Portão V), §5 (roadmap), a seção da subfase atual e §12 (decisões).
2. [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) — como o código está construído hoje.
3. [`docs/PROVEDORES.md`](docs/PROVEDORES.md) — operação dos provedores de IA.
4. [`README.md`](README.md) — scripts, uso e deploy.
5. Código e testes das áreas afetadas.

## Regras não negociáveis

- **Um jogador, um navegador, site estático, BYOK.** Sem backend, contas, nuvem, multiplayer, paywall, créditos ou analytics. Nenhuma chave de API no bundle.
- **Mundo autoral.** Não invente cânone (nomes, locais, NPCs, tramas, segredos). Conteúdo provisório permanece marcado como `placeholder`/`draft`.
- **A IA narra; o Ruleset decide.** Nenhuma regra, dado ou efeito pode ser calculado ou alterado pelo texto da IA.
- **pt-BR** em UI, erros, narração, documentação e textos do jogo.
- **Honestidade.** Nunca afirme que testes, builds ou provedores reais (CORS, cota, latência) passaram sem realmente rodar. O Portão V exige chaves reais e resultados registrados em `PROVEDORES.md`.
- **Documentação sincronizada.** Se a implementação divergir do plano, atualize `docs/ROADMAP.md` (status, decisões `D-xxx`/`Q-xxx`, dívidas, riscos, backlog, changelog) e os documentos afetados na mesma entrega.

## Fluxo de trabalho

- Siga o protocolo de início/encerramento de subfase e a Definição de Pronto em `docs/ROADMAP.md` §0.3–0.4.
- Se uma decisão `Q-xxx` estiver **aberta** e bloquear a tarefa, pare e pergunte ao mantenedor. Se estiver **recomendada**, siga a recomendação padrão. Mudanças viram um novo `D-xxx`; nunca renumere IDs.
- Escopo novo fora da subfase vai para o backlog (`B-xx`, ROADMAP §15), não para o código.
- Em modo de planejamento, não crie nem altere arquivos.
- Use TDD onde houver lógica/regra (RNG injetável, testes determinísticos); antes de declarar concluído, rode a verificação completa e registre as evidências.

## Ambiente e comandos

Windows PowerShell. Na máquina do mantenedor, o Node portátil fica em `C:\Users\Adilson\AppData\Local\Temp\opencode\tools\node-v26.15.1-win-x64`:

```powershell
$env:Path = 'C:\Users\Adilson\AppData\Local\Temp\opencode\tools\node-v26.15.1-win-x64;' + $env:Path
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e   # requer build prévio; usa Edge/Chrome local
```

- Testes: Vitest + jsdom (unitários/integração) e `scripts/e2e-smoke.mjs` (Playwright, rede do provedor interceptada).
- **Nenhum teste automatizado chama provedor real.** Não trate o E2E como prova de CORS, cota ou latência.

## Segredos

- Arquivos locais de chave (ex.: `vbfkey.txt`, `.env*`, `*.key`, `*.pem`) estão no `.gitignore` e **nunca** devem ser lidos, impressos, copiados, versionados ou usados em exemplos, testes, docs ou respostas.
- A chave de IA do jogador fica somente em `sessionStorage`/`localStorage` via `src/ai/keyStore.ts` e nunca entra em saves, exportações, logs ou mensagens de erro.
- Chaves locais de desenvolvimento (`D-019`) podem ficar em `.env.local` com os nomes `VIGILIA_DEV_GEMINI_KEY` e `VIGILIA_DEV_OPENROUTER_KEY` (sem `VITE_`), injetadas só em `npm run dev`; nunca leia, imprima ou copie os valores, e nunca os inclua no bundle, em testes ou na documentação. O diagnóstico `npm run dev:check-keys` imprime só presença/ausência — quem roda sobre o arquivo real é o mantenedor.
