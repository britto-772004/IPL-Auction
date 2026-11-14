import { useEffect, useState } from "react"

/** Milliseconds left until a server deadline, corrected for client clock skew. */
export function useCountdown(deadline: string | null, clockOffsetMs: number, frozenMs: number | null = null): number {
  const compute = () => {
    if (frozenMs !== null) return frozenMs
    if (!deadline) return 0
    return Math.max(0, new Date(deadline).getTime() - (Date.now() + clockOffsetMs))
  }
  const [remaining, setRemaining] = useState(compute)

  useEffect(() => {
    const tick = () =>
      setRemaining(
        frozenMs !== null
          ? frozenMs
          : deadline
            ? Math.max(0, new Date(deadline).getTime() - (Date.now() + clockOffsetMs))
            : 0,
      )
    tick()
    if (!deadline || frozenMs !== null) return
    const timer = setInterval(tick, 100)
    return () => clearInterval(timer)
  }, [deadline, clockOffsetMs, frozenMs])

  return remaining
}
