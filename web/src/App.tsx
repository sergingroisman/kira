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
  // Dossiê: seleção + aberto/fechado em memória por sessão (§8.7) —
  // escolher um post abre; × fecha; trocar de item mantém aberto
  const [railOpen, setRailOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const { state } = useFeedContext()
  // ready E offline: no offline o Feed mostra o último feed (stale) e o dossiê
  // da coluna 3 acompanha — esvaziá-lo ali seria dessincronizar as colunas
  const data = state.status === 'ready' || state.status === 'offline' ? state.data : null
  const selectedEntry =
    data?.entries.find((entry) => entry.id === selectedId) ?? null

  // Contagens só com número real (ux.md §3.1)
  // outputs vazio por enquanto — Feed e Wiki já estão no menu primário com contagem
  const outputs: NavItem[] = []

  return (
    <FeedLayout
      menu={
        <Sidebar
          active={active}
          onNavigate={setActive}
          primary={primary}
          outputs={outputs}
          devName={data?.devName}
          mode="local"
        />
      }
      feed={
        active === 'feed' ? (
          <Feed onOpenPost={(id) => {
            setSelectedId(id)
            setRailOpen(true)
          }} />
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
      rail={
        <Column3
          status={data?.status ?? null}
          entry={selectedEntry}
          feedSource={data?.source ?? null}
          open={railOpen}
          onOpen={() => setRailOpen(true)}
          onClose={() => setRailOpen(false)}
        />
      }
    />
  )
}
