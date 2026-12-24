/// feed/reflect.ts — reflexão da rodada: monta a entrada da reflexão (escopo da
/// rotina + tópicos + candidatos da pesquisa), chama o LlmProvider (ACL em
/// server/src/llm/) e NORMALIZA a saída. A saída do LLM não é confiável:
/// fora de 3–5 posts ou com campo vazio = erro tagado (nunca publica lixo).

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

/// Valida o contrato de saída (3–5 posts, url/title/summary não vazios).
export function normalizeReflection(raw: unknown): ReflectionPost[] {
  if (!Array.isArray(raw)) {
    throw new ReflectionError(
      "a reflexão devolveu algo que não é lista de posts.",
      INVALID_OUTPUT_REMEDIATION,
    );
  }
  if (raw.length < 3 || raw.length > 5) {
    throw new ReflectionError(
      `a reflexão devolveu ${raw.length} posts; o contrato pede de 3 a 5.`,
      INVALID_OUTPUT_REMEDIATION,
    );
  }

  const posts: ReflectionPost[] = [];
  for (const entry of raw) {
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
    posts.push({ url, title, summary });
  }
  return posts;
}

/// Escopo da rotina + candidatos da pesquisa entram no input da reflexão; a
/// chamada ao provider mora atrás da ACL (server/src/llm/).
export async function runReflection(
  llm: LlmProvider,
  input: {
    scope: string;
    topics: string[];
    candidates: LlmCandidate[];
  },
): Promise<ReflectionPost[]> {
  // LLM porque: curar 3–5 posts com julgamento semântico a partir dos
  // candidatos e do escopo da rotina é o passo que regra determinística não cobre.
  const raw = await llm.reflect({
    scope: input.scope,
    topics: input.topics,
    candidates: input.candidates,
  });
  return normalizeReflection(raw);
}
