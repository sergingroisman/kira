# ADR-0047 — WezTerm como terminal host do KIRA (`kira term` + config + mux registrado)

**Status:** Proposto
**Data:** 2026-11-18

## Contexto

O KIRA é CLI-first com uma TUI Ratatui (`kira dashboard`) que roda em qualquer
terminal. O dono quer o **WezTerm** (baixado e validado nesta sessão —
`WezTerm-windows-20240203-110809-5046fc22.zip`, portátil, com `wezterm-gui.exe`,
`wezterm.exe`, `wezterm-mux-server.exe` e `wezterm.pdb`) como o terminal "de casa"
do KIRA: abrir o dashboard/triagem já no contexto do projeto, com tema e teclas
alinhados. Hoje não há integração — o usuário abre o terminal manualmente.

O WezTerm (MIT, Rust) expõe três superfícies relevantes:

1. **Janela GUI** — `wezterm-gui.exe` (Windows) / `wezterm` (unix).
2. **Janela com cwd + comando** — `wezterm start --cwd DIR -- prog args` abre uma
   janela já posicionada no diretório e rodando o comando (é o veículo natural do
   `kira term`).
3. **Mux** — `wezterm cli spawn` / `wezterm connect` controlam panes/janelas de
   fora do processo (veículo de uma futura paralelização da triagem).

## Decisão

**D1 — Escopo em três degraus; A e B agora, C registrado.**
A: subcomando `kira term` que resolve e spawna o WezTerm no contexto do projeto.
B: `wezterm.lua` do KIRA (tema/keybinds/fonte) versionado e *bundled* no binário.
C: integração com o mux (`wezterm cli`) para panes paralelos — **registrada, não
implementada nesta onda** (pré-condição: A+B aceitos e a TUI estável). Mesma
conduta do ADR-0040: matriz de escalonamento registrada, implementação depois.

**D2 — Resolver antes de spawnar; mesmo contrato do scan/rea/daemon.**
`KIRA_WEZTERM_BIN` (override) > busca no PATH × PATHEXT
(`binresolve::find_on_path`); Windows procura `wezterm-gui.exe`/`wezterm.exe`,
unix `wezterm`. Ausência ⇒ erro acionável ("instale o WezTerm ou aponte
`KIRA_WEZTERM_BIN`") — **nunca spawn cego**. `.cmd`/`.bat` passa pelo wrapper
`cmd /C` (`binresolve::is_cmd_script`). Decisão por exit code; texto localizado do
OS nunca é parseado.

**D3 — `kira term` é read-only no mundo.** Abre o terminal local; nada de
Azure/git remoto, sem LLM, sem rede. Grava trilha (é execução). Nenhum segredo
(PAT/token) entra em argv do spawn — o único dado passado é o `cwd`/raiz e o
comando alvo.

**D4 — Config é bundled e NUNCA substitui a do usuário.** O `wezterm.lua` do KIRA
vive versionado no repo (servido via `include_str!`) e é usado com `--config-file`
explícito (ou gravado em `<root>/.kira/wezterm.lua`, passando por `guard::path`).
O `~/.wezterm.lua` do usuário nunca é tocado. Falha ao ler/gravar a config =
nota, nunca erro fatal (fail-open, como o resto do KIRA).

**D5 — A config espelha o tema e os glifos da TUI.** Cores alinhadas ao
`src/tui/theme.rs`; fonte escolhida para casar com os glifos do dashboard (o
`KIRA_GLYPHS=ascii` de `tui/glyph.rs` já garante fallback sem glifo especial);
keybinds do WezTerm espelham as teclas de ação do dashboard (s/t/d + confirmação,
ADR-0033). A config é dado estático: sem rede, sem LLM, sem escrita fora do
`.kira/`.

**D6 — O mux (C) fica contratado, não codado.** Quando entrar: `wezterm cli
spawn`/`connect` resolvido pelo mesmo `binresolve`, um processo filho por pane,
trilha por filho, decisão por exit code (nunca parse de saída localizada). Item
de backlog com pré-condição explícita.

**D7 — KIRA nunca baixa/instala o WezTerm.** Postura idêntica ao REA ("setup
nunca instala Ghidra"): o binário é do usuário, resolvido no PATH. **Nenhuma
dependência nova no Cargo.toml** — o spawn usa `std::process::Command`, como já
fazem `rea` e `daemon`.

## Consequências

- Positivo: `kira term` entrega o "terminal de casa" num comando (janela já no
  projeto, tema e teclas do KIRA), sem instalação e sem risco ao `~/.wezterm.lua`;
  o mux (C) abre caminho para triagem em panes paralelos.
- Negativo: mais uma ferramenta externa resolvida no PATH (mais um caminho de
  "instale o X" quando ausente); o valor real da config (B) depende de o usuário
  gostar do tema/fonte propostos — que ficam ajustáveis no `wezterm.lua` bundled.
- Neutro: C registrado sem prazo — não bloqueia A/B; o binário do WezTerm nunca é
  distribuído com o KIRA.
