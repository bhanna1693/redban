<script lang="ts">
  import { onDestroy } from 'svelte'
  import { app } from '../lib/app.svelte'
  import { LagMeter, median, type LagSample } from '../lib/lag'
  import { matchTrigger } from '../lib/matcher'
  import { words } from '../lib/text'
  import { Transcript } from '../lib/transcript'
  import EngineChoice from './EngineChoice.svelte'

  const LINES = [
    { text: 'So last month my wife left me.', hook: 'wife left' },
    { text: 'I finally got paid a million dollars.', hook: 'million dollars' },
    { text: 'And that’s when the cops showed up.', hook: 'cops' },
    { text: 'I fell down the stairs at my own wedding.', hook: 'stairs' },
    { text: 'My doctor says it’s all in my stomach.', hook: 'stomach' },
    { text: 'Turns out she was pregnant the whole time.', hook: 'pregnant' },
    { text: 'I got fired from a volunteer job.', hook: 'got fired' },
    { text: 'Anyway, is this thing on?', hook: 'this thing on' },
  ]
  /** Sounds have to be on screen within this long of the punchline. */
  const TARGET_MS = 500

  type Result = LagSample & { hookHeard: boolean }

  let running = $state(false)
  let results = $state.raw<Result[]>([])
  let loudness = $state(0)
  let heard = $state('')
  let message = $state('')
  let copied = $state(false)

  let transcript = new Transcript()
  let stopMeter: (() => void) | undefined

  const current = $derived(running ? LINES[results.length] : undefined)
  const done = $derived(results.length === LINES.length)
  const lastWord = $derived(median(results.flatMap((r) => r.lastWord ?? [])))
  const firstWord = $derived(median(results.flatMap((r) => r.firstWord ?? [])))
  const hooks = $derived(results.filter((r) => r.hookHeard).length)
  const verdict = $derived.by(() => {
    if (lastWord === null) return 'Nothing was transcribed'
    if (hooks < LINES.length * 0.75) return 'Too many punchlines were misheard'
    if (lastWord <= TARGET_MS) return 'Fast enough to land a joke'
    if (lastWord <= 2 * TARGET_MS) return 'Usable, but a beat late'
    return 'Too slow for comic timing'
  })

  const meter = new LagMeter((sample) => {
    if (sample.lastWord === null) {
      message = 'That one didn’t come through. Say it again, or skip it.'
      return
    }
    const hook = words(LINES[results.length].hook)
    record({ ...sample, hookHeard: matchTrigger(transcript.tail(), hook) !== null })
  })

  const unwatch = app.watchSpeech((text) => {
    const now = performance.now()
    if (!running || !transcript.update(text, now)) return
    meter.wordsChanged(now)
    heard = transcript.tail().join(' ')
  })

  function record(result: Result) {
    results = [...results, result]
    transcript.consume()
    meter.reset()
    heard = message = ''
    if (results.length === LINES.length) stop()
  }

  async function start() {
    results = []
    heard = message = ''
    copied = false
    transcript = new Transcript()
    meter.reset()
    app.stopAll()
    // A fresh session, so earlier speech isn't mixed into the first line.
    app.stopMic()
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const context = new AudioContext()
      const analyser = context.createAnalyser()
      analyser.fftSize = 1024
      context.createMediaStreamSource(stream).connect(analyser)
      const samples = new Float32Array(analyser.fftSize)
      const timer = setInterval(() => {
        analyser.getFloatTimeDomainData(samples)
        loudness = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length)
        if (app.mic === 'on') meter.level(loudness, performance.now())
      }, 10)
      stopMeter = () => {
        clearInterval(timer)
        stream.getTracks().forEach((track) => track.stop())
        void context.close()
      }
    } catch {
      message = 'The microphone couldn’t be opened. Allow it from the icon in the address bar, then try again.'
      return
    }
    running = true
    app.startMic()
  }

  function stop() {
    running = false
    stopMeter?.()
    stopMeter = undefined
    app.stopMic()
  }

  // The recognizer gave up (blocked, offline…): end the test too.
  $effect(() => {
    if (running && app.micError) stop()
  })

  onDestroy(() => {
    unwatch()
    if (running) stop()
  })

  const ms = (value: number | null) => (value === null ? 'missed' : `${Math.round(value)} ms`)

  async function copy() {
    const report = [
      `Redban speed test: ${verdict}`,
      `Last word after you stop: ${ms(lastWord)} (median)`,
      `First word after you start: ${ms(firstWord)} (median)`,
      `Punchlines heard: ${hooks} of ${LINES.length}`,
      `Speech engine: ${app.settings.local ? 'on this computer' : 'browser default'}`,
      `Browser: ${navigator.userAgent}`,
      ...results.map((r, i) => `${i + 1}. ${ms(r.firstWord)} / ${ms(r.lastWord)} / ${r.hookHeard ? 'heard' : 'misheard'}`),
    ].join('\n')
    try {
      await navigator.clipboard.writeText(report)
      copied = true
    } catch {
      message = 'Copying was blocked by the browser.'
    }
  }
</script>

<section class="booth">
  {#if current}
    <p class="step">Line {results.length + 1} of {LINES.length}. Read it aloud, then stay quiet for a moment.</p>
    <p class="prompt">{app.mic === 'on' ? current.text : 'Starting the microphone…'}</p>
    <div class="level" aria-hidden="true"><span style:transform="scaleX({Math.min(1, loudness * 6)})"></span></div>
    <p class="heard">{heard || ' '}</p>
  {:else if done}
    <p class="step">Result</p>
    <p class="prompt">{verdict}</p>
    <dl>
      <div><dt>Last word after you stop talking</dt><dd>{ms(lastWord)}</dd></div>
      <div><dt>First word after you start</dt><dd>{ms(firstWord)}</dd></div>
      <div><dt>Punchlines heard correctly</dt><dd>{hooks} of {LINES.length}</dd></div>
    </dl>
  {:else}
    <p class="prompt">Is your browser fast enough for comic timing?</p>
    <p class="heard">
      Read {LINES.length} short lines out loud. The test times how long after your punchline the words show up.
      Under {TARGET_MS} ms is the goal.
    </p>
  {/if}

  {#if message || app.micError}<p class="error" role="alert">{app.micError || message}</p>{/if}
  {#if !app.speechSupported}
    <p class="error">This browser can’t transcribe speech. Open this page in desktop Chrome to run the test.</p>
  {/if}

  <div class="controls">
    {#if running}
      <button class="button" onclick={() => record({ firstWord: null, lastWord: null, hookHeard: false })}>Skip line</button>
      <button class="button" onclick={stop}>Stop test</button>
    {:else}
      <button class="button primary" disabled={!app.speechSupported} onclick={start}>
        {results.length ? 'Run it again' : 'Start the test'}
      </button>
      {#if done}<button class="button" onclick={copy}>{copied ? 'Copied' : 'Copy results'}</button>{/if}
    {/if}
  </div>
</section>

{#if results.length}
  <div class="scroll">
    <table>
      <thead><tr><th>Line</th><th>First word</th><th>Last word</th><th>Punchline</th></tr></thead>
      <tbody>
        {#each results as result, i}
          <tr>
            <td>{LINES[i].text}</td>
            <td>{ms(result.firstWord)}</td>
            <td>{ms(result.lastWord)}</td>
            <td>{result.hookHeard ? 'Heard' : 'Misheard'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

{#if !running}<p class="engine"><EngineChoice /></p>{/if}

<style>
  .booth {
    display: grid;
    gap: 1rem;
    margin-bottom: 1.5rem;
    padding: clamp(1.25rem, 4vw, 2.5rem);
    border-radius: var(--radius);
    background: var(--booth);
  }

  .prompt {
    max-width: 24ch;
    font-size: clamp(1.75rem, 5vw, 3.25rem);
    font-stretch: 88%;
    font-weight: 750;
    line-height: 1.08;
    text-wrap: balance;
  }

  .step,
  .heard {
    max-width: 60ch;
    color: var(--label-dim);
  }

  .level {
    height: 0.5rem;
    overflow: hidden;
    border-radius: 4px;
    background: #3a1815;
  }

  .level span {
    display: block;
    height: 100%;
    background: var(--hot);
    transform-origin: left;
  }

  .error {
    color: var(--hot);
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
  }

  dl {
    display: grid;
    max-width: 30rem;
    margin: 0;
  }

  dl div {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.5rem 0;
    border-bottom: 1px solid #4a211d;
  }

  dd {
    margin: 0;
    font-weight: 750;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .scroll {
    margin-bottom: 1.5rem;
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }

  th,
  td {
    padding: 0.5rem 1rem 0.5rem 0;
    border-bottom: 1px solid var(--field-line);
    text-align: left;
    white-space: nowrap;
  }

  td:first-child {
    white-space: normal;
  }

  .engine {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.5rem;
    font-size: 0.9375rem;
  }
</style>
