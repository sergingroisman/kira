import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Mascot } from '../brand/Mascot'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { Chip } from '../components/Chip'
import { CommandCopy } from '../components/CommandCopy'
import { EmptyState } from '../components/EmptyState'
import { Icon, type IconName } from '../components/Icon'
import { PromptField } from '../components/PromptField'
import { Skeleton } from '../components/Skeleton'
import { Tag } from '../components/Tag'
import type { FeedKind, FeedPayload, FeedTone } from '../lib/api'
import { useFeedContext } from '../lib/feed-context'
import styles from './Feed.module.css'

const kindIcon: Record<FeedKind, IconName> = {
  scan: 'alert',
  triage: 'clock',
  rag: 'books',
  wiki: 'file',
  pr: 'branch',
  goal: 'target',
}

const iconTone: Record<FeedTone, string> = {
  crit: styles.icoCrit,
  done: styles.icoDone,
  wait: styles.icoWait,
  neutral: '',
}

const sources = [
  { id: 'rag', label: 'Fontes RAG', icon: 'rag' as IconName },
  { id: 'drive', label: 'Drive', icon: 'drive' as IconName },
  { id: 'books', label: 'Livros', icon: 'books' as IconName },
]

export function Feed() {
  const { state, retry } = useFeedContext()
  const [prompt, setPrompt] = useState('')
  const [notice, setNotice] = useState<ReactNode>(null)
  const [activeSources, setActiveSources] = useState<string[]>(['project'])
  const [suggestionDismissed, setSuggestionDismissed] = useState(false)
  const promptRef = useRef<HTMLInputElement>(null)

  const data = state.status === 'ready' ? state.data : null

  const writePrompt = (text: string, message: ReactNode) => {
    setPrompt(text)
    setNotice(message)
    promptRef.current?.focus()
  }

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
          <Button iconLeft="plus" onClick={() => writePrompt('', null)}>
            Novo chat
          </Button>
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
        <>
          <div className={styles.strip}>
            {[0, 1, 2].map((key) => (
              <Card key={key}>
                <Skeleton height={14} width="40%" />
                <div style={{ height: 'var(--space-3)' }} />
                <Skeleton height={22} width="70%" />
              </Card>
            ))}
          </div>
          <Card title="Atividade" meta="lendo o store">
            <ul aria-busy="true" aria-live="polite">
              {[0, 1, 2, 3].map((key) => (
                <li key={key} className={styles.row}>
                  <Skeleton height={32} width={32} />
                  <div className={styles.rowBody}>
                    <Skeleton height={12} width="45%" />
                    <div style={{ height: 'var(--space-2)' }} />
                    <Skeleton height={10} width="65%" />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </>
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

      {data ? (
        <FeedContent
          data={data}
          suggestionHidden={suggestionDismissed}
          onDismissSuggestion={() => setSuggestionDismissed(true)}
          onUseSuggestion={(command) =>
            writePrompt(
              command,
              <>
                <code>{command}</code> está no prompt. Nada foi executado — rode no terminal.
              </>,
            )
          }
        />
      ) : null}
    </div>
  )
}

type FeedContentProps = {
  data: FeedPayload
  suggestionHidden: boolean
  onDismissSuggestion: () => void
  onUseSuggestion: (command: string) => void
}

function FeedContent({ data, suggestionHidden, onDismissSuggestion, onUseSuggestion }: FeedContentProps) {
  const entries = data.entries
  const suggestion = suggestionHidden ? null : data.suggestion

  return (
    <>
      <div className={styles.strip}>
        <Card>
          <div className={styles.stripHead}>
            <Icon name="feed" size={15} />
            <span>Feed</span>
          </div>
          <p className={styles.stripNumber}>
            {data.summary.feed}
            <em>novos do seu projeto</em>
          </p>
        </Card>
        <Card>
          <div className={styles.stripHead}>
            <Icon name="pullRequests" size={15} />
            <span>PRs</span>
          </div>
          <p className={styles.stripNumber}>
            {data.summary.prs}
            <em>aguardando revisão</em>
          </p>
        </Card>
        <Card>
          <div className={styles.stripHead}>
            <Icon name="goals" size={15} />
            <span>Metas</span>
          </div>
          <p className={styles.stripNumber}>
            {data.summary.goals}
            <em>em progresso</em>
          </p>
        </Card>
      </div>

      <section className={styles.list} aria-labelledby="atividade">
        <div className={styles.listHead}>
          <h2 id="atividade" className="t-h2">
            Atividade
          </h2>
          <span className="t-micro">
            {data.source === 'local' ? 'dados locais · hoje' : 'hoje'}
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
          <Card>
            <ul>
              {entries.map((entry) => (
                <li key={entry.id} className={styles.row}>
                  <span className={`${styles.ico} ${iconTone[entry.tag.tone]}`}>
                    <Icon name={kindIcon[entry.kind]} size={16} />
                  </span>
                  <div className={styles.rowBody}>
                    <p className={styles.rowTitle}>{entry.title}</p>
                    <p className={styles.rowDetail} title={entry.detail}>
                      {entry.detail}
                    </p>
                  </div>
                  <div className={styles.rowRight}>
                    <span className={styles.time}>{entry.time}</span>
                    <Tag tone={entry.tag.tone}>{entry.tag.label}</Tag>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      {suggestion ? (
        <aside className={styles.suggestion} aria-labelledby="sugestao">
          <Mascot height={64} />
          <div className={styles.suggestionBody}>
            <p id="sugestao" className={styles.suggestionLabel}>
              Sugestão
              {suggestion.generated ? <em>gerada</em> : null}
            </p>
            <p className={styles.suggestionText}>{suggestion.text}</p>
          </div>
          <div className={styles.suggestionActions}>
            <Button variant="ghost" size="sm" onClick={onDismissSuggestion}>
              Ignorar
            </Button>
            <Button size="sm" onClick={() => onUseSuggestion(suggestion.command)}>
              Levar ao prompt
            </Button>
          </div>
        </aside>
      ) : null}
    </>
  )
}
