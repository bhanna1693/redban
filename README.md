# Redban

A soundboard that listens to you talk and lines up the right sound for what you just said.
You stay in charge of the timing: it suggests, you press the key.

It is a static web app. Sounds and settings are stored in your browser, and there is no server.
Use **desktop Chrome**; other browsers have patchy speech recognition.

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

## Privacy

By default Chrome sends microphone audio to Google to transcribe it. Where Chrome offers it, tick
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

- `src/lib/matcher.ts` picks sounds for the last few words
- `src/lib/transcript.ts` tracks which words are new
- `src/lib/speech.ts` wraps the browser's speech recognition
- `src/lib/lag.ts` does the timing for the speed test
- `src/lib/app.svelte.ts` ties them together; `src/ui` draws it

## Deploy

Pushing to `main` publishes to GitHub Pages. Set it up once under **Settings → Pages → Source:
GitHub Actions**. On GitHub's free plan the repository has to be public.
