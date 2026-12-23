/// spawn/runner.ts — spawn do bin kira (ADR-0001) com timeout de 90s (decisão 6).
/// stdout/stderr são LOG (inherit) — nunca parseados como contrato (cicatriz
/// PR #136 do v1). O resultado lido é o report.json, validado em report.ts.

export type SpawnResult = { exitCode: number };

export async function runTriage(input: {
  binPath: string;
  requestPath: string;
  reportPath: string;
  timeoutMs?: number;
}): Promise<SpawnResult> {
  const proc = Bun.spawn(
    [
      input.binPath,
      "triage",
      "--request",
      input.requestPath,
      "--report",
      input.reportPath,
    ],
    {
      stdout: "inherit", // log — o contrato mora no arquivo
      stderr: "inherit", // erro acionável do bin também vai para o log
      timeout: input.timeoutMs ?? 90_000,
    },
  );
  const exitCode = await proc.exited;
  return { exitCode };
}
