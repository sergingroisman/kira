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
type DossierState = { loadedFor: string | null; detail: ItemDetail | null }

export function Column3({ status, entry, feedSource, open, onOpen, onClose }: Column3Props) {
  // Dossiê do item selecionado — GET /api/feed/:id (F0: mock quando o feed é mock)
  const [dossier, setDossier] = useState<DossierState>({ loadedFor: null, detail: null })
  const loading = entry !== null && dossier.loadedFor !== entry.id

  useEffect(() => {
    if (!entry) return
    let active = true
    const controller = new AbortController()

    getItemDetail(entry.id, controller.signal, { fallbackMock: feedSource === 'mock' })
      .then((data) => {
        if (active) setDossier({ loadedFor: entry.id, detail: data })
      })
      .catch(() => {
        if (active) setDossier({ loadedFor: entry.id, detail: null })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [entry, feedSource])

  // Leitura do lote AA-Z (ux.md §9, Q4): zero REAL mostra "0" (medida honesta);
  // ausência vira "—" com a causa no tooltip — nunca "0" para dado ausente.
  type RailValue = { value: string; cause: string | null }

  const callsUsed = status?.calls_used ?? null
  const callsMax = status?.calls_max ?? null
  const rounds = status?.rounds_today ?? null
  const nextRound = status?.next_round_at ?? null

  const formatCalls = (): RailValue => {
    if (status === null) return { value: '—', cause: 'sem status do backend' }
    if (callsUsed === null || callsMax === null) {
      return { value: '—', cause: 'sem contagem de chamadas no status' }
    }
    return { value: `${callsUsed}/${callsMax}`, cause: null }
  }

  const formatRounds = (): RailValue => {
    if (status === null) return { value: '—', cause: 'sem status do backend' }
    if (rounds === null) return { value: '—', cause: 'sem contagem de rodadas no status' }
    return { value: String(rounds), cause: null }
  }

  const formatNextRound = (): RailValue => {
    if (status === null) return { value: '—', cause: 'sem status do backend' }
    if (nextRound === null || nextRound === '') {
      return { value: '—', cause: 'sem rodada agendada' }
    }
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
            {/* cause !== null: o texto é só "—", então o span vira role="img"
                (ARIA 1.2 proíbe aria-label em generic) e anuncia a causa no
                aria-label; cause === null: valor real acessível, sem role/aria */}
            <span
              title={nextRoundFmt.cause ?? undefined}
              role={nextRoundFmt.cause !== null ? 'img' : undefined}
              aria-label={nextRoundFmt.cause ?? undefined}
            >
              {nextRoundFmt.value}
            </span>
            <span
              title={calls.cause ?? undefined}
              role={calls.cause !== null ? 'img' : undefined}
              aria-label={calls.cause ?? undefined}
            >
              {calls.value}
            </span>
            <span
              title={roundsFmt.cause ?? undefined}
              role={roundsFmt.cause !== null ? 'img' : undefined}
              aria-label={roundsFmt.cause ?? undefined}
            >
              {roundsFmt.value}
            </span>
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
                <span>item {loading ? '—' : dossier.detail?.item_id ?? '—'}</span>
                <span>{bodyLabel[entry.kind]}</span>
                {!loading && dossier.detail?.domain ? <span>{dossier.detail.domain}</span> : null}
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

          {/* Rail aberto rotula completo (ux.md §9, Q4): zero real é "0",
              ausência é "—" com a causa no tooltip; na ausência o item vira
              role="img" (aria-label não é válido em span generic, ARIA 1.2) */}
          <div className={styles['rail-status']}>
            <span
              className={styles['rail-status-item']}
              title={roundsFmt.cause ?? undefined}
              role={roundsFmt.cause !== null ? 'img' : undefined}
              aria-label={roundsFmt.cause ?? undefined}
            >
              <span className={styles['rail-status-label']}>rodadas hoje</span>
              <span className={styles['rail-status-value']}>{roundsFmt.value}</span>
            </span>
            <span
              className={styles['rail-status-item']}
              title={calls.cause ?? undefined}
              role={calls.cause !== null ? 'img' : undefined}
              aria-label={calls.cause ?? undefined}
            >
              <span className={styles['rail-status-label']}>chamadas de LLM</span>
              <span className={styles['rail-status-value']}>{calls.value}</span>
            </span>
            <span
              className={styles['rail-status-item']}
              title={nextRoundFmt.cause ?? undefined}
              role={nextRoundFmt.cause !== null ? 'img' : undefined}
              aria-label={nextRoundFmt.cause ?? undefined}
            >
              <span className={styles['rail-status-label']}>próxima rodada</span>
              <span className={styles['rail-status-value']}>{nextRoundFmt.value}</span>
            </span>
          </div>

          <div className={styles['rail-content']}>
            {/* Sem entrada, dossiê NENHUM — dossiê de item anterior é evidência
                fantasma (judge E; causa-raiz do estado morto fica para a F1) */}
            {entry ? <Dossier loading={loading} detail={dossier.detail} /> : null}
          </div>
        </>
      )}
    </div>
  )
}
