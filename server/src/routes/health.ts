import { Hono } from "hono";
import { VERSION } from "../version";

/// /api/health — liveness + versão (DoD da F0; o healthcheck do compose futuro
/// e o CI apontam para cá). Formato de produto: o front mostra "online · versão".
export const health = new Hono().get("/api/health", (c) =>
  c.json({ status: "ok", version: VERSION }),
);
