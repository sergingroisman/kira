/// spawn/report.ts — lê e valida o report.json do bin (contrato REAL da R0b1).
/// O bin SEMPRE grava o report (contrato do Muse), inclusive em erro
/// (status:"error" + remediation). Report malformado = erro TAGADO com
/// remediation acionável — nunca body cru (persona §3).

import { readFile } from "node:fs/promises";

export type TriageFinding = {
  kind: string;
  path: string;
  line: number | null;
  exists: boolean;
  text: string;
};

export type TriageReport = {
  generation: number;
  status: "ok" | "error";
  findings: TriageFinding[];
  summary: { findings: number; found: number; not_found: number };
  remediation: string | null;
};

/// Erro tagado — o remediation diz o que fazer, não o que quebrou (persona §3).
export class ReportValidationError extends Error {
  remediation: string;

  constructor(motivo: string) {
    super(`report.json malformado: ${motivo}`);
    this.name = "ReportValidationError";
    this.remediation = `o report.json não está no contrato da R0b1 (${motivo}). verifique o binário (KIRA_BIN), rode "cargo build -p kira" e sincronize de novo.`;
  }
}

export async function readTriageReport(reportPath: string): Promise<TriageReport> {
  let raw: string;
  try {
    raw = await readFile(reportPath, "utf8");
  } catch (cause) {
    throw new ReportValidationError(
      `não foi possível ler o arquivo (${cause instanceof Error ? cause.message : String(cause)})`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ReportValidationError("JSON inválido");
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new ReportValidationError("raiz não é um objeto");
  }
  const report = parsed as Record<string, unknown>;

  if (report.status !== "ok" && report.status !== "error") {
    throw new ReportValidationError('status tem que ser "ok" ou "error"');
  }
  if (typeof report.generation !== "number") {
    throw new ReportValidationError("generation não é número");
  }

  // status:"error" SEMPRE carrega remediation acionável (contrato do Muse).
  if (report.status === "error" && typeof report.remediation !== "string") {
    throw new ReportValidationError('status "error" sem remediation');
  }

  if (!Array.isArray(report.findings)) {
    throw new ReportValidationError("findings não é array");
  }
  for (const finding of report.findings) {
    const f = finding as Record<string, unknown>;
    if (typeof f.kind !== "string" || typeof f.path !== "string" || typeof f.exists !== "boolean") {
      throw new ReportValidationError("finding sem kind/path/exists");
    }
  }

  const summary = report.summary as Record<string, unknown> | undefined;
  if (
    typeof summary !== "object" ||
    summary === null ||
    typeof summary.findings !== "number" ||
    typeof summary.found !== "number" ||
    typeof summary.not_found !== "number"
  ) {
    throw new ReportValidationError("summary incompleto");
  }

  return {
    generation: report.generation,
    status: report.status,
    findings: report.findings as TriageFinding[],
    summary: summary as TriageReport["summary"],
    remediation: typeof report.remediation === "string" ? report.remediation : null,
  };
}
