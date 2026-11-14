import { websocketUrl } from "@/lib/api"
import type { ConnectionStatus, ServerMessage } from "@/modules/live-auction/types"

export type SocketCredentials = { participant_token: string } | { access_token: string }

interface SocketOptions {
  roomId: string
  getCredentials: () => Promise<SocketCredentials | null>
  onMessage: (message: ServerMessage) => void
  onStatus: (status: ConnectionStatus) => void
}

const TERMINAL_CODES = new Set([4400, 4401, 4403, 4410])
const HEARTBEAT_MS = 20_000
const MAX_BACKOFF_MS = 10_000

export class AuctionSocket {
  private socket: WebSocket | null = null
  private attempts = 0
  private stopped = false
  private heartbeat: ReturnType<typeof setInterval> | null = null
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private readonly options: SocketOptions

  constructor(options: SocketOptions) {
    this.options = options
  }

  async connect(): Promise<void> {
    if (this.stopped) return
    this.options.onStatus(this.attempts === 0 ? "connecting" : "reconnecting")
    const credentials = await this.options.getCredentials()
    if (this.stopped) return
    if (!credentials) {
      this.options.onStatus("unauthorized")
      return
    }

    const socket = new WebSocket(websocketUrl(`/ws/auction/${this.options.roomId}`))
    this.socket = socket

    socket.onopen = () => {
      socket.send(JSON.stringify({ type: "join_room", ...credentials }))
    }

    socket.onmessage = (event) => {
      let message: ServerMessage
      try {
        message = JSON.parse(event.data as string) as ServerMessage
      } catch {
        return
      }
      if (message.type === "auction_state") {
        this.attempts = 0
        this.options.onStatus("open")
        this.startHeartbeat()
      }
      if (message.type !== "pong") this.options.onMessage(message)
    }

    socket.onclose = (event) => {
      this.stopHeartbeat()
      if (this.socket === socket) this.socket = null
      if (this.stopped) return
      if (TERMINAL_CODES.has(event.code)) {
        this.options.onStatus(event.code === 4401 || event.code === 4403 ? "unauthorized" : "closed")
        return
      }
      this.scheduleReconnect()
    }
  }

  send(message: Record<string, unknown>): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return false
    this.socket.send(JSON.stringify(message))
    return true
  }

  requestState(): void {
    this.send({ type: "request_state" })
  }

  close(): void {
    this.stopped = true
    this.stopHeartbeat()
    if (this.retryTimer) clearTimeout(this.retryTimer)
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) {
      try {
        this.socket.send(JSON.stringify({ type: "leave_room" }))
      } catch {
        // socket may still be connecting
      }
      this.socket.close(1000)
    }
    this.socket = null
  }

  private scheduleReconnect(): void {
    this.attempts += 1
    this.options.onStatus("reconnecting")
    const delay = Math.min(MAX_BACKOFF_MS, 500 * 2 ** Math.min(this.attempts, 5)) + Math.random() * 300
    this.retryTimer = setTimeout(() => void this.connect(), delay)
  }

  private startHeartbeat(): void {
    this.stopHeartbeat()
    this.heartbeat = setInterval(() => this.send({ type: "ping" }), HEARTBEAT_MS)
  }

  private stopHeartbeat(): void {
    if (this.heartbeat) clearInterval(this.heartbeat)
    this.heartbeat = null
  }
}
