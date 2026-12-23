/**
 * Sidebar — menu da coluna 1 (8 itens rotulados com ícone).
 *
 * Origem:
 * - Design (ux.md §3.1): menu rotulado com ícone sempre; contagem só com número real.
 * - Legado: Sidebar tinha status do provider (modelo + chamadas). Status vai pra Column3.
 */

import { Logo } from '../brand/Logo'
import { Icon, type IconName } from './Icon'
import styles from './Sidebar.module.css'

export type NavItem = {
  id: string
  label: string
  icon: IconName
  count?: number
}

type SidebarProps = {
  active: string
  onNavigate: (id: string) => void
  primary: NavItem[]
  outputs: NavItem[]
}

export function Sidebar({ active, onNavigate, primary, outputs }: SidebarProps) {
  const item = (nav: NavItem) => {
    const isActive = nav.id === active
    return (
      <li key={nav.id}>
        <a
          href={`#${nav.id}`}
          className={`${styles.nav} ${isActive ? styles.navActive : ''}`}
          aria-current={isActive ? 'page' : undefined}
          onClick={(event) => {
            event.preventDefault()
            onNavigate(nav.id)
          }}
        >
          <Icon name={nav.icon} size={17} />
          <span>{nav.label}</span>
          {/* Contagem só com número real — nunca 0 decorativo (ux.md §3.1) */}
          {typeof nav.count === 'number' && nav.count > 0 ? (
            <span className={styles.count}>{nav.count}</span>
          ) : null}
        </a>
      </li>
    )
  }

  return (
    <aside className={styles.sidebar}>
      <div className={styles.brand}>
        <Logo height={34} />
      </div>

      <nav aria-label="Navegação principal">
        <ul>{primary.map(item)}</ul>
      </nav>

      {outputs.length > 0 && (
        <>
          <p className={styles.group}>Saídas</p>
          <nav aria-label="Saídas">
            <ul>{outputs.map(item)}</ul>
          </nav>
        </>
      )}
    </aside>
  )
}
