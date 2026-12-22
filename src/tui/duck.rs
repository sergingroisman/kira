//! O pato de borracha (TUI-01): mascote determinístico do dashboard.
//!
//! O que ele É: feedback de atividade real. Os estados saem de eventos que
//! o KIRA observou ([`crate::tui::activity`] — spawn, linhas e exit do
//! filho), e a animação é função pura do tick: o mesmo tick desenha o
//! mesmo frame, a mesma regra do [`crate::tui::spinner`]. O que ele NUNCA
//! é (persona §7): barra de progresso, contador ou spinner eterno — o pato
//! não sabe "quanto falta", porque ninguém sabe.
//!
//! Duas artes, uma fonte de verdade cada (ADR-0048):
//!
//! - [`Duck::art`] — a arte de 7 bits do TUI-01, para o modo
//!   `KIRA_GLYPHS=ascii` e para console de fábrica. Carrega as marcas de
//!   estado (`!` do alerta, `?` do pensamento).
//! - [`pixel_art`] — a grade 16 × 15 APROVADA no canvas `kira-ux-2027`
//!   (nó Z), desenhada em meio-bloco quando o terminal aceita bloco
//!   Unicode. É a mesma arte do app web, célula por célula.
//!
//! Seed = FNV-1a 64 da raiz do projeto (o MESMO algoritmo do fingerprint
//! do scan, [`crate::store::fnv1a64`]), padrão do companheiro do
//! openclaude (apêndice 10.3 do plano). No MVP o seed decide a expressão
//! do olho e a fase inicial da animação — o `pick(EYES)`/`rollRarity`
//! completo fica como evolução, e o ponto de encaixe é [`Duck::eye`].

/// O estado do pato — SEMPRE dirigido por evento real (ver [`crate::tui::activity`]).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum DuckState {
    /// Nenhum filho rodando (ou o último terminou bem).
    #[default]
    Idle,
    /// Julgamento em curso (o `triage` fala com o modelo local).
    Pensando,
    /// O `scan` está interrogando a stack.
    Pesquisando,
    /// Trabalho de montagem (o `pr draft` juntando evidência).
    Trabalhando,
    /// Algo pede atenção (exit ≠ 0 ou critical novo na saída real).
    Alerta,
}

impl DuckState {
    /// Rótulo humano do estado (o mesmo texto do feed — uma só voz).
    pub const fn label(self) -> &'static str {
        match self {
            Self::Idle => "em repouso",
            Self::Pensando => "pensando…",
            Self::Pesquisando => "pesquisando stack…",
            Self::Trabalhando => "trabalhando…",
            Self::Alerta => "alerta!",
        }
    }
}

/// FNV-1a 64 da raiz do projeto — o seed do companheiro. Mesmo algoritmo
/// da casa ([`crate::store::fnv1a64`]): mesma entrada, mesmo pato.
#[must_use]
pub fn seed_from_root(root: &str) -> u64 {
    crate::store::fnv1a64(root.as_bytes())
}

/// Olhos possíveis, escolhidos pelo seed (o `pick(EYES)` mínimo).
const EYES: [char; 3] = ['o', 'O', '*'];

/// Olho de piscar (frame com a pálpebra fechada, literal em todo seed).
/// O literal vive na arte; a constante é o nome do glifo nos testes.
#[cfg(test)]
const BLINK_EYE: char = '-';

/// Uma célula da grade 16 × 15 aprovada.
///
/// As classes vêm da arte do canvas (nó Z): corpo, sombra da asa e da
/// mandíbula, bico/pés e tinta do olho. A COR é resolvida no widget — aqui a
/// verdade é só a GEOMETRIA, para o desenho ser testável sem terminal.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Pixel {
    /// Fora do bicho (fundo).
    Empty,
    /// Corpo do pato.
    Body,
    /// Sombra da asa e da mandíbula superior.
    Shade,
    /// Bico e pés (laranja na arte grande).
    Beak,
    /// Olho.
    Ink,
}

impl Pixel {
    /// Letra da grade → célula. Letra desconhecida é fundo: arte com typo
    /// aparece como buraco no teste de silhueta, nunca como pânico em runtime.
    const fn from_letter(letter: u8) -> Self {
        match letter {
            b'b' => Self::Body,
            b's' => Self::Shade,
            b'o' => Self::Beak,
            b'k' => Self::Ink,
            _ => Self::Empty,
        }
    }
}

/// Largura da grade aprovada, em pixels.
pub const PIXEL_COLS: usize = 16;
/// Altura da grade aprovada, em pixels.
pub const PIXEL_ROWS: usize = 15;
/// Largura da arte de 7 bits do TUI-01, em células de terminal.
///
/// É a linha MAIS LARGA, não a do bico: o frame de repouso com a água espalhada
/// (`~~~ ~ ~ ~~`) tem 10 células. Reservar menos corta a água em silêncio.
pub const ASCII_COLS: usize = 10;
/// Altura da arte de 7 bits do TUI-01, em células de terminal.
pub const ASCII_ROWS: usize = 5;

/// A ARTE APROVADA, transcrita célula a célula do arquivo do canvas
/// (`kira-ux-2027`, nó Z — `kira-px-16.png`, 16 × 15).
///
/// `b` corpo · `s` sombra · `o` bico e pés · `k` olho · `.` vazio.
///
/// Duas coisas aqui são decisão de marca, não descuido:
///
/// 1. **os pés são assimétricos** (`....oosboo`): o pé esquerdo tem sombra e
///    corpo, o direito é só bico. É o arquivo original — aprovado assim;
/// 2. **o cursor `_` não entra**: na arte grande ele existia solto à direita
///    do bico e foi removido (ADR-0048); ele vive no wordmark.
const PIXEL: [&str; PIXEL_ROWS] = [
    "................",
    "......bbbb......",
    ".....bbbbbb.....",
    ".....bbbksss....",
    ".....bbbbssoo...",
    ".....bbbbbsoo...",
    ".b...bbbbbb.....",
    ".bbbbbbbbbb.....",
    ".bbbbbbbbbbb....",
    ".bbsbbssbbbb....",
    ".bbsssssbbbb....",
    "..bbbsbbbbbb....",
    "...bbbbbbbb.....",
    "....oosboo......",
    "................",
];

/// Linha e coluna do olho na grade (a do bico, uma célula antes da sombra).
const EYE_CELL: (usize, usize) = (3, 8);

/// Um piscar a cada N ticks, com o olho fechado por [`BLINK_TICKS`] ticks.
///
/// Não reaproveita o `period` dos frames: lá o "frame fechado" dura um período
/// inteiro (12 ticks ≈ 2 s), o que num olho de 1 célula parece sono, não piscar.
const BLINK_EVERY: u64 = 96;
/// Quantos ticks o olho fica fechado (curto de propósito).
const BLINK_TICKS: u64 = 2;

/// A arte aprovada, sem animação: fonte de verdade da geometria.
///
/// Pura e sem estado — é o que os testes de fidelidade comparam com o canvas.
#[must_use]
pub fn pixel_art() -> [[Pixel; PIXEL_COLS]; PIXEL_ROWS] {
    let mut grid = [[Pixel::Empty; PIXEL_COLS]; PIXEL_ROWS];
    for (row, line) in PIXEL.iter().enumerate() {
        for (col, letter) in line.bytes().take(PIXEL_COLS).enumerate() {
            grid[row][col] = Pixel::from_letter(letter);
        }
    }
    grid
}

/// O pato: estado + seed do projeto.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Duck {
    /// Estado dirigido por evento real.
    pub state: DuckState,
    /// FNV-1a da raiz do projeto (o mesmo para sempre, por projeto).
    pub seed: u64,
}

impl Duck {
    /// Pato em repouso para o projeto dado.
    #[must_use]
    pub fn idle(seed: u64) -> Self {
        Self {
            state: DuckState::Idle,
            seed,
        }
    }

    /// Pato num estado dado.
    #[must_use]
    pub const fn new(state: DuckState, seed: u64) -> Self {
        Self { state, seed }
    }

    /// O olho deste pato — a variante que o seed escolheu.
    #[must_use]
    pub fn eye(self) -> char {
        EYES[(self.seed % EYES.len() as u64) as usize]
    }

    /// Fase inicial da animação (também do seed — o mesmo projeto
    /// começa o piscar no mesmo ponto, para sempre).
    fn phase(self) -> u64 {
        (self.seed >> 32) % 4
    }

    /// As linhas do frame deste tick. Função pura: mesmo
    /// `(estado, seed, tick)` = mesmas linhas, byte a byte.
    #[must_use]
    pub fn art(self, tick: u64) -> Vec<String> {
        let frames = frames(self.state);
        let period = period(self.state);
        // A fase do seed entra no índice: dois projetos de patos
        // diferentes não piscam sincronizados (mesma entrada de tick,
        // porém, dá o mesmo frame — o determinismo é do tick, não do
        // relógio).
        let index = ((tick / period) + self.phase()) % frames.len() as u64;
        let frame = frames[(index as usize) % frames.len()];
        let eye = self.eye().to_string();
        frame.iter().map(|line| line.replace('@', &eye)).collect()
    }

    /// A grade deste tick: a arte aprovada, com o olho fechado no tick de
    /// piscar. Função pura, como [`Duck::art`].
    #[must_use]
    pub fn pixel(self, tick: u64) -> [[Pixel; PIXEL_COLS]; PIXEL_ROWS] {
        let mut grid = pixel_art();
        if self.pixel_blinks(tick) {
            let (row, col) = EYE_CELL;
            // Olho fechado = a célula volta a ser corpo: o desenho não muda
            // de tamanho, só perde o buraco. Nada de pálpebra inventada.
            grid[row][col] = Pixel::Body;
        }
        grid
    }

    /// O olho fecha neste tick? Função pura do tick e da fase do seed.
    #[must_use]
    pub fn pixel_blinks(self, tick: u64) -> bool {
        (tick.wrapping_add(self.phase())) % BLINK_EVERY < BLINK_TICKS
    }
}

/// Frames por estado. `@` = olho (trocado pela variante do seed); frame
/// com `-` literal é pálpebra fechada (o piscar). Toda linha é de 7 bits.
const IDLE_FRAMES: [&[&str]; 2] = [
    &[
        "    __   ",
        " <(@ )___",
        "  ( ._\\  ",
        "   `---' ",
        " ~  ~~~ ~",
    ],
    &[
        "    __   ",
        " <(- )___",
        "  ( ._\\  ",
        "   `---' ",
        "~~~ ~ ~ ~~",
    ],
];

const PENSANDO_FRAMES: [&[&str]; 2] = [
    &[
        " o  __   ",
        " <(@ )___",
        "  ( ._\\  ",
        "   `---' ",
        " ~  ~~~ ~",
    ],
    &[
        "  ? __   ",
        " <(@ )___",
        "  ( ._\\  ",
        "   `---' ",
        " ~~ ~~~ ~",
    ],
];

const PESQUISANDO_FRAMES: [&[&str]; 2] = [
    &[
        "    __   ",
        " <(@ )___",
        "  ( ._\\  ",
        "   `---' ",
        "~~  ~~~~~",
    ],
    &[
        "    __   ",
        " <(O )___",
        "  ( ._\\  ",
        "   `---' ",
        "~~~  ~~~~",
    ],
];

const TRABALHANDO_FRAMES: [&[&str]; 2] = [
    &[
        "    __   ",
        " <(@ )___",
        "  ( /_\\  ",
        "   `---' ",
        " ~~~ ~~ ~",
    ],
    &[
        "    __   ",
        " <(@ )___",
        "  ( \\_/  ",
        "   `---' ",
        " ~~ ~~~ ~",
    ],
];

const ALERTA_FRAMES: [&[&str]; 2] = [
    &[
        " !  __   ",
        " <(O )___",
        "  ( ._\\  ",
        "   `---' ",
        "~~ ~~~~~~",
    ],
    &[
        "    __   ",
        " <(O )___",
        "  ( ._\\  ",
        "   `---' ",
        " ~~~~~~~~",
    ],
];

/// Frames do estado.
const fn frames(state: DuckState) -> &'static [&'static [&'static str]] {
    match state {
        DuckState::Idle => &IDLE_FRAMES,
        DuckState::Pensando => &PENSANDO_FRAMES,
        DuckState::Pesquisando => &PESQUISANDO_FRAMES,
        DuckState::Trabalhando => &TRABALHANDO_FRAMES,
        DuckState::Alerta => &ALERTA_FRAMES,
    }
}

/// Ticks por frame do estado: o repouso é lento (piscar), o trabalho
/// rápido (remar). Nunca por frame de relógio — só tick do loop.
const fn period(state: DuckState) -> u64 {
    match state {
        DuckState::Idle => 12,
        DuckState::Pensando => 6,
        DuckState::Pesquisando => 6,
        DuckState::Trabalhando => 3,
        DuckState::Alerta => 3,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tui::glyph::has_special_glyphs;

    fn flat(duck: Duck, tick: u64) -> String {
        duck.art(tick).join("\n")
    }

    #[test]
    fn labels_are_the_single_voice_of_the_feed() {
        assert_eq!(DuckState::Idle.label(), "em repouso");
        assert_eq!(DuckState::Pensando.label(), "pensando…");
        assert_eq!(DuckState::Pesquisando.label(), "pesquisando stack…");
        assert_eq!(DuckState::Trabalhando.label(), "trabalhando…");
        assert_eq!(DuckState::Alerta.label(), "alerta!");
    }

    /// O seed é o FNV-1a da casa — valor de referência (a base do offset
    /// do FNV-1a 64 para a string vazia).
    #[test]
    fn seed_is_the_house_fnv1a() {
        assert_eq!(seed_from_root(""), 0xcbf29ce484222325);
        assert_eq!(seed_from_root("a"), 0xaf63dc4c8601ec8c);
        assert_eq!(seed_from_root("C:\\proj"), seed_from_root("C:\\proj"));
    }

    #[test]
    fn the_seed_picks_the_eye() {
        // O `pick(EYES)` mínimo: seeds consecutivos variam o olho, e o
        // MESMO projeto tem sempre o mesmo olho.
        for (seed, expected) in [(0_u64, EYES[0]), (1, EYES[1]), (2, EYES[2])] {
            assert_eq!(Duck::idle(seed).eye(), expected, "seed {seed}");
        }
        assert_eq!(Duck::idle(9).eye(), Duck::idle(9).eye());
        // E o olho escolhido APARECE no frame (a variante não é decorativa).
        assert!(flat(Duck::idle(1), 0).contains('O'));
    }

    #[test]
    fn same_tick_same_frame_and_the_cycle_wraps() {
        let duck = Duck::idle(7);
        for tick in [0_u64, 5, 11, 12, 999] {
            assert_eq!(flat(duck, tick), flat(duck, tick), "tick {tick}");
        }
        // O ciclo fecha: o tick `n + períodos × frames` volta ao início.
        assert_eq!(flat(duck, 0), flat(duck, 12 * IDLE_FRAMES.len() as u64));
    }

    /// O piscar existe: algum tick do Idle desenha a pálpebra fechada.
    #[test]
    fn idle_blinks() {
        let duck = Duck::idle(7);
        assert!(flat(duck, 0).contains(duck.eye()), "olho aberto");
        assert!(flat(duck, 12).contains(BLINK_EYE), "piscou no frame 2");
    }

    /// O estado muda o desenho: o alerta tem o `!` (em algum frame) e o
    /// pensando tem a bolha `?`.
    #[test]
    fn states_have_their_mark() {
        let alert = flat(Duck::new(DuckState::Alerta, 7), 0);
        assert!(alert.contains('!'), "{alert}");
        // A bolha do pensamento alterna os dois frames (o primeiro frame
        // mostra a bolha pequena `o`, o segundo a `?` maior).
        let small = flat(Duck::new(DuckState::Pensando, 7), 0);
        let big = flat(
            Duck::new(DuckState::Pensando, 7),
            period(DuckState::Pensando),
        );
        assert!(small.contains('?') || big.contains('?'), "{small}");
    }

    /// Gate do modo ASCII na prática: TODO frame de TODO estado é de 7
    /// bits — o pato é o desenho que não vira quadradinho em console
    /// de fábrica.
    #[test]
    fn every_frame_is_seven_bit_art() {
        for state in [
            DuckState::Idle,
            DuckState::Pensando,
            DuckState::Pesquisando,
            DuckState::Trabalhando,
            DuckState::Alerta,
        ] {
            for seed in [0_u64, 1, 2, 0xdead_beef] {
                for tick in [0_u64, 3, 12, 45] {
                    let art = flat(Duck::new(state, seed), tick);
                    assert!(art.is_ascii(), "{state:?} seed {seed} tick {tick}: {art}");
                    assert!(
                        !has_special_glyphs(&art),
                        "{state:?} tem glifo especial: {art}"
                    );
                }
            }
        }
    }

    /// O silhueta tem cara de pato: bico `<(`, olho, corpo e a linha
    /// d'água — a arte é literal, não gerada.
    #[test]
    fn the_classic_silhouette_is_intact() {
        let art = flat(Duck::idle(7), 0);
        assert!(art.contains("<("), "bico: {art}");
        assert!(art.contains("___"), "corpo: {art}");
        assert!(art.contains('~'), "água: {art}");
    }

    /// A grade é 16 × 15 e NENHUMA linha pode ter tamanho diferente: linha
    /// curta ou longa é arte corrompida, não detalhe a ajustar.
    #[test]
    fn the_approved_grid_is_sixteen_by_fifteen() {
        assert_eq!(PIXEL.len(), PIXEL_ROWS);
        for (row, line) in PIXEL.iter().enumerate() {
            assert_eq!(
                line.chars().count(),
                PIXEL_COLS,
                "linha {row} tem {} células: {line}",
                line.chars().count()
            );
        }
    }

    /// A arte de 7 bits CABE no footprint declarado, e o footprint é a linha
    /// mais larga da arte — reservar menos corta a água em silêncio.
    #[test]
    fn the_ascii_art_fits_the_declared_footprint() {
        let mut widest = 0;
        for state in [
            DuckState::Idle,
            DuckState::Pensando,
            DuckState::Pesquisando,
            DuckState::Trabalhando,
            DuckState::Alerta,
        ] {
            for frame in frames(state) {
                assert_eq!(frame.len(), ASCII_ROWS, "{state:?}: {frame:?}");
                for line in *frame {
                    let width = line.chars().count();
                    assert!(
                        width <= ASCII_COLS,
                        "{state:?}: linha de {width} células passa do footprint: {line}"
                    );
                    widest = widest.max(width);
                }
            }
        }
        assert_eq!(
            widest, ASCII_COLS,
            "a arte real não chega ao footprint declarado"
        );
    }

    /// O olho é UMA célula em (3,8) — a mesma posição do app web.
    #[test]
    fn the_eye_is_one_pixel_at_eight_three() {
        let art = pixel_art();
        assert_eq!(art[EYE_CELL.0][EYE_CELL.1], Pixel::Ink);
        // Só um olho na grade: nada de segundo ponto de tinta.
        let ink = art
            .iter()
            .flatten()
            .filter(|pixel| **pixel == Pixel::Ink)
            .count();
        assert_eq!(ink, 1, "a grade tem {ink} células de tinta");
    }

    /// Os pés são ASSIMÉTRICOS, como no arquivo original (decisão do dono):
    /// o esquerdo tem sombra e corpo, o direito é só bico.
    #[test]
    fn the_feet_are_asymmetric_like_the_original_art() {
        let art = pixel_art();
        let feet = art[13];
        assert_eq!(feet[3], Pixel::Empty);
        assert_eq!(
            [feet[4], feet[5], feet[6], feet[7]],
            [Pixel::Beak, Pixel::Beak, Pixel::Shade, Pixel::Body],
            "pé esquerdo"
        );
        assert_eq!([feet[8], feet[9]], [Pixel::Beak, Pixel::Beak], "pé direito");
        assert_eq!(feet[10], Pixel::Empty);
        // A assimetria é real: o pé esquerdo não é o espelho do direito.
        assert_ne!(
            [feet[4], feet[5], feet[6], feet[7]],
            [feet[9], feet[8], feet[7], feet[6]]
        );
    }

    /// O cursor `_` da arte grande NÃO entra na grade do terminal: ele vive
    /// no wordmark (regra da marca, ADR-0048).
    #[test]
    fn the_grid_carries_no_cursor() {
        let art = pixel_art();
        for (row, line) in art.iter().enumerate() {
            for (col, pixel) in line.iter().enumerate().skip(13) {
                assert_ne!(
                    *pixel,
                    Pixel::Ink,
                    "tinta em ({col},{row}): cursor solto de volta"
                );
            }
        }
    }

    /// A grade desenha o bicho: corpo, bico, sombra e fundo convivem.
    #[test]
    fn the_grid_has_body_beak_shade_and_a_quiet_surround() {
        let art = pixel_art();
        for class in [Pixel::Body, Pixel::Beak, Pixel::Shade] {
            assert!(
                art.iter().flatten().any(|pixel| *pixel == class),
                "{class:?} ausente"
            );
        }
        assert_eq!(art[0][0], Pixel::Empty, "canto superior esquerdo");
        assert_eq!(art[PIXEL_ROWS - 1][PIXEL_COLS - 1], Pixel::Empty);
    }

    /// O piscar é curto e determinístico, e fecha o olho virando corpo.
    #[test]
    fn the_pixel_eye_blinks_briefly_and_purely() {
        let duck = Duck::idle(7); // fase 0
        assert!(duck.pixel_blinks(0), "tick 0 fecha o olho");
        assert!(duck.pixel_blinks(BLINK_TICKS - 1));
        assert!(
            !duck.pixel_blinks(BLINK_TICKS),
            "o olho reabre no tick seguinte"
        );
        assert!(
            !duck.pixel_blinks(BLINK_TICKS + 1),
            "e continua aberto até o próximo ciclo"
        );
        assert!(duck.pixel_blinks(BLINK_EVERY), "o ciclo fecha e volta");

        let closed = duck.pixel(0);
        let open = duck.pixel(BLINK_TICKS);
        assert_eq!(closed[EYE_CELL.0][EYE_CELL.1], Pixel::Body, "olho fechado");
        assert_eq!(open[EYE_CELL.0][EYE_CELL.1], Pixel::Ink, "olho aberto");
        // Fechar o olho não muda mais nada: a arte é a mesma célula por célula.
        let differ = closed
            .iter()
            .flatten()
            .zip(open.iter().flatten())
            .filter(|(a, b)| a != b)
            .count();
        assert_eq!(differ, 1, "o piscar mudou {differ} células");
    }

    /// Dois projetos diferentes não piscam no mesmo tick (a fase do seed).
    #[test]
    fn the_blink_phase_comes_from_the_seed() {
        let a = Duck::idle(7); // fase 0
        let b = Duck::idle(1_u64 << 32); // fase 1
        // A fase desloca a janela do piscar: no tick 1 só o primeiro pisca.
        assert!(a.pixel_blinks(1));
        assert!(!b.pixel_blinks(1));
        // E no tick 0 os dois piscam — a fase muda ONDE, não SE pisca.
        assert!(a.pixel_blinks(0));
        assert!(b.pixel_blinks(0));
    }
}
