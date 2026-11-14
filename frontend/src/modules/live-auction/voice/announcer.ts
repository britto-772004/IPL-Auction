import { useVoiceStore } from "@/modules/live-auction/voice/voice-store"

type Priority = "high" | "bid"

interface Announcement {
  key: string
  text: string
  priority: Priority
}

const MAX_REMEMBERED = 300
const MAX_QUEUE = 6

export const speechSupported = typeof window !== "undefined" && "speechSynthesis" in window

/**
 * Speaks authoritative auction events one at a time. Bids are coalesced so a
 * flurry of raises only announces the latest, and nothing in progress is cut off.
 */
class Announcer {
  private queue: Announcement[] = []
  private speaking = false
  private spoken: string[] = []
  private watchdog: ReturnType<typeof setTimeout> | null = null
  private unlocked = false
  private listeners = new Set<() => void>()

  get isUnlocked(): boolean {
    return this.unlocked
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Must run inside a user gesture: browsers block speech until then. */
  unlock(): void {
    if (!speechSupported) return
    this.unlocked = true
    this.listeners.forEach((listener) => listener())
    this.speakNow("Voice announcements are on.")
  }

  test(): void {
    this.speakNow("Sold! Test player goes to Test Team for 2 crore rupees.")
  }

  enqueue(key: string, text: string, priority: Priority): void {
    if (!speechSupported || !this.unlocked || !useVoiceStore.getState().enabled) return
    if (this.spoken.includes(key) || this.queue.some((item) => item.key === key)) return
    this.remember(key)
    if (priority === "bid") this.queue = this.queue.filter((item) => item.priority !== "bid")
    this.queue.push({ key, text, priority })
    while (this.queue.length > MAX_QUEUE) {
      const dropIndex = this.queue.findIndex((item) => item.priority === "bid")
      this.queue.splice(dropIndex >= 0 ? dropIndex : 0, 1)
    }
    this.pump()
  }

  stop(): void {
    this.queue = []
    this.speaking = false
    if (this.watchdog) clearTimeout(this.watchdog)
    if (speechSupported) window.speechSynthesis.cancel()
  }

  private remember(key: string): void {
    this.spoken.push(key)
    if (this.spoken.length > MAX_REMEMBERED) this.spoken.splice(0, this.spoken.length - MAX_REMEMBERED)
  }

  private utterance(text: string): SpeechSynthesisUtterance {
    const { rate, volume, voiceURI } = useVoiceStore.getState()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = rate
    utterance.volume = volume
    const voice = window.speechSynthesis.getVoices().find((item) => item.voiceURI === voiceURI)
    if (voice) {
      utterance.voice = voice
      utterance.lang = voice.lang
    } else {
      utterance.lang = "en-IN"
    }
    return utterance
  }

  private speakNow(text: string): void {
    if (!speechSupported) return
    window.speechSynthesis.cancel()
    this.speaking = false
    window.speechSynthesis.speak(this.utterance(text))
  }

  private pump(): void {
    if (this.speaking || this.queue.length === 0) return
    const next = this.queue.shift()!
    this.speaking = true
    const utterance = this.utterance(next.text)
    const finish = () => {
      if (this.watchdog) clearTimeout(this.watchdog)
      this.watchdog = null
      this.speaking = false
      this.pump()
    }
    utterance.onend = finish
    utterance.onerror = finish
    // Some browsers occasionally never fire onend; don't let the queue stall.
    this.watchdog = setTimeout(finish, 3000 + next.text.length * 120 / Math.max(utterance.rate, 0.5))
    window.speechSynthesis.speak(utterance)
  }
}

export const announcer = new Announcer()
