import { useVoiceStore } from "@/modules/live-auction/voice/voice-store"

export type SoundName = "sold" | "unsold" | "next"

/**
 * Result jingles synthesised with the Web Audio API, so there are no audio files
 * to ship and nothing to download before the first sale.
 */

let context: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  context ??= new Ctor()
  return context
}

/** Browsers keep audio suspended until a user gesture; resume on the first one. */
export function primeSounds(): void {
  const ctx = audio()
  if (ctx && ctx.state === "suspended") void ctx.resume()
}

if (typeof window !== "undefined") {
  const prime = () => primeSounds()
  window.addEventListener("pointerdown", prime, { passive: true })
  window.addEventListener("keydown", prime)
}

interface ToneOptions {
  start: number
  duration: number
  frequency: number
  type?: OscillatorType
  gain?: number
  endFrequency?: number
  vibrato?: number
  lowpass?: number
}

function tone(ctx: AudioContext, out: AudioNode, options: ToneOptions): void {
  const { start, duration, frequency, type = "triangle", gain = 0.2, endFrequency, vibrato, lowpass } = options
  const osc = ctx.createOscillator()
  const amp = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(frequency, start)
  if (endFrequency) osc.frequency.exponentialRampToValueAtTime(endFrequency, start + duration)

  amp.gain.setValueAtTime(0.0001, start)
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.02)
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration)

  let node: AudioNode = osc
  if (lowpass) {
    const filter = ctx.createBiquadFilter()
    filter.type = "lowpass"
    filter.frequency.value = lowpass
    node.connect(filter)
    node = filter
  }
  node.connect(amp).connect(out)

  if (vibrato) {
    const lfo = ctx.createOscillator()
    const depth = ctx.createGain()
    lfo.frequency.value = 6
    depth.gain.value = vibrato
    lfo.connect(depth).connect(osc.frequency)
    lfo.start(start)
    lfo.stop(start + duration)
  }
  osc.start(start)
  osc.stop(start + duration + 0.05)
}

function noise(ctx: AudioContext, out: AudioNode, start: number, duration: number, gain: number, highpass: number): void {
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration))
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  const source = ctx.createBufferSource()
  source.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = "highpass"
  filter.frequency.value = highpass
  const amp = ctx.createGain()
  amp.gain.setValueAtTime(gain, start)
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  source.connect(filter).connect(amp).connect(out)
  source.start(start)
}

/** A wooden gavel strike: a short noise crack over a falling thud. */
function gavel(ctx: AudioContext, out: AudioNode, start: number): void {
  noise(ctx, out, start, 0.06, 0.5, 1500)
  tone(ctx, out, { start, duration: 0.18, frequency: 190, endFrequency: 70, type: "sine", gain: 0.7 })
}

function playSold(ctx: AudioContext, out: AudioNode, t: number): void {
  gavel(ctx, out, t)
  gavel(ctx, out, t + 0.22)
  // Rising C major fanfare, finishing on a held chord.
  const notes = [523.25, 659.25, 783.99, 1046.5]
  notes.forEach((frequency, index) => {
    tone(ctx, out, { start: t + 0.5 + index * 0.13, duration: 0.3, frequency, type: "triangle", gain: 0.22 })
    tone(ctx, out, { start: t + 0.5 + index * 0.13, duration: 0.3, frequency: frequency * 2, type: "sine", gain: 0.06 })
  })
  const chord = t + 0.5 + notes.length * 0.13
  for (const frequency of [523.25, 659.25, 783.99, 1046.5]) {
    tone(ctx, out, { start: chord, duration: 1.3, frequency, type: "triangle", gain: 0.16 })
  }
  // A burst of applause.
  noise(ctx, out, chord, 1.6, 0.16, 2500)
}

function playUnsold(ctx: AudioContext, out: AudioNode, t: number): void {
  gavel(ctx, out, t)
  // Sad trombone: four falling "wah" notes, the last one bending down.
  const notes: [number, number, number][] = [
    [311.13, 0.32, 0],
    [293.66, 0.32, 0.36],
    [277.18, 0.32, 0.72],
    [233.08, 1.1, 1.08],
  ]
  notes.forEach(([frequency, duration, offset], index) => {
    const last = index === notes.length - 1
    tone(ctx, out, {
      start: t + 0.45 + offset,
      duration,
      frequency,
      endFrequency: last ? frequency * 0.82 : undefined,
      type: "sawtooth",
      gain: 0.2,
      lowpass: 900,
      vibrato: last ? 5 : undefined,
    })
  })
}

function playNext(ctx: AudioContext, out: AudioNode, t: number): void {
  tone(ctx, out, { start: t, duration: 0.25, frequency: 659.25, type: "sine", gain: 0.18 })
  tone(ctx, out, { start: t + 0.14, duration: 0.4, frequency: 880, type: "sine", gain: 0.18 })
}

export function playSound(name: SoundName): void {
  if (!useVoiceStore.getState().soundEnabled) return
  const ctx = audio()
  if (!ctx) return
  try {
    if (ctx.state === "suspended") void ctx.resume()
    const master = ctx.createGain()
    master.gain.value = useVoiceStore.getState().volume
    master.connect(ctx.destination)
    const t = ctx.currentTime + 0.03
    if (name === "sold") playSold(ctx, master, t)
    else if (name === "unsold") playUnsold(ctx, master, t)
    else playNext(ctx, master, t)
  } catch {
    // audio is a nicety; never let it break the auction screen
  }
}
