/// KIRA v3 — server (ADR-0002: Bun + Hono, REST/JSON, rotas em vocabulário de
/// produto). O server é o cérebro: orquestra o bin (spawn por arquivos) e o
/// Feed. Segredo de LLM NUNCA mora aqui no escopo de rota — mora em server/llm/
/// (ACL), módulo que entra na F2.

import { Hono } from "hono";
import { health } from "./routes/health";

const app = new Hono();

// Liveness do compose/CI do dono: 200 com versão é o sinal de "server de pé".
app.route("/", health);

const port = Number(process.env.PORT ?? 3000);
console.log(`kira: server ouvindo em http://localhost:${port}`);

// Padrão Hono em Bun (docs oficiais): export default { port, fetch } —
// é o que o Bun.serve consome; o `bun --watch src/main.ts` do dev usa o mesmo.
export default {
  port,
  fetch: app.fetch,
};
