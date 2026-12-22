# ADR-0005 · FeedKind: 8 corpos + contrato de dados do Feed

## Contexto

ux.md §8 pendência 1: sem decisão de kind, o card não sabe qual moldura desenhar. O
código tem 6 kinds; o desenho tem 8 corpos (fonte é NOVO; escrita não tem kind; resposta
divide kind com correção). O §7.3 do ux.md lista os campos que a tela precisa e que o
payload atual não entrega (pendências §8.2-§8.3).

## Alternativas

a) 6 kinds + campo body: mantém enum pequeno, mas o card decide moldura por dois
   campos — divergência garantida entre telas (a pendência §8.2 é exatamente essa).
b) 8 kinds separados: enum maior, moldura 1:1 com o corpo.

## Decisão

1. `FeedKind` = source · findings · correction · approval · answer · draft · goal ·
   staging. (Recomendação do dono na auditoria de 22/12, adotada.)
2. O contrato de dados do feed adota o §7.3 do ux.md como requisito de API:
   `state` enum (awaiting_human / awaiting_approval / awaiting_review / ok / failed) ·
   `awaiting_since` · `calls_used` / `calls_max` INTEIROS (o `status.calls` string
   atual morre) · `rounds_today` · `next_round_at` · `provider_state.last_ok_at` ·
   `summary.feed` / `summary.staging` com origem real no store ·
   `sources: [{url, title, og_image}]` · resumo de 1 linha por post na trilha
   (padrão BrowserTaskSummaryText do Hatch).
3. Endpoint de detalhe do dossiê (coluna 3): `GET /api/feed/:id` — batismo do Hermes,
   aprovado pelo dono na rodada de 22/12.

## Consequências

- Pendências §8.1-§8.3 e §8.5 do ux.md fecham com esta decisão.
- O card decide a moldura por um campo só — `state` enum garante pílula e tom coerentes
  entre telas (§8.2).
- `summary.prs`/`goals` precisam de origem no store (tabela ou view) — sem número
  decorativo no menu (regra do design: contagem só quando existe número real).
