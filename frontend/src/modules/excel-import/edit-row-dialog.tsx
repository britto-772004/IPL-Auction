import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { FieldError, ImportRecord, ImportRow } from "@/types/api"

const FIELDS: { key: keyof ImportRecord; label: string; hint?: string }[] = [
  { key: "full_name", label: "Full name" },
  { key: "short_name", label: "Short name" },
  { key: "country", label: "Country", hint: "e.g. India, Australia, NZ" },
  { key: "category", label: "Category", hint: "batsman, wicket_keeper, all_rounder, bowler" },
  { key: "date_of_birth", label: "Date of birth", hint: "YYYY-MM-DD" },
  { key: "batting_style", label: "Batting style", hint: "right_handed or left_handed" },
  { key: "bowling_style", label: "Bowling style" },
  { key: "base_price", label: "Base price", hint: "20000000, '2 Cr' or '50 L'" },
  { key: "matches", label: "Matches" },
  { key: "runs", label: "Runs" },
  { key: "batting_average", label: "Batting avg" },
  { key: "strike_rate", label: "Strike rate" },
  { key: "centuries", label: "100s" },
  { key: "half_centuries", label: "50s" },
  { key: "wickets", label: "Wickets" },
  { key: "bowling_average", label: "Bowling avg" },
  { key: "economy", label: "Economy" },
  { key: "best_bowling", label: "Best bowling", hint: "5/24" },
  { key: "catches", label: "Catches" },
  { key: "stumpings", label: "Stumpings" },
  { key: "profile_image", label: "Profile image URL" },
]

function toText(value: ImportRecord[keyof ImportRecord]): string {
  return value === null || value === undefined ? "" : String(value)
}

function fromText(text: string): string | number | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  return /^-?\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : trimmed
}

interface EditRowDialogProps {
  row: ImportRow | null
  onOpenChange: (open: boolean) => void
  onSave: (data: ImportRecord) => void
}

export function EditRowDialog({ row, onOpenChange, onSave }: EditRowDialogProps) {
  return (
    <Dialog open={row !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
        {row && <EditRowForm key={row.row_number} row={row} onCancel={() => onOpenChange(false)} onSave={onSave} />}
      </DialogContent>
    </Dialog>
  )
}

function EditRowForm({ row, onCancel, onSave }: { row: ImportRow; onCancel: () => void; onSave: (data: ImportRecord) => void }) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(FIELDS.map(({ key }) => [key, toText(row.data[key])])),
  )
  const errorsByField = row.errors.reduce<Record<string, FieldError[]>>((acc, error) => {
    ;(acc[error.field] ??= []).push(error)
    return acc
  }, {})

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        onSave(Object.fromEntries(FIELDS.map(({ key }) => [key, fromText(values[key])])) as ImportRecord)
      }}
      className="space-y-4"
    >
      <DialogHeader>
        <DialogTitle>Edit row {row.row_number}</DialogTitle>
        <DialogDescription>Corrections are validated again when you import.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map(({ key, label, hint }) => {
          const errors = errorsByField[key] ?? []
          return (
            <Field key={key} data-invalid={errors.length > 0}>
              <FieldLabel htmlFor={`edit-${key}`}>{label}</FieldLabel>
              <Input
                id={`edit-${key}`}
                placeholder={hint}
                aria-invalid={errors.length > 0}
                value={values[key]}
                onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
              />
              {errors.map((error, index) => (
                <p key={index} className="text-xs text-destructive">
                  {error.message}
                </p>
              ))}
            </Field>
          )
        })}
      </div>
      {errorsByField.row && (
        <p className="text-sm text-destructive">{errorsByField.row.map((error) => error.message).join(" ")}</p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">Save row</Button>
      </DialogFooter>
    </form>
  )
}
