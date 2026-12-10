#!/usr/bin/env python3
"""Validate all game data. Exit code 1 on any error (the build depends on this).

Checks
  * ids are unique (per collection; tree node ids per tree)
  * every `ref` parses and exists in the WEB text (book/chapter/verse in range)
  * every referenced id resolves (eras, books, places, people, tree parents...)
  * each era meets its content minimums
  * quote text matches the WEB source exactly (via extract_web rules)
  * no alias collides with a different answer in the same quiz
  * events: seq is unique and consistent with era order
"""
import json, os, re, sys, unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bible  # noqa: E402
import extract_web  # noqa: E402

ROOT = bible.ROOT
D = os.path.join(ROOT, "data")
errors, warnings = [], []


def err(msg):
    errors.append(msg)


def load(name):
    with open(os.path.join(D, name), encoding="utf-8") as f:
        return json.load(f)


# --- answer normalisation: keep identical to src/js/core.js `norm` ----------
NUM = {"first": "1", "1st": "1", "i": "1", "second": "2", "2nd": "2", "ii": "2",
       "third": "3", "3rd": "3", "iii": "3"}


def norm(s):
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"[’‘'`]", "", s).replace("&", " and ")
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    toks = [NUM.get(t, t) for t in s.split()]
    if len(toks) > 1 and toks[0] == "the":
        toks = toks[1:]
    return " ".join(toks)


def check_ref(ref, where):
    try:
        bible.parse(ref)
    except Exception as e:  # noqa: BLE001
        err("%s: bad ref %r (%s)" % (where, ref, e))


def unique(items, label, key="id"):
    seen = set()
    for it in items:
        k = it.get(key)
        if k is None:
            err("%s: item without %s: %r" % (label, key, it)[:200])
        elif k in seen:
            err("%s: duplicate id %r" % (label, k))
        seen.add(k)
    return seen


def words(s):
    return len(re.findall(r"\S+", s))


def main():
    books = load("books.json")
    eras = load("eras.json")
    people = load("people.json")
    places = load("places.json")
    events = load("events.json")
    journeys = load("journeys.json")
    trees = load("trees.json")
    quotes = load("quotes.json")
    quizzes = load("listQuizzes.json")
    bridge = load("bridge.json")
    if not os.path.exists(os.path.join(D, "map.json")):
        err("data/map.json missing: run scripts/make_map.py")

    book_ids = unique(books, "books")
    era_ids = unique(eras, "eras")
    person_ids = unique(people, "people")
    place_ids = unique(places, "places")
    unique(events, "events")
    unique(journeys, "journeys")
    unique(trees, "trees")
    unique(quotes, "quotes")
    unique(quizzes, "listQuizzes")

    if sorted(era_ids) != list(range(1, 13)):
        err("eras must be exactly 1..12")
    if len(books) != 66 or sorted(b["order"] for b in books) != list(range(1, 67)):
        err("books must be the 66 books with order 1..66")
    for b in books:
        if b["era"] not in era_ids:
            err("book %s: unknown era %r" % (b["id"], b["era"]))
        for e in b.get("eras", []):
            if e not in era_ids:
                err("book %s: unknown era %r" % (b["id"], e))
        if b["code"] not in bible.web():
            err("book %s: code %s not in WEB" % (b["id"], b["code"]))

    def check_eras(lst, where):
        if lst is None:
            return
        for e in lst:
            if e not in era_ids:
                err("%s: unknown era %r" % (where, e))

    # eras
    for e in eras:
        w = "era %s" % e["id"]
        n = words(e["summary"])
        if not 150 <= n <= 250:
            err("%s: summary is %d words (want 150-250)" % (w, n))
        if not 5 <= len(e["keyMoments"]) <= 10:
            err("%s: %d key moments (want 5-10)" % (w, len(e["keyMoments"])))
        for k in e["keyMoments"]:
            check_ref(k["ref"], w + " key moment")
        for b in e["books"]:
            if b not in book_ids:
                err("%s: unknown book %r" % (w, b))
    for b in books:
        if b["id"] not in {x for e in eras for x in e["books"]}:
            err("book %s is not listed in any era" % b["id"])

    # people
    for p in people:
        w = "person %s" % p["id"]
        check_ref(p["ref"], w)
        check_eras(p["era"], w)
        cl = p.get("clues", [])
        if cl and len(cl) != 5:
            err("%s: needs exactly 5 clues, has %d" % (w, len(cl)))
        for c in cl:
            check_ref(c["ref"], w + " clue")
            # clue must not contain the main answer (aliases that appear in a
            # revealed clue are not accepted by the game, so they may appear)
            for name in [p["name"]]:
                if len(name) > 3 and re.search(r"\b%s\b" % re.escape(name), c["text"], re.I):
                    err("%s: clue gives away the answer %r: %s" % (w, name, c["text"]))

    # places
    for p in places:
        w = "place %s" % p["id"]
        check_ref(p["ref"], w)
        check_eras(p["era"], w)
        if not (5 < p["lon"] < 55 and 20 < p["lat"] < 46):
            err("%s: coordinates outside map" % w)

    # events
    seqs = set()
    for ev in events:
        w = "event %s" % ev["id"]
        check_ref(ev["ref"], w)
        if ev["era"] not in era_ids:
            err("%s: unknown era" % w)
        if ev["seq"] in seqs:
            err("%s: duplicate seq %d" % (w, ev["seq"]))
        seqs.add(ev["seq"])
    by_seq = sorted(events, key=lambda x: x["seq"])
    for a, b in zip(by_seq, by_seq[1:]):
        if b["era"] < a["era"]:
            err("events: seq order puts era %d (%s) after era %d (%s)" % (b["era"], b["id"], a["era"], a["id"]))

    # journeys
    for j in journeys:
        w = "journey %s" % j["id"]
        check_ref(j["ref"], w)
        for s in j["stops"]:
            if s not in place_ids:
                err("%s: unknown place %r" % (w, s))
        if len(j["stops"]) < 3:
            err("%s: too few stops" % w)

    # trees
    for t in trees:
        w = "tree %s" % t["id"]
        check_ref(t["ref"], w)
        ids = unique(t["nodes"], w + " nodes")
        for n in t["nodes"]:
            ww = "%s node %s" % (w, n["id"])
            check_ref(n["ref"], ww)
            for k in ("parent", "spouseOf", "mother"):
                if n.get(k) and n[k] not in ids:
                    err("%s: %s %r not in tree" % (ww, k, n[k]))
            if n.get("personId") and n["personId"] not in person_ids:
                err("%s: unknown personId %r" % (ww, n["personId"]))
            if not n.get("bio"):
                err("%s: missing bio" % ww)
        if not any(not n.get("parent") and not n.get("spouseOf") for n in t["nodes"]):
            err("%s: no root node" % w)

    # quotes
    for q in quotes:
        w = "quote %s" % q["id"]
        check_ref(q["ref"], w)
        if q["era"] not in era_ids:
            err("%s: unknown era" % w)
        try:
            expect = extract_web.extract(q)
        except Exception as e:  # noqa: BLE001
            err("%s: %s" % (w, e))
            continue
        if q.get("text") != expect:
            err("%s: text does not match WEB source (run scripts/extract_web.py)" % w)
        if q.get("text") and q["text"] not in bible.text_of(q["ref"]):
            err("%s: text is not verbatim WEB" % w)
        if q.get("book") not in book_ids:
            err("%s: book not set" % w)
        if not q.get("context"):
            err("%s: missing context" % w)

    # list quizzes
    for z in quizzes:
        w = "quiz %s" % z["id"]
        check_eras(z.get("era"), w)
        if z.get("timeLimitSec", 0) <= 0:
            err("%s: bad timeLimitSec" % w)
        if "bookFilter" in z:
            f = z["bookFilter"]
            items = [b for b in books
                     if all(b.get(k) == v for k, v in f.items() if k != "ids")
                     and ("ids" not in f or b["id"] in f["ids"])]
            items = [{"answer": b["name"], "aliases": b["aliases"], "ref": "%s 1" % b["abbr"]} for b in items]
            if "ids" in f and len(items) != len(f["ids"]):
                err("%s: bookFilter ids unresolved" % w)
        else:
            items = z.get("items", [])
        if not items:
            err("%s: no items" % w)
        shared = {norm(s) for s in z.get("sharedAliases", [])}
        owner = {}
        for i, it in enumerate(items):
            check_ref(it["ref"], "%s item %r" % (w, it["answer"]))
            for a in [it["answer"]] + it.get("aliases", []):
                n = norm(a)
                if not n:
                    err("%s: empty alias in %r" % (w, it["answer"]))
                if n in owner and owner[n] != i and n not in shared:
                    err("%s: alias %r collides between %r and %r" % (w, a, items[owner[n]]["answer"], it["answer"]))
                owner.setdefault(n, i)
        for h in z.get("hints", {}):
            if norm(h) in owner:
                err("%s: hint key %r is also an answer" % (w, h))

    # minimums per era
    for e in eras:
        eid = e["id"]
        w = "era %s" % eid
        np_ = sum(1 for p in people if eid in p["era"] and len(p.get("clues", [])) == 5)
        npl = sum(1 for p in places if eid in p["era"])
        nev = sum(1 for x in events if x["era"] == eid)
        nq = sum(1 for x in quotes if x["era"] == eid)
        for label, n, lo in (("people with clues", np_, 5), ("places", npl, 3),
                             ("events", nev, 6), ("quotes", nq, 5)):
            if n < lo:
                err("%s: only %d %s (want >= %d)" % (w, n, label, lo))

    if not bridge.get("paragraphs") or bridge.get("after") != 8:
        err("bridge card missing or misplaced")

    if warnings:
        print("\n".join("warning: " + w for w in warnings))
    if errors:
        print("\n".join("ERROR: " + e for e in errors))
        print("%d error(s)" % len(errors))
        sys.exit(1)
    print("data OK: %d books, %d people, %d places, %d events, %d journeys, %d trees, %d quotes, %d list quizzes"
          % (len(books), len(people), len(places), len(events), len(journeys), len(trees), len(quotes), len(quizzes)))


if __name__ == "__main__":
    main()
