<script lang="ts">
  import { onMount } from 'svelte'
  import { app, PIN_KEYS, SLOT_KEYS } from '../lib/app.svelte'
  import Board from './Board.svelte'
  import SpeedTest from './SpeedTest.svelte'

  let view = $state<'board' | 'test'>('board')

  onMount(() => void app.start())

  function onkeydown(e: KeyboardEvent) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || view !== 'board') return
    const target = e.target as HTMLElement
    if (target.closest('input:not([type=checkbox]), textarea, select, dialog')) return
    // A button reached with Tab keeps its normal Space behavior.
    if (e.key === ' ' && target.closest('button, input, a')) return

    const key = e.key.toUpperCase()
    if (SLOT_KEYS.includes(key)) app.play(app.slots[SLOT_KEYS.indexOf(key)])
    else if (PIN_KEYS.includes(key)) app.play(app.pinned[PIN_KEYS.indexOf(key)]?.id)
    else if (key === ' ') app.playBest()
    else if (key === 'ESCAPE') app.stopAll()
    else if (key === 'M') app.toggleMic()
    else return
    e.preventDefault()
  }
</script>

<svelte:window {onkeydown} />

<header>
  <h1>Redban</h1>
  <nav aria-label="Views">
    <button aria-current={view === 'board' ? 'page' : undefined} onclick={() => (view = 'board')}>Board</button>
    <button aria-current={view === 'test' ? 'page' : undefined} onclick={() => (view = 'test')}>Speed test</button>
  </nav>
</header>

<main>
  {#if app.notice}
    <p class="notice" role="status">
      <span>{app.notice}</span>
      <button class="button" onclick={() => (app.notice = '')}>Dismiss</button>
    </p>
  {/if}
  {#if view === 'board'}<Board />{:else}<SpeedTest />{/if}
</main>

<style>
  header,
  main {
    max-width: 76rem;
    margin: 0 auto;
    padding: 0 clamp(1rem, 3vw, 2rem);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding-block: 0.9rem;
  }

  h1 {
    font-size: 1.75rem;
    font-stretch: 125%;
    font-weight: 900;
    line-height: 1;
  }

  nav {
    display: flex;
    gap: 0.25rem;
  }

  nav button {
    min-height: 2.5rem;
    padding: 0 0.75rem;
    border: 0;
    border-bottom: 3px solid transparent;
    background: none;
    font-weight: 600;
    white-space: nowrap;
  }

  nav button:hover {
    border-color: var(--field-line);
  }

  nav button[aria-current] {
    border-color: var(--hot);
  }

  main {
    padding-bottom: 3rem;
  }

  @media (max-width: 24rem) {
    h1 {
      font-size: 1.4rem;
    }

    nav button {
      padding: 0 0.5rem;
    }
  }

  .notice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1rem;
    padding: 0.6rem 0.75rem;
    border-radius: var(--radius);
    background: var(--field-deep);
  }
</style>
