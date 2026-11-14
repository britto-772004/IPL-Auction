import { useEffect } from "react"
import { Navigate, Outlet, useLocation } from "react-router"

import { LoadingState } from "@/components/shared/states"
import { loadCurrentUser } from "@/modules/auth/api"
import { useAuthStore } from "@/stores/auth-store"

export function RequireAdmin() {
  const status = useAuthStore((state) => state.status)
  const user = useAuthStore((state) => state.user)
  const location = useLocation()

  useEffect(() => {
    if (status === "unknown" || (status === "authenticated" && !user)) {
      void loadCurrentUser()
    }
  }, [status, user])

  if (status === "anonymous") {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?next=${next}`} replace />
  }
  if (!user) return <LoadingState label="Checking your session…" className="min-h-svh" />
  return <Outlet />
}
