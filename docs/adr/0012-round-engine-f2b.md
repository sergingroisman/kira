# ADR-0012 · Motor da rodada (F2b): 1 rodada = 1 case, lease, teto e custo

## Contexto

F2b fecha o motor do Feed v0: pesquisa (Oxylabs) → reflexão (Go Plus) → 3–5 posts com
fonte real, disparados por rotina do usuário (ADR-0003) ou por "rodar agora". A F2a
entregou os dados (schedule + rounds com lease/inflight sem consumidor). Aprovação do
dono em 23/12/2026 (spec 1–10 + 3 decisões registradas na página de Ideias do Notion).

## Alternativas

a) Posts sem case (feed_entries soltas): impossível — `feed_entries.case_id` é NOT
   NULL (toda entrada aponta para o dossiê da F1); soltas quebrariam a FK e o dossiê.
b) 1 post = 1 case: multiplicaria dossiês (3–5 por rodada) e duplicaria a trilha de
   eventos (pesquisa/reflexão) que é da RODADA, não do post.
c) HTTP 202 + polling no "rodar agora": estado de progresso + polling no web — escopo
   extra sem necessidade para v0 (rodada leva ~10–30s).

## Decisão

1. **1 rodada = 1 case.** Os 3–5 posts são `feed_entries` kind `source`, state `ok`,
   `og_image: null` (fetch de OG = depois — null honesto), ids `post-<caseId>-<idx>`,
   apontando para o case da rodada. Trilha do dossiê recebe os eventos: pesquisa ok,
   reflexão ok, rodada concluída/falhou — at-least-once auditável.
2. **Migration 3**: `rounds` ganha `case_id` (dossiê ↔ rodada), `trigger`
   ('scheduled'/'manual'), `posts_count`, `research_count` — o dossiê da rodada se
   compõe da round row, sem parsear labels de evento.
3. **Lease/overlap**: claim ANTES da rede (`status='running'` + `lease_until` =
   now+600s). Overlap com lease válido = bloqueado; lease vencido = retake
   (at-least-once, ADR-0003 §Consequências). Regeneração manual ("rodar agora") reusa
   o case do dia e troca os posts — posts regeneráveis por rodada.
4. **ACL**: só `server/src/llm/` lê `KIRA_GOPLUS_KEY`; toda chamada precedida de
   `// LLM porque:`. `KIRA_OXYLABS_KEY` mora em research.ts. Ambas em `server/.env`,
   setadas PELO DONO (nunca por agente). Chave ausente = erro tagado com remediation.
5. **Custo**: `calls_used` conta por **dia UTC do server** (kv `llm_calls:<dia>`) —
   determinístico; é o custo do provider, não do usuário. 1 chamada Go Plus por rodada
   (reflection); pesquisa não é LLM. `last_ok_at` real após a 1ª chamada ok.
6. **Teto**: `calls_used ≥ calls_max` → rodada `skipped` + evento na trilha, zero
   chamada LLM. Config de feed ausente → rodada não roda (erro honesto).
7. **"Rodar agora"** é HTTP **síncrono** (`POST /api/schedule/:id/run`): resposta traz
   a rodada pronta/falhada; 409 honesto quando overlap.
8. **Parser TOML sem arrays** (decisão da F2a): `topics = "rust, bun, arquitetura"`
   (string separada por vírgula) no `[feed]` do `.kira/config.toml`. Pesquisa roda 1
   query por tópico; o `scope` da rotina entra no prompt da reflexão.
9. **Timer**: `tick(db, deps, now)` puro testável + `setInterval(60s)` em `main.ts`
   com guard `KIRA_SCHEDULER=off` (testes nunca sobem timer nem rede real — provider
   fake injetado).

## Consequências

- O rail deixa de mostrar zeros: `calls_used`/`last_ok_at` reais a partir da primeira
  rodada; `rounds_today` (F2a) passa a contar rodadas de verdade.
- O dossiê da rodada é o segundo tipo de `GET /api/feed/:id` (diagnostics = F1): o
  parser de id e o builder ramificam por `report_path` presente/ausente.
- `grain` de dia: rounds usam o dia LOCAL da rotina (F2a/ADR-0011), calls_used usa UTC
  — grãos distintos e DELIBERADOS; o agregador nunca deve misturar os dois.
- Saída do LLM não é confiável: reflexão normalizada (3–5 posts; fora da faixa = erro
  tagado) — nunca confiar no modelo sem validar contrato.
