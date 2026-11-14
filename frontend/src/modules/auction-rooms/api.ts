import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { apiRequest } from "@/lib/api"
import type {
  AuctionStatus,
  FullState,
  Invites,
  Lineup,
  Page,
  Participant,
  Room,
  RoomCreateInput,
  RoomPlayer,
  RoomSettings,
  RoomTeam,
} from "@/types/api"

export const roomKeys = {
  all: ["rooms"] as const,
  list: (status: AuctionStatus | undefined, page: number) => ["rooms", "list", status, page] as const,
  detail: (id: string) => ["rooms", id] as const,
  teams: (id: string) => ["rooms", id, "teams"] as const,
  players: (id: string) => ["rooms", id, "players"] as const,
  invites: (id: string) => ["rooms", id, "invites"] as const,
  participants: (id: string) => ["rooms", id, "participants"] as const,
  lineups: (id: string) => ["rooms", id, "lineups"] as const,
}

export function useRooms(status: AuctionStatus | undefined, page: number) {
  return useQuery({
    queryKey: roomKeys.list(status, page),
    queryFn: () => apiRequest<Page<Room>>("/auction-rooms", { query: { status, page, page_size: 12 } }),
    placeholderData: keepPreviousData,
  })
}

export function useRoom(id: string) {
  return useQuery({ queryKey: roomKeys.detail(id), queryFn: () => apiRequest<Room>(`/auction-rooms/${id}`) })
}

export function useRoomTeams(id: string) {
  return useQuery({
    queryKey: roomKeys.teams(id),
    queryFn: () => apiRequest<RoomTeam[]>(`/auction-rooms/${id}/teams`),
  })
}

export function useRoomPlayers(id: string) {
  return useQuery({
    queryKey: roomKeys.players(id),
    queryFn: () => apiRequest<RoomPlayer[]>(`/auction-rooms/${id}/players`),
  })
}

export function useInvites(id: string, enabled: boolean) {
  return useQuery({
    queryKey: roomKeys.invites(id),
    queryFn: () => apiRequest<Invites>(`/auction-rooms/${id}/invites`),
    enabled,
  })
}

export function useParticipants(id: string) {
  return useQuery({
    queryKey: roomKeys.participants(id),
    queryFn: () => apiRequest<Participant[]>(`/auction-rooms/${id}/participants`),
    refetchInterval: 10_000,
  })
}

export function useTeamLineups(id: string, teamIds: string[], enabled: boolean) {
  return useQuery({
    queryKey: [...roomKeys.lineups(id), teamIds],
    queryFn: () =>
      Promise.all(teamIds.map((teamId) => apiRequest<Lineup>(`/auction-rooms/${id}/teams/${teamId}/lineup`))),
    enabled: enabled && teamIds.length > 0,
  })
}

function useRoomMutation<TVariables, TResult = unknown>(
  roomId: string,
  mutationFn: (variables: TVariables) => Promise<TResult>,
) {
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: roomKeys.detail(roomId) })
      void client.invalidateQueries({ queryKey: ["rooms", "list"] })
      void client.invalidateQueries({ queryKey: ["dashboard"] })
    },
  })
}

export function useCreateRoom() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: RoomCreateInput) => apiRequest<Room>("/auction-rooms", { method: "POST", body: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: roomKeys.all }),
  })
}

export interface RoomUpdateInput {
  room_name?: string
  is_private?: boolean
  room_secret?: string | null
  require_approval?: boolean
  settings?: RoomSettings
  player_order_mode?: Room["player_order_mode"]
}

export function useUpdateRoom(roomId: string) {
  return useRoomMutation(roomId, (input: RoomUpdateInput) =>
    apiRequest<Room>(`/auction-rooms/${roomId}`, { method: "PATCH", body: input }),
  )
}

export function useRoomAction(roomId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (action: "open" | "cancel" | "start" | "complete") =>
      apiRequest<Room | FullState>(`/auction-rooms/${roomId}/${action}`, { method: "POST" }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["rooms"] }),
  })
}

export function useDeleteRoom(roomId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => apiRequest<void>(`/auction-rooms/${roomId}`, { method: "DELETE" }),
    onSuccess: () => client.invalidateQueries({ queryKey: roomKeys.all }),
  })
}

function useInvalidating<TVariables, TResult>(
  roomId: string,
  keys: readonly (readonly unknown[])[],
  mutationFn: (variables: TVariables) => Promise<TResult>,
) {
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => {
      for (const key of [...keys, roomKeys.detail(roomId)]) void client.invalidateQueries({ queryKey: key })
    },
  })
}

export function useAddTeams(roomId: string) {
  return useInvalidating(roomId, [roomKeys.teams(roomId), roomKeys.invites(roomId)], (teamIds: string[]) =>
    apiRequest<{ added: number }>(`/auction-rooms/${roomId}/teams`, { method: "POST", body: { team_ids: teamIds } }),
  )
}

export function useRemoveTeam(roomId: string) {
  return useInvalidating(roomId, [roomKeys.teams(roomId), roomKeys.invites(roomId)], (teamId: string) =>
    apiRequest<void>(`/auction-rooms/${roomId}/teams/${teamId}`, { method: "DELETE" }),
  )
}

export function useUpdateRoomTeam(roomId: string) {
  return useInvalidating(roomId, [roomKeys.teams(roomId)], ({ teamId, logo }: { teamId: string; logo: string | null }) =>
    apiRequest<RoomTeam>(`/auction-rooms/${roomId}/teams/${teamId}`, { method: "PATCH", body: { logo_override: logo } }),
  )
}

export function useAddPlayers(roomId: string) {
  return useInvalidating(roomId, [roomKeys.players(roomId)], (input: { player_ids: string[]; all_active?: boolean }) =>
    apiRequest<{ added: number }>(`/auction-rooms/${roomId}/players`, { method: "POST", body: input }),
  )
}

export function useRemoveRoomPlayer(roomId: string) {
  return useInvalidating(roomId, [roomKeys.players(roomId)], (roomPlayerId: string) =>
    apiRequest<void>(`/auction-rooms/${roomId}/players/${roomPlayerId}`, { method: "DELETE" }),
  )
}

export function useSetPlayerOrder(roomId: string) {
  return useInvalidating(roomId, [roomKeys.players(roomId)], (roomPlayerIds: string[]) =>
    apiRequest<void>(`/auction-rooms/${roomId}/players/order`, {
      method: "PUT",
      body: { room_player_ids: roomPlayerIds },
    }),
  )
}

export function useWithdrawPlayer(roomId: string) {
  return useInvalidating(roomId, [roomKeys.players(roomId)], (roomPlayerId: string) =>
    apiRequest<FullState>(`/auction-rooms/${roomId}/players/${roomPlayerId}/withdraw`, {
      method: "POST",
      auth: { roomId },
    }),
  )
}

export function useRotateInvites(roomId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => apiRequest<Invites>(`/auction-rooms/${roomId}/invites/rotate`, { method: "POST" }),
    onSuccess: (data) => client.setQueryData(roomKeys.invites(roomId), data),
  })
}

export function useUpdateParticipant(roomId: string) {
  return useInvalidating(
    roomId,
    [roomKeys.participants(roomId)],
    ({ id, changes }: { id: string; changes: Partial<Pick<Participant, "role" | "team_id" | "is_approved">> }) =>
      apiRequest<Participant>(`/auction-rooms/${roomId}/participants/${id}`, { method: "PATCH", body: changes }),
  )
}

export function useRemoveParticipant(roomId: string) {
  return useInvalidating(roomId, [roomKeys.participants(roomId)], (id: string) =>
    apiRequest<void>(`/auction-rooms/${roomId}/participants/${id}`, { method: "DELETE" }),
  )
}

export function useLineupAdminAction(roomId: string) {
  return useInvalidating(
    roomId,
    [roomKeys.lineups(roomId)],
    ({ teamId, action }: { teamId: string; action: "lock" | "reopen" }) =>
      apiRequest<Lineup>(`/auction-rooms/${roomId}/teams/${teamId}/lineup/${action}`, { method: "POST" }),
  )
}
