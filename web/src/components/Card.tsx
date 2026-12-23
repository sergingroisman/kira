/**
 * Card — moldura base dos 8 corpos.
 *
 * Origem:
 * - Design (ux.md §4): moldura 1px, raio 12, fundo --surface-sunken.
 * - Design (ux.md §4): barra de tom 2px no topo (crit/wait/done/neutral).
 * - Design (ux.md §4): rodapé 30px = fato calculado + 1 verbo.
 * - Legado: Card.tsx antigo tinha title/meta genéricos — agora tem bar/footer.
 */

import type { ReactNode } from 'react'
import styles from './Card.module.css'

type CardProps = {
  children: ReactNode
  tone?: 'crit' | 'wait' | 'done' | 'neutral'
  footerFact?: string
  footerVerb?: string
  onVerbClick?: () => void
  className?: string
}

export function Card({
  children,
  tone = 'neutral',
  footerFact,
  footerVerb,
  onVerbClick,
  className,
}: CardProps) {
  const barClass = {
    crit: styles.barCrit,
    wait: styles.barWait,
    done: styles.barDone,
    neutral: styles.barNeutral,
  }[tone]

  return (
    <section className={`${styles.card} ${className ?? ''}`.trim()}>
      {/* Barra de tom no topo — 2px na cor do estado */}
      <div className={`${styles.bar} ${barClass}`} />

      {/* Corpo do card */}
      <div className={styles.body}>{children}</div>

      {/* Rodapé: fato calculado + 1 verbo (nunca 2 ações) */}
      {footerFact || footerVerb ? (
        <footer className={styles.footer}>
          {footerFact ? <span className={styles.footerFact}>{footerFact}</span> : null}
          {footerVerb ? (
            <button type="button" className={styles.footerVerb} onClick={onVerbClick}>
              {footerVerb}
            </button>
          ) : null}
        </footer>
      ) : null}
    </section>
  )
}
