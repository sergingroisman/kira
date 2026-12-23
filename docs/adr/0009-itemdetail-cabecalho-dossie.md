# ADR-0009 — Extensão opcional do ItemDetail: item_id + domain para o cabeçalho do dossiê

Data: 23/12/2026 · Status: aceito · Pedra E (Feed v3)

## Contexto

O cabeçalho do dossiê (ux.md §3.3) é `losango · item 4821 · tipo · domínio ·
idade · ×`. O contrato `ItemDetail` (§7.3, Pedra A) carrega comando, efeitos,
fontes e trilha — mas não id do item nem domínio. O `Column3` da Pedra B
desenhava o cabeçalho com strings HARDCODED ("item 4821", "Azure.DevOps"),
independente do item selecionado.

Extrair "4821" por regex do título da entrada é o anti-padrão de ancoragem por
substring que o P9 da C1 refutou.

## Alternativas

1. **Regex no título** — rejeitado: substring de apresentação vira contrato de
   dados (fragilidade silenciosa; o design muda o título e o dossiê quebra).
2. **Cabeçalho parcial sem id/domínio** — rejeitado pelo dono: divergência do
   §3.3 no commit zero.
3. **Estender `ItemDetail` com campos opcionais** — escolhido (precedente
   ADR-0008, aprovado pelo dono).

## Decisão

- `ItemDetail.item_id?: string` — o valor é o número ("4821"); a UI compõe
  "item 4821" (composição na camada de apresentação, nunca duplicada no dado).
- `ItemDetail.domain?: string` — "Azure.DevOps" no mock; API real nasce com os
  campos em F1.
- `tipo` e `idade` do cabeçalho NÃO viram campos: derivam da entrada
  selecionada (`bodyLabel[kind]` — nomes congelados no §5/§7.2 — e `entry.time`).

Ausente = `—` no cabeçalho, nunca inventado (regra 4 da pedra).

## Consequências

- Retrocompatível: `ItemDetail` sem os campos continua compilando e renderiza
  cabeçalho parcial.
- O mock `mockItemDetail` preenche ambos; dossiês reais (F1) herdam a opção.
- Mesma disciplina da ADR-0008: renomear campos congelados continua proibido;
  aqui só ADIÇÃO opcional.
