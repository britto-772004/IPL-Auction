import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { apiRequest } from "@/lib/api"
import type { Page, Player, PlayerCategory, PlayerInput, PlayerOptions } from "@/types/api"

export interface PlayerFilters {
  page: number
  pageSize: number
  q?: string
  category?: PlayerCategory
  overseas?: boolean
  isActive?: boolean
  sort?: "full_name" | "base_price" | "country" | "created_at"
  order?: "asc" | "desc"
}

export const playerKeys = {
  all: ["players"] as const,
  list: (filters: PlayerFilters) => ["players", "list", filters] as const,
}

export function usePlayers(filters: PlayerFilters, enabled = true) {
  return useQuery({
    queryKey: playerKeys.list(filters),
    queryFn: () =>
      apiRequest<Page<Player>>("/players", {
        query: {
          page: filters.page,
          page_size: filters.pageSize,
          q: filters.q,
          category: filters.category,
          overseas: filters.overseas,
          is_active: filters.isActive,
          sort: filters.sort,
          order: filters.order,
        },
      }),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function usePlayerOptions() {
  return useQuery({
    queryKey: ["players", "options"],
    queryFn: () => apiRequest<PlayerOptions>("/players/options"),
    staleTime: Infinity,
  })
}

export function useSavePlayer() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: PlayerInput }) =>
      apiRequest<Player>(id ? `/players/${id}` : "/players", { method: id ? "PATCH" : "POST", body: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: playerKeys.all }),
  })
}

export function useDeletePlayer() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiRequest<void>(`/players/${id}`, { method: "DELETE" }),
    onSuccess: () => client.invalidateQueries({ queryKey: playerKeys.all }),
  })
}
