import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2Icon } from "lucide-react"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"

import { ImageUpload } from "@/components/shared/image-upload"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { errorMessage } from "@/lib/api"
import { useSaveTeam } from "@/modules/teams/api"
import type { Team, TeamInput } from "@/types/api"

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Use a hex colour like #1E3A8A")
const text = (label: string) => z.string().trim().min(1, `${label} is required`).max(80)

const schema = z.object({
  name: z.string().trim().min(2, "At least 2 characters").max(60),
  short_name: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{2,5}$/, "2–5 letters or digits")
    .transform((value) => value.toUpperCase()),
  logo_url: z.string().max(500).nullable(),
  home_ground: z.object({
    stadium: text("Stadium"),
    city: text("City"),
    state: text("State"),
    country: text("Country"),
  }),
  primary_color: hex,
  secondary_color: hex,
  is_active: z.boolean(),
})

type TeamFormValues = z.input<typeof schema>

const EMPTY: TeamFormValues = {
  name: "",
  short_name: "",
  logo_url: null,
  home_ground: { stadium: "", city: "", state: "", country: "India" },
  primary_color: "#1E3A8A",
  secondary_color: "#F59E0B",
  is_active: true,
}

interface TeamFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  team?: Team | null
}

export function TeamFormDialog({ open, onOpenChange, team }: TeamFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        {open && <TeamForm team={team} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function TeamForm({ team, onDone }: { team?: Team | null; onDone: () => void }) {
  const save = useSaveTeam()
  const form = useForm<TeamFormValues, unknown, TeamInput>({
    resolver: zodResolver(schema),
    defaultValues: team
      ? {
          name: team.name,
          short_name: team.short_name,
          logo_url: team.logo_url,
          home_ground: team.home_ground,
          primary_color: team.primary_color,
          secondary_color: team.secondary_color,
          is_active: team.is_active,
        }
      : EMPTY,
  })

  const onSubmit = form.handleSubmit((input) =>
    save.mutate(
      { id: team?.id, input },
      {
        onSuccess: (saved) => {
          toast.success(team ? `${saved.name} updated` : `${saved.name} created`)
          onDone()
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    ),
  )

  const textField = (name: Parameters<typeof form.register>[0], label: string, placeholder?: string) => (
    <Controller
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <Input
            id={name}
            placeholder={placeholder}
            aria-invalid={fieldState.invalid}
            {...field}
            value={(field.value as string | null) ?? ""}
          />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{team ? "Edit team" : "New team"}</DialogTitle>
        <DialogDescription>Master team details used across auction rooms.</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          {textField("name", "Team name", "Chennai Super Kings")}
          {textField("short_name", "Short name", "CSK")}
        </div>
        <Controller
          name="logo_url"
          control={form.control}
          render={({ field }) => (
            <Field>
              <FieldLabel>Logo</FieldLabel>
              <ImageUpload value={field.value} onChange={field.onChange} label="Logo" />
            </Field>
          )}
        />
        <FieldSet>
          <FieldLegend variant="label">Home ground</FieldLegend>
          <div className="grid gap-4 sm:grid-cols-2">
            {textField("home_ground.stadium", "Stadium", "M. A. Chidambaram Stadium")}
            {textField("home_ground.city", "City", "Chennai")}
            {textField("home_ground.state", "State", "Tamil Nadu")}
            {textField("home_ground.country", "Country", "India")}
          </div>
        </FieldSet>
        <div className="grid grid-cols-2 gap-4">
          {(["primary_color", "secondary_color"] as const).map((name) => (
            <Controller
              key={name}
              name={name}
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={name}>{name === "primary_color" ? "Primary colour" : "Secondary colour"}</FieldLabel>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      aria-label="Pick colour"
                      className="h-8 w-10 shrink-0 cursor-pointer rounded-md border bg-transparent p-0.5"
                      value={/^#[0-9A-Fa-f]{6}$/.test(field.value) ? field.value : "#000000"}
                      onChange={(event) => field.onChange(event.target.value.toUpperCase())}
                    />
                    <Input id={name} aria-invalid={fieldState.invalid} {...field} />
                  </div>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          ))}
        </div>
        <Controller
          name="is_active"
          control={form.control}
          render={({ field }) => (
            <Field orientation="horizontal">
              <Switch id="is_active" checked={field.value} onCheckedChange={field.onChange} />
              <FieldLabel htmlFor="is_active">Active (available for new auction rooms)</FieldLabel>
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
          {team ? "Save changes" : "Create team"}
        </Button>
      </DialogFooter>
    </form>
  )
}
