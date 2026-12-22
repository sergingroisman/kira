# ADR-0048 — Arte do mascote no terminal: grade aprovada em meio-bloco, 7 bits no ASCII

- **Status**: proposto — aguarda aceite do dono · **Data**: 22/dez/2026
- **Relaciona**: ADR-0046 (mascote e feed de atividade) · ADR-0036 (camada visual,
  `KIRA_GLYPHS=ascii`) · canvas `kira-ux-2027` (nós Z e AA)

## Contexto

O canvas fechou a arte do patinho em duas grades: **16 × 15** (terminal) e 32 × 30
(app e favicon). Até aqui o TUI-01 desenhava uma arte de 7 bits própria
(`<(o )___`), pelo argumento do ADR-0046 D2: **um conjunto para os dois modos de
glifo**, porque bloco (`█`, `▀`) some em console de fábrica. O argumento continua
verdadeiro — é ele que sustenta o `KIRA_GLYPHS=ascii`.

O que mudou: a grade de 16 × 15 é a **marca aprovada**. O terminal é a primeira
tela que o dev vê do produto, e um pato que não é o pato do produto gasta a única
chance de a marca aparecer.

## Decisão

1. **Duas artes, escolhidas pelo modo de glifo.** Unicode desenha a grade 16 × 15
   aprovada; ASCII desenha a arte de 7 bits do TUI-01, que fica **intacta** no
   arquivo (frames, olho do seed e marcas de estado).
2. **Meio-bloco é o que torna o pixel quadrado.** Célula de terminal é ~2:1, então
   cada célula carrega dois pixels: `▀` com `fg` na metade de cima e `bg` na de
   baixo, `▄` quando só a de baixo existe. As 15 linhas de pixel viram **8 células**
   de altura — cabem na faixa do overlay, e a faixa passa a ser medida por
   `widgets::duck::footprint(glyphs)` em vez de um `5` literal.
3. **O olho é BURACO, não tinta.** A paleta do dashboard não tem preto nem laranja
   de desenho. Corpo = `palette.duck`; sombra da asa e da mandíbula = `palette.rule`;
   olho = fundo. Assim `mono()` não perde o desenho (a forma carrega o bicho) e o
   buraco do olho aparece em qualquer fundo de painel.
4. **O bico não tem cor própria no terminal.** Sem laranja na paleta, ele entra na
   cor do corpo: quem desenha é a silhueta — exatamente o uso da variante de uma
   cor do canvas.
5. **A animação continua pura sobre o tick.** O olho fecha por 2 ticks a cada 96,
   com fase do seed (dois projetos não piscam juntos). Não reaproveita o `period`
   dos frames: um período inteiro de olho fechado (12 ticks) parece sono, não
   piscar.

## Consequências

- Positivas: a marca do produto e a do terminal são a MESMA arte, célula por célula
  (os testes comparam com a grade do canvas); o modo ASCII continua sem glifo
  especial e com as marcas de estado; a faixa do mascote perdeu o número mágico.
- Negativas: em Unicode as marcas de estado (`!` do alerta, `?` do pensamento) **não**
  existem na grade aprovada — o estado fica no rótulo do feed e no título do overlay
  (`exec_status_label`). Variantes de estado para a grade exigiriam arte nova e
  outro ADR.
- Neutras: os **pés assimétricos** do arquivo original ficam como estão (decisão do
  dono em 22/dez/2026); o cursor `_` não entra na grade — ele vive no wordmark.

## Testes que fixam a decisão

- `tui::duck::tests::the_approved_grid_is_sixteen_by_fifteen`
- `tui::duck::tests::the_eye_is_one_pixel_at_eight_three`
- `tui::duck::tests::the_feet_are_asymmetric_like_the_original_art`
- `tui::duck::tests::the_grid_carries_no_cursor`
- `tui::duck::tests::the_pixel_eye_blinks_briefly_and_purely`
- `tui::duck::tests::the_blink_phase_comes_from_the_seed`
- `tui::duck::tests::the_ascii_art_size_matches_the_declared_footprint`
- `tui::widgets::duck::tests::the_footprint_follows_the_glyph_mode`
- `tui::widgets::duck::tests::the_ascii_art_lands_in_the_buffer_without_special_glyph`
- `tui::widgets::duck::tests::unicode_mode_draws_the_grid_in_half_blocks`
- `tui::widgets::duck::tests::the_eye_is_a_hole_and_the_body_is_painted`
- `tui::widgets::duck::tests::mono_keeps_the_drawing_in_place`
