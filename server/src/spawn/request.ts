/// spawn/request.ts — monta o request.json do bin (contrato v3 REAL da R0b1,
/// provado por probe em 23/12 e pelo tests/golden.rs):
///   { generation, item: { id, fields }, repo_root? }
/// O binário trata `fields` como string genérica (Lei nº 6: zero dependência de
/// ADO no bin). Escrito POR ARQUIVOS — stdout nunca é contrato (cicatriz PR #136).

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type TriageRequest = {
  generation: number;
  item: { id: number; fields: Record<string, string> };
  repo_root?: string;
};

export function buildTriageRequest(input: {
  generation: number;
  itemId: number;
  text: string;
  repoRoot?: string;
}): TriageRequest {
  const request: TriageRequest = {
    generation: input.generation,
    item: {
      id: input.itemId,
      // Título na 1ª linha, descrição completa no campo — o juiz extrai âncoras
      // do TEXTO (System.Title entra de propósito: títulos citam arquivo:linha).
      fields: { "System.Title": input.text.split("\n")[0] ?? "", "System.Description": input.text },
    },
  };
  if (input.repoRoot) request.repo_root = input.repoRoot;
  return request;
}

/// Grava o request.json em `<stateDir>/spawn/<generation>/` e devolve o caminho.
/// JSON pretty + newline — mesmo estilo do report do bin (grep-friendly).
export function writeTriageRequest(
  spawnDir: string,
  request: TriageRequest,
): string {
  mkdirSync(spawnDir, { recursive: true });
  const path = join(spawnDir, "request.json");
  writeFileSync(path, `${JSON.stringify(request, null, 2)}\n`);
  return path;
}
