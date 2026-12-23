# ADR-0007 · Empacotamento: nativo agora, spike de `bun --compile` na F0

## Contexto

O dono propôs (22/12, 2ª rodada) binário único Rust (Axum + web estática + spawn)
como via principal de entrega — padrão REA (Muse/Claude/Grok são monolíticos),
resolvendo dev sem Docker. Alternativas avaliadas com trade-offs; o Hermes levantou
que o monólito Rust tira o server do DNA do dono (TS) e ofereceu `bun build
--compile` como executável único do server TS [aproximado — verificar estabilidade
da versão do Bun].

## Alternativas

a) Rust monólito (Axum embutido): 1 binário, fiel ao REA; server sai do TS (DNA do
   dono) e o Feed inteiro vira Rust.
b) Server TS compilado com `bun --compile`: executável único do server, DNA
   preservado; 2 binários no total; estabilidade do --compile por verificar.
c) Nativo sem empacotar agora: `cargo run` + `bun --watch`/`bun run dev`; empacotamento
   decide no fim da F0 com SPIKE medido.

## Decisão (dono, 22/12, 2ª rodada)

**OPÇÃO C com spike.** O v3 nasce nativo sem empacotar (`cargo run` + `bun run dev`).
Durante a F0, SPIKE de 1 dia verificando `bun --compile` (assets estáticos embutidos,
estabilidade da versão, tamanho do binário):
- spike bom → migra para (b) e o ADR-0007 é atualizado com a decisão final;
- spike ruim → fica em (c) e a entrega usa `docker build` simples ou compose quando
  houver destino (ADR-0006).

**DECISÃO FINAL (veto do dono, 23/12/2026): opção B — server TS compilado.**
O spike provou (docs/plans/spike-bun-compile.md): asset embutido, startup 26–29 ms,
standalone sem Bun na PATH, cross-compile de Windows a partir do Linux. O dono
aprovou o preço com o argumento do REA: **155 MiB é MENOR que Claude (239 MB) e
Grok (227 MB)**. Distribuição final: `kira.exe` (Rust, ~18 MB — juiz) +
`kira-server.exe` (TS compilado, ~155 MB — server + web estática), ~173 MB total
para single-user local. Os scripts de build do exe entram no package.json quando a
distribuição for montada (fim da F0/frente de release).

## Consequências

- **ADENDO (23/12/2026 — spike executado, ver `docs/plans/spike-bun-compile.md`):**
  o spike de `bun --compile` foi BOM (asset embutido provado, startup 26–29 ms,
  standalone sem Bun na PATH, cross-compile de Windows a partir do Linux). **A
  recomendação registrada é migra para (b)** — server TS compilado em executável
  único, distribuição em 2 binários (kira.exe Rust + kira-server.exe TS). O preço
  medido: ~155 MiB por executável (runtime Bun embutido). **A decisão final é do
  dono** — veto pendente; C segue valendo até lá.
- Adiar empacotamento NÃO é dívida desde que a DoD do F0 feche com a decisão final
  registrada aqui — sem spike, vira dívida silenciosa.
- R0b1 (bin puro) e R0b2 (server + web estática) ficam inalterados por esta decisão.
- A distribuição final (curl | sh vs download direto) decide JUNTO com a forma do
  pacote — e o padrão do dono vale: artefato baixado passa por verificação de
  assinatura/checksum antes de executar (lição do signerCheck do Grok; o próprio
  dono desconfia de `curl | sh` — persona §5).
