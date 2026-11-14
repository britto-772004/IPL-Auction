import { useQuery } from "@tanstack/react-query"

import { apiRequest } from "@/lib/api"
import { liveKey } from "@/modules/live-auction/hooks/use-auction-connection"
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
