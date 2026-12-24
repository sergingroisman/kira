# mvp-v3 — plano e spec das fatias (KIRA v3 do zero)

> Espec consolidada das decisões aprovadas em 22/12/2026 (chat + auditoria do dono).
> Nada aqui é ideia nova: tudo foi aprovado no chat e registrado em `docs/adr/0001-0005`.

## 1 · Regra de negócio (2 linhas)

KIRA é o patinho de borracha vivo do projeto: pesquisa, reflete, diagnostica com
evidência arquivo:linha. Para o dev com TDAH: você senta e o projeto já pensou por
você — e o Feed é onde esse pensamento aparece.

## 2 · Instalação e forma (ADR-0006: nativo primeiro)

KIRA v3 roda NATIVO na máquina do dev: `bun` (server + web) e `cargo run -p kira`
(bin), estado em `.kira/` local, Git Bash como shell dos scripts (Windows sem
WSL). Docker saiu do caminho crítico — `docker/` e compose são alvo de
DISTRIBUIÇÃO opcional, revividos por nova ADR quando houver servidor.
O `.kira/` é território do projeto (como no v1).

## 3 · Árvore dos 3 mundos (cada arquivo com propósito)

```
kira/  (branch v3/ground-up — main intacta como consulta; 49 ADRs do v1 ficam lá)
├─ AGENTS.md                    leis do v3 (aprovadas pelo dono)
├─ Cargo.toml                   workspace Rust: members = ["bin"]
├─ package.json                 workspaces Bun: web + server (versões lockadas)
├─ docker/                      OPCIONAL (ADR-0006): Dockerfile(s) + compose voltam por
│                               nova ADR quando houver destino de distribuição
├─ bin/                         MUNDO 1 — bin novo (R0b): offline, determinístico, sem ADO/LLM
│  ├─ Cargo.toml                crate kira, [[bin]] name = "kira" (ADR-0001)
│  ├─ src/main.rs               entrypoint; SÓ o subcomando `triage` existe em R0b
│  ├─ src/triage.rs             parser do request.json + regras determinísticas (juiz antes do agente)
│  ├─ src/report.rs             escreve report.json (findings + remediation); stdout só log
│  └─ tests/golden.rs           mesma entrada → mesmo report byte a byte (gate M1 no código)
├─ server/                      MUNDO 2 — API Bun+Hono (o cérebro)
│  ├─ src/main.ts               bootstrap Hono; rotas montadas; sem lógica de negócio
│  ├─ src/store/
│  │  ├─ db.ts                  1 SQLite (bun:sqlite), WAL; caminho por env KIRA_DB
│  │  ├─ schema.sql             casos (awaiting_approval + generation + lease/inflight),
│  │  │                         schedule + rounds (ADR-0003), feed, events, kv versionada
│  │  └─ migrate.ts             migrations versionadas; defaults no código, nunca arquivo solto
│  ├─ src/spawn/                ponte com o bin (contrato request/report do Muse)
│  │  ├─ request.ts             monta request.json em .kira/spawn/<generation>/request.json
│  │  ├─ runner.ts              spawn + timeout 90s + generation (lease do Grok)
│  │  └─ report.ts              valida report.json; erro tagado com remediation
│  ├─ src/feed/
│  │  ├─ round.ts               1 rodada = pesquisa → reflexão → posts (outbox, bloco 5 do trilho)
│  │  ├─ research.ts            pesquisa web; fonte citada por post
│  │  └─ reflect.ts             reflexão LLM via ACL; "// LLM porque:" em toda chamada
│  ├─ src/events/               machine-activity: eventos discretos da rodada (o "registro")
│  ├─ src/llm/                  ACL — único módulo que toca credencial (módulo, não 4º serviço)
│  │  ├─ provider.ts            interface; Go Plus primeiro, Copilot manual secundário
│  │  └─ goplus.ts              cliente; headers a VERIFICAR contra o contrato real do Go Plus antes de codar
│  ├─ src/vault/                segredo: keyring (dev Windows) ou secret file 0600 (container); nunca expõe valor
│  ├─ src/routes/
│  │  ├─ health.ts              GET /api/health (liveness + versão) — healthcheck do compose usa
│  │  ├─ feed.ts                GET /api/feed · GET /api/feed/:id (dossiê) ·
│  │  │                         POST /api/correction/vote · POST /api/feed/:id/{save,discard,like}
│  │  ├─ schedule.ts            GET/POST /api/schedule (API-first; UI Rotinas é tela 7, a fazer)
│  │  ├─ diagnostics.ts         POST /api/project/sync → caso · GET /api/diagnostics
│  │  └─ findings.ts            GET /api/findings (card ACHADOS)
│  └─ tests/                    bun:test hermético: sem rede, sem relógio, SEM keyring do OS
├─ web/                         MUNDO 3 — EXISTE (vai subindo da main; F0 substitui o Feed.tsx)
│  ├─ src/pages/Feed.tsx        SUBSTITUÍDO pelo desenho congelado (docs/design/ux.md)
│  ├─ src/lib/api.ts            sobrevive; estendido com o §7.3 + quarteto do Hatch
│  ├─ src/components/           Card · Tag · CommandCopy · PromptField · EmptyState ·
│  │                            Skeleton · Icon · Sidebar · brand/* — reutilizados (§7.4)
│  └─ src/styles/tokens.css     tokens vivos da marca (--kira-*); quem batiza é o design
├─ scripts/
│  └─ r0-probe.sh               sonda R0 NATIVA (Git Bash): bin v1 como referência —
│                               build + duas rodadas byte a byte + WAL no filesystem local
├─ .github/workflows/ci.yml     MÍNIMO: fmt+clippy -D warnings+test+build (Rust); lint+test (TS).
│                               Cresce depois, sem virar gargalo. [entra na F0]
└─ docs/                        adr/ (ledger zerado: 0001-0005) · plans/ · design/ · marca/ · re/
```

## 4 · Alvos de escrita (cada escritor declara onde toca)

| Quem | Escreve onde | Por quê |
|---|---|---|
| bin | **apenas** o report.json no caminho declarado no request | contrato do Muse; nunca toca `.kira/` |
| server | `.kira/kira.db` (WAL) + `.kira/spawn/<generation>/{request,report}.json` | estado canônico + contrato arquivado (auditável, retention N rodadas) |
| web | **nada** em disco | read-only é lei (ADR-0004) |
| ollama sidecar | volume próprio | isolado do estado |

## 5 · Fatias (1 sessão = 1 PR, nesta ordem)

| # | Fatia | DoD (verificável) | Fora de escopo |
|---|---|---|---|
| R0 | Sonda nativa na máquina do dono | `scripts/r0-probe.sh` (Git Bash) PASSA: bin v1 (referência) compila nativo; triage roda com Ollama local OU falha com erro acionável (v1 é LLM-based — "offline" = sem PAT); WAL no filesystem local. Determinismo byte a byte = gate do R0b (`tests/golden.rs`) | qualquer linha do v3 |
| R0b1 | Bin novo mínimo | `kira triage --request <request.json> --report <report.json>` offline: âncoras extraídas (stdlib, sem regex) + **validação de existência (`exists`) + normalização mínima via `repo_root`** (decisão 22/12, 3ª rodada); report sempre gravado com remediation; tests/golden.rs verde **contra repo-fake controlado** (exists:true e exists:false cobertos) | ADO, LLM, rede, wiki, heurística multi-stack (R0b1.1), contexto/fingerprint (R0b1.1), stack traces (R0b1.2) |
| F0 | Esqueleto nativo | `bun run dev` sobe server + web; `cargo run -p kira -- triage` compila; `GET /api/health` 200 com versão; ci.yml mínimo verde; **SPIKE `bun --compile` (ADR-0007) com veredito registrado** | Feed real; compose (ADR-0006); empacotamento final (ADR-0007 decide) |
| F1 | Ponte offline | composer → `POST /api/project/sync` (bug JSON) → spawn do bin → caso com `awaiting_approval` + `generation` no DB → card Diagnostics no Feed com pílula de estado | LLM, rede |
| F2 | Feed v0 | rodada gera 3–5 posts (pesquisa web + reflexão Go Plus) com fonte citada; custo da rodada medido E visível no card; schedule + rounds no schema; scheduler minimal com lock | UI Rotinas (tela 7), embeddings |
| F3 | Feed ↔ RAG | posts linkam casos/wiki; FTS5 primeiro; embeddings só depois de medido | Drive, livros externos |
| F4 | Curadoria | salvar/descartar/curtir afinam o Feed; modo pendências = filtro `?filter=awaiting` | expiração do card (lista de depois) |

## 6 · Contrato de dados (ADR-0005)

`state` enum (awaiting_human/awaiting_approval/awaiting_review/ok/failed) ·
`awaiting_since` · `calls_used`/`calls_max` inteiros · `rounds_today` · `next_round_at` ·
`provider_state.last_ok_at` · `summary.feed`/`summary.staging` com origem ·
`sources: [{url,title,og_image}]` · resumo de 1 linha por post.
Os 8 corpos: source · findings · correction · approval · answer · draft · goal · staging.

## 7 · Lista de depois (sem desviar o trilho)

expiração do card de aprovação · teto de waypoints/rodada · teto de posts de fonte ·
tema claro/escuro como parâmetro · teclado no Feed (§8.6, contrato antes) ·
responsivo <1440px (§8.10) · UI Rotinas/Conexões/Configurações (telas 7-9) ·
d3.1-nano no roteamento (pós-M2) · embeddings no RAG · cron completo no parser ·
UI de agendas além da API · companion no dashboard v1 · auto-update do bin com
signerCheck (padrão elevate.exe).

Dívidas registradas na revisão da F2b (não implementadas aqui):
- localização/endpoint da Oxylabs — docs se contradizem (developers.oxylabs.io);
  o dono decide com chamada real; hoje o código usa webapi.oxylabs.io/v1/search.
- `server/tests/store.test.ts:91` usa relógio de parede (pré-existente da F1).
- `claimRound` com INSERT concorrente não é tagado (corrida multi-processo:
  unique constraint crua vazaria erro não acionável).
