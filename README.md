![God Mode demo showing a poisoned well, rumours spreading between villagers, and a timeline fork where only World B receives an antidote](docs/demo.gif)

# God Mode

Twenty villagers. One poisoned well. Two possible futures.

**[Play God Mode in your browser](https://flame7-7.github.io/god-mode/)** · No installation, sign-in or API key needed.

The live demo uses the mock provider. Each tab runs its own village, and your events stay in that tab. Refresh to start over. Run the local version below for SQLite saves or real model providers.

## Quickstart

Use Node.js 22.18+ or Node 24 with npm. From the repository root run

```sh
npm run quickstart
```

Open [Bramblewick](http://127.0.0.1:4173). The first launch installs locked packages and creates a local SQLite database. The seeded mock runs without an API key. Stop the server with Ctrl+C. The server binds to loopback. All tabs share one simulation, which stops advancing when no clients are connected.

## A 20-second experiment

1. Enter **The well is poisoned** and press Enter. Nearby witnesses gain coloured outlines. Watch the dotted lines when a claim passes between neighbours.
2. Open **Rumours** or click the coloured count above the map. Expand a story to trace its sources and changed wording. Choose a villager to see their reasoning, memories, trust and beliefs.
3. Select **Fork timeline**. Both worlds pause. B is selected. Enter **A healer arrives with an antidote** and press Play.
4. Compare water safety, illness and belief counts. Gold marks villagers whose states differ. Click one to inspect their counterpart's reasoning. **Keep A** or **Keep B** returns to one timeline.

For an earlier fork drag the slider before selecting Fork. The slider sets the fork point. A replays recorded decisions until its old present, so only B accepts edits during catch-up. Keeping A jumps to its saved present. Reset starts a fresh village and leaves prior history in SQLite.

## How it works

- The pure TypeScript engine in `packages/engine` plans conversational and major-event requests. The server supplies validated decisions, then the engine advances the world without network calls. Each tick is one village minute. Normal playback targets four ticks per second. Model latency can slow the clock.
- Hunger, thirst, travel, work, sleep and illness follow rules. Confidence changes with trust, skepticism and what a speaker reports. A villager can carry a claim without believing it. A confidence of at least 50% counts as belief. The outline shows the most recently acquired qualifying claim.
- A deterministic keyword interpreter recognizes named locations and some physical events. Try a fire at the market, a drought, a feast, a plague, a storm or a prophet arriving at the shrine. A distant incident with no nearby witnesses goes to the nearest villager. Unknown events become stories. Arbitrary prose does not create new game mechanics.
- The React interface uses PixiJS to display procedurally drawn pixel art. A 2D canvas fallback works without WebGL. The Node server hosts Vite and streams state over WebSockets.
- SQLite records responses, resolved decisions including fallbacks, interventions, state hashes and snapshots every 25 ticks and at forks. A fork inherits memories and the seeded random state. Replays need no inference. A fresh, uncached real-model run may differ. Keep the same engine version for saved timelines.
- The database grows during play and can contain private event text and model outputs. With the server stopped, back up the database before changing engine versions. Set `DB_PATH` to a new SQLite filename for a separate game. Use `:memory:` for a temporary game.

## Providers

Copy `.env.example` to `.env`, edit it and restart. Credentials stay on the server. A configured provider receives villager context, recent memories, beliefs and event text. Use a trusted endpoint.

| Setting | Mock | Ollama | OpenAI-compatible |
| --- | --- | --- | --- |
| LLM_PROVIDER | mock | ollama | openai-compatible |
| LLM_BASE_URL | unused | http://127.0.0.1:11434 | https://api.openai.com/v1 |
| LLM_MODEL | unused | llama3.2 | gpt-4o-mini |
| LLM_API_KEY | unused | optional | as required |

Ollama needs a running server with the chosen model installed. For other endpoints supply a base URL ending before `/chat/completions`. The model must support chat with JSON output. The default timeout is 8000 ms per call. HTTP failures, invalid responses and budget overflows use deterministic rules.

`WORLD_SEED` defaults to 42. `MAX_LLM_CALLS_PER_TICK` accepts 0–4 and is shared across both worlds. World A resolves first. The footer reports the latest tick's fresh calls and cumulative session totals. Token counts use provider usage when available and estimates otherwise. Real endpoints can incur charges while the simulation runs.

## Development

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local server with installed dependencies |
| `npm run demo` | Run the terminal mock simulation |
| `npm test` | Run deterministic engine, spread, history and local HTTP provider tests |
| `npm run browser` | Exercise the UI on a temporary database with Chrome on Windows or Playwright Chromium |
| `npm run typecheck` | Check TypeScript |
| `npm run build` | Compile the frontend into dist. The simulation still needs the Node server. |
| `npm run build:demo` | Build the standalone mock demo in `dist/demo` for static hosting |
| `npm run browser -- --demo` | Test the standalone build after running `npm run build:demo` |

Browser tests use port 4197 and write ignored local screenshots. If Chrome is absent, run `npx playwright install chromium` once.

The code and original village art are MIT licensed. Bundled fonts and dependencies retain their respective licences.
