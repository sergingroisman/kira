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
  /** `online` só é true quando a API confirma o backend de IA */
  status: { model: string; calls: string; online?: boolean }
}

export function Sidebar({ active, onNavigate, primary, outputs, status }: SidebarProps) {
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
          {typeof nav.count === 'number' ? (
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

      <p className={styles.group}>Saídas</p>
      <nav aria-label="Saídas">
        <ul>{outputs.map(item)}</ul>
      </nav>

      <div
        className={styles.status}
        title={status.online ? undefined : 'a API local ainda não expõe o estado do motor'}
      >
        <span
          className={`${styles.live} ${status.online ? '' : styles.liveIdle}`}
          aria-hidden="true"
        />
        <span className={styles.statusText}>
          {status.model}
          <br />
          {status.calls}
        </span>
      </div>
    </aside>
  )
}
