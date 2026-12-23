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
import { postProjectSync } from '../lib/api'
import { useFeedContext } from '../lib/feed-context'
import { waitingSince } from '../lib/states'
import styles from './Feed.module.css'

const sources = [
  { id: 'rag', label: 'Fontes RAG', icon: 'rag' as const },
  { id: 'drive', label: 'Drive', icon: 'drive' as const },
  { id: 'books', label: 'Livros', icon: 'books' as const },
]

type FeedProps = {
  /** escolher um post abre o dossiê na coluna 3 (§3.3; teclado/hover = §8 pendente) */
  onOpenPost?: (id: string) => void
}

export function Feed({ onOpenPost }: FeedProps) {
  const { state, retry } = useFeedContext()
  const [prompt, setPrompt] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState<ReactNode>(null)
  const [activeSources, setActiveSources] = useState<string[]>(['project'])
  const promptRef = useRef<HTMLInputElement>(null)

  const data = state.status === 'ready' || state.status === 'offline' ? state.data : null

  // F1: o composer sincroniza DE VERDADE — o texto vira caso no server (ponte
  // offline); a notice é honesta sobre o que aconteceu, erro tagado incluso.
  const syncCase = (texto: string) => {
    setSending(true)
    setNotice(null)
    void postProjectSync(texto)
      .then((result) => {
        setNotice(
          result.status === 'ok'
            ? `caso ${result.case_id} criado — triage offline concluído; o card entrou no Feed.`
            : `caso ${result.case_id} criado com erro tagado: ${result.remediation}`,
        )
        setPrompt('')
        retry() // refetch — o card novo aparece
      })
      .catch((cause: unknown) => {
        const message = cause instanceof Error ? cause.message : 'falha desconhecida'
        setNotice(
          `não consegui sincronizar: ${message}. rode o server local (bun run dev:server) e tente de novo.`,
        )
      })
      .finally(() => setSending(false))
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
          <Button iconLeft="plus" disabled>Novo chat</Button>
        </div>
      </header>

      <PromptField
        value={prompt}
        busy={sending}
        onChange={(value) => {
          setPrompt(value)
          setNotice(null)
        }}
        onSubmit={syncCase}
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

      {state.status === 'offline' ? (
        <Card tone="wait">
          <div className={styles.offline} role="alert">
            <span className={styles.offlineDot} aria-hidden="true" />
            <div>
              <p className={styles.offlineTitle}>server offline</p>
              <p className={styles.offlineIdade}>
                mostrando o último feed · {waitingSince(state.offlineSince)}
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={retry}>
              Tentar de novo
            </Button>
          </div>
        </Card>
      ) : null}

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

      {data ? <FeedContent data={data} onOpenPost={onOpenPost} /> : null}
    </div>
  )
}

type FeedContentProps = {
  data: FeedPayload
  onOpenPost?: (id: string) => void
}

function FeedContent({ data, onOpenPost }: FeedContentProps) {
  const entries = data.entries

  // Calcula footerFact dos dados (fatos calculados, nunca hardcoded — regra Hermes)
  // undefined = sem fato no rodapé (Card omite a linha inteira, nunca "—")
  const getFooterFact = (entry: FeedEntry): string | undefined => {
    switch (entry.kind) {
      case 'findings':
        // P5: "N outros achados no arquivo" = total − itens mostrados;
        // DECIDIDO pelo dono: N=0 omite o fato (rodapé sem fato, não "—")
        if (entry.findings) {
          const mostrados = entry.findings.items?.length ?? 0
          const outros = entry.findings.total - mostrados
          if (outros > 0) {
            return `${outros} outro${outros !== 1 ? 's' : ''} achado${outros !== 1 ? 's' : ''} no arquivo`
          }
        }
        return undefined
      case 'answer':
        if (entry.answer) {
          // P1: Intl compact com 'long' produz "8,4 mil" (não "8,4")
          const tokensFormatted = new Intl.NumberFormat('pt-BR', {
            notation: 'compact',
            compactDisplay: 'long',
          }).format(entry.answer.tokens_used)
          return `${entry.sources.length} fonte${entry.sources.length !== 1 ? 's' : ''} · ${tokensFormatted} tokens`
        }
        return '—'
      case 'correction':
        // P3: plural correto "opção" → "opções" (sem O duplo)
        if (entry.correction) {
          const n = entry.correction.options.length
          return n === 1 ? '1 opção' : `${n} opções`
        }
        return '—'
      case 'approval':
        // P4: copy fixa é rótulo de estado, não fato — retorna "—"
        return '—'
      case 'draft':
        // P6: soma só adições (56 = 12+6+38, não 62)
        if (entry.draft) {
          const totalAdditions = entry.draft.files.reduce(
            (sum, f) => sum + f.additions,
            0,
          )
          return `${entry.draft.files.length} arquivo${entry.draft.files.length !== 1 ? 's' : ''} · ${totalAdditions} linha${totalAdditions !== 1 ? 's' : ''}`
        }
        return '—'
      case 'goal':
        // P2: comparar com o FIM do dia do prazo (23:59:59.999Z) — 00:00Z
        // sumia com o "no prazo" depois das 21h BRT da véspera.
        // P10: a data mora na evidência (detail); o fato leva só nº + situação.
        if (entry.goal) {
          const { done, total } = entry.goal.progress
          let situacao = ''
          if (entry.goal.deadline) {
            const fimDoDia = new Date(`${entry.goal.deadline}T23:59:59.999Z`)
            const hoje = new Date()
            situacao = fimDoDia.getTime() >= hoje.getTime() ? ' · no prazo' : ''
          }
          return `${done} de ${total}${situacao}`
        }
        return '—'
      case 'staging':
        // P7: staging mostra path ("padroes.md também em staging")
        if (entry.staging && entry.staging.pages.length > 0) {
          const paths = entry.staging.pages.map(p => p.path).join(', ')
          return `${entry.staging.pages.length} página${entry.staging.pages.length !== 1 ? 's' : ''} · ${paths}`
        }
        return '—'
      case 'source':
        // P8: sources.length dinâmico (não "1 fonte" literal)
        // Fix: contar TODAS as fontes com capa, não só sources[0]
        if (entry.sources.length > 0) {
          const comCapa = entry.sources.filter((s) => s.og_image !== null).length
          const n = entry.sources.length
          return `${n} fonte${n !== 1 ? 's' : ''} · ${comCapa > 0 ? `${comCapa} link${comCapa !== 1 ? 's' : ''}` : 'sem capa na origem'}`
        }
        return '—'
      case 'diagnostics':
        // ADR-0010: fato = âncoras encontradas (o detail carrega o caminho do
        // report — dedup P10). Sem âncora nenhuma, o remediation governa e o
        // fato fica de fora (precedente P5: contagem só com número real)
        if (entry.diagnostics && entry.diagnostics.summary.findings > 0) {
          const s = entry.diagnostics.summary
          // plural pela TOTAL de âncoras ("1 de 2 âncoras encontradas" lê no plural)
          return `${s.found} de ${s.findings} âncora${s.findings !== 1 ? 's' : ''} encontrada${s.findings !== 1 ? 's' : ''}`
        }
        return undefined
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
      case 'diagnostics':
        return 'abrir dossiê'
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
            onSelect={onOpenPost ? () => onOpenPost(entry.id) : undefined}
          />
        ))
      )}
    </section>
  )
}
