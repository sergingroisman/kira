import { useCallback, useEffect, useState } from 'react'
import { getFeed, type FeedPayload } from './api'

type FeedState =
  | { status: 'loading' }
  | { status: 'ready'; data: FeedPayload }
  | { status: 'error'; message: string }

export function useFeed() {
  const [state, setState] = useState<FeedState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    getFeed(controller.signal)
      .then((data) => {
        if (active) setState({ status: 'ready', data })
      })
      .catch((cause: unknown) => {
        if (!active) return
        const message =
          cause instanceof Error ? cause.message : 'falha desconhecida ao ler o feed local'
        setState({ status: 'error', message })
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
