import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { apiRequest } from "@/lib/api"
import type { Page, Team, TeamInput } from "@/types/api"

export interface TeamFilters {
  page: number
  pageSize: number
  q?: string
  isActive?: boolean
}

export const teamKeys = {
  all: ["teams"] as const,
  list: (filters: TeamFilters) => ["teams", "list", filters] as const,
}

export function useTeams(filters: TeamFilters) {
  return useQuery({
    queryKey: teamKeys.list(filters),
    queryFn: () =>
      apiRequest<Page<Team>>("/teams", {
        query: {
          page: filters.page,
          page_size: filters.pageSize,
          q: filters.q,
          is_active: filters.isActive,
        },
      }),
    placeholderData: keepPreviousData,
  })
}

export function useAllActiveTeams() {
  return useQuery({
    queryKey: ["teams", "active-all"],
    queryFn: () => apiRequest<Page<Team>>("/teams", { query: { page_size: 200, is_active: true } }),
    select: (page) => page.items,
  })
}

export function useSaveTeam() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: TeamInput }) =>
      apiRequest<Team>(id ? `/teams/${id}` : "/teams", { method: id ? "PATCH" : "POST", body: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: teamKeys.all }),
  })
}

export function useDeleteTeam() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiRequest<void>(`/teams/${id}`, { method: "DELETE" }),
    onSuccess: () => client.invalidateQueries({ queryKey: teamKeys.all }),
  })
}
