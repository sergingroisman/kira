/**
 * Contrato de dados do Feed (v3) — §7.3 do ux.md
 *
 * Origem:
 * - REA (Hatch/Muse/Grok): vocabulário 2 camadas — UI fala humano, código fala técnico
 * - Design (ux.md §7.3): campos que a tela precisa
 * - Legado: api.ts antigo tinha 6 kinds, status.calls string, sem awaiting_since
 *
 * Mudanças principais:
 * - FeedKind: 6 → 8 valores (source, findings, correction, approval, answer, draft, goal, staging)
 * - state: enum forte (awaiting_human/awaiting_approval/awaiting_review/ok/failed) — era tag.label string livre
 * - calls_used/calls_max: inteiros — era status.calls string
 * - awaiting_since: novo (idade da espera)
 * - rounds_today, next_round_at: novos (rail do pato)
 * - provider_state.last_ok_at: novo ("online · há 19 min")
 * - sources[{url, title, og_image}]: novo ("2 fontes · 1 link")
 * - ItemDetail: novo (dossiê coluna 3: comando, efeitos, fontes, trilha)
 */

// ---------- Kinds (8 corpos do design) ----------

export type FeedKind =
  | 'source'
  | 'findings'
  | 'correction'
  | 'approval'
  | 'answer'
  | 'draft'
  | 'goal'
  | 'staging'
  /** ADR-0010 (F1): o caso Diagnostics no Feed — o §5 congela 8 corpos, mas o
   * DoD do mvp-v3 §5 ("card Diagnostics no Feed com pílula de estado") foi
   * aprovado pelo dono; corpo = lista de âncoras + remediation (F1b desenha). */
  | 'diagnostics'

// ---------- Estados semânticos ----------

export type FeedState =
  | 'awaiting_human'
  | 'awaiting_approval'
  | 'awaiting_review'
  | 'ok'
  | 'failed'

export type FeedTone = 'crit' | 'wait' | 'done' | 'neutral'

// ---------- Tipos do feed ----------

export type Source = {
  url: string
  title: string
  og_image: string | null
  /** classificação da fonte: repositório · wiki · livro · blog · etc.
   * P9: evita sniffing por substring (https:// → "repositório") */
  type?: 'repository' | 'wiki' | 'book' | 'blog' | 'docs'
}

/** Dados estruturados por kind — usados para calcular fatos no rodapé.
 * Cada kind preenche o que faz sentido; campos ausentes = fato usa fallback.
 */
export type FindingsData = {
  critical: number
  total: number
  items: Array<{
    pkg: string
    version: string
    severity: 'crit' | 'high' | 'medium' | 'low'
    scope: 'transitivo' | 'direto'
  }>
}

export type CorrectionData = {
  options: Array<{ text: string; suggested?: boolean }>
}

/** ADR-0008: extensão opcional do §7.3 — o card de escrita (ux.md §5) mostra
 * o comando em cerca pontilhada + efeitos, que antes só existiam no ItemDetail. */
export type ApprovalData = {
  /** comando pendente de aprovação humana — mostrado em cerca, nunca executado (ADR-0004) */
  command: string
  /** efeitos declarados da escrita: disco · rede · llm, um por linha */
  effects: Array<{
    kind: 'disk' | 'net' | 'llm'
    detail: string
  }>
}

export type DraftData = {
  files: Array<{
    path: string
    additions: number
    deletions: number
  }>
}

export type GoalData = {
  progress: {
    done: number
    total: number
  }
  deadline?: string
}

export type StagingData = {
  /** ADR-0008: trecho/âncoras opcionais — desenho §5 exige selo + trecho + âncoras */
  pages: Array<{ path: string; trecho?: string; ancoras?: string[] }>
}

export type AnswerData = {
  tokens_used: number
  text: string
  generated: boolean
}

/** ADR-0010: dados do caso Diagnostics — shape 1:1 do report da R0b1
 * (kind/path/line/exists/text + summary + remediation em erro). */
export type DiagnosticsData = {
  case_id: number
  anchors: Array<{
    kind: string
    path: string
    line: number | null
    exists: boolean
    text: string
  }>
  summary: { findings: number; found: number; not_found: number }
  remediation?: string
}

export type FeedEntry = {
  id: string
  kind: FeedKind
  title: string
  /** campos reais: caminho, contagem, confiança — nunca frase gerada */
  detail: string
  time: string
  /** estado semântico (era tag.label string livre — agora enum forte) */
  state: FeedState
  /** idade da espera (novo — "aguardando desde 14:06") */
  awaiting_since: string | null
  /** fontes ancoradas (novo — "2 fontes · 1 link") */
  sources: Source[]
  /** Dados estruturados por kind — fatos do rodapé derivam daqui */
  findings?: FindingsData
  correction?: CorrectionData
  /** ADR-0008: dados da escrita pendente (comando + efeitos) para o card §5 */
  approval?: ApprovalData
  /** ADR-0010: dados do caso Diagnostics (âncoras do triage) */
  diagnostics?: DiagnosticsData
  draft?: DraftData
  goal?: GoalData
  staging?: StagingData
  answer?: AnswerData
}

export type ItemDetail = {
  /** ADR-0009: id do item do cabeçalho §3.3 (ex.: "4821" — a UI compõe "item 4821") */
  item_id?: string
  /** ADR-0009: domínio do item do cabeçalho §3.3 (ex.: "Azure.DevOps") */
  domain?: string
  /** comando a copiar (ex: "kira approve 4821") */
  command: string
  /** efeitos declarados: disk/net/llm */
  effects: Array<{
    kind: 'disk' | 'net' | 'llm'
    detail: string
  }>
  /** fontes ancoradas (3 linhas: arquivo:linhas · página:idade · chamada:modelo) */
  sources: Source[]
  /** trail de machine-activity (eventos timestamped) */
  trail: Array<{
    hora: string
    evento: string
  }>
}

export type ProviderState = {
  /** tag do modelo ativo, ex.: qwen3.5:4b; null na F2a (sem chamada de LLM não
   * há modelo com last_ok_at — dado ausente é null, nunca valor decorativo) */
  model: string | null
  /** última vez que respondeu ok (novo — "online · há 19 min") */
  last_ok_at: string | null
}

export type FeedStatus = {
  provider: ProviderState
  /** chamadas de LLM usadas hoje — INTEIRO (era string) */
  calls_used: number
  /** teto diário — INTEIRO (era string) */
  calls_max: number
  /** rodadas executadas hoje (novo — "3 rodadas") */
  rounds_today: number
  /** próxima rodada agendada (novo — "06:00 amanhã") */
  next_round_at: string | null
}

export type FeedSummary = {
  /** contagem do menu "Feed 5" */
  feed: number
  /** contagem do menu "Wiki 2" */
  staging: number
}

export type FeedPayload = {
  /** dev_name do config.toml; null enquanto a API não expõe */
  devName: string | null
  summary: FeedSummary
  entries: FeedEntry[]
  /** estado do backend de IA; null enquanto não houver /api/status */
  status: FeedStatus | null
  source: 'api' | 'mock'
}

// ---------- API ----------

/// POST /api/project/sync — ponte offline (F1): o texto vira caso; o id nasce
/// no server (Ajuste 2 do dono). repo_root é OPCIONAL — sem a tela Projeto
/// (§7.1 parcial) o web não tem o caminho; o bin cai no cwd do server.
export type SyncResult = {
  case_id: number
  status: 'ok' | 'error'
  remediation?: string
}

export async function postProjectSync(text: string, repoRoot?: string): Promise<SyncResult> {
  const response = await fetch('/api/project/sync', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(repoRoot ? { text, repo_root: repoRoot } : { text }),
  })
  const body = (await response.json().catch(() => null)) as
    | (SyncResult & { error?: string })
    | { error: string }
    | null
  if (!response.ok) {
    throw new Error(body && 'error' in body ? body.error : `HTTP ${response.status}`)
  }
  if (!body || !('case_id' in body)) {
    throw new Error('o server respondeu sem case_id — verifique a versão do kira server.')
  }
  return body
}

export async function getFeed(signal?: AbortSignal): Promise<FeedPayload> {
  try {
    const response = await fetch('/api/feed', {
      signal,
      headers: { accept: 'application/json' },
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const payload = (await response.json()) as Omit<FeedPayload, 'source'>
    return { ...payload, source: 'api' }
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause
    // Fallback para mock quando API não existe (F0) ou falha.
    // ?mock=alt: mock de estados variados, SÓ em dev (guard do dono, Pedra D —
    // em prod a URL com ?mock=alt não altera o feed).
    const params = new URLSearchParams(window.location.search)
    const useAltMock = import.meta.env.DEV && params.get('mock') === 'alt'
    const { mockFeed, mockFeedAlt } = await import('./feed-mock')
    const mock = useAltMock ? mockFeedAlt : mockFeed
    return { ...mock, source: 'mock' }
  }
}

export async function getItemDetail(
  itemId: string,
  signal?: AbortSignal,
  options?: { fallbackMock?: boolean }
): Promise<ItemDetail | null> {
  try {
    const response = await fetch(`/api/feed/${itemId}`, {
      signal,
      headers: { accept: 'application/json' },
    })
    if (!response.ok) return null
    return (await response.json()) as ItemDetail
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause
    // Mock SÓ quando o feed INTEIRO é mock (F0): com feed real, dossiê ausente
    // é null ("—" na tela) — o dossiê de OUTRO item é evidência fantasma (judge E)
    if (!options?.fallbackMock) return null
    const { mockItemDetail } = await import('./feed-mock')
    return mockItemDetail
  }
}
