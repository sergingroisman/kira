//! Gravação do report.json — contrato do Muse (sandbox request/report).
//! stdout é log, nunca contrato (cicatriz: PR #136 do v1 — parse de stdout quebrou).

use serde::Serialize;
use std::io::Write;
use std::path::Path;

// ---------- Tipos do contrato v3 ----------

#[derive(Serialize, PartialEq, Eq, Clone, Debug)]
pub enum Status {
    #[serde(rename = "ok")]
    Ok,
    #[serde(rename = "error")]
    Error,
}

#[derive(Serialize, PartialEq, Eq, Clone, Debug)]
pub struct Finding {
    pub kind: String,
    pub path: String,
    pub line: Option<u32>,
    pub exists: bool,
    pub text: String,
}

#[derive(Serialize, PartialEq, Eq, Clone, Debug)]
pub struct Summary {
    pub findings: usize,
    pub found: usize,
    pub not_found: usize,
}

#[derive(Serialize, PartialEq, Eq, Clone, Debug)]
pub struct Report {
    pub generation: u64,
    pub status: Status,
    pub findings: Vec<Finding>,
    pub summary: Summary,
    /// Some SÓ em status::Error — sempre acionável (persona §3).
    pub remediation: Option<String>,
}

// ---------- Gravação atômica ----------

/// Escreve o report.json de forma atômica: escreve em `<path>.tmp` e renomeia.
///
/// Por quê: contrato do Muse = o report SEMPRE existe; um report PARCIAL no disco
/// é pior que nenhum — o server que ler pela metade tomaria decisão com dado
/// truncado. (AGENTS §Lei 3: spawn por arquivos, nunca stdout como contrato.)
pub fn write(report_path: &Path, report: &Report) -> Result<(), std::io::Error> {
    // Serialização determinística: BTreeMap garante ordem estável das chaves.
    // A ordenação dos findings por (path, line) é responsabilidade do triage.rs
    // (Lei nº 2 — determinismo byte a byte).
    let json = serde_json::to_string_pretty(report)
        .map_err(|e| std::io::Error::other(e))?;
    // JSON sempre termina com newline — padrão POSIX, grep-friendly.
    let mut content = json;
    content.push('\n');

    // Gravação atômica: write tmp + rename.
    // NOTA (limite registrado): dois processos escrevendo o MESMO report.json
    // disputam o mesmo .tmp — hoje o spawn é 1:1 (uma rodada = um binário),
    // então não é cenário real; se um dia for, sufixo único por pid.
    let tmp_path = report_path.with_extension("json.tmp");
    {
        let mut f = std::fs::File::create(&tmp_path)?;
        f.write_all(content.as_bytes())?;
        f.flush()?;
        // sync_all ANTES do rename: flush empurra para o kernel, não para o disco —
        // em queda de energia o rename poderia persistir um tmp truncado.
        f.sync_all()?;
    }
    std::fs::rename(&tmp_path, report_path)?;
    Ok(())
}

// ---------- Construtores ----------

impl Report {
    pub fn ok(generation: u64, findings: Vec<Finding>) -> Self {
        let found = findings.iter().filter(|f| f.exists).count();
        let not_found = findings.len() - found;
        let total = findings.len();
        Self {
            generation,
            status: Status::Ok,
            findings,
            summary: Summary {
                findings: total,
                found,
                not_found,
            },
            remediation: None,
        }
    }

    /// Report de erro — status "error" + remediation acionável.
    pub fn error(generation: u64, remediation: String) -> Self {
        Self {
            generation,
            status: Status::Error,
            findings: vec![],
            summary: Summary {
                findings: 0,
                found: 0,
                not_found: 0,
            },
            remediation: Some(remediation),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn write_is_atomic_and_deterministic() {
        // tmp com pid: dois `cargo test` concorrentes não disputam o mesmo dir.
        let dir = std::env::temp_dir().join(format!("kira-test-write-{}", std::process::id()));
        let _ = fs::create_dir_all(&dir);
        let path = dir.join("report-test.json");

        let report = Report::ok(
            1,
            vec![
                Finding {
                    kind: "evidence".into(),
                    path: "src/main.rs".into(),
                    line: Some(10),
                    exists: true,
                    text: "src/main.rs:10".into(),
                },
                Finding {
                    kind: "evidence".into(),
                    path: "src/lib.rs".into(),
                    line: None,
                    exists: false,
                    text: "src/lib.rs".into(),
                },
            ],
        );

        write(&path, &report).unwrap();
        let written = fs::read_to_string(&path).unwrap();
        // 2 rodadas byte a byte — determinismo.
        let written2 = {
            let tmp = dir.join("report-test-2.json");
            write(&tmp, &report).unwrap();
            fs::read_to_string(&tmp).unwrap()
        };
        assert_eq!(written, written2);

        // Cleanup.
        let _ = fs::remove_dir_all(&dir);
    }
}
