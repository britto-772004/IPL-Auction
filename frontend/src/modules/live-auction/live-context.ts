import { createContext, useContext } from "react"

export interface LiveAuctionContextValue {
  roomId: string
  send: (message: Record<string, unknown>) => boolean
  requestState: () => void
}

export const LiveAuctionContext = createContext<LiveAuctionContextValue | null>(null)

export function useLiveAuction(): LiveAuctionContextValue {
  const value = useContext(LiveAuctionContext)
  if (!value) throw new Error("useLiveAuction must be used inside LiveAuctionContext")
  return value
}
