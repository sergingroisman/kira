/**
 * FeedLayout — casca de 3 colunas (menu · feed · rail).
 *
 * Origem:
 * - Design (ux.md §2): medidas exatas (216 · 664 · 36 / 440). São lei.
 * - Design (ux.md §3): réguas verticais de 1px separando colunas.
 * - Legado: App.tsx atual tem layout de 2 colunas (Sidebar + main).
 */

import type { ReactNode } from 'react'
import styles from './FeedLayout.module.css'

type FeedLayoutProps = {
  menu: ReactNode
  feed: ReactNode
  rail: ReactNode
}

export function FeedLayout({ menu, feed, rail }: FeedLayoutProps) {
  return (
    <div className={styles.layout}>
      <div className={styles.menu}>{menu}</div>
      <div className={styles.feed}>{feed}</div>
      <div className={styles.rail}>{rail}</div>
    </div>
  )
}
