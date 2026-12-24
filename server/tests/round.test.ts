/// Testes herméticos das rodadas (F2b): migration 3, claim com lease, motor
/// runRound, scheduler tick, rotas /run, dossiê da rodada e FeedStatus real.
/// SQLite em tmp, relógio FIXO injetado, providers fake (zero rede real).

import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { openDb } from "../src/store/db";
import { migrate } from "../src/store/migrate";
import {
  createSchedule,
  getSchedule,
  listRoundsForSchedule,
  localDay,
  type Schedule,
} from "../src/store/schedule";
import {
  claimRound,
  finishRound,
  getRoundForDay,
} from "../src/store/rounds";
import {
  appendEvent,
  createCase,
  createFeedEntry,
  getCase,
  listEvents,
} from "../src/store/cases";
import {
  FakeLlmProvider,
  LlmError,
  getCallsUsed,
  getLastOkAt,
  incrementCallsUsed,
  utcDay,
} from "../src/llm";
import {
  FakeResearchProvider,
  ResearchError,
} from "../src/feed/research";
import { runRound, type RoundDeps } from "../src/feed/round";
import { tick } from "../src/feed/scheduler";
import { scheduleRoutes } from "../src/routes/schedule";
import { feedRoutes } from "../src/routes/feed";

const FIXED_NOW = new Date("2026-12-23T12:00:00.000Z");
const LATER = new Date("2026-12-23T12:09:00.000Z");

let tmp: string;
let db: Database;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "kira-round-"));
  db = openDb(join(tmp, "kira.db"));
  migrate(db);
});

afterEach(() => {
  db.close();
  rmSync(tmp, { recursive: true, force: true });
});

function writeConfig(options: {
  callsMax?: number;
  topics?: string;
  model?: string;
} = {}) {
  const callsMax = options.callsMax ?? 50;
  const topics = options.topics ?? "rust, bun";
  const lines = [
    "[feed]",
    `calls_max = ${callsMax}`,
    `topics = "${topics}"`,
  ];
  if (options.model) lines.push(`model = "${options.model}"`);
  writeFileSync(join(tmp, "config.toml"), `${lines.join("\n")}\n`);
}

function makeSchedule(overrides: Partial<Parameters<typeof createSchedule>[1]> = {}): Schedule {
  return createSchedule(
    db,
    {
      name: "resumo diário",
      schedule_expr: "todo dia 07:00",
      scope: "revisar pendências do projeto",
      timezone: "America/Sao_Paulo",
      ...overrides,
    },
    FIXED_NOW,
  );
}

function makePosts(prefix = "post") {
  return [
    { url: `https://example.test/${prefix}-a`, title: `A ${prefix}`, summary: "resumo a" },
    { url: `https://example.test/${prefix}-b`, title: `B ${prefix}`, summary: "resumo b" },
    { url: `https://example.test/${prefix}-c`, title: `C ${prefix}`, summary: "resumo c" },
  ];
}

function makeDeps(options: {
  llm?: FakeLlmProvider;
  research?: FakeResearchProvider;
} = {}): { deps: RoundDeps; llm: FakeLlmProvider; research: FakeResearchProvider } {
  const llm = options.llm ?? new FakeLlmProvider({ posts: makePosts() });
  const defaultHits = makePosts().map((post) => ({
    url: post.url,
    title: post.title,
  }));
  const research = options.research ?? new FakeResearchProvider(defaultHits);
  return { deps: { llm, research, stateDir: tmp }, llm, research };
}

describe("migration 3 — rounds", () => {
  test("idempotente e adiciona case_id/trigger/posts_count/research_count/llm_calls com default scheduled", () => {
    migrate(db);
    const version = db.query("PRAGMA user_version").get() as { user_version: number };
    expect(version.user_version).toBe(4);
    const columns = (db.query("PRAGMA table_info(rounds)").all() as Array<{ name: string }>).map(
      (c) => c.name,
    );
    expect(columns).toContain("case_id");
    expect(columns).toContain("trigger");
    expect(columns).toContain("posts_count");
    expect(columns).toContain("research_count");
    expect(columns).toContain("llm_calls");

    const schedule = makeSchedule();
    const day = localDay(FIXED_NOW, schedule.timezone);
    db.query(
      "INSERT INTO rounds (schedule_id, day, dedup_key, status, created_at) VALUES (?, ?, ?, 'ok', ?)",
    ).run(schedule.id, day, schedule.dedup_key, FIXED_NOW.toISOString());
    const row = getRoundForDay(db, schedule.id, day);
    expect(row?.trigger).toBe("scheduled");
    expect(row?.case_id).toBeNull();
  });
});

describe("claimRound (lease/overlap/retake/regeneração)", () => {
  test("claim nova → running + lease now+600; overlap com lease válido bloqueia", () => {
    const schedule = makeSchedule();
    const day = "2026-12-23";
    const first = claimRound(db, schedule.id, day, schedule.dedup_key, "scheduled", FIXED_NOW);
    expect(first.claimed).toBe(true);
    expect(first.row.status).toBe("running");
    expect(first.row.trigger).toBe("scheduled");
    expect(first.row.started_at).toBe(FIXED_NOW.toISOString());
    expect(first.row.lease_until).toBe("2026-12-23T12:10:00.000Z");

    const overlap = claimRound(
      db,
      schedule.id,
      day,
      schedule.dedup_key,
      "manual",
      LATER,
    );
    expect(overlap.claimed).toBe(false);
    expect(overlap.row.id).toBe(first.row.id);
  });

  test("retake com lease vencido reabre a rodada", () => {
    const schedule = makeSchedule();
    const day = "2026-12-23";
    const first = claimRound(db, schedule.id, day, schedule.dedup_key, "scheduled", FIXED_NOW);
    const afterLease = new Date("2026-12-23T12:10:01.000Z");
    const retake = claimRound(
      db,
      schedule.id,
      day,
      schedule.dedup_key,
      "scheduled",
      afterLease,
    );
    expect(retake.claimed).toBe(true);
    expect(retake.row.id).toBe(first.row.id);
    expect(retake.row.started_at).toBe(afterLease.toISOString());
  });

  test("linha succeeded: scheduled com lease válido bloqueia; manual (regeneração) reabre", () => {
    const schedule = makeSchedule();
    const day = "2026-12-23";
    const first = claimRound(db, schedule.id, day, schedule.dedup_key, "scheduled", FIXED_NOW);
    finishRound(db, first.row.id, "succeeded", 3, 4, null, FIXED_NOW);

    const blocked = claimRound(
      db,
      schedule.id,
      day,
      schedule.dedup_key,
      "scheduled",
      LATER,
    );
    expect(blocked.claimed).toBe(false);

    const regen = claimRound(
      db,
      schedule.id,
      day,
      schedule.dedup_key,
      "manual",
      LATER,
    );
    expect(regen.claimed).toBe(true);
    expect(regen.row.id).toBe(first.row.id);
    expect(regen.row.trigger).toBe("manual");
    expect(regen.row.status).toBe("running");
  });

  test("linha failed: scheduled só retoma com lease vencido", () => {
    const schedule = makeSchedule();
    const day = "2026-12-23";
    const first = claimRound(db, schedule.id, day, schedule.dedup_key, "scheduled", FIXED_NOW);
    finishRound(db, first.row.id, "failed", 0, 0, null, FIXED_NOW);

    const stillLocked = claimRound(
      db,
      schedule.id,
      day,
      schedule.dedup_key,
      "scheduled",
      LATER,
    );
    expect(stillLocked.claimed).toBe(false);

    const afterLease = new Date("2026-12-23T12:11:00.000Z");
    const retake = claimRound(
      db,
      schedule.id,
      day,
      schedule.dedup_key,
      "scheduled",
      afterLease,
    );
    expect(retake.claimed).toBe(true);
  });
});

describe("runRound — fluxo completo", () => {
  test("cria 1 case, 3–5 posts source, eventos, contadores kv e round succeeded", async () => {
    writeConfig({ model: "qwen3.5:4b", topics: "rust, bun" });
    const schedule = makeSchedule();
    const { deps, llm, research } = makeDeps();

    const result = await runRound(deps, db, schedule, "manual", FIXED_NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.caseId).toBe(1);
    expect(result.posts).toHaveLength(3);
    expect(result.posts.map((p) => p.id)).toEqual([
      "post-1-1",
      "post-1-2",
      "post-1-3",
    ]);
    expect(result.round.status).toBe("succeeded");
    expect(result.round.trigger).toBe("manual");
    expect(result.round.case_id).toBe(1);
    expect(result.round.posts_count).toBe(3);
    expect(result.round.research_count).toBe(6);
    expect(result.round.llm_calls).toBe(1);
    expect(result.round.finished_at).toBe(FIXED_NOW.toISOString());

    const caseRow = getCase(db, 1);
    expect(caseRow?.state).toBe("ok");
    expect(caseRow?.report_path).toBeNull();
    expect(caseRow?.text).toBe(
      "rodada de resumo diário (todo dia 07:00, America/Sao_Paulo)",
    );

    const entries = db
      .query("SELECT * FROM feed_entries WHERE case_id = 1 ORDER BY id")
      .all() as Array<{
      id: string;
      kind: string;
      state: string;
      title: string;
      detail: string;
      awaiting_since: string | null;
      sources_json: string;
      time: string;
    }>;
    expect(entries).toHaveLength(3);
    expect(entries[0]?.kind).toBe("source");
    expect(entries[0]?.state).toBe("ok");
    expect(entries[0]?.awaiting_since).toBeNull();
    expect(entries[0]?.time).toBe("0 min");
    expect(entries[0]?.title).toBe("A post");
    expect(entries[0]?.detail).toBe("resumo a");
    expect(JSON.parse(entries[0]!.sources_json)).toEqual([
      { url: "https://example.test/post-a", title: "A post", og_image: null },
    ]);

    expect(listEvents(db, 1).map((e) => e.evento)).toEqual([
      "pesquisa ok: 6 resultados (Oxylabs)",
      "reflexão ok: 3 posts (Go Plus)",
      "rodada concluída (gatilho: manual)",
    ]);

    expect(research.searches).toBe(2);
    expect(research.topics).toEqual(["rust", "bun"]);
    expect(llm.calls).toBe(1);
    expect(llm.lastInput?.scope).toBe("revisar pendências do projeto");
    expect(llm.lastInput?.topics).toEqual(["rust", "bun"]);
    expect(llm.lastInput?.candidates).toHaveLength(6);

    expect(getCallsUsed(db, utcDay(FIXED_NOW))).toBe(1);
    expect(getLastOkAt(db)).toBe(FIXED_NOW.toISOString());
  });

  test("teto atingido → skipped + zero chamada LLM + evento na trilha", async () => {
    writeConfig({ callsMax: 1 });
    const schedule = makeSchedule();
    incrementCallsUsed(db, FIXED_NOW);
    const { deps, llm, research } = makeDeps();

    const result = await runRound(deps, db, schedule, "manual", FIXED_NOW);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("cap_reached");
    expect(result.error).toContain("teto de chamadas LLM atingido");
    expect(result.round?.status).toBe("skipped");
    expect(llm.calls).toBe(0);
    expect(research.searches).toBe(0);
    expect(getCallsUsed(db, utcDay(FIXED_NOW))).toBe(1);
    expect(listFeedEntriesCount()).toBe(0);
    expect(listEvents(db, result.caseId!).map((e) => e.evento)).toContain(
      "teto de chamadas LLM atingido",
    );
  });

  test("config ausente → não roda, erro honesto, sem claim nem chamada", async () => {
    const schedule = makeSchedule();
    const { deps, llm, research } = makeDeps();

    const result = await runRound(deps, db, schedule, "manual", FIXED_NOW);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("config_missing");
    expect(result.error).toContain("config do feed ausente");
    expect(llm.calls).toBe(0);
    expect(research.searches).toBe(0);
    expect(listRoundsForSchedule(db, schedule.id)).toHaveLength(0);
  });

  test("falha de pesquisa → failed + evento acionável + stderr + sem chamada LLM", async () => {
    writeConfig();
    const schedule = makeSchedule();
    const research = new FakeResearchProvider({
      error: new ResearchError(
        "Oxylabs respondeu HTTP 500",
        "confira KIRA_OXYLABS_KEY e tente de novo",
      ),
    });
    const { deps, llm } = makeDeps({ research });
    const logged: string[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      logged.push(args.map((arg) => String(arg)).join(" "));
    };
    try {
      const result = await runRound(deps, db, schedule, "manual", FIXED_NOW);
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.reason).toBe("failed");
      expect(result.error).toContain("Oxylabs respondeu HTTP 500");
      expect(result.round?.status).toBe("failed");
      expect(result.round?.finished_at).toBe(FIXED_NOW.toISOString());
      expect(llm.calls).toBe(0);
      expect(getCallsUsed(db, utcDay(FIXED_NOW))).toBe(0);
      expect(getLastOkAt(db)).toBeNull();
      expect(listFeedEntriesCount()).toBe(0);
      const trail = listEvents(db, result.caseId!).map((e) => e.evento);
      expect(trail.some((label) => label.startsWith("rodada falhou: Oxylabs respondeu HTTP 500"))).toBe(
        true,
      );
      expect(trail.some((label) => label.includes("confira KIRA_OXYLABS_KEY"))).toBe(true);
    } finally {
      console.error = original;
    }
    const stderr = logged.join("\n");
    expect(stderr).toContain("kira: rodada");
    expect(stderr).toContain("Oxylabs respondeu HTTP 500");
  });

  test("regeneração manual reusa o case do dia e troca os posts", async () => {
    writeConfig();
    const schedule = makeSchedule();
    const { deps, llm, research } = makeDeps();

    const first = await runRound(deps, db, schedule, "manual", FIXED_NOW);
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    llm.posts = [
      ...makePosts("novo"),
      { url: "https://example.test/novo-d", title: "D novo", summary: "resumo d" },
    ];
    research.results = llm.posts.map((post) => ({
      url: post.url,
      title: post.title,
    }));
    const second = await runRound(deps, db, schedule, "manual", LATER);
    expect(second.ok).toBe(true);
    if (!second.ok) return;

    expect(second.caseId).toBe(first.caseId);
    expect(second.posts).toHaveLength(4);
    expect(second.posts.map((p) => p.id)).toEqual([
      "post-1-1",
      "post-1-2",
      "post-1-3",
      "post-1-4",
    ]);
    expect(listRoundsForSchedule(db, schedule.id)).toHaveLength(1);
    const entries = db
      .query("SELECT id, title FROM feed_entries WHERE case_id = 1 ORDER BY id")
      .all() as Array<{ id: string; title: string }>;
    expect(entries).toHaveLength(4);
    expect(entries[0]?.title).toBe("A novo");
    expect(getCallsUsed(db, utcDay(FIXED_NOW))).toBe(2);
    expect(getLastOkAt(db)).toBe(LATER.toISOString());
  });
});

function listFeedEntriesCount(): number {
  const row = db.query("SELECT COUNT(*) AS n FROM feed_entries").get() as { n: number };
  return row.n;
}

describe("scheduler tick", () => {
  test("dispara só rotinas devidas (enabled, expr/tz válidos, hora <= now, sem round do dia)", async () => {
    writeConfig({ topics: "rust" });
    const due = makeSchedule({ name: "devida", timezone: "America/Sao_Paulo" });
    const future = makeSchedule({
      name: "futura",
      schedule_expr: "todo dia 08:00",
      timezone: "America/Sao_Paulo",
    });
    const disabled = makeSchedule({
      name: "off",
      schedule_expr: "todo dia 07:00",
      enabled: false,
    });
    db.query(
      "INSERT INTO schedule (name, schedule_expr, scope, enabled, timezone, dedup_key, created_at) VALUES (?, ?, ?, 1, ?, ?, ?)",
    ).run("quebrada", "0 7 * * *", "x", "America/Sao_Paulo", "k-bad", FIXED_NOW.toISOString());

    const { deps, llm, research } = makeDeps();
    // 10:05Z = 07:05 em São Paulo (07:00 já passou; 08:00 ainda não).
    const now = new Date("2026-12-23T10:05:00.000Z");
    const results = await tick(db, deps, now);
    expect(results).toHaveLength(1);
    expect(results[0]?.ok).toBe(true);
    expect(listRoundsForSchedule(db, due.id)).toHaveLength(1);
    expect(listRoundsForSchedule(db, future.id)).toHaveLength(0);
    expect(listRoundsForSchedule(db, disabled.id)).toHaveLength(0);
    expect(llm.calls).toBe(1);
    expect(research.searches).toBe(1);

    const again = await tick(db, deps, now);
    expect(again).toHaveLength(0);
    expect(llm.calls).toBe(1);
  });
});

describe("rotas POST /api/schedule/:id/run", () => {
  function makeApp(llm: FakeLlmProvider, research: FakeResearchProvider) {
    return scheduleRoutes({
      db,
      stateDir: tmp,
      binPath: "kira",
      now: () => FIXED_NOW,
      llm,
      research,
    });
  }

  test("rodar agora é síncrono: 200 com { round, posts } prontos", async () => {
    writeConfig();
    const schedule = makeSchedule();
    const { llm, research } = makeDeps();
    const app = makeApp(llm, research);

    const res = await app.request(`/api/schedule/${schedule.id}/run`, { method: "POST" });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      round: { status: string; trigger: string; posts_count: number; research_count: number };
      posts: Array<{ id: string; kind: string; state: string }>;
    };
    expect(body.round.status).toBe("succeeded");
    expect(body.round.trigger).toBe("manual");
    expect(body.round.posts_count).toBe(3);
    expect(body.round.research_count).toBe(6);
    expect(body.posts.map((p) => p.id)).toEqual(["post-1-1", "post-1-2", "post-1-3"]);
    expect(body.posts[0]?.kind).toBe("source");
    expect(body.posts[0]?.state).toBe("ok");
  });

  test("404 para id inexistente ou não numérico", async () => {
    const { llm, research } = makeDeps();
    const app = makeApp(llm, research);
    for (const id of ["99", "abc"]) {
      const res = await app.request(`/api/schedule/${id}/run`, { method: "POST" });
      expect(res.status).toBe(404);
      const body = (await res.json()) as { remediation: string };
      expect(body.remediation).toContain("/api/schedule");
    }
  });

  test("409 overlap com remediation do lease (~X s)", async () => {
    writeConfig();
    const schedule = makeSchedule();
    const day = localDay(FIXED_NOW, schedule.timezone);
    claimRound(db, schedule.id, day, schedule.dedup_key, "scheduled", FIXED_NOW);
    const { llm, research } = makeDeps();
    const app = makeApp(llm, research);

    const res = await app.request(`/api/schedule/${schedule.id}/run`, { method: "POST" });
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: string; remediation: string };
    expect(body.remediation).toContain("aguarde o lease vencer (~600 s)");
    expect(llm.calls).toBe(0);
  });

  test("400 config ausente com causa (sem chamada de rede)", async () => {
    const schedule = makeSchedule();
    const { llm, research } = makeDeps();
    const app = makeApp(llm, research);

    const res = await app.request(`/api/schedule/${schedule.id}/run`, { method: "POST" });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string; remediation: string };
    expect(body.error).toContain("config do feed ausente");
    expect(body.remediation).toContain("config.toml");
    expect(llm.calls).toBe(0);
    expect(research.searches).toBe(0);
  });

  test("400 teto atingido com causa e round skipped", async () => {
    writeConfig({ callsMax: 0 });
    const schedule = makeSchedule();
    const { llm, research } = makeDeps();
    const app = makeApp(llm, research);

    const res = await app.request(`/api/schedule/${schedule.id}/run`, { method: "POST" });
    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      error: string;
      remediation: string;
      round: { status: string };
    };
    expect(body.error).toContain("teto de chamadas LLM atingido");
    expect(body.round.status).toBe("skipped");
    expect(llm.calls).toBe(0);
  });
});

describe("dossiê da rodada e F1 intacto", () => {
  function makeFeedApp(llm: FakeLlmProvider, research: FakeResearchProvider) {
    return {
      run: scheduleRoutes({
        db,
        stateDir: tmp,
        binPath: "kira",
        now: () => FIXED_NOW,
        llm,
        research,
      }),
      feed: feedRoutes({ db, stateDir: tmp, binPath: "kira", now: () => FIXED_NOW }),
    };
  }

  test("GET /api/feed/post-<caseId>-1 monta command/effects/sources/trail da rodada", async () => {
    writeConfig({ topics: "rust, bun" });
    const schedule = makeSchedule();
    const { llm, research } = makeDeps();
    const app = makeFeedApp(llm, research);
    const runRes = await app.run.request(`/api/schedule/${schedule.id}/run`, {
      method: "POST",
    });
    expect(runRes.status).toBe(200);

    const res = await app.feed.request("/api/feed/post-1-1");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      command: string;
      effects: Array<{ kind: string; detail: string }>;
      sources: Array<{ url: string; title: string; og_image: string | null }>;
      trail: Array<{ hora: string; evento: string }>;
    };
    expect(body.command).toBe("POST /api/schedule/1/run");
    expect(body.effects).toEqual([
      { kind: "net", detail: "Oxylabs: 6 resultados" },
      { kind: "llm", detail: "Go Plus: 1 chamada (reflect)" },
      { kind: "disk", detail: "store local (SQLite .kira)" },
    ]);
    expect(body.sources).toHaveLength(3);
    expect(body.sources[0]).toEqual({
      url: "https://example.test/post-a",
      title: "A post",
      og_image: null,
    });
    expect(body.trail.map((t) => t.evento)).toEqual([
      "pesquisa ok: 6 resultados (Oxylabs)",
      "reflexão ok: 3 posts (Go Plus)",
      "rodada concluída (gatilho: manual)",
    ]);
  });

  test("dossiê de rodada agendada usa command 'scheduler: <expr> <tz>'", async () => {
    writeConfig();
    const schedule = makeSchedule();
    const { deps } = makeDeps();
    const result = await runRound(deps, db, schedule, "scheduled", FIXED_NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const feed = feedRoutes({ db, stateDir: tmp, binPath: "kira", now: () => FIXED_NOW });
    const res = await feed.request(`/api/feed/post-${result.caseId}-1`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { command: string };
    expect(body.command).toBe("scheduler: todo dia 07:00 America/Sao_Paulo");
  });

  test("dossiê diagnostics (case com report_path) mantém o comportamento da F1", async () => {
    const generation = 1;
    const caseId = createCase(db, {
      text: "bug no src/main.rs:10",
      generation,
      now: FIXED_NOW.toISOString(),
    });
    const reportPath = join(tmp, "spawn", "1", "report.json");
    db.query("UPDATE cases SET report_path = ?, state = 'awaiting_approval' WHERE id = ?").run(
      reportPath,
      caseId,
    );
    createFeedEntry(db, {
      id: `diagnostics-${caseId}`,
      caseId,
      kind: "diagnostics",
      title: "bug no src/main.rs:10",
      detail: ".kira/spawn/1",
      time: "0 min",
      state: "awaiting_approval",
      awaitingSince: FIXED_NOW.toISOString(),
      sources: [{ url: "arc-1", title: "arc-1", og_image: null }],
      body: null,
    });
    appendEvent(db, caseId, "sync", FIXED_NOW.toISOString());
    appendEvent(db, caseId, "triage", FIXED_NOW.toISOString());

    const feed = feedRoutes({ db, stateDir: tmp, binPath: "kira", now: () => FIXED_NOW });
    const res = await feed.request(`/api/feed/diagnostics-${caseId}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      command: string;
      effects: Array<{ kind: string; detail: string }>;
      sources: unknown[];
      trail: Array<{ evento: string }>;
    };
    expect(body.command).toBe(
      `kira triage --request ${join(tmp, "spawn", "1")}/request.json --report ${reportPath}`,
    );
    expect(body.effects).toEqual([
      { kind: "disk", detail: reportPath },
      { kind: "net", detail: "nenhuma" },
      { kind: "llm", detail: "nenhuma" },
    ]);
    expect(body.sources).toHaveLength(1);
    expect(body.trail.map((t) => t.evento)).toEqual(["sync", "triage"]);
  });

  test("FeedStatus usa calls_used e last_ok_at reais após a rodada", async () => {
    writeConfig({ callsMax: 50, model: "qwen3.5:4b" });
    const schedule = makeSchedule();
    const { deps } = makeDeps();
    const result = await runRound(deps, db, schedule, "manual", FIXED_NOW);
    expect(result.ok).toBe(true);

    const feed = feedRoutes({ db, stateDir: tmp, binPath: "kira", now: () => FIXED_NOW });
    const res = await feed.request("/api/feed");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      entries: Array<{ id: string; kind: string }>;
      status: {
        provider: { model: string | null; last_ok_at: string | null };
        calls_used: number;
        calls_max: number;
        rounds_today: number;
      };
    };
    expect(body.status.provider).toEqual({
      model: "qwen3.5:4b",
      last_ok_at: FIXED_NOW.toISOString(),
    });
    expect(body.status.calls_used).toBe(1);
    expect(body.status.calls_max).toBe(50);
    expect(body.status.rounds_today).toBe(1);
    expect(body.entries.map((e) => e.id)).toEqual([
      "post-1-3",
      "post-1-2",
      "post-1-1",
    ]);
  });

  test("GET /api/feed/:id com id desconhecido → 404", async () => {
    const feed = feedRoutes({ db, stateDir: tmp, binPath: "kira", now: () => FIXED_NOW });
    for (const id of ["post-99-1", "diagnostics-99", "lixo"]) {
      const res = await feed.request(`/api/feed/${id}`);
      expect(res.status).toBe(404);
    }
  });
});

describe("probes do judge (custo/publicação, teto e regeneração)", () => {
  function fivePosts() {
    const base = makePosts();
    return [
      ...base,
      { url: base[0]!.url, title: "D post", summary: "resumo d" },
      { url: base[1]!.url, title: "E post", summary: "resumo e" },
    ];
  }

  test("probe A: FakeLlm devolve 2 posts → failed, custo contado (kv + round.llm_calls = 1), 0 publicados", async () => {
    writeConfig({ topics: "rust, bun" });
    const schedule = makeSchedule();
    const llm = new FakeLlmProvider({ posts: makePosts().slice(0, 2) });
    const { deps } = makeDeps({ llm });

    const result = await runRound(deps, db, schedule, "manual", FIXED_NOW);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("failed");
    expect(result.error).toContain("devolveu 2 posts");
    expect(result.round?.status).toBe("failed");
    expect(result.round?.posts_count).toBe(0);
    expect(result.round?.llm_calls).toBe(1);
    expect(result.round?.research_count).toBe(6);
    expect(getCallsUsed(db, utcDay(FIXED_NOW))).toBe(1);
    expect(getLastOkAt(db)).toBe(FIXED_NOW.toISOString());
    expect(listFeedEntriesCount()).toBe(0);
    const trail = listEvents(db, result.caseId!).map((event) => event.evento);
    expect(trail.some((label) => label.startsWith("rodada falhou:"))).toBe(true);
  });

  test("URL fora dos candidatos → rejected pela normalização e custo contado", async () => {
    writeConfig();
    const schedule = makeSchedule();
    const base = makePosts();
    const llm = new FakeLlmProvider({
      posts: [
        base[0]!,
        base[1]!,
        { url: "https://intrusa.test/fora", title: "Fora", summary: "resumo" },
      ],
    });
    const { deps } = makeDeps({ llm });

    const result = await runRound(deps, db, schedule, "manual", FIXED_NOW);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("failed");
    expect(result.error).toContain("fora dos candidatos");
    expect(result.round?.llm_calls).toBe(1);
    expect(getCallsUsed(db, utcDay(FIXED_NOW))).toBe(1);
    expect(listFeedEntriesCount()).toBe(0);
  });

  test("LlmError charged=true (falha pós-2xx) também conta custo antes de falhar", async () => {
    writeConfig();
    const schedule = makeSchedule();
    const llm = new FakeLlmProvider();
    llm.error = new LlmError(
      "resposta do Go Plus não é JSON válido",
      "verifique a versão/contrato da API do Go Plus",
      true,
    );
    const { deps } = makeDeps({ llm });

    const result = await runRound(deps, db, schedule, "manual", FIXED_NOW);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("failed");
    expect(result.round?.status).toBe("failed");
    expect(result.round?.llm_calls).toBe(1);
    expect(getCallsUsed(db, utcDay(FIXED_NOW))).toBe(1);
    expect(listFeedEntriesCount()).toBe(0);
  });

  test("probe a: rodada succeeded/5 + manual com teto → 400 cap_reached, round e posts intactos", async () => {
    writeConfig({ callsMax: 1 });
    const schedule = makeSchedule();
    const llm = new FakeLlmProvider({ posts: fivePosts() });
    const { deps, research } = makeDeps({ llm });

    const first = await runRound(deps, db, schedule, "manual", FIXED_NOW);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.round.status).toBe("succeeded");
    expect(first.round.posts_count).toBe(5);
    expect(getCallsUsed(db, utcDay(FIXED_NOW))).toBe(1);
    expect(listFeedEntriesCount()).toBe(5);

    const app = scheduleRoutes({
      db,
      stateDir: tmp,
      binPath: "kira",
      now: () => LATER,
      llm,
      research,
    });
    const res = await app.request(`/api/schedule/${schedule.id}/run`, { method: "POST" });
    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      error: string;
      round: { status: string; posts_count: number; llm_calls: number };
    };
    expect(body.error).toContain("teto de chamadas LLM atingido");
    expect(body.round.status).toBe("succeeded");
    expect(body.round.posts_count).toBe(5);
    expect(body.round.llm_calls).toBe(1);

    const rounds = listRoundsForSchedule(db, schedule.id);
    expect(rounds).toHaveLength(1);
    expect(rounds[0]?.status).toBe("succeeded");
    expect(rounds[0]?.posts_count).toBe(5);
    expect(listFeedEntriesCount()).toBe(5);
    expect(llm.calls).toBe(1);
    const trail = listEvents(db, first.caseId).map((event) => event.evento);
    expect(trail.some((label) => label.includes("teto de chamadas LLM"))).toBe(false);
  });

  test("probe 3b: regeneração com provider falhando preserva posts/contadores e evento 'regeneração falhou'", async () => {
    writeConfig({ callsMax: 10 });
    const schedule = makeSchedule();
    const { deps, llm } = makeDeps();

    const first = await runRound(deps, db, schedule, "manual", FIXED_NOW);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.round.posts_count).toBe(3);
    expect(first.round.research_count).toBe(6);
    expect(first.round.llm_calls).toBe(1);

    llm.error = new LlmError(
      "Go Plus respondeu HTTP 503",
      "confira KIRA_GOPLUS_KEY e tente de novo",
      false,
    );
    const failed = await runRound(deps, db, schedule, "manual", LATER);
    expect(failed.ok).toBe(false);
    if (failed.ok) return;
    expect(failed.reason).toBe("failed");
    expect(failed.round?.status).toBe("succeeded");
    expect(failed.round?.posts_count).toBe(3);
    expect(failed.round?.research_count).toBe(6);
    expect(failed.round?.llm_calls).toBe(1);
    expect(getCallsUsed(db, utcDay(FIXED_NOW))).toBe(1);

    const entries = db
      .query("SELECT id, title FROM feed_entries WHERE case_id = ? ORDER BY id")
      .all(first.caseId) as Array<{ id: string; title: string }>;
    expect(entries).toHaveLength(3);
    expect(entries[0]?.title).toBe("A post");

    const trail = listEvents(db, first.caseId).map((event) => event.evento);
    expect(trail.some((label) => label.startsWith("regeneração falhou: Go Plus respondeu HTTP 503"))).toBe(
      true,
    );
  });

  test("regeneração 5→3 remove posts excedentes: post-<caseId>-5 → 404 com remediation", async () => {
    writeConfig();
    const schedule = makeSchedule();
    const llm = new FakeLlmProvider({ posts: fivePosts() });
    const { deps, research } = makeDeps({ llm });

    const first = await runRound(deps, db, schedule, "manual", FIXED_NOW);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(listFeedEntriesCount()).toBe(5);

    llm.posts = makePosts();
    research.results = llm.posts.map((post) => ({ url: post.url, title: post.title }));
    const second = await runRound(deps, db, schedule, "manual", LATER);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(listFeedEntriesCount()).toBe(3);

    const feed = feedRoutes({ db, stateDir: tmp, binPath: "kira", now: () => LATER });
    const gone = await feed.request(`/api/feed/post-${first.caseId}-5`);
    expect(gone.status).toBe(404);
    const goneBody = (await gone.json()) as { error: string; remediation: string };
    expect(goneBody.remediation).toContain("post saiu do feed — regeneração trocou os posts");

    const alive = await feed.request(`/api/feed/post-${first.caseId}-1`);
    expect(alive.status).toBe(200);
  });
});
