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
import { PromptField } from './PromptField'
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
        <time className={styles.time}>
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
 * - Design (ux.md §5): "três linhas pacote·severidade·alcance".
 * - Mock (feed-mock.ts): findings-1 com items[3] (pkg, severity, scope).
 */
function BodyFindings({ entry }: { entry: FeedEntry }) {
  if (!entry.findings) return null

  return (
    <div className={styles.bodyFindings}>
      {/* Lista de achados — mapeia items do FindingsData */}
      <ul className={styles.findingsList}>
        {entry.findings.items.map((item, idx) => (
          <li key={idx} className={styles.findingItem}>
            <span className={styles.findingPkg}>{item.pkg}</span>
            <span className={styles.findingVer}>{item.version}</span>
            <span className={`${styles.findingSev} ${styles[`sev${item.severity}`]}`}>
              {item.severity}
            </span>
            <span className={styles.findingScope}>{item.scope}</span>
          </li>
        ))}
      </ul>

      {/* PromptField inline — conversa dentro do card, não composer global */}
      <PromptField
        value=""
        onChange={() => {}}
        onSubmit={() => {}}
        placeholder="Perguntar sobre estes achados…"
        chips={undefined}
      />
    </div>
  )
}

/**
 * BodyAnswer — resposta com selo "gerada" + fontes ancoradas.
 *
 * Origem:
 * - Design (ux.md §5): resposta com selo gerada + 3 fontes ancoradas.
 * - Mock (feed-mock.ts): answer-1 com text, generated, tokens_used, sources[3].
 */
function BodyAnswer({ entry }: { entry: FeedEntry }) {
  if (!entry.answer) return null

  return (
    <div className={styles.bodyAnswer}>
      {/* Selo "gerada" — derivado de answer.generated (boolean), não substring */}
      {entry.answer.generated && <span className={styles.seloGerada}>gerada</span>}

      {/* Texto da resposta — vem de answer.text */}
      <p className={styles.answerText}>{entry.answer.text}</p>

      {/* Fontes ancoradas — 3 linhas (arquivo:linhas · página:idade · chamada:modelo) */}
      {entry.sources.length > 0 && (
        <ul className={styles.sourcesList}>
          {entry.sources.map((source, idx) => (
            <li key={idx} className={styles.sourceItem}>
              <span className={styles.sourceTitle}>{source.title}</span>
              {/* Sem tipo declarado → rótulo omitido; nunca inventar 'wiki' */}
              {source.type ? (
                <span className={styles.sourceMeta}>{source.type}</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
