import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Mascot } from '../brand/Mascot'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { Chip } from '../components/Chip'
import { CommandCopy } from '../components/CommandCopy'
import { EmptyState } from '../components/EmptyState'
import { Icon } from '../components/Icon'
import { Post } from '../components/Post'
import { PromptField } from '../components/PromptField'
import { Skeleton } from '../components/Skeleton'
import type { FeedEntry, FeedPayload } from '../lib/api'
import { useFeedContext } from '../lib/feed-context'
import styles from './Feed.module.css'

const sources = [
  { id: 'rag', label: 'Fontes RAG', icon: 'rag' as const },
  { id: 'drive', label: 'Drive', icon: 'drive' as const },
  { id: 'books', label: 'Livros', icon: 'books' as const },
]

export function Feed() {
  const { state, retry } = useFeedContext()
  const [prompt, setPrompt] = useState('')
  const [notice, setNotice] = useState<ReactNode>(null)
  const [activeSources, setActiveSources] = useState<string[]>(['project'])
  const promptRef = useRef<HTMLInputElement>(null)

  const data = state.status === 'ready' ? state.data : null

  const toggleSource = (id: string) => {
    setActiveSources((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1 className="t-h1">Olá, {data?.devName ?? 'dev'}.</h1>
          <p className={`t-sm t-muted ${styles.lead}`}>O que vamos debugar hoje?</p>
        </div>
        <div className={styles.headActions}>
          <span className={styles.headMascot}>
            <Mascot height={52} />
          </span>
          <Button iconLeft="plus" disabled>Novo chat</Button>
        </div>
      </header>

      <PromptField
        value={prompt}
        onChange={(value) => {
          setPrompt(value)
          setNotice(null)
        }}
        onSubmit={() =>
          setNotice('O Motor entra na fase F2 — nada foi enviado. O texto fica no campo.')
        }
        inputRef={promptRef}
        notice={notice}
        placeholder="Descreva seu bug, cole um trecho de código ou aponte um item do board…"
        chips={
          <>
            {sources.map((source) => (
              <Chip
                key={source.id}
                icon={source.icon}
                active={activeSources.includes(source.id)}
                onClick={() => toggleSource(source.id)}
              >
                {source.label}
              </Chip>
            ))}
            <Chip
              icon="project"
              active={activeSources.includes('project')}
              onClick={() => toggleSource('project')}
            >
              meu-app
            </Chip>
            <Chip
              icon="plus"
              aria-label="Adicionar fonte"
              onClick={() => setNotice('Anexar fonte entra na fase F3 (RAG e Fontes).')}
            >
              <span className="visually-hidden">Adicionar fonte</span>
            </Chip>
          </>
        }
      />

      {state.status === 'loading' ? (
        <div className={styles.strip}>
          {[0, 1, 2].map((key) => (
            <Card key={key}>
              <Skeleton height={14} width="40%" />
              <div style={{ height: 'var(--space-3)' }} />
              <Skeleton height={22} width="70%" />
            </Card>
          ))}
        </div>
      ) : null}

      {state.status === 'error' ? (
        <Card>
          <div className={styles.error} role="alert">
            <Icon name="alert" size={18} />
            <div>
              <p className={styles.errorTitle}>Não consegui ler o feed local</p>
              <p className={styles.errorText}>
                {state.message}. Confira se o KIRA está rodando em <code>kira dashboard --web</code>{' '}
                e tente de novo.
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={retry}>
              Tentar de novo
            </Button>
          </div>
        </Card>
      ) : null}

      {data ? <FeedContent data={data} /> : null}
    </div>
  )
}

type FeedContentProps = {
  data: FeedPayload
}

function FeedContent({ data }: FeedContentProps) {
  const entries = data.entries

  // Calcula footerFact dos dados (fatos calculados, nunca hardcoded — regra Hermes)
  const getFooterFact = (entry: FeedEntry): string => {
    switch (entry.kind) {
      case 'findings':
        if (entry.findings) {
          return `${entry.findings.critical} críticos de ${entry.findings.total}`
        }
        return '—'
      case 'answer':
        if (entry.answer) {
          const tokensK = new Intl.NumberFormat('pt-BR', {
            notation: 'compact',
            maximumFractionDigits: 1,
          }).format(entry.answer.tokens_used / 1000)
          return `${entry.sources.length} fonte${entry.sources.length !== 1 ? 's' : ''} · ${tokensK} tokens`
        }
        return '—'
      case 'correction':
        if (entry.correction) {
          return `${entry.correction.options.length} opção${entry.correction.options.length !== 1 ? 'ões' : 'ão'}`
        }
        return '—'
      case 'approval':
        return 'exige humano'
      case 'draft':
        if (entry.draft) {
          const totalLines = entry.draft.files.reduce(
            (sum, f) => sum + f.additions + f.deletions,
            0,
          )
          return `${entry.draft.files.length} arquivo${entry.draft.files.length !== 1 ? 's' : ''} · ${totalLines} linha${totalLines !== 1 ? 's' : ''}`
        }
        return '—'
      case 'goal':
        if (entry.goal) {
          const { done, total } = entry.goal.progress
          const prazo = entry.goal.deadline ? ` · ${new Date(entry.goal.deadline).toLocaleDateString('pt-BR')}` : ''
          return `${done} de ${total}${prazo}`
        }
        return '—'
      case 'staging':
        if (entry.staging) {
          return `${entry.staging.pages.length} página${entry.staging.pages.length !== 1 ? 's' : ''}`
        }
        return '—'
      case 'source':
        if (entry.sources.length > 0) {
          const hasOg = entry.sources[0].og_image !== null
          return `1 fonte · ${hasOg ? '1 link' : 'sem capa na origem'}`
        }
        return '—'
      default:
        return '—'
    }
  }

  const getFooterVerb = (entry: FeedEntry): string | undefined => {
    switch (entry.kind) {
      case 'findings':
        return 'ver todos'
      case 'answer':
        return 'abrir no Motor'
      case 'correction':
        return 'registrar voto'
      case 'approval':
        return 'copiar comando'
      case 'draft':
        return 'ver diff'
      case 'goal':
        return 'ver meta'
      case 'staging':
        return 'promover'
      case 'source':
        return 'abrir na fonte ↗'
      default:
        return undefined
    }
  }

  return (
    <section className={styles.list} aria-labelledby="atividade">
      <div className={styles.listHead}>
        <h2 id="atividade" className="t-h2">
          Atividade
        </h2>
        <span className="t-micro">
          {data.source === 'mock' ? 'dados locais · hoje' : 'hoje'}
        </span>
      </div>

      {entries.length === 0 ? (
        <Card>
          <EmptyState
            title="Nada aconteceu ainda neste projeto"
            description="Rode kira scan para gerar os primeiros achados. O feed se preenche sozinho a partir do store local."
            action={<CommandCopy command="kira scan" />}
          />
        </Card>
      ) : (
        entries.map((entry) => (
          <Post
            key={entry.id}
            entry={entry}
            footerFact={getFooterFact(entry)}
            footerVerb={getFooterVerb(entry)}
          />
        ))
      )}
    </section>
  )
}
