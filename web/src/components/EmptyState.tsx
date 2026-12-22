import type { ReactNode } from 'react'
import { Mascot } from '../brand/Mascot'
import styles from './EmptyState.module.css'

type EmptyStateProps = {
  title: string
  description: string
  action?: ReactNode
  variant?: 'flat' | 'pixel'
}

export function EmptyState({ title, description, action, variant = 'flat' }: EmptyStateProps) {
  return (
    <div className={styles.empty}>
      <Mascot variant={variant} height={variant === 'pixel' ? 60 : 96} />
      <p className={styles.title}>{title}</p>
      <p className={styles.description}>{description}</p>
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  )
}
