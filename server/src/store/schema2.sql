-- Migration 2 (F2a) — agendamento + custo real (Feed v0, fatia 1).
-- Tabelas batizadas pelo ADR-0003: schedule (rotina criada pelo usuário) e
-- rounds (uma linha por rodada/dia no TZ da rotina). Colunas de lease/inflight
-- nascem aqui por decisão do dono (23/12) e ficam SEM consumidor na F2a — a
-- F2b (motor + gatilhos) é quem as lê. Identificadores em EN (AGENTS §Código 1).

CREATE TABLE IF NOT EXISTS schedule (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  schedule_expr TEXT NOT NULL,
  scope TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  timezone TEXT NOT NULL,
  dedup_key TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rounds (
  id INTEGER PRIMARY KEY,
  schedule_id INTEGER NOT NULL REFERENCES schedule(id),
  day TEXT NOT NULL,
  dedup_key TEXT NOT NULL,
  status TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  lease_until TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(schedule_id, day)
);
