# ADR-0011 · Schema F2a: schedule + rounds (lease/inflight) e o corte F2a/F2b

## Contexto

F2 = Feed v0 em duas fatias. O corte original do dono colocava o scheduler minimal
(timer + lock SQLite + "rodar agora") na F2a, mas o motor da rodada (server/llm/ +
round) só existe na F2b — e a ADR-0003 (decisão 4) fixa o princípio: *o gatilho muda,
o motor não*. Sem motor não há gatilho real: um timer disparando rodadas inexistentes
ou um "rodar agora" que grava "rodada disparada" sem executar mentiria no feed
(dado ausente = omitido com causa — nunca valor decorativo).

Spec F2a aprovada pelo dono em 23/12/2026: **F2a = dados + status**; **F2b = motor +
gatilhos** (timer, lock, "rodar agora", rodada real). Registro da decisão também na
página de Ideias do Notion (23/12/2026).

## Alternativas

a) Manter timer + lock + "rodar agora" na F2a com motor stub (corte original): código
   morto ou mentira no feed — contra o princípio do gatilho/motor e contra a regra de
   honestidade de dados.
b) Scheduler externo (cron do OS, node-cron etc.): rejeitado na ADR-0003 (alternativa c)
   — 4º serviço sem necessidade.
c) Gravar lease/inflight só na F2b: adia colunas para um segundo bump de schema na
   mesma fatia seguinte — custo de migração extra sem benefício.

## Decisão

1. **F2a (esta fatia) = dados + status:**
   - Migration 2 (`if (version < 2)`), tabelas batizadas pelo ADR-0003 (§7.1 do design):
     - `schedule`: id · name · schedule_expr (humanável, sintaxe mínima `todo dia
       HH:MM`) · scope (prompt/escopo da rodada) · enabled · timezone · dedup_key ·
       created_at.
     - `rounds`: id · schedule_id → schedule · day (dia-da-rodada **no TZ da rotina**,
       YYYY-MM-DD) · dedup_key (versão da rotina que gerou) · status · started_at ·
       finished_at · lease_until · created_at · `UNIQUE(schedule_id, day)`.
   - Colunas de lease/inflight (`lease_until`, status de execução) NASCEM na migration 2
     (decisão do dono 23/12) e ficam SEM CONSUMIDOR na F2a — a F2b as consome.
   - CRUD API-first (ADR-0003 decisão 5): POST/GET `/api/schedule`, PATCH
     `/api/schedule/:id` (edita/disable). Tela Rotinas (§7.1) = fatia futura.
   - GET /api/feed passa a servir `FeedStatus` REAL: config.toml com `[feed]` +
     `calls_max` presentes → `calls_used: 0` (real — LLM não existe ainda),
     `calls_max` do config, `rounds_today` do store, `next_round_at` de
     `nextDueAt(schedules enabled)`, `provider.model` do config,
     `provider.last_ok_at: null` (sem chamada de LLM na F2a). Config ausente →
     `status: null` (honesto, igual à F1).
   - **Extensão de contrato aprovada pelo dono**: `ProviderState.model` vira
     `string | null` no web — a F2a não tem modelo com `last_ok_at`. Chaves congeladas
     não mudam; isto é nullability nova, não renome.
2. **Dedup em dois níveis (ADR-0003 decisão 2, agora concreto):**
   - Nível rotina: `dedup_key` nasce em createSchedule e NÃO é regenerado em edição —
     registra qual versão da rotina gerou a rodada.
   - Nível rodada: `UNIQUE(schedule_id, day)` — edição da rotina no mesmo dia **não**
     re-roda a rodada do dia (evita duplicada ao editar); a rodada do dia seguinte
     já usa a expressão nova.
   - `rounds.day` é derivado no timezone da ROTINA (rodada sem tz é bug silencioso —
     ADR-0003 §Decisão 1).
3. **F2b = motor + gatilhos**: timer nativo + lock SQLite (lease), "rodar agora",
   server/llm/ (ACL), server/feed/{round,research,reflect}, consumo de
   `lease_until`/status das colunas que a F2a cria. Credencial Go Plus em env do
   server (`KIRA_GOPLUS_KEY`, setada pelo dono), pesquisa = Oxylabs.

## Consequências

- O status do rail deixa de ser `null` quando há config — zeros honestos visíveis
  (0 chamadas, 0 rodadas) sem motor; a leitura de "0 real vs —" (§8.8) segue pendente
  no lote de perguntas para o design.
- `nextDueAt` é determinístico e testado com relógio fixo + tz fixture (nunca relógio
  de máquina em fixture — regra dos golden).
- Sem overlap ainda: o lock SQLite só existe na F2b; a F2a não executa nada.
- Parser de cron completo continua na lista de depois (sintaxe mínima basta para
  nextDueAt da F2a).
