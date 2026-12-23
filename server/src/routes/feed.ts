/// routes/feed.ts — GET /api/feed real (contrato §6 do mvp-v3 / §7.3 do ux.md)
/// e GET /api/feed/:id (dossiê da Pedra E, alimentado pela trilha de eventos).
/// `status` = null na F1: sem /api/status ainda — o rail mostra "—" com a causa
/// (nunca 0 decorativo). Detecção de offline é do CLIENT (F1b).

import { Hono } from "hono";
import { dirname } from "node:path";
import type { Database } from "bun:sqlite";
import {
  countAwaiting,
  getCase,
  listEvents,
  listFeedEntries,
  type FeedEntryRow,
} from "../store/cases";
import type { ServerContext } from "./diagnostics";

export const feedRoutes = (ctx: ServerContext) => {
  const app = new Hono();

  app.get("/api/feed", (c) => {
    const entries = listFeedEntries(ctx.db).map(mapEntry);
    return c.json({
      source: "api",
      devName: process.env.KIRA_DEV_NAME ?? null,
      // §3.1: "Feed 5" = eventos esperando pessoa — contagem REAL do store
      summary: { feed: countAwaiting(ctx.db), staging: 0 },
      entries,
      status: null,
    });
  });

  app.get("/api/feed/:id", (c) => {
    const entryId = c.req.param("id");
    const caseId = Number(entryId.replace(/^diagnostics-/, ""));
    const caseRow = getCase(ctx.db, caseId);
    if (!caseRow || Number.isNaN(caseId)) {
      return c.json({ error: `item ${entryId} não existe no store local.` }, 404);
    }

    const entry = ctx.db
      .query("SELECT * FROM feed_entries WHERE case_id = ?")
      .get(caseId) as FeedEntryRow | undefined;

    const spawnDir = caseRow.report_path ? dirname(caseRow.report_path) : null;
    return c.json({
      // comando REAL que rodou — copiar copia, nunca executa (ADR-0004)
      command: spawnDir
        ? `${ctx.binPath} triage --request ${join2(spawnDir, "request.json")} --report ${caseRow.report_path}`
        : "kira triage — comando indisponível (caso sem report)",
      effects: [
        { kind: "disk", detail: caseRow.report_path ?? "report.json não gravado" },
        { kind: "net", detail: "nenhuma" },
        { kind: "llm", detail: "nenhuma" },
      ],
      sources: entry ? (JSON.parse(entry.sources_json) as ItemSource[]) : [],
      trail: listEvents(ctx.db, caseId),
    } satisfies DossierResponse);
  });

  return app;
};

type ItemSource = { url: string; title: string; og_image: string | null };
type DossierResponse = {
  command: string;
  effects: Array<{ kind: "disk" | "net" | "llm"; detail: string }>;
  sources: ItemSource[];
  trail: Array<{ hora: string; evento: string }>;
};

function join2(dir: string, file: string): string {
  return `${dir}/${file}`;
}

function mapEntry(row: FeedEntryRow) {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    detail: row.detail,
    time: row.time,
    state: row.state,
    awaiting_since: row.awaiting_since,
    sources: JSON.parse(row.sources_json) as ItemSource[],
    // body por kind: diagnostics carrega DiagnosticsData (ADR-0010)
    ...(row.body_json ? { diagnostics: JSON.parse(row.body_json) } : {}),
  };
}
