/// routes/feed.ts — GET /api/feed real (contrato §6 do mvp-v3 / §7.3 do ux.md)
/// e GET /api/feed/:id (dossiê F1 da Pedra E + dossiê da rodada F2b).
/// `status`: REAL quando `.kira/config.toml` tem `[feed]` com `calls_max`
/// (calls_used e last_ok_at reais do kv LLM — F2b; rounds_today do store;
/// next_round_at das rotinas enabled). Config ausente/inválida → null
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
import {
  countRoundsTodayBySchedule,
  getSchedule,
  nextDueAt,
} from "../store/schedule";
import { getRoundByCaseId } from "../store/rounds";
import { getCallsUsed, getLastOkAt, utcDay } from "../llm";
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
    const target = parseFeedTarget(entryId);
    if (!target) {
      return c.json({ error: `item ${entryId} não existe no store local.` }, 404);
    }

    // Post da rodada: exige a feed_entries com ESSE id exato — post removido
    // por regeneração (5→3) não pode montar dossiê fantasma do case.
    if (target.kind === "post") {
      const postEntry = ctx.db
        .query("SELECT id FROM feed_entries WHERE id = ?")
        .get(entryId) as { id: string } | undefined;
      if (!postEntry) {
        return c.json(
          {
            error: `post ${entryId} não existe no feed.`,
            remediation:
              "post saiu do feed — regeneração trocou os posts; recarregue GET /api/feed.",
          },
          404,
        );
      }
    }

    const caseId = target.caseId;
    const caseRow = getCase(ctx.db, caseId);
    if (!caseRow) {
      return c.json({ error: `item ${entryId} não existe no store local.` }, 404);
    }

    // Caso COM report_path = dossiê da F1 (triage), intocado.
    if (caseRow.report_path) {
      const entry = ctx.db
        .query("SELECT * FROM feed_entries WHERE case_id = ?")
        .get(caseId) as FeedEntryRow | undefined;

      const spawnDir = dirname(caseRow.report_path);
      return c.json({
        // comando REAL que rodou — copiar copia, nunca executa (ADR-0004)
        command: `${ctx.binPath} triage --request ${join2(spawnDir, "request.json")} --report ${caseRow.report_path}`,
        effects: [
          { kind: "disk", detail: caseRow.report_path },
          { kind: "net", detail: "nenhuma" },
          { kind: "llm", detail: "nenhuma" },
        ],
        sources: entry ? (JSON.parse(entry.sources_json) as ItemSource[]) : [],
        trail: listEvents(ctx.db, caseId),
      } satisfies DossierResponse);
    }

    // Caso SEM report_path = dossiê da RODADA (F2b, ADR-0012): comando, efeitos,
    // fontes dos posts do case e trilha saem da round row + feed_entries + events.
    const round = getRoundByCaseId(ctx.db, caseId);
    const schedule = round ? getSchedule(ctx.db, round.schedule_id) : null;
    let command: string;
    if (round && round.trigger === "manual") {
      command = `POST /api/schedule/${round.schedule_id}/run`;
    } else if (round && schedule) {
      command = `scheduler: ${schedule.schedule_expr} ${schedule.timezone}`;
    } else {
      command = "rodada sem registro no store (comando indisponível)";
    }
    const postRows = ctx.db
      .query(
        "SELECT sources_json FROM feed_entries WHERE case_id = ? AND kind = 'source' ORDER BY rowid",
      )
      .all(caseId) as Array<{ sources_json: string }>;
    const sources = postRows.flatMap(
      (row) => JSON.parse(row.sources_json) as ItemSource[],
    );
    const researchCount = round?.research_count ?? 0;
    return c.json({
      command,
      effects: [
        { kind: "net", detail: `Oxylabs: ${researchCount} resultados` },
        { kind: "llm", detail: roundLlmDetail(round) },
        { kind: "disk", detail: "store local (SQLite .kira)" },
      ],
      sources,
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
      model: feedConfig.model,
      // última chamada LLM que voltou OK (F2b); null antes da primeira rodada.
      last_ok_at: getLastOkAt(ctx.db),
    },
    // contador REAL por dia UTC (ADR-0012 §5) — kv `llm_calls:<dia>`.
    calls_used: getCallsUsed(ctx.db, utcDay(now)),
    calls_max: feedConfig.calls_max,
    // dia local de CADA rotina (TZ dela), não o dia UTC — ADR-0011.
    rounds_today: countRoundsTodayBySchedule(ctx.db, now),
    next_round_at: nextDueAt(ctx.db, now),
  };
}

/// Efeito LLM honesto derivado de round.llm_calls (contado assim que o
/// provider do Go Plus devolve 2xx, mesmo se a normalização rejeitar os posts):
/// skipped = teto (nenhuma); >=1 = n chamadas cobradas; 0 = falhou antes da
/// reflexão (pesquisa/config/claim) — nunca hardcode de 1 chamada.
function roundLlmDetail(round: {
  status: string;
  llm_calls: number | null;
} | null): string {
  if (!round) return "nenhuma (rodada sem registro)";
  if (round.status === "skipped") return "nenhuma (teto)";
  const calls = round.llm_calls ?? 0;
  if (calls >= 1) {
    return `Go Plus: ${calls} ${calls === 1 ? "chamada" : "chamadas"} (reflect)`;
  }
  return "Go Plus: 0 chamadas (falhou antes da reflexão)";
}

/// Id do feed → tipo/caseId: `post-<caseId>-<idx>` (rodada, F2b) ou
/// `diagnostics-<caseId>` (triage, F1). Fora desses formatos → null (404).
function parseFeedTarget(
  raw: string,
): { kind: "post" | "diagnostics"; caseId: number } | null {
  const postMatch = /^post-(\d+)-(\d+)$/.exec(raw);
  if (postMatch) return { kind: "post", caseId: Number(postMatch[1]) };
  const diagnosticsMatch = /^diagnostics-(\d+)$/.exec(raw);
  if (diagnosticsMatch) {
    return { kind: "diagnostics", caseId: Number(diagnosticsMatch[1]) };
  }
  return null;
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
