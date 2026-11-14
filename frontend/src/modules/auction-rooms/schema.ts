import { z } from "zod"

import { CRORE, LAKH } from "@/lib/format"
import type { RoomSettings } from "@/types/api"

const count = (min: number, max: number) =>
  z.number({ error: "Enter a number" }).int("Whole number").min(min, `At least ${min}`).max(max, `At most ${max}`)

export const settingsSchema = z
  .object({
    total_purse: z
      .number({ error: "Enter the purse" })
      .int()
      .min(CRORE, "At least ₹1 crore")
      .max(1000 * CRORE, "At most ₹1000 crore"),
    minimum_players: count(1, 50),
    maximum_players: count(1, 50),
    maximum_foreign_players: count(0, 50),
    bidding_timer_seconds: count(5, 120),
    minimum_bid_increment: z
      .number({ error: "Enter the increment" })
      .int()
      .min(LAKH, "At least ₹1 lakh")
      .max(10 * CRORE, "At most ₹10 crore"),
  })
  .refine((value) => value.minimum_players <= value.maximum_players, {
    path: ["minimum_players"],
    message: "Cannot exceed the maximum squad size",
  })
  .refine((value) => value.maximum_foreign_players <= value.maximum_players, {
    path: ["maximum_foreign_players"],
    message: "Cannot exceed the maximum squad size",
  })

export const DEFAULT_SETTINGS: RoomSettings = {
  total_purse: 120 * CRORE,
  minimum_players: 18,
  maximum_players: 25,
  maximum_foreign_players: 8,
  bidding_timer_seconds: 10,
  minimum_bid_increment: 10 * LAKH,
}

const roomBase = z.object({
  room_name: z.string().trim().min(3, "At least 3 characters").max(80),
  is_private: z.boolean(),
  room_secret: z.string().max(64).nullable(),
  require_approval: z.boolean(),
  player_order_mode: z.enum(["sequential", "shuffled", "manual"]),
  settings: settingsSchema,
})

/** When the room already has a secret, leaving the field blank keeps it. */
export function makeRoomSchema(hasExistingSecret: boolean) {
  return roomBase.superRefine((value, ctx) => {
    const secret = value.room_secret ?? ""
    if (secret && secret.length < 4) {
      ctx.addIssue({ code: "custom", path: ["room_secret"], message: "At least 4 characters" })
    } else if (value.is_private && !secret && !hasExistingSecret) {
      ctx.addIssue({ code: "custom", path: ["room_secret"], message: "Private rooms need a secret" })
    }
  })
}

export type RoomFormValues = z.input<typeof roomBase>

export const ORDER_MODE_LABELS = {
  sequential: { title: "Sequential", description: "Grouped by category, highest base price first." },
  shuffled: { title: "Shuffled", description: "Random order, fixed when the auction starts." },
  manual: { title: "Manual", description: "You arrange the order yourself." },
} as const
