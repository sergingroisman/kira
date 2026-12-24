/// Testes herméticos das rotinas (F2a): relógio FIXO injetado como parâmetro,
/// SQLite em dir temporário, sem rede. Cobre migration 2, parser da expressão,
/// CRUD do store, countRoundsToday, nextDueAt (tz fixtures) e as rotas.

import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { openDb } from "../src/store/db";
import { migrate } from "../src/store/migrate";
import {
  countRoundsToday,
  countRoundsTodayBySchedule,
  createSchedule,
  listRoundsForSchedule,
  listSchedules,
  localDay,
  nextDueAt,
  parseScheduleExpr,
  updateSchedule,
} from "../src/store/schedule";
import { scheduleRoutes } from "../src/routes/schedule";

const FIXED_NOW = new Date("2026-12-23T12:00:00.000Z");

let tmp: string;
let db: Database;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "kira-schedule-"));
  db = openDb(join(tmp, "kira.db"));
  migrate(db);
});

afterEach(() => {
  db.close();
  rmSync(tmp, { recursive: true, force: true });
});

function makeApp(now: Date) {
  return scheduleRoutes({
    db,
    stateDir: tmp,
    binPath: "kira",
    now: () => now,
  });
}

describe("migrate — migration 2", () => {
  test("idempotente: rodar migrate 2× mantém user_version = 4", () => {
    migrate(db);
    const version = db.query("PRAGMA user_version").get() as { user_version: number };
    expect(version.user_version).toBe(4);

    const tables = db
      .query("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all() as Array<{ name: string }>;
    const names = tables.map((t) => t.name);
    expect(names).toContain("schedule");
    expect(names).toContain("rounds");
  });

  test("rounds tem colunas de lease/inflight nascidas na F2a", () => {
    const columns = db.query("PRAGMA table_info(rounds)").all() as Array<{ name: string }>;
    const names = columns.map((c) => c.name);
    expect(names).toEqual([
      "id",
      "schedule_id",
      "day",
      "dedup_key",
      "status",
      "started_at",
      "finished_at",
      "lease_until",
      "created_at",
      "case_id",
      "trigger",
      "posts_count",
      "research_count",
      "llm_calls",
    ]);
  });
});

describe("parseScheduleExpr", () => {
  test("aceita a sintaxe mínima todo dia HH:MM (24h)", () => {
    expect(parseScheduleExpr("todo dia 07:00")).toEqual({
      ok: true,
      time: { hour: 7, minute: 0 },
    });
    expect(parseScheduleExpr("todo dia 23:59")).toEqual({
      ok: true,
      time: { hour: 23, minute: 59 },
    });
    expect(parseScheduleExpr("todo dia 00:00")).toEqual({
      ok: true,
      time: { hour: 0, minute: 0 },
    });
  });

  test("inválido devolve erro acionável listando o formato aceito", () => {
    for (const bad of [
      "todo dia 7:00",
      "todo dia 25:00",
      "todo dia 07:60",
      "0 7 * * *",
      "toda segunda 09:00",
      "todo dia",
    ]) {
      const result = parseScheduleExpr(bad);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.length).toBeGreaterThan(0);
        expect(result.remediation).toContain("todo dia HH:MM");
      }
    }
  });
});

describe("store de schedule", () => {
  test("createSchedule gera dedup_key, enabled default e created_at RFC3339 UTC", () => {
    const created = createSchedule(
      db,
      {
        name: "resumo diário",
        schedule_expr: "todo dia 07:00",
        scope: "revisar pendências",
        timezone: "America/Sao_Paulo",
      },
      FIXED_NOW,
    );
    expect(created.id).toBe(1);
    expect(created.enabled).toBe(true);
    expect(created.dedup_key.length).toBeGreaterThan(10);
    expect(created.created_at).toBe("2026-12-23T12:00:00.000Z");

    const second = createSchedule(
      db,
      {
        name: "outra",
        schedule_expr: "todo dia 08:00",
        scope: "x",
        timezone: "UTC",
      },
      FIXED_NOW,
    );
    expect(second.dedup_key).not.toBe(created.dedup_key);

    expect(listSchedules(db)).toHaveLength(2);
  });

  test("updateSchedule edita campos e NÃO regenera dedup_key", () => {
    const created = createSchedule(
      db,
      {
        name: "resumo",
        schedule_expr: "todo dia 07:00",
        scope: "revisar",
        timezone: "America/Sao_Paulo",
      },
      FIXED_NOW,
    );

    const updated = updateSchedule(db, created.id, {
      name: "resumo novo",
      schedule_expr: "todo dia 09:30",
      enabled: false,
    });
    expect(updated).not.toBeNull();
    expect(updated?.name).toBe("resumo novo");
    expect(updated?.schedule_expr).toBe("todo dia 09:30");
    expect(updated?.enabled).toBe(false);
    expect(updated?.dedup_key).toBe(created.dedup_key);
    expect(updated?.scope).toBe("revisar");
  });

  test("updateSchedule de id inexistente devolve null", () => {
    expect(updateSchedule(db, 99, { name: "x" })).toBeNull();
  });
});

describe("rounds", () => {
  test("countRoundsToday conta só o dia pedido; listRoundsForSchedule filtra por rotina", () => {
    const a = createSchedule(
      db,
      { name: "a", schedule_expr: "todo dia 07:00", scope: "x", timezone: "UTC" },
      FIXED_NOW,
    );
    const b = createSchedule(
      db,
      { name: "b", schedule_expr: "todo dia 08:00", scope: "y", timezone: "UTC" },
      FIXED_NOW,
    );

    const insert = db.query(
      "INSERT INTO rounds (schedule_id, day, dedup_key, status, created_at) VALUES (?, ?, ?, 'pending', ?)",
    );
    insert.run(a.id, "2026-12-22", a.dedup_key, FIXED_NOW.toISOString());
    insert.run(a.id, "2026-12-23", a.dedup_key, FIXED_NOW.toISOString());
    insert.run(b.id, "2026-12-23", b.dedup_key, FIXED_NOW.toISOString());

    expect(countRoundsToday(db, "2026-12-23")).toBe(2);
    expect(countRoundsToday(db, "2026-12-22")).toBe(1);
    expect(countRoundsToday(db, "2026-12-24")).toBe(0);

    const roundsA = listRoundsForSchedule(db, a.id);
    expect(roundsA).toHaveLength(2);
    expect(roundsA[0]?.day).toBe("2026-12-23");
    expect(roundsA[0]?.lease_until).toBeNull();
  });

  test("localDay e countRoundsTodayBySchedule usam o dia local de cada rotina e pulam disabled/inválidas", () => {
    const now = new Date("2026-12-24T01:30:00.000Z");
    expect(localDay(now, "America/Sao_Paulo")).toBe("2026-12-23");
    expect(localDay(now, "UTC")).toBe("2026-12-24");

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
    const macau = createSchedule(
      db,
      {
        name: "madrugada",
        schedule_expr: "todo dia 09:00",
        scope: "y",
        timezone: "Asia/Macau",
      },
      now,
    );
    const disabled = createSchedule(
      db,
      { name: "off", schedule_expr: "todo dia 07:00", scope: "z", timezone: "UTC", enabled: false },
      now,
    );
    const insert = db.query(
      "INSERT INTO rounds (schedule_id, day, dedup_key, status, created_at) VALUES (?, ?, ?, 'ok', ?)",
    );
    insert.run(paulo.id, "2026-12-23", paulo.dedup_key, now.toISOString());
    // Macau (UTC+8) em 24/12T01:30Z já é 24/12 09:30 local → dia 24.
    insert.run(macau.id, "2026-12-24", macau.dedup_key, now.toISOString());
    // desabilitada não soma mesmo com o dia local batendo.
    insert.run(disabled.id, "2026-12-24", disabled.dedup_key, now.toISOString());
    // rotina inválida no banco (tz inexistente) é pulada sem quebrar.
    db.query(
      "INSERT INTO schedule (name, schedule_expr, scope, enabled, timezone, dedup_key, created_at) VALUES (?, ?, ?, 1, ?, ?, ?)",
    ).run("quebrada", "todo dia 07:00", "x", "Marte/Olympus", "k-bad", now.toISOString());
    db.query(
      "INSERT INTO rounds (schedule_id, day, dedup_key, status, created_at) VALUES (?, ?, ?, 'ok', ?)",
    ).run(4, "2026-12-24", "k-bad", now.toISOString());

    expect(countRoundsTodayBySchedule(db, now)).toBe(2);
  });
});

describe("nextDueAt (relógio fixo + tz fixtures)", () => {
  function addSchedule(expr: string, timezone: string, enabled = true) {
    createSchedule(
      db,
      { name: "r", schedule_expr: expr, scope: "x", timezone, enabled },
      FIXED_NOW,
    );
  }

  test("sem rotina enabled devolve null", () => {
    expect(nextDueAt(db, FIXED_NOW)).toBeNull();
    addSchedule("todo dia 07:00", "UTC", false);
    expect(nextDueAt(db, FIXED_NOW)).toBeNull();
  });

  test("America/Sao_Paulo (UTC-3 em 23/12/2026) cruza a meia-noite local", () => {
    addSchedule("todo dia 07:00", "America/Sao_Paulo");
    // 2026-12-23T02:30Z = 22/12 23:30 em São Paulo → próxima é 23/12 07:00 local = 10:00Z
    expect(nextDueAt(db, new Date("2026-12-23T02:30:00.000Z"))).toBe(
      "2026-12-23T10:00:00.000Z",
    );
  });

  test("horário de hoje já passou → cai para o dia seguinte no TZ da rotina", () => {
    addSchedule("todo dia 07:00", "America/Sao_Paulo");
    // 2026-12-23T11:00Z = 08:00 local (07:00 passou) → 24/12 07:00 local = 10:00Z
    expect(nextDueAt(db, new Date("2026-12-23T11:00:00.000Z"))).toBe(
      "2026-12-24T10:00:00.000Z",
    );
  });

  test("exatamente na hora marcada → próxima ocorrência é amanhã (estritamente depois)", () => {
    addSchedule("todo dia 07:00", "America/Sao_Paulo");
    expect(nextDueAt(db, new Date("2026-12-23T10:00:00.000Z"))).toBe(
      "2026-12-24T10:00:00.000Z",
    );
  });

  test("UTC e outro fuso não-UTC no mesmo relógio: escolhe a mais cedo", () => {
    addSchedule("todo dia 07:00", "America/Sao_Paulo"); // 10:00Z
    addSchedule("todo dia 07:00", "America/New_York"); // 12:00Z (UTC-5 no inverno)
    addSchedule("todo dia 09:00", "UTC", false); // desabilitada, não conta
    const now = new Date("2026-12-23T08:00:00.000Z");
    expect(nextDueAt(db, now)).toBe("2026-12-23T10:00:00.000Z");
  });

  test("GAP de mola (America/New_York 08/03/2026): 02:30 inexistente desloca para o fim do gap", () => {
    addSchedule("todo dia 02:30", "America/New_York");
    // 2026-03-07T12:00Z = 07/03 07:00 EST (02:30 de 07/03 já passou) → próxima
    // seria 08/03 02:30, que NÃO existe (salto 02:00→03:00). Semântica: projeta
    // para frente do buraco → 03:30 EDT = 07:30Z.
    expect(nextDueAt(db, new Date("2026-03-07T12:00:00.000Z"))).toBe(
      "2026-03-08T07:30:00.000Z",
    );
  });

  test("OVERLAP de outono (America/New_York 01/11/2026): 01:30 resolve para a PRIMEIRA ocorrência", () => {
    addSchedule("todo dia 01:30", "America/New_York");
    // 2026-11-01T00:00Z = 31/10 20:00 EDT → próxima 01:30 local em 01/11.
    // 01:30 existe 2× (EDT = 05:30Z, EST = 06:30Z); semântica: instante mais
    // cedo (primeira ocorrência), determinístico.
    const due = nextDueAt(db, new Date("2026-11-01T00:00:00.000Z"));
    expect(due).toBe("2026-11-01T05:30:00.000Z");
    expect(nextDueAt(db, new Date("2026-11-01T00:00:00.000Z"))).toBe(due);
  });

  test("rotina com expressão ou timezone inválida no banco é ignorada sem quebrar", () => {
    db.query(
      "INSERT INTO schedule (name, schedule_expr, scope, enabled, timezone, dedup_key, created_at) VALUES (?, ?, ?, 1, ?, ?, ?)",
    ).run("quebrada", "0 7 * * *", "x", "Marte/Olympus", "k1", FIXED_NOW.toISOString());
    db.query(
      "INSERT INTO schedule (name, schedule_expr, scope, enabled, timezone, dedup_key, created_at) VALUES (?, ?, ?, 1, ?, ?, ?)",
    ).run("tz-ruim", "todo dia 07:00", "x", "Marte/Olympus", "k2", FIXED_NOW.toISOString());
    expect(nextDueAt(db, FIXED_NOW)).toBeNull();
  });
});

describe("rotas /api/schedule", () => {
  test("POST cria (201), GET lista e PATCH edita preservando dedup_key", async () => {
    const app = makeApp(FIXED_NOW);

    const postRes = await app.request("/api/schedule", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "resumo diário",
        schedule_expr: "todo dia 07:00",
        scope: "revisar pendências",
        timezone: "America/Sao_Paulo",
      }),
    });
    expect(postRes.status).toBe(201);
    const created = (await postRes.json()) as {
      id: number;
      name: string;
      enabled: boolean;
      dedup_key: string;
      created_at: string;
    };
    expect(created.id).toBe(1);
    expect(created.name).toBe("resumo diário");
    expect(created.enabled).toBe(true);
    expect(created.dedup_key.length).toBeGreaterThan(10);
    expect(created.created_at).toBe("2026-12-23T12:00:00.000Z");

    const getRes = await app.request("/api/schedule");
    expect(getRes.status).toBe(200);
    const list = (await getRes.json()) as { schedules: Array<{ id: number }> };
    expect(list.schedules).toHaveLength(1);

    const patchRes = await app.request("/api/schedule/1", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ enabled: false, schedule_expr: "todo dia 08:00" }),
    });
    expect(patchRes.status).toBe(200);
    const updated = (await patchRes.json()) as {
      enabled: boolean;
      schedule_expr: string;
      dedup_key: string;
    };
    expect(updated.enabled).toBe(false);
    expect(updated.schedule_expr).toBe("todo dia 08:00");
    expect(updated.dedup_key).toBe(created.dedup_key);
  });

  test("POST com expressão inválida → 400 com remediation do formato", async () => {
    const app = makeApp(FIXED_NOW);
    const res = await app.request("/api/schedule", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "x",
        schedule_expr: "0 7 * * *",
        scope: "s",
        timezone: "UTC",
      }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string; remediation: string };
    expect(body.remediation).toContain("todo dia HH:MM");
  });

  test("POST com timezone inválido → 400 com remediation", async () => {
    const app = makeApp(FIXED_NOW);
    const res = await app.request("/api/schedule", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "x",
        schedule_expr: "todo dia 07:00",
        scope: "s",
        timezone: "Marte/Olympus",
      }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string; remediation: string };
    expect(body.error).toContain("timezone");
    expect(body.remediation).toContain("America/Sao_Paulo");
  });

  test("POST sem campos obrigatórios ou JSON inválido → 400 com remediation", async () => {
    const app = makeApp(FIXED_NOW);
    const noName = await app.request("/api/schedule", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        schedule_expr: "todo dia 07:00",
        scope: "s",
        timezone: "UTC",
      }),
    });
    expect(noName.status).toBe(400);
    expect(((await noName.json()) as { remediation: string }).remediation.length).toBeGreaterThan(0);

    const badJson = await app.request("/api/schedule", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{quebra",
    });
    expect(badJson.status).toBe(400);
    expect(((await badJson.json()) as { remediation: string }).remediation.length).toBeGreaterThan(0);
  });

  test("PATCH de id inexistente (ou não numérico) → 404 com remediation", async () => {
    const app = makeApp(FIXED_NOW);
    for (const id of ["99", "abc"]) {
      const res = await app.request(`/api/schedule/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: false }),
      });
      expect(res.status).toBe(404);
      const body = (await res.json()) as { error: string; remediation: string };
      expect(body.remediation).toContain("/api/schedule");
    }
  });

  test("PATCH com expressão inválida → 400 com remediation", async () => {
    const app = makeApp(FIXED_NOW);
    const postRes = await app.request("/api/schedule", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "x",
        schedule_expr: "todo dia 07:00",
        scope: "s",
        timezone: "UTC",
      }),
    });
    expect(postRes.status).toBe(201);
    const res = await app.request("/api/schedule/1", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ schedule_expr: "todo dia 99:00" }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { remediation: string };
    expect(body.remediation).toContain("todo dia HH:MM");
  });
});
