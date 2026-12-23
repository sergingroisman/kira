/// Testes herméticos do store (mvp-v3 §3: sem rede, sem relógio do OS para
/// asserts de valor, KIRA_DB em tmp). O relógio entra só em agora/created_at.

import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "../src/store/db";
import { migrate } from "../src/store/migrate";
import {
  appendEvent,
  countAwaiting,
  createCase,
  createFeedEntry,
  listEvents,
  listFeedEntries,
  nextGeneration,
  updateCaseReport,
} from "../src/store/cases";

let tmp: string;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "kira-store-"));
  process.env.KIRA_DB = join(tmp, "kira.db");
  process.chdir(tmp); // .kira/ do spawn cai no tmp — hermético
});

afterEach(() => {
  rmSync(tmp, { recursive: true, force: true });
  delete process.env.KIRA_DB;
});

describe("migrate", () => {
  test("migrations 1+2 são idempotentes (2 boot não quebra; user_version = 2)", () => {
    const db = openDb();
    migrate(db);
    migrate(db);
    const v = db.query("PRAGMA user_version").get() as { user_version: number };
    expect(v.user_version).toBe(2);
  });
});

describe("cases", () => {
  test("caso nasce com awaiting_approval + generation (decisão 4)", () => {
    const db = openDb();
    migrate(db);
    const generation = nextGeneration(db);
    expect(generation).toBe(1);
    const id = createCase(db, { text: "bug no src/main.rs:10", generation });
    updateCaseReport(db, id, ".kira/spawn/1/report.json", "awaiting_approval");

    const rows = listFeedEntries(db);
    expect(rows).toHaveLength(0);

    const casos = db.query("SELECT * FROM cases").all() as Array<{ state: string }>;
    expect(casos[0]?.state).toBe("awaiting_approval");
  });

  test("trilha de eventos preserva ordem (machine-activity)", () => {
    const db = openDb();
    migrate(db);
    const id = createCase(db, { text: "x", generation: 1 });
    appendEvent(db, id, "sync");
    appendEvent(db, id, "triage");
    appendEvent(db, id, "aguardando aprovação");
    const trail = listEvents(db, id);
    expect(trail.map((t) => t.evento)).toEqual([
      "sync",
      "triage",
      "aguardando aprovação",
    ]);
    // hora em formato HH:MM (§3.3)
    expect(trail[0]?.hora).toMatch(/^\d{2}:\d{2}$/);
  });
});

describe("feed", () => {
  test("summary conta SÓ esperando pessoa (nunca 0 decorativo)", () => {
    const db = openDb();
    migrate(db);
    const id = createCase(db, { text: "bug", generation: 1 });
    createFeedEntry(db, {
      id: "diagnostics-1",
      caseId: id,
      kind: "diagnostics",
      title: "bug",
      detail: ".kira/spawn/1/report.json · 2 âncoras",
      time: "0 min",
      state: "awaiting_approval",
      awaitingSince: new Date().toISOString(),
      sources: [],
      body: null,
    });
    expect(countAwaiting(db)).toBe(1);
  });
});
