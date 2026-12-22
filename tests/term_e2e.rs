//! End-to-end tests of `kira term` (ADR-0047, PR wezterm-1) seen from the
//! CLI: the shim happy path (the FULL resolved path is spawned with
//! `start --cwd … [-- …]` and the bundled config lands in `.kira/`), the
//! "binary missing" path (no spawn at all) and the fail-open config note.
//!
//! Everything is offline: no real WezTerm is EVER executed — the shim is
//! pointed to via the `KIRA_WEZTERM_BIN` override (no PATH shadowing).
//! The "binary missing" case runs with NO override and an empty PATH.
//! The store lives in a temp dir (`KIRA_STORE_DIR`) and credentials are
//! stripped so no variant ever touches the network or the keyring.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

/// The bundled config the test compares against (same file the binary embeds).
const BUNDLED: &str = include_str!("../src/term/wezterm.lua");

/// Isolated sandbox: project cwd, separate store dir and an empty `shims`
/// dir for the fake WezTerm; the whole base is removed on Drop.
struct Sandbox {
    base: PathBuf,
    cwd: PathBuf,
    store: PathBuf,
    shims: PathBuf,
    empty_path: PathBuf,
}

impl Sandbox {
    fn new(name: &str) -> Sandbox {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.subsec_nanos())
            .unwrap_or(0);
        let base = std::env::temp_dir().join(format!(
            "kira-term-e2e-{}-{name}-{nanos}",
            std::process::id()
        ));
        let cwd = base.join("proj");
        let shims = base.join("shims");
        let empty_path = base.join("path-empty");
        std::fs::create_dir_all(&cwd).unwrap_or_else(|err| panic!("criar workdir {cwd:?}: {err}"));
        std::fs::create_dir_all(&shims)
            .unwrap_or_else(|err| panic!("criar shims {shims:?}: {err}"));
        std::fs::create_dir_all(&empty_path)
            .unwrap_or_else(|err| panic!("criar path vazio: {err}"));
        Sandbox {
            store: base.join("store"),
            base,
            cwd,
            shims,
            empty_path,
        }
    }

    /// Fake WezTerm that records its argv in `argv.txt` and exits 0.
    fn install_recording_shim(&self) -> PathBuf {
        let win = "@echo %* > argv.txt\r\n";
        let unix = "echo \"$*\" > argv.txt\n";
        self.write_shim("wezterm", win, unix)
    }

    /// Writes the shim file (`.cmd` on Windows, shebang script elsewhere)
    /// and makes it executable; returns its full path for the env override.
    fn write_shim(&self, tool: &str, windows_script: &str, unix_script: &str) -> PathBuf {
        let script = if cfg!(windows) {
            windows_script
        } else {
            unix_script
        };
        let script_path = self.shims.join(if cfg!(windows) {
            format!("{tool}.cmd")
        } else {
            tool.to_string()
        });
        std::fs::write(&script_path, script)
            .unwrap_or_else(|err| panic!("escrever shim {script_path:?}: {err}"));
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&script_path, std::fs::Permissions::from_mode(0o755))
                .unwrap_or_else(|err| panic!("chmod shim: {err}"));
        }
        script_path
    }

    /// The argv the shim recorded (normalized line endings).
    fn recorded_argv(&self) -> String {
        let path = self.cwd.join("argv.txt");
        let text =
            std::fs::read_to_string(&path).unwrap_or_else(|err| panic!("ler {path:?}: {err}"));
        text.replace(['\r', '"'], "")
    }
}

impl Drop for Sandbox {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.base);
    }
}

/// Spawns the built `kira` inside the sandbox. `path_env` REPLACES the PATH
/// (only the "binary missing" case uses an empty one); `wezterm_bin` sets
/// the `KIRA_WEZTERM_BIN` override, ALWAYS stripped first so a "no override"
/// run really has none even if the host machine exports one. Credentials
/// are stripped so no variant touches the network or the keyring.
fn run_kira(
    sandbox: &Sandbox,
    path_env: Option<&Path>,
    wezterm_bin: Option<&Path>,
    args: &[&str],
) -> (i32, String, String) {
    let mut command = Command::new(env!("CARGO_BIN_EXE_kira"));
    command
        .args(args)
        .current_dir(&sandbox.cwd)
        .env("KIRA_STORE_DIR", &sandbox.store)
        .env_remove("AZURE_DEVOPS_PAT")
        .env("KIRA_SECRET_STORE", "off")
        .env_remove("AZURE_DEVOPS_ORG")
        .env_remove("AZURE_DEVOPS_PROJECT")
        .env_remove("KIRA_MODEL")
        .env_remove("KIRA_BOARD")
        .env_remove("KIRA_WEZTERM_BIN");
    if let Some(bin) = wezterm_bin {
        command.env("KIRA_WEZTERM_BIN", bin);
    }
    if let Some(path_env) = path_env {
        let key = if cfg!(windows) { "Path" } else { "PATH" };
        // O binário roda por caminho absoluto; o PATH só importa para o term.
        command.env(key, path_env);
    }
    let output = command
        .output()
        .unwrap_or_else(|err| panic!("executar kira {args:?}: {err}"));
    (
        output.status.code().unwrap_or(-1),
        String::from_utf8_lossy(&output.stdout).to_string(),
        String::from_utf8_lossy(&output.stderr).to_string(),
    )
}

#[test]
fn term_missing_binary_is_actionable_without_spawn() {
    let sandbox = Sandbox::new("missing");
    // PATH vazio e sem override: nada existe para rodar.
    let (code, stdout, stderr) = run_kira(
        &sandbox,
        Some(&sandbox.empty_path),
        None,
        &["term", "--cwd", sandbox.cwd.to_str().unwrap_or_default()],
    );
    assert_ne!(code, 0, "ausente ⇒ exit != 0");
    assert!(stdout.is_empty(), "erro não vai para stdout: {stdout}");
    assert!(
        stderr.contains("instale o WezTerm"),
        "mensagem acionável: {stderr}"
    );
    assert!(
        stderr.contains("KIRA_WEZTERM_BIN"),
        "dica do override: {stderr}"
    );
    assert!(
        !sandbox.cwd.join("argv.txt").exists(),
        "nada pode ter sido spawnado"
    );
}

#[test]
fn term_spawns_the_full_path_with_cwd_and_target() {
    let sandbox = Sandbox::new("spawn");
    let shim = sandbox.install_recording_shim();
    let cwd_text = sandbox.cwd.to_str().unwrap_or_default();

    let (code, stdout, stderr) = run_kira(
        &sandbox,
        None,
        Some(&shim),
        &["term", "--cwd", cwd_text, "--dashboard"],
    );
    assert_eq!(code, 0, "shim ok ⇒ exit 0 ({stderr})");
    assert!(
        stdout.contains("WezTerm aberto"),
        "sucesso vai ao stdout: {stdout}"
    );
    assert!(
        stdout.contains("kira dashboard"),
        "o alvo aparece no texto: {stdout}"
    );
    // O argv gravado prova o contrato do spawn (D2/D3): caminho COMPLETO,
    // `start --cwd <proj>`, um único `--`, e o alvo é o kira + subcomando.
    let argv = sandbox.recorded_argv();
    assert!(argv.contains("start"), "argv: {argv}");
    assert!(
        argv.contains(&format!("--cwd {cwd_text}")),
        "cwd do projeto no argv: {argv}"
    );
    assert!(argv.contains(" -- "), "separador do alvo: {argv}");
    assert!(argv.contains("dashboard"), "alvo no argv: {argv}");
    assert!(
        argv.contains("kira"),
        "o alvo é o próprio binário kira: {argv}"
    );
    // A config bundled foi gravada em .kira/ (D4) — conteúdo byte a byte.
    let config_path = sandbox.cwd.join(".kira").join("wezterm.lua");
    let written = std::fs::read_to_string(&config_path)
        .unwrap_or_else(|err| panic!("ler config {config_path:?}: {err}"));
    assert_eq!(written, BUNDLED, "a config gravada é o bundled");
    assert!(
        stdout.contains(&config_path.display().to_string()),
        "o caminho da config aparece: {stdout}"
    );
}

#[test]
fn term_config_write_failure_is_a_note_not_an_error() {
    let sandbox = Sandbox::new("fail-open");
    let shim = sandbox.install_recording_shim();
    // `.kira` como ARQUIVO impede o create_dir_all sem envolver permissão de
    // diretório (que o Windows não impõe da mesma forma que o Unix).
    std::fs::write(sandbox.cwd.join(".kira"), "não é diretório")
        .unwrap_or_else(|err| panic!("criar .kira como arquivo: {err}"));

    let (code, stdout, stderr) = run_kira(
        &sandbox,
        None,
        Some(&shim),
        &["term", "--cwd", sandbox.cwd.to_str().unwrap_or_default()],
    );
    assert_eq!(
        code, 0,
        "fail-open: a janela abre mesmo sem config ({stderr})"
    );
    assert!(
        stderr.contains("aviso:"),
        "a nota fail-open vai ao stderr: {stderr}"
    );
    assert!(
        stderr.contains("não foi possível gravar a config do WezTerm"),
        "a nota explica o porquê: {stderr}"
    );
    assert!(
        stdout.contains("config: padrão do usuário"),
        "o stdout é honesto sobre a config: {stdout}"
    );
    // Mesmo sem config, o spawn aconteceu com o argv do contrato.
    let argv = sandbox.recorded_argv();
    assert!(argv.contains("start"), "argv: {argv}");
    assert!(
        !argv.contains("--config-file"),
        "sem config gravada, nada de --config-file: {argv}"
    );
}
