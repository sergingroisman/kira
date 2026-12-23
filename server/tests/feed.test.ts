/// Testes herméticos do GET /api/feed (F2a): status REAL só com config.toml
/// `[feed].calls_max`; sem config → null (igual à F1). Relógio FIXO injetado,
/// SQLite e stateDir em dir temporário, sem rede.

import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { openDb } from "../src/store/db";
import { migrate } from "../src/store/migrate";
import { createSchedule } from "../src/store/schedule";
import { feedRoutes } from "../src/routes/feed";

const FIXED_NOW = new Date("2026-12-23T12:00:00.000Z");

let tmp: string;
let db: Database;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "kira-feed-"));
  db = openDb(join(tmp, "kira.db"));
  migrate(db);
});

afterEach(() => {
  db.close();
  rmSync(tmp, { recursive: true, force: true });
});

function makeApp(stateDir: string, now: Date = FIXED_NOW) {
  return feedRoutes({
    db,
    stateDir,
    binPath: "kira",
    now: () => now,
  });
}

function writeConfig(content: string) {
  writeFileSync(join(tmp, "config.toml"), content);
}

describe("GET /api/feed — FeedStatus", () => {
  test("sem config.toml → status null (honesto, igual à F1)", async () => {
    const app = makeApp(join(tmp, "sem-config"));
    const res = await app.request("/api/feed");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: unknown; entries: unknown[] };
    expect(body.status).toBeNull();
    expect(body.entries).toEqual([]);
  });

  test("config com [feed] sem calls_max → status null", async () => {
    writeConfig('[feed]\nmodel = "qwen3.5:4b"\n');
    const app = makeApp(tmp);
    const res = await app.request("/api/feed");
    expect(res.status).toBe(200);
    expect(((await res.json()) as { status: unknown }).status).toBeNull();
  });

  test("config malformada não derruba o feed → status null e causa no stderr", async () => {
    writeConfig("[feed]\ncalls_max = [1, 2]\n");
    const logged: string[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      logged.push(args.map((arg) => String(arg)).join(" "));
    };
    try {
      const app = makeApp(tmp);
      const res = await app.request("/api/feed");
      expect(res.status).toBe(200);
      expect(((await res.json()) as { status: unknown }).status).toBeNull();
    } finally {
      console.error = original;
    }
    const stderr = logged.join("\n");
    expect(stderr).toContain("kira: feed status indisponível —");
    expect(stderr).toContain("config.toml inválido");
    expect(stderr).toContain("subconjunto");
  });

  test("com config completa → status real com zeros honestos e next_round_at", async () => {
    writeConfig('[feed]\ncalls_max = 50\nmodel = "qwen3.5:4b"\n');
    const schedule = createSchedule(
      db,
      {
        name: "resumo diário",
        schedule_expr: "todo dia 07:00",
        scope: "revisar pendências",
        timezone: "America/Sao_Paulo",
      },
      FIXED_NOW,
    );
    db.query(
      "INSERT INTO rounds (schedule_id, day, dedup_key, status, created_at) VALUES (?, ?, ?, 'ok', ?)",
    ).run(schedule.id, "2026-12-23", schedule.dedup_key, FIXED_NOW.toISOString());

    const app = makeApp(tmp);
    const res = await app.request("/api/feed");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: {
        provider: { model: string | null; last_ok_at: string | null };
        calls_used: number;
        calls_max: number;
        rounds_today: number;
        next_round_at: string | null;
      };
    };
    expect(body.status).toEqual({
      provider: { model: "qwen3.5:4b", last_ok_at: null },
      calls_used: 0,
      calls_max: 50,
      rounds_today: 1,
      // 12:00Z = 09:00 em SP; 07:00 local já passou → 24/12 07:00 local = 10:00Z
      next_round_at: "2026-12-24T10:00:00.000Z",
    });
  });

  test("rounds_today usa o dia local da rotina (TZ dela), não o dia UTC", async () => {
    writeConfig("[feed]\ncalls_max = 50\n");
    // 2026-12-24T01:30Z = 23/12 22:30 em São Paulo: dia UTC = 24, dia local SP = 23.
    const now = new Date("2026-12-24T01:30:00.000Z");
    const paulo = createSchedule(
      db,
      {
        name: "noturno",
        schedule_expr: "todo dia 23:30",
        scope: "x",
        timezone: "America/Sao_Paulo",
      },
      now,
    );
    const utc = createSchedule(
      db,
      {
        name: "manhã utc",
        schedule_expr: "todo dia 08:00",
        scope: "y",
        timezone: "UTC",
      },
      now,
    );
    const insert = db.query(
      "INSERT INTO rounds (schedule_id, day, dedup_key, status, created_at) VALUES (?, ?, ?, 'ok', ?)",
    );
    // rodada das 23:30 SP do dia 23/12 nasce no dia UTC 24/12, mas day = 23/12.
    insert.run(paulo.id, "2026-12-23", paulo.dedup_key, now.toISOString());
    // rotina UTC usa o dia UTC (24/12).
    insert.run(utc.id, "2026-12-24", utc.dedup_key, now.toISOString());

    const app = makeApp(tmp, now);
    const res = await app.request("/api/feed");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: { rounds_today: number; next_round_at: string | null };
    };
    // contagem só por UTC daria 1 (perderia a rodada SP); por dia local = 2.
    expect(body.status.rounds_today).toBe(2);
    // 23:30 SP do dia 23 = 24/12 02:30Z (antes das 08:00Z UTC).
    expect(body.status.next_round_at).toBe("2026-12-24T02:30:00.000Z");
  });

  test("config sem model → provider.model null; sem rotina → next_round_at null", async () => {
    writeConfig("[feed]\ncalls_max = 20\n");
    const app = makeApp(tmp);
    const res = await app.request("/api/feed");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: {
        provider: { model: string | null; last_ok_at: string | null };
        calls_used: number;
        calls_max: number;
        rounds_today: number;
        next_round_at: string | null;
      };
    };
    expect(body.status).toEqual({
      provider: { model: null, last_ok_at: null },
      calls_used: 0,
      calls_max: 20,
      rounds_today: 0,
      next_round_at: null,
    });
  });
});
