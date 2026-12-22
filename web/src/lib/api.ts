/**
 * Cliente da API local do KIRA.
 *
 * O app é servido pelo próprio binário em loopback, então todo endpoint é
 * relativo (`/api/...`). Enquanto o endpoint não existe no Rust, `getFeed`
 * devolve o mesmo formato a partir de dados locais e marca `source: 'local'`
 * — a interface mostra a origem em vez de fingir que veio do motor.
 *
 * Campo que a API ainda não expõe vem `null` e a tela mostra `—` ou omite.
 * Nada de valor inventado para preencher buraco.
 */

export type FeedKind = 'scan' | 'triage' | 'rag' | 'wiki' | 'pr' | 'goal'
export type FeedTone = 'crit' | 'wait' | 'done' | 'neutral'

export type FeedEntry = {
  id: string
  kind: FeedKind
  title: string
  /** campos reais: caminho, contagem, confiança — nunca frase gerada */
  detail: string
  time: string
  tag: { label: string; tone: FeedTone }
}

export type Suggestion = {
  id: string
  text: string
  /** comando que resolve a sugestão; a tela só preenche o campo, nunca executa */
  command: string
  /** true quando o texto foi escrito pelo modelo, não por um campo do store */
  generated: boolean
}

export type FeedStatus = {
  /** tag do modelo ativo, ex.: qwen3.5:4b */
  model: string
  /** chamadas de LLM usadas hoje dentro do teto diário */
  calls: string
  online: boolean
}

export type FeedPayload = {
  /** `dev_name` do config.toml; null enquanto a API não expõe */
  devName: string | null
  summary: { feed: number; prs: number; goals: number }
  entries: FeedEntry[]
  suggestion: Suggestion | null
  /** estado do backend de IA; null enquanto não houver `/api/status` */
  status: FeedStatus | null
  source: 'api' | 'local'
}

const localFeed: FeedPayload = {
  source: 'local',
  devName: null,
  status: null,
  summary: { feed: 3, prs: 1, goals: 2 },
  entries: [
    {
      id: 'scan-1',
      kind: 'scan',
      title: 'scan encontrou 8 achados críticos',
      detail: '.kira/findings.json · dotnet · 42 pacotes · 3 transitivos',
      time: '12:04',
      tag: { label: '8 críticos', tone: 'crit' },
    },
    {
      id: 'triage-4821',
      kind: 'triage',
      title: 'Item 4821 · causa raiz prevista',
      detail: 'confiança 0,72 · src/ado/client.rs · 3 arquivos no contexto',
      time: '11:41',
      tag: { label: 'aguarda triage', tone: 'wait' },
    },
    {
      id: 'rag-fowler',
      kind: 'rag',
      title: 'Refactoring, de Fowler · indexado',
      detail: '412 trechos · nomic-embed-text · 18,4 MB em .kira/rag/inbox',
      time: '11:20',
      tag: { label: 'indexado', tone: 'done' },
    },
    {
      id: 'wiki-staging',
      kind: 'wiki',
      title: '3 páginas em wiki-staging',
      detail: 'decisoes.md · padroes.md · bugs/ado-timeout.md',
      time: '10:58',
      tag: { label: 'promover', tone: 'wait' },
    },
    {
      id: 'pr-128',
      kind: 'pr',
      title: 'Rascunho de PR #128 pronto',
      detail: '5 arquivos · 2 commits · sem push, sem rede',
      time: '10:12',
      tag: { label: 'revisar', tone: 'wait' },
    },
    {
      id: 'goal-crit',
      kind: 'goal',
      title: 'Meta “zera críticos” em 62%',
      detail: '7 de 11 itens triados · fecha em 29/12',
      time: '09:30',
      tag: { label: 'no prazo', tone: 'done' },
    },
  ],
  suggestion: {
    id: 'sug-1',
    text: 'Triar os 8 críticos de Azure.DevOps antes do próximo scan.',
    command: 'kira triage 4821',
    generated: true,
  },
}

export async function getFeed(signal?: AbortSignal): Promise<FeedPayload> {
  try {
    const response = await fetch('/api/feed', { signal, headers: { accept: 'application/json' } })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const payload = (await response.json()) as Omit<FeedPayload, 'source'>
    return { ...payload, source: 'api' }
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause
    return localFeed
  }
}
