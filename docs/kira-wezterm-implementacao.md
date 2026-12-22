# KIRA ↔ WezTerm — plano de implementação (A, B, C)

> Decisão: [ADR-0047](adr/ADR-0047-wezterm-terminal-host.md). Este arquivo é o
> **plano de onda** (o *como*), o ADR é a *decisão*. Um item = um PR, como no
> [roadmap-prs.md](roadmap-prs.md).

## Objetivo

`kira term` abre o WezTerm já no contexto do projeto (dashboard/triagem), com tema
e teclas do KIRA, sem tocar no `~/.wezterm.lua` do usuário e sem instalar nada.
O mux (panes paralelos) fica registrado como evolução.

## Superfície do WezTerm usada

| Comando | O que faz | Usado em |
|---|---|---|
| `wezterm-gui.exe` / `wezterm` | abre uma janela do terminal | A (fallback) |
| `wezterm start --cwd DIR [--class N] -- prog args` | janela nova com cwd e comando | A |
| `wezterm cli spawn --pane-id ID -- prog args` | cria pane/processo num mux vivo | C (futuro) |
| `wezterm connect <domain>` | conecta a um mux nomeado | C (futuro) |

Referência da versão validada: `WezTerm-windows-20240203-110809-5046fc22.zip`
(SHA-256 `57e5d03b…2f9ac4`), binários em
`Downloads/WezTerm-windows-20240203-110809-5046fc22/…`.

---

## Degrau A — subcomando `kira term`

### A.1 CLI (clap)

Novo variant no `enum Command` de `src/main.rs` (junto de `Rea`, `Daemon`, …):

```rust
/// Abre o WezTerm no contexto do projeto (terminal host do KIRA)
#[command(after_help = "Exemplos:\n  kira term                 # janela no cwd do projeto\n  kira term --dashboard     # janela rodando `kira dashboard`\n  kira term --triage 4821   # janela rodando `kira triage 4821`\n  kira term --cwd ./sub     # raiz explícita\n  kira term --config-file X # wezterm.lua alternativo")]
Term {
    /// Abre o dashboard do KIRA dentro da janela
    #[arg(long)]
    dashboard: bool,
    /// Abre a triagem de um work item dentro da janela
    #[arg(long)]
    triage: Option<i32>,
    /// Diretório de trabalho (default: raiz detectada do projeto)
    #[arg(long)]
    cwd: Option<PathBuf>,
    /// wezterm.lua alternativo (default: o bundled do KIRA)
    #[arg(long)]
    config_file: Option<PathBuf>,
}
```

Regras de conflito validadas no `clap`: `--dashboard` e `--triage` são mutuamente
exclusivos (`conflicts_with`). Sem nenhum deles, abre só a janela (shell default).

### A.2 Módulo `src/term/mod.rs` (novo, domínio)

Espelha `src/rea/mod.rs` (PR41) — a conta pura separada do efeito:

- `resolve_wezterm_bin(env: &dyn Fn(&str) -> Option<String>) -> Result<PathBuf, Error>`
  — `bin_from_env("KIRA_WEZTERM_BIN")` > `find_on_path(PATH, "wezterm-gui.exe")`
  (Windows) / `find_on_path(PATH, "wezterm")` (unix). Ausência ⇒
  `Error::WeztermMissing` acionável.
- `build_command(bin, opts) -> std::process::Command` — monta
  `wezterm start --cwd <raiz> [--config-file <path>] [-- <alvo>]`, sem shell e com
  argv fixa (nunca interpolação de string do usuário no exe).
- `target_argv(opts) -> Vec<OsString>` — `["kira","dashboard"]` ou
  `["kira","triage",id]` (reaproveita `current_exe()` no spawn? não — o alvo é o
  MESMO binário `kira`, então o comando alvo usa `current_exe()` resolvido ANTES,
  como o dashboard/daemon já fazem).
- `write_config(root) -> Result<PathBuf, Error>` — grava o `wezterm.lua` bundled
  em `<root>/.kira/wezterm.lua` (cria `.kira/` se necessário, via `guard::path`).

A saída do comando NÃO é capturada nem redigida no MVP de A (o WezTerm é o
próprio terminal interativo; o `kira term` só orquestra o spawn e sai). Erro de
spawn ⇒ `Error::WeztermSpawn` com a 1ª linha de stderr como dica
(`binresolve::first_stderr_line`), nunca o corpo cru.

### A.3 Spawn

- `std::process::Command::new(bin_resolvido)` (caminho completo), `spawn()`
  (não `status()` — o `kira term` devolve o controle ao WezTerm e sai 0).
- `.cmd`/`.bat` ⇒ wrapper `cmd /C` (`binresolve::is_cmd_script`), como o scan.
- Trilha: `Command::Term` grava sessão (`records: true`); summary =
  `term: WezTerm aberto em <raiz>` (ou o alvo `dashboard`/`triage <id>`).

### A.4 Testes (A)

- **Unit (resolução, sem rede/sem binário real):** `resolve_wezterm_bin` com env
  `KIRA_WEZTERM_BIN` presente/vazio/inexistente; `find_on_path` com PATH vazio.
- **Unit (argv):** `build_command` monta exatamente `wezterm start --cwd … -- …`
  (assert por `get_args()`), incluindo `--config-file` e o alvo `kira dashboard` /
  `kira triage 4821`; conflito `--dashboard`+`--triage` é recusado pelo clap.
- **e2e (shim):** `tests/term_e2e.rs` aponta `KIRA_WEZTERM_BIN` para um shim
  (script `.bat`/`.cmd` no Windows, executável no unix) que ecoa argv num arquivo
  e sai 0 — prova que o caminho COMPLETO foi resolvido e o spawn aconteceu sem
  tocar o WezTerm real. Casos: ausente (sem override + PATH vazio ⇒ erro
  acionável), presente (argv gravada), config gravada em `.kira/wezterm.lua`
  (hash do conteúdo bundled).

---

## Degrau B — `wezterm.lua` do KIRA (config)

### B.1 Onde vive / como é servido

- Arquivo-fonte versionado: `src/term/wezterm.lua`, embutido com
  `include_str!("wezterm.lua")` (dado estático, como os prompts de
  `src/llm/prompts.rs` e os skills bundled).
- Servido de duas formas: (1) `--config-file` aponta direto para o conteúdo
  gravado; (2) sem flag, `kira term` grava `<root>/.kira/wezterm.lua` e passa
  esse caminho. **Nunca** escreve/sobrescreve `~/.wezterm.lua`.
- A gravação passa por `guard::path` (confinamento na raiz) e é fail-open:
  falha ⇒ nota no stderr (`aviso: config do WezTerm não foi gravada (<causa>)`),
  o `kira term` segue abrindo o terminal com a config padrão do usuário.

### B.2 Conteúdo (referência)

```lua
-- KIRA: terminal host do KIRA (gerado por `kira term`; não edite à mão)
local wezterm = require 'wezterm'
local config = {}
if wezterm.config_builder then config = wezterm.config_builder() end

-- Tema alinhado ao src/tui/theme.rs (paleta do KIRA)
config.color_scheme = 'KIRA'  -- sobrescrito abaixo se o termo não achar

-- Fonte: monoespaçada com cobertura dos glifos do dashboard; KIRA_GLYPHS=ascii
-- garante fallback sem glifo especial (tui/glyph.rs)
config.font = wezterm.font_with_fallback { 'Cascadia Mono', 'JetBrains Mono', 'Consolas' }
config.font_size = 12.0

-- default_cwd não fixa nada: o `kira term` já passa --cwd; aqui só o fallback
-- Keybinds espelham as teclas de ação do dashboard (ADR-0033: s/t/d + confirmação)
config.keys = {
  { key = 's', mods = 'CTRL', action = wezterm.action.SendString 'kira scan' },
  -- … (as teclas reais são definidas no PR, casadas com tui/keymap.rs)
}
return config
```

O conteúdo real é definido no PR casando com `tui/theme.rs` e `tui/keymap.rs`
(uma origem, como o `triage_prompt_id()` do PR7). O texto acima é rascunho.

### B.3 Testes (B)

- **Golden de texto:** `tests/term_config_fixtures.rs` compara o `wezterm.lua`
  embutido (`include_str!`) com um dourado byte a byte (LF fixado no
  `.gitattributes`), mesma técnica dos prompts (PR6/PR7).
- **Prova de isolamento:** o teste confirma que `write_config` NUNCA toca
  `~/.wezterm.lua` (usa `KIRA_STORE_DIR`/dir temporário; o `~` do teste é um
  sandbox) e que o conteúdo gravado em `.kira/wezterm.lua` é idêntico ao bundled.

---

## Degrau C — mux (registrado, não implementado)

Contrato futuro (para quando A+B estiverem aceitos e a TUI estável):

- `kira term --pane` ou um subcomando dedicado (`kira term --mux`) usa
  `wezterm cli spawn --pane-id <id> -- kira triage <id>` para abrir N panes em
  paralelo; um processo filho por pane, trilha por filho.
- Resolução idêntica a A (`KIRA_WEZTERM_BIN` > PATH), decisão por exit code,
  **nunca** parse de saída localizada do `wezterm cli`.
- Pré-condição: (1) A+B aceitos pelo dono; (2) gate de medição da TUI estável
  (o paralelismo não pode quebrar o determinismo da trilha).

---

## Fronteiras de segurança (herdadas, sem exceção)

1. **Nenhum segredo em argv** do spawn do WezTerm (só `cwd`/raiz + comando alvo)
   nem no `wezterm.lua` (D3/D4 do ADR).
2. **KIRA nunca baixa/instala o WezTerm** (D7) — binário é do usuário, resolvido
   no PATH.
3. **`kira term` é read-only no mundo** — sem Azure/git remoto, sem LLM, sem rede.
4. Escrita local restrita a `<root>/.kira/wezterm.lua`, confinada por
   `guard::path`; fail-open (nota, nunca erro fatal).

## PRs e sequência (um item = um PR)

| PR | Item | Gate |
|---|---|---|
| **PR-wezterm-1** | Degrau A: `src/term/mod.rs` + `Command::Term` + resolução/spawn + trilha + e2e shim | gates padrão (fmt/clippy/test/build/CI 3 SOs) |
| **PR-wezterm-2** | Degrau B: `src/term/wezterm.lua` (include_str) + `write_config` + golden de texto + prova de isolamento do `~/.wezterm.lua` | gates padrão |
| **PR-wezterm-3** (futuro) | Degrau C: mux (`wezterm cli`) — só após A+B aceitos + TUI estável | gates padrão + e2e de panes com shim |

Ordem: A → B → C. A e B são independentes o bastante para entrarem em PRs
separados (A abre o terminal; B dá o tema/teclas). C é item de backlog.

## Gates (todo PR, inalterados)

```
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
cargo build
GitHub Actions CI (ubuntu/macos/windows)
```

## Fora de escopo (rejeitado-por-agora)

- Baixar/empacotar o WezTerm com o KIRA (D7).
- Reescrever a TUI do KIRA sobre a engine de renderização do WezTerm.
- Parsear a saída do `wezterm cli` (texto localizado) — sempre exit code.
