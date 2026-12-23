/// spawn/runner.ts — spawn do bin kira (ADR-0001) com timeout de 90s (decisão 6).
/// stdout/stderr são LOG (inherit) — nunca parseados como contrato (cicatriz
/// PR #136 do v1). O resultado lido é o report.json, validado em report.ts.
/// NUNCA lança: spawn que falha (bin ausente, timeout) volta como erro TAGADO —
/// o caso vira `failed` com remediation, nunca 500 cru nem caso órfão (judge F1a).

export type SpawnResult = {
  exitCode: number;
  /** Some SÓ quando o spawn não rodou (bin ausente, permissão, timeout) —
   * sempre acionável, igual ao remediation do report. */
  error: string | null;
};

export async function runTriage(input: {
  binPath: string;
  requestPath: string;
  reportPath: string;
  timeoutMs?: number;
}): Promise<SpawnResult> {
  let proc: Bun.Subprocess;
  try {
    proc = Bun.spawn(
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
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    return {
      exitCode: -1,
      error: `o binário kira não pôde ser spawnado: ${reason}. verifique KIRA_BIN, rode "cargo build -p kira" e sincronize de novo.`,
    };
  }

  const exitCode = await proc.exited;
  // Timeout do Bun mata o processo sem report (contrato do Muse exige o arquivo);
  // sinaliza como erro tagado para o caso virar failed com remediation.
  if (exitCode === null || exitCode === undefined) {
    return {
      exitCode: -1,
      error: `o binário kira passou do timeout de ${(input.timeoutMs ?? 90_000) / 1000}s e foi encerrado. tente de novo; se persistir, o work item pode estar gerando busca demais.`,
    };
  }
  return { exitCode, error: null };
}
