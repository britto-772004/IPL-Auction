import { useEffect, useState } from "react"
import { Volume2Icon, VolumeXIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { announcer, speechSupported } from "@/modules/live-auction/voice/announcer"
import { playSound } from "@/modules/live-auction/voice/sounds"
import { useVoiceUnlocked } from "@/modules/live-auction/voice/use-voice-unlocked"
import { useVoiceStore } from "@/modules/live-auction/voice/voice-store"

const DEFAULT_VOICE = "__default__"

function useVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    speechSupported ? window.speechSynthesis.getVoices() : [],
  )
  useEffect(() => {
    if (!speechSupported) return
    const update = () => setVoices(window.speechSynthesis.getVoices())
    window.speechSynthesis.addEventListener("voiceschanged", update)
    return () => window.speechSynthesis.removeEventListener("voiceschanged", update)
  }, [])
  return [...voices].sort((a, b) => {
    const score = (voice: SpeechSynthesisVoice) => (voice.lang === "en-IN" ? 0 : voice.lang.startsWith("en") ? 1 : 2)
    return score(a) - score(b) || a.name.localeCompare(b.name)
  })
}

function sliderValue(value: number | readonly number[]): number {
  return Array.isArray(value) ? value[0] : (value as number)
}

export function VoiceSettings() {
  const { enabled, soundEnabled, rate, volume, voiceURI, setEnabled, setSoundEnabled, setRate, setVolume, setVoiceURI } =
    useVoiceStore()
  const unlocked = useVoiceUnlocked()
  const voices = useVoices()
  const active = soundEnabled || (enabled && unlocked)

  return (
    <Dialog>
      <DialogTrigger
        render={<Button variant={active ? "secondary" : "ghost"} size="icon" aria-label="Voice announcements" />}
      >
        {active ? <Volume2Icon /> : <VolumeXIcon />}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Sound &amp; voice</DialogTitle>
          <DialogDescription>
            Hear a jingle when a player is sold or goes unsold, and have your browser read out new players, bids and results. Settings are saved on this device only.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <Field orientation="horizontal">
            <Switch id="sound-enabled" checked={soundEnabled} onCheckedChange={setSoundEnabled} />
            <FieldContent>
              <FieldLabel htmlFor="sound-enabled">Sound effects</FieldLabel>
              <FieldDescription>Sold fanfare, unsold trombone and a chime for each new player.</FieldDescription>
            </FieldContent>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => playSound("sold")}>
              Preview sold
            </Button>
            <Button variant="outline" onClick={() => playSound("unsold")}>
              Preview unsold
            </Button>
          </div>
          {speechSupported && (
            <>
          <Field orientation="horizontal">
            <Switch
              id="voice-enabled"
              checked={enabled}
              onCheckedChange={(checked) => {
                setEnabled(checked)
                if (checked) announcer.unlock()
                else announcer.stop()
              }}
            />
            <FieldContent>
              <FieldLabel htmlFor="voice-enabled">Announce auction events</FieldLabel>
              {enabled && !unlocked && (
                <FieldDescription>Tap "Test voice" once to allow audio in this tab.</FieldDescription>
              )}
            </FieldContent>
          </Field>
          <Field>
            <FieldLabel>Voice</FieldLabel>
            <Select value={voiceURI ?? DEFAULT_VOICE} onValueChange={(value) => setVoiceURI(value === DEFAULT_VOICE ? null : String(value))}>
              <SelectTrigger className="w-full">
                <SelectValue>
                  {(value: string) =>
                    value === DEFAULT_VOICE
                      ? "Browser default (English, India)"
                      : (voices.find((voice) => voice.voiceURI === value)?.name ?? "Browser default")
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={DEFAULT_VOICE}>Browser default (English, India)</SelectItem>
                {voices.map((voice) => (
                  <SelectItem key={voice.voiceURI} value={voice.voiceURI}>
                    {voice.name} ({voice.lang})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel>Speed · {rate.toFixed(1)}×</FieldLabel>
            <Slider min={0.5} max={1.8} step={0.1} value={[rate]} onValueChange={(value) => setRate(sliderValue(value))} />
          </Field>
          <Field>
            <FieldLabel>Volume · {Math.round(volume * 100)}%</FieldLabel>
            <Slider min={0} max={1} step={0.05} value={[volume]} onValueChange={(value) => setVolume(sliderValue(value))} />
          </Field>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => {
              if (!unlocked) announcer.unlock()
              else announcer.test()
            }}
          >
            <Volume2Icon /> Test voice
          </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
