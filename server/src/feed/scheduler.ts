/// feed/scheduler.ts — tick determinístico do scheduler (F2b, ADR-0012 §9).
/// Marca "devida" = expressão/fuso válidos (mesma regra de pulo do nextDueAt),
/// ocorrência do dia local <= now e NENHUMA round do dia (UNIQUE schedule_id/day)
/// — rodada do dia já feita (ok/falhou/skip) não re-executa no tick; retake é
/// manual após o lease. Roda sequencial e aguarda cada rodada (teste hermético).
/// O timer de runtime mora em main.ts (setInterval 60s, guard KIRA_SCHEDULER).

import type { Database } from "bun:sqlite";
import { getRoundForDay } from "../store/rounds";
import {
  isValidTimezone,
  listSchedules,
  localDay,
  localOccurrence,
  parseScheduleExpr,
} from "../store/schedule";
import { runRound, type RoundDeps, type RoundResult } from "./round";

export async function tick(
  db: Database,
  deps: RoundDeps,
  now: Date,
): Promise<RoundResult[]> {
  const results: RoundResult[] = [];
  for (const schedule of listSchedules(db)) {
    if (!schedule.enabled) continue;
    const parsed = parseScheduleExpr(schedule.schedule_expr);
    if (!parsed.ok) continue;
    if (!isValidTimezone(schedule.timezone)) continue;

    const occurrence = localOccurrence(now, parsed.time, schedule.timezone);
    if (occurrence.getTime() > now.getTime()) continue; // ainda não chegou a hora

    const day = localDay(now, schedule.timezone);
    if (getRoundForDay(db, schedule.id, day)) continue; // já houve rodada hoje

    results.push(await runRound(deps, db, schedule, "scheduled", now));
  }
  return results;
}
