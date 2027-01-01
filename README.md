# flashcards

A local-first flashcard app that implements **real SM-2 spaced repetition** scheduling in the browser. Add decks and cards, review what is due, grade your recall, and let the algorithm pick the next review day.

**Live demo:** https://parth-3010.github.io/flashcards/

## Features

- SM-2 scheduling: first successful review → 1 day, second → 6 days, then `round(interval × ease)`
- Four grades with keyboard shortcuts: Again (1), Hard (2), Good (3), Easy (4); Space reveals the answer
- Ease factor updates with the SM-2 formula and never drops below 1.3
- Interval previews on every grade button so you know what each choice costs
- Lapses reset repetitions and bring the card back tomorrow
- Deck management: add/delete decks, add/delete cards, per-deck due counts and stats (due, new, mature, average ease)
- A starter deck so there is something to study immediately
- Everything persists in `localStorage`; no accounts, no network calls, no build step

## Run locally

Open `index.html` directly, or:

```bash
python -m http.server 8000
# visit http://localhost:8000
```

## Tests

```bash
node --test
```

The suite covers the ease-factor formula and clamping, the review interval ladder, lapse handling, grade mapping, card/deck validation, due-card ordering, statistics, day arithmetic, and state persistence/corruption handling.

## How SM-2 is implemented

- Each card stores `ease` (start 2.5), `interval` in days, `repetitions`, and `dueDay` (an integer day number derived from the local calendar date).
- On review with quality `q` (0–5):
  - `ease' = max(1.3, round2(ease + 0.1 − (5 − q) × (0.08 + (5 − q) × 0.02)))`
  - If `q < 3`: repetitions reset to 0, interval becomes 1 day.
  - Else: repetitions increase; interval is 1 day on the first success, 6 days on the second, then `round(interval × ease')`.

## Project layout

- `index.html`, `styles.css`, `app.js` — UI, keyboard shortcuts, localStorage glue
- `logic.js` — pure SM-2 scheduling, deck/card helpers, stats, state validation
- `logic.test.js` — Node test suite

## License

MIT — see [LICENSE](LICENSE).
