/**
 * Post — componente genérico que renderiza cada entrada do feed.
 *
 * Origem:
 * - Design (ux.md §4): grade 26·1fr·74, gap 14, 40px entre posts.
 * - Design (ux.md §4): ícone de tom 24px, título 15/600, evidência 13.5 em --fg-soft.
 * - Design (ux.md §4): hora relativa à direita em --fg-subtle.
 * - Legado: Feed.tsx antigo tinha lista hardcoded — agora delega para Body*.
 */

import { useState } from 'react'
import type { ReactNode } from 'react'
import type { FeedEntry } from '../lib/api'
import { waitingLabel, waitingSince, kindIcon, stateTone } from '../lib/states'
import { Icon } from './Icon'
import { Card } from './Card'
import { CommandCopy } from './CommandCopy'
import { PromptField } from './PromptField'
import styles from './Post.module.css'

type PostProps = {
  entry: FeedEntry
  footerFact?: string
  footerVerb?: string
  /** escolher o post abre o dossiê (§3.3); teclado/hover = §8 pendência do desenho */
  onSelect?: () => void
}

// Mapeia state → tom e rótulos de espera: importados de lib/states.ts (Pedra D)

export function Post({ entry, footerFact, footerVerb, onSelect }: PostProps) {
  const iconName = kindIcon[entry.kind]
  const tone = stateTone[entry.state]

  return (
    <article
      className={`${styles.post} ${onSelect ? styles.postClickable : ''}`.trim()}
      onClick={onSelect}
    >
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

          {/* Pílula de espera — dot laranja 5px com anel de tinta + rótulo âmbar
              (ux.md §4 item 5 / pedra C item 4; contraste ≥4,5:1 auditado na Pedra D — P11) */}
          {(entry.state === 'awaiting_human' ||
            entry.state === 'awaiting_approval' ||
            entry.state === 'awaiting_review') && (
            <div className={styles.actions}>
              <span className={styles.pill}>
                <span className={styles.pillDot} aria-hidden="true" />
                {waitingLabel(entry.kind, entry.state)}
                {/* Idade por extenso (ux.md §6) — derivada de awaiting_since NO render */}
                {entry.awaiting_since ? ` · ${waitingSince(entry.awaiting_since)}` : ''}
              </span>
            </div>
          )}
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
 * C1 implementou: findings, answer
 * C2 implementa: correction, approval, draft, goal, staging, source
 */
function PostBody({ entry }: { entry: FeedEntry }) {
  switch (entry.kind) {
    case 'findings':
      return <BodyFindings entry={entry} />
    case 'answer':
      return <BodyAnswer entry={entry} />
    case 'correction':
      return <BodyCorrection entry={entry} />
    case 'approval':
      return <BodyApproval entry={entry} />
    case 'draft':
      return <BodyDraft entry={entry} />
    case 'goal':
      return <BodyGoal entry={entry} />
    case 'staging':
      return <BodyStaging entry={entry} />
    case 'source':
      return <BodySource entry={entry} />
    case 'diagnostics':
      return <BodyDiagnostics entry={entry} />
    default:
      return null
  }
}

/**
 * BodyDiagnostics — âncoras de evidência do triage (ADR-0010).
 *
 * Origem:
 * - Shape 1:1 do report R0b1: path·linha · existe/não existe; remediation em erro.
 * - Desenho mínimo na linguagem dos 8 corpos (ADR-0010: nota pro Kombai).
 * - ADR-0004: leitura pura — âncora NÃO é link nem executa.
 */
function BodyDiagnostics({ entry }: { entry: FeedEntry }) {
  if (!entry.diagnostics) return null
  const data = entry.diagnostics

  return (
    <div className={styles.bodyDiagnostics}>
      {/* erro tagado — remediation acionável antes de tudo (persona §3) */}
      {data.remediation && (
        <p className={styles.diagRemediation} role="alert">
          {data.remediation}
        </p>
      )}

      {data.anchors.length > 0 ? (
        <ul className={styles.diagList}>
          {data.anchors.map((anchor, idx) => (
            <li key={idx} className={styles.diagRow}>
              <span className={styles.diagPath}>{anchor.text}</span>
              <span
                className={`${styles.diagState} ${anchor.exists ? styles.diagOk : styles.diagMissing}`}
              >
                {anchor.exists ? 'existe' : 'não existe'}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        !data.remediation && (
          <p className={styles.diagEmpty}>— sem âncora no texto do item</p>
        )
      )}
    </div>
  )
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
  // P12 (aceito pelo dono, C1): o PromptField inline DIGITA — estado local.
  // O envio real entra na F2; a notice é honesta sobre isso (ADR-0004).
  const [prompt, setPrompt] = useState('')
  const [notice, setNotice] = useState<ReactNode>(null)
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
        value={prompt}
        onChange={(value) => {
          setPrompt(value)
          setNotice(null)
        }}
        onSubmit={() =>
          setNotice('O Motor entra na fase F2 — nada foi enviado. O texto fica no campo.')
        }
        placeholder="Perguntar sobre estes achados…"
        chips={undefined}
        notice={notice}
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
      {entry.answer.generated && <span className={styles.generatedBadge}>gerada</span>}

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

/**
 * BodyCorrection — três opções com rádio; a primeira marcada `sugerido` (ux.md §5).
 *
 * Origem:
 * - Design (ux.md §5): rádio com `sugerido` na correção.
 * - ADR-0004: card não executa — seleção é estado local; o voto real sai pelo
 *   verbo "registrar voto" (POST /correction/vote entra em F2).
 */
function BodyCorrection({ entry }: { entry: FeedEntry }) {
  const options = entry.correction?.options ?? []
  // Sem `suggested` declarado, a seleção inicial é a primeira opção (índice 0)
  const suggestedIdx = Math.max(options.findIndex((op) => op.suggested), 0)
  const [vote, setVote] = useState(suggestedIdx)
  if (options.length === 0) return null

  return (
    <div className={styles.bodyCorrection} role="radiogroup" aria-label="Opções de correção">
      {options.map((op, idx) => (
        <label key={idx} className={styles.correctionOption}>
          <input
            type="radio"
            name={`correction-${entry.id}`}
            checked={vote === idx}
            onChange={() => setVote(idx)}
          />
          <span className={styles.correctionText}>{op.text}</span>
          {op.suggested && <span className={styles.correctionTag}>sugerido</span>}
        </label>
      ))}
    </div>
  )
}

/**
 * BodyApproval — comando em cerca pontilhada + efeitos disco · rede · llm (ux.md §5).
 *
 * Origem:
 * - Design (ux.md §5): escrita = comando em cerca + efeitos.
 * - ADR-0004/0008: leitura livre — CommandCopy copia, nunca executa.
 */
function BodyApproval({ entry }: { entry: FeedEntry }) {
  if (!entry.approval) return null

  return (
    <div className={styles.bodyApproval}>
      <CommandCopy command={entry.approval.command} />
      <ul className={styles.effectsList}>
        {entry.approval.effects.map((fx, idx) => (
          <li key={idx} className={styles.effectItem}>
            <span className={styles.effectKind}>{fx.kind}</span>
            <span className={styles.effectDetail}>{fx.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * BodyDraft — arquivo por linha: caminho, +/−, barra de proporção (ux.md §5).
 *
 * Origem:
 * - Design (ux.md §5): rascunho com diff stats.
 * - P6 (dono): remoções existem no contrato e entram na barra de proporção,
 *   mas NÃO entram no fato do rodapé (só adições).
 */
function BodyDraft({ entry }: { entry: FeedEntry }) {
  if (!entry.draft) return null

  return (
    <ul className={styles.diffList}>
      {entry.draft.files.map((file) => {
        const changes = file.additions + file.deletions
        const pctAdd = changes > 0 ? (file.additions / changes) * 100 : 100
        return (
          <li key={file.path} className={styles.diffRow}>
            <span className={styles.diffPath}>{file.path}</span>
            <span className={styles.diffAdd}>+{file.additions}</span>
            <span className={styles.diffDel}>−{file.deletions}</span>
            <span className={styles.diffBar} aria-hidden="true">
              <span className={styles.diffBarAdd} style={{ width: `${pctAdd}%` }} />
            </span>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * BodyGoal — trilho de progresso (ux.md §5).
 *
 * Origem:
 * - Design (ux.md §5): meta com trilho e `n de m` — o NÚMERO mora no fato do
 *   rodapé ("7 de 11 · no prazo", decisão P10/P2); o corpo mostra só o trilho,
 *   com `n de m` acessível via aria (nada repetido na tela).
 */
function BodyGoal({ entry }: { entry: FeedEntry }) {
  if (!entry.goal) return null
  const { done, total } = entry.goal.progress
  const pct = total > 0 ? Math.min((done / total) * 100, 100) : 0

  return (
    <div
      className={styles.goalTrack}
      role="progressbar"
      aria-valuenow={done}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-label={`${done} de ${total}`}
    >
      <div className={styles.goalFill} style={{ width: `${pct}%` }} />
    </div>
  )
}

/**
 * BodyStaging — página candidata: caminho, selo `staging`, trecho, âncoras (ux.md §5).
 *
 * Origem:
 * - Design (ux.md §5): staging com selo.
 * - ADR-0008: trecho/âncoras são OPCIONAIS no contrato — ausente fica omitido,
 *   nunca inventado.
 */
function BodyStaging({ entry }: { entry: FeedEntry }) {
  if (!entry.staging) return null

  return (
    <ul className={styles.stagingList}>
      {entry.staging.pages.map((page) => (
        <li key={page.path} className={styles.stagingItem}>
          <div className={styles.stagingHead}>
            <span className={styles.stagingPath}>{page.path}</span>
            <span className={styles.stagingBadge}>staging</span>
          </div>
          {page.trecho && <p className={styles.stagingExcerpt}>{page.trecho}</p>}
          {page.ancoras && page.ancoras.length > 0 && (
            <ul className={styles.stagingAnchors}>
              {page.ancoras.map((anchor, idx) => (
                <li key={idx}>{anchor}</li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  )
}

/**
 * BodySource — tile do domínio (inicial em mono), título linkado, capa 16:9 (ux.md §5).
 *
 * Origem:
 * - Design (ux.md §5): fonte com tile + título linkado + capa quando há OG image.
 * - O selo `gerada` do desenho fica PENDENTE: não existe campo no contrato e
 *   derivar de substring da evidência é o anti-padrão que o P9 refutou.
 *   Sem campo, sem selo (dado ausente não se inventa).
 */
function BodySource({ entry }: { entry: FeedEntry }) {
  const primary = entry.sources[0]
  if (!primary) return null

  // tile do domínio: inicial do host, derivada da URL — nunca hardcoded
  let initial = '·'
  try {
    const host = new URL(primary.url).hostname
    if (host[0]) initial = host[0].toUpperCase()
  } catch {
    if (primary.title[0]) initial = primary.title[0].toUpperCase()
  }

  return (
    <div className={styles.bodySource}>
      <div className={styles.sourceHead}>
        <span className={styles.domainTile} aria-hidden="true">
          {initial}
        </span>
        <a className={styles.sourceLink} href={primary.url} target="_blank" rel="noreferrer">
          {primary.title}
        </a>
      </div>
      {primary.og_image && (
        <img className={styles.sourceCover} src={primary.og_image} alt={primary.title} loading="lazy" />
      )}
    </div>
  )
}
