/// Testes herméticos do ACL de LLM e da pesquisa (F2b): contadores kv,
/// chave ausente → erro tagado com remediation, normalização da reflexão
/// (3–5 posts) e FakeResearchProvider. SEM rede real (chave ausente falha antes
/// do fetch; providers fake não chamam fetch).

import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { openDb } from "../src/store/db";
import { migrate } from "../src/store/migrate";
import {
  FakeLlmProvider,
  GoPlusProvider,
  LlmError,
  getCallsUsed,
  getLastOkAt,
  incrementCallsUsed,
  utcDay,
} from "../src/llm";
import {
  FakeResearchProvider,
  OxylabsProvider,
  ResearchError,
} from "../src/feed/research";
import {
  ReflectionError,
  normalizeReflection,
  runReflection,
} from "../src/feed/reflect";

let tmp: string;
let db: Database;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "kira-llm-"));
  db = openDb(join(tmp, "kira.db"));
  migrate(db);
});

afterEach(() => {
  db.close();
  rmSync(tmp, { recursive: true, force: true });
});

describe("contadores de custo LLM (kv)", () => {
  test("incrementCallsUsed soma por dia UTC e grava llm_last_ok_at", () => {
    const day1 = new Date("2026-12-23T12:00:00.000Z");
    const day2 = new Date("2026-12-24T00:00:01.000Z");
    expect(getCallsUsed(db, utcDay(day1))).toBe(0);
    expect(getLastOkAt(db)).toBeNull();

    incrementCallsUsed(db, day1);
    incrementCallsUsed(db, day1);
    incrementCallsUsed(db, day2);
    expect(getCallsUsed(db, "2026-12-23")).toBe(2);
    expect(getCallsUsed(db, "2026-12-24")).toBe(1);
    expect(getLastOkAt(db)).toBe(day2.toISOString());
  });
});

describe("GoPlusProvider (ACL)", () => {
  test("chave ausente → LlmError com remediation (sem rede)", async () => {
    const original = process.env.KIRA_GOPLUS_KEY;
    delete process.env.KIRA_GOPLUS_KEY;
    try {
      const provider = new GoPlusProvider();
      const attempt = provider.reflect({
        scope: "x",
        topics: ["rust"],
        candidates: [],
      });
      await expect(attempt).rejects.toBeInstanceOf(LlmError);
      try {
        await attempt;
      } catch (cause) {
        expect(cause instanceof LlmError).toBe(true);
        if (cause instanceof LlmError) {
          expect(cause.message).toContain("KIRA_GOPLUS_KEY ausente");
          expect(cause.remediation).toContain("sete KIRA_GOPLUS_KEY no server/.env");
        }
      }
    } finally {
      if (original !== undefined) process.env.KIRA_GOPLUS_KEY = original;
    }
  });
});

describe("OxylabsProvider (pesquisa)", () => {
  test("chave ausente → ResearchError com remediation (sem rede)", async () => {
    const original = process.env.KIRA_OXYLABS_KEY;
    delete process.env.KIRA_OXYLABS_KEY;
    try {
      const provider = new OxylabsProvider();
      const attempt = provider.search("rust", 5);
      await expect(attempt).rejects.toBeInstanceOf(ResearchError);
      try {
        await attempt;
      } catch (cause) {
        expect(cause instanceof ResearchError).toBe(true);
        if (cause instanceof ResearchError) {
          expect(cause.message).toContain("KIRA_OXYLABS_KEY ausente");
          expect(cause.remediation).toContain("sete KIRA_OXYLABS_KEY no server/.env");
        }
      }
    } finally {
      if (original !== undefined) process.env.KIRA_OXYLABS_KEY = original;
    }
  });

  test("FakeResearchProvider devolve resultados fixos respeitando o limite e conta buscas", async () => {
    const fake = new FakeResearchProvider([
      { url: "https://a", title: "A" },
      { url: "https://b", title: "B" },
      { url: "https://c", title: "C" },
    ]);
    expect(await fake.search("rust", 2)).toEqual([
      { url: "https://a", title: "A" },
      { url: "https://b", title: "B" },
    ]);
    expect(fake.searches).toBe(1);
    expect(fake.topics).toEqual(["rust"]);
  });
});

describe("normalização da reflexão", () => {
  const valid = [
    { url: "https://a", title: "A", summary: "a" },
    { url: "https://b", title: "B", summary: "b" },
    { url: "https://c", title: "C", summary: "c" },
  ];
  const candidates = [
    { url: "https://a", title: "A" },
    { url: "https://b", title: "B" },
    { url: "https://c", title: "C" },
    { url: "https://d", title: "D" },
    { url: "https://e", title: "E" },
    { url: "https://f", title: "F" },
  ];

  test("aceita 3–5 posts e normaliza trim", () => {
    const normalized = normalizeReflection(
      [
        { url: " https://a ", title: " A ", summary: " a " },
        valid[1],
        valid[2],
      ],
      candidates,
    );
    expect(normalized[0]).toEqual({ url: "https://a", title: "A", summary: "a" });
    expect(normalizeReflection(valid, candidates)).toHaveLength(3);
    expect(
      normalizeReflection(
        [
          ...valid,
          { url: "https://d", title: "D", summary: "d" },
          { url: "https://e", title: "E", summary: "e" },
        ],
        candidates,
      ),
    ).toHaveLength(5);
  });

  test("fora de 3–5 ou campo vazio → ReflectionError tagado", () => {
    expect(() => normalizeReflection(valid.slice(0, 2), candidates)).toThrow(
      ReflectionError,
    );
    expect(() =>
      normalizeReflection(
        [
          ...valid,
          { url: "https://d", title: "D", summary: "d" },
          { url: "https://e", title: "E", summary: "e" },
          { url: "https://f", title: "F", summary: "f" },
        ],
        candidates,
      ),
    ).toThrow(ReflectionError);
    expect(() =>
      normalizeReflection(
        [{ url: "https://a", title: "", summary: "a" }, valid[1], valid[2]],
        candidates,
      ),
    ).toThrow(ReflectionError);
    expect(() => normalizeReflection("não é lista", candidates)).toThrow(
      ReflectionError,
    );
    try {
      normalizeReflection(valid.slice(0, 2), candidates);
    } catch (cause) {
      if (cause instanceof ReflectionError) {
        expect(cause.message).toContain("de 3 a 5");
        expect(cause.remediation).toContain("saída do LLM");
      }
    }
  });

  test("rejeita URL fora dos candidatos (comparação exata)", () => {
    expect(() =>
      normalizeReflection(
        [valid[0], valid[1], { url: "https://intrusa.test/x", title: "X", summary: "x" }],
        candidates,
      ),
    ).toThrow(ReflectionError);
    try {
      normalizeReflection(
        [valid[0], valid[1], { url: "https://intrusa.test/x", title: "X", summary: "x" }],
        candidates,
      );
    } catch (cause) {
      if (cause instanceof ReflectionError) {
        expect(cause.message).toContain("fora dos candidatos");
        expect(cause.remediation).toContain("URLs dos candidatos");
      }
    }
  });

  test("runReflection devolve content cru; normalização é do caller", async () => {
    const fake = new FakeLlmProvider({ posts: valid });
    const result = await runReflection(fake, {
      scope: "revisar",
      topics: ["rust"],
      candidates: [{ url: "https://a", title: "A" }],
    });
    expect(result.raw).toBe(JSON.stringify(valid));
    expect(fake.calls).toBe(1);
    expect(fake.lastInput).toEqual({
      scope: "revisar",
      topics: ["rust"],
      candidates: [{ url: "https://a", title: "A" }],
    });

    const bad = new FakeLlmProvider({ posts: valid.slice(0, 2) });
    const raw = await runReflection(bad, {
      scope: "x",
      topics: [],
      candidates: [{ url: "https://a", title: "A" }],
    });
    expect(() => normalizeReflection(raw.raw, [{ url: "https://a", title: "A" }])).toThrow(
      ReflectionError,
    );
  });
});
