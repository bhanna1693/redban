<script lang="ts">
  import { app } from '../lib/app.svelte'
</script>

{#if app.localAvailable}
  <label>
    <input
      type="checkbox"
      checked={app.settings.local}
      disabled={app.installing}
      onchange={async (e) => {
        const box = e.currentTarget
        await app.setLocal(box.checked)
        box.checked = app.settings.local
      }}
    />
    {app.installing ? 'Downloading the speech model…' : 'Transcribe on this computer'}
  </label>
{/if}
{#if !app.settings.local && app.speechSupported}
  <span>While listening, your browser may send audio to its maker’s servers to transcribe it.</span>
{/if}

<style>
  label {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }

  input {
    width: 1.1rem;
    height: 1.1rem;
    accent-color: var(--hot);
  }
</style>
