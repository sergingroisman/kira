import { useState } from 'react'
import { EmptyState } from './components/EmptyState'
import { Sidebar, type NavItem } from './components/Sidebar'
import { FeedProvider } from './lib/FeedProvider'
import { useFeedContext } from './lib/feed-context'
import { Feed } from './pages/Feed'
import styles from './App.module.css'

const primary: NavItem[] = [
  { id: 'motor', label: 'Motor', icon: 'motor' },
  { id: 'fontes', label: 'Fontes', icon: 'sources' },
  { id: 'rag', label: 'RAG', icon: 'rag' },
  { id: 'drive', label: 'Drive', icon: 'drive' },
  { id: 'livros', label: 'Livros', icon: 'books' },
  { id: 'projeto', label: 'Projeto', icon: 'project' },
]

const titles: Record<string, string> = {
  motor: 'Motor',
  fontes: 'Fontes',
  rag: 'RAG',
  drive: 'Drive',
  livros: 'Livros',
  projeto: 'Projeto',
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

  // contagem e lista saem do MESMO payload; sem dado, a contagem some em vez de mentir
  const outputs: NavItem[] = [
    { id: 'feed', label: 'Feed', icon: 'feed', count: data?.summary.feed },
    { id: 'prs', label: 'PRs', icon: 'pullRequests', count: data?.summary.prs },
    { id: 'metas', label: 'Metas', icon: 'goals', count: data?.summary.goals },
  ]

  const status = data?.status
    ? { model: data.status.model, calls: data.status.calls, online: data.status.online }
    : { model: 'modelo —', calls: 'chamadas —', online: false }

  return (
    <div className={styles.app}>
      <Sidebar
        active={active}
        onNavigate={setActive}
        primary={primary}
        outputs={outputs}
        status={status}
      />
      <main className={styles.main}>
        {active === 'feed' ? (
          <Feed />
        ) : (
          <div className={styles.placeholder}>
            <EmptyState
              variant="pixel"
              title={`${titles[active] ?? 'Esta tela'} ainda não está pronta`}
              description="O Feed é a única tela entregue até agora. As demais entram uma por fase, na ordem do plano."
            />
          </div>
        )}
      </main>
    </div>
  )
}
