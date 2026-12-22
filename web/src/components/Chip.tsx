import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import styles from './Chip.module.css'

type ChipProps = {
  icon?: IconName
  active?: boolean
  children: ReactNode
} & ButtonHTMLAttributes<HTMLButtonElement>

export function Chip({ icon, active = false, children, className, ...rest }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={[styles.chip, active ? styles.active : '', className].filter(Boolean).join(' ')}
      {...rest}
    >
      {icon ? <Icon name={icon} size={12} /> : null}
      {children}
    </button>
  )
}
