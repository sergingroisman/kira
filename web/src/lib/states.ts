/**
 * states.ts — constantes visuais do feed: estado, espera e ícone por corpo.
 *
 * Origem:
 * - Pedra D: convenção única de estado (docs/plans/feed-redesign-pedras.md).
 * - ux.md §6: rótulos em idioma humano ("aguarda você") + tons da barra.
 * - ux.md §7.4: kindIcon (mapeamento do Feed.tsx antigo) — DECIDIDO pelo dono
 *   (23/12): os três mapas de constante visual moram aqui, não nos componentes.
 * - ux-kombai §10.02: rótulo de estado em TEXTO pede âmbar escuro ≥4,5:1 —
 *   o --warn atual é PROVISÓRIO (medido 3,92:1 sobre o --surface-sunken,
 *   judge C2); o valor final vem do lote do design, nunca inventado aqui.
 */

import type { FeedKind, FeedState, FeedTone } from './api'

type BodyIcon =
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
export type WaitingState = Extract<
  FeedState,
  'awaiting_human' | 'awaiting_approval' | 'awaiting_review'
>

// Rótulo por state — fallback para corpos fora da lista de espera do §6
const labelByState: Record<WaitingState, string> = {
  awaiting_human: 'aguarda você',
  awaiting_approval: 'aguarda aprovação',
  awaiting_review: 'aguarda revisão',
}

/**
 * ux.md §6 congela o rótulo POR CORPO ("estados escritos no card, por corpo"):
 * "aguarda você" (achados, ESCRITA, staging) · "aguarda aprovação" (correção) ·
 * "aguarda revisão" (rascunho). O state técnico da escrita é awaiting_approval,
 * mas o rótulo que o design manda é "aguarda você" — a escrita espera VOCÊ.
 * (ux-kombai §4, que amarra rótulo ao state, é evidência RE, não spec —
 * design congelado vence; divergência registrada pelo judge da Pedra D.)
 */
const labelByKind: Partial<Record<FeedKind, string>> = {
  findings: 'aguarda você',
  approval: 'aguarda você',
  staging: 'aguarda você',
  correction: 'aguarda aprovação',
  draft: 'aguarda revisão',
  // ADR-0010/F1b: o caso Diagnostics espera VOCÊ revisar as âncoras — mesma
  // leitura de §6 (pendência humana), decidida junto com o dono
  diagnostics: 'aguarda você',
}

export function waitingLabel(kind: FeedKind, state: WaitingState): string {
  return labelByKind[kind] ?? labelByState[state]
}

// kind → ícone do post (ux.md §4; mapeamento herdado do Feed.tsx antigo)
export const kindIcon: Record<FeedKind, BodyIcon> = {
  findings: 'alert',
  correction: 'clock',
  approval: 'check',
  answer: 'magnifier',
  draft: 'branch',
  goal: 'target',
  staging: 'file',
  source: 'books',
  // ADR-0010: 9º kind (F1) — reusa o ícone lupa do acervo até o design responder
  diagnostics: 'magnifier',
}

// kind → nome do corpo (ux.md §5/§7.2 batiza: Fonte, Achados, Correção, Escrita,
// Resposta, Rascunho, Meta, Staging) — usado no cabeçalho do dossiê (§3.3 "tipo")
export const bodyLabel: Record<FeedKind, string> = {
  source: 'fonte',
  findings: 'achados',
  correction: 'correção',
  approval: 'escrita',
  answer: 'resposta',
  draft: 'rascunho',
  goal: 'meta',
  staging: 'staging',
  // ADR-0010: 9º corpo — "Diagnóstico" é o rótulo do menu §7.1 (design dado)
  diagnostics: 'diagnóstico',
}

/**
 * Idade de espera por extenso a partir de awaiting_since — ux.md §6
 * ("aguardando desde 14:06 · 48 min"). Relógio SÓ no render (a idade nunca
 * mora no mock — contrato); horário em UTC (decisão da Pedra B).
 */
export function waitingSince(awaiting_since: string): string {
  const desde = new Date(awaiting_since)
  if (Number.isNaN(desde.getTime())) return ''
  const agora = new Date()
  const minutos = Math.max(0, Math.floor((agora.getTime() - desde.getTime()) / 60000))
  const hora = `${String(desde.getUTCHours()).padStart(2, '0')}:${String(
    desde.getUTCMinutes(),
  ).padStart(2, '0')}`
  const idade =
    minutos < 60 ? `${minutos} min` : `${Math.floor(minutos / 60)} h ${minutos % 60} min`
  // Frase literal de ux.md §6 ("aguardando desde 14:06 · 48 min")
  return `aguardando desde ${hora} · ${idade}`
}
