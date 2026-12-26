<script lang="ts">
  import { app } from '../lib/app.svelte'
</script>

<button
  class="mic {app.mic}"
  aria-pressed={app.mic !== 'off'}
  disabled={!app.speechSupported}
  onmousedown={(e) => e.preventDefault()}
  onclick={() => app.toggleMic()}
>
  <span class="lamp"></span>
  {app.mic === 'off' ? 'Start listening' : app.mic === 'starting' ? 'Starting…' : 'Listening'}
  <kbd>M</kbd>
</button>

<style>
  .mic {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
    min-height: 2.75rem;
    padding: 0 0.75rem 0 1rem;
    border: 0;
    border-radius: var(--radius);
    background: var(--label);
    color: var(--ink);
    font-weight: 700;
    white-space: nowrap;
  }

  .mic:hover:not(:disabled) {
    background: #fff;
  }

  .lamp {
    width: 0.75rem;
    height: 0.75rem;
    border: 2px solid currentColor;
    border-radius: 50%;
  }

  .on .lamp {
    border-color: #d3170f;
    background: #d3170f;
  }
</style>
