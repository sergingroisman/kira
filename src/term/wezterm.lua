-- KIRA: config do terminal host (gravada por `kira term`, ADR-0047).
-- Este arquivo é DADO gerado — o `kira term` o regrava a cada execução.
-- Para ajustes permanentes, use o seu wezterm.lua de sempre: este arquivo
-- vive em .kira/ e NUNCA toca o ~/.wezterm.lua do dono.
--
-- Por que este arquivo é mínimo (decisão registrada no PR wezterm-2):
-- - paleta: o dashboard do KIRA se ADAPTA ao terminal (NO_COLOR/TERM,
--   src/tui/theme.rs). Forçar um color_scheme aqui derrubaria a paleta
--   da casa — a cor é do terminal do dono, não do KIRA.
-- - teclas: as teclas do dashboard são SIMPLES, lidas do stdin
--   (q j k g r i f m / ? s t d o, src/tui/keymap.rs). Elas passam pelo
--   WezTerm sem nenhum mapeamento — mapeá-las aqui duplicaria origem.

local wezterm = require 'wezterm'
local config = wezterm.config_builder and wezterm.config_builder() or {}

-- Fonte: monoespaçada com fallback (o fallback evita quadradinho quando a
-- primeira não existe). KIRA_GLYPHS=ascii no ambiente cobre terminal sem
-- glifo especial (tui/glyph.rs).
config.font = wezterm.font_with_fallback { 'Cascadia Mono', 'JetBrains Mono', 'Consolas' }
config.font_size = 12.0

-- Janela limpa: a TUI do KIRA é o conteúdo.
config.hide_tab_bar_if_only_one_tab = true
config.window_padding = { left = 8, right = 8, top = 4, bottom = 4 }

return config
