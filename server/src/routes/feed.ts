/// routes/feed.ts — GET /api/feed real (contrato §6 do mvp-v3 / §7.3 do ux.md)
/// e GET /api/feed/:id (dossiê da Pedra E, alimentado pela trilha de eventos).
/// `status` (F2a): REAL quando `.kira/config.toml` tem `[feed]` com
/// `calls_max` (calls_used = 0 real — não existe LLM na F2a, rounds_today do
/// store, next_round_at das rotinas enabled). Config ausente/inválida → null
/// (honesto, igual à F1: o rail mostra "—" com causa, nunca 0 decorativo).

import { Hono } from "hono";
import { dirname } from "node:path";
import { ConfigParseError, loadFeedConfig } from "../config";
import {
  countAwaiting,
  getCase,
  listEvents,
  listFeedEntries,
  type FeedEntryRow,
} from "../store/cases";
import { countRoundsTodayBySchedule, nextDueAt } from "../store/schedule";
import type { ServerContext } from "./diagnostics";

export type FeedStatusPayload = {
  provider: { model: string | null; last_ok_at: string | null };
  calls_used: number;
  calls_max: number;
  rounds_today: number;
  next_round_at: string | null;
};

export const feedRoutes = (ctx: ServerContext) => {
  const app = new Hono();

  app.get("/api/feed", (c) => {
    const now = ctx.now ? ctx.now() : new Date();
    const entries = listFeedEntries(ctx.db).map(mapEntry);
    return c.json({
      source: "api",
      devName: process.env.KIRA_DEV_NAME ?? null,
      // §3.1: "Feed 5" = eventos esperando pessoa — contagem REAL do store
      summary: { feed: countAwaiting(ctx.db), staging: 0 },
      entries,
      status: buildFeedStatus(ctx, now),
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

/// Monta o status real do rail. Sem config válida com `[feed].calls_max` →
/// null: nenhum número inventado (regra de honestidade de dados, ADR-0011).
function buildFeedStatus(ctx: ServerContext, now: Date): FeedStatusPayload | null {
  let feedConfig;
  try {
    feedConfig = loadFeedConfig(ctx.stateDir);
  } catch (cause) {
    if (cause instanceof ConfigParseError) {
      // config malformada: mantém status null no contrato, mas o stderr leva a
      // causa acionável (message + remediation) — "—" mudo mentiria a origem.
      console.error(
        `kira: feed status indisponível — ${cause.message} ${cause.remediation}`,
      );
      return null;
    }
    throw cause;
  }
  if (!feedConfig) return null;

  return {
    provider: {
      // F2a não chama LLM: sem last_ok_at e o modelo só aparece se o config o declara.
      model: feedConfig.model,
      last_ok_at: null,
    },
    // 0 REAL: não existe chamada de LLM nesta fatia (motor = F2b).
    calls_used: 0,
    calls_max: feedConfig.calls_max,
    // dia local de CADA rotina (TZ dela), não o dia UTC — ADR-0011.
    rounds_today: countRoundsTodayBySchedule(ctx.db, now),
    next_round_at: nextDueAt(ctx.db, now),
  };
}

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
