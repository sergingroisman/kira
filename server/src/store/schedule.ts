/// store/schedule.ts — repositório das rotinas (ADR-0003) e cálculo da próxima
/// rodada (F2a). Funções puras de acesso ao SQLite; o motor da rodada e o lock
/// (lease) só existem na F2b — aqui as colunas nascem, ninguém as consome.
/// Timestamps RFC3339 UTC (mesmo formato do cases.ts).

import type { Database } from "bun:sqlite";

export type Schedule = {
  id: number;
  name: string;
  schedule_expr: string;
  scope: string;
  enabled: boolean;
  timezone: string;
  dedup_key: string;
  created_at: string;
};

export type RoundRow = {
  id: number;
  schedule_id: number;
  day: string;
  dedup_key: string;
  status: string;
  started_at: string | null;
  finished_at: string | null;
  lease_until: string | null;
  created_at: string;
  case_id: number | null;
  trigger: string;
  posts_count: number | null;
  research_count: number | null;
  llm_calls: number | null;
};

type ScheduleDbRow = Omit<Schedule, "enabled"> & { enabled: number };

export type CreateScheduleInput = {
  name: string;
  schedule_expr: string;
  scope: string;
  timezone: string;
  enabled?: boolean;
};

export type SchedulePatch = {
  name?: string;
  schedule_expr?: string;
  scope?: string;
  timezone?: string;
  enabled?: boolean;
};

export type ScheduleTime = { hour: number; minute: number };

export type ScheduleExprResult =
  | { ok: true; time: ScheduleTime }
  | { ok: false; error: string; remediation: string };

/// Sintaxe mínima da F2a: `todo dia HH:MM` (24h, dois dígitos). Cron completo
/// fica na lista de depois (ADR-0011 / mvp-v3 §7).
const SCHEDULE_EXPR_PATTERN = /^todo dia ([01]\d|2[0-3]):([0-5]\d)$/;

const SCHEDULE_EXPR_REMEDIATION =
  'use o formato "todo dia HH:MM" em 24h, com dois dígitos (ex.: "todo dia 07:00"). cron completo entra na lista de depois.';

/// Parser da expressão humanável de agenda. Inválido = erro acionável que lista
/// o formato aceito — nunca valor cru.
export function parseScheduleExpr(expr: string): ScheduleExprResult {
  const value = expr.trim();
  const match = SCHEDULE_EXPR_PATTERN.exec(value);
  if (match) {
    return {
      ok: true,
      time: { hour: Number(match[1]), minute: Number(match[2]) },
    };
  }

  if (!value.startsWith("todo dia")) {
    return {
      ok: false,
      error: 'a expressão de agenda precisa começar com "todo dia".',
      remediation: SCHEDULE_EXPR_REMEDIATION,
    };
  }
  if (!/^todo dia\s+\d/.test(value)) {
    return {
      ok: false,
      error: "faltou o horário HH:MM depois de \"todo dia\".",
      remediation: SCHEDULE_EXPR_REMEDIATION,
    };
  }
  return {
    ok: false,
    error: "horário inválido — use dois dígitos para a hora (00–23) e minutos (00–59).",
    remediation: SCHEDULE_EXPR_REMEDIATION,
  };
}

/// Valida timezone pelo próprio Intl (fonte da verdade para o cálculo do
/// nextDueAt). Em vez de manter lista de fusos, pergunta ao runtime.
export function isValidTimezone(timeZone: string): boolean {
  if (typeof timeZone !== "string" || timeZone.trim() === "") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

function mapSchedule(row: ScheduleDbRow): Schedule {
  return {
    id: row.id,
    name: row.name,
    schedule_expr: row.schedule_expr,
    scope: row.scope,
    enabled: row.enabled === 1,
    timezone: row.timezone,
    dedup_key: row.dedup_key,
    created_at: row.created_at,
  };
}

export function listSchedules(db: Database): Schedule[] {
  const rows = db.query("SELECT * FROM schedule ORDER BY id").all() as ScheduleDbRow[];
  return rows.map(mapSchedule);
}

export function getSchedule(db: Database, id: number): Schedule | null {
  const row = db.query("SELECT * FROM schedule WHERE id = ?").get(id) as
    | ScheduleDbRow
    | undefined;
  return row ? mapSchedule(row) : null;
}

/// Cria a rotina com dedup_key nova (versão da rotina). `now` é OBRIGATÓRIO —
/// o relógio entra injetado (a rota passa ctx.now ?? new Date()); o store
/// nunca lê relógio de máquina por conta própria (teste hermético).
export function createSchedule(
  db: Database,
  input: CreateScheduleInput,
  now: Date,
): Schedule {
  const enabled = input.enabled ?? true;
  const result = db
    .query(
      "INSERT INTO schedule (name, schedule_expr, scope, enabled, timezone, dedup_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      input.name,
      input.schedule_expr,
      input.scope,
      enabled ? 1 : 0,
      input.timezone,
      crypto.randomUUID(),
      now.toISOString(),
    );
  const id = Number(result.lastInsertRowid);
  const created = getSchedule(db, id);
  if (!created) {
    throw new Error(`rotina ${id} não foi encontrada logo após o INSERT`);
  }
  return created;
}

/// Edita campos da rotina. dedup_key NÃO é regenerada (ADR-0003 §Decisão 2):
/// ela registra qual versão da rotina gerou a rodada. Retorna null se o id
/// não existe.
export function updateSchedule(
  db: Database,
  id: number,
  patch: SchedulePatch,
): Schedule | null {
  const existing = getSchedule(db, id);
  if (!existing) return null;

  const assignments: string[] = [];
  const params: Array<string | number> = [];
  if (patch.name !== undefined) {
    assignments.push("name = ?");
    params.push(patch.name);
  }
  if (patch.schedule_expr !== undefined) {
    assignments.push("schedule_expr = ?");
    params.push(patch.schedule_expr);
  }
  if (patch.scope !== undefined) {
    assignments.push("scope = ?");
    params.push(patch.scope);
  }
  if (patch.timezone !== undefined) {
    assignments.push("timezone = ?");
    params.push(patch.timezone);
  }
  if (patch.enabled !== undefined) {
    assignments.push("enabled = ?");
    params.push(patch.enabled ? 1 : 0);
  }

  if (assignments.length > 0) {
    params.push(id);
    db.query(`UPDATE schedule SET ${assignments.join(", ")} WHERE id = ?`).run(
      ...params,
    );
  }
  return getSchedule(db, id);
}

/// Data local (YYYY-MM-DD) no fuso informado — o `day` da rodada é derivado no
/// TZ da ROTINA (ADR-0011), nunca no UTC do server.
export function localDay(now: Date, timeZone: string): string {
  const parts = localParts(now, timeZone);
  const year = String(parts.year).padStart(4, "0");
  const month = String(parts.month).padStart(2, "0");
  const day = String(parts.day).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/// Rodadas de HOJE somadas por rotina: cada rotina enabled usa o SEU dia local
/// em `now` (TZ da rotina), não o dia UTC — rotina às 23:30 em São Paulo cai no
/// dia UTC seguinte, então contar por UTC mentiria no rail. Rotinas com
/// expressão ou fuso inválidos são puladas, igual ao nextDueAt.
export function countRoundsTodayBySchedule(db: Database, now: Date): number {
  let total = 0;
  for (const schedule of listSchedules(db)) {
    if (!schedule.enabled) continue;
    if (!parseScheduleExpr(schedule.schedule_expr).ok) continue;
    if (!isValidTimezone(schedule.timezone)) continue;
    const day = localDay(now, schedule.timezone);
    const row = db
      .query("SELECT COUNT(*) AS n FROM rounds WHERE schedule_id = ? AND day = ?")
      .get(schedule.id, day) as { n: number };
    total += row.n;
  }
  return total;
}

/// Rodadas executadas no dia informado (YYYY-MM-DD) — contagem crua por dia,
/// sem noção de fuso. No feed de produção use countRoundsTodayBySchedule.
export function countRoundsToday(db: Database, day: string): number {
  const row = db
    .query("SELECT COUNT(*) AS n FROM rounds WHERE day = ?")
    .get(day) as { n: number };
  return row.n;
}

export function listRoundsForSchedule(db: Database, scheduleId: number): RoundRow[] {
  return db
    .query("SELECT * FROM rounds WHERE schedule_id = ? ORDER BY day DESC, id DESC")
    .all(scheduleId) as RoundRow[];
}

type LocalParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function localParts(instant: Date, timeZone: string): LocalParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts: Record<string, number> = {};
  for (const part of formatter.formatToParts(instant)) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  };
}

/// Offset do fuso no instante dado, em ms: (wall time lido como UTC) - instante.
/// Derivado do Intl.DateTimeFormat — determinístico para data fixa (nunca usa o
/// fuso da máquina). Ex.: America/Sao_Paulo em 23/12/2026 = -3h.
function timeZoneOffsetMs(timeZone: string, instant: Date): number {
  const p = localParts(instant, timeZone);
  const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const instantSeconds = Math.floor(instant.getTime() / 1000) * 1000;
  return wallAsUtc - instantSeconds;
}

/// Converte hora de parede (Y-M-D H:M no fuso) para o instante UTC com
/// semântica explícita para transições de horário de verão:
/// - hora normal → instante único;
/// - OVERLAP (hora que repete no outono) → a PRIMEIRA ocorrência (instante mais
///   cedo); a segunda repetição não agenda nada;
/// - GAP (hora inexistente na primavera) → desloca para frente pelo buraco,
///   ou seja, o instante logo depois do fim do gap (ex.: 02:30 EST vira
///   03:30 EDT).
/// Determinístico: sonda os offsets dos dois lados (±24h) e no próprio dia em
/// vez de iterar (iteração oscila dentro do gap).
function zonedWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const offsets = new Set<number>();
  for (const deltaHours of [-24, 0, 24]) {
    offsets.add(timeZoneOffsetMs(timeZone, new Date(wallAsUtc + deltaHours * 3_600_000)));
  }
  const candidates = [...offsets].map((offset) => wallAsUtc - offset);

  // Hora existe (1 ou 2 candidatos): em overlap escolhe o mais cedo.
  const valid = candidates.filter((instant) => {
    const p = localParts(new Date(instant), timeZone);
    return (
      p.year === year &&
      p.month === month &&
      p.day === day &&
      p.hour === hour &&
      p.minute === minute
    );
  });
  if (valid.length > 0) {
    return new Date(Math.min(...valid));
  }

  // Gap: nenhum candidato bate a hora de parede. O maior instante usa o offset
  // ANTES do salto — projeta a hora para frente do buraco (02:30 EST → 03:30 EDT).
  return new Date(Math.max(...candidates));
}

/// Ocorrência de HH:MM no DIA LOCAL de `now` (TZ da rotina), já em UTC. É a
/// base do nextOccurrence e do tick do scheduler (mesma semântica de DST).
export function localOccurrence(
  now: Date,
  time: ScheduleTime,
  timeZone: string,
): Date {
  const local = localParts(now, timeZone);
  return zonedWallTimeToUtc(
    local.year,
    local.month,
    local.day,
    time.hour,
    time.minute,
    timeZone,
  );
}

/// Próxima ocorrência de HH:MM no fuso da rotina, estritamente depois de `now`.
/// Se o horário de hoje já passou (ou é exatamente agora), cai para o dia
/// seguinte no calendário local da rotina — cruzamento de meia-noite é do TZ.
function nextOccurrence(now: Date, time: ScheduleTime, timeZone: string): Date {
  const local = localParts(now, timeZone);
  let candidate = localOccurrence(now, time, timeZone);
  if (candidate.getTime() <= now.getTime()) {
    const nextLocalDay = new Date(Date.UTC(local.year, local.month - 1, local.day + 1));
    candidate = zonedWallTimeToUtc(
      nextLocalDay.getUTCFullYear(),
      nextLocalDay.getUTCMonth() + 1,
      nextLocalDay.getUTCDate(),
      time.hour,
      time.minute,
      timeZone,
    );
  }
  return candidate;
}

/// Próxima rodada entre as rotinas enabled: menor instante UTC futuro das
/// ocorrências HH:MM no fuso de CADA rotina. null quando não há rotina enabled
/// (ou nenhuma aproveitável) — nunca valor decorativo. Rotinas com expressão ou
/// fuso inválido no banco são puladas (não derrubam o feed).
export function nextDueAt(db: Database, now: Date): string | null {
  let earliest: number | null = null;
  for (const schedule of listSchedules(db)) {
    if (!schedule.enabled) continue;
    const parsed = parseScheduleExpr(schedule.schedule_expr);
    if (!parsed.ok) continue;
    if (!isValidTimezone(schedule.timezone)) continue;
    const due = nextOccurrence(now, parsed.time, schedule.timezone).getTime();
    if (earliest === null || due < earliest) earliest = due;
  }
  return earliest === null ? null : new Date(earliest).toISOString();
}
