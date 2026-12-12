import { CheckIcon, LaptopIcon, MoonIcon, PaletteIcon, SunIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { PALETTES, useThemeStore, type PaletteId, type ThemePreference } from "@/stores/theme-store"

export function ThemeToggle() {
  const preference = useThemeStore((state) => state.preference)
  const setPreference = useThemeStore((state) => state.setPreference)
  const palette = useThemeStore((state) => state.palette)
  const setPalette = useThemeStore((state) => state.setPalette)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Change theme" />}>
        <PaletteIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Colour theme</DropdownMenuLabel>
          <div className="grid grid-cols-3 gap-2 px-1.5 pb-1.5">
            {PALETTES.map((item) => {
              const active = item.id === palette
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPalette(item.id as PaletteId)}
                  aria-pressed={active}
                  aria-label={`${item.label} theme`}
                  className={cn(
                    "group flex flex-col items-center gap-1.5 rounded-xl border p-2 text-xs font-medium transition-all outline-none hover:border-primary/50 hover:bg-primary/8 focus-visible:ring-2 focus-visible:ring-ring",
                    active ? "border-primary bg-primary/10 ring-2 ring-primary/30" : "border-border",
                  )}
                >
                  <span
                    className="relative flex size-9 items-center justify-center rounded-full text-white shadow-md ring-2 ring-white/60"
                    style={{ background: `linear-gradient(135deg, ${item.swatch[0]}, ${item.swatch[1]})` }}
                  >
                    {active && <CheckIcon className="size-4" />}
                  </span>
                  {item.label}
                </button>
              )
            })}
          </div>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Appearance</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={preference} onValueChange={(value) => setPreference(value as ThemePreference)}>
            <DropdownMenuRadioItem value="light">
              <SunIcon /> Light
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark">
              <MoonIcon /> Dark
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system">
              <LaptopIcon /> System
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
