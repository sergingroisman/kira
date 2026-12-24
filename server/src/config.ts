/// config.ts — leitor do SUBCONJUNTO TOML do `.kira/config.toml` (F2a).
/// Parser mínimo próprio, sem dependência (AGENTS §Código 4): só seções `[x]`,
/// `chave = valor` (string entre aspas ou inteiro) e comentários `#`. Nada de
/// datas, arrays, tabelas inline ou multi-linha — fora disso o erro é acionável.
/// Na F2a só a seção `[feed]` é consumida (`calls_max`, `model`).

import { readFileSync } from "node:fs";
import { join } from "node:path";

export type TomlScalar = string | number;
export type TomlDocument = Record<string, Record<string, TomlScalar>>;

export type FeedConfig = {
  calls_max: number;
  model: string | null;
  /// tópicos da pesquisa — string separada por vírgula no TOML (parser sem
  /// arrays, decisão da F2a); split + trim aqui, nunca no call site.
  topics: string[];
};

/// Erro tagado do parser — sempre com remediation dizendo o formato aceito.
export class ConfigParseError extends Error {
  remediation: string;

  constructor(reason: string) {
    super(`config.toml inválido: ${reason}`);
    this.name = "ConfigParseError";
    this.remediation =
      'use o subconjunto suportado — seção "[nome]", chaves "chave = \\"texto\\"" ou "chave = 123" e comentários com #. ex.: [feed] / calls_max = 50 / model = "qwen3.5:4b".';
  }
}

/// Remove comentário `#` fora de aspas (o `#` dentro de string é conteúdo).
function stripComment(line: string): string {
  let inString = false;
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === "#") {
      return line.slice(0, i);
    }
  }
  return line;
}

function parseScalar(raw: string, lineNumber: number): TomlScalar {
  if (/^-?\d+$/.test(raw)) return Number(raw);

  if (raw.startsWith('"')) {
    if (raw.length < 2 || !raw.endsWith('"')) {
      throw new ConfigParseError(`linha ${lineNumber}: string sem aspas de fechamento.`);
    }
    const body = raw.slice(1, -1);
    let out = "";
    for (let i = 0; i < body.length; i++) {
      const ch = body[i];
      if (ch === '"') {
        throw new ConfigParseError(
          `linha ${lineNumber}: aspas sem escape dentro da string.`,
        );
      }
      if (ch === "\\") {
        const next = body[i + 1];
        if (next === '"' || next === "\\") {
          out += next;
        } else if (next === "n") {
          out += "\n";
        } else if (next === "t") {
          out += "\t";
        } else {
          throw new ConfigParseError(
            `linha ${lineNumber}: escape não suportado (use \\" \\\\ \\n \\t).`,
          );
        }
        i++;
      } else {
        out += ch;
      }
    }
    return out;
  }

  throw new ConfigParseError(
    `linha ${lineNumber}: valor não suportado (use string entre aspas ou inteiro).`,
  );
}

/// Parser puro do subconjunto TOML. Lança ConfigParseError com linha e causa.
export function parseToml(source: string): TomlDocument {
  const doc: TomlDocument = {};
  let current: Record<string, TomlScalar> | null = null;

  const lines = source.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    const lineNumber = index + 1;
    const line = stripComment(lines[index]).trim();
    if (line === "") continue;

    if (line.startsWith("[")) {
      const match = /^\[([A-Za-z0-9_.-]+)\]$/.exec(line);
      if (!match) {
        throw new ConfigParseError(
          `linha ${lineNumber}: cabeçalho de seção malformado (esperado "[nome]").`,
        );
      }
      const sectionName = match[1];
      if (!doc[sectionName]) doc[sectionName] = {};
      current = doc[sectionName];
      continue;
    }

    const eq = line.indexOf("=");
    if (eq === -1) {
      throw new ConfigParseError(
        `linha ${lineNumber}: esperado "chave = valor".`,
      );
    }
    if (current === null) {
      throw new ConfigParseError(
        `linha ${lineNumber}: chave fora de uma seção (declare "[feed]" antes).`,
      );
    }
    const key = line.slice(0, eq).trim();
    if (!/^[A-Za-z0-9_-]+$/.test(key)) {
      throw new ConfigParseError(
        `linha ${lineNumber}: nome de chave inválido (use letras, números, "_" ou "-").`,
      );
    }
    const rawValue = line.slice(eq + 1).trim();
    current[key] = parseScalar(rawValue, lineNumber);
  }
  return doc;
}

/// Extrai a config do feed do documento já parseado. Sem `[feed]` ou sem
/// `calls_max` inteiro → null (config ausente = status null no feed, honesto).
export function feedConfigFromDoc(doc: TomlDocument): FeedConfig | null {
  const section = doc.feed;
  if (!section) return null;
  const callsMax = section.calls_max;
  if (typeof callsMax !== "number" || !Number.isInteger(callsMax) || callsMax < 0) {
    return null;
  }
  const modelValue = section.model;
  const model =
    typeof modelValue === "string" && modelValue.length > 0 ? modelValue : null;
  const topicsValue = section.topics;
  const topics =
    typeof topicsValue === "string"
      ? topicsValue
          .split(",")
          .map((topic) => topic.trim())
          .filter((topic) => topic.length > 0)
      : [];
  return { calls_max: callsMax, model, topics };
}

/// Parser puro de config do feed a partir do texto TOML.
export function parseFeedConfig(source: string): FeedConfig | null {
  return feedConfigFromDoc(parseToml(source));
}

/// Lê `.kira/config.toml` do stateDir. Arquivo ausente → null; arquivo presente
/// e malformado → ConfigParseError (quem chama decide degradar ou propagar).
export function loadFeedConfig(stateDir: string): FeedConfig | null {
  const configPath = join(stateDir, "config.toml");
  let source: string;
  try {
    source = readFileSync(configPath, "utf8");
  } catch (cause) {
    if ((cause as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw cause;
  }
  return parseFeedConfig(source);
}
