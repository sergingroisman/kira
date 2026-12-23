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

_(aguardando a rodada do dono)_
