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

**Opção C com spike.** O v3 nasce nativo sem empacotar (`cargo run` + `bun run dev`).
Durante a F0, SPIKE de 1 dia verificando `bun --compile` (assets estáticos embutidos,
estabilidade da versão, tamanho do binário):
- spike bom → migra para (b) e o ADR-0007 é atualizado com a decisão final;
- spike ruim → fica em (c) e a entrega usa `docker build` simples ou compose quando
  houver destino (ADR-0006).

## Consequências

- Adiar empacotamento NÃO é dívida desde que a DoD do F0 feche com a decisão final
  registrada aqui — sem spike, vira dívida silenciosa.
- R0b1 (bin puro) e R0b2 (server + web estática) ficam inalterados por esta decisão.
- A distribuição final (curl | sh vs download direto) decide JUNTO com a forma do
  pacote — e o padrão do dono vale: artefato baixado passa por verificação de
  assinatura/checksum antes de executar (lição do signerCheck do Grok; o próprio
  dono desconfia de `curl | sh` — persona §5).
