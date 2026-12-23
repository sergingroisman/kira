import { useCallback, useEffect, useRef, useState } from 'react'
import { getFeed, type FeedPayload } from './api'

type FeedState =
  | { status: 'loading' }
  | { status: 'ready'; data: FeedPayload }
  | { status: 'error'; message: string }
  /** F1: o server REAL sumiu — último feed api + idade derivada NO render */
  | { status: 'offline'; data: FeedPayload; offlineSince: string }

export function useFeed() {
  const [state, setState] = useState<FeedState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  // último feed de API real — a idade do offline nasce daqui (memória de sessão)
  const lastApi = useRef<{ at: string; data: FeedPayload } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    getFeed(controller.signal)
      .then((data) => {
        if (!active) return
        if (data.source === 'api') {
          lastApi.current = { at: new Date().toISOString(), data }
          setState({ status: 'ready', data })
          return
        }
        // feed mock: dev sem server (F0 segue de pé) — OU o server real caiu:
        // tínhamos api antes → offline com a idade do último sucesso (F1)
        const last = lastApi.current
        if (last) {
          setState({ status: 'offline', data: last.data, offlineSince: last.at })
        } else {
          setState({ status: 'ready', data })
        }
      })
      .catch((cause: unknown) => {
        if (!active) return
        const message =
          cause instanceof Error ? cause.message : 'falha desconhecida ao ler o feed local'
        const last = lastApi.current
        if (last) {
          setState({ status: 'offline', data: last.data, offlineSince: last.at })
        } else {
          setState({ status: 'error', message })
        }
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [attempt])

  const retry = useCallback(() => {
    // volta ao esqueleto no próprio evento, não dentro do efeito
    setState({ status: 'loading' })
    setAttempt((value) => value + 1)
  }, [])

  return { state, retry }
}
