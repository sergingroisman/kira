/**
 * states.ts — constantes visuais do feed: estado, espera e ícone por corpo.
 *
 * Origem:
 * - Pedra D: convenção única de estado (docs/plans/feed-redesign-pedras.md).
 * - ux.md §6: rótulos em idioma humano ("aguarda você") + tons da barra.
 * - ux.md §7.4: kindIcon (mapeamento do Feed.tsx antigo) — DECIDIDO pelo dono
 *   (23/12): os três mapas de constante visual moram aqui, não nos componentes.
 * - ux-kombai §10.02: rótulo de estado em TEXTO pede âmbar escuro ≥4,5:1 —
 *   o --warn atual é PROVISÓRIO (medido 3,92:1 sobre #fffdf8, judge C2);
 *   o valor final vem do lote do design, nunca inventado aqui.
 */

import type { FeedKind, FeedState, FeedTone } from './api'

type IconeCorpo =
  | 'alert'
  | 'clock'
  | 'check'
  | 'magnifier'
  | 'branch'
  | 'target'
  | 'file'
  | 'books'

// state → tom da barra de cor do card (ux.md §6)
export const stateTone: Record<FeedState, FeedTone> = {
  awaiting_human: 'wait',
  awaiting_approval: 'wait',
  awaiting_review: 'wait',
  ok: 'done',
  failed: 'crit',
}

// Os 3 estados que esperam alguém — ux.md §6 ("O Feed só mostra os três de espera")
export type EstadoEspera = Extract<
  FeedState,
  'awaiting_human' | 'awaiting_approval' | 'awaiting_review'
>

// state → rótulo da pílula de espera
export const esperaRotulo: Record<EstadoEspera, string> = {
  awaiting_human: 'aguarda você',
  awaiting_approval: 'aguarda aprovação',
  awaiting_review: 'aguarda revisão',
}

// kind → ícone do post (ux.md §4; mapeamento herdado do Feed.tsx antigo)
export const kindIcon: Record<FeedKind, IconeCorpo> = {
  findings: 'alert',
  correction: 'clock',
  approval: 'check',
  answer: 'magnifier',
  draft: 'branch',
  goal: 'target',
  staging: 'file',
  source: 'books',
}

/**
 * Idade de espera por extenso a partir de awaiting_since — ux.md §6
 * ("aguardando desde 14:06 · 48 min"). Relógio SÓ no render (a idade nunca
 * mora no mock — contrato); horário em UTC (decisão da Pedra B).
 */
export function esperaDesde(awaiting_since: string): string {
  const desde = new Date(awaiting_since)
  if (Number.isNaN(desde.getTime())) return ''
  const agora = new Date()
  const minutos = Math.max(0, Math.floor((agora.getTime() - desde.getTime()) / 60000))
  const hora = `${String(desde.getUTCHours()).padStart(2, '0')}:${String(
    desde.getUTCMinutes(),
  ).padStart(2, '0')}`
  const idade =
    minutos < 60 ? `${minutos} min` : `${Math.floor(minutos / 60)} h ${minutos % 60} min`
  return `desde ${hora} · ${idade}`
}
