import styles from './DuckPixel.module.css'

/**
 * Pixel art do patinho, transcrita da arte aprovada célula por célula.
 *
 * Cada path é um conjunto de retângulos de 1×1 (`M x y h w v1 h-w z`), então a
 * grade é a fonte de verdade e o SVG só a desenha. `shape-rendering: crispEdges`
 * impede o antialiasing de sujar a borda das células.
 *
 * Regras da marca que este arquivo carrega (ver canvas kira-ux-2027, nó AA):
 * - o olho nunca some: 2×2 na grade de 32, 1 px na de 16;
 * - o chevron `>` do bico só existe a partir da grade de 32 — em 16 o bico é sólido;
 * - o cursor `_` NÃO faz parte do desenho: ele vive no wordmark.
 */

type Grid = {
  cols: number
  rows: number
  body: string
  shade: string
  beak: string
  /** chevron do bico; vazio na grade de 16 */
  chevron: string
  eye: string
}

const GRID_32: Grid = {
  cols: 32,
  rows: 30,
  body:
    'M13 2h7v1h-7z M12 3h9v1h-9z M11 4h11v1h-11z M10 5h13v1h-13z M10 6h8v1h-8z M20 6h3v1h-3z ' +
    'M9 7h9v1h-9z M20 7h1v1h-1z M9 8h9v1h-9z M20 8h1v1h-1z M10 9h11v1h-11z M10 10h11v1h-11z ' +
    'M10 11h11v1h-11z M11 12h10v1h-10z M2 13h2v1h-2z M11 13h10v1h-10z M2 14h5v1h-5z M8 14h14v1h-14z ' +
    'M2 15h21v1h-21z M2 16h21v1h-21z M2 17h4v1h-4z M10 17h14v1h-14z M2 18h4v1h-4z M7 18h6v1h-6z ' +
    'M14 18h1v1h-1z M17 18h7v1h-7z M2 19h3v1h-3z M8 19h3v1h-3z M17 19h7v1h-7z M3 20h3v1h-3z ' +
    'M17 20h7v1h-7z M3 21h4v1h-4z M16 21h8v1h-8z M4 22h4v1h-4z M15 22h8v1h-8z M5 23h18v1h-18z ' +
    'M6 24h16v1h-16z M8 25h12v1h-12z M9 28h1v1h-1z',
  shade:
    'M18 6h2v1h-2z M18 7h2v1h-2z M18 8h2v1h-2z M21 12h1v1h-1z M6 17h4v1h-4z M6 18h1v1h-1z ' +
    'M13 18h1v1h-1z M15 18h2v1h-2z M5 19h3v1h-3z M11 19h6v1h-6z M6 20h11v1h-11z M7 21h9v1h-9z ' +
    'M8 22h7v1h-7z M11 26h1v1h-1z M15 26h2v1h-2z',
  beak:
    'M21 7h4v1h-4z M21 8h1v1h-1z M24 8h2v1h-2z M21 9h3v1h-3z M25 9h2v1h-2z M21 10h2v1h-2z ' +
    'M24 10h3v1h-3z M21 11h5v1h-5z M22 12h2v1h-2z M9 26h2v1h-2z M17 26h1v1h-1z M9 27h5v1h-5z ' +
    'M15 27h6v1h-6z M10 28h4v1h-4z M16 28h5v1h-5z',
  chevron: 'M22 8h2v1h-2z M24 9h1v1h-1z M23 10h1v1h-1z',
  eye: 'M16 6h2v2h-2z',
}

const GRID_16: Grid = {
  cols: 16,
  rows: 15,
  body:
    'M6 1h4v1h-4z M5 2h6v1h-6z M5 3h4v1h-4z M5 4h4v1h-4z M5 5h5v1h-5z M1 6h1v1h-1z M5 6h6v1h-6z ' +
    'M1 7h10v1h-10z M1 8h11v1h-11z M1 9h2v1h-2z M4 9h2v1h-2z M8 9h4v1h-4z M1 10h2v1h-2z ' +
    'M8 10h4v1h-4z M2 11h3v1h-3z M6 11h6v1h-6z M3 12h8v1h-8z M7 13h1v1h-1z',
  shade:
    'M9 3h3v1h-3z M9 4h2v1h-2z M10 5h1v1h-1z M3 9h1v1h-1z M6 9h2v1h-2z M3 10h5v1h-5z ' +
    'M5 11h1v1h-1z M6 13h1v1h-1z',
  beak: 'M11 4h2v1h-2z M11 5h2v1h-2z M4 13h2v1h-2z M8 13h2v1h-2z',
  chevron: '',
  eye: 'M8 3h1v1h-1z',
}

export type DuckPixelProps = {
  /** grade nativa: 32×30 (mestre, app e favicon) ou 16×15 (terminal) */
  grid?: 16 | 32
  /** altura em px; arredonda para múltiplo inteiro da grade */
  height?: number
  /** uma cor chapada e sem olho: carimbo, impressão, favicon de uma cor */
  mono?: boolean
  /** fecha o olho a cada 2,8 s */
  blink?: boolean
  /** rótulo acessível; vazio deixa o desenho decorativo */
  label?: string
  className?: string
}

export function DuckPixel({
  grid = 32,
  height = 30,
  mono = false,
  blink = false,
  label,
  className,
}: DuckPixelProps) {
  const art = grid === 16 ? GRID_16 : GRID_32
  // escala só em múltiplo inteiro: pixel cortado deixa de ser pixel
  const scale = Math.max(1, Math.round(height / art.rows))
  const h = art.rows * scale
  const w = art.cols * scale

  const body = mono ? 'currentColor' : 'var(--color-yellow)'
  const shade = mono ? 'currentColor' : 'var(--color-yellow-deep)'
  const beak = mono ? 'currentColor' : 'var(--color-orange)'

  return (
    <svg
      className={`${styles.duck} ${className ?? ''}`.trim()}
      width={w}
      height={h}
      viewBox={`0 0 ${art.cols} ${art.rows}`}
      shapeRendering="crispEdges"
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <path fill={body} d={art.body} />
      <path fill={shade} d={art.shade} />
      <path fill={beak} d={art.beak} />
      {mono ? null : (
        <>
          {art.chevron ? <path fill="var(--color-ink)" d={art.chevron} /> : null}
          <g className={blink ? styles.eye : undefined}>
            <path fill="var(--color-ink)" d={art.eye} />
          </g>
        </>
      )}
    </svg>
  )
}
