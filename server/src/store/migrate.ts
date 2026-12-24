/// store/migrate.ts — migrations versionadas por PRAGMA user_version (padrão do
/// v1, re-registrado na órfã). Idempotente: roda em todo boot; só executa o que
/// a versão atual ainda não tem. Novas fatias = novo passo `if (version < N)`.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Database } from "bun:sqlite";

const SCHEMA_V1 = readFileSync(join(import.meta.dir, "schema.sql"), "utf8");
const SCHEMA_V2 = readFileSync(join(import.meta.dir, "schema2.sql"), "utf8");
const SCHEMA_V3 = readFileSync(join(import.meta.dir, "schema3.sql"), "utf8");
const SCHEMA_V4 = readFileSync(join(import.meta.dir, "schema4.sql"), "utf8");

export function migrate(db: Database): void {
  const row = db.query("PRAGMA user_version").get() as { user_version: number };
  const version = row.user_version;

  if (version < 1) {
    // F1 — ponte offline: cases, feed_entries, events, kv.
    db.exec(SCHEMA_V1);
    db.exec("PRAGMA user_version = 1");
  }

  if (version < 2) {
    // F2a — rotinas e rodadas (ADR-0003/ADR-0011): schedule + rounds.
    db.exec(SCHEMA_V2);
    db.exec("PRAGMA user_version = 2");
  }

  if (version < 3) {
    // F2b — motor da rodada (ADR-0012): vínculo com case, gatilho e contadores.
    db.exec(SCHEMA_V3);
    db.exec("PRAGMA user_version = 3");
  }

  if (version < 4) {
    // F2b (correção judge) — llm_calls: chamadas cobradas separadas de posts.
    db.exec(SCHEMA_V4);
    db.exec("PRAGMA user_version = 4");
  }
}
