/// store/rounds.ts — repositório das rodadas (F2b): claim com lease, finish e
/// leitura por dia/case. Repo puro (sem rede, sem relógio de máquina: `now`
/// entra sempre injetado). O tick usa schedule.ts (parseScheduleExpr +
/// localOccurrence/localDay) — aqui não se duplica regra de agenda.
/// Status: 'running' · 'succeeded' · 'failed' · 'skipped'.

import type { Database } from "bun:sqlite";
import type { RoundRow } from "./schedule";

export type RoundTrigger = "scheduled" | "manual";

export const DEFAULT_LEASE_SECONDS = 600;

export type ClaimResult = {
  claimed: boolean;
  row: RoundRow;
};

function getRowById(db: Database, roundId: number): RoundRow | null {
  return (
    (db.query("SELECT * FROM rounds WHERE id = ?").get(roundId) as
      | RoundRow
      | undefined) ?? null
  );
}

function getRowForDay(
  db: Database,
  scheduleId: number,
  day: string,
): RoundRow | null {
  return (
    (db
      .query("SELECT * FROM rounds WHERE schedule_id = ? AND day = ?")
      .get(scheduleId, day) as RoundRow | undefined) ?? null
  );
}

function leaseIsValid(leaseUntil: string | null, now: Date): boolean {
  if (leaseUntil === null) return false;
  const until = new Date(leaseUntil).getTime();
  if (Number.isNaN(until)) return false;
  return until > now.getTime();
}

/// Tenta reservar a rodada do dia (schedule_id, day) com lease de `leaseSeconds`.
/// - sem linha: INSERT 'running' (claim novo);
/// - linha 'running' com lease VÁLIDO: overlap bloqueado (claimed=false);
/// - linha 'running' com lease VENCIDO: retake (at-least-once);
/// - linha 'failed'/'succeeded'/'skipped': só reabre se for regeneração manual
///   OU se o lease venceu.
/// `case_id` é preservado no UPDATE — regeneração reusa o dossiê do dia.
export function claimRound(
  db: Database,
  scheduleId: number,
  day: string,
  dedupKey: string,
  trigger: RoundTrigger,
  now: Date,
  leaseSeconds: number = DEFAULT_LEASE_SECONDS,
): ClaimResult {
  const nowIso = now.toISOString();
  const leaseUntil = new Date(now.getTime() + leaseSeconds * 1000).toISOString();
  const existing = getRowForDay(db, scheduleId, day);

  if (!existing) {
    const result = db
      .query(
        "INSERT INTO rounds (schedule_id, day, dedup_key, status, started_at, lease_until, created_at, trigger) VALUES (?, ?, ?, 'running', ?, ?, ?, ?)",
      )
      .run(scheduleId, day, dedupKey, nowIso, leaseUntil, nowIso, trigger);
    const row = getRowById(db, Number(result.lastInsertRowid));
    if (!row) {
      throw new Error(
        `rodada de schedule ${scheduleId} dia ${day} não foi encontrada logo após o INSERT`,
      );
    }
    return { claimed: true, row };
  }

  if (existing.status === "running" && leaseIsValid(existing.lease_until, now)) {
    return { claimed: false, row: existing };
  }

  // Regra do dono: regeneração manual reabre linha terminada mesmo dentro do
  // lease; agendada só reabre quando o lease da execução anterior venceu.
  const terminal = existing.status !== "running";
  const canReclaim =
    !terminal ||
    trigger === "manual" ||
    !leaseIsValid(existing.lease_until, now);
  if (!canReclaim) {
    return { claimed: false, row: existing };
  }

  // NÃO zera posts_count/research_count no reclaim: quem grava contadores é
  // finishRound (e a regeneração que falha restaura os contadores prévios).
  db.query(
    "UPDATE rounds SET dedup_key = ?, status = 'running', started_at = ?, finished_at = NULL, lease_until = ?, trigger = ? WHERE id = ?",
  ).run(dedupKey, nowIso, leaseUntil, trigger, existing.id);
  const row = getRowById(db, existing.id);
  if (!row) {
    throw new Error(`rodada ${existing.id} sumiu logo após o UPDATE de claim`);
  }
  return { claimed: true, row };
}

/// Fecha a rodada com status final e contadores. `now` é OBRIGATÓRIO (regra da
/// F2a): o relógio entra injetado do call site; o store nunca lê a máquina.
export function finishRound(
  db: Database,
  roundId: number,
  status: "succeeded" | "failed" | "skipped",
  postsCount: number | null,
  researchCount: number | null,
  caseId: number | null,
  now: Date,
): void {
  db.query(
    "UPDATE rounds SET status = ?, finished_at = ?, posts_count = ?, research_count = ?, case_id = ? WHERE id = ?",
  ).run(
    status,
    now.toISOString(),
    postsCount,
    researchCount,
    caseId,
    roundId,
  );
}

/// Conta uma chamada HTTP 2xx cobrada do Go Plus nesta rodada. Separado de
/// posts_count: a chamada é cobrada mesmo quando a normalização rejeita posts.
export function incrementRoundLlmCalls(db: Database, roundId: number): void {
  db.query(
    "UPDATE rounds SET llm_calls = COALESCE(llm_calls, 0) + 1 WHERE id = ?",
  ).run(roundId);
}

/// Vínculo rodada→dossiê gravado logo após a criação/reuso do case, para que
/// retake/regeneração saiba qual case reutilizar mesmo se a rodada falhar.
export function setRoundCase(db: Database, roundId: number, caseId: number): void {
  db.query("UPDATE rounds SET case_id = ? WHERE id = ?").run(caseId, roundId);
}

export function getRoundById(db: Database, roundId: number): RoundRow | null {
  return getRowById(db, roundId);
}

export function getRoundForDay(
  db: Database,
  scheduleId: number,
  day: string,
): RoundRow | null {
  return getRowForDay(db, scheduleId, day);
}

/// Última rodada que aponta para o case — o dossiê da rodada se compõe dela.
export function getRoundByCaseId(db: Database, caseId: number): RoundRow | null {
  return (
    (db
      .query("SELECT * FROM rounds WHERE case_id = ? ORDER BY id DESC LIMIT 1")
      .get(caseId) as RoundRow | undefined) ?? null
  );
}
