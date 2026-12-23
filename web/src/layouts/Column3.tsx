/**
 * Column3 — coluna de estado (dossiê + rail).
 *
 * Origem:
 * - Design (ux.md §3.2): rail fechado = pato 24px + números + ícone painel.
 * - Design (ux.md §3.3): coluna aberta = dossiê (comando, efeitos, fontes, trilha).
 * - REA (Grok): machine-activity com eventos timestamped.
 * - Design (ux.md §8.7): persistência em memória por sessão (não localStorage).
 */

import { useEffect, useState } from 'react'
import { Mascot } from '../brand/Mascot'
import { Icon } from '../components/Icon'
import { bodyLabel } from '../lib/states'
import { getItemDetail, type FeedEntry, type FeedStatus, type ItemDetail } from '../lib/api'
import { Dossier } from './Dossier'
import styles from './Column3.module.css'

type Column3Props = {
  status: FeedStatus | null
  /** entrada selecionada — alimenta o cabeçalho §3.3 (tipo · idade) */
  entry: FeedEntry | null
  /** origem do feed: o mock do dossiê só serve quando o feed INTEIRO é mock */
  feedSource: 'api' | 'mock' | null
  /** aberto/fechado controlado pelo Shell — mantém ao trocar de item (§8.7) */
  open: boolean
  onOpen: () => void
  onClose: () => void
}

/** dossiê carregado + PARA QUAL entrada (loading derivado: loadedFor ≠ entry.id) */
type DossieEstado = { loadedFor: string | null; detail: ItemDetail | null }

export function Column3({ status, entry, feedSource, open, onOpen, onClose }: Column3Props) {
  // Dossiê do item selecionado — GET /api/feed/:id (F0: mock quando o feed é mock)
  const [dossie, setDossie] = useState<DossieEstado>({ loadedFor: null, detail: null })
  const carregando = entry !== null && dossie.loadedFor !== entry.id

  useEffect(() => {
    if (!entry) return
    let active = true
    const controller = new AbortController()

    getItemDetail(entry.id, controller.signal, { fallbackMock: feedSource === 'mock' })
      .then((data) => {
        if (active) setDossie({ loadedFor: entry.id, detail: data })
      })
      .catch(() => {
        if (active) setDossie({ loadedFor: entry.id, detail: null })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [entry, feedSource])

  // Fallback sem API: não mostra 0 decorativo — mostra — com causa
  const callsUsed = status?.calls_used ?? null
  const callsMax = status?.calls_max ?? null
  const rounds = status?.rounds_today ?? null
  const nextRound = status?.next_round_at ?? null

  const formatCalls = () => {
    if (callsUsed === null || callsMax === null) return { value: '—', cause: 'sem API' }
    if (callsUsed === 0 && callsMax === 0) return { value: '—', cause: 'sem API' }
    return { value: `${callsUsed}/${callsMax}`, cause: null }
  }

  const formatRounds = () => {
    if (rounds === null) return { value: '—', cause: 'sem API' }
    if (rounds === 0) return { value: '—', cause: 'sem API' }
    return { value: String(rounds), cause: null }
  }

  const formatNextRound = () => {
    if (!nextRound) return { value: '—', cause: 'sem API' }
    // Formata em UTC (evita bug de fuso — ux.md §3.2 mostra 06:00, não 03:00)
    const date = new Date(nextRound)
    if (isNaN(date.getTime())) return { value: '—', cause: 'data inválida' }
    const hours = date.getUTCHours().toString().padStart(2, '0')
    const minutes = date.getUTCMinutes().toString().padStart(2, '0')
    return { value: `${hours}:${minutes}`, cause: null }
  }

  const calls = formatCalls()
  const roundsFmt = formatRounds()
  const nextRoundFmt = formatNextRound()

  return (
    <div className={open ? styles.railOpen : styles.rail}>
      {!open ? (
        // Rail fechado (36px) — ux.md §3.2
        <div className={styles['rail-closed']}>
          <button
            type="button"
            className={styles['rail-toggle']}
            onClick={onOpen}
            aria-label="Abrir a coluna de estado"
            title="Abrir a coluna de estado"
          >
            <Mascot height={24} />
          </button>

          <div className={styles['rail-numbers']}>
            <span title={nextRoundFmt.cause ?? undefined}>{nextRoundFmt.value}</span>
            <span title={calls.cause ?? undefined}>{calls.value}</span>
            <span title={roundsFmt.cause ?? undefined}>{roundsFmt.value}</span>
          </div>

          <button
            type="button"
            className={styles['rail-toggle']}
            onClick={onOpen}
            aria-label="Abrir a coluna de estado"
            title="Abrir a coluna de estado"
          >
            <Icon name="panel" size={17} />
          </button>
        </div>
      ) : (
        // Coluna aberta (440px) — ux.md §3.3
        <>
          <header className={styles['rail-header']}>
            <span className={styles['rail-diamond']} aria-hidden="true" />
            {entry ? (
              <>
                {/* tipo · idade vêm da ENTRADA; id · domínio do ItemDetail (ADR-0009);
                    durante o carregamento, "—" — nunca o dossiê de outro item */}
                <span>item {carregando ? '—' : dossie.detail?.item_id ?? '—'}</span>
                <span>{bodyLabel[entry.kind]}</span>
                {!carregando && dossie.detail?.domain ? <span>{dossie.detail.domain}</span> : null}
                <span>{entry.time}</span>
              </>
            ) : (
              // dossiê aberto sem item escolhido: — com a causa, nunca dado inventado
              <span>— escolha um post para abrir o dossiê</span>
            )}
            <button
              type="button"
              className={styles['rail-close']}
              onClick={onClose}
              aria-label="Fechar a coluna de estado"
            >
              ×
            </button>
          </header>

          <div className={styles['rail-content']}>
            {/* Sem entrada, dossiê NENHUM — dossiê de item anterior é evidência
                fantasma (judge E; causa-raiz do estado morto fica para a F1) */}
            {entry ? <Dossier loading={carregando} detail={dossie.detail} /> : null}
          </div>
        </>
      )}
    </div>
  )
}
