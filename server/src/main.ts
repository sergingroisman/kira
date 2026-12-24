/// KIRA v3 — server (ADR-0002: Bun + Hono, REST/JSON, rotas em vocabulário de
/// produto). O server é o cérebro: orquestra o bin (spawn por arquivos) e o
/// Feed. Segredo de LLM NUNCA mora aqui no escopo de rota — mora em server/llm/
/// (ACL), módulo que entra na F2.

import { Hono } from "hono";
import { health } from "./routes/health";
import { feedRoutes } from "./routes/feed";
import { diagnosticsRoutes } from "./routes/diagnostics";
import { scheduleRoutes } from "./routes/schedule";
import { openDb } from "./store/db";
import { migrate } from "./store/migrate";
import { tick } from "./feed/scheduler";
import { GoPlusProvider } from "./llm";
import { OxylabsProvider } from "./feed/research";
import { resolve } from "node:path";

const app = new Hono();

// Liveness do compose/CI do dono: 200 com versão é o sinal de "server de pé".
app.route("/", health);

// Estado canônico (decisão 4 do mvp-v3): 1 SQLite, WAL, caminho por KIRA_DB.
const db = openDb();
migrate(db);

const llm = new GoPlusProvider();
const research = new OxylabsProvider();

const serverContext = {
  db,
  // .kira/ do CWD do server — território do projeto (ADR-0006, nativo primeiro)
  stateDir: resolve(".kira"),
  binPath: process.env.KIRA_BIN ?? "kira",
  llm,
  research,
};

app.route("/", feedRoutes(serverContext));
app.route("/", diagnosticsRoutes(serverContext));
app.route("/", scheduleRoutes(serverContext));

const port = Number(process.env.PORT ?? 3000);
console.log(`kira: server ouvindo em http://localhost:${port}`);

// Scheduler de runtime (ADR-0012 §9): tick determinístico a cada 60s. GUARD
// KIRA_SCHEDULER=off impede o timer em testes/herméticos — testes NUNCA importam
// main.ts (o guard é a trava extra contra rodada/rede acidental).
if (process.env.KIRA_SCHEDULER !== "off") {
  setInterval(() => {
    tick(db, { llm, research, stateDir: serverContext.stateDir }, new Date()).catch(
      (cause: unknown) => {
        const reason = cause instanceof Error ? cause.message : String(cause);
        console.error(`kira: tick do scheduler falhou — ${reason}`);
      },
    );
  }, 60_000);
}

// Padrão Hono em Bun (docs oficiais): export default { port, fetch } —
// é o que o Bun.serve consome; o `bun --watch src/main.ts` do dev usa o mesmo.
export default {
  port,
  fetch: app.fetch,
};
