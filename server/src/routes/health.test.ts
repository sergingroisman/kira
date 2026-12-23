import { describe, expect, test } from "bun:test";
import { health } from "./health";

/// Contrato do /api/health: 200 + { status, version } — é o que o CI e o
/// healthcheck futuro consomem; quebrou aqui, o server não está de pé.
describe("GET /api/health", () => {
  test("responde 200 com status e versão", async () => {
    const res = await health.request("/api/health");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(typeof body.version).toBe("string");
  });
});
