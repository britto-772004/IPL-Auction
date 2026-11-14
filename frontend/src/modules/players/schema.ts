import { z } from "zod"

import { LAKH } from "@/lib/format"

const optionalCount = z.number().int("Whole number").min(0, "Cannot be negative").max(100000).nullable()
const optionalRate = z.number().min(0, "Cannot be negative").max(1000).nullable()

export const statsSchema = z.object({
  matches: optionalCount,
  runs: optionalCount,
  batting_average: optionalRate,
  strike_rate: optionalRate,
  centuries: optionalCount,
  half_centuries: optionalCount,
  wickets: optionalCount,
  bowling_average: optionalRate,
  economy: optionalRate,
  best_bowling: z
    .string()
    .trim()
    .regex(/^(\d{1,2}\/\d{1,3})?$/, "Use wickets/runs, e.g. 5/24")
    .nullable(),
  catches: optionalCount,
  stumpings: optionalCount,
})

export const playerSchema = z
  .object({
    full_name: z.string().trim().min(2, "At least 2 characters").max(80),
    short_name: z.string().trim().max(30).nullable(),
    country: z.string().min(1, "Choose a country"),
    category: z.enum(["batsman", "wicket_keeper", "all_rounder", "bowler"]),
    date_of_birth: z.string().nullable(),
    batting_style: z.enum(["right_handed", "left_handed"]).nullable(),
    bowling_style: z.string().trim().max(60).nullable(),
    base_price: z
      .number({ error: "Enter a base price" })
      .int()
      .min(LAKH, "At least ₹1 lakh")
      .max(500_000_000, "At most ₹50 crore")
      .refine((value) => value % LAKH === 0, "Must be a multiple of ₹1 lakh"),
    stats: statsSchema,
    profile_image: z.string().max(500).nullable(),
    is_active: z.boolean(),
  })
  .refine((player) => !player.stats.stumpings || player.category === "wicket_keeper", {
    path: ["stats", "stumpings"],
    message: "Only wicket keepers can have stumpings",
  })

export type PlayerFormValues = z.input<typeof playerSchema>

export const STAT_FIELDS: { key: keyof z.infer<typeof statsSchema>; label: string; kind: "int" | "float" | "text" }[] = [
  { key: "matches", label: "Matches", kind: "int" },
  { key: "runs", label: "Runs", kind: "int" },
  { key: "batting_average", label: "Batting avg", kind: "float" },
  { key: "strike_rate", label: "Strike rate", kind: "float" },
  { key: "centuries", label: "100s", kind: "int" },
  { key: "half_centuries", label: "50s", kind: "int" },
  { key: "wickets", label: "Wickets", kind: "int" },
  { key: "bowling_average", label: "Bowling avg", kind: "float" },
  { key: "economy", label: "Economy", kind: "float" },
  { key: "best_bowling", label: "Best bowling", kind: "text" },
  { key: "catches", label: "Catches", kind: "int" },
  { key: "stumpings", label: "Stumpings", kind: "int" },
]
