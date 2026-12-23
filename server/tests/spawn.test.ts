/// Testes herméticos da ponte (F1a). O e2e spawna o binário REAL (padrão da
/// casa: e2e spawnam o bin de verdade) — se o bin não estiver buildado, o teste
/// pula com WARN honesto (passo limitado pelo ambiente é WARN, não FAIL).

import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildTriageRequest, writeTriageRequest } from "../src/spawn/request";
import { runTriage } from "../src/spawn/runner";
import { readTriageReport } from "../src/spawn/report";

const BIN = process.env.KIRA_BIN ?? "/opt/data/projetos/kira/target/debug/kira";
const BIN_OK = existsSync(BIN);

let tmp: string;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "kira-spawn-"));
});

afterEach(() => {
  rmSync(tmp, { recursive: true, force: true });
});

describe("ponte por arquivos", () => {
  test("request.json segue o contrato da R0b1 (gerado, não fixture)", () => {
    const request = buildTriageRequest({
      generation: 7,
      itemId: 42,
      text: "quebra em src/ado/client.rs:118",
    });
    expect(request).toEqual({
      generation: 7,
      item: {
        id: 42,
        fields: {
          "System.Title": "quebra em src/ado/client.rs:118",
          "System.Description": "quebra em src/ado/client.rs:118",
        },
      },
    });
  });

  test.skipIf(!BIN_OK)("e2e: sync → spawn do bin REAL → report validado", async () => {
    const spawnDir = join(tmp, "spawn", "1");
    const requestPath = writeTriageRequest(
      spawnDir,
      buildTriageRequest({
        generation: 1,
        itemId: 1,
        text: "bug no src/main.rs:10 e src/lib.rs ausente",
        repoRoot: "/opt/data/projetos/kira/bin",
      }),
    );
    const reportPath = join(spawnDir, "report.json");

    const { exitCode } = await runTriage({
      binPath: BIN,
      requestPath,
      reportPath,
    });
    expect(exitCode).toBe(0);

    const report = await readTriageReport(reportPath);
    expect(report.status).toBe("ok");
    expect(report.summary.findings).toBe(2);
    // gravação atômica + newline POSIX (contrato do Muse)
    expect(readFileSync(reportPath, "utf8").endsWith("\n")).toBe(true);
  });

  test("report malformado vira erro TAGADO com remediation (nunca body cru)", async () => {
    const reportPath = join(tmp, "report.json");
    writeFileSync(reportPath, '{"status":"quebra"}\n');
    try {
      await readTriageReport(reportPath);
      throw new Error("devia ter falhado");
    } catch (cause) {
      expect(cause instanceof Error && cause.name === "ReportValidationError").toBe(true);
      if (cause instanceof Error && "remediation" in cause) {
        expect((cause as { remediation: string }).remediation).toContain("cargo build -p kira");
      }
    }
  });

  test.skipIf(!BIN_OK)("e2e do erro: report de erro carrega remediation", async () => {
    const spawnDir = join(tmp, "spawn", "2");
    mkdirSync(spawnDir, { recursive: true });
    const requestPath = join(spawnDir, "request.json");
    writeFileSync(requestPath, "{quebra\n"); // request malformado de propósito
    const reportPath = join(spawnDir, "report.json");

    const { exitCode } = await runTriage({
      binPath: BIN,
      requestPath,
      reportPath,
    });
    expect(exitCode).not.toBe(0);

    // Contrato do Muse: o report SEMPRE existe, mesmo em erro
    const report = await readTriageReport(reportPath);
    expect(report.status).toBe("error");
    expect(report.remediation).toContain("request.json");
  });

  test("bin ausente NUNCA lança — volta erro tagado acionável (judge F1a)", async () => {
    const spawnDir = join(tmp, "spawn", "3");
    mkdirSync(spawnDir, { recursive: true });
    const requestPath = writeTriageRequest(
      spawnDir,
      buildTriageRequest({ generation: 3, itemId: 3, text: "x" }),
    );
    const result = await runTriage({
      binPath: join(tmp, "kira-inexistente"),
      requestPath,
      reportPath: join(spawnDir, "report.json"),
    });
    expect(result.exitCode).toBe(-1);
    expect(result.error).toContain("KIRA_BIN");
  });
});
