import { cn } from "@/lib/utils"

interface CountdownRingProps {
  remainingMs: number
  totalSeconds: number
  paused?: boolean
  size?: number
  onDark?: boolean
}

export function CountdownRing({ remainingMs, totalSeconds, paused = false, size = 96, onDark = false }: CountdownRingProps) {
  const stroke = 7
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const fraction = Math.min(1, remainingMs / (totalSeconds * 1000))
  const seconds = Math.ceil(remainingMs / 1000)
  const urgent = !paused && remainingMs > 0 && remainingMs <= 3000

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="timer"
      aria-live="off"
      aria-label={paused ? `Paused with ${seconds} seconds left` : `${seconds} seconds left`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className={onDark ? "stroke-white/15" : "stroke-muted"} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fraction)}
          className={cn(
            "transition-[stroke-dashoffset] duration-100 ease-linear",
            paused ? "stroke-warning" : urgent ? "stroke-destructive" : onDark ? "stroke-gold" : "stroke-primary",
          )}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className={cn(
            "font-heading text-3xl font-bold tabular-nums leading-none",
            onDark && !urgent && "text-white",
            urgent && "animate-pulse text-destructive",
          )}
        >
          {seconds}
        </span>
        <span className={cn("text-[10px] tracking-wide uppercase", onDark ? "text-white/60" : "text-muted-foreground")}>{paused ? "paused" : "sec"}</span>
      </div>
    </div>
  )
}
