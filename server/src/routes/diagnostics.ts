/// routes/diagnostics.ts — POST /api/project/sync (§7.1 do ux.md / DoD da F1):
/// web manda { text, repo_root } (Ajuste 2 do dono: o id NÃO vem do web) →
/// server cria o caso (INSERT → id) → monta request.json → spawn do bin →
/// valida report.json → cria a entrada do Feed → retorna { case_id, status }.
/// Fora de escopo na F1: LLM e rede (mvp-v3 §5).

import { Hono } from "hono";
import { basename, dirname, join } from "node:path";
import type { Database } from "bun:sqlite";
import {
  appendEvent,
  createCase,
  createFeedEntry,
  nextGeneration,
  nowIso,
  relativeTime,
  updateCaseReport,
  type Source,
} from "../store/cases";
import { buildTriageRequest, writeTriageRequest } from "../spawn/request";
import { runTriage } from "../spawn/runner";
import { readTriageReport, type TriageReport } from "../spawn/report";
import type { LlmProvider } from "../llm";
import type { ResearchProvider } from "../feed/research";

export type ServerContext = {
  db: Database;
  /** raiz do estado do server (`.kira/`): o arquivo spawn/ é AUDITÁVEL aqui */
  stateDir: string;
  binPath: string;
  /** relógio injetável — testes herméticos passam data fixa; ausente = relógio do server */
  now?: () => Date;
  /** providers injetáveis (testes herméticos usam fake; ausente = real) */
  llm?: LlmProvider;
  research?: ResearchProvider;
};

const MAX_TEXT_LENGTH = 10_000;

export const diagnosticsRoutes = (ctx: ServerContext) => {
  const app = new Hono();

  app.post("/api/project/sync", async (c) => {
    let body: { text?: unknown; repo_root?: unknown };
    try {
      body = await c.req.json();
    } catch {
      return c.json(
        { error: "corpo precisa ser JSON com { text, repo_root }." },
        400,
      );
    }

    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) {
      return c.json(
        { error: "o texto do bug é obrigatório — descreva o que quebrou." },
        400,
      );
    }
    if (text.length > MAX_TEXT_LENGTH) {
      return c.json(
        {
          error: `o texto passa do limite de ${MAX_TEXT_LENGTH} caracteres. encurte a descrição ou anexe o trecho de código em arquivo.`,
        },
        400,
      );
    }
    const repoRoot = typeof body.repo_root === "string" && body.repo_root.trim() ? body.repo_root.trim() : undefined;

    // 1. caso nasce com awaiting_approval + generation (decisão 4 do mvp-v3)
    const generation = nextGeneration(ctx.db);
    const caseId = createCase(ctx.db, { text, repoRoot, generation });
    appendEvent(ctx.db, caseId, "sync", nowIso());

    // 2. request.json POR ARQUIVOS em .kira/spawn/<generation>/
    const spawnDir = join(ctx.stateDir, "spawn", String(generation));
    const requestPath = writeTriageRequest(
      spawnDir,
      buildTriageRequest({ generation, itemId: caseId, text, repoRoot }),
    );
    const reportPath = join(spawnDir, "report.json");

    // 3. spawn do bin (timeout 90s) + validação do report
    const spawn = await runTriage({ binPath: ctx.binPath, requestPath, reportPath });
    let report: TriageReport | null = null;
    let reportError: string | null = null;
    try {
      report = await readTriageReport(reportPath);
    } catch (cause) {
      reportError =
        cause instanceof Error ? cause.message : "report ilegível";
    }
    appendEvent(ctx.db, caseId, "triage", nowIso());

    if (spawn.error || !report || report.status === "error") {
      // Erro tagado (bin ausente, report inválido, status error): caso failed
      // com remediation na tela — nunca 500 cru nem caso órfão (judge F1a).
      updateCaseReport(ctx.db, caseId, reportPath, "failed");
      appendEvent(ctx.db, caseId, "falhou", nowIso());
      createFeedEntry(ctx.db, {
        id: `diagnostics-${caseId}`,
        caseId,
        kind: "diagnostics",
        title: firstLine(text, caseId),
        detail: `${relativeSpawnPath(ctx.stateDir, spawnDir)} · erro tagado`,
        time: relativeTime(nowIso()),
        state: "failed",
        awaitingSince: null,
        sources: [],
        body: {
          case_id: caseId,
          anchors: report?.findings ?? [],
          summary: report?.summary ?? { findings: 0, found: 0, not_found: 0 },
          remediation:
            spawn.error ??
            report?.remediation ??
            spawnRemediation(reportError),
        },
      });
      return c.json(
        {
          case_id: caseId,
          status: "error",
          remediation:
            spawn.error ?? report?.remediation ?? spawnRemediation(reportError),
        },
        200,
      );
    }

    // 4. caso ok — a pílula de estado segue "aguarda você" (§3.3/§6)
    updateCaseReport(ctx.db, caseId, reportPath, "awaiting_approval");
    appendEvent(ctx.db, caseId, "aguardando aprovação", nowIso());
    createFeedEntry(ctx.db, {
      id: `diagnostics-${caseId}`,
      caseId,
      kind: "diagnostics",
      title: firstLine(text, caseId),
      detail: relativeSpawnPath(ctx.stateDir, spawnDir),
      time: relativeTime(nowIso()),
      state: "awaiting_approval",
      awaitingSince: nowIso(),
      sources: report.findings.map((f): Source => ({ url: f.text, title: f.text, og_image: null })),
      body: {
        case_id: caseId,
        anchors: report.findings,
        summary: report.summary,
      },
    });

    return c.json({ case_id: caseId, status: "ok" }, 200);
  });

  // GET /api/diagnostics — lista de casos (§7.1; tela Diagnóstico entra depois)
  app.get("/api/diagnostics", (c) => {
    return c.json({ cases: ctx.db.query("SELECT * FROM cases ORDER BY id DESC").all() });
  });

  return app;
};

function firstLine(text: string, caseId: number): string {
  const line = text.split("\n")[0]?.trim() ?? "";
  return line.length > 0 ? line : `item ${caseId}`;
}

function relativeSpawnPath(stateDir: string, spawnDir: string): string {
  return `${basename(stateDir)}/spawn/${basename(spawnDir)}`;
}

function spawnRemediation(reportError: string | null): string {
  return `${reportError ?? "report ilegível"}. verifique o binário (KIRA_BIN), rode "cargo build -p kira" e sincronize de novo.`;
}
