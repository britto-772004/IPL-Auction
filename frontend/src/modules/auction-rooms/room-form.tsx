import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2Icon, LockIcon } from "lucide-react"
import { Controller, useForm, useWatch } from "react-hook-form"

import { MoneyInput } from "@/components/shared/money-input"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Switch } from "@/components/ui/switch"
import { ORDER_MODE_LABELS, makeRoomSchema, type RoomFormValues } from "@/modules/auction-rooms/schema"

interface RoomFormProps {
  defaultValues: RoomFormValues
  hasExistingSecret?: boolean
  settingsLocked?: boolean
  submitLabel: string
  pending: boolean
  onSubmit: (values: RoomFormValues) => void
}

const NUMBER_FIELDS = [
  { name: "settings.minimum_players", label: "Minimum squad size", description: "Players each team must buy." },
  { name: "settings.maximum_players", label: "Maximum squad size", description: "Hard cap per team." },
  { name: "settings.maximum_foreign_players", label: "Overseas limit", description: "Max non-Indian players per team." },
  { name: "settings.bidding_timer_seconds", label: "Bid countdown (seconds)", description: "Resets on every accepted bid." },
] as const

export function RoomForm({
  defaultValues,
  hasExistingSecret = false,
  settingsLocked = false,
  submitLabel,
  pending,
  onSubmit,
}: RoomFormProps) {
  const form = useForm<RoomFormValues>({
    resolver: zodResolver(makeRoomSchema(hasExistingSecret)),
    defaultValues,
  })
  const isPrivate = useWatch({ control: form.control, name: "is_private" })

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Room details</CardTitle>
          <CardDescription>Who can join and how they get in.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Controller
              name="room_name"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="room_name">Room name</FieldLabel>
                  <Input id="room_name" placeholder="IPL 2026 Mega Auction" aria-invalid={fieldState.invalid} {...field} />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              name="is_private"
              control={form.control}
              render={({ field }) => (
                <Field orientation="horizontal">
                  <Switch id="is_private" checked={field.value} onCheckedChange={field.onChange} />
                  <FieldContent>
                    <FieldLabel htmlFor="is_private">Private room</FieldLabel>
                    <FieldDescription>Joining without an invite link requires the room secret.</FieldDescription>
                  </FieldContent>
                </Field>
              )}
            />
            {isPrivate && (
              <Controller
                name="room_secret"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="room_secret">
                      <LockIcon className="size-3.5" /> Room secret
                    </FieldLabel>
                    <Input
                      id="room_secret"
                      type="password"
                      autoComplete="new-password"
                      placeholder={hasExistingSecret ? "Leave blank to keep the current secret" : "At least 4 characters"}
                      aria-invalid={fieldState.invalid}
                      {...field}
                      value={field.value ?? ""}
                    />
                    <FieldDescription>Only a hash is stored; share the secret with participants yourself.</FieldDescription>
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            )}
            <Controller
              name="require_approval"
              control={form.control}
              render={({ field }) => (
                <Field orientation="horizontal">
                  <Switch id="require_approval" checked={field.value} onCheckedChange={field.onChange} />
                  <FieldContent>
                    <FieldLabel htmlFor="require_approval">Approve team managers</FieldLabel>
                    <FieldDescription>
                      People who pick a team themselves must be approved before bidding. Team invite links are pre-approved.
                    </FieldDescription>
                  </FieldContent>
                </Field>
              )}
            />
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Auction rules</CardTitle>
          <CardDescription>
            {settingsLocked ? "Rules are locked once the auction has started." : "Defaults follow the IPL format."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <fieldset disabled={settingsLocked} className="contents">
            <FieldGroup>
              <div className="grid gap-4 sm:grid-cols-2">
                <Controller
                  name="settings.total_purse"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="total_purse">Purse per team</FieldLabel>
                      <MoneyInput
                        id="total_purse"
                        value={field.value}
                        onChange={field.onChange}
                        invalid={fieldState.invalid}
                        disabled={settingsLocked}
                      />
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
                <Controller
                  name="settings.minimum_bid_increment"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="increment">Minimum bid increment</FieldLabel>
                      <MoneyInput
                        id="increment"
                        value={field.value}
                        onChange={field.onChange}
                        invalid={fieldState.invalid}
                        disabled={settingsLocked}
                      />
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
                {NUMBER_FIELDS.map(({ name, label, description }) => (
                  <Controller
                    key={name}
                    name={name}
                    control={form.control}
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor={name}>{label}</FieldLabel>
                        <Input
                          id={name}
                          type="number"
                          inputMode="numeric"
                          aria-invalid={fieldState.invalid}
                          value={Number.isNaN(field.value) ? "" : field.value}
                          onChange={(event) => field.onChange(event.target.value === "" ? Number.NaN : Number(event.target.value))}
                        />
                        <FieldDescription>{description}</FieldDescription>
                        <FieldError errors={[fieldState.error]} />
                      </Field>
                    )}
                  />
                ))}
              </div>
              <Controller
                name="player_order_mode"
                control={form.control}
                render={({ field }) => (
                  <Field>
                    <FieldLabel>Player order</FieldLabel>
                    <RadioGroup value={field.value} onValueChange={field.onChange} className="grid gap-2 sm:grid-cols-3">
                      {(Object.keys(ORDER_MODE_LABELS) as (keyof typeof ORDER_MODE_LABELS)[]).map((mode) => (
                        <FieldLabel key={mode} htmlFor={`order-${mode}`}>
                          <Field orientation="horizontal">
                            <RadioGroupItem value={mode} id={`order-${mode}`} />
                            <FieldContent>
                              <FieldTitle>{ORDER_MODE_LABELS[mode].title}</FieldTitle>
                              <FieldDescription>{ORDER_MODE_LABELS[mode].description}</FieldDescription>
                            </FieldContent>
                          </Field>
                        </FieldLabel>
                      ))}
                    </RadioGroup>
                  </Field>
                )}
              />
            </FieldGroup>
          </fieldset>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={pending}>
          {pending && <Loader2Icon className="animate-spin" />}
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
