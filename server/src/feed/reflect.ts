/// feed/reflect.ts — reflexão da rodada: monta a entrada da reflexão (escopo da
/// rotina + tópicos + candidatos da pesquisa), chama o LlmProvider (ACL em
/// server/src/llm/) e devolve o content CRU. A NORMALIZAÇÃO roda no caller
/// (round.ts) DEPOIS do provider devolver 2xx — o custo é contado no round.ts
/// assim que o provider devolve 2xx (retorno ou LlmError charged=true), mesmo
/// que a normalização rejeite os posts. Saída do LLM não é confiável: 3–5
/// posts, campos não vazios e URL EXATA de um candidato da pesquisa.

import type {
  LlmCandidate,
  LlmProvider,
  LlmReflectionPost,
} from "../llm";

export type ReflectionPost = LlmReflectionPost;

export class ReflectionError extends Error {
  remediation: string;

  constructor(message: string, remediation: string) {
    super(message);
    this.name = "ReflectionError";
    this.remediation = remediation;
  }
}

const INVALID_OUTPUT_REMEDIATION =
  "a saída do LLM não é confiável: verifique o prompt/modelo do Go Plus e rode de novo após o lease.";

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/// Content cru do LLM pode vir com cerca ```json; extrai o array JSON.
function parseRawArray(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== "string") {
    throw new ReflectionError(
      "a reflexão devolveu algo que não é lista de posts.",
      INVALID_OUTPUT_REMEDIATION,
    );
  }
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  const start = trimmed.indexOf("[");
  const end = trimmed.lastIndexOf("]");
  if (start === -1 || end === -1 || end < start) {
    throw new ReflectionError(
      "a reflexão devolveu content sem array JSON de posts.",
      INVALID_OUTPUT_REMEDIATION,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed.slice(start, end + 1));
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    throw new ReflectionError(
      `a reflexão devolveu JSON inválido: ${reason}.`,
      INVALID_OUTPUT_REMEDIATION,
    );
  }
  if (!Array.isArray(parsed)) {
    throw new ReflectionError(
      "a reflexão devolveu algo que não é lista de posts.",
      INVALID_OUTPUT_REMEDIATION,
    );
  }
  return parsed;
}

/// Valida o contrato de saída: 3–5 posts, url/title/summary não vazios e URL
/// que VEIO da pesquisa (comparação exata com input.candidates).
export function normalizeReflection(
  raw: unknown,
  candidates: LlmCandidate[],
): ReflectionPost[] {
  const list = parseRawArray(raw);
  if (list.length < 3 || list.length > 5) {
    throw new ReflectionError(
      `a reflexão devolveu ${list.length} posts; o contrato pede de 3 a 5.`,
      INVALID_OUTPUT_REMEDIATION,
    );
  }

  const allowedUrls = new Set(candidates.map((candidate) => candidate.url));
  const posts: ReflectionPost[] = [];
  for (const entry of list) {
    const item = asRecord(entry);
    const url = typeof item?.url === "string" ? item.url.trim() : "";
    const title = typeof item?.title === "string" ? item.title.trim() : "";
    const summary = typeof item?.summary === "string" ? item.summary.trim() : "";
    if (!url || !title || !summary) {
      throw new ReflectionError(
        "a reflexão devolveu post sem url/title/summary válidos.",
        INVALID_OUTPUT_REMEDIATION,
      );
    }
    if (!allowedUrls.has(url)) {
      throw new ReflectionError(
        `a reflexão citou URL fora dos candidatos da pesquisa: ${url}.`,
        "a saída do LLM não é confiável: use apenas URLs dos candidatos; verifique o prompt/modelo do Go Plus e rode de novo após o lease.",
      );
    }
    posts.push({ url, title, summary });
  }
  return posts;
}

/// Chama o provider (ACL) e devolve o content CRU. A normalização roda no
/// caller (round.ts) para o custo ser contado antes de validar os posts.
export async function runReflection(
  llm: LlmProvider,
  input: {
    scope: string;
    topics: string[];
    candidates: LlmCandidate[];
  },
): Promise<{ raw: string }> {
  // LLM porque: curar 3–5 posts com julgamento semântico a partir dos
  // candidatos e do escopo da rotina é o passo que regra determinística não cobre.
  const raw = await llm.reflect({
    scope: input.scope,
    topics: input.topics,
    candidates: input.candidates,
  });
  return { raw };
}
