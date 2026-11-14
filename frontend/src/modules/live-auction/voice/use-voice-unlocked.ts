import { useSyncExternalStore } from "react"

import { announcer } from "@/modules/live-auction/voice/announcer"

export function useVoiceUnlocked(): boolean {
  return useSyncExternalStore(
    (listener) => announcer.subscribe(listener),
    () => announcer.isUnlocked,
  )
}
