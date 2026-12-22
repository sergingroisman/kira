# Síntese — Por onde começar o KIRA v3

Material: [muse-ai.md](muse-ai.md) · [claude-desktop.md](claude-desktop.md) ·
[grok-bot.md](grok-bot.md). Sem diagrama do KIRA aqui (decisão do dono);
o que segue é texto e mapeamento.

Contexto de referência (ADRs aprovados): **1** server = Bun + Hono
(REST/JSON, vocabulário de produto `/feed`, `/diagnostics`, `/project/sync`);
**2** front→API REST/JSON, sem WS/SSE no MVP; **3** estado = 1 SQLite
(bun:sqlite); **4** LLM atrás de ACL: Go Plus primeiro, Copilot manual
secundário, d3.1-nano (Ollama) para roteamento depois; **5** empacotamento =
compose 3 serviços (web estático, oven/bun API, debian-slim do bin Rust);
**6** vocabulário em 2 camadas (amável na UI, técnico no código); **7** repo
único `web/` + `server/` (+ bin Rust existente). Fatias: **F0** esqueleto ·
**F1** ponta a ponta offline (bug JSON → `kira triage --file` →
`GET /diagnostics`) · **F2** Feed v0 (rodada diária: pesquisa web + reflexão
Go Plus, custo medido) · **F3** Feed ↔ casos/wiki · **F4**
salvar/descartar/curtir afinando o Feed.

## 1 · Achados de backend → ADRs 1–7

### ADR-3 (1 SQLite) — CONFIRMA, com vacina
- Muse: estado fragmentado em **arquivos soltos** (`run.json`,
  `embed-preferences.json` key-value, `.bin` por domínio no
  HatchEmbedDurableCache, `transaction.lock`) — cada domínio reinventou
  persistência. Anti-exemplo claro.
- Claude: canônicos + **índices derivados por worker**
  (`file-index-worker`, `transcript-search-worker`, `db` no frame runtime) —
  o mesmo princípio do KIRA atual (índice derivado e descartável, ADR-0021).
- Grok: **~20 `gate.json` de 13 bytes** — feature flags em arquivos
  separados, sem default declarado.
- → **Decisão**: 1 SQLite canônico + índices derivados por domínio; gates e
  budget em **tabela key-value versionada** (defaults no código), nunca
  arquivo por flag.

### ADR-4 (LLM atrás de ACL) — CONFIRMA, com 3 refinos
1. **Leitura é livre, ação espera humano — com timeout explícito.** O Grok
   operacionalizou o `awaiting_approval` do KIRA: `autoReviewSkipTools`
   (screenshot, app_state, wait, scroll, move, check_permissions = leitura)
   pula revisão; ação abre **permission card com
   `permissionCardTimeoutMs: 600000`**. → KIRA v3: publicar a lista
   "ferramentas de leitura sem aprovação" e **decidir o timeout do card**
   (o Grok escolheu expirar; o KIRA atual espera para sempre).
2. **Segredo por canal autenticado, auth em processo próprio.** Muse: secret
   DPAPI por pipe + `transaction.lock` + BouncyCastle; Claude: **MSAL
   broker worker** + ssh-broker com askpass + `@ant/claude-native`; Grok:
   `@anysphere/auth-win32` + `sand-webauthn-signer.exe`. → ACL do Go Plus
   como **serviço próprio no compose** (não embutido na API), credencial no
   keyring, canal local autenticado. Nadie embute auth no processo de UI.
3. **Orçamento por rodada, não só por dia.** Grok: `batchMaxSteps: 24`,
   `batchTimeoutMs: 90000`, e a UI tem tela de **usage-review**. → F2: medir
   custo **por rodada do Feed** (o dia é o agregado); a UI exibe o custo da
   rodada.

### ADR-5 (compose 3 serviços) — CONFIRMA; o Muse é a referência
- O app "real" da Meta quebra em **processos por superfície de risco**: UI
  (WinUI), browser host (ChromeHost.exe), file worker, **sandbox.exe com
  contrato JSON request/report + perfil de rede + verificação de runtime**
  (`runtime_blocked/windows_update_required` com campo `Remediation` em
  cada erro).
- Claude: idem com utilityProcess (pty, mcp, msal, cli-spawn) e smol-bin
  VHDX para execução isolada.
- → O compose do KIRA é a versão barata do mesmo desenho: `web` só renderiza,
  `server` orquestra sem segredo de LLM, `bin Rust` em debian-slim faz o
  trabalho. **Código perigoso roda fora do processo de UI com contrato de
  arquivo** (é o sandbox.exe do Muse e o cli-spawn-host do Claude).
- Grok `elevate.exe` ensina o complemento: se um dia o bin Rust auto-atualizar
  fora do compose, elevação UAC + **verificação de assinatura antes de
  executar artefato baixado** é o mínimo (o sidecar CUA do Grok faz
  signerCheck + icacls). Dentro do compose, pull de imagem resolve.

### ADR-1/2 (Bun+Hono REST/JSON, sem WS/SSE) — VALIDA
- A UI mais rica dos três alvos (canvas 3D, voice, browser lease) roda sobre
  TanStack Query com `staleTime: 0`, `refetchOnMount: "always"`,
  `retry: false` e **invalidação de mutation** — zero stream persistente na
  camada de produto (o Noise socket do Muse é transporte proprietário binário,
  para voice/browser).
- → Feed F2/F4 não precisa de SSE: mutation invalida `["feed"]` e refetcha.
  Padrão `errorSurface` por domínio vale como convenção de erros da API.

### ADR-7 (repo único) — VALIDA
- Claude separa `.vite/build` (main, cjs) de `.vite/renderer/<janela>` (vite)
  no MESMO asar. `server/` + `web/` no mesmo repo é o padrão da indústria.

## 2 · Achados de UX → front do KIRA v3

### Copiar como conceito
- **Progresso de agente (F1/F2)** — o trio do Grok: transcrição fluida +
  **machine-activity** (eventos discretos com timestamp: "leu arquivo X",
  "rodou kira scan") + **chips de tarefa**; output-artefato vira **pill**
  (`task-pr-pills` → no KIRA, caso com pill de severidade). A rodada do Feed
  renderiza como machine-activity: passos com estado running/done/failed +
  **custo da rodada visível** (usage-review).
- **Resumo de tarefa em 1 linha** (Hatch `BrowserTaskSummaryText`) → no KIRA:
  "pesquisou X, leu Y fontes, refletiu Z" no card do Feed.
- **Aprovação (F4)** — card que declara efeitos (disco/rede/LLM — o dashboard
  atual do KIRA já faz), **timer do card** e "sempre permitir este tipo"
  (auto-review-rule do Grok / "Sempre permitir para este conector" do Muse).
  Mapeia 1:1 para `kira approve` + allowlist por tipo.
- **Estados** — Skeleton no lugar de spinner; ErrorBoundary por domínio;
  vazio com promessa de valor; erro com título + ação ("Não foi possível
  iniciar a tarefa. Tente novamente.").
- **Reserva de layout** — `--kira-composer-reserved-height`: reservar a
  altura do input no primeiro paint (o Hatch usa 96px) para o feed não pular.
- **Segredo com rosto, nunca valor** — vault do Grok + doctor atual do KIRA:
  mesmo padrão, manter.
- **Vocabulário (ADR-6)** — o Hatch prova que 2 camadas funciona: UI fala
  "espaço/conversa/VM Confidencial", código fala `hatch_web:spaces_enabled`.
  KIRA: UI "rodada de pesquisa / caso / salvar·descartar·curtir"; API
  `/feed`, `/diagnostics`, `severity`.

### Evitar
- **Canvas espacial 3D** (three.js + zoom/pan/drag do Muse) — conhecimento do
  KIRA é lista + grafo pequeno; custo não se paga. O dashboard ratatui
  (lista + sparkline) já é a forma certa; no web, liste.
- **Multi-window** (Claude) — no browser vira páginas/rotas na mesma SPA;
  `local_exec_consent` vira folha/modal de confirmação.
- **Jargão de produto** ("teach", "warm-up", "leasing" sem explicação).
- **Feature flags soltas sem default declarado** — o Hatch carrega ~130
  gates; o KIRA v3 nasce com <10, todas com default no código e nome técnico.

## 3 · O primeiro passo de código

**Começar pelo `server/` — a ponte F1 — porque valida o único risco de
arquitetura que obriga redesign: o bin Rust existente rodando dentro do
container debian-slim, chamado pelo Bun.** Os três apps apoiam o formato:
Claude spawna workers especializados (`cli-spawn-host`), Muse executa via
contrato JSON com processo separado, Grok mantém exec daemon com `filesKeyId`
e `generation`. O KIRA v3 é o mesmo desenho, mais simples:

1. **`server/triage.ts`** (primeiro arquivo de código): `POST /project/sync`
   recebe o JSON do bug → server grava `request.json` (padrão Muse) →
   **spawn do bin `kira triage --file`** → lê findings/stdout →
   `GET /diagnostics` devolve com `source: "kira-binary"`. Sem LLM, sem
   rede — F1 inteira de pé.
2. **`web/` F0 em paralelo**: uma página, dois componentes (Feed vazio com
   promessa amável; Diagnostics com skeleton) + tokens `--kira-*` desde o
   primeiro commit (accent, destructive, surface) — lição Stylex/`--hatch-*`:
   design system nasce com a primeira tela.
3. **Risco a validar antes de escrever mais nada**: rodar
   `kira triage --file <fixture>` num `debian:slim` e conferir
   (a) glibc/rusqlite-bundled funciona; (b) **determinismo byte a byte
   host × container** (gate M1 do KIRA atual — se o container alterar uma
   casa decimal, saber na primeira hora, não na F3). Risco menor:
   `KIRA_STORE_DIR` em volume do compose com WAL ativo.

Depois da ponte F1: F2 é "só" mais uma roda no mesmo padrão (rodada diária =
mais um spawn com budget medido, como `batchMaxSteps` do Grok); F3/F4 são UI
sobre o que a ponte já produz.
