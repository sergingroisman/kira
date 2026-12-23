import type { ReactNode } from 'react'
import styles from './Card.module.css'

type CardProps = {
  title?: string
  meta?: string
  children: ReactNode
  className?: string
  tone?: 'light' | 'dark'
}

export function Card({ title, meta, children, className, tone = 'light' }: CardProps) {
  return (
    <section
      className={[styles.card, tone === 'dark' ? styles.dark : '', className]
        .filter(Boolean)
        .join(' ')}
    >
      {title || meta ? (
        <header className={styles.head}>
          {title ? <h2 className={styles.title}>{title}</h2> : null}
          {meta ? <span className={styles.meta}>{meta}</span> : null}
        </header>
      ) : null}
      {children}
    </section>
  )
}
