import { useAuthStore } from "@/stores/auth-store"
import { getRoomToken } from "@/stores/room-session-store"
import type { ApiErrorBody, TokenResponse } from "@/types/api"

export const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "/api/v1"

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

type Auth = "admin" | "none" | { roomId: string }

interface RequestOptions {
  method?: string
  body?: unknown
  query?: Record<string, string | number | boolean | null | undefined | string[]>
  auth?: Auth
  signal?: AbortSignal
}

let refreshPromise: Promise<string | null> | null = null

export async function refreshAccessToken(): Promise<string | null> {
  refreshPromise ??= (async () => {
    try {
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        credentials: "include",
      })
      if (!response.ok) {
        useAuthStore.getState().clear()
        return null
      }
      const data = (await response.json()) as TokenResponse
      useAuthStore.getState().setSession(data.access_token)
      return data.access_token
    } catch {
      return null
    } finally {
      refreshPromise = null
    }
  })()
  return refreshPromise
}

function buildUrl(path: string, query?: RequestOptions["query"]): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === "") continue
    if (Array.isArray(value)) value.forEach((item) => params.append(key, item))
    else params.append(key, String(value))
  }
  const qs = params.toString()
  return `${API_BASE}${path}${qs ? `?${qs}` : ""}`
}

function authHeaders(auth: Auth): Record<string, string> {
  if (auth === "none") return {}
  if (auth !== "admin") {
    const token = getRoomToken(auth.roomId)
    if (token) return { "X-Participant-Token": token }
  }
  const accessToken = useAuthStore.getState().accessToken
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
}

async function parseError(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as ApiErrorBody
    return new ApiError(response.status, body.error.code, body.error.message, body.error.details)
  } catch {
    return new ApiError(response.status, "http_error", response.statusText || "Request failed")
  }
}

async function send(path: string, options: RequestOptions, retry: boolean): Promise<Response> {
  const auth = options.auth ?? "admin"
  const isForm = options.body instanceof FormData
  const headers: Record<string, string> = { ...authHeaders(auth) }
  if (options.body !== undefined && !isForm) headers["Content-Type"] = "application/json"

  let response: Response
  try {
    response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? "GET",
      headers,
      body:
        options.body === undefined
          ? undefined
          : isForm
            ? (options.body as FormData)
            : JSON.stringify(options.body),
      credentials: "include",
      signal: options.signal,
    })
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error
    throw new ApiError(0, "network_error", "Cannot reach the server. Check your connection.")
  }

  const usesAdminToken = "Authorization" in headers || auth === "admin"
  if (response.status === 401 && retry && usesAdminToken && auth !== "none") {
    const token = await refreshAccessToken()
    if (token) return send(path, options, false)
  }
  return response
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await send(path, options, true)
  if (!response.ok) throw await parseError(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export async function apiDownload(path: string, filename: string): Promise<void> {
  const response = await send(path, { auth: "admin" }, true)
  if (!response.ok) throw await parseError(response)
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return "Something went wrong"
}

export function websocketUrl(path: string): string {
  const configured = import.meta.env.VITE_WS_BASE_URL as string | undefined
  if (configured) return `${configured}${path}`
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:"
  return `${protocol}//${window.location.host}${path}`
}
