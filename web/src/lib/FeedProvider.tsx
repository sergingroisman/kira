import type { ReactNode } from 'react'
import { FeedContext } from './feed-context'
import { useFeed } from './useFeed'

export function FeedProvider({ children }: { children: ReactNode }) {
  const feed = useFeed()
  return <FeedContext.Provider value={feed}>{children}</FeedContext.Provider>
}
