# Marca do KIRA

Fonte única das regras de identidade: cor, tipografia, geometria, as grades do
mascote e o que o terminal desenha. Números aqui são os que o código usa — se o
código divergir deste arquivo, o bug é em um dos dois.

Origem das decisões: canvas `kira-ux-2027` (nós AA e Z), aprovado em
22/dez/2026. Implementação viva: `web/src/styles/tokens.css`,
`web/src/brand/` e `src/tui/duck.rs`.

## 1. Tipografia: duas famílias, fechado

| Papel | Família | Uso |
| --- | --- | --- |
| Interface, display, wordmark | **Inter** | H1, H2, corpo, título, `kira_` |
| Código, números, rótulos | **JetBrains Mono** | comandos, contadores, `t-micro` |

Não existe família de display separada. O papel de display é feito por **peso e
tracking**, não por uma terceira fonte: `.t-h1` é Inter **700** a `-0,03em`
(`--text-h1: 26px`). O wordmark usa mais aperto que o H1 — `-0,045em` — porque é
desenhado, não lido. Poppins saiu do projeto em 22/dez/2026 e não volta.

## 2. Cor

| Token | HEX | Papel |
| --- | --- | --- |
| `--color-yellow` | `#FFC531` | corpo do pato, marca principal |
| `--color-yellow-deep` | `#E9A50F` | sombra (asa, mandíbula) |
| `--color-orange` | `#FF7A1A` | bico, cursor `_` do wordmark |
| `--color-ink` | `#111111` | olho, chevron do bico, texto |
| `--color-cream` | `#FFF9EF` | superfície padrão |

Contraste medido (WCAG):

| Cor | sobre creme | sobre `#111` |
| --- | --- | --- |
| amarelo | 1,51:1 | 11,94:1 |
| amarelo profundo | 2,03:1 | 8,95:1 |
| laranja | 2,49:1 | 7,14:1 |
| tinta | 18,03:1 | — |

**Sobre creme a marca não se sustenta por contraste — se sustenta pela forma.**
O olho em tinta é quem carrega a leitura. Por isso o olho nunca some em nenhuma
variante que não seja a silhueta. No escuro o amarelo chega a 11,94:1 e dispensa
contorno.

## 3. Geometria e mínimos

| Constante | Valor | Por quê |
| --- | --- | --- |
| caixa da marca | `158,5 × 177` | proporção da arte aprovada, sem o cursor |
| `--mark-min` | 24 px | abaixo disso o flat perde olho e chevron |
| `--lockup-min` | 20 px | marca do lockup; wordmark a 0,58 = 11,6 px |
| `--symbol-min` | 24 px | símbolo sozinho |
| respiro | `0,25 × altura` | nos quatro lados, sem exceção |
| corpo do wordmark | `0,58 × altura da marca` | 38 px para uma marca de 65 px |
| tracking do wordmark | `-0,045em` | Inter 700 |

O wordmark é `kira_` — **o `_` é o único cursor da marca** e ele é laranja. O
mascote não desenha cursor; o PNG aprovado ainda tem um `_` solto em x 159–181
de 190, e o CSS corta pela largura do wrapper (`.flat`, `overflow: hidden`) em
vez de reexportar a arte.

## 4. As grades do mascote

O mesmo desenho em três escalas. Cada grade é fonte de verdade em código:
`GRID_32` e `GRID_16` em `web/src/brand/DuckPixel.tsx`, `pixel_art()` em
`src/tui/duck.rs`.

| Grade | Onde | Olho | Bico | Pés |
| --- | --- | --- | --- | --- |
| **32 × 30** (mestre) | app, favicon, docs | 2 × 2 em (16,6) | com chevron `>` em tinta | assimétricos |
| **16 × 15** | terminal | **1 px** em (8,3) | sólido, sem chevron | assimétricos |
| silhueta | carimbo, impressão | ausente | sem detalhe | união em uma cor |

Regras que valem para todas:

- **O olho nunca some** — exceto na silhueta, que é uma cor chapada por definição.
- **O chevron do bico só existe a partir de 32.** Em 16 o bico é sólido: o `>`
  em um pixel vira ruído.
- **Os pés são assimétricos de propósito.** O pé esquerdo não é o espelho do
  direito; simetrizar é regressão de arte, e há teste para isso.
- **Pixel escala só em múltiplo inteiro.** `image-rendering: pixelated` no app,
  `Math.round(height / linhas)` no componente, célula 1:1 no terminal.

## 5. O terminal não é o app

O dashboard é Ratatui, então a marca lá é **outra técnica** para a mesma arte
(ADR-0048):

- **Meio-bloco.** `▀` com `fg` na metade de cima e `bg` na de baixo, `▄` quando
  só a de baixo existe. Célula de terminal é ~2:1, então cada célula carrega dois
  pixels: as 15 linhas viram **8 células** de altura por 16 de largura.
- **O olho é buraco, não tinta.** Corpo em `palette.duck`, sombra em
  `palette.rule`, olho no fundo. Sem preto na paleta do dashboard, o buraco
  resolve e `mono()` não perde o desenho.
- **O bico não tem cor própria** — sem laranja na paleta, ele entra na cor do
  corpo. Quem desenha é a silhueta.
- **`KIRA_GLYPHS=ascii` mantém a arte de 7 bits do TUI-01** (`<(o )___`), 10 × 5
  células, com as marcas de estado (`?`, `!`). A grade de 16 × 15 depende de
  bloco, que some em console de fábrica.
- **Piscar é puro sobre o tick**: olho fechado por 2 ticks a cada 96, fase vinda
  do seed do projeto — dois projetos não piscam juntos.

## 6. Ativos

`web/public/brand/` — o que cada arquivo é e quem usa:

| Arquivo | Conteúdo | Referência |
| --- | --- | --- |
| `kira-duck.png` | arte flat, 190 × 177 (cortada para 158,5) | `Mascot` variante `flat` |
| `kira-px-32.png` | grade 32 × 30 exportada | favicon em `index.html` |
| `kira-px-16.png` | grade 16 × 15 exportada | **sem referência** |
| `kira-px-blink.png` | sprite do piscar | **sem referência** — o piscar é animação CSS no SVG |
| `kira-px-silhouette.png` | silhueta | **sem referência** — a silhueta é o SVG em `mono` |

Os três últimos são exportações que o componente não usa: `DuckPixel` desenha a
grade em SVG, e o SVG é a fonte de verdade. São regeneráveis a partir de
`DuckPixel.tsx` e podem sair do repositório quando alguém confirmar que nenhum
site ou doc externo aponta para eles.

## 7. Proibido

- Terceira família tipográfica, ou display separado do texto.
- HEX, px de espaçamento ou duração soltos em componente — tudo passa por
  `tokens.css`.
- Esticar a arte em escala fracionária.
- Pôr cursor `_` no mascote, ou chevron no bico da grade de 16.
- Trocar a cor do pato por causa do tema: quem muda é a superfície e o wordmark.
- Apagar o olho fora da silhueta.
