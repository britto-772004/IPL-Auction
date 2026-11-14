import { create } from "zustand"

import type { User } from "@/types/api"

type AuthStatus = "unknown" | "authenticated" | "anonymous"

interface AuthState {
  status: AuthStatus
  accessToken: string | null
  user: User | null
  setSession: (accessToken: string, user?: User | null) => void
  setUser: (user: User) => void
  clear: () => void
}

export const useAuthStore = create<AuthState>()((set) => ({
  status: "unknown",
  accessToken: null,
  user: null,
  setSession: (accessToken, user) =>
    set((state) => ({
      accessToken,
      user: user ?? state.user,
      status: "authenticated",
    })),
  setUser: (user) => set({ user }),
  clear: () => set({ accessToken: null, user: null, status: "anonymous" }),
}))
