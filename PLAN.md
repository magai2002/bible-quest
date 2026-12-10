# Plan and data schema

## Architecture
- Source lives in `data/`, `src/` and `scripts/`. `scripts/build.py` runs the validator, then inlines CSS, JS, data and the map into `dist/index.html`.
- The page sets a strict Content-Security-Policy (`default-src 'none'`), so it can't make network requests.
- Vanilla JS in a single `BQ` namespace. The modules are concatenated in this order: core, store, data, the six modes, session, screens, main.
- Every mode has the same interface: `BQ.modes.X(root, opts, done)`, where `done` receives `{score, max, items:[{id, ok}]}`. The session runner chains rounds for free play, Daily Review, lessons and trials, and records every item result for spaced repetition.

## Item ids (spaced repetition)
`book:<id>` · `lq:<quiz>:<answer-slug>` · `person:<id>` · `place:<id>` · `event:<id>` · `tree:<tree>:<node>` · `quote:<id>`

Leitner boxes 1–5 with 1/2/4/8/16-day intervals. A wrong answer sends the item back to box 1. "Mastered" means box 3 or higher.

## Schema
```
eras:        {id, order, slug, title, subtitle, range, dates, dateNote?, books:[bookId], summary, keyMoments:[{text, ref}]}
books:       {id, code (WEB), abbr, name, aliases[], testament, category, order, era, eras?[], note?}
people:      {id, name, aliases[], era:[n], bio, ref, clues:[{text, ref}] x5 hardest first}
places:      {id, name, aliases[], lat, lon, era:[n], kind, tol? (km), path?:[[lat,lon]], note, ref, caveat?}
events:      {id, title, era, seq (global order), approxDate?, dateNote?, loose?, ref}
journeys:    {id, title, era, stops:[placeId], ref, note, uncertain?}
trees:       {id, title, era, ref, note?, nodes:[{id, name, aliases?, personId?, parent?, spouseOf?, mother?, ref, bio}]}
quotes:      {id, ref, speaker|null, era, context, excerpt?, text (filled from WEB), book (filled)}
listQuizzes: {id, title, ordered, timeLimitSec, era:[n]|null, bookFilter?|items:[{answer, aliases[], ref, group?}],
              showGroups?, note?, hints?:{typed: message}, sharedAliases?[], warmup?}
bridge:      {title, dates, label, paragraphs[]}
map:         {proj, land, lakes, rivers, borders}   (pre-projected SVG paths)
```

## Milestones (all delivered)
1. Skeleton, theme, storage, home, schema and validator; Name-them-all with all 66 books.
2. Timeline mode and content for eras 1–3.
3. Map mode with the embedded map and journeys.
4. Family trees, Who am I, Who said it / Which book, and the WEB extraction script.
5. Story mode, Era Trials, spaced repetition and stats.
6. Content for eras 4–12, polish and the final test pass.
