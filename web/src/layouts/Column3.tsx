/**
 * Column3 — coluna de estado (dossiê + rail).
 *
 * Origem:
 * - Design (ux.md §3.2): rail fechado = pato 24px + números + ícone painel.
 * - Design (ux.md §3.3): coluna aberta = dossiê (comando, efeitos, fontes, trilha).
 * - REA (Grok): machine-activity com eventos timestamped.
 * - Design (ux.md §8.7): persistência em memória por sessão (não localStorage).
 */

import { useState } from 'react'
import { Mascot } from '../brand/Mascot'
import { Icon } from '../components/Icon'
import type { FeedStatus } from '../lib/api'
import styles from './Column3.module.css'

type Column3Props = {
  status: FeedStatus | null
}

export function Column3({ status }: Column3Props) {
  const [open, setOpen] = useState(false)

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
            onClick={() => setOpen(true)}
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
            onClick={() => setOpen(true)}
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
            <span className={styles['rail-diamond']} />
            <span>item 4821</span>
            <span>escrita</span>
            <span>Azure.DevOps</span>
            <span>48 min</span>
            <button
              type="button"
              className={styles['rail-close']}
              onClick={() => setOpen(false)}
              aria-label="Fechar a coluna de estado"
            >
              ×
            </button>
          </header>

          <div className={styles['rail-content']}>
            {/* Dossiê — provisório, Pedra E implementa completo */}
            <p>Coluna de estado (dossiê)</p>
            <p>Pedra E implementa: comando, efeitos, fontes, trilha</p>
          </div>
        </>
      )}
    </div>
  )
}
