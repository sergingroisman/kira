/// routes/schedule.ts — CRUD API-first de rotinas (ADR-0003 §Decisão 5, F2a):
/// POST/GET /api/schedule e PATCH /api/schedule/:id; F2b acrescenta
/// POST /api/schedule/:id/run ("rodar agora", síncrono — ADR-0012 §7). Sem UI
/// (tela Rotinas é fatia futura).

import { Hono } from "hono";
import type { ServerContext } from "./diagnostics";
import {
  createSchedule,
  getSchedule,
  isValidTimezone,
  listSchedules,
  parseScheduleExpr,
  updateSchedule,
  type SchedulePatch,
} from "../store/schedule";
import { runRound } from "../feed/round";
import { GoPlusProvider } from "../llm";
import { OxylabsProvider } from "../feed/research";

const TIMEZONE_REMEDIATION =
  'use um fuso IANA válido, ex.: "America/Sao_Paulo" ou "UTC".';

export const scheduleRoutes = (ctx: ServerContext) => {
  const app = new Hono();

  app.get("/api/schedule", (c) => {
    return c.json({ schedules: listSchedules(ctx.db) });
  });

  app.post("/api/schedule", async (c) => {
    let body: Record<string, unknown>;
    try {
      const parsed = await c.req.json();
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        throw new Error("corpo não é objeto");
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return c.json(
        {
          error: "corpo precisa ser JSON com { name, schedule_expr, scope, timezone }.",
          remediation:
            'envie um objeto JSON, ex.: {"name":"resumo diário","schedule_expr":"todo dia 07:00","scope":"revisar pendências","timezone":"America/Sao_Paulo"}.',
        },
        400,
      );
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      return c.json(
        {
          error: 'o campo "name" é obrigatório.',
          remediation: 'envie "name" como texto não vazio, ex.: "resumo diário".',
        },
        400,
      );
    }

    const scope = typeof body.scope === "string" ? body.scope.trim() : "";
    if (!scope) {
      return c.json(
        {
          error: 'o campo "scope" é obrigatório — é o escopo/prompt da rodada.',
          remediation:
            'descreva o que a rodada deve fazer em "scope", ex.: "revisar pendências do repo".',
        },
        400,
      );
    }

    const scheduleExpr =
      typeof body.schedule_expr === "string" ? body.schedule_expr.trim() : "";
    if (!scheduleExpr) {
      return c.json(
        {
          error: 'o campo "schedule_expr" é obrigatório.',
          remediation:
            'use o formato "todo dia HH:MM" em 24h, ex.: "todo dia 07:00".',
        },
        400,
      );
    }
    const parsedExpr = parseScheduleExpr(scheduleExpr);
    if (!parsedExpr.ok) {
      return c.json({ error: parsedExpr.error, remediation: parsedExpr.remediation }, 400);
    }

    const timezone = typeof body.timezone === "string" ? body.timezone.trim() : "";
    if (!timezone) {
      return c.json(
        {
          error: 'o campo "timezone" é obrigatório — rodada sem fuso é bug silencioso.',
          remediation: TIMEZONE_REMEDIATION,
        },
        400,
      );
    }
    if (!isValidTimezone(timezone)) {
      return c.json(
        {
          error: `timezone não reconhecido como fuso IANA: "${timezone}".`,
          remediation: TIMEZONE_REMEDIATION,
        },
        400,
      );
    }

    if (body.enabled !== undefined && typeof body.enabled !== "boolean") {
      return c.json(
        {
          error: 'o campo "enabled" precisa ser booleano (true/false).',
          remediation: 'omita "enabled" (nasce habilitada) ou envie true/false.',
        },
        400,
      );
    }

    const now = ctx.now ? ctx.now() : new Date();
    const schedule = createSchedule(
      ctx.db,
      {
        name,
        schedule_expr: scheduleExpr,
        scope,
        timezone,
        enabled: body.enabled as boolean | undefined,
      },
      now,
    );
    return c.json(schedule, 201);
  });

  app.patch("/api/schedule/:id", async (c) => {
    const rawId = c.req.param("id");
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      return c.json(notFound(rawId), 404);
    }
    if (!getSchedule(ctx.db, id)) {
      return c.json(notFound(rawId), 404);
    }

    let body: Record<string, unknown>;
    try {
      const parsed = await c.req.json();
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        throw new Error("corpo não é objeto");
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return c.json(
        {
          error: "corpo precisa ser JSON com os campos a alterar.",
          remediation:
            'envie um objeto JSON com algum de { name, schedule_expr, scope, timezone, enabled }, ex.: {"enabled":false}.',
        },
        400,
      );
    }

    const patch: SchedulePatch = {};

    if (body.name !== undefined) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) {
        return c.json(
          {
            error: '"name" precisa ser texto não vazio.',
            remediation: 'envie "name" com o novo nome da rotina.',
          },
          400,
        );
      }
      patch.name = name;
    }

    if (body.scope !== undefined) {
      const scope = typeof body.scope === "string" ? body.scope.trim() : "";
      if (!scope) {
        return c.json(
          {
            error: '"scope" precisa ser texto não vazio.',
            remediation: 'envie "scope" com o escopo/prompt da rodada.',
          },
          400,
        );
      }
      patch.scope = scope;
    }

    if (body.schedule_expr !== undefined) {
      const scheduleExpr =
        typeof body.schedule_expr === "string" ? body.schedule_expr.trim() : "";
      if (!scheduleExpr) {
        return c.json(
          {
            error: '"schedule_expr" precisa ser texto não vazio.',
            remediation:
              'use o formato "todo dia HH:MM" em 24h, ex.: "todo dia 07:00".',
          },
          400,
        );
      }
      const parsedExpr = parseScheduleExpr(scheduleExpr);
      if (!parsedExpr.ok) {
        return c.json(
          { error: parsedExpr.error, remediation: parsedExpr.remediation },
          400,
        );
      }
      patch.schedule_expr = scheduleExpr;
    }

    if (body.timezone !== undefined) {
      const timezone = typeof body.timezone === "string" ? body.timezone.trim() : "";
      if (!timezone) {
        return c.json(
          {
            error: '"timezone" precisa ser texto não vazio.',
            remediation: TIMEZONE_REMEDIATION,
          },
          400,
        );
      }
      if (!isValidTimezone(timezone)) {
        return c.json(
          {
            error: `timezone não reconhecido como fuso IANA: "${timezone}".`,
            remediation: TIMEZONE_REMEDIATION,
          },
          400,
        );
      }
      patch.timezone = timezone;
    }

    if (body.enabled !== undefined) {
      if (typeof body.enabled !== "boolean") {
        return c.json(
          {
            error: '"enabled" precisa ser booleano (true/false).',
            remediation: 'envie {"enabled":true} ou {"enabled":false}.',
          },
          400,
        );
      }
      patch.enabled = body.enabled;
    }

    const updated = updateSchedule(ctx.db, id, patch);
    if (!updated) {
      return c.json(notFound(rawId), 404);
    }
    return c.json(updated, 200);
  });

  // "rodar agora" (ADR-0012 §7): SÍNCRONO — devolve a rodada pronta/falhada.
  app.post("/api/schedule/:id/run", async (c) => {
    const rawId = c.req.param("id");
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      return c.json(notFound(rawId), 404);
    }
    const schedule = getSchedule(ctx.db, id);
    if (!schedule) {
      return c.json(notFound(rawId), 404);
    }

    const now = ctx.now ? ctx.now() : new Date();
    const result = await runRound(
      {
        llm: ctx.llm ?? new GoPlusProvider(),
        research: ctx.research ?? new OxylabsProvider(),
        stateDir: ctx.stateDir,
      },
      ctx.db,
      schedule,
      "manual",
      now,
    );

    if (result.ok) {
      return c.json({ round: result.round, posts: result.posts }, 200);
    }

    if (result.reason === "overlap") {
      return c.json(
        {
          error: result.error,
          remediation: result.remediation,
          round: result.round,
        },
        409,
      );
    }
    if (result.reason === "failed") {
      return c.json(
        {
          error: result.error,
          remediation: result.remediation,
          round: result.round,
        },
        502,
      );
    }
    // config_missing / cap_reached / invalid_schedule: 400 com causa acionável.
    return c.json(
      {
        error: result.error,
        remediation: result.remediation,
        ...(result.round ? { round: result.round } : {}),
      },
      400,
    );
  });

  return app;
};

function notFound(rawId: string) {
  return {
    error: `rotina ${rawId} não existe.`,
    remediation:
      "confira o id em GET /api/schedule — a lista traz as rotinas criadas.",
  };
}
