import { useState } from 'react'
import { EmptyState } from './components/EmptyState'
import { Sidebar, type NavItem } from './components/Sidebar'
import { FeedProvider } from './lib/FeedProvider'
import { useFeedContext } from './lib/feed-context'
import { Feed } from './pages/Feed'
import { FeedLayout } from './layouts/FeedLayout'
import { Column3 } from './layouts/Column3'
import styles from './App.module.css'

const primary: NavItem[] = [
  { id: 'feed', label: 'Feed', icon: 'feed' },
  { id: 'diagnostico', label: 'Diagnóstico', icon: 'motor' },
  { id: 'projeto', label: 'Projeto', icon: 'project' },
  { id: 'wiki', label: 'Wiki', icon: 'file' },
  { id: 'fontes', label: 'Fontes', icon: 'sources' },
  { id: 'rotinas', label: 'Rotinas', icon: 'clock' },
  { id: 'conexoes', label: 'Conexões', icon: 'drive' },
  { id: 'configuracoes', label: 'Configurações', icon: 'motor' },
]

const titles: Record<string, string> = {
  feed: 'Feed',
  diagnostico: 'Diagnóstico',
  projeto: 'Projeto',
  wiki: 'Wiki',
  fontes: 'Fontes',
  rotinas: 'Rotinas',
  conexoes: 'Conexões',
  configuracoes: 'Configurações',
  prs: 'PRs',
  metas: 'Metas',
}

export default function App() {
  return (
    <FeedProvider>
      <Shell />
    </FeedProvider>
  )
}

function Shell() {
  const [active, setActive] = useState('feed')
  const { state } = useFeedContext()
  const data = state.status === 'ready' ? state.data : null

  // Contagens só com número real (ux.md §3.1)
  const outputs: NavItem[] = [
    { id: 'feed', label: 'Feed', icon: 'feed', count: data?.summary.feed },
    { id: 'wiki', label: 'Wiki', icon: 'file', count: data?.summary.staging },
  ]

  return (
    <FeedLayout
      menu={
        <Sidebar
          active={active}
          onNavigate={setActive}
          primary={primary}
          outputs={outputs}
        />
      }
      feed={
        active === 'feed' ? (
          <Feed />
        ) : (
          <div className={styles.placeholder}>
            <EmptyState
              variant="pixel"
              title={`${titles[active] ?? 'Esta tela'} ainda não está pronta`}
              description="O Feed é a única tela entregue até agora. As demais entram uma por fase, na ordem do plano."
            />
          </div>
        )
      }
      rail={<Column3 status={data?.status ?? null} />}
    />
  )
}
