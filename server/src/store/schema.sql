-- Migration 1 (F1) — SÓ o que a ponte offline usa (Ajuste 1 do dono: nada à frente).
-- schedule + rounds (ADR-0003) entram na migration 2, na F2.
-- Identificadores em EN (AGENTS §Código 1); semântica dos campos no migrate.ts.

CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cases (
  id INTEGER PRIMARY KEY,
  generation INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'awaiting_approval',
  text TEXT NOT NULL,
  repo_root TEXT,
  report_path TEXT,
  awaiting_since TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS feed_entries (
  id TEXT PRIMARY KEY,
  case_id INTEGER NOT NULL REFERENCES cases(id),
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  time TEXT NOT NULL,
  state TEXT NOT NULL,
  awaiting_since TEXT,
  sources_json TEXT NOT NULL DEFAULT '[]',
  body_json TEXT
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY,
  case_id INTEGER NOT NULL REFERENCES cases(id),
  at TEXT NOT NULL,
  label TEXT NOT NULL,
  created_at TEXT NOT NULL
);
