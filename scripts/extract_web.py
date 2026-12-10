#!/usr/bin/env python3
"""Fill quote text in data/quotes.json from the WEB source, by reference.

Rules (never type verse text by hand):
  * `excerpt` given  -> it must occur verbatim in the WEB text of `ref`; text = excerpt.
  * `speaker` given  -> text = the spoken words: from the first opening quote mark
                        to the last closing one in the passage (outer marks removed).
  * otherwise        -> text = the whole passage.
Also sets `book` (book id) from the reference.

Usage: scripts/extract_web.py [--check]   (--check: verify only, exit 1 on drift)
"""
import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bible  # noqa: E402

PATH = os.path.join(bible.ROOT, "data", "quotes.json")
TRIM = " ,;:–—\u201c\u201d"


def extract(q):
    full = bible.text_of(q["ref"])
    if q.get("excerpt"):
        if q["excerpt"] not in full:
            raise ValueError("%s: excerpt not found verbatim in WEB %s" % (q["id"], q["ref"]))
        return q["excerpt"]
    if q.get("speaker"):
        a = full.find("“")
        if a >= 0:
            b = full.rfind("”")
            inner = full[a + 1:b] if b > a else full[a + 1:]
            inner = inner.strip(TRIM)
            if len(inner) >= 8:
                return inner
    return full.strip(TRIM)


def main():
    check = "--check" in sys.argv
    quotes = json.load(open(PATH, encoding="utf-8"))
    changed = 0
    errors = []
    for q in quotes:
        try:
            text = extract(q)
        except Exception as e:  # noqa: BLE001
            errors.append(str(e))
            continue
        book = bible.parse(q["ref"])[0][0]["id"]
        if q.get("text") != text or q.get("book") != book:
            changed += 1
            q["text"], q["book"] = text, book
    if errors:
        print("\n".join(errors))
        sys.exit(1)
    if check:
        if changed:
            print("%d quotes out of date: run scripts/extract_web.py" % changed)
            sys.exit(1)
        print("quotes OK")
        return
    with open(PATH, "w", encoding="utf-8") as f:
        f.write("[\n" + ",\n".join(json.dumps(q, ensure_ascii=False) for q in quotes) + "\n]\n")
    print("updated %d of %d quotes" % (changed, len(quotes)))


if __name__ == "__main__":
    main()
