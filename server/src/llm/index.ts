/// llm/index.ts — ACL de LLM (decisão 5 do DNA / ADR-0012 §4): o ÚNICO módulo
/// do server que lê KIRA_GOPLUS_KEY. Toda chamada de modelo passa por aqui e
/// leva o comentário `// LLM porque: <motivo>` (regra do dono). Erros são
/// tagados com causa + remediation — nunca chave inventada.
/// Contadores de custo: kv `llm_calls:<YYYY-MM-DD UTC>` (soma +1) e
/// `llm_last_ok_at` (ISO do relógio injetado), no kv da migration 1.

import type { Database } from "bun:sqlite";

export type LlmCandidate = { url: string; title: string };

export type LlmReflectInput = {
  scope: string;
  topics: string[];
  candidates: LlmCandidate[];
};

export type LlmReflectionPost = {
  url: string;
  title: string;
  summary: string;
};

/// Contrato do provider de reflexão (ACL): faz a chamada HTTP e devolve o
/// CONTENT CRU do modelo (string). Extração/normalização (3–5 posts, campos,
/// URLs candidatas) fica no caller — o provider só garante o 2xx.
export type LlmProvider = {
  reflect(input: LlmReflectInput): Promise<string>;
};

/// Erro tagado do LLM. `charged` separa "chamou" de "publicou": pré-2xx
/// (rede/timeout/auth/HTTP != 2xx) = charged false; pós-2xx (body inválido,
/// sem choices, content sem array) = charged true — o provider COBROU a chamada.
export class LlmError extends Error {
  remediation: string;
  charged: boolean;

  constructor(message: string, remediation: string, charged = false) {
    super(message);
    this.name = "LlmError";
    this.remediation = remediation;
    this.charged = charged;
  }
}

/// Endpoint/modelo do Go Plus POR CONFIRMAR com o dono (docs da assinatura
/// dele) — o contrato real do chat completions deve ser validado antes de
/// rodar com credencial de verdade.
const GOPLUS_ENDPOINT = "https://api.goplus.ai/v1/chat/completions";
const GOPLUS_MODEL = "go-plus";
const GOPLUS_TIMEOUT_MS = 30_000;
const GOPLUS_MISSING_KEY_REMEDIATION =
  "sete KIRA_GOPLUS_KEY no server/.env (o dono define a chave; nunca commite o valor).";

/// Dia UTC (YYYY-MM-DD) — calls_used usa o dia UTC do server (ADR-0012 §5),
/// grão DIFERENTE do `day` local das rounds (ADR-0011); nunca misture os dois.
export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function kvGet(db: Database, key: string): string | null {
  const row = db.query("SELECT value FROM kv WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

function kvSet(db: Database, key: string, value: string): void {
  db.query(
    "INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(key, value);
}

/// Soma +1 no contador diário de chamadas LLM e grava `llm_last_ok_at`.
/// Só é chamado DEPOIS de uma chamada de provider que voltou OK (custo real).
export function incrementCallsUsed(db: Database, now: Date): void {
  const key = `llm_calls:${utcDay(now)}`;
  const current = Number(kvGet(db, key) ?? "0");
  const next = (Number.isFinite(current) ? current : 0) + 1;
  kvSet(db, key, String(next));
  kvSet(db, "llm_last_ok_at", now.toISOString());
}

export function getCallsUsed(db: Database, day: string): number {
  const value = Number(kvGet(db, `llm_calls:${day}`) ?? "0");
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function getLastOkAt(db: Database): string | null {
  return kvGet(db, "llm_last_ok_at");
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function buildReflectionMessages(input: LlmReflectInput): Array<{
  role: "system" | "user";
  content: string;
}> {
  const candidates = input.candidates
    .map((candidate, index) => `${index + 1}. ${candidate.title} — ${candidate.url}`)
    .join("\n");
  const topics = input.topics.length > 0 ? input.topics.join(", ") : "(sem tópicos)";
  return [
    {
      role: "system",
      content:
        "Você é o curador do Feed do KIRA. Responda SOMENTE com um array JSON de 3 a 5 objetos " +
        '{"url","title","summary"}, usando apenas URLs presentes nos candidatos; summary em uma linha.',
    },
    {
      role: "user",
      content: [
        `escopo da rotina: ${input.scope}`,
        `tópicos: ${topics}`,
        "candidatos da pesquisa:",
        candidates.length > 0 ? candidates : "(nenhum candidato)",
      ].join("\n"),
    },
  ];
}

/// Só roda DEPOIS de um 2xx do provider (pós-2xx = cobrado, mesmo se a
/// normalização rejeitar a saída). Ver round.ts.
function extractJsonArray(content: string): unknown[] {
  const trimmed = content.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = trimmed.indexOf("[");
  const end = trimmed.lastIndexOf("]");
  if (start === -1 || end === -1 || end < start) {
    throw new LlmError(
      "o Go Plus respondeu sem um array JSON de posts.",
      "verifique o prompt/modelo do Go Plus; a saída do LLM não é confiável e foi rejeitada.",
      true,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed.slice(start, end + 1));
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    throw new LlmError(
      `o Go Plus respondeu JSON inválido: ${reason}.`,
      "verifique o prompt/modelo do Go Plus; a saída do LLM não é confiável e foi rejeitada.",
      true,
    );
  }
  if (!Array.isArray(parsed)) {
    throw new LlmError(
      "o Go Plus respondeu um JSON que não é array de posts.",
      "verifique o prompt/modelo do Go Plus; a saída do LLM não é confiável e foi rejeitada.",
      true,
    );
  }
  return parsed;
}

/// Provider real do Go Plus (chat completions, OpenAI-compatible). A chave é
/// lida AQUI de process.env.KIRA_GOPLUS_KEY — nenhum outro módulo a toca.
export class GoPlusProvider implements LlmProvider {
  async reflect(input: LlmReflectInput): Promise<string> {
    const apiKey = (process.env.KIRA_GOPLUS_KEY ?? "").trim();
    if (!apiKey) {
      throw new LlmError(
        "KIRA_GOPLUS_KEY ausente no ambiente do server.",
        GOPLUS_MISSING_KEY_REMEDIATION,
      );
    }

    let response: Response;
    try {
      // LLM porque: reflexão/curadoria dos candidatos da pesquisa em 3–5 posts
      // exige julgamento semântico que regra determinística não cobre.
      response = await fetch(GOPLUS_ENDPOINT, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: GOPLUS_MODEL,
          messages: buildReflectionMessages(input),
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(GOPLUS_TIMEOUT_MS),
      });
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      throw new LlmError(
        `falha de rede/timeout ao chamar o Go Plus: ${reason}.`,
        "verifique a conectividade do server e KIRA_GOPLUS_KEY; a rodada pode ser retomada depois do lease.",
      );
    }

    if (!response.ok) {
      const bodyText = await response.text().catch(() => "");
      throw new LlmError(
        `Go Plus respondeu HTTP ${response.status}${bodyText ? `: ${bodyText.slice(0, 200)}` : ""}.`,
        "confira KIRA_GOPLUS_KEY, o modelo e a cota do Go Plus; tente de novo após o lease.",
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      throw new LlmError(
        `resposta do Go Plus não é JSON válido: ${reason}.`,
        "verifique a versão/contrato da API do Go Plus.",
        true,
      );
    }

    const root = asRecord(payload);
    const choices = root?.choices;
    const first = Array.isArray(choices) ? asRecord(choices[0]) : null;
    const message = asRecord(first?.message);
    const content = message?.content;
    if (typeof content !== "string") {
      throw new LlmError(
        "resposta do Go Plus sem choices[0].message.content.",
        "verifique a versão/contrato da API do Go Plus.",
        true,
      );
    }

    // Pós-2xx: garante que o content tem um array JSON (o parsed é validado
    // de verdade pela normalização no caller) e devolve o content CRU.
    extractJsonArray(content);
    return content;
  }
}

/// Provider fake para testes herméticos: resultados fixos, contador de
/// chamadas e injeção de erro. NUNCA toca rede nem credencial.
export class FakeLlmProvider implements LlmProvider {
  posts: LlmReflectionPost[];
  calls = 0;
  lastInput: LlmReflectInput | null = null;
  error: Error | null;

  constructor(
    options: { posts?: LlmReflectionPost[]; error?: Error } = {},
  ) {
    this.posts = options.posts ?? [
      { url: "https://example.test/a", title: "A", summary: "resumo a" },
      { url: "https://example.test/b", title: "B", summary: "resumo b" },
      { url: "https://example.test/c", title: "C", summary: "resumo c" },
    ];
    this.error = options.error ?? null;
  }

  async reflect(input: LlmReflectInput): Promise<string> {
    this.calls += 1;
    this.lastInput = input;
    if (this.error) throw this.error;
    // Devolve o content CRU (string JSON) — o caller normaliza depois.
    return JSON.stringify(this.posts);
  }
}
