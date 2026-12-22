import type { CSSProperties } from 'react'
import { Mascot } from './Mascot'
import styles from './Logo.module.css'

/** mínimos medidos na arte: lockup com a marca a 20 px, símbolo a 24 px */
export const LOCKUP_MIN_HEIGHT = 20
export const SYMBOL_MIN_HEIGHT = 24

/** respiro da marca: 0,25 da altura, nos quatro lados */
const CLEAR_SPACE = 0.25

/** corpo do wordmark em relação à altura da marca: 38 px para 65 px */
const WORDMARK_SCALE = 0.58

type LogoProps = {
  variant?: 'lockup' | 'symbol'
  /** altura da marca em px; abaixo do mínimo é elevada ao mínimo */
  height?: number
  tone?: 'light' | 'dark'
  /** aplica o respiro de 0,25 H como padding, para provar a área livre */
  clearSpace?: boolean
  className?: string
}

/**
 * A marca do KIRA: o pato com o chevron `>` no bico e o wordmark `kira_`.
 *
 * O `_` laranja é o único cursor da marca — ele não é desenhado no mascote.
 * O wordmark é Inter 700 com -0,045em: a mesma família do texto do app, então
 * a identidade fica em duas famílias (Inter + JetBrains Mono).
 */
export function Logo({
  variant = 'lockup',
  height = 32,
  tone = 'light',
  clearSpace = false,
  className,
}: LogoProps) {
  const min = variant === 'symbol' ? SYMBOL_MIN_HEIGHT : LOCKUP_MIN_HEIGHT
  const mark = Math.max(min, Math.round(height))
  const gap = Math.round(mark * CLEAR_SPACE)

  const style = {
    '--logo-mark': `${mark}px`,
    '--logo-gap': `${gap}px`,
    '--logo-word': `${(mark * WORDMARK_SCALE).toFixed(1)}px`,
    padding: clearSpace ? `${gap}px` : undefined,
  } as CSSProperties

  return (
    <span
      className={`${styles.logo} ${tone === 'dark' ? styles.dark : ''} ${className ?? ''}`.trim()}
      style={style}
      role="img"
      aria-label="Kira"
    >
      <Mascot variant="flat" height={mark} label="" />
      {variant === 'lockup' ? (
        <span className={styles.word} aria-hidden="true">
          kira<span className={styles.cursor}>_</span>
        </span>
      ) : null}
    </span>
  )
}
