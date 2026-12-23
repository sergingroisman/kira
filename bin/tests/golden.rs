//! Gate M1 (AGENTS §Lei 2): mesma entrada → mesmo report byte a byte.
//! E2E com binário real (persona §3): roda o kira compilado como subprocess,
//! contra o fixture — sem rede, sem relógio de parede, SEM keyring (hermético).

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

/// Caminho do repo-fake. Usado como `repo_root` do request para tornar os
/// caminhos relativos aos arquivos reais — assim `exists:true` fica estável.
fn repo_fake_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("tests")
        .join("fixtures")
        .join("repo")
}

/// Monta um request temporário a partir do fixture estático, injetando o
/// `repo_root` absoluto para os arquivos do repo-fake.
fn build_request(tmp: &Path) -> PathBuf {
    let fixture_src = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("tests")
        .join("fixtures")
        .join("request-900101.json");
    let mut request: serde_json::Value =
        serde_json::from_str(&fs::read_to_string(&fixture_src).unwrap()).unwrap();
    // Injeta repo_root no nível da raiz (campo opcional do contrato v3).
    if let Some(obj) = request.as_object_mut() {
        obj.insert(
            "repo_root".into(),
            serde_json::Value::String(repo_fake_root().to_string_lossy().into_owned()),
        );
    }
    let tmp_path = tmp.join("request.json");
    fs::write(
        &tmp_path,
        serde_json::to_string_pretty(&request).unwrap() + "\n",
    )
    .unwrap();
    tmp_path
}

/// Roda `kira triage` via subprocess — o mesmo binário que vai pra produção.
fn run_kira(request: &Path, report: &Path) -> std::process::Output {
    // Pega o caminho do binário compilado pelo cargo.
    let bin_path = env!("CARGO_BIN_EXE_kira");
    Command::new(bin_path)
        .args([
            "triage",
            "--request",
            request.to_str().expect("path inválido"),
            "--report",
            report.to_str().expect("path inválido"),
        ])
        .output()
        .expect("binário do kira precisa compilar para rodar os testes")
}

// ---------------------------------------------------------------
// TESTES
// ---------------------------------------------------------------

/// Determinismo: duas rodadas contra o MESMO request/repo → reports byte a byte iguais.
/// Também compara contra o expected congelado (contrato do spawn).
#[test]
fn byte_a_byte_deterministic_report() {
    // tmp com pid: dois `cargo test` concorrentes não disputam os mesmos dirs
    // (fechamento da auditoria do judge — os nomes eram fixos).
    let pid = std::process::id();
    let tmp1 = std::env::temp_dir().join(format!("kira-golden-1-{}", pid));
    let tmp2 = std::env::temp_dir().join(format!("kira-golden-2-{}", pid));
    let _ = fs::create_dir_all(&tmp1);
    let _ = fs::create_dir_all(&tmp2);

    let request1 = build_request(&tmp1);
    let request2 = build_request(&tmp2);
    let report1 = tmp1.join("report.json");
    let report2 = tmp2.join("report.json");

    let out1 = run_kira(&request1, &report1);
    assert!(out1.status.success(), "primeira rodada deve sair 0");
    let out2 = run_kira(&request2, &report2);
    assert!(out2.status.success(), "segunda rodada deve sair 0");

    let r1 = fs::read(&report1).unwrap();
    let r2 = fs::read(&report2).unwrap();
    assert_eq!(
        r1, r2,
        "mesma entrada deve gerar o mesmo report byte a byte"
    );

    // Contra o expected congelado — normaliza line endings para comparação cross-platform.
    let expected_path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("tests")
        .join("fixtures")
        .join("expected-report-900101.json");
    let expected = fs::read_to_string(&expected_path).unwrap();
    // Windows usa \r\n, Unix usa \n — normaliza para \n na comparação.
    let r1_normalized = String::from_utf8(r1.clone()).unwrap().replace("\r\n", "\n");
    let expected_normalized = expected.replace("\r\n", "\n");
    assert_eq!(
        r1_normalized, expected_normalized,
        "report deve bater com o expected-report-900101.json congelado"
    );

    let _ = fs::remove_dir_all(&tmp1);
    let _ = fs::remove_dir_all(&tmp2);
}

/// Evidência fantasma: âncora que NÃO existe no repo-fake vira exists:false.
#[test]
fn ghost_evidence_becomes_not_found() {
    let tmp = std::env::temp_dir().join(format!("kira-bogus-{}", std::process::id()));
    let _ = fs::create_dir_all(&tmp);

    // Request com âncora que não existe no repo-fake.
    let request_path = tmp.join("request-bogus.json");
    let report_path = tmp.join("report-bogus.json");
    let bogus = serde_json::json!({
        "generation": 1,
        "repo_root": repo_fake_root().to_string_lossy(),
        "item": {
            "id": 999999,
            "fields": {
                "System.Title": "âncora fantasma",
                "System.Description": "problema em src/nao/existe.rs:1"
            }
        }
    });
    fs::write(
        &request_path,
        serde_json::to_string_pretty(&bogus).unwrap() + "\n",
    )
    .unwrap();

    let out = run_kira(&request_path, &report_path);
    assert!(out.status.success());
    let report_text = fs::read_to_string(&report_path).unwrap();
    let report: serde_json::Value = serde_json::from_str(&report_text).unwrap();

    assert_eq!(report["status"], "ok");
    assert_eq!(report["summary"]["findings"], 1);
    assert_eq!(report["summary"]["found"], 0);
    assert_eq!(report["summary"]["not_found"], 1);
    assert_eq!(report["findings"][0]["exists"], false);
    assert_eq!(report["findings"][0]["path"], "src/nao/existe.rs");
    assert_eq!(report["findings"][0]["line"], 1);

    let _ = fs::remove_dir_all(&tmp);
}

/// Caminho de erro: request malformado → exit 2 + report.json com status:"error".
#[test]
fn malformed_request_writes_error_report() {
    let tmp = std::env::temp_dir().join(format!("kira-malformed-{}", std::process::id()));
    let _ = fs::create_dir_all(&tmp);

    let request_path = tmp.join("request-malformed.json");
    let report_path = tmp.join("report-malformed.json");
    fs::write(&request_path, "{ isso nao eh json }").unwrap();

    let out = run_kira(&request_path, &report_path);
    assert_eq!(
        out.status.code(),
        Some(2),
        "exit code de erro de contrato é 2"
    );

    // Report sempre existe mesmo em erro — contrato do Muse.
    let report_text = fs::read_to_string(&report_path).unwrap();
    let report: serde_json::Value = serde_json::from_str(&report_text).unwrap();
    assert_eq!(report["status"], "error");
    assert!(
        report["remediation"].as_str().is_some(),
        "remediation deve estar presente"
    );

    let _ = fs::remove_dir_all(&tmp);
}
