# ROADMAP de PRs — KIRA (ledger das ondas)

> Fonte de verdade: `docs/kira-mandato.md` (v3) + `docs/kira-judge-veredicto.md` +
> plano v2 §8. Este arquivo existe porque o mandato nomeia **PR1–PR18 sem enumerá-los
> em nenhum arquivo** — aqui a numeração passa a ter conteúdo, aceite e status.
>
> Regra: PR sem definição fechada aparece como **a confirmar**. Não invente escopo —
> pergunte ao dono antes de codar.

## Regras de operação (não negociáveis)

1. **Um item = um PR.** Branch `w<onda>/pr<n>-<slug>`, PR em draft até o selo.
2. **Nunca merge da branch `dev`.** Histórias desconectadas (POC v1 Bun/Ink/TS). Só
   conceito, lido por `git show origin/dev:<path>`. Só sobrevive o que respeita o
   contrato da main: binário único, read-only, Ollama local, SQLite `bundled`.
3. **Delta escreve o código; Hermes sela** (`cargo fmt --check` ·
   `cargo clippy --all-targets -- -D warnings` · `cargo test` · `cargo build` ·
   CI 3 SOs · push). Nenhum PR entra em `main` sem o selo.
4. **Orquestrador não escreve nos arquivos do PR aberto da Delta.** Código = Delta;
   docs/ledger/gates = Hermes. Colisão de worktree é o único risco real aqui.

## Decisões de processo (dono, 11/Nov/2026)

- **PR por item, agrupado por onda** — um PR por item para isolar falha no CI; a onda é o
  agrupamento temático, não um PR único gigante.
- **Cobertura**: mínimo de **70%**, medido **localmente** no MVP (`cargo llvm-cov`); gate no
  CI só depois do MVP fechar.
- **Merge é sempre humano.** Agente/automação abre PR e só mergeia PR que ele mesmo criou,
  com CI verde, quando o dono autorizou.

## Gates (todo PR)

```
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
cargo build
GitHub Actions CI (ubuntu/macos/windows)
```

---

## W1 — segurança/erros (PR1–4)

Porta conceitual da `dev`: `core/src/safety/{secrets_filter,path_guard,ssrf_guard}.rs`,
`core/src/*/error.rs`. Nada de código TS/Bun; reimplementação no contrato da main.

| PR | Objetivo | Arquivos | Aceite | Status |
|---|---|---|---|---|
| **PR1** | Contrato escrito ao v3: README + AGENTS.md com `awaiting_approval`/`kira approve`, gate W2-bis, TUI só pós-M2, sem daemon, sem blog autônomo | `README.md`, `AGENTS.md` | Docs sem contradição com o mandato v3; `cargo test` verde | **proposto** — pronto para a Delta |
| **PR2** | Filtro de segredos: máscara de PAT/token/CPF/e-mail em qualquer log, erro ou prompt | `src/redact.rs` (novo), chamadas em `format.rs`/`triage.rs`/`llm/prompts.rs` | Fixtures de segredo (PAT, token em URL, CPF, e-mail) saem mascaradas; teste prova que o prompt não contém segredo | **proposto** |
| **PR3** | Guarda de caminho: deny-list de escrita (ex.: `.git/`, `target/`, `.kira/` fora do root, `~/.config/kira`) | `src/guard/path.rs` (novo) | Escrita em deny-list retorna erro acionável e **não toca o disco**; teste com path traversal | **proposto** |
| **PR4** | Taxonomia de erro acionável única em `src/error.rs`: toda falha diz o que fazer; nunca body/stderr cru | `src/error.rs`, `src/ado/`, `src/scan/` | Teste por categoria de erro asserting a mensagem acionável; zero `unwrap`/`expect` em rede/parse/input | **proposto** |
| **PR27** | Jail mínimo do `fix --apply`: confinamento por canonicalização + rlimits (`cfg(unix)`); Windows sem rlimits no MVP | `src/guard/jail.rs` (novo) | Escrita fora do root canonicalizado é recusada mesmo com `..`, symlink e junction; ADR-0011 | **aceito** (dono, 10/Nov) — entra no M3 |
| **PR33** | Enforcement do CLI-first/LLM-last (ADR-0016): teste de allowlist de módulos + comentário `// LLM porque:` obrigatório | `tests/llm_allowlist.rs` (novo) | `cargo test` reprova `llm::*` fora de `triage.rs`/`loop/`/`wiki/`, e reprova call site sem justificativa | **aceito** (dono, 10/Nov) |

`ssrf_guard` (bloquear URL de terceiro) fica para quando existir fetch arbitrário
(pós-PR11); **não** entra na W1 — hoje o único destino é Azure/Ollama.

## W2 — prompts/eval (PR5–8)

Onda de contexto e prompt. Âncoras conhecidas: prompts versionados em
`src/llm/prompts.rs` (constantes revisadas em PR), fixtures por prompt, e o
**context packer** que o M2 exige (o `kira triage` ao vivo de 10/Nov provou a
ausência: "Arquivos prováveis" saiu descritivo).

| PR | Objetivo | Status |
|---|---|---|
| PR5 | Context packer v1: item + findings do arquivo + trechos, com teto de tokens (`KIRA_NUM_CTX=4096`) | escopo detalhado **a confirmar** |
| PR6 | Prompt de triage v1 + fixtures de entrada/saída | **feito** — `TRIAGE_PROMPT_VERSION=v1` com regras de grounding; `tests/fixtures/triage/<slug>/` (`item.json` + `model.txt` + `prompt.txt` + `expected.txt`) comparados byte a byte em `tests/triage_prompt_fixtures.rs`; `.gitattributes` fixa LF |
| PR7 | Prompt review: `prompts.rs` público, revisado, com teste de regressão de texto | **feito** — `TRIAGE_SYSTEM_PROMPT_FNV1A64` + `triage_prompt_id()` no stderr; dourado `tests/fixtures/prompts/triage-system.txt` byte a byte com LF fixado; hash recomputado por teste (texto e `TRIAGE_SECTIONS` numa origem só) |
| PR8 | Backend LLM por trait (`LlmBackend`): ollama + caminho explícito para copilot/byok | **a confirmar** |

## W2.5 — Wiki do KIRA (PR28–32) — inspirada no ai-memory

Markdown é a fonte de verdade; FTS5 no `store.db` é índice **derivado e
descartável**. Sem servidor, sem MCP, sem embeddings até o M2. Ver `ADR-0013`.

| PR | Objetivo | Aceite |
|---|---|---|
| **PR28** | `kira wiki` + páginas `contexto/decisoes/padroes/glossario/bugs/*` em **`.kira/wiki/`** (na época do PR28: `docs/wiki/`, depois movida no W2-FIX), toda escrita passando por `redact` e pelo `guard/path` | Nenhum segredo no disco; página criada/atualizada por comando; fail-open se o store quebrar; ciclo autônomo só grava em `.kira/wiki-staging/` |
| **PR29** | Índice FTS5 (`wiki_page`, `wiki_fts`) + `kira wiki reindex` reconstruindo do zero | Apagar o índice e reindexar devolve o mesmo resultado de busca; sem FTS5 cai para substring sem erro fatal |
| **PR30** | Captura episódica pós-`triage` + decay de 30 dias + `kira wiki forget` | Episódio gravado sem interação; página antiga colapsada em resumo; forget apaga página e índice |
| **PR31** | Retrieval para o context packer (liga no PR5) | Prompt recebe top-k páginas com caminho e idade; respeita `KIRA_NUM_CTX` |
| **PR32** | `kira wiki export` (bundle `.md` para o usuário comitar onde quiser) | Export não escreve no repo do usuário sem caminho explícito |

## W2-bis — gate de medição do M2 (antes do PR15)

`kira triage --eval <dir>` + `tests/fixtures/triage_gold/` com **20 bugs fechados**
(input JSON + causa raiz esperada, **rotulados pelo dono**). Saída = % de acerto.

**Sem `(d)` do dono não existe medição, e sem medição não existe W5.** Este PR é o
que transforma o gate M2 em número em vez de opinião.

## W3 — flywheel (PR9–10)

A confirmar detalhamento. Âncora: `kira note`/`history` alimentam o ciclo
(estado → nota → próxima sugestão) sem virar dashboard.

## W4 — "Devin-lite" (PR11–14, com os patches da juíza)

| PR | Objetivo | Patch obrigatório |
|---|---|---|
| PR11 | Backend Copilot SDK (pin preview, módulo isolado, fallback spawn de CLI) | Se a policy da Avanade bloquear: **ollama-only registrado no ROADMAP**, BYOK vira **PR11b** |
| PR12 | Fonte de log Datadog (`kira setup` pergunta "Fonte de log? datadog / nenhum") | **PII é pré-requisito deste PR** (logs carregam e-mail/CPF/token em URL); teto de linhas/tokens na janela |
| PR13 | `commands.toml` por OS (win/linux/mac) + golden test por OS | `toml` entra como **dep. declarada e justificada** (crates.io 0.9) |
| PR14 | `install.ps1` (Windows obrigatório) — valida e orienta o cliente | `Set-ExecutionPolicy -Scope Process`; **agendamento NÃO entra aqui** |
| PR11b | BYOK HTTP | registrado, não bloqueia PR11 |

`awaiting_approval` + `kira approve <id>` atravessa W4: **toda** escrita no mundo
(Azure, repo do projeto) para no estado até aprovação humana — budget excedido ≠
aprovação, `--apply` ≠ aprovação.

## GATE M2 — ≥70% no `triage --eval`

Não bateu? **Pare e conserte o context packer.** Sem isso não se pinta a nave.

## W5 — loop (PR15–18)

| PR | Objetivo | Patch |
|---|---|---|
| PR15 | `kira loop` (modo do binário, sem daemon) + teste de **2 ciclos seguidos com saída-estado idêntica** | critério anti "PR inócuo em loop" |
| PR16 | Modo agendado + registro opt-in (Task Scheduler) | ✅ entregue (**PR #124**, mergeado 16/Nov) — `kira schedule add|list|rm|enable|disable` + `kira loop --scheduled`: cron interno SEM daemon (schema **v15**, tabela `schedule`). Próximo tick é DERIVADO de `last_run_at` + `every_seconds`, nunca gravado (`scheduler::is_due`); agendar RESTRINGE e não desliga (fase sem cadência declarada segue no default do ciclo; `disabled` impede a fase de rodar); falha de fase NÃO marca o run; piso de cadência 60s; ingest continua todo tick (é o detector de mudança) e só o `scan` dentro dele entra na cadência. `--scheduled` é opt-in e sem agendamento declarado avisa. e2e de 6 casos hermético (sem rede/LLM). TUI de criação = **PR26** e painel = **PR24** (F4), fora deste item | |
| PR17 | Flywheel de autonomia (budget `max_llm_calls_per_day = 50`) — contador+enforcement entregues no P0; política de quota/stale fechada agora | ✅ entregue (**PR #126**, mergeado 16/Nov) — watchdog 2 da spec W5: `provider_state` (schema **v17**) guarda cooldown, último sucesso, erro redigido e sequência de falhas POR backend; 429 ⇒ 5 min de silêncio (ou o `retry-after` quando maior); digest ADIA a fase com nota (nunca insiste), triage devolve `LlmSilenced` acionável, sucesso limpa o estado; estado no store porque loop/digest/triage são processos distintos; `doctor` mostra `em silêncio por mais N min … [stale]` (dado antigo visível e rotulado = stale-ok); rascunho do digest agora é escrito ATOMICAMENTE (temp no mesmo dir + `rename`). `provider_health.rs` fica fora de `llm/` — o `llm_allowlist` (ADR-0016) barrou a primeira versão que fazia o `doctor` importar `crate::llm`; a correção foi separar a conta pura, não ampliar a allowlist | |
| PR18 | Círculo de aprovação humana (`awaiting_approval` + `kira approve <id>`) — guard da autonomia | ✅ entregue (**PR #125**, mergeado 16/Nov) — schema **v16** (`approvals`) + `src/approvals.rs`: toda escrita no mundo (`fix.apply`, `board.comment`, `publish.remote`) nasce `pending` e só `kira approve <id>` destrava; guarda FAIL-CLOSED (id inexistente, `pending` e `rejected` ⇒ erro acionável — não existe "sem pedido, então pode"); aprovação cobre UM alvo (ação + alvo conferidos); decisão única (`UPDATE … WHERE state='pending'`); `summary` redigido na entrada; CLI `kira approve <id> [--reject] [--by]` + `kira approvals [--all]`; loop agendado relata pendências. Consumidor real = PR27 (`fix --apply`), que TEM de chamar `require_approved`. **Nota de numeração**: esta tabela tinha PR18 = `audit --weekly`; vale a ordem do PLANO-COMPLETO §F2 (PR18 = aprovação, PR19 = audit), que é a que foi executada |

## W5 — spec pronta, execução bloqueada pelo gate M2

O desenho do `kira loop` (estados, cadências, budget, watchdogs, kill switch e o modo
sugestão sem PR) está em [`kira-w5-loop.md`](kira-w5-loop.md). Nada disso vira código
antes do gate M2: 20 bugs rotulados e ≥70% medido por `kira triage --eval`.

## W6 — TUI + mascote (só pós-M2)

- **Base: shell do `statui` (MIT) adaptado** — `src/tui/{app,keymap,theme,fx,state}.rs`
  e `widgets/{table,inspector,footer}`. Atribuição obrigatória em
  `third_party/statui/{LICENSE,NOTICE.md}`. Ver `ADR-0014`. Não entra o
  `backend.rs` (probes HTTP) nem o modelo de config deles.
- TUI = **Ratatui, modo interativo do mesmo binário**. Ratatui é o shell do statui;
  o código Bun/Ink da `dev` é **referência de UX apenas**.
- 3 leis: (a) não substitui o modo texto (loop/agendado continua consumível por log;
  erro em texto copiável); (b) mesmo contrato, read-only; (c) 1 PR por campo do painel.
- Mascote pixel art = **arte**, não PR de código: sprites gerados/desenhados e
  versionados como asset; o binário só consome (`kira --about`).

## Onda TE — economia de token (PR34–43, plano de 12/Nov)

Plano de implementação em [`te-implementacao.md`](te-implementacao.md), fonte
na análise dos 4 repos escolhidos pelo dono (PR #50), decisões **D1–D12
propostas em 12/Nov/2026 (selo pendente)** e
[ADR-0028](adr/ADR-0028-cache-raciocinio-e-economia-medida.md) **proposto**.
Ordem: PR34 → PR35 → PR36/37 → PR38/39/40 → PR41 → PR42 (43 é W6).

| PR | Objetivo | Selo/estado |
|---|---|---|
| PR34 | Ledger de economia (pack vs teto, chamadas, pack ocioso; schema **v13** — o plano base dizia v4, renumerado porque `llm_calls` v9 e `model_admission` v12 entraram antes) — **PR #115**, mergeado 14/Nov | ✅ entregue |
| PR35 | Cache de raciocínio — wiki-hit ≥0.50 = causa sem LLM, `cache-wiki`, `--no-cache`; hit **não grava episódio** (D1) | ✅ entregue (PR, 14/Nov) — mede só com os 20 rótulos (bloqueio B1) |
| PR36 | Evidência em 3 estados (tag por arquivo, prompt v3) — `CONFIRMADA`/`INFERIDA`/`AUSENTE` calculadas em Rust no packer (`context::evidence`), prompt v3 manda preservar; hash + dourados no mesmo PR | ✅ entregue (**PR #117**, mergeado 14/Nov) — desvio do plano base: o packer passou a marcar trechos (o dono pediu determinismo antes do prompt; D4 default `(observado)` foi substituído pelos rótulos do item) |
| PR37 | Digest bruto `.kira/raw/` (512 KiB, redigido) + `.kira/` fora do git + BOM-sniff — raw gravado no scan (`src/scan/raw.rs`): header `# tool/# exit/# lines`, corpo linha-a-linha por `redact` ANTES do disco, teto 512 KiB const com marcador `# truncado em <N> bytes` + nota no resumo, overwrite = rotação (byte-idêntico no mesmo estado); raw nasce do stdout já decodificado (BOM/UTF-16 ⇒ UTF-8 válido); fail-open (falha de escrita vira nota); slug `[a-z0-9_-]` fecha path traversal. `.gitignore` cobria `.kira/` e a nota `README.md` já existiam de PRs anteriores — novo teste de texto (docs-only) fixa o mecanismo | ✅ entregue (**PR #118**, mergeado 14/Nov) — desvio nenhum do escopo: D5 (512 KiB const, sem env) e D6 (redação na escrita) implementados como propostos |
| PR38 | Dedup contíguo nos trechos (barra ≥20% por estratégia) — `context::dedup`: primeira ocorrência fica (âncora + tag intactas), repetidas do MESMO arquivo saem contadas no marcador ` ... ×N` (render e explain); economia medida no fixture dourado (`tests/fixtures/context/dedup/`) com corte ≥20% e entra no ledger como categoria própria (`session_economy.dedup_chars_saved`, schema **v14**, `ALTER` guardado por `column_exists`); determinístico (2 runs ⇒ pack byte-idêntico). Candidato de dedup ENTRE arquivos medido e **excluído** (não bate a barra no fixture + quebra a semântica de âncora, recusa do plano base) | ✅ entregue (**PR #119**, mergeado 14/Nov) |
| PR39 | Repo map determinístico no brief (≤20 arquivos/≤600 chars) — `context::repo_map`: mapa derivado do inventory do `kira ingest` (`.kira/ingest/inventory.json`), ranking findings-first (`citado` > `termo` no caminho > `entrada` > `config` > `topo`, desempate profundidade + caminho ⇒ shuffle-in, mapa byte-idêntico-out), papéis em 1 palavra, marcador `... (+N arquivos)`, teto 600 chars honrado no orçamento; fail-open (sem inventory ⇒ nota `rode kira ingest`; repo vazio ⇒ bloco omitido, pack byte-idêntico ao de hoje; sem findings/entrypoint ⇒ topo da árvore + nota). Zero LLM, zero I/O de conteúdo (ADR-0016), sem migração (v14 intocado) | ✅ entregue (**PR #120**, mergeado 14/Nov) |
| PR40 | `token_profile` em `config.toml` (budget/balanced/quality, 3 packs dourados) | **entregue (14/Nov, PR #121)** — perfil inválido = erro acionável (instrução do ciclo venceu o "balanced + aviso" do te-implementacao §10); caps D10 por perfil; cache de raciocínio com identidade por perfil |
| PR41 | `kira rea` wrapper + pergunta teaching-only no setup | **entregue (16/Nov, PR #122)** — `src/rea/mod.rs`: resolução via `binresolve` (`KIRA_REA_BIN` > PATH × PATHEXT) ANTES do spawn (ausente ⇒ "instale o rea", nunca execução às cegas), saída de stdout+stderr redigida linha a linha e capada em 8 KiB (`OUTPUT_CAP_BYTES`, corte em char boundary + marcador de truncamento), falha ⇒ `a ferramenta rea falhou (exit N)` com a 1ª linha de stderr como dica (corpo cru nunca); `main.rs` com subcomando passthrough e trilha; `setup` teaching-only (D11: sem chave em `config.toml`, default "pular", nada gravado nem executado); erros novos na taxonomia acionável (`ReaMissing`/`ReaSpawn`/`ReaFailed`). e2e de 5 casos spawna o binário real; 3 asserts que liam stdout (erro sai por stderr) e o fixture do cap (8192 bytes exatos ⇒ truncamento nunca disparava) e o falso-positivo `PATH`×`PAT` do setup_e2e foram corrigidos no mesmo PR |
| PR42 | Watchdogs de budget 50/75/90% na spec W5 (doc-only) | ✅ entregue (**PR #123**, mergeado 16/Nov) — `docs/kira-w5-loop.md` §"Watchdogs de budget": 50% nota informativa, 75% aviso + sugestão de `token_profile: budget` (PR40), 90% para e registra pendência sem gastar a reserva; degrau atingido não é erro, budget estourado ≠ aprovação, cada degrau emite 1× por dia, cache hit não consome. D12 (percentuais) registrada como proposta sobre o mandato de 50 chamadas/dia |
| PR43 | Painel de economia no dashboard (1 campo por PR; lê, nunca escreve — prova `dashboard_e2e`) | **W6** (pós-M2) |

## Onda WE — WezTerm terminal host (A/B/C)

Plano em [`kira-wezterm-implementacao.md`](kira-wezterm-implementacao.md), decisão
em [ADR-0047](adr/ADR-0047-wezterm-terminal-host.md). Degraus: **A** `kira term`
(resolver + spawn, mesmo contrato do `kira rea`), **B** `wezterm.lua` bundled
(tema/teclas), **C** mux (`wezterm cli`) — registrado, não implementado.

| PR | Objetivo | Status |
|---|---|---|
| **wezterm-1** | `kira term` (`src/term/mod.rs` + `Command::Term`): resolução `KIRA_WEZTERM_BIN`/PATH, spawn `wezterm start --cwd … -- …`, trilha, e2e com shim | a confirmar |
| **wezterm-2** | `wezterm.lua` bundled (`include_str!`), `write_config` em `.kira/` com `guard::path`, golden de texto + prova de isolamento do `~/.wezterm.lua` | a confirmar |
| **wezterm-3** | mux (`wezterm cli spawn`) — só após A+B aceitos e TUI estável | backlog |

## Permanece REJEITADO

Daemon Axum/SSE · DB além do SQLite `bundled` · embeddings/semantic search (pós-M2) ·
framework de orquestração/LangChain · fan-out de agentes · MCP como dependência ·
escrita autônoma antes do gate M2 + `--apply` explícito.

## Backlog pós-W6 (pedidos do dono, 11/Nov — escopo a confirmar)

| Item | O que é | Pré-condição |
|---|---|---|
| `kira git` / release tree | **Mini gestão de git dentro do Kira**: desenhar a árvore de release (branches, tags, merges, o que está em cada release), status/branch por projeto, agrupado por stack do `kira scan`. Só leitura + desenho (Ratatui/nome de árvore em texto) na v1 | pós-M2; precisa ADR própria (o que é `release` neste repo? tag? `CHANGELOG`?) |
| Blog (devolvido do PR18) | `kira audit --weekly` gerando DRAFT no repo do blog | pós-W5, com aprovação humana explícita |
| Logs multi-provedor | depois do Datadog: `setup` já pergunta a fonte; novos provedores entram como backend do mesmo trait | pós-PR12 |
| Embeddings/busca em Rust | retrieval local (usearch/candle) para contexto do triage | pós-M2 (está na lista de rejeitados-por-agora) |
