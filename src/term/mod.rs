//! WezTerm como terminal host do KIRA (ADR-0047, PR wezterm-1).
//!
//! `kira term` abre o WezTerm já no contexto do projeto: resolve o binário
//! ANTES do spawn (mesma régua do scan/rea — [`crate::binresolve`]), monta
//! `wezterm start --cwd <raiz> [--config-file <p>] [-- <alvo>]` e spawna
//! SEM capturar a saída — o WezTerm É o terminal, o KIRA só orquestra e sai.
//!
//! Fronteiras do ADR-0047 respeitadas aqui:
//! - read-only no mundo: sem rede, sem LLM, sem board (grava só a trilha);
//! - nenhum segredo em argv (o único dado passado é o cwd + o comando alvo);
//! - a config bundled NUNCA toca o `~/.wezterm.lua` do usuário (D4): vive em
//!   `<raiz>/.kira/wezterm.lua`, fail-open (falha = nota, a janela abre igual);
//! - ausência do binário ⇒ erro acionável, NUNCA spawn cego (D2).

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Command;

use crate::error::Error;

/// Override de binário (mesma convenção de `KIRA_REA_BIN`).
pub const WEZTERM_ENV: &str = "KIRA_WEZTERM_BIN";

/// Config bundled (dado estático servido por `include_str!`, como os
/// prompts de `src/llm/prompts.rs`).
pub const BUNDLED_CONFIG: &str = include_str!("wezterm.lua");

/// Nome do arquivo da config dentro de `<raiz>/.kira/`.
pub const CONFIG_NAME: &str = "wezterm.lua";

/// Programa procurado no PATH quando não há override (o CLI do WezTerm —
/// `wezterm-gui.exe` não aceita os subcomandos `start`/`cli`).
const PROGRAM: &str = "wezterm";

/// O que roda DENTRO da janela. `Shell` = só a janela, com o shell default
/// do usuário (o `--` e o kira SÓ entram quando há alvo).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TermTarget {
    /// Janela com o shell default — o `kira dashboard` não é forçado.
    Shell,
    /// `kira dashboard` dentro da janela (o pane é TTY, a TUI funciona).
    Dashboard,
    /// `kira triage <id>` dentro da janela.
    Triage { id: i32 },
}

/// Opções do `kira term`, montadas pelo call site do `main.rs`.
#[derive(Debug)]
pub struct TermOptions {
    /// Raiz do projeto: cwd do spawn E destino da config (`.kira/`).
    pub root: PathBuf,
    /// O que roda dentro da janela.
    pub target: TermTarget,
    /// `--config-file` explícito vence a config bundled em `.kira/`.
    pub config_file: Option<PathBuf>,
}

/// Resultado do `kira term`: o texto de sucesso (stdout) e a nota
/// fail-open (stderr) quando a config não foi gravada.
#[derive(Debug)]
pub struct TermRun {
    pub text: String,
    pub note: Option<String>,
}

/// Binário resolvido + se o spawn precisa do wrapper `cmd /C` (só Windows,
/// para `.cmd`/`.bat` — o std os executaria como binário).
#[derive(Debug)]
pub(crate) struct Resolved {
    path: PathBuf,
    via_cmd: bool,
}

/// Resolução no padrão da casa (`binresolve`): 1) override `KIRA_WEZTERM_BIN`
/// (presente e não vazio = contrato — arquivo inexistente ⇒ "instale o
/// WezTerm" sem spawn); 2) PATH × PATHEXT; 3) nada ⇒ [`Error::WeztermMissing`].
/// NUNCA parseia texto localizado do OS: a busca é função pura do valor do PATH.
pub(crate) fn resolve_explicit(
    override_bin: Option<&str>,
    path_env: Option<&std::ffi::OsStr>,
) -> Result<Resolved, Error> {
    if let Some(bin) = override_bin {
        let path = PathBuf::from(bin);
        if !path.is_file() {
            return Err(Error::WeztermMissing);
        }
        return Ok(Resolved {
            via_cmd: cfg!(windows) && crate::binresolve::is_cmd_script(bin),
            path,
        });
    }
    match crate::binresolve::find_on_path(path_env, PROGRAM) {
        Some(path) => Ok(Resolved {
            via_cmd: cfg!(windows) && crate::binresolve::is_cmd_script(&path.to_string_lossy()),
            path,
        }),
        None => Err(Error::WeztermMissing),
    }
}

/// Resolução lendo o ambiente de verdade (o call site do comando).
pub(crate) fn resolve() -> Result<Resolved, Error> {
    let override_bin = std::env::var(WEZTERM_ENV)
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    let path_env = std::env::var_os("PATH");
    resolve_explicit(override_bin.as_deref(), path_env.as_deref())
}

/// argv do alvo: sempre o MESMO binário `kira` (o chamador resolve com
/// `current_exe()`), nunca uma interpolação de string. `Shell` devolve
/// VAZIO — sem alvo não existe `--` (o kira nunca vira shell, D3).
pub(crate) fn target_args(exe: &Path, target: &TermTarget) -> Vec<OsString> {
    let mut args = vec![exe.as_os_str().to_owned()];
    match target {
        TermTarget::Shell => return Vec::new(),
        TermTarget::Dashboard => args.push(OsString::from("dashboard")),
        TermTarget::Triage { id } => {
            args.push(OsString::from("triage"));
            args.push(OsString::from(id.to_string()));
        }
    }
    args
}

/// Monta `wezterm [--config-file <p>] start --cwd <cwd> [-- <alvo>]`.
///
/// O `--config-file` é opção GLOBAL do CLI do WezTerm (descoberto no smoke
/// test: `start` recusa a flag — o uso dela antes do subcomando é o único
/// caminho aceito). O `--` e o alvo SÓ entram quando há alvo: `Shell` abre
/// a janela com o shell default do usuário — o kira nunca vira shell (D3).
/// `.cmd`/`.bat` no Windows passam pelo mesmo wrapper `cmd /C` do scan/rea.
pub(crate) fn build_command(
    resolved: &Resolved,
    cwd: &Path,
    config_file: Option<&Path>,
    target: &[OsString],
) -> Command {
    let mut args: Vec<OsString> = Vec::new();
    if let Some(config_file) = config_file {
        args.push(OsString::from("--config-file"));
        args.push(config_file.as_os_str().to_owned());
    }
    args.push(OsString::from("start"));
    args.push(OsString::from("--cwd"));
    args.push(cwd.as_os_str().to_owned());
    if !target.is_empty() {
        args.push(OsString::from("--"));
        args.extend(target.iter().cloned());
    }
    if resolved.via_cmd {
        let line = crate::shellline::cmd_command_line(&resolved.path, &args);
        let mut command = Command::new("cmd");
        command.arg("/C");
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.raw_arg(line);
        }
        #[cfg(not(windows))]
        {
            // Inalcançável (via_cmd só é true no Windows), mas mantém o build
            // honesto em outros alvos e nos testes.
            let _ = line;
            command.arg(&resolved.path);
            command.args(args);
        }
        command
    } else {
        let mut command = Command::new(&resolved.path);
        command.args(args);
        command
    }
}

/// Grava a config bundled em `<raiz>/.kira/wezterm.lua`.
///
/// O `.kira/` é criado como o `kira scan` faz (é o diretório do próprio
/// KIRA); a gravação passa pelo `guard::path` (confinamento na raiz,
/// ADR-0011). O `~/.wezterm.lua` do usuário NUNCA é tocado (D4).
pub fn write_config(root: &Path) -> Result<PathBuf, Error> {
    let kira_dir = root.join(".kira");
    // Toda falha de gravação vira `WeztermConfigWrite` (fail-open uniforme,
    // D4): a nota do `kira term` explica o porquê e a janela abre igual.
    std::fs::create_dir_all(&kira_dir).map_err(|source| Error::WeztermConfigWrite {
        path: kira_dir.display().to_string(),
        source,
    })?;
    let guard = crate::guard::path::Guard::new(root)?;
    let destination = guard.check_write(Path::new(".kira/wezterm.lua"))?;
    std::fs::write(&destination, BUNDLED_CONFIG).map_err(|source| Error::WeztermConfigWrite {
        path: destination.display().to_string(),
        source,
    })?;
    Ok(destination)
}

/// Roda o `kira term`: resolve, grava a config (fail-open) e spawna o
/// WezTerm sem esperar (o KIRA sai e a janela fica — o dono é quem fecha).
/// Falha de spawn ⇒ [`Error::WeztermSpawn`] com o erro do OS como source,
/// nunca uma mensagem inventada.
pub fn run(options: &TermOptions) -> Result<TermRun, Error> {
    let resolved = resolve()?;
    // Fail-open da config (D4): a nota explica o porquê e a janela abre
    // com a config padrão do usuário — o comando não falha por causa dela.
    let (config_path, note) = match &options.config_file {
        Some(file) => (Some(file.clone()), None),
        None => match write_config(&options.root) {
            Ok(path) => (Some(path), None),
            Err(err) => (None, Some(err.to_string())),
        },
    };
    let target = match &options.target {
        TermTarget::Shell => Vec::new(),
        _ => {
            let exe = std::env::current_exe().map_err(|source| Error::Io {
                path: "current_exe".to_string(),
                source,
            })?;
            target_args(&exe, &options.target)
        }
    };
    let mut command = build_command(&resolved, &options.root, config_path.as_deref(), &target);
    // O WezTerm é o DONO da janela: stdio nulo para o filho não herdar os
    // handles do kira (em pipeline, quem lia `kira term` ficava preso até a
    // janela fechar) e, no Windows, DETACHED_PROCESS para o spawn não prender
    // o turno do kira na console do pai. Descoberto no smoke test real.
    use std::process::Stdio;
    command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const DETACHED_PROCESS: u32 = 0x0000_0008;
        const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
        command.creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP);
    }
    command
        .spawn()
        .map_err(|source| Error::WeztermSpawn { source })?;
    Ok(TermRun {
        text: describe(&options.root, &options.target, config_path.as_deref()),
        note,
    })
}

/// Texto de sucesso, com o caminho da config — o dono vê o que abriu e
/// onde a config foi gravada (ou que ela ficou com a padrão).
fn describe(root: &Path, target: &TermTarget, config_file: Option<&Path>) -> String {
    let alvo = match target {
        TermTarget::Shell => "shell default do usuário".to_string(),
        TermTarget::Dashboard => "kira dashboard".to_string(),
        TermTarget::Triage { id } => format!("kira triage {id}"),
    };
    let config = match config_file {
        Some(path) => format!("\n  config: {}", path.display()),
        None => "\n  config: padrão do usuário (a bundled não foi gravada)".to_string(),
    };
    format!(
        "WezTerm aberto em {}\n  alvo: {alvo}{config}\n  fechar: a janela é do WezTerm — feche-a normalmente (o KIRA não a gerencia)",
        root.display()
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_root(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("kira-term-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap_or_else(|err| panic!("criar {dir:?}: {err}"));
        dir
    }

    #[test]
    fn override_empty_is_ignored_and_missing_binary_is_actionable() {
        // Override vazio/branco não é contrato — vale o PATH.
        let err = resolve_explicit(Some("   "), None).unwrap_err();
        assert!(
            err.to_string().contains("instale o WezTerm"),
            "mensagem acionável: {err}"
        );
        assert!(err.to_string().contains("KIRA_WEZTERM_BIN"), "{err}");
    }

    #[test]
    fn override_missing_file_never_spawns() {
        let err = resolve_explicit(Some("/caminho/que/não/existe/wezterm"), None).unwrap_err();
        assert!(err.to_string().contains("instale o WezTerm"), "{err}");
    }

    #[test]
    fn override_present_resolves_the_full_path() {
        let root = temp_root("override");
        let bin = root.join("wezterm-gui.exe");
        std::fs::write(&bin, "não é executado em teste")
            .unwrap_or_else(|err| panic!("shim: {err}"));
        let resolved = resolve_explicit(Some(bin.to_str().unwrap_or_default()), None)
            .unwrap_or_else(|err| panic!("deveria resolver: {err}"));
        assert_eq!(resolved.path, bin);
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn shell_target_has_no_target_argv() {
        let exe = Path::new("/usr/bin/kira");
        assert!(target_args(exe, &TermTarget::Shell).is_empty());
    }

    #[test]
    fn dashboard_and_triage_targets_carry_the_same_binary() {
        let exe = Path::new("/usr/bin/kira");
        let dashboard = target_args(exe, &TermTarget::Dashboard);
        assert_eq!(dashboard.len(), 2, "exe + subcomando");
        assert_eq!(dashboard[1], OsString::from("dashboard"));
        let triage = target_args(exe, &TermTarget::Triage { id: 4821 });
        assert_eq!(triage.len(), 3);
        assert_eq!(triage[1], OsString::from("triage"));
        assert_eq!(triage[2], OsString::from("4821"));
    }

    #[test]
    fn shell_window_has_no_dash_dash_separator() {
        // O kira NUNCA vira shell (D3): sem alvo não existe `--`.
        let resolved = Resolved {
            path: PathBuf::from("/opt/wezterm/wezterm"),
            via_cmd: false,
        };
        let cwd = Path::new("/proj");
        let command = build_command(&resolved, cwd, None, &[]);
        let argv: Vec<String> = command
            .get_args()
            .map(|arg| arg.to_string_lossy().into_owned())
            .collect();
        assert_eq!(argv, vec!["start", "--cwd", "/proj"], "{argv:?}");
        assert!(!argv.contains(&"--".to_string()), "sem alvo, sem --");
    }

    #[test]
    fn dashboard_target_carries_config_and_dash_dash() {
        let resolved = Resolved {
            path: PathBuf::from("/opt/wezterm/wezterm"),
            via_cmd: false,
        };
        let cwd = Path::new("/proj");
        let config = Path::new("/proj/.kira/wezterm.lua");
        let target = target_args(Path::new("/usr/bin/kira"), &TermTarget::Dashboard);
        let command = build_command(&resolved, cwd, Some(config), &target);
        let argv: Vec<String> = command
            .get_args()
            .map(|arg| arg.to_string_lossy().into_owned())
            .collect();
        assert_eq!(
            argv,
            vec![
                "--config-file",
                "/proj/.kira/wezterm.lua",
                "start",
                "--cwd",
                "/proj",
                "--",
                "/usr/bin/kira",
                "dashboard",
            ],
            "{argv:?}"
        );
    }

    #[test]
    fn triage_target_carries_the_id() {
        let resolved = Resolved {
            path: PathBuf::from("/opt/wezterm/wezterm"),
            via_cmd: false,
        };
        let target = target_args(Path::new("/usr/bin/kira"), &TermTarget::Triage { id: 4821 });
        let command = build_command(&resolved, Path::new("/proj"), None, &target);
        let argv: Vec<String> = command
            .get_args()
            .map(|arg| arg.to_string_lossy().into_owned())
            .collect();
        // O id é sempre o ÚLTIMO argumento, e o `--` aparece exatamente UMA
        // vez — antes do alvo (nunca no meio do caminho do executável).
        assert_eq!(
            argv.last().map(String::as_str),
            Some("4821"),
            "o id é o último argumento: {argv:?}"
        );
        assert_eq!(
            argv.iter().filter(|arg| arg.as_str() == "--").count(),
            1,
            "um único `--` antes do alvo: {argv:?}"
        );
    }

    #[test]
    fn write_config_writes_the_bundled_content_inside_kira_dir() {
        let root = temp_root("write");
        let path = write_config(&root).unwrap_or_else(|err| panic!("gravar config: {err}"));
        assert!(path.ends_with(".kira/wezterm.lua") || path.ends_with("wezterm.lua"));
        let written = std::fs::read_to_string(&path).unwrap_or_else(|err| panic!("ler: {err}"));
        assert_eq!(
            written, BUNDLED_CONFIG,
            "o conteúdo é o bundled, byte a byte"
        );
        // Idempotente: gravar de novo não falha e não duplica.
        let again = write_config(&root).unwrap_or_else(|err| panic!("regravar: {err}"));
        assert_eq!(again, path);
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn describe_names_the_target_and_the_config() {
        let root = Path::new("/proj");
        let text = describe(
            root,
            &TermTarget::Triage { id: 4821 },
            Some(Path::new("/proj/.kira/wezterm.lua")),
        );
        assert!(text.contains("WezTerm aberto em /proj"), "{text}");
        assert!(text.contains("kira triage 4821"), "{text}");
        assert!(text.contains("wezterm.lua"), "{text}");
        // Sem config gravada: a saída é honesta sobre o porquê (fail-open).
        let sem = describe(root, &TermTarget::Shell, None);
        assert!(
            sem.contains("config: padrão do usuário"),
            "fail-open precisa ser visível: {sem}"
        );
    }
}
