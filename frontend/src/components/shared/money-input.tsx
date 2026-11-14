import { useState } from "react"

import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { bestUnit, formatINR, moneyToText, parseMoney, type MoneyUnit } from "@/lib/format"
import { cn } from "@/lib/utils"

const UNIT_LABELS: Record<MoneyUnit, string> = { cr: "Crore", l: "Lakh", rs: "Rupees" }

interface MoneyInputProps {
  value: number | null | undefined
  onChange: (value: number | null) => void
  id?: string
  invalid?: boolean
  disabled?: boolean
  className?: string
  placeholder?: string
}

/** Edits an integer-rupee amount via a decimal number + unit, without float maths. */
export function MoneyInput({ value, onChange, id, invalid, disabled, className, placeholder }: MoneyInputProps) {
  const [unit, setUnit] = useState<MoneyUnit>(() => (value ? bestUnit(value) : "cr"))
  const [text, setText] = useState(() => (value ? moneyToText(value, value ? bestUnit(value) : "cr") : ""))
  const [lastValue, setLastValue] = useState(value)

  if (value !== lastValue) {
    setLastValue(value)
    if (value !== parseMoney(text, unit)) {
      const nextUnit = value ? bestUnit(value) : unit
      setUnit(nextUnit)
      setText(value ? moneyToText(value, nextUnit) : "")
    }
  }

  const commit = (nextText: string, nextUnit: MoneyUnit) => {
    setText(nextText)
    setUnit(nextUnit)
    const parsed = nextText.trim() ? parseMoney(nextText, nextUnit) : null
    setLastValue(parsed)
    onChange(parsed)
  }

  const parsed = text.trim() ? parseMoney(text, unit) : null

  return (
    <div className={cn("space-y-1", className)}>
      <div className="flex gap-2">
        <Input
          id={id}
          inputMode="decimal"
          value={text}
          disabled={disabled}
          placeholder={placeholder ?? "0"}
          aria-invalid={invalid || (text.trim() !== "" && parsed === null)}
          onChange={(event) => commit(event.target.value, unit)}
        />
        <Select value={unit} onValueChange={(next) => commit(text, next as MoneyUnit)} disabled={disabled}>
          <SelectTrigger className="w-28 shrink-0" aria-label="Unit">
            <SelectValue>{(item: MoneyUnit) => UNIT_LABELS[item]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(UNIT_LABELS) as MoneyUnit[]).map((option) => (
              <SelectItem key={option} value={option}>
                {UNIT_LABELS[option]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="text-xs text-muted-foreground tabular-nums">
        {parsed !== null ? `= ${formatINR(parsed)} (₹${parsed.toLocaleString("en-IN")})` : text.trim() ? "Invalid amount" : " "}
      </p>
    </div>
  )
}
