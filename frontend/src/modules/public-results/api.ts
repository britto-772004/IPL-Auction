import { useQuery } from "@tanstack/react-query"

import { apiRequest } from "@/lib/api"
import type { LeaderboardEntry, PublicSummary, PublicTeam, PublicTeamDetail } from "@/types/api"

const base = (roomId: string) => `/public/auction-rooms/${roomId}`

export function usePublicSummary(roomId: string) {
  return useQuery({
    queryKey: ["public", roomId, "summary"],
    queryFn: () => apiRequest<PublicSummary>(base(roomId), { auth: "none" }),
  })
}

export function usePublicTeams(roomId: string) {
  return useQuery({
    queryKey: ["public", roomId, "teams"],
    queryFn: () => apiRequest<PublicTeam[]>(`${base(roomId)}/teams`, { auth: "none" }),
  })
}

export function usePublicTeam(roomId: string, teamId: string) {
  return useQuery({
    queryKey: ["public", roomId, "teams", teamId],
    queryFn: () => apiRequest<PublicTeamDetail>(`${base(roomId)}/teams/${teamId}`, { auth: "none" }),
  })
}

export function usePublicLeaderboard(roomId: string) {
  return useQuery({
    queryKey: ["public", roomId, "leaderboard"],
    queryFn: () => apiRequest<LeaderboardEntry[]>(`${base(roomId)}/leaderboard`, { auth: "none" }),
  })
}
