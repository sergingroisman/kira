/// Testes herméticos do parser TOML subconjunto (config.ts — F2a): funções
/// puras, sem rede, arquivos só em dir temporário.

import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ConfigParseError,
  feedConfigFromDoc,
  loadFeedConfig,
  parseFeedConfig,
  parseToml,
} from "../src/config";

let tmp: string;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "kira-config-"));
});

afterEach(() => {
  rmSync(tmp, { recursive: true, force: true });
});

describe("parseToml", () => {
  test("seções, strings, inteiros e comentários (# no início e inline)", () => {
    const doc = parseToml(
      `# config do projeto
[feed] # teto diário do feed
calls_max = 50
model = "qwen3.5:4b" # modelo padrão

[outra]
nome = "com # hash dentro"
negativo = -1
vazio = ""
`,
    );
    expect(doc.feed?.calls_max).toBe(50);
    expect(doc.feed?.model).toBe("qwen3.5:4b");
    expect(doc.outra?.nome).toBe("com # hash dentro");
    expect(doc.outra?.negativo).toBe(-1);
    expect(doc.outra?.vazio).toBe("");
  });

  test("aceita CRLF e escapes simples em string", () => {
    const doc = parseToml('  [feed]\r\nmodel = "a\\"b\\\\c"\r\n');
    expect(doc.feed?.model).toBe('a"b\\c');
  });

  test("chave fora de seção → ConfigParseError acionável", () => {
    try {
      parseToml("calls_max = 50\n");
      throw new Error("devia ter falhado");
    } catch (cause) {
      expect(cause instanceof ConfigParseError).toBe(true);
      if (cause instanceof ConfigParseError) {
        expect(cause.message).toContain("linha 1");
        expect(cause.remediation).toContain("[feed]");
      }
    }
  });

  test("valor fora do subconjunto (array, booleano, data) → ConfigParseError", () => {
    for (const line of ['x = [1, 2]', "x = true", "x = 2026-12-23", "x = 1.5"]) {
      expect(() => parseToml(`[feed]\n${line}\n`)).toThrow(ConfigParseError);
    }
  });

  test("seção malformada e string sem fechamento → ConfigParseError", () => {
    expect(() => parseToml("[feed\n")).toThrow(ConfigParseError);
    expect(() => parseToml('[feed]\nmodel = "abc\n')).toThrow(ConfigParseError);
  });
});

describe("feedConfigFromDoc / parseFeedConfig", () => {
  test("lê calls_max (int), model (string) e topics (string separada por vírgula)", () => {
    const config = parseFeedConfig(
      '[feed]\ncalls_max = 50\nmodel = "qwen3.5:4b"\ntopics = " rust , bun , arquitetura "\n',
    );
    expect(config).toEqual({
      calls_max: 50,
      model: "qwen3.5:4b",
      topics: ["rust", "bun", "arquitetura"],
    });
  });

  test("sem [feed] ou sem calls_max inteiro → null (honesto)", () => {
    expect(parseFeedConfig("")).toBeNull();
    expect(parseFeedConfig("[outra]\nx = 1\n")).toBeNull();
    expect(parseFeedConfig('[feed]\nmodel = "x"\n')).toBeNull();
    expect(parseFeedConfig('[feed]\ncalls_max = "50"\n')).toBeNull();
    expect(feedConfigFromDoc({ feed: { calls_max: -1 } })).toBeNull();
  });

  test("sem model → model null; sem topics → lista vazia (não inventa tag)", () => {
    expect(parseFeedConfig("[feed]\ncalls_max = 10\n")).toEqual({
      calls_max: 10,
      model: null,
      topics: [],
    });
  });
});

describe("loadFeedConfig", () => {
  test("arquivo ausente → null", () => {
    expect(loadFeedConfig(tmp)).toBeNull();
  });

  test("lê config.toml do stateDir", () => {
    writeFileSync(
      join(tmp, "config.toml"),
      '[feed]\ncalls_max = 50\nmodel = "qwen3.5:4b"\n',
    );
    expect(loadFeedConfig(tmp)).toEqual({
      calls_max: 50,
      model: "qwen3.5:4b",
      topics: [],
    });
  });
});
