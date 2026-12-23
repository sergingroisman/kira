/// store/migrate.ts — migrations versionadas por PRAGMA user_version (padrão do
/// v1, re-registrado na órfã). Idempotente: roda em todo boot; só executa o que
/// a versão atual ainda não tem. Novas fatias = novo passo `if (version < N)`.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Database } from "bun:sqlite";

const SCHEMA_V1 = readFileSync(join(import.meta.dir, "schema.sql"), "utf8");

export function migrate(db: Database): void {
  const row = db.query("PRAGMA user_version").get() as { user_version: number };
  const version = row.user_version;

  if (version < 1) {
    // F1 — ponte offline: cases, feed_entries, events, kv.
    db.exec(SCHEMA_V1);
    db.exec("PRAGMA user_version = 1");
  }
}
