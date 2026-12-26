/**
 * The starter sounds, generated from scratch so nothing here belongs to anyone else.
 * Each recipe returns mono samples at SAMPLE_RATE; `render` normalizes and fades them.
 */
export const SAMPLE_RATE = 44_100
const TAU = Math.PI * 2

type Wave = (phase: number) => number
const sine: Wave = (p) => Math.sin(TAU * p)
const saw: Wave = (p) => 2 * (p - Math.floor(p + 0.5))
const square: Wave = (p) => (p - Math.floor(p) < 0.5 ? 1 : -1)
/** Sawtooth with only a few harmonics: brassy without the harsh top end. */
const brass: Wave = (p) => {
  let v = 0
  for (let h = 1; h <= 9; h++) v += Math.sin(TAU * p * h) / (h * (1 + 0.06 * h * h))
  return v
}

/** Seeded, so a sound is the same every time. */
function noise(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 31 - 1
  }
}

const buffer = (seconds: number) => new Float32Array(Math.round(seconds * SAMPLE_RATE))

/** Mix `source(t)` into `out` from `at` seconds, lasting `length` seconds. */
function add(out: Float32Array, at: number, length: number, source: (t: number) => number): void {
  const start = Math.round(at * SAMPLE_RATE)
  const end = Math.min(out.length, start + Math.round(length * SAMPLE_RATE))
  for (let i = Math.max(0, start); i < end; i++) out[i] += source((i - start) / SAMPLE_RATE)
}

/** An oscillator whose pitch may move over time. */
function osc(wave: Wave, freq: number | ((t: number) => number)): (t: number) => number {
  let phase = 0
  return (t) => {
    const v = wave(phase)
    phase += (typeof freq === 'number' ? freq : freq(t)) / SAMPLE_RATE
    return v
  }
}

/** Attack, hold, then a smooth release that ends at `length`. */
function envelope(length: number, attack: number, release: number) {
  return (t: number) =>
    Math.min(1, t / attack) * Math.min(1, Math.max(0, (length - t) / release))
}

const decay = (t: number, rate: number) => Math.exp(-t * rate)

/** Two-pole band-pass filter; `freq` may move over time. */
function bandpass(input: (t: number) => number, freq: number | ((t: number) => number), q: number) {
  let low = 0
  let band = 0
  return (t: number) => {
    const f = 2 * Math.sin((Math.PI * Math.min(typeof freq === 'number' ? freq : freq(t), 7000)) / SAMPLE_RATE)
    low += f * band
    band += f * (input(t) - low - band / q)
    return band / q
  }
}

function drum(out: Float32Array, at: number, freq: number, gain: number, seed: number) {
  const body = osc(sine, (t) => freq * (1 + 0.6 * decay(t, 40)))
  const n = noise(seed)
  add(out, at, 0.35, (t) => gain * (body(t) * decay(t, 14) + 0.35 * n() * decay(t, 45)))
}

function cymbal(out: Float32Array, at: number, gain: number, rate: number, seed: number) {
  const hiss = bandpass(noise(seed), 6500, 1.2)
  const metal = [3127, 4211, 5393, 6841].map((f) => osc(square, f))
  add(out, at, 1.6, (t) => {
    const ring = metal.reduce((sum, m) => sum + m(t), 0) / 4
    return gain * (hiss(t) * 1.2 + ring * 0.18) * decay(t, rate) * Math.min(1, t / 0.002)
  })
}

function bell(out: Float32Array, at: number, freq: number, gain: number, rate: number, length: number) {
  const partials: [number, number, number][] = [
    [1, 1, 1], [2.76, 0.5, 1.8], [5.4, 0.25, 3], [8.9, 0.1, 5],
  ]
  for (const [ratio, level, speed] of partials) {
    const o = osc(sine, freq * ratio)
    add(out, at, length, (t) => gain * level * o(t) * decay(t, rate * speed) * Math.min(1, t / 0.001))
  }
}

function horn(out: Float32Array, at: number, length: number, freq: (t: number) => number, gain: number) {
  const o = osc(brass, freq)
  const env = envelope(length, 0.03, 0.08)
  add(out, at, length, (t) => gain * o(t) * env(t))
}

const RECIPES: Record<string, () => Float32Array> = {
  rimshot() {
    const out = buffer(2)
    drum(out, 0, 210, 0.9, 1)
    drum(out, 0.17, 140, 1, 2)
    drum(out, 0.42, 65, 0.9, 3)
    cymbal(out, 0.42, 0.9, 3.2, 4)
    return out
  },
  sadTrombone() {
    const out = buffer(3.1)
    const notes = [293.7, 277.2, 261.6]
    notes.forEach((f, i) => horn(out, i * 0.46, 0.42, (t) => f * (1 - 0.03 * t), 0.7))
    horn(out, 1.38, 1.65, (t) => 246.9 * (1 - 0.05 * t) * (1 + 0.025 * Math.sin(TAU * 5.5 * t)), 0.8)
    return out
  },
  airhorn() {
    const out = buffer(1.75)
    const blast = (at: number, length: number) => {
      for (const f of [466, 587, 698]) {
        const o = osc(saw, (t) => f * (1 - 0.12 * decay(t, 45)))
        const env = envelope(length, 0.008, 0.04)
        add(out, at, length, (t) => 0.4 * Math.tanh(2 * o(t)) * env(t))
      }
    }
    blast(0, 0.16)
    blast(0.22, 0.16)
    blast(0.44, 0.16)
    blast(0.66, 1.05)
    return out
  },
  crickets() {
    const out = buffer(4)
    const chirp = (at: number, f: number, gain: number) => {
      for (let k = 0; k < 3; k++) {
        const o = osc(sine, f)
        const env = envelope(0.032, 0.01, 0.016)
        add(out, at + k * 0.045, 0.032, (t) => gain * o(t) * env(t))
      }
    }
    for (let at = 0.1; at < 3.7; at += 0.62) chirp(at, 4300, 0.8)
    for (let at = 0.38; at < 3.7; at += 0.81) chirp(at, 3850, 0.35)
    return out
  },
  applause() {
    const out = buffer(3.6)
    const r = noise(11)
    for (let i = 0; i < 900; i++) {
      const at = ((r() + 1) / 2) * 3.4
      const swell = Math.min(1, at / 0.4) * Math.min(1, (3.6 - at) / 1.4)
      const clap = bandpass(noise(100 + i), 900 + (r() + 1) * 900, 1.6)
      const gain = (0.25 + 0.4 * Math.abs(r())) * swell
      add(out, at, 0.03, (t) => gain * clap(t) * decay(t, 160))
    }
    return out
  },
  buzzer() {
    const out = buffer(1)
    const env = envelope(0.95, 0.005, 0.03)
    for (const f of [116, 123, 233]) {
      const o = osc(square, f)
      add(out, 0, 0.95, (t) => 0.3 * o(t) * env(t))
    }
    return out
  },
  ding() {
    const out = buffer(1.7)
    bell(out, 0, 1318.5, 0.7, 3.2, 1.7)
    bell(out, 0.09, 1760, 0.7, 3, 1.6)
    return out
  },
  fart() {
    const out = buffer(1.15)
    const r = noise(7)
    let wobble = 0
    // Irregular flaps through a low resonance.
    const flaps = osc((p) => Math.max(0, sine(p)) ** 3, (t) => {
      wobble += (r() - wobble * 0.02) * 0.04
      return 78 + 35 * Math.sin(TAU * 1.3 * t) - 25 * t + wobble * 14
    })
    const n = noise(8)
    const tone = bandpass((t) => flaps(t) * (0.75 + 0.6 * n()), (t) => 420 - 160 * t, 2.2)
    const env = envelope(1.1, 0.015, 0.2)
    add(out, 0, 1.1, (t) => Math.tanh(3.5 * tone(t)) * env(t))
    return out
  },
  drumroll() {
    const out = buffer(3.3)
    for (let at = 0, i = 0; at < 2.5; at += 0.036, i++) {
      drum(out, at, 190, (0.22 + 0.4 * (at / 2.5)) * (i % 2 ? 0.85 : 1), 20 + i)
    }
    drum(out, 2.6, 70, 0.9, 5)
    cymbal(out, 2.6, 0.8, 5, 6)
    return out
  },
  boing() {
    const out = buffer(1.1)
    const o = osc(sine, (t) => 170 + 190 * t + 75 * decay(t, 2.5) * Math.sin(TAU * 13 * t))
    const o2 = osc(sine, (t) => 2.5 * (170 + 190 * t + 75 * decay(t, 2.5) * Math.sin(TAU * 13 * t)))
    add(out, 0, 1.1, (t) => (0.8 * o(t) + 0.3 * o2(t)) * decay(t, 3.4))
    return out
  },
  dunDunDun() {
    const out = buffer(3.2)
    const stab = (at: number, length: number, chord: number[]) => {
      for (const f of chord) horn(out, at, length, (t) => f * (1 + 0.006 * Math.sin(TAU * 6 * t)), 0.4)
      drum(out, at, 60, 0.7, 9)
    }
    stab(0, 0.32, [130.8, 155.6, 196])
    stab(0.45, 0.32, [123.5, 146.8, 185])
    stab(0.95, 2.2, [92.5, 130.8, 155.6, 220])
    return out
  },
  chaChing() {
    const out = buffer(1.6)
    const n = bandpass(noise(31), 2600, 1.5)
    add(out, 0, 0.05, (t) => 1.2 * n(t) * decay(t, 60))
    const n2 = bandpass(noise(32), 1900, 1.5)
    add(out, 0.11, 0.06, (t) => 1.2 * n2(t) * decay(t, 50))
    bell(out, 0.2, 2093, 0.6, 3.6, 1.4)
    bell(out, 0.24, 2637, 0.6, 3.4, 1.35)
    return out
  },
  slideWhistle() {
    const out = buffer(1.35)
    const o = osc(sine, (t) => 1500 * Math.exp(-1.35 * t) * (1 + 0.012 * Math.sin(TAU * 7 * t)))
    const breath = bandpass(noise(41), (t) => 1500 * Math.exp(-1.35 * t), 4)
    const env = envelope(1.3, 0.03, 0.12)
    add(out, 0, 1.3, (t) => (0.8 * o(t) + 0.25 * breath(t)) * env(t))
    return out
  },
  gong() {
    const out = buffer(4)
    const partials = [98, 143, 197, 251, 317, 389, 467, 563, 701]
    partials.forEach((f, i) => {
      const o = osc(sine, (t) => f * (1 + 0.01 * decay(t, 2)))
      add(out, 0, 4, (t) => (0.5 / (1 + i * 0.35)) * o(t) * decay(t, 0.8 + i * 0.22) * Math.min(1, t / (0.004 + i * 0.012)))
    })
    return out
  },
  recordScratch() {
    const out = buffer(0.75)
    const scratch = (at: number, length: number, from: number, to: number, seed: number) => {
      const freq = (t: number) => from + (to - from) * (t / length) ** 0.7
      const n = bandpass(noise(seed), freq, 5)
      const o = osc(saw, (t) => freq(t) * 0.4)
      const env = envelope(length, 0.008, 0.03)
      add(out, at, length, (t) => (2.2 * n(t) + 0.25 * o(t)) * env(t))
    }
    scratch(0, 0.14, 700, 2600, 51)
    scratch(0.16, 0.42, 3200, 350, 52)
    return out
  },
  siren() {
    const out = buffer(3)
    const o = osc(brass, (t) => 760 - 300 * Math.cos(TAU * 0.67 * t))
    const env = envelope(3, 0.05, 0.3)
    add(out, 0, 3, (t) => 0.7 * o(t) * env(t))
    return out
  },
  tada() {
    const out = buffer(2)
    for (const f of [392, 493.9, 587.3]) horn(out, 0, 0.14, () => f, 0.45)
    for (const f of [392, 523.3, 659.3, 784]) {
      horn(out, 0.19, 1.7, (t) => f * (1 + 0.005 * Math.sin(TAU * 5.5 * t)), 0.45)
    }
    cymbal(out, 0.19, 0.4, 3, 61)
    return out
  },
  heartbeat() {
    const out = buffer(3.2)
    for (let at = 0; at < 3; at += 0.8) {
      for (const [offset, gain] of [[0, 1], [0.22, 0.7]]) {
        const o = osc(sine, (t) => 95 + 45 * decay(t, 30))
        add(out, at + offset, 0.2, (t) => gain * Math.tanh(2.5 * o(t)) * decay(t, 17) * Math.min(1, t / 0.004))
      }
    }
    return out
  },
}

export const SYNTH_NAMES = Object.keys(RECIPES)

export function render(name: string): Float32Array<ArrayBuffer> {
  const recipe = RECIPES[name]
  if (!recipe) throw new Error(`Unknown built-in sound: ${name}`)
  const out = recipe() as Float32Array<ArrayBuffer>
  // Even out loudness between clips, but never clip the peaks.
  let peak = 0
  let sum = 0
  let active = 0
  for (const v of out) {
    peak = Math.max(peak, Math.abs(v))
    if (Math.abs(v) > 0.01) {
      sum += v * v
      active++
    }
  }
  const gain = Math.min(0.9 / peak, 0.22 / Math.sqrt(sum / active))
  const fade = 0.02 * SAMPLE_RATE
  for (let i = 0; i < out.length; i++) out[i] *= gain * Math.min(1, (out.length - i) / fade)
  return out
}
