//! Gravação do report.json — contrato do Muse (sandbox request/report).
//! stdout é log, nunca contrato (cicatriz: PR #136 do v1 — parse de stdout quebrou).

// TODO(OWNER): tipos do report (serde, ADR-0005 não muda o bin; isto é o contrato do spawn)
//
// pub struct Report {
//     pub generation: u64,
//     pub status: Status,                  // Ok | Error
//     pub findings: Vec<Finding>,
//     pub summary: Summary,                // ex.: { findings: usize }
//     pub remediation: Option<String>,     // Some SÓ em error, sempre acionável
// }
//
// pub struct Finding {
//     pub kind: String,        // "evidence" na R0b1 (um kind só — tipos vêm depois)
//     pub path: String,        // NORMALIZADO (relativo a repo_root quando dado)
//     pub line: Option<u32>,
//     pub exists: bool,        // DECIDIDO (22/12, 3ª rodada): validação no disco
//     pub text: String,        // a âncora exata casada no texto
// }
//
// pub struct Summary { pub findings: usize, pub found: usize, pub not_found: usize }
//
// TODO(OWNER): fn write(report_path: &Path, report: &Report) -> Result<(), TriageError>
//   — DECIDIDO pelo dono (22/12, 2ª rodada): gravação ATÔMICA (escreve
//     report.json.tmp + rename). O porquê: contrato do Muse = o report SEMPRE
//     existe; um report PARCIAL no disco é pior que nenhum — o server que ler
//     pela metade tomaria decisão com dado truncado. Registre a frase acima
//     como comentário do porquê quando implementar.
//   — serialização determinística: serde_json com BTreeMap (ordem estável);
//     findings ordenados por (path, line) — decisão do dono (Lei nº 2).
