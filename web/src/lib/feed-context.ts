import { createContext, useContext } from 'react'
import type { useFeed } from './useFeed'

/**
 * Uma fonte de dados para a casca inteira: a contagem da sidebar e a lista da
 * Feed saem do mesmo payload — sem duas buscas que podem divergir.
 */
export type FeedContextValue = ReturnType<typeof useFeed>

export const FeedContext = createContext<FeedContextValue | null>(null)

export function useFeedContext(): FeedContextValue {
  const value = useContext(FeedContext)
  if (!value) throw new Error('useFeedContext precisa estar dentro de <FeedProvider>')
  return value
}
