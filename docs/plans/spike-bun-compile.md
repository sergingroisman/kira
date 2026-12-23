# SPIKE — `bun --compile` (ADR-0007, fecha o empacotamento)

> Roda na MÁQUINA DO DONO (Windows + Bun real). 1 sessão. Veredito vai para a
> ADR-0007 e decide a via de distribuição ANTES do Feed.tsx. Nada daqui muda
> o fluxo de dev (`bun run dev` continua em qualquer veredito).

## O que medir (5 números + 1 veredito)

1. **Assets estáticos embutidos**: empacotar o server com uma rota que lê um
   arquivo estático embutido (a técnica: `import indexHtml from "./index.html" with { type: "file" }`
   — verificar se a versão do Bun na tua máquina suporta `with { type: "file" }`
   e se o asset sobrevive no executável standalone).
2. **Tamanho do binário**: `bun build --compile server/src/main.ts --outfile kira-server.exe`
   — anotar o MB.
3. **Startup**: medir tempo até o `/api/health` responder 200 (3 medidas, média).
4. **Versão**: `bun --version` anotada — o ADR-0007 fixa esta versão como alvo.
5. **Runtime no Windows**: o .exe sobe standalone (sem `bun` na PATH da sessão)?

## Veredito (uma das três)

- **B (server TS compilado)**: spike bom → ADR-0007 fecha com executável único
  do server; distribuição = 2 binários (server.exe + kira.exe).
- **C (nativo sem empacotar)**: spike ruim → fica `bun run dev` + `cargo run`;
  distribuição futura via `docker build` simples (ADR-0006).
- **Registrado e adiado**: spike inconclusivo → nova sessão de spike, C segue valendo.

## Regras

- Nada do spike entra em `bin/` ou no contrato — é prova, não produto.
- O veredito com os números vai colado aqui embaixo (não em outro arquivo).

## Veredito

**(spike executado pelo Hermes no VPS — Bun 1.5.0 linux-x64 — 23/12/2026; o dono
pode confirmar o standalone no Windows com o .exe gerado por cross-compile)**

| # | Medida | Resultado |
|---|---|---|
| 1 | Asset embutido (`import x from "./index.html" with { type: "file" }`) | ✅ **PROVADO** — o `/` serviu o HTML de dentro do executável |
| 2 | Tamanho do binário | **161.192.464 B (~154 MiB)** linux · **162.598.912 B (~155 MiB)** windows (cross-compile `--target=bun-windows-x64`, 4,5 s) |
| 3 | Startup (spawn → primeiro 200 no /api/health) | **26–29 ms** (3 amostras) |
| 4 | Versão do Bun | **1.5.0** |
| 5 | Standalone sem Bun na PATH | ✅ 200 com `PATH=/usr/bin:/bin` |

**Veredito do spike: BOM → migra para B (server TS compilado).** Asset embute,
startup de 26 ms, standalone de verdade, cross-compile de Windows a partir do
Linux funciona. O preço na mesa: **~155 MiB por executável** (runtime Bun
embutido) — é o custo da via de distribuição em binário único, e é aceitável
para single-user local.

**Decisão final: pendente do veto do dono** (ADR-0007 — "IA nunca aprova").
Se o veto vier, C segue valendo e nada se perde: o spike é prova, não produto.
