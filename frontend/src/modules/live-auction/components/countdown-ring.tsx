import { cn } from "@/lib/utils"

interface CountdownRingProps {
  remainingMs: number
  totalSeconds: number
  paused?: boolean
  size?: number
}

export function CountdownRing({ remainingMs, totalSeconds, paused = false, size = 96 }: CountdownRingProps) {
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
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-muted" />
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
            paused ? "stroke-warning" : urgent ? "stroke-destructive" : "stroke-primary",
          )}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className={cn(
            "font-heading text-3xl font-bold tabular-nums leading-none",
            urgent && "animate-pulse text-destructive",
          )}
        >
          {seconds}
        </span>
        <span className="text-[10px] tracking-wide text-muted-foreground uppercase">{paused ? "paused" : "sec"}</span>
      </div>
    </div>
  )
}
