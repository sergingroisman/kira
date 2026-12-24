/// store/cases.ts — repositório da ponte offline (F1). Funções puras de acesso
/// ao SQLite; sem lógica de negócio aqui (o orquestrador mora em routes/diagnostics).
/// Timestamps RFC3339 UTC (mesmo formato do bin v1, now_rfc3339_utc).

import type { Database } from "bun:sqlite";

export type CaseRow = {
  id: number;
  generation: number;
  state: string;
  text: string;
  repo_root: string | null;
  report_path: string | null;
  awaiting_since: string;
  created_at: string;
};

export type FeedEntryRow = {
  id: string;
  case_id: number;
  kind: string;
  title: string;
  detail: string;
  time: string;
  state: string;
  awaiting_since: string | null;
  sources_json: string;
  body_json: string | null;
  created_at: string;
};

export type Source = {
  url: string;
  title: string;
  og_image: string | null;
  type?: string;
};

export function nowIso(): string {
  return new Date().toISOString();
}

/// Hora relativa para o campo `time` do FeedEntry (§7.3: string relativa).
/// Relógio do server é legítimo aqui — API viva, não fixture (regra do mock
/// nunca gera hora de máquina não se aplica: isto não é fixture).
export function relativeTime(iso: string, now = new Date()): string {
  const minutes = Math.max(
    0,
    Math.floor((now.getTime() - new Date(iso).getTime()) / 60000),
  );
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export function nextGeneration(db: Database): number {
  const row = db
    .query("SELECT value FROM kv WHERE key = 'generation'")
    .get() as { value: string } | undefined;
  const next = (row ? Number(row.value) : 0) + 1;
  if (row) {
    db.query("UPDATE kv SET value = ? WHERE key = 'generation'").run(String(next));
  } else {
    db.query("INSERT INTO kv (key, value) VALUES ('generation', ?)").run(String(next));
  }
  return next;
}

export function createCase(
  db: Database,
  input: {
    text: string;
    repoRoot?: string;
    generation: number;
    /// F2b: caso de rodada nasce 'ok' (não é triage); default F1 intacto.
    state?: "awaiting_approval" | "ok";
    /// relógio injetado (ISO) — fixture hermética; ausente = nowIso() (F1).
    now?: string;
  },
): number {
  const now = input.now ?? nowIso();
  const state = input.state ?? "awaiting_approval";
  const result = db
    .query(
      "INSERT INTO cases (generation, state, text, repo_root, awaiting_since, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(input.generation, state, input.text, input.repoRoot ?? null, now, now);
  return Number(result.lastInsertRowid);
}

export function updateCaseReport(
  db: Database,
  caseId: number,
  reportPath: string,
  state: "awaiting_approval" | "failed",
): void {
  db.query("UPDATE cases SET report_path = ?, state = ? WHERE id = ?").run(
    reportPath,
    state,
    caseId,
  );
}

export function getCase(db: Database, caseId: number): CaseRow | null {
  return (db.query("SELECT * FROM cases WHERE id = ?").get(caseId) as CaseRow) ?? null;
}

export function listCases(db: Database): CaseRow[] {
  return db.query("SELECT * FROM cases ORDER BY id DESC").all() as CaseRow[];
}

export function createFeedEntry(
  db: Database,
  entry: {
    id: string;
    caseId: number;
    kind: string;
    title: string;
    detail: string;
    time: string;
    state: string;
    awaitingSince: string | null;
    sources: Source[];
    body: unknown | null;
  },
): void {
  db.query(
    "INSERT INTO feed_entries (id, case_id, kind, title, detail, time, state, awaiting_since, sources_json, body_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    entry.id,
    entry.caseId,
    entry.kind,
    entry.title,
    entry.detail,
    entry.time,
    entry.state,
    entry.awaitingSince,
    JSON.stringify(entry.sources),
    entry.body === null ? null : JSON.stringify(entry.body),
  );
}

export function listFeedEntries(db: Database): FeedEntryRow[] {
  return db
    .query("SELECT * FROM feed_entries ORDER BY rowid DESC")
    .all() as FeedEntryRow[];
}

/// Registra evento na trilha. `at` é OBRIGATÓRIO (regra da F2a): o store é
/// puro; o relógio (nowIso()/now injetado) entra pela borda do call site.
export function appendEvent(
  db: Database,
  caseId: number,
  label: string,
  at: string,
): void {
  db.query("INSERT INTO events (case_id, at, label, created_at) VALUES (?, ?, ?, ?)").run(
    caseId,
    at,
    label,
    at,
  );
}

export function listEvents(db: Database, caseId: number): Array<{ hora: string; evento: string }> {
  const rows = db
    .query("SELECT at, label FROM events WHERE case_id = ? ORDER BY id")
    .all(caseId) as Array<{ at: string; label: string }>;
  // Trilha do dossiê (§3.3): hora HH:MM em UTC + rótulo do evento.
  return rows.map((row) => ({ hora: row.at.slice(11, 16), evento: row.label }));
}

export function countAwaiting(db: Database): number {
  const row = db
    .query("SELECT COUNT(*) AS n FROM feed_entries WHERE state LIKE 'awaiting%'")
    .get() as { n: number };
  return row.n;
}
