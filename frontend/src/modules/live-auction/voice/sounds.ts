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

/** A brass-like note: two detuned saw waves through a filter that opens as the note attacks. */
function brass(
  ctx: AudioContext,
  out: AudioNode,
  start: number,
  duration: number,
  frequency: number,
  gain = 0.12,
  options: { wah?: boolean; endFrequency?: number } = {},
): void {
  const amp = ctx.createGain()
  const filter = ctx.createBiquadFilter()
  filter.type = "lowpass"
  filter.Q.value = 2
  const bright = options.wah ? 1500 : 3200
  filter.frequency.setValueAtTime(350, start)
  filter.frequency.exponentialRampToValueAtTime(bright, start + Math.min(0.12, duration / 2))
  if (options.wah) filter.frequency.exponentialRampToValueAtTime(420, start + duration)
  amp.gain.setValueAtTime(0.0001, start)
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.04)
  amp.gain.setValueAtTime(gain, start + Math.max(0.05, duration - 0.12))
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  filter.connect(amp).connect(out)
  for (const detune of [-7, 7]) {
    const osc = ctx.createOscillator()
    osc.type = "sawtooth"
    osc.detune.value = detune
    osc.frequency.setValueAtTime(frequency, start)
    if (options.endFrequency) osc.frequency.exponentialRampToValueAtTime(options.endFrequency, start + duration)
    osc.connect(filter)
    osc.start(start)
    osc.stop(start + duration + 0.05)
  }
}

/** A cymbal crash: bright noise with a long decay plus a ringing shimmer. */
function crash(ctx: AudioContext, out: AudioNode, start: number): void {
  noise(ctx, out, start, 2.2, 0.32, 5200)
  noise(ctx, out, start, 0.5, 0.25, 8000)
  for (const frequency of [3300, 4700, 6100]) {
    tone(ctx, out, { start, duration: 1.4, frequency, type: "square", gain: 0.015, lowpass: 9000 })
  }
}

/** A party-popper: a sharp burst and a quick falling thump. */
function pop(ctx: AudioContext, out: AudioNode, start: number): void {
  noise(ctx, out, start, 0.09, 0.45, 1200)
  tone(ctx, out, { start, duration: 0.1, frequency: 520, endFrequency: 140, type: "sine", gain: 0.45 })
}

/** A crowd: a swelling wash of noise plus scattered individual claps. */
function crowd(ctx: AudioContext, out: AudioNode, start: number, duration: number, cheer: boolean): void {
  const length = Math.floor(ctx.sampleRate * duration)
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  const source = ctx.createBufferSource()
  source.buffer = buffer
  const band = ctx.createBiquadFilter()
  band.type = "bandpass"
  band.Q.value = 0.7
  const amp = ctx.createGain()
  const peak = cheer ? 0.3 : 0.16
  if (cheer) {
    band.frequency.setValueAtTime(900, start)
    band.frequency.linearRampToValueAtTime(1700, start + duration * 0.35)
  } else {
    // An "awww": the crowd's pitch sags as it fades.
    band.frequency.setValueAtTime(1100, start)
    band.frequency.exponentialRampToValueAtTime(320, start + duration)
  }
  amp.gain.setValueAtTime(0.0001, start)
  amp.gain.linearRampToValueAtTime(peak, start + duration * 0.25)
  amp.gain.setValueAtTime(peak, start + duration * 0.6)
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  source.connect(band).connect(amp).connect(out)
  source.start(start)

  if (cheer) {
    const claps = 70
    for (let i = 0; i < claps; i++) {
      const at = start + 0.1 + Math.random() * (duration - 0.4)
      noise(ctx, out, at, 0.035, 0.07 + Math.random() * 0.07, 1800 + Math.random() * 1500)
    }
  }
}

function playSold(ctx: AudioContext, out: AudioNode, t: number): void {
  // Hammer falls: two knocks.
  gavel(ctx, out, t)
  gavel(ctx, out, t + 0.2)

  // Crash, poppers and the crowd erupt together.
  const hit = t + 0.45
  crash(ctx, out, hit)
  pop(ctx, out, hit + 0.05)
  pop(ctx, out, hit + 0.28)
  pop(ctx, out, hit + 0.5)
  crowd(ctx, out, hit, 3.4, true)

  // "Ta-ta-ta-TAAA": a fanfare riff, then a held victory chord.
  const riff: [number, number, number][] = [
    [392.0, 0, 0.14], // G4
    [523.25, 0.16, 0.14], // C5
    [659.25, 0.32, 0.14], // E5
    [783.99, 0.48, 0.55], // G5
  ]
  for (const [frequency, offset, duration] of riff) {
    brass(ctx, out, hit + offset, duration, frequency, 0.13)
    brass(ctx, out, hit + offset, duration, frequency / 2, 0.07)
  }
  const chord = hit + 1.15
  for (const frequency of [523.25, 659.25, 783.99, 1046.5]) {
    brass(ctx, out, chord, 1.7, frequency, 0.1)
  }
  brass(ctx, out, chord, 1.7, 130.81, 0.12) // low C underneath

  // Sparkles on top of the chord.
  ;[2093, 2637, 3136, 4186, 3136, 4186].forEach((frequency, index) => {
    tone(ctx, out, { start: chord + 0.1 + index * 0.13, duration: 0.35, frequency, type: "sine", gain: 0.06 })
  })
}

function playUnsold(ctx: AudioContext, out: AudioNode, t: number): void {
  // A single, heavy knock.
  gavel(ctx, out, t)

  // The crowd's disappointed "awww".
  crowd(ctx, out, t + 0.3, 2.2, false)

  // Sad trombone: four sagging "wah" notes, the last one sliding down.
  const notes: [number, number, number][] = [
    [311.13, 0, 0.34], // Eb4
    [293.66, 0.4, 0.34], // D4
    [277.18, 0.8, 0.34], // Db4
    [233.08, 1.2, 1.35], // Bb3
  ]
  notes.forEach(([frequency, offset, duration], index) => {
    const last = index === notes.length - 1
    brass(ctx, out, t + 0.35 + offset, duration, frequency, 0.16, {
      wah: true,
      endFrequency: last ? frequency * 0.78 : undefined,
    })
  })

  // A low, final thud.
  tone(ctx, out, { start: t + 1.7, duration: 0.7, frequency: 90, endFrequency: 45, type: "sine", gain: 0.6 })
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
    // Many layers play at once; a compressor keeps the mix from clipping.
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -18
    compressor.ratio.value = 6
    master.connect(compressor).connect(ctx.destination)
    const t = ctx.currentTime + 0.03
    if (name === "sold") playSold(ctx, master, t)
    else if (name === "unsold") playUnsold(ctx, master, t)
    else playNext(ctx, master, t)
  } catch {
    // audio is a nicety; never let it break the auction screen
  }
}
