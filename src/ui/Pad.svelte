<script lang="ts">
  import { app } from '../lib/app.svelte'
  import type { Clip } from '../lib/types'

  interface Props {
    clip: Clip | undefined
    hotkey: string
    /** `best` and `live` answer the current line; `old` is left from an earlier one. */
    state?: 'best' | 'live' | 'old' | 'plain'
    reason?: string
    small?: boolean
  }
  let { clip, hotkey, state = 'plain', reason = '', small = false }: Props = $props()

  const duration = $derived(clip && app.playing.get(clip.id))
</script>

{#if clip}
  <!-- Mouse clicks don't take focus, so Space keeps meaning "play the top pick". -->
  <button
    class={['pad', state, { small }]}
    onmousedown={(e) => e.preventDefault()}
    onclick={() => app.play(clip.id)}
  >
    {#if duration}
      <span class="progress" style:animation-duration="{duration}s"></span>
    {/if}
    <span class="top">
      <kbd>{hotkey}</kbd>
      {#if reason}<span class="reason">“{reason}”</span>{/if}
    </span>
    <span class="name">{clip.name}</span>
  </button>
{:else}
  <div class={['pad', 'empty', { small }]}><kbd>{hotkey}</kbd></div>
{/if}

<style>
  .pad {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: stretch;
    gap: 0.5rem;
    min-width: 0;
    min-height: 8rem;
    padding: 0.75rem;
    overflow: hidden;
    border: 0;
    border-radius: var(--radius);
    background: var(--label);
    color: var(--ink);
    text-align: left;
    box-shadow: 0 4px 0 var(--field-deep);
    user-select: none;
    -webkit-touch-callout: none;
    transition: background-color 120ms, color 120ms;
  }

  button.pad:active {
    transform: translateY(3px);
    box-shadow: 0 1px 0 var(--field-deep);
  }

  .best {
    background: var(--hot);
  }

  .old {
    background: var(--field-deep);
    color: var(--label);
    box-shadow: inset 0 0 0 1.5px var(--field-line);
  }

  .empty {
    border: 1.5px dashed var(--field-line);
    background: none;
    box-shadow: none;
  }

  .empty kbd {
    align-self: start;
    background: var(--field-deep);
    color: var(--label-dim);
  }

  .top {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
  }

  .reason {
    overflow: hidden;
    font-size: 0.9375rem;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .name {
    position: relative;
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    font-size: clamp(1.4rem, 2.6vw, 2.1rem);
    font-stretch: 78%;
    font-weight: 850;
    line-height: 1.02;
    /* Room for descenders, which the line clamp would cut off. */
    padding-bottom: 0.15em;
    margin-bottom: -0.1em;
    overflow-wrap: anywhere;
  }

  .small {
    min-height: 4.75rem;
    padding: 0.5rem 0.6rem;
  }

  .small .name {
    font-size: 1.125rem;
    font-weight: 750;
  }

  @media (max-width: 40rem) {
    .pad:not(.small) {
      gap: 0.25rem;
      min-height: 0;
      padding: 0.5rem 0.7rem;
    }

    .pad:not(.small) .name {
      font-size: clamp(1.25rem, 5.8vw, 1.5rem);
    }

    .small {
      justify-content: center;
      min-height: 3rem;
      padding: 0.4rem 0.9rem;
    }

    .small .name {
      white-space: nowrap;
    }
  }

  @media (hover: none) and (pointer: coarse) {
    .small .top {
      display: none;
    }
  }

  .progress {
    position: absolute;
    inset: 0;
    background: color-mix(in srgb, currentColor 18%, transparent);
    transform-origin: left;
    animation: fill linear forwards;
  }

  @keyframes fill {
    from {
      transform: scaleX(0);
    }
  }
</style>
