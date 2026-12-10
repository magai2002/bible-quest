# Bible Quest

A Sporcle-style web game for learning the Bible's **storyline, people, places and facts** era by era. It runs as one self-contained, offline HTML file: **`dist/index.html`**. Open it in any modern browser; no server, no network.

- **Canon:** Protestant, 66 books. **Text:** World English Bible (public domain). Every quote is pulled from the WEB source by reference, never typed by hand.
- **12 eras**, from Creation to Revelation, plus a background card for the 400 years between the Testaments.
- **Six modes**, each playable for one era or across all eras:
  - Name-them-all (typed, timed, forgiving spelling)
  - Map (find it / name it / trace the journey)
  - Timeline (drag to sort / before or after?)
  - Family trees
  - Who am I?
  - Who said it / Which book
- **Story mode**: read the era → 4 lessons → Era Trial (80% to pass, 1–3 stars).
- **Daily Review**: Leitner spaced repetition, with 5 boxes at 1/2/4/8/16-day intervals.
- **Stats**: mastery per era and mode, best times, streak, and weak items.
- **Light/dark theme**, mobile-first (pointer-event drag, pinch-zoom map), keyboard friendly.
- Progress is saved in `localStorage` (`bibleQuest.v1`), with JSON **export/import** in Settings.

## Layout

```
data/            content (JSON): eras, books, people, places, events, journeys, trees, quotes, listQuizzes, bridge, map
src/             index.html template, styles.css, js/*.js (vanilla, no dependencies)
scripts/
  fetch_sources.sh   download the WEB text (and, with --map, Natural Earth)
  bible.py           WEB loader + reference parser
  extract_web.py     fill quote text from WEB by reference
  validate.py        data validation (ids, refs, links, minimums, quote text, alias collisions)
  make_map.py        build data/map.json from Natural Earth
  build.py           validate, then inline everything into dist/index.html
tests/test_smoke.py  Playwright tests at 390×844 (touch) and 1280×800
vendor/web/          WEB text (public domain), used by the scripts only
dist/index.html      the game
```

## Build and test

```sh
uv venv .venv && uv pip install playwright shapely pytest   # shapely is only for make_map.py
.venv/bin/python -m playwright install chromium
scripts/fetch_sources.sh            # WEB text (already in vendor/ if you cloned the repo)
.venv/bin/python scripts/extract_web.py
.venv/bin/python scripts/build.py   # fails if validation fails
.venv/bin/pytest -q tests
```

## Content

`data/*.json` is the source of truth; the schema is documented in `PLAN.md`. Every fact carries a scripture reference, which is shown after each answer. Contested dates, locations and identifications are labelled ("c.", "traditional") with a note. Open content questions are in `TODO-content.md`.

## Credits

Scripture: World English Bible (public domain), via eBible.org. Map: Natural Earth (public domain).
