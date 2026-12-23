/**
 * Post — componente genérico que renderiza cada entrada do feed.
 *
 * Origem:
 * - Design (ux.md §4): grade 26·1fr·74, gap 14, 40px entre posts.
 * - Design (ux.md §4): ícone de tom 24px, título 15/600, evidência 13.5 em --fg-soft.
 * - Design (ux.md §4): hora relativa à direita em --fg-subtle.
 * - Legado: Feed.tsx antigo tinha lista hardcoded — agora delega para Body*.
 */

import type { FeedEntry } from '../lib/api'
import { Icon } from './Icon'
import { Card } from './Card'
import styles from './Post.module.css'

type PostProps = {
  entry: FeedEntry
  footerFact?: string
  footerVerb?: string
}

// Mapeia kind → ícone (mesmo mapeamento do Feed.tsx antigo)
const kindIcon: Record<FeedEntry['kind'], 'alert' | 'clock' | 'check' | 'magnifier' | 'branch' | 'target' | 'file' | 'books'> = {
  findings: 'alert',
  correction: 'clock',
  approval: 'check',
  answer: 'magnifier',
  draft: 'branch',
  goal: 'target',
  staging: 'file',
  source: 'books',
}

// Mapeia state → tom (para barra de cor no card)
const stateTone: Record<FeedEntry['state'], 'crit' | 'wait' | 'done' | 'neutral'> = {
  awaiting_human: 'wait',
  awaiting_approval: 'wait',
  awaiting_review: 'wait',
  ok: 'done',
  failed: 'crit',
}

export function Post({ entry, footerFact, footerVerb }: PostProps) {
  const iconName = kindIcon[entry.kind]
  const tone = stateTone[entry.state]

  return (
    <article className={styles.post}>
      {/* Grade: 26px ícone · 1fr corpo · 74px hora */}
      <div className={styles.grid}>
        {/* Ícone de tom — 24px */}
        <div className={styles.icon}>
          <Icon name={iconName} size={24} />
        </div>

        {/* Corpo: título + evidência + card */}
        <div className={styles.body}>
          <h3 className={styles.title}>{entry.title}</h3>
          <p className={styles.detail} title={entry.detail}>
            {entry.detail}
          </p>

          {/* Card com corpo específico do kind */}
          <Card
            tone={tone}
            footerFact={footerFact}
            footerVerb={footerVerb}
            onVerbClick={() => {
              // Verbo acionado — C1 só loga, C2 implementa ações reais
              console.log(`Verbo acionado: ${footerVerb} para ${entry.id}`)
            }}
          >
            {/* Corpo delegado — C1 implementa findings/answer, C2 implementa o resto */}
            <PostBody entry={entry} />
          </Card>
        </div>

        {/* Hora relativa à direita */}
        <time className={styles.time} dateTime={entry.time}>
          {entry.time}
        </time>
      </div>
    </article>
  )
}

/**
 * PostBody — delega para o componente específico do kind.
 * C1 implementa: findings, answer
 * C2 implementa: correction, approval, draft, goal, staging, source
 */
function PostBody({ entry }: { entry: FeedEntry }) {
  switch (entry.kind) {
    case 'findings':
      return <BodyFindings entry={entry} />
    case 'answer':
      return <BodyAnswer entry={entry} />
    default:
      // C2 implementa os outros 6 corpos
      return <p className={styles.placeholder}>Corpo {entry.kind} — Pedra C2</p>
  }
}

/**
 * BodyFindings — achados com PromptField inline (conversa é card-interna).
 *
 * Origem:
 * - Design (ux.md §5): achados com conversa inline (PromptField).
 * - Mock (feed-mock.ts): findings-1 com state awaiting_human.
 */
function BodyFindings({ entry: _entry }: { entry: FeedEntry }) {
  return (
    <div className={styles.bodyFindings}>
      {/* Lista de achados — provisório, C1 mostra estrutura */}
      <ul className={styles.findingsList}>
        <li>
          <span className={styles.findingPkg}>Microsoft.Data.SqlClient</span>
          <span className={styles.findingVer}>5.1.1</span>
          <span className={`${styles.findingSev} ${styles.sevCrit}`}>crítico</span>
        </li>
        <li>
          <span className={styles.findingPkg}>Newtonsoft.Json</span>
          <span className={styles.findingVer}>13.0.1</span>
          <span className={`${styles.findingSev} ${styles.sevCrit}`}>crítico</span>
        </li>
      </ul>

      {/* PromptField inline — conversa dentro do card, não composer global */}
      <div className={styles.promptInline}>
        <input
          type="text"
          placeholder="Perguntar sobre estes achados…"
          className={styles.promptInput}
        />
      </div>
    </div>
  )
}

/**
 * BodyAnswer — resposta com selo "gerada" + fontes ancoradas.
 *
 * Origem:
 * - Design (ux.md §5): resposta com selo gerada + 3 fontes ancoradas.
 * - Mock (feed-mock.ts): answer-1 com sources[3] (arquivo, wiki, livro).
 */
function BodyAnswer({ entry }: { entry: FeedEntry }) {
  const hasGeneratedLabel = entry.detail.includes('gerada')

  return (
    <div className={styles.bodyAnswer}>
      {/* Selo "gerada" — só se o detail mencionar */}
      {hasGeneratedLabel && <span className={styles.seloGerada}>gerada</span>}

      {/* Texto da resposta — virá do backend em F1 */}
      <p className={styles.answerText}>
        O header é montado em <code>client.rs:118</code> antes do refresh, então o retry
        reaproveita o token antigo. A correção fica no retry.
      </p>

      {/* Fontes ancoradas — 3 linhas (arquivo:linhas · página:idade · chamada:modelo) */}
      {entry.sources.length > 0 && (
        <ul className={styles.sourcesList}>
          {entry.sources.map((source, idx) => (
            <li key={idx} className={styles.sourceItem}>
              <span className={styles.sourceTitle}>{source.title}</span>
              <span className={styles.sourceMeta}>
                {source.url.includes(':') ? 'repositório' : source.url.includes('pág') ? 'livro' : 'wiki'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
