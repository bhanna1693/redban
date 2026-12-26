<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { app, PIN_KEYS } from '../lib/app.svelte'
  import type { Clip } from '../lib/types'

  let { clip, onclose }: { clip: Clip; onclose: () => void } = $props()

  // The form edits a copy; nothing changes until Save.
  const original = untrack(() => clip)
  let name = $state(original.name)
  let triggers = $state(original.triggers.join('\n'))
  let examples = $state(original.examples.join('\n'))
  let learned = $state.raw(original.learned)
  let volume = $state(original.volume)
  let pinned = $state(original.pinned)
  let confirming = $state(false)
  let dialog: HTMLDialogElement

  const pinsFull = $derived(!original.pinned && app.pinned.length >= PIN_KEYS.length)

  onMount(() => {
    dialog.showModal()
    return () => app.stopAll()
  })

  const lines = (text: string, separator: RegExp) => [
    ...new Set(text.split(separator).map((t) => t.trim()).filter(Boolean)),
  ]

  function save(e: SubmitEvent) {
    e.preventDefault()
    void app.update({
      ...original,
      name: name.trim() || original.name,
      triggers: lines(triggers, /[\n,]/),
      examples: lines(examples, /\n/),
      learned,
      volume,
      pinned,
    })
    dialog.close()
  }
</script>

<dialog bind:this={dialog} {onclose} aria-labelledby="edit-title">
  <form onsubmit={save}>
    <h2 id="edit-title">Edit sound</h2>
    <label>
      Name
      <input class="field" bind:value={name} maxlength="60" required />
    </label>
    <label>
      Trigger words
      <textarea class="field" bind:value={triggers} rows="4" aria-describedby="trigger-help"></textarea>
    </label>
    <p id="trigger-help">One word or short phrase per line. Hearing any of them suggests this sound.</p>
    <label>
      Lines it answers
      <textarea class="field" bind:value={examples} rows="4" aria-describedby="example-help"></textarea>
    </label>
    <p id="example-help">Things someone might say right before this sound, one per line. Similar lines suggest it too.</p>
    {#if learned.length}
      <fieldset>
        <legend>Learned from your plays</legend>
        <ul>
          {#each learned.toReversed() as line (line)}
            <li>
              <span>{line}</span>
              <button type="button" class="button" aria-label="Forget “{line}”" onclick={() => (learned = learned.filter((l) => l !== line))}>
                Forget
              </button>
            </li>
          {/each}
        </ul>
      </fieldset>
    {/if}
    <label class="row">
      Volume
      <input type="range" min="0" max="1.5" step="0.05" bind:value={volume} />
      <button type="button" class="button" onclick={() => app.preview(original.id, volume)}>Preview</button>
    </label>
    <label class="row">
      <input type="checkbox" bind:checked={pinned} disabled={pinsFull} />
      {pinsFull ? 'Pinned row is full (10 sounds)' : 'Pin to the board'}
    </label>
    <div class="actions">
      <button
        type="button"
        class="button"
        onclick={() => {
          if (!confirming) return (confirming = true)
          void app.remove(original.id)
          dialog.close()
        }}
      >
        {confirming ? 'Delete for good?' : 'Delete'}
      </button>
      <button type="button" class="button push" onclick={() => dialog.close()}>Cancel</button>
      <button class="button primary">Save</button>
    </div>
  </form>
</dialog>

<style>
  dialog {
    width: min(30rem, calc(100vw - 2rem));
    padding: 1.5rem;
    border: 0;
    border-radius: 12px;
    background: var(--field);
    color: inherit;
  }

  dialog::backdrop {
    background: rgb(23 7 7 / 0.75);
  }

  form {
    display: grid;
    gap: 1rem;
  }

  label {
    display: grid;
    gap: 0.3rem;
    font-weight: 600;
  }

  textarea {
    resize: vertical;
    font-weight: 400;
  }

  p {
    margin-top: -0.6rem;
    font-size: 0.9375rem;
  }

  fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    padding: 0;
    font-weight: 600;
  }

  ul {
    max-height: 11rem;
    margin: 0.3rem 0 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.3rem 0;
    border-top: 1px solid var(--field-line);
  }

  li .button {
    min-height: 2.25rem;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .row input {
    accent-color: var(--hot);
  }

  .row input[type='range'] {
    flex: 1;
    min-width: 0;
  }

  .row input[type='checkbox'] {
    width: 1.1rem;
    height: 1.1rem;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  .push {
    margin-left: auto;
  }
</style>
