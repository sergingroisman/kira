//! Widget do pato (TUI-01): pinta o mascote no buffer, cor por classe.
//!
//! DUAS ARTES, escolhidas pelo conjunto de glifos da sessão (ADR-0048):
//!
//! - **Unicode** → a grade 16 × 15 aprovada no canvas, desenhada em
//!   MEIO-BLOCO: cada célula carrega dois pixels (superior no `fg`, inferior no
//!   `bg`), então o pixel sai quadrado — célula de terminal é duas vezes mais
//!   alta que larga. Sem isso a arte de 16 × 15 viraria 15 linhas de bicho
//!   esticado e não caberia na faixa do overlay.
//! - **ASCII** (`KIRA_GLYPHS=ascii`) → a arte de 7 bits do TUI-01, INTACTA. O
//!   modo ASCII promete zero glifo especial, e meio-bloco (`▀`) é bloco: a
//!   grade não pode ser desenhada nele sem quebrar o contrato.
//!
//! A cor é semântica da casa, nunca decoração: corpo e bico usam a cor do pato,
//! a sombra da asa usa a cor de régua, e o OLHO É UM BURACO — não tinta. A
//! informação nunca mora só na cor: em `mono()` o desenho continua completo
//! (a forma carrega o bicho) e o buraco do olho aparece em qualquer fundo.

use ratatui::buffer::Buffer;
use ratatui::layout::Rect;
use ratatui::style::{Color, Style};

use crate::tui::duck::{ASCII_COLS, ASCII_ROWS, Duck, PIXEL_COLS, PIXEL_ROWS, Pixel};
use crate::tui::glyph::{Glyphs, Mode};
use crate::tui::theme::Palette;

/// Metade superior da célula (um pixel em cima, outro embaixo).
const UPPER: &str = "▀";
/// Metade inferior da célula (só o pixel de baixo existe).
const LOWER: &str = "▄";

/// Quantas células de terminal o pato ocupa, no modo de glifo dado.
///
/// O chamador usa isto para reservar a faixa e não deixar o log sob o mascote.
/// A grade de 15 linhas de pixel pede 8 células (a última só com a metade
/// superior); a arte de 7 bits pede 9 × 5.
#[must_use]
pub const fn footprint(glyphs: Glyphs) -> (u16, u16) {
    match glyphs.mode() {
        Mode::Unicode => (PIXEL_COLS as u16, PIXEL_ROWS.div_ceil(2) as u16),
        Mode::Ascii => (ASCII_COLS as u16, ASCII_ROWS as u16),
    }
}

/// Pinta o pato no canto de `area` (o que couber de altura é o que
/// desenha — arte maior que o espaço nunca vira erro).
pub fn render(
    buf: &mut Buffer,
    area: Rect,
    duck: Duck,
    tick: u64,
    palette: Palette,
    glyphs: Glyphs,
) {
    if area.width == 0 || area.height == 0 {
        return;
    }
    match glyphs.mode() {
        Mode::Ascii => render_ascii(buf, area, duck, tick, palette),
        Mode::Unicode => render_pixel(buf, area, duck, tick, palette),
    }
}

/// A arte de 7 bits do TUI-01, linha por linha.
fn render_ascii(buf: &mut Buffer, area: Rect, duck: Duck, tick: u64, palette: Palette) {
    for (row, line) in duck.art(tick).into_iter().enumerate() {
        if row as u16 >= area.height {
            break;
        }
        let y = area.y + row as u16;
        for (col, ch) in line.chars().enumerate() {
            if col as u16 >= area.width {
                break;
            }
            let x = area.x + col as u16;
            buf[(x, y)].set_symbol(&ch.to_string());
            buf[(x, y)].set_style(Style::default().fg(ascii_class_color(ch, palette)));
        }
    }
}

/// A grade aprovada, em meio-bloco.
fn render_pixel(buf: &mut Buffer, area: Rect, duck: Duck, tick: u64, palette: Palette) {
    let grid = duck.pixel(tick);
    for (row, pair) in grid.chunks(2).enumerate() {
        if row as u16 >= area.height {
            break;
        }
        let y = area.y + row as u16;
        let upper_row = pair[0];
        // A última linha de pixel (15) vem sozinha: embaixo não há nada.
        let lower_row = pair.get(1);
        for col in 0..PIXEL_COLS {
            if col as u16 >= area.width {
                break;
            }
            let upper = upper_row[col];
            let lower = lower_row.map_or(Pixel::Empty, |line| line[col]);
            paint_half(buf, area.x + col as u16, y, upper, lower, palette);
        }
    }
}

/// Pinta uma célula com dois pixels. Meio-bloco é o que dá pixel quadrado:
/// `▀` pinta a metade de cima com o `fg` e deixa a de baixo com o `bg`.
fn paint_half(buf: &mut Buffer, x: u16, y: u16, upper: Pixel, lower: Pixel, palette: Palette) {
    let (symbol, fg, bg) = match (color_of(upper, palette), color_of(lower, palette)) {
        // Fundo: a célula é limpa, para não sobrar desenho da tela anterior.
        (None, None) => (" ", Color::Reset, Color::Reset),
        (Some(color), None) => (UPPER, color, Color::Reset),
        (None, Some(color)) => (LOWER, color, Color::Reset),
        (Some(top), Some(bottom)) => (UPPER, top, bottom),
    };
    let cell = &mut buf[(x, y)];
    cell.set_symbol(symbol);
    cell.set_style(Style::default().fg(fg).bg(bg));
}

/// Cor de um pixel. `None` é BURACO: o olho é vazado, então o desenho sobrevive
/// a `mono()` (onde toda cor vira `Reset`) e a qualquer fundo de painel.
const fn color_of(pixel: Pixel, palette: Palette) -> Option<Color> {
    match pixel {
        Pixel::Empty | Pixel::Ink => None,
        // A paleta do dashboard não tem laranja: no terminal o bico entra na
        // cor do corpo e quem desenha o bicho é a SILHUETA (a arte de uma cor
        // do canvas existe exatamente para isto).
        Pixel::Body | Pixel::Beak => Some(palette.duck),
        Pixel::Shade => Some(palette.rule),
    }
}

/// Cor por classe de caractere da arte de 7 bits: `!` é alerta (cor de falha),
/// `?` é a bolha do pensamento (cor de ajuda), `~` é água (cor de régua) e o
/// resto é o pato (cor dele).
fn ascii_class_color(ch: char, palette: Palette) -> Color {
    match ch {
        '!' => palette.failed,
        '?' => palette.help,
        '~' => palette.rule,
        _ => palette.duck,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tui::duck::DuckState;
    use crate::tui::glyph::has_special_glyphs;
    use crate::tui::theme;
    use ratatui::Terminal;
    use ratatui::backend::TestBackend;

    fn draw(
        duck: Duck,
        tick: u64,
        width: u16,
        height: u16,
        palette: Palette,
        glyphs: Glyphs,
    ) -> Terminal<TestBackend> {
        let backend = TestBackend::new(width, height);
        let mut terminal = Terminal::new(backend).unwrap_or_else(|err| panic!("backend: {err}"));
        terminal
            .draw(|frame| {
                let area = frame.area();
                render(frame.buffer_mut(), area, duck, tick, palette, glyphs);
            })
            .unwrap_or_else(|err| panic!("draw: {err}"));
        terminal
    }

    fn render_text(
        duck: Duck,
        tick: u64,
        width: u16,
        height: u16,
        palette: Palette,
        glyphs: Glyphs,
    ) -> String {
        let terminal = draw(duck, tick, width, height, palette, glyphs);
        let buffer = terminal.backend().buffer();
        let mut out = String::new();
        for y in 0..height {
            for x in 0..width {
                out.push(buffer[(x, y)].symbol().chars().next().unwrap_or(' '));
            }
            out.push('\n');
        }
        out
    }

    fn unicode() -> Glyphs {
        Glyphs::new(Mode::Unicode)
    }

    fn ascii() -> Glyphs {
        Glyphs::new(Mode::Ascii)
    }

    #[test]
    fn the_footprint_follows_the_glyph_mode() {
        // 15 linhas de pixel em meio-bloco pedem 8 células; a arte de 7 bits
        // ocupa 10 de largura (a linha d'água) por 5 de altura.
        assert_eq!(footprint(unicode()), (16, 8));
        assert_eq!(footprint(ascii()), (10, 5));
    }

    #[test]
    fn the_duck_is_drawn_deterministically() {
        let duck = Duck::idle(7);
        for glyphs in [unicode(), ascii()] {
            assert_eq!(
                render_text(duck, 0, 20, 8, theme::mono(), glyphs),
                render_text(duck, 0, 20, 8, theme::mono(), glyphs)
            );
        }
    }

    /// Modo ASCII: a arte de 7 bits vai INTEIRA para o buffer e o contrato do
    /// PR-UX1 se mantém — nenhum glifo especial na tela.
    #[test]
    fn the_ascii_art_lands_in_the_buffer_without_special_glyph() {
        let text = render_text(Duck::idle(7), 0, 20, 8, theme::mono(), ascii());
        assert!(text.contains("<("), "bico: {text}");
        assert!(text.contains("___"), "corpo: {text}");
        assert!(text.contains('~'), "água: {text}");
        assert!(
            !has_special_glyphs(&text),
            "glifo especial em ASCII: {text}"
        );
    }

    /// Modo Unicode: a grade aprovada em meio-bloco, e NADA da arte antiga.
    #[test]
    fn unicode_mode_draws_the_grid_in_half_blocks() {
        let text = render_text(Duck::idle(7), 2, 20, 8, theme::colorful(), unicode());
        assert!(
            text.contains(UPPER) || text.contains(LOWER),
            "sem meio-bloco: {text}"
        );
        assert!(!text.contains("<("), "arte de 7 bits vazou: {text}");
        assert!(!text.contains('~'), "água da arte antiga: {text}");
    }

    /// O olho é BURACO (fundo do terminal), não tinta — e o corpo é pintado.
    /// É o que faz o desenho sobreviver a `mono()`.
    #[test]
    fn the_eye_is_a_hole_and_the_body_is_painted() {
        let palette = theme::colorful();
        // tick 2: olho aberto para a fase 0 (ver `Duck::pixel_blinks`).
        let terminal = draw(Duck::idle(7), 2, 16, 8, palette, unicode());
        let buffer = terminal.backend().buffer();
        // Pixel (linha 3, coluna 8) = olho: cai na metade de BAIXO da célula 1.
        let eye = &buffer[(8, 1)];
        assert_eq!(eye.symbol(), UPPER);
        assert_eq!(eye.fg, palette.duck, "metade de cima é corpo");
        assert_eq!(eye.bg, Color::Reset, "metade de baixo é o buraco do olho");
        // Célula com dois pixels de corpo: fundo pintado, sem buraco.
        let body = &buffer[(5, 3)];
        assert_eq!(body.symbol(), UPPER);
        assert_eq!(body.bg, palette.duck, "corpo pinta as duas metades");
    }

    /// Em `mono()` nada vira cor: o desenho continua no lugar (as células
    /// existem), só a tinta é a do terminal.
    #[test]
    fn mono_keeps_the_drawing_in_place() {
        let colorful = render_text(Duck::idle(7), 2, 16, 8, theme::colorful(), unicode());
        let mono = render_text(Duck::idle(7), 2, 16, 8, theme::mono(), unicode());
        assert_eq!(colorful, mono, "a forma não depende da cor");
    }

    #[test]
    fn alert_state_draws_the_mark_in_ascii_mode() {
        let text = render_text(
            Duck::new(DuckState::Alerta, 7),
            0,
            20,
            8,
            theme::mono(),
            ascii(),
        );
        assert!(text.contains('!'), "{text}");
    }

    /// Área pequena demais: desenha o que couber, nunca pânico — nos dois modos.
    #[test]
    fn tiny_area_never_panics() {
        for glyphs in [unicode(), ascii()] {
            for (width, height) in [(1_u16, 1_u16), (0, 0), (4, 2), (12, 5), (16, 8)] {
                let _ = render_text(Duck::idle(7), 3, width, height, theme::mono(), glyphs);
            }
        }
    }
}
