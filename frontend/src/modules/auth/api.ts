import { useMutation } from "@tanstack/react-query"

import { apiRequest, refreshAccessToken } from "@/lib/api"
import { queryClient } from "@/app/query-client"
import { useAuthStore } from "@/stores/auth-store"
import type { TokenResponse, User } from "@/types/api"

export async function loadCurrentUser(): Promise<User | null> {
  const store = useAuthStore.getState()
  if (!store.accessToken) {
    const token = await refreshAccessToken()
    if (!token) return null
  }
  try {
    const user = await apiRequest<User>("/auth/me")
    useAuthStore.getState().setUser(user)
    return user
  } catch {
    useAuthStore.getState().clear()
    return null
  }
}

export function useLogin() {
  return useMutation({
    mutationFn: async (input: { username: string; password: string }) => {
      const tokens = await apiRequest<TokenResponse>("/auth/login", {
        method: "POST",
        body: input,
        auth: "none",
      })
      useAuthStore.getState().setSession(tokens.access_token)
      const user = await apiRequest<User>("/auth/me")
      useAuthStore.getState().setSession(tokens.access_token, user)
      return user
    },
  })
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (email: string) =>
      apiRequest<{ message: string }>("/auth/forgot-password", { method: "POST", body: { email }, auth: "none" }),
  })
}

export function useResetPassword() {
  return useMutation({
    mutationFn: async (input: { token: string; password: string }) => {
      const tokens = await apiRequest<TokenResponse>("/auth/reset-password", {
        method: "POST",
        body: input,
        auth: "none",
      })
      useAuthStore.getState().setSession(tokens.access_token)
      const user = await apiRequest<User>("/auth/me")
      useAuthStore.getState().setSession(tokens.access_token, user)
      return user
    },
  })
}

export function useLogout() {
  return useMutation({
    mutationFn: async () => {
      try {
        await apiRequest<void>("/auth/logout", { method: "POST" })
      } finally {
        useAuthStore.getState().clear()
        queryClient.clear()
      }
    },
  })
}
