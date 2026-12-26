<script lang="ts">
  import { app, PIN_KEYS, SLOT_KEYS } from '../lib/app.svelte'
  import type { Clip } from '../lib/types'
  import ClipEditor from './ClipEditor.svelte'
  import EngineChoice from './EngineChoice.svelte'
  import MicButton from './MicButton.svelte'
  import Pad from './Pad.svelte'

  let typed = $state('')
  let search = $state('')
  let editing = $state.raw<Clip | null>(null)
  let dragging = $state(false)
  let picker: HTMLInputElement

  const live = $derived(new Map(app.suggestions.map((s, i) => [s.clipId, { reason: s.similar ? `like “${s.reason}”` : `“${s.reason}”`, best: i === 0 }])))
  const found = $derived.by(() => {
    const q = search.trim().toLowerCase()
    if (!q) return app.clips
    return app.clips.filter((c) => [c.name, ...c.triggers, ...c.examples].some((t) => t.toLowerCase().includes(q)))
  })

  async function add(files: Iterable<File>) {
    const added = await app.importFiles(files)
    if (added.length === 1) editing = added[0]
  }

  function padState(id: string | null) {
    const match = id ? live.get(id) : undefined
    if (!match || app.lineUsed) return 'old'
    return match.best ? 'best' : 'live'
  }
</script>

<svelte:window
  ondragover={(e) => {
    if (!e.dataTransfer?.types.includes('Files')) return
    e.preventDefault()
    dragging = true
  }}
  ondragleave={(e) => {
    if (!e.relatedTarget) dragging = false
  }}
  ondrop={(e) => {
    if (!e.dataTransfer?.types.includes('Files')) return
    e.preventDefault()
    dragging = false
    void add([...e.dataTransfer.files])
  }}
/>

<div class="stage">
<section class="booth" aria-label="What was heard">
  <p class={['line', { used: app.lineUsed }]}>
    {#if app.line.length}
      {#each app.line as word, i}
        <span class={{ hit: app.hits.includes(i) }}>{word}</span>{' '}
      {/each}
    {:else if app.mic === 'on'}
      <span class="hint">Say something.</span>
    {:else}
      <span class="hint">Start talking and the right sounds line up below.</span>
    {/if}
  </p>
  <div class="controls">
    <!-- On phones this bar sits at the bottom of the screen, under the thumb. -->
    <div class="dock">
      <MicButton />
      <button
        class="button stop"
        disabled={app.playing.size === 0}
        onmousedown={(e) => e.preventDefault()}
        onclick={() => app.stopAll()}
      >
        Stop sounds <kbd>Esc</kbd>
      </button>
    </div>
    <form
      class={{ listening: app.mic !== 'off' }}
      onsubmit={(e) => {
        e.preventDefault()
        app.tryLine(typed)
        typed = ''
      }}
    >
      <input class="field" bind:value={typed} aria-label="Type a line" placeholder="Or type a line and press Enter" enterkeyhint="go" autocomplete="off" />
    </form>
  </div>
  {#if app.micError}<p class="error" role="alert">{app.micError}</p>{/if}
  {#if !app.speechSupported}
    <p class="error">This browser can’t transcribe speech. Open Redban in Chrome or Safari to use the mic; typing still works here.</p>
  {/if}
</section>

<section class="suggestions" aria-labelledby="suggested">
  <div class="heading">
    <h2 id="suggested">Suggested</h2>
    <span class="keys-only"><kbd>Space</kbd> plays the yellow one</span>
  </div>
  <div class="suggested">
    {#each app.slots as id, i}
      <Pad
        clip={id ? app.byId.get(id) : undefined}
        hotkey={SLOT_KEYS[i]}
        state={padState(id)}
        reason={id && !app.lineUsed ? live.get(id)?.reason : ''}
      />
    {/each}
  </div>
</section>

<section class="pins" aria-labelledby="pinned">
  <h2 id="pinned">Pinned</h2>
  {#if app.pinned.length}
    <div class="pinned">
      {#each app.pinned as clip, i (clip.id)}
        <Pad {clip} hotkey={PIN_KEYS[i]} small />
      {/each}
    </div>
  {:else if app.ready}
    <p>Nothing pinned. Edit a sound below to keep it close at hand.</p>
  {/if}
</section>
</div>

<section aria-labelledby="all">
  <div class="heading">
    <h2 id="all">All sounds</h2>
    <input class="field search" type="search" bind:value={search} aria-label="Search sounds" placeholder="Search names and trigger words" />
    {#if app.missingStarters.length}
      <button class="button" onclick={() => app.restoreStarters()}>Restore starter sounds</button>
    {/if}
    <button class="button primary" onclick={() => picker.click()}>Add sounds</button>
    <input
      bind:this={picker}
      type="file"
      accept="audio/*"
      multiple
      hidden
      onchange={() => {
        void add([...(picker.files ?? [])])
        picker.value = ''
      }}
    />
  </div>
  <ul>
    {#each found as clip (clip.id)}
      <li class={{ playing: app.playing.has(clip.id) }}>
        <button class="play" onmousedown={(e) => e.preventDefault()} onclick={() => app.play(clip.id)}>
          <strong>{clip.name}</strong>
          <span>{clip.triggers.join(', ') || 'No trigger words yet'}</span>
        </button>
        <button class="button" aria-label="Edit {clip.name}" onclick={() => (editing = clip)}>Edit</button>
      </li>
    {/each}
  </ul>
  {#if app.ready && !found.length}
    <p>{search ? 'No sounds match that search.' : 'No sounds yet. Add some audio files to get started.'}</p>
  {/if}
</section>

<footer>
  <label>
    Volume
    <input
      type="range"
      min="0"
      max="1"
      step="0.01"
      value={app.settings.volume}
      oninput={(e) => app.setVolume(e.currentTarget.valueAsNumber)}
    />
  </label>
  <label title="Keeps suggesting while a sound plays. Without headphones, the mic would hear the sounds.">
    <input type="checkbox" checked={app.settings.headphones} onchange={(e) => app.setHeadphones(e.currentTarget.checked)} />
    I’m wearing headphones
  </label>
  <label title="Suggests sounds for lines that mean something similar, even when no trigger word was said. Runs on your device.">
    <input type="checkbox" checked={app.settings.smart} onchange={(e) => app.setSmart(e.currentTarget.checked)} />
    Match by meaning
    {#if app.smart.state === 'downloading'}
      <span class="status">(downloading once, {Math.round(app.smart.done * 100)}%)</span>
    {:else if app.smart.state === 'preparing'}
      <span class="status">(getting ready…)</span>
    {:else if app.smart.state === 'failed'}
      <span class="status">(couldn’t start here, using trigger words only)</span>
    {/if}
  </label>
  <label title="Remembers the line you said before each sound you play, on this device only. See them by editing a sound.">
    <input type="checkbox" checked={app.settings.learn} onchange={(e) => app.setLearn(e.currentTarget.checked)} />
    Learn from what I play
  </label>
  <EngineChoice />
</footer>

{#if dragging}<div class="drop">Drop to add sounds</div>{/if}
{#if editing}
  {#key editing.id}<ClipEditor clip={editing} onclose={() => (editing = null)} />{/key}
{/if}

<style>
  section {
    margin-bottom: 1.75rem;
  }

  h2 {
    margin-bottom: 0.6rem;
  }

  .booth {
    padding: clamp(1rem, 2.5vw, 1.5rem);
    border-radius: var(--radius);
    background: var(--booth);
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-content: end;
    gap: 0 0.28em;
    min-height: 2.4em;
    margin-bottom: 1rem;
    font-size: clamp(1.5rem, 3.6vw, 2.5rem);
    font-stretch: 88%;
    font-weight: 650;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  .line.used {
    opacity: 0.5;
  }

  .hit {
    color: var(--hot);
  }

  .hint {
    color: var(--label-dim);
    font-weight: 450;
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
  }

  .dock {
    display: contents;
  }

  .stop {
    order: 1;
  }

  form {
    flex: 1 1 16rem;
  }

  .booth .field {
    min-height: 2.75rem;
    border-color: #5d3029;
  }

  .booth .button {
    min-height: 2.75rem;
  }

  .button kbd {
    font-size: 0.8rem;
  }

  .error {
    margin-top: 0.9rem;
    color: var(--hot);
  }

  .heading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem 0.75rem;
    margin-bottom: 0.6rem;
  }

  .heading h2 {
    margin: 0 auto 0 0;
  }

  .search {
    flex: 0 1 18rem;
  }

  .suggested {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.75rem;
  }

  .pinned {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: 0.75rem;
  }

  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(21rem, 100%), 1fr));
    gap: 0 1.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
    border-bottom: 1px solid var(--field-line);
  }

  .play {
    display: grid;
    flex: 1;
    min-width: 0;
    padding: 0.6rem 0.25rem;
    border: 0;
    background: none;
    text-align: left;
  }

  .play:hover strong,
  .playing strong {
    color: var(--hot);
  }

  .play span {
    overflow: hidden;
    color: #f0cdbb;
    font-size: 0.9375rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem 1.75rem;
    font-size: 0.9375rem;
  }

  footer label {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }

  footer input {
    accent-color: var(--hot);
  }

  footer input[type='checkbox'] {
    width: 1.1rem;
    height: 1.1rem;
  }

  .status {
    color: #f0cdbb;
    font-variant-numeric: tabular-nums;
  }

  .drop {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    border: 6px solid var(--hot);
    background: rgb(23 7 7 / 0.85);
    font-size: 2rem;
    font-weight: 800;
    pointer-events: none;
  }

  @media (max-width: 40rem) {
    /* Everything needed mid-show fits one screen: the line, the suggestions, the pins, the dock. */
    .stage {
      --dock: calc(4.7rem + env(safe-area-inset-bottom));
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      min-height: calc(100svh - 4.3rem - var(--dock));
      margin-bottom: 1.75rem;
    }

    .stage section {
      margin: 0;
    }

    /* Still read out by screen readers. */
    .stage h2 {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    .stage .heading {
      margin: 0;
    }

    .booth {
      padding: 0.75rem 0.9rem;
    }

    /* Always two rows, dropping the oldest words, so the pads never move mid-sentence. */
    .line {
      height: 2.4em;
      margin: 0;
      overflow: hidden;
    }

    .booth form {
      flex-basis: 100%;
      margin-top: 0.6rem;
    }

    form.listening {
      display: none;
    }

    .dock {
      position: fixed;
      z-index: 1;
      inset: auto 0 0;
      display: flex;
      gap: 0.75rem;
      padding: 0.6rem 1rem calc(0.6rem + env(safe-area-inset-bottom));
      background: var(--booth);
    }

    .dock > :global(*) {
      flex: 1;
      min-height: 3rem;
    }

    .suggestions {
      display: flex;
      flex: 1;
      flex-direction: column;
    }

    /* Fills from the bottom row up, so the first suggestions are nearest the thumb. */
    .suggested {
      flex: 1;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-template-rows: repeat(3, minmax(5.2rem, 1fr));
      gap: 0.6rem;
    }

    .suggested > :global(:nth-child(-n + 4)) {
      order: 1;
    }

    .suggested > :global(:nth-child(-n + 2)) {
      order: 2;
    }

    .pinned {
      display: flex;
      gap: 0.6rem;
      margin-inline: -1rem;
      padding: 0 1rem 4px;
      overflow-x: auto;
      scrollbar-width: none;
    }

    .pinned > :global(*) {
      flex: none;
    }

    footer {
      padding-bottom: calc(4.25rem + env(safe-area-inset-bottom));
    }

    .search {
      flex: 1 1 100%;
      order: 1;
    }
  }
</style>
