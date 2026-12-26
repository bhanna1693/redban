# Redban

A soundboard that listens to you talk and lines up the right sound for what you just said.
You stay in charge of the timing: it suggests, you press the key.

It is a static web app. Sounds and settings are stored in your browser, and there is no server.
It works best in desktop Chrome, and also in Safari on iPhone. Firefox can't transcribe speech.

On a phone, the suggestions, pinned sounds and mic button all fit on one screen, and the screen stays
on while it's listening. Open it in the browser rather than from a Home Screen icon, where iPhones may
not allow speech recognition.

## Keys

| Key | Does |
|---|---|
| `1`–`6` | Play a suggested sound |
| `Space` | Play the top suggestion (the yellow one) |
| `Q`–`P` | Play a pinned sound |
| `Esc` | Stop all sounds |
| `M` | Start or stop listening |

Drop audio files anywhere on the page to add them, then give each one trigger words. Only add
sounds you have the right to use. The starter sounds are generated in code (`src/lib/synth.ts`).

## How it picks

- **Trigger words** bring a sound up the moment they're said.
- **Meaning:** a small language model compares what you said with each sound's example lines, so "they
  put me in handcuffs" finds the siren without anyone saying "police". The first visit downloads about
  22 MB for this; after that it's stored on your device. Until then, trigger words do the work.
- **Your habits:** when you play a sound within a few seconds of a line, that line becomes one of its
  examples. Edit a sound to see what it has learned or make it forget. There's a switch for this under
  the sound list.

## Privacy

Matching and learning happen on your device, and learned lines are stored only in your browser.

By default the browser may send microphone audio to its maker to transcribe it (Google for Chrome,
Apple for Safari). Where Chrome offers it, tick
“Transcribe on this computer” to keep audio on your machine.

## Develop

```sh
npm install
npm run dev      # http://localhost:5173
npm test
npm run check    # types
npm run build
```

Where things are:

- `src/lib/matcher.ts` matches trigger words and ranks the suggestions
- `src/lib/meaning.ts` matches by meaning; `embedder.ts`, `embed.worker.ts` and `model.ts` run the model
- `src/model` holds the model (see its README for where it comes from)
- `src/test/data/jokes.json` is what the matching is scored on; `VERBOSE=1 npm test` lists the misses
- `src/lib/transcript.ts` tracks which words are new
- `src/lib/speech.ts` wraps the browser's speech recognition
- `src/lib/lag.ts` does the timing for the speed test
- `src/lib/app.svelte.ts` ties them together; `src/ui` draws it

## Deploy

Pushing to `main` publishes to GitHub Pages. Set it up once under **Settings → Pages → Source:
GitHub Actions**. On GitHub's free plan the repository has to be public.
