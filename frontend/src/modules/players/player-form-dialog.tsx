import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2Icon } from "lucide-react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"

import { ImageUpload } from "@/components/shared/image-upload"
import { MoneyInput } from "@/components/shared/money-input"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { errorMessage } from "@/lib/api"
import { CATEGORIES, CATEGORY_LABELS } from "@/lib/format"
import { usePlayerOptions, useSavePlayer } from "@/modules/players/api"
import { STAT_FIELDS, playerSchema, type PlayerFormValues } from "@/modules/players/schema"
import type { Player, PlayerCategory, PlayerInput, PlayerStats } from "@/types/api"

const BATTING_LABELS = { right_handed: "Right-handed", left_handed: "Left-handed" } as const
const NONE = "__none__"

const BATTING_STATS = ["matches", "runs", "batting_average", "strike_rate", "centuries", "half_centuries", "catches"]
const BOWLING_STATS = ["matches", "wickets", "bowling_average", "economy", "best_bowling", "catches"]

function statsFor(category: PlayerCategory) {
  if (category === "bowler") return STAT_FIELDS.filter((field) => BOWLING_STATS.includes(field.key))
  if (category === "all_rounder") return STAT_FIELDS.filter((field) => field.key !== "stumpings")
  if (category === "wicket_keeper") return STAT_FIELDS.filter((field) => BATTING_STATS.includes(field.key) || field.key === "stumpings")
  return STAT_FIELDS.filter((field) => BATTING_STATS.includes(field.key))
}

function emptyStats(stats?: PlayerStats): PlayerFormValues["stats"] {
  return Object.fromEntries(
    STAT_FIELDS.map(({ key }) => [key, stats?.[key] ?? null]),
  ) as unknown as PlayerFormValues["stats"]
}

function toValues(player?: Player | null): PlayerFormValues {
  return {
    full_name: player?.full_name ?? "",
    short_name: player?.short_name ?? null,
    country: player?.country ?? "India",
    category: player?.category ?? "batsman",
    date_of_birth: player?.date_of_birth ?? null,
    batting_style: player?.batting_style ?? null,
    bowling_style: player?.bowling_style ?? null,
    base_price: player?.base_price ?? 2_000_000,
    stats: emptyStats(player?.stats),
    profile_image: player?.profile_image ?? null,
    is_active: player?.is_active ?? true,
  }
}

interface PlayerFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  player?: Player | null
}

export function PlayerFormDialog({ open, onOpenChange, player }: PlayerFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
        {open && <PlayerForm player={player} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function PlayerForm({ player, onDone }: { player?: Player | null; onDone: () => void }) {
  const options = usePlayerOptions()
  const save = useSavePlayer()
  const form = useForm<PlayerFormValues>({
    resolver: zodResolver(playerSchema),
    defaultValues: toValues(player),
  })
  const category = useWatch({ control: form.control, name: "category" })

  const onSubmit = form.handleSubmit((values) => {
    const visible = new Set(statsFor(values.category).map((field) => field.key))
    const stats = Object.fromEntries(
      Object.entries(values.stats).filter(([key, value]) => visible.has(key as never) && value !== null && value !== ""),
    )
    const input: PlayerInput = {
      ...(values as PlayerInput),
      short_name: values.short_name || null,
      bowling_style: values.bowling_style || null,
      date_of_birth: values.date_of_birth || null,
      stats,
    }
    save.mutate(
      { id: player?.id, input },
      {
        onSuccess: (saved) => {
          toast.success(player ? `${saved.full_name} updated` : `${saved.full_name} added`)
          onDone()
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    )
  })

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{player ? "Edit player" : "New player"}</DialogTitle>
        <DialogDescription>Players outside India count towards each team's overseas limit.</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            name="full_name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="full_name">Full name</FieldLabel>
                <Input id="full_name" aria-invalid={fieldState.invalid} {...field} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            name="short_name"
            control={form.control}
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor="short_name">Short name</FieldLabel>
                <Input id="short_name" placeholder="e.g. V Kohli" {...field} value={field.value ?? ""} />
              </Field>
            )}
          />
          <Controller
            name="country"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel>Country</FieldLabel>
                <Select value={field.value} onValueChange={(value) => field.onChange(value)}>
                  <SelectTrigger className="w-full" aria-invalid={fieldState.invalid}>
                    <SelectValue placeholder="Choose a country" />
                  </SelectTrigger>
                  <SelectContent>
                    {(options.data?.countries ?? [field.value]).map((country) => (
                      <SelectItem key={country} value={country}>
                        {country}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            name="category"
            control={form.control}
            render={({ field }) => (
              <Field>
                <FieldLabel>Category</FieldLabel>
                <Select value={field.value} onValueChange={(value) => field.onChange(value)}>
                  <SelectTrigger className="w-full">
                    <SelectValue>{(value: PlayerCategory) => CATEGORY_LABELS[value]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((option) => (
                      <SelectItem key={option} value={option}>
                        {CATEGORY_LABELS[option]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
          />
          <Controller
            name="date_of_birth"
            control={form.control}
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor="date_of_birth">Date of birth</FieldLabel>
                <Input id="date_of_birth" type="date" {...field} value={field.value ?? ""} />
              </Field>
            )}
          />
          <Controller
            name="batting_style"
            control={form.control}
            render={({ field }) => (
              <Field>
                <FieldLabel>Batting style</FieldLabel>
                <Select
                  value={field.value ?? NONE}
                  onValueChange={(value) => field.onChange(value === NONE ? null : value)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {(value: string) => (value === NONE ? "Not set" : BATTING_LABELS[value as keyof typeof BATTING_LABELS])}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Not set</SelectItem>
                    <SelectItem value="right_handed">Right-handed</SelectItem>
                    <SelectItem value="left_handed">Left-handed</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            )}
          />
          <Controller
            name="bowling_style"
            control={form.control}
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor="bowling_style">Bowling style</FieldLabel>
                <Input id="bowling_style" placeholder="e.g. Right-arm fast" {...field} value={field.value ?? ""} />
              </Field>
            )}
          />
          <Controller
            name="base_price"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="base_price">Base price</FieldLabel>
                <MoneyInput id="base_price" value={field.value} onChange={field.onChange} invalid={fieldState.invalid} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        </div>

        <FieldSet>
          <FieldLegend variant="label">Statistics (optional)</FieldLegend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {statsFor(category).map(({ key, label, kind }) => (
              <Controller
                key={key}
                name={`stats.${key}`}
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={`stat-${key}`} className="text-xs">
                      {label}
                    </FieldLabel>
                    <Input
                      id={`stat-${key}`}
                      inputMode={kind === "text" ? "text" : "decimal"}
                      placeholder={kind === "text" ? "5/24" : "—"}
                      aria-invalid={fieldState.invalid}
                      value={field.value ?? ""}
                      onChange={(event) => {
                        const raw = event.target.value
                        if (kind === "text") field.onChange(raw || null)
                        else field.onChange(raw === "" ? null : Number(raw))
                      }}
                    />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            ))}
          </div>
        </FieldSet>

        <Controller
          name="profile_image"
          control={form.control}
          render={({ field }) => (
            <Field>
              <FieldLabel>Profile image</FieldLabel>
              <ImageUpload value={field.value} onChange={field.onChange} label="Photo" />
            </Field>
          )}
        />
        <Controller
          name="is_active"
          control={form.control}
          render={({ field }) => (
            <Field orientation="horizontal">
              <Switch id="player-active" checked={field.value} onCheckedChange={field.onChange} />
              <FieldLabel htmlFor="player-active">Active (can be added to auction rooms)</FieldLabel>
            </Field>
          )}
        />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Loader2Icon className="animate-spin" />}
          {player ? "Save changes" : "Add player"}
        </Button>
      </DialogFooter>
    </form>
  )
}
