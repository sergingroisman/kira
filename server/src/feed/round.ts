/// feed/round.ts — motor da rodada (F2b, ADR-0012): teto → claim com lease →
/// pesquisa (1 busca por tópico) → reflexão (1 chamada Go Plus) → case/posts →
/// eventos na trilha. 1 rodada = 1 case; posts = feed_entries kind 'source'.
/// Ordem e contadores são determinísticos (relógio injetado, providers fake
/// nos testes). Falha em qualquer etapa = round 'failed' + evento acionável +
/// stderr, com retake possível após o lease (ou regeneração manual).

import type { Database } from "bun:sqlite";
import {
  ConfigParseError,
  loadFeedConfig,
  type FeedConfig,
} from "../config";
import {
  getCallsUsed,
  incrementCallsUsed,
  LlmError,
  utcDay,
  type LlmCandidate,
  type LlmProvider,
} from "../llm";
import {
  appendEvent,
  createCase,
  createFeedEntry,
  getCase,
  nextGeneration,
  relativeTime,
  type Source,
} from "../store/cases";
import {
  claimRound,
  finishRound,
  getRoundById,
  getRoundForDay,
  incrementRoundLlmCalls,
  setRoundCase,
  type RoundTrigger,
} from "../store/rounds";
import {
  isValidTimezone,
  localDay,
  parseScheduleExpr,
  type RoundRow,
  type Schedule,
} from "../store/schedule";
import type { ResearchProvider } from "./research";
import { normalizeReflection, runReflection } from "./reflect";

export type RoundDeps = {
  llm: LlmProvider;
  research: ResearchProvider;
  stateDir: string;
  /** relógio injetável para os timestamps da TRILHA (um por etapa); ausente =
   * `now` da rodada (testes com relógio fixo continuam determinísticos). */
  now?: () => Date;
};

export type RoundPost = {
  id: string;
  kind: "source";
  title: string;
  detail: string;
  time: string;
  state: "ok";
  awaiting_since: null;
  sources: Source[];
};

export type RoundResult =
  | {
      ok: true;
      round: RoundRow;
      caseId: number;
      posts: RoundPost[];
    }
  | {
      ok: false;
      reason:
        | "overlap"
        | "config_missing"
        | "cap_reached"
        | "failed"
        | "invalid_schedule";
      error: string;
      remediation: string;
      round?: RoundRow;
      caseId?: number;
    };

const RESEARCH_LIMIT_PER_TOPIC = 5;

function leaseRemainingSeconds(row: RoundRow, now: Date): number {
  if (!row.lease_until) return 0;
  const until = new Date(row.lease_until).getTime();
  if (Number.isNaN(until)) return 0;
  return Math.max(1, Math.ceil((until - now.getTime()) / 1000));
}

function overlapFailure(row: RoundRow, now: Date): RoundResult {
  const seconds = leaseRemainingSeconds(row, now);
  return {
    ok: false,
    reason: "overlap",
    error: `rodada ${row.id} da rotina ${row.schedule_id} já está em execução (dia ${row.day}).`,
    remediation: `aguarde o lease vencer (~${seconds} s) antes de rodar de novo.`,
    round: row,
  };
}

function describeError(cause: unknown): { message: string; remediation: string } {
  const message =
    cause instanceof Error ? cause.message : String(cause ?? "erro desconhecido");
  const possible = (cause as { remediation?: unknown } | null)?.remediation;
  const remediation =
    typeof possible === "string" && possible.length > 0
      ? possible
      : "verifique o log do server (stderr) e tente de novo; o lease libera o retake.";
  return { message, remediation };
}

/// Resolve o case da rodada: reusa o case do dia quando a rodada já tem
/// vínculo (regeneração/retake) ou cria 1 case novo na primeira claim do dia.
function ensureRoundCase(
  db: Database,
  round: RoundRow,
  schedule: Schedule,
  now: Date,
): number {
  if (round.case_id !== null) {
    const existing = getCase(db, round.case_id);
    if (existing) return existing.id;
  }
  const generation = nextGeneration(db);
  const text = `rodada de ${schedule.name} (${schedule.schedule_expr}, ${schedule.timezone})`;
  const caseId = createCase(db, {
    text,
    generation,
    state: "ok",
    now: now.toISOString(),
  });
  setRoundCase(db, round.id, caseId);
  return caseId;
}

export async function runRound(
  deps: RoundDeps,
  db: Database,
  schedule: Schedule,
  trigger: RoundTrigger,
  now: Date,
): Promise<RoundResult> {
  // (a) config e teto — antes de qualquer rede/LLM.
  let feedConfig: FeedConfig | null;
  try {
    feedConfig = loadFeedConfig(deps.stateDir);
  } catch (cause) {
    if (cause instanceof ConfigParseError) {
      return {
        ok: false,
        reason: "config_missing",
        error: `config do feed inválida: ${cause.message}`,
        remediation: cause.remediation,
      };
    }
    const { message, remediation } = describeError(cause);
    return {
      ok: false,
      reason: "config_missing",
      error: `config do feed ausente ou ilegível: ${message}`,
      remediation,
    };
  }
  if (!feedConfig) {
    return {
      ok: false,
      reason: "config_missing",
      error:
        "config do feed ausente — .kira/config.toml precisa de [feed] com calls_max inteiro.",
      remediation:
        'crie/edite .kira/config.toml com "[feed]", calls_max = 50 e topics = "rust, bun".',
    };
  }

  if (
    !parseScheduleExpr(schedule.schedule_expr).ok ||
    !isValidTimezone(schedule.timezone)
  ) {
    return {
      ok: false,
      reason: "invalid_schedule",
      error: `rotina ${schedule.id} tem expressão ou timezone inválidos.`,
      remediation:
        'edite a rotina via PATCH /api/schedule/:id com "todo dia HH:MM" e fuso IANA válido.',
    };
  }

  const day = localDay(now, schedule.timezone);
  const utcDate = utcDay(now);
  const nowIso = now.toISOString();
  // Cada evento da trilha lê o relógio na hora da etapa (runtime = horas reais
  // por passo; testes injetam relógio fixo via deps.now).
  const eventAt = (): string => (deps.now ? deps.now() : now).toISOString();
  // Estado pré-claim do dia: a regeneração que falha restaura o que já estava
  // publicado (não sobrescreve rodada boa com failed/0).
  const previousRound = getRoundForDay(db, schedule.id, day);

  const used = getCallsUsed(db, utcDate);
  if (used >= feedConfig.calls_max) {
    const capError = `teto de chamadas LLM atingido (${used}/${feedConfig.calls_max} em ${utcDate}).`;
    const capRemediation =
      "aumente [feed].calls_max no .kira/config.toml ou aguarde o dia UTC virar; nenhuma chamada LLM foi feita.";
    // Já existe rodada no dia (ex.: succeeded/5): NÃO toca nela — devolve
    // cap_reached com a rodada existente intacta (nada de skipped por cima).
    if (previousRound) {
      return {
        ok: false,
        reason: "cap_reached",
        error: capError,
        remediation: capRemediation,
        round: previousRound,
      };
    }
    const skippedClaim = claimRound(
      db,
      schedule.id,
      day,
      schedule.dedup_key,
      trigger,
      now,
    );
    if (!skippedClaim.claimed) return overlapFailure(skippedClaim.row, now);
    const caseId = ensureRoundCase(db, skippedClaim.row, schedule, now);
    appendEvent(db, caseId, "teto de chamadas LLM atingido", eventAt());
    finishRound(db, skippedClaim.row.id, "skipped", 0, 0, caseId, now);
    const round = getRoundById(db, skippedClaim.row.id) ?? skippedClaim.row;
    return {
      ok: false,
      reason: "cap_reached",
      error: capError,
      remediation: capRemediation,
      round,
      caseId,
    };
  }

  // (b) claim com lease ANTES da rede — overlap bloqueia; lease vencido retoma.
  const claim = claimRound(
    db,
    schedule.id,
    day,
    schedule.dedup_key,
    trigger,
    now,
  );
  if (!claim.claimed) return overlapFailure(claim.row, now);

  const caseId = ensureRoundCase(db, claim.row, schedule, now);
  let researchCount = 0;
  // Custo separado de publicação: conta a chamada HTTP 2xx cobrada do Go Plus
  // (retorno OU LlmError charged=true) mesmo se a normalização rejeitar posts.
  const recordLlmCall = (): void => {
    incrementCallsUsed(db, now);
    incrementRoundLlmCalls(db, claim.row.id);
  };

  try {
    // (c) pesquisa: 1 busca por tópico do [feed].topics (sequential/determinístico).
    const candidates: LlmCandidate[] = [];
    for (const topic of feedConfig.topics) {
      const hits = await deps.research.search(topic, RESEARCH_LIMIT_PER_TOPIC);
      researchCount += hits.length;
      for (const hit of hits) {
        candidates.push({ url: hit.url, title: hit.title });
      }
    }
    appendEvent(
      db,
      caseId,
      `pesquisa ok: ${researchCount} resultados (Oxylabs)`,
      eventAt(),
    );

    // (d) reflexão: 1 chamada Go Plus. O provider (ACL) devolve o content CRU;
    // o custo conta assim que ele volta 2xx (retorno ou LlmError charged=true),
    // ANTES da normalização — a chamada é cobrada mesmo se a saída for rejeitada.
    let rawReflection: string;
    try {
      const reflection = await runReflection(deps.llm, {
        scope: schedule.scope,
        topics: feedConfig.topics,
        candidates,
      });
      recordLlmCall();
      rawReflection = reflection.raw;
    } catch (cause) {
      if (cause instanceof LlmError && cause.charged) recordLlmCall();
      throw cause;
    }
    const posts = normalizeReflection(rawReflection, candidates);
    appendEvent(
      db,
      caseId,
      `reflexão ok: ${posts.length} posts (Go Plus)`,
      eventAt(),
    );

    // (f)-(h) publicação ATÔMICA: DELETE dos posts anteriores + INSERTs dos
    // novos + finishRound(succeeded) + evento final numa ÚNICA transação SQLite.
    // Se um erro/crash ocorrer no meio (depois do DELETE, antes de todos os
    // INSERTs), o rollback automático restaura os posts antigos e o catch decide
    // restaurar a rodada (ou marcar failed) — nunca deixa N posts parciais com
    // round succeeded/contadores dessincronizados. Os helpers (createFeedEntry,
    // finishRound, appendEvent) usam o mesmo db e participam da transação.
    const publish = db.transaction((): RoundPost[] => {
      db.query("DELETE FROM feed_entries WHERE case_id = ?").run(caseId);
      const time = relativeTime(nowIso, now);
      const inserted: RoundPost[] = [];
      for (let index = 0; index < posts.length; index++) {
        const post = posts[index]!;
        const id = `post-${caseId}-${index + 1}`;
        const detail = post.summary.replace(/\s+/g, " ").trim();
        const sources: Source[] = [
          { url: post.url, title: post.title, og_image: null },
        ];
        createFeedEntry(db, {
          id,
          caseId,
          kind: "source",
          title: post.title,
          detail,
          time,
          state: "ok",
          awaitingSince: null,
          sources,
          body: null,
        });
        inserted.push({
          id,
          kind: "source",
          title: post.title,
          detail,
          time,
          state: "ok",
          awaiting_since: null,
          sources,
        });
      }

      finishRound(
        db,
        claim.row.id,
        "succeeded",
        inserted.length,
        researchCount,
        caseId,
        now,
      );
      appendEvent(
        db,
        caseId,
        `rodada concluída (gatilho: ${trigger})`,
        eventAt(),
      );
      return inserted;
    });
    const inserted = publish();
    const round = getRoundById(db, claim.row.id) ?? claim.row;
    return { ok: true, round, caseId, posts: inserted };
  } catch (cause) {
    const { message, remediation } = describeError(cause);
    // Regeneração que falha NÃO pode zerar rodada boa publicada: se o estado
    // pré-claim era 'succeeded' com posts ainda no feed (o DELETE só roda no
    // sucesso), restaura status/counters prévios e registra 'regeneração falhou'.
    const previousPublished =
      previousRound !== null &&
      previousRound.status === "succeeded" &&
      (previousRound.posts_count ?? 0) > 0;
    let survivingEntries = 0;
    if (previousPublished) {
      const row = db
        .query("SELECT COUNT(*) AS n FROM feed_entries WHERE case_id = ?")
        .get(caseId) as { n: number };
      survivingEntries = row.n;
    }

    console.error(`kira: rodada ${claim.row.id} falhou — ${message} ${remediation}`);
    if (previousPublished && survivingEntries > 0) {
      appendEvent(db, caseId, `regeneração falhou: ${message}`, eventAt());
      finishRound(
        db,
        claim.row.id,
        "succeeded",
        previousRound.posts_count,
        previousRound.research_count,
        caseId,
        now,
      );
      const round = getRoundById(db, claim.row.id) ?? claim.row;
      return {
        ok: false,
        reason: "failed",
        error: message,
        remediation,
        round,
        caseId,
      };
    }

    appendEvent(
      db,
      caseId,
      `rodada falhou: ${message} — ${remediation}`,
      eventAt(),
    );
    finishRound(db, claim.row.id, "failed", 0, researchCount, caseId, now);
    const round = getRoundById(db, claim.row.id) ?? claim.row;
    return {
      ok: false,
      reason: "failed",
      error: message,
      remediation,
      round,
      caseId,
    };
  }
}
