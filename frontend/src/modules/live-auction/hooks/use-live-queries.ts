import { useQuery } from "@tanstack/react-query"

import { apiRequest } from "@/lib/api"
import { liveKey } from "@/modules/live-auction/hooks/use-auction-connection"
import type { ChatMessage } from "@/modules/live-auction/types"
import type { AuctionEvent, LeaderboardEntry, RoomPlayer, Squad } from "@/types/api"

export function useRoomList(roomId: string, scope: "upcoming" | "sold" | "unsold", enabled = true) {
  return useQuery({
    queryKey: liveKey(roomId, scope),
    queryFn: () => apiRequest<RoomPlayer[]>(`/auction-rooms/${roomId}/${scope}`, { auth: { roomId } }),
    enabled,
  })
}

export function useLeaderboard(roomId: string, enabled = true) {
  return useQuery({
    queryKey: liveKey(roomId, "leaderboard"),
    queryFn: () => apiRequest<LeaderboardEntry[]>(`/auction-rooms/${roomId}/leaderboard`, { auth: { roomId } }),
    enabled,
  })
}

export function useRoomEvents(roomId: string, enabled = true) {
  return useQuery({
    queryKey: liveKey(roomId, "events"),
    queryFn: () => apiRequest<AuctionEvent[]>(`/auction-rooms/${roomId}/events`, { auth: { roomId }, query: { limit: 40 } }),
    enabled,
  })
}

export function useSquad(roomId: string, teamId: string | null) {
  return useQuery({
    queryKey: [...liveKey(roomId, "squads"), teamId],
    queryFn: () => apiRequest<Squad>(`/auction-rooms/${roomId}/teams/${teamId}/squad`, { auth: { roomId } }),
    enabled: teamId !== null,
  })
}

export function useChatHistory(roomId: string) {
  return useQuery({
    queryKey: liveKey(roomId, "chat"),
    queryFn: () => apiRequest<ChatMessage[]>(`/auction-rooms/${roomId}/chat`, { auth: { roomId }, query: { limit: 100 } }),
    // Always catch up on what was said while the panel was closed or the socket was down.
    staleTime: 0,
    refetchOnMount: "always",
  })
}
