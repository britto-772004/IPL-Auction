import { useCallback, useEffect, useRef } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { refreshAccessToken } from "@/lib/api"
import { AuctionSocket } from "@/modules/live-auction/services/auction-socket"
import { useLiveAuctionStore } from "@/modules/live-auction/store/auction-store"
import type { Effect } from "@/modules/live-auction/types"
import { announcer } from "@/modules/live-auction/voice/announcer"
import { playSound } from "@/modules/live-auction/voice/sounds"
import { useAuthStore } from "@/stores/auth-store"
import { getRoomToken } from "@/stores/room-session-store"

export type ConnectionMode = "participant" | "admin"

export function liveKey(roomId: string, scope: string) {
  return ["live", roomId, scope] as const
}

export function useAuctionConnection(roomId: string, mode: ConnectionMode | null, onKicked: () => void) {
  const socketRef = useRef<AuctionSocket | null>(null)
  const client = useQueryClient()
  const kickedRef = useRef(onKicked)

  useEffect(() => {
    kickedRef.current = onKicked
  }, [onKicked])

  useEffect(() => {
    if (!mode) return
    const store = useLiveAuctionStore.getState()
    store.reset()

    const runEffects = (effects: Effect[]) => {
      for (const effect of effects) {
        switch (effect.kind) {
          case "sound":
            playSound(effect.sound)
            break
          case "announce":
            announcer.enqueue(effect.key, effect.text, effect.priority)
            break
          case "toast":
            toast[effect.level](effect.message)
            break
          case "invalidate":
            for (const scope of effect.scopes) void client.invalidateQueries({ queryKey: liveKey(roomId, scope) })
            break
          case "bid-settled": {
            const pending = useLiveAuctionStore.getState().pendingBid
            if (!effect.requestId || pending?.requestId === effect.requestId) {
              useLiveAuctionStore.getState().setPendingBid(null)
            }
            break
          }
          case "kicked":
            kickedRef.current()
            break
        }
      }
    }

    const socket = new AuctionSocket({
      roomId,
      getCredentials: async () => {
        if (mode === "participant") {
          const token = getRoomToken(roomId)
          return token ? { participant_token: token } : null
        }
        const token = (await refreshAccessToken()) ?? useAuthStore.getState().accessToken
        return token ? { access_token: token } : null
      },
      onMessage: (message) => runEffects(useLiveAuctionStore.getState().receive(message)),
      onStatus: (status) => {
        useLiveAuctionStore.getState().setConnection(status)
        // Catch up on chat that was sent while we were offline.
        if (status === "open") void client.invalidateQueries({ queryKey: liveKey(roomId, "chat") })
      },
    })
    socketRef.current = socket
    void socket.connect()

    const onVisible = () => {
      if (document.visibilityState === "visible") socket.requestState()
    }
    document.addEventListener("visibilitychange", onVisible)

    return () => {
      document.removeEventListener("visibilitychange", onVisible)
      socket.close()
      announcer.stop()
      socketRef.current = null
    }
  }, [roomId, mode, client])

  const send = useCallback((message: Record<string, unknown>) => socketRef.current?.send(message) ?? false, [])
  const requestState = useCallback(() => socketRef.current?.requestState(), [])

  return { send, requestState }
}
