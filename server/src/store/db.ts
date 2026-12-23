/// store/db.ts — 1 SQLite (bun:sqlite), WAL (decisão 4 do mvp-v3 §3).
/// Caminho por env KIRA_DB (default `.kira/kira.db`) — o teste hermético aponta
/// para tmp e nunca toca no estado real do projeto.

import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

export function openDb(dbPath?: string): Database {
  const path = resolve(dbPath ?? process.env.KIRA_DB ?? ".kira/kira.db");
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  // WAL: leitor e escritor coexistem (a UI lê o Feed enquanto o spawn grava).
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  return db;
}
