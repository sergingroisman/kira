# ADR-0001 · Idioma, vocabulário em 2 camadas e nome do binário

## Contexto

Produto para devs que falam PT-BR; código precisa sobreviver a busca e revisão.
O design congelado (`docs/design/`) materializa o vocabulário nos rascunhos (ux.md §7,
"ADR-6 v2") e a marca vive em `docs/marca/README.md`. O composer aceita `kira ...`
(§10-03 do REA), então o comando do usuário É o nome do produto. Padrão REA observado:
módulos internos carregam nome de domínio (pty-host, cli-spawn-host, sandbox.exe) e o
binário principal carrega o nome do produto (claude.exe, Grok Bot.exe, Muse.Root.exe).

## Alternativas

a) Renomear comandos com arquétipos (mapa arquivado do v1): custo de migração, quebra
   busca, e o rename já foi rejeitado pelo dono (22/12). Registro honesto de auditoria:
   o mapa de arquétipos era PROPOSTA, não história — scout NUNCA existiu no v1; o mapa
   real do v1 está em `docs/nomenclatura.md` na main (codex/lens/scribe/watch/judge/read).
b) Binário com nome técnico (kira3, kira-bin): diverge do comando que o usuário digita
   e fere o padrão REA (nome de papel é para AUXILIARES; o bin v3 é o produto).
c) Identificadores em PT-BR: quebra busca e revisão num repo de código internacional.

## Decisão

1. Identificadores em EN. Comentários e tudo que o humano lê em PT-BR — o comentário
   carrega o porquê, com contexto e história (persona §3).
2. Vocabulário em 2 camadas: tabela canônica é `docs/design/ux.md` §7 — a UI fala
   "aguardando você", o código fala `awaiting_approval`; rotas onde o §7 define
   (`/api/feed`, `/correction/vote`, `/feed/:id/{save,discard,like}`) seguem o §7.
3. O binário chama `kira` (nome do produto): crate `kira`, `[[bin]] name = "kira"`,
   `bin/` é workspace member com Cargo.toml próprio. A pasta se chamar `bin/` é decisão
   consciente de distribuição, não nome de domínio.

## Consequências

- Zero migração de comandos: sem alias, sem deprecação — o mapa de arquétipos fica arquivado.
- Conflito v1×v3 na mesma máquina não existe: o v3 roda em Docker dentro da pasta do
  projeto e nunca toca o PATH; em dev é `cargo run -p kira -- triage`, sem instalar.
- A UI nunca mostra jargão interno; o código nunca mostra frase de produto.
- Identidade visual (pato flat/pixel, tokens) é referida, não duplicada: quem batiza é o
  design (`docs/marca/README.md`).
