# ADR-0010 — FeedKind `diagnostics`: o caso Diagnostics no Feed

Data: 23/12/2026 · Status: aceito · F1a (ponte offline)

## Contexto

O §5 do ux.md congela 8 corpos de card. O DoD da F1 (mvp-v3 §5, aprovado pelo
dono) pede "card Diagnostics no Feed com pílula de estado" — o caso que nasce
do `POST /api/project/sync` precisa aparecer no Feed. O shape do report da
R0b1 (`findings[{kind, path, line, exists, text}]` + `summary` +
`remediation`) não cabe em nenhum dos 8: achados é scan de vulnerabilidade
(severidade/alcance não se aplicam a triage) e correção pede opções de rádio
que o report não tem.

## Alternativas

1. **Reusar `findings` estendendo FindingsData** — rejeitado pelo dono: mistura
   semântica entre scan de vulnerabilidade e âncoras de triage.
2. **Reusar `correction` (§7.2 mapeia triage→correção)** — rejeitado: o report
   R0b1 não tem opções; o card nasce vazio contra o desenho.
3. **Novo FeedKind `diagnostics` com corpo próprio** — escolhido.

## Decisão

- `FeedKind` ganha `diagnostics` (9º valor); `FeedEntry.diagnostics?` carrega
  `DiagnosticsData` — shape 1:1 do report (âncoras + summary + remediation).
- O corpo (F1b) renderiza a lista de âncoras `path:linha · existe/não existe`
  + remediation em erro — leitura pura, zero execução (ADR-0004).
- O rótulo da pílula para o kind segue `waitingLabel` (ux.md §6 por corpo) —
  valor fechado na F1b com o dono.
- Nota pro design (Kombai): o corpo Diagnostics NÃO está no §5; desenho mínimo
  na mesma linguagem dos 8 corpos, aguardando o lote do design para detalhe.

## Consequências

- O contrato de API (§7.3) cresce por ADIÇÃO — renomear os 8 congelados segue
  proibido; este kind é o 9º e a ADR cita a origem (DoD aprovado do mvp-v3).
- O mock do web NÃO ganha entrada diagnostics na F1a (o corpo é da F1b) —
  contrato primeiro, zero UI (precedente da Pedra A).
