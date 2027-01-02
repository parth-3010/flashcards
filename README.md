# Flashcards

A local-first flashcard app with **real SM-2 spaced repetition** scheduling, built as a polished React app. Add decks and cards, review what is due, grade your recall, and let the algorithm pick the next review day. Everything stays in your browser — no accounts, no network calls.

**Live demo:** https://parth-3010.github.io/flashcards/

## Features

- SM-2 scheduling: first successful review → 1 day, second → 6 days, then `round(interval × ease)`
- Four grades with keyboard shortcuts: Again (1), Hard (2), Good (3), Easy (4); Space or Enter reveals the answer
- Ease factor updates with the SM-2 formula and never drops below 1.3
- Interval previews on every grade button so you know what each choice costs
- Lapses reset repetitions and bring the card back tomorrow
- Deck management: add/delete decks, add/delete cards, per-deck due counts and live stats (due, new, mature, total, average ease, maturity progress)
- A starter deck so there is something to study immediately
- Light/dark theme toggle that follows your system preference until you choose, persisted in `localStorage` (`theme`)
- Responsive, keyboard-accessible shadcn/ui interface with lucide-react icons
- Everything persists in `localStorage` under the `flashcards:v1` key

## Tech stack

- **React 19** + **Vite 6**
- **Tailwind CSS v4** via `@tailwindcss/vite`
- **shadcn/ui** component sources in `src/components/ui/` (new-york style, Tailwind v4 tokens)
- **Radix UI** primitives (`react-slot`, `react-tabs`, `react-separator`, `react-progress`)
- **lucide-react** icons
- Fonts: system stacks only (no external requests)

## Project layout

- `src/` — React UI (`App.jsx`, shadcn components, theme toggle)
- `logic.js` — pure SM-2 scheduling, deck/card helpers, stats, state validation (shared by browser and Node)
- `logic.test.js` — Node test suite (`node --test`)
- `scripts/sync-public.mjs` — copies root `logic.js` into `public/` before dev/build
- `public/` — static assets (`favicon.svg`, `.nojekyll`); `public/logic.js` is generated and gitignored
- `.github/workflows/ci.yml` — CI: install, test, build

## Development

Requires Node 22+.

```sh
npm install
npm run dev      # syncs logic.js into public/ and starts Vite
npm test         # node --test (17 tests)
npm run build    # syncs logic.js and builds the production bundle to dist/
npm run preview  # preview the production build
```

`logic.js` stays at the repo root as the single source of truth for the scheduling algorithm and is loaded in the browser as a classic script (`window.FlashcardsLogic`) before the React module. `npm run sync` copies it to `public/logic.js`; `predev` and `prebuild` run it automatically.

## How SM-2 is implemented

- Each card stores `ease` (start 2.5), `interval` in days, `repetitions`, and `dueDay` (an integer day number derived from the local calendar date).
- On review with quality `q` (0–5):
  - `ease' = max(1.3, round2(ease + 0.1 − (5 − q) × (0.08 + (5 − q) × 0.02)))`
  - If `q < 3`: repetitions reset to 0, interval becomes 1 day.
  - Else: repetitions increase; interval is 1 day on the first success, 6 days on the second, then `round(interval × ease')`.

## Deployment

GitHub Pages deploys the built `dist/` output automatically via `.github/workflows/deploy.yml` (Pages source: GitHub Actions). Vite's `base` is `/flashcards/` because this is a project site. Pushing to `main` runs tests, builds, and publishes the site.

`public/.nojekyll` and the synced `public/logic.js` are copied into `dist/` so GitHub Pages serves the app and its logic file untouched. CI (`.github/workflows/ci.yml`) runs `npm ci`, `npm test`, and `npm run build` on every push and pull request.

## License

MIT © 2027 Parth — see [LICENSE](LICENSE).
