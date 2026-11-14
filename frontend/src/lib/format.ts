import type { PlayerCategory, AuctionStatus, ParticipantRole } from "@/types/api"

export const CRORE = 10_000_000
export const LAKH = 100_000

function trimZeros(value: string): string {
  return value.includes(".") ? value.replace(/\.?0+$/, "") : value
}

/** Display-only formatting; amounts are always integer rupees. */
export function formatINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "—"
  if (amount >= CRORE) return `₹${trimZeros((amount / CRORE).toFixed(2))} Cr`
  if (amount >= LAKH) return `₹${trimZeros((amount / LAKH).toFixed(2))} L`
  return `₹${amount.toLocaleString("en-IN")}`
}

export function formatINRFull(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`
}

export function speakableAmount(amount: number): string {
  const crores = Math.floor(amount / CRORE)
  const lakhs = Math.floor((amount % CRORE) / LAKH)
  const rest = amount % LAKH
  const parts: string[] = []
  if (crores) parts.push(`${crores} crore`)
  if (lakhs) parts.push(`${lakhs} lakh`)
  if (rest || parts.length === 0) parts.push(`${rest}`)
  return `${parts.join(" ")} rupees`
}

export type MoneyUnit = "cr" | "l" | "rs"
export const UNIT_MULTIPLIER: Record<MoneyUnit, number> = { cr: CRORE, l: LAKH, rs: 1 }

/** Parse "2.25" in a unit into exact integer rupees without floating-point maths. */
export function parseMoney(text: string, unit: MoneyUnit): number | null {
  const cleaned = text.replace(/,/g, "").trim()
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null
  const [whole, fraction = ""] = cleaned.split(".")
  const decimals = Math.log10(UNIT_MULTIPLIER[unit])
  if (fraction.length > decimals) return null
  const rupees = BigInt(whole) * BigInt(UNIT_MULTIPLIER[unit]) + BigInt(fraction.padEnd(decimals, "0") || "0")
  if (rupees > BigInt(Number.MAX_SAFE_INTEGER)) return null
  return Number(rupees)
}

export function moneyToText(amount: number, unit: MoneyUnit): string {
  const multiplier = UNIT_MULTIPLIER[unit]
  const whole = Math.floor(amount / multiplier)
  const remainder = amount % multiplier
  if (!remainder) return String(whole)
  const decimals = Math.log10(multiplier)
  return `${whole}.${String(remainder).padStart(decimals, "0").replace(/0+$/, "")}`
}

export function bestUnit(amount: number): MoneyUnit {
  if (amount >= CRORE && amount % (CRORE / 100) === 0) return "cr"
  if (amount >= LAKH && amount % 1000 === 0) return "l"
  return "rs"
}

export const CATEGORY_LABELS: Record<PlayerCategory, string> = {
  batsman: "Batsman",
  wicket_keeper: "Wicket Keeper",
  all_rounder: "All-Rounder",
  bowler: "Bowler",
}

export const CATEGORY_SHORT: Record<PlayerCategory, string> = {
  batsman: "BAT",
  wicket_keeper: "WK",
  all_rounder: "AR",
  bowler: "BOWL",
}

export const CATEGORIES: PlayerCategory[] = ["batsman", "wicket_keeper", "all_rounder", "bowler"]

export const STATUS_LABELS: Record<AuctionStatus, string> = {
  draft: "Draft",
  waiting: "Lobby open",
  live: "Live",
  paused: "Paused",
  completed: "Completed",
  cancelled: "Cancelled",
}

export const ROLE_LABELS: Record<ParticipantRole, string> = {
  auctioneer: "Auctioneer",
  team_manager: "Team Manager",
  spectator: "Spectator",
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—"
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}

export function formatTime(value: string): string {
  return new Date(value).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("")
}

export function age(dateOfBirth: string | null): number | null {
  if (!dateOfBirth) return null
  const dob = new Date(dateOfBirth)
  const now = new Date()
  let years = now.getFullYear() - dob.getFullYear()
  const beforeBirthday =
    now.getMonth() < dob.getMonth() || (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate())
  if (beforeBirthday) years -= 1
  return years
}
