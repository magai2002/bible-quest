#!/usr/bin/env python3
"""Build dist/index.html: one self-contained file with all CSS, JS, data and the map inlined.

Runs scripts/validate.py first; the build fails if validation fails.
Usage: scripts/build.py [--skip-validate]
"""
import json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS_ORDER = ["core", "store", "data", "mode-list", "mode-map", "mode-timeline", "mode-tree",
            "mode-whoami", "mode-quote", "session", "screens", "main"]
DATA = ["books", "eras", "people", "places", "events", "journeys", "trees", "quotes", "listQuizzes", "bridge", "map"]


def read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return f.read()


def main():
    if "--skip-validate" not in sys.argv:
        r = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "validate.py")])
        if r.returncode != 0:
            sys.exit("build failed: data validation failed")
    data = {}
    for name in DATA:
        data[name] = json.loads(read("data", name + ".json"))
    for q in data["quotes"]:
        q.pop("excerpt", None)
    blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    js = "\n".join("/* ---- %s.js ---- */\n%s" % (n, read("src", "js", n + ".js")) for n in JS_ORDER)
    if "</script" in js.lower():
        sys.exit("build failed: '</script' inside JS")
    html = read("src", "index.html")
    html = html.replace("/*@@CSS@@*/", read("src", "styles.css"))
    html = html.replace("/*@@DATA@@*/", "window.BQ={D:" + blob + "};")
    html = html.replace("/*@@JS@@*/", js)
    os.makedirs(os.path.join(ROOT, "dist"), exist_ok=True)
    out = os.path.join(ROOT, "dist", "index.html")
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)
    print("built %s (%.0f KB)" % (os.path.relpath(out, ROOT), os.path.getsize(out) / 1024))


if __name__ == "__main__":
    main()
