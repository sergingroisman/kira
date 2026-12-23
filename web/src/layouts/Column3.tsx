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
import type { FeedStatus } from '../lib/api'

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
    if (callsUsed === null || callsMax === null) return '—'
    if (callsUsed === 0 && callsMax === 0) return '—' // sem API
    return `${callsUsed}/${callsMax}`
  }

  const formatRounds = () => {
    if (rounds === null) return '—'
    if (rounds === 0) return '—' // sem API
    return String(rounds)
  }

  const formatNextRound = () => {
    if (!nextRound) return '—'
    // ISO string → "06:00 amanhã" (provisório, Pedra D melhora)
    const date = new Date(nextRound)
    const hours = date.getHours().toString().padStart(2, '0')
    const minutes = date.getMinutes().toString().padStart(2, '0')
    return `${hours}:${minutes}`
  }

  return (
    <div
      className="column3"
      style={{ width: open ? '440px' : '36px' }}
    >
      {!open ? (
        // Rail fechado (36px) — ux.md §3.2
        <div className="rail-closed">
          <button
            type="button"
            className="rail-toggle"
            onClick={() => setOpen(true)}
            aria-label="Abrir coluna de estado"
            title="Abrir coluna de estado"
          >
            <Mascot height={24} />
          </button>

          <div className="rail-numbers">
            <span>{formatNextRound()}</span>
            <span>{formatCalls()}</span>
            <span>{formatRounds()}</span>
          </div>

          <button
            type="button"
            className="rail-toggle"
            onClick={() => setOpen(true)}
            aria-label="Abrir coluna de estado"
            title="Abrir coluna de estado"
          >
            {/* Ícone de painel — provisório, Pedra B1 define */}
            <span>☰</span>
          </button>
        </div>
      ) : (
        // Coluna aberta (440px) — ux.md §3.3
        <div className="rail-open">
          <header className="rail-header">
            <span className="rail-diamond" /> {/* losango laranja */}
            <span>item 4821</span>
            <span>escrita</span>
            <span>Azure.DevOps</span>
            <span>48 min</span>
            <button
              type="button"
              className="rail-close"
              onClick={() => setOpen(false)}
              aria-label="Fechar coluna de estado"
            >
              ×
            </button>
          </header>

          <div className="rail-content">
            {/* Dossiê — provisório, Pedra E implementa completo */}
            <p>Coluna de estado (dossiê)</p>
            <p>Pedra E implementa: comando, efeitos, fontes, trilha</p>
          </div>
        </div>
      )}
    </div>
  )
}
