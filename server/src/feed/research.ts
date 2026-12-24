/// feed/research.ts — pesquisa web da rodada (Oxylabs, ADR-0012 §4).
/// KIRA_OXYLABS_KEY é lida SÓ aqui (única env que research lê). Erros tagados
/// com causa + remediation (chave ausente, HTTP, timeout); nunca valor inventado.
/// endpoint/shape verificados nos docs (23/12/2026); campo location: doc contraditória — dívida registrada (mvp-v3 §7)
/// — a resposta traz results[] com { title, url, outline, metadata.position }.

export type ResearchHit = { url: string; title: string };

export type ResearchProvider = {
  search(topic: string, limit: number): Promise<ResearchHit[]>;
};

export class ResearchError extends Error {
  remediation: string;

  constructor(message: string, remediation: string) {
    super(message);
    this.name = "ResearchError";
    this.remediation = remediation;
  }
}

const OXYLABS_ENDPOINT = "https://webapi.oxylabs.io/v1/search";
const OXYLABS_TIMEOUT_MS = 30_000;
const OXYLABS_MISSING_KEY_REMEDIATION =
  "sete KIRA_OXYLABS_KEY no server/.env (o dono define a chave; nunca commite o valor).";

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/// Shape documentado (docs Oxylabs Web API Search): `results[]` com `title`,
/// `url`, `outline` e `metadata.position`. NÃO assume o shape legado
/// content/results/organic. `title` ausente → usa a própria url.
function extractHits(payload: unknown): ResearchHit[] {
  const root = asRecord(payload);
  const results = Array.isArray(root?.results) ? root.results : [];

  const hits: ResearchHit[] = [];
  for (const entry of results) {
    const item = asRecord(entry);
    const url = typeof item?.url === "string" ? item.url.trim() : "";
    if (!url) continue;
    const title =
      typeof item?.title === "string" && item.title.trim()
        ? item.title.trim()
        : url;
    hits.push({ url, title });
  }
  return hits;
}

/// Provider real da pesquisa (Oxylabs). A chave mora em process.env.KIRA_OXYLABS_KEY
/// e é lida no momento da chamada — nenhum outro módulo lê essa env.
export class OxylabsProvider implements ResearchProvider {
  async search(topic: string, limit: number): Promise<ResearchHit[]> {
    const apiKey = (process.env.KIRA_OXYLABS_KEY ?? "").trim();
    if (!apiKey) {
      throw new ResearchError(
        "KIRA_OXYLABS_KEY ausente no ambiente do server.",
        OXYLABS_MISSING_KEY_REMEDIATION,
      );
    }

    let response: Response;
    try {
      response = await fetch(OXYLABS_ENDPOINT, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ query: topic }),
        signal: AbortSignal.timeout(OXYLABS_TIMEOUT_MS),
      });
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      throw new ResearchError(
        `falha de rede/timeout ao chamar a Oxylabs: ${reason}.`,
        "verifique a conectividade do server e KIRA_OXYLABS_KEY; o retake acontece quando o lease vencer.",
      );
    }

    if (!response.ok) {
      const bodyText = await response.text().catch(() => "");
      throw new ResearchError(
        `Oxylabs respondeu HTTP ${response.status}${bodyText ? `: ${bodyText.slice(0, 200)}` : ""}.`,
        "confira KIRA_OXYLABS_KEY e a cota da Oxylabs; tente de novo após o lease.",
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      throw new ResearchError(
        `resposta da Oxylabs não é JSON válido: ${reason}.`,
        "verifique a versão/contrato da API da Oxylabs.",
      );
    }

    return extractHits(payload).slice(0, limit);
  }
}

/// Provider fake para testes herméticos: resultados fixos, contador de buscas e
/// injeção de erro. NUNCA toca rede nem credencial.
export class FakeResearchProvider implements ResearchProvider {
  results: ResearchHit[];
  error: Error | null;
  searches = 0;
  topics: string[] = [];

  constructor(
    resultsOrOptions:
      | ResearchHit[]
      | { results?: ResearchHit[]; error?: Error } = {},
  ) {
    if (Array.isArray(resultsOrOptions)) {
      this.results = resultsOrOptions;
      this.error = null;
    } else {
      this.results = resultsOrOptions.results ?? [
        { url: "https://example.test/research-1", title: "Pesquisa 1" },
        { url: "https://example.test/research-2", title: "Pesquisa 2" },
      ];
      this.error = resultsOrOptions.error ?? null;
    }
  }

  async search(topic: string, limit: number): Promise<ResearchHit[]> {
    this.searches += 1;
    this.topics.push(topic);
    if (this.error) throw this.error;
    return this.results.slice(0, limit).map((hit) => ({ ...hit }));
  }
}
