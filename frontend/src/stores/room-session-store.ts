import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"

import type { Participant } from "@/types/api"

export interface RoomSession {
  token: string
  participantId: string
  displayName: string
  role: Participant["role"]
  teamId: string | null
}

interface RoomSessionState {
  sessions: Record<string, RoomSession>
  save: (roomId: string, session: RoomSession) => void
  remove: (roomId: string) => void
}

const safeStorage = createJSONStorage(() => {
  try {
    return window.localStorage
  } catch {
    return sessionStorage
  }
})

export const useRoomSessionStore = create<RoomSessionState>()(
  persist(
    (set) => ({
      sessions: {},
      save: (roomId, session) =>
        set((state) => ({ sessions: { ...state.sessions, [roomId]: session } })),
      remove: (roomId) =>
        set((state) => {
          const sessions = { ...state.sessions }
          delete sessions[roomId]
          return { sessions }
        }),
    }),
    { name: "auction-room-sessions", storage: safeStorage },
  ),
)

export function getRoomToken(roomId: string): string | null {
  return useRoomSessionStore.getState().sessions[roomId]?.token ?? null
}
