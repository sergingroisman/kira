# ADR-0008 — Extensão opcional do contrato §7.3: ApprovalData + trecho/âncoras do staging

Data: 23/12/2026 · Status: aceito · Pedra C2 (Feed v3)

## Contexto

A Pedra A congelou o contrato §7.3 do ux.md. A Pedra C2 implementa os 6 corpos
restantes e o desenho (ux.md §5) exige nos cards:

- **Escrita (approval):** comando em cerca pontilhada + efeitos `disco · rede · llm`
  — hoje esses dados só existem no `ItemDetail` (coluna 3 / dossiê).
- **Staging:** página candidata com caminho, selo `staging`, trecho e âncoras —
  o contrato só carrega `{ path }`.

Sem os dados, os cards nascem visualmente vazios contra o desenho.

## Alternativas

1. **Card de coluna 2 lê o `ItemDetail`** — rejeitado: inverte a dependência
   (o card da coluna 2 buscando dado de coluna 3) e acopla a coluna 2 ao
   endpoint de dossiê.
2. **Render só com o que o contrato tem hoje** — rejeitado pelo dono: entrega
   2 cards incompletos vs §5; a dívida nasce no commit zero.
3. **Estender o contrato com campos OPCIONAIS** — escolhido.

## Decisão

Estender `FeedEntry` com campos retrocompatíveis (zero breaking change):

- `approval?: ApprovalData { command, effects: [{ kind: disk|net|llm, detail }] }`
- `StagingData.pages[].trecho?: string` e `.ancoras?: string[]`

Mock preenchido; a API real (F1) nasce já com os campos. Ausente = omitido,
nunca inventado (regra 4 da pedra C: dado ausente é `—` com a causa).

## Consequências

- Quem já consome `approval`/`staging` sem os campos continua funcionando.
- O selo `gerada` do corpo Fonte segue pendente: não existe campo no contrato
  e derivar de substring é o anti-padrão refutado pelo P9 — se o desenho
  confirmar, entra como campo novo (`Source.generated?`) em outra decisão.
- Contrato renomeado continua proibido; esta ADR cobre só ADIÇÃO opcional.
