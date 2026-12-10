"""Shared helpers: load the WEB text and parse/resolve scripture references.

Reference grammar (one or more joined by "; "):
    Book C            e.g. "Gen 1"
    Book C-C          e.g. "Gen 1-11"
    Book C:V          e.g. "Gen 37:28"
    Book C:V-V        e.g. "Gen 37:26-28"
    Book C:V-C:V      e.g. "Exod 7:14-12:30"
Book is the `abbr` or `name` from data/books.json (case and spaces ignored).
En dashes are accepted as hyphens.
"""
import json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB_PATH = os.path.join(ROOT, "vendor", "web", "engwebp_vpl.txt")

_books = None
_web = None  # code -> {chapter: {verse: text}}


def books():
    global _books
    if _books is None:
        with open(os.path.join(ROOT, "data", "books.json"), encoding="utf-8") as f:
            _books = json.load(f)
    return _books


def _key(s):
    return re.sub(r"[\s.]", "", s).lower()


def book_lookup():
    m = {}
    for b in books():
        m[_key(b["abbr"])] = b
        m[_key(b["name"])] = b
    return m


def web():
    global _web
    if _web is None:
        if not os.path.exists(WEB_PATH):
            raise SystemExit("WEB text missing: run scripts/fetch_sources.sh")
        _web = {}
        rx = re.compile(r"^(\w{3}) (\d+):(\d+) (.*)$")
        with open(WEB_PATH, encoding="utf-8") as f:
            for line in f:
                m = rx.match(line.rstrip("\n"))
                if not m:
                    continue
                code, c, v, t = m.group(1), int(m.group(2)), int(m.group(3)), m.group(4).strip()
                _web.setdefault(code, {}).setdefault(c, {})[v] = t
    return _web


class RefError(ValueError):
    pass


REF_RX = re.compile(r"^(.+?)\s+(\d+)(?::(\d+))?(?:-(\d+)(?::(\d+))?)?$")


def parse_one(ref):
    """Return (book, [(chapter, verse), ...]) for one reference. Raises RefError."""
    s = ref.strip().replace("–", "-").replace("—", "-")
    m = REF_RX.match(s)
    if not m:
        raise RefError("unparseable ref %r" % ref)
    bname, c1, v1, x, v2 = m.groups()
    b = book_lookup().get(_key(bname))
    if not b:
        raise RefError("unknown book in %r" % ref)
    text = web().get(b["code"])
    if not text:
        raise RefError("book %s not in WEB" % b["code"])
    c1 = int(c1)
    if c1 not in text:
        raise RefError("chapter out of range in %r" % ref)
    verses = []
    if v1 is None:
        c2 = int(x) if x else c1
        if c2 not in text or c2 < c1:
            raise RefError("chapter range bad in %r" % ref)
        for c in range(c1, c2 + 1):
            verses += [(c, v) for v in sorted(text[c])]
        return b, verses
    v1 = int(v1)
    if x is None:
        c2, v2_ = c1, v1
    elif v2 is None:
        c2, v2_ = c1, int(x)
    else:
        c2, v2_ = int(x), int(v2)
    if (c2, v2_) < (c1, v1):
        raise RefError("backwards range in %r" % ref)
    for c in range(c1, c2 + 1):
        if c not in text:
            raise RefError("chapter %d out of range in %r" % (c, ref))
        for v in sorted(text[c]):
            if (c, v) < (c1, v1) or (c, v) > (c2, v2_):
                continue
            verses.append((c, v))
    if (c1, v1) not in [(c, v) for c, v in verses] or v1 not in text[c1]:
        raise RefError("verse out of range in %r" % ref)
    if v2_ not in text[c2]:
        raise RefError("end verse out of range in %r" % ref)
    return b, verses


def parse(ref):
    if not isinstance(ref, str) or not ref.strip():
        raise RefError("empty ref")
    return [parse_one(p) for p in ref.split(";")]


def text_of(ref):
    """Concatenated WEB text for a reference (all parts, joined by spaces)."""
    out = []
    for b, verses in parse(ref):
        for c, v in verses:
            out.append(web()[b["code"]][c][v])
    return " ".join(out)
