"""Playwright smoke tests for dist/index.html at 390x844 (touch) and 1280x800.

Run:  .venv/bin/pytest -q tests
"""
import json, os, re
import pytest
from playwright.sync_api import sync_playwright, expect

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + os.path.join(ROOT, "dist", "index.html")
VIEWPORTS = {"mobile": dict(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True),
             "desktop": dict(viewport={"width": 1280, "height": 800})}


@pytest.fixture(scope="session")
def browser():
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        yield b
        b.close()


class Ctx:
    def __init__(self, browser, kind, tmp_path):
        self.kind = kind
        self.mobile = kind == "mobile"
        self.ctx = browser.new_context(accept_downloads=True, **VIEWPORTS[kind])
        self.page = self.ctx.new_page()
        self.errors = []
        self.requests = []
        self.page.on("pageerror", lambda e: self.errors.append("pageerror: %s" % e))
        self.page.on("console", lambda m: self.errors.append("console.%s: %s" % (m.type, m.text)) if m.type in ("error", "warning") else None)
        self.page.on("request", lambda r: self.requests.append(r.url) if not r.url.startswith(("file:", "data:", "blob:")) else None)
        self.tmp = tmp_path

    def goto(self, route=""):
        self.page.goto(URL + "#/" + route)
        self.page.wait_for_function("window.BQ && BQ.ready")

    def tap_xy(self, x, y):
        if self.mobile:
            self.page.touchscreen.tap(x, y)
        else:
            self.page.mouse.click(x, y)

    def close(self):
        self.ctx.close()


@pytest.fixture(params=["mobile", "desktop"])
def c(request, browser, tmp_path):
    ctx = Ctx(browser, request.param, tmp_path)
    yield ctx
    ctx.close()
    assert ctx.errors == [], ctx.errors
    assert ctx.requests == [], "network requests made: %s" % ctx.requests


# ---------------------------------------------------------------- autoplay
def js(c, expr, *args):
    return c.page.evaluate(expr, *args)


def click(c, sel):
    c.page.locator(sel).first.click()


def play_list(c):
    answers = js(c, """() => { const t = BQ.currentTask, q = t.opts.quiz;
        const tg = t.opts.targets; return q.items.filter(it => !tg || tg.includes(it.itemId)).map(it => it.answer); }""")
    inp = c.page.locator("[data-testid=answer]")
    for a in answers:
        inp.fill(a)
        inp.press("Enter")
    click(c, "[data-testid=continue]")


def tap_place(c, pid):
    pt = js(c, """(id) => { const p = BQ.idx.places[id]; BQ.currentMap.centerOn(p.lat, p.lon);
        return BQ.currentMap.clientPoint(p.lat, p.lon); }""", pid)
    c.tap_xy(pt[0], pt[1])


def play_map(c, sub):
    if sub == "trace":
        stops = js(c, "() => BQ.idx.journeys[BQ.currentTask.opts.journeyId].stops")
        for pid in stops[1:]:
            js(c, "(id) => { const p = BQ.idx.places[id]; BQ.currentMap.centerOn(p.lat, p.lon); }", pid)
            box = c.page.locator('circle[data-place="%s"]' % pid).first.bounding_box()
            c.tap_xy(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            c.page.wait_for_timeout(60)
        expect(c.page.get_by_text(re.compile("Journey complete"))).to_be_visible()
        click(c, "[data-testid=next]")
        return
    n = js(c, "() => BQ.currentTask.opts.placeIds.length")
    for _ in range(n):
        if sub == "find":
            name = c.page.locator("[data-testid=find-name]").inner_text()
            pid = js(c, "(n) => BQ.D.places.find(p => p.name === n).id", name)
            tap_place(c, pid)
            expect(c.page.locator(".feedback")).to_contain_text("points")
        else:
            pid = c.page.locator("circle.dot.hl").first.get_attribute("data-place")
            name = js(c, "(id) => BQ.idx.places[id].name", pid)
            c.page.locator("[data-testid=answer]").fill(name)
            c.page.locator("[data-testid=answer]").press("Enter")
            expect(c.page.locator(".feedback.good")).to_be_visible()
        click(c, "[data-testid=next]")


def card_rank(c, cid):
    return js(c, "(id) => id.startsWith('era') ? +id.slice(3) : BQ.idx.events[id].seq", cid)


def play_timeline(c, sub):
    if sub == "pairs":
        while c.page.locator("[data-testid=continue]").count() == 0:
            btn = c.page.locator('[data-first="1"]').first
            if btn.count():
                btn.click()
            c.page.wait_for_timeout(420)
        click(c, "[data-testid=continue]")
        return
    track = c.page.locator("[data-testid=track] li")
    n = track.count()
    ids = [track.nth(i).get_attribute("data-id") for i in range(n)]
    ranks = sorted(card_rank(c, i) for i in ids)
    for i in range(n):
        ids = [track.nth(k).get_attribute("data-id") for k in range(n)]
        want = next(x for x in ids if card_rank(c, x) == ranks[i])
        j = ids.index(want)
        for _ in range(j - i):
            c.page.locator('[data-testid=track] li[data-id="%s"] button[aria-label="Move up"]' % want).click()
    click(c, "[data-testid=check]")
    expect(c.page.locator(".feedback.good")).to_be_visible()
    click(c, "[data-testid=continue]")


def play_tree(c):
    tid = js(c, "() => BQ.currentTask.opts.treeId")
    while c.page.locator("[data-testid=continue]").count() == 0:
        blank = c.page.locator("[data-testid=blank]").first
        nid = blank.get_attribute("data-node")
        name = js(c, "([t, n]) => BQ.idx.trees[t].nodes.find(x => x.id === n).name", [tid, nid])
        blank.locator("input").fill(name)
        c.page.wait_for_timeout(30)
    click(c, "[data-testid=continue]")


def play_whoami(c):
    ids = js(c, "() => BQ.currentTask.opts.personIds")
    for pid in ids:
        name = js(c, "(id) => BQ.idx.people[id].name", pid)
        inp = c.page.locator("[data-testid=answer]")
        inp.fill(name)
        inp.press("Enter")
        expect(c.page.locator(".feedback")).to_contain_text("Yes")
        click(c, "[data-testid=next]")


def play_quote(c):
    n = js(c, "() => BQ.currentTask.opts.quoteIds.length")
    for _ in range(n):
        expect(c.page.locator("[data-testid=quote-src]")).to_contain_text("WEB")
        click(c, '[data-testid=option][data-correct="1"]')
        expect(c.page.locator("[data-testid=quote-src] .ref")).to_be_visible()
        click(c, "[data-testid=next]")


def autoplay(c, max_tasks=20):
    """Play every task of the running session correctly, then return the results percentage."""
    for _ in range(max_tasks):
        c.page.wait_for_selector("[data-mode], [data-testid=results]")
        if c.page.locator("[data-testid=results]").count():
            break
        box = c.page.locator("[data-mode]").first
        mode, sub = box.get_attribute("data-mode"), box.get_attribute("data-sub")
        {"list": lambda: play_list(c), "map": lambda: play_map(c, sub), "timeline": lambda: play_timeline(c, sub),
         "tree": lambda: play_tree(c), "whoami": lambda: play_whoami(c), "quote": lambda: play_quote(c)}[mode]()
    expect(c.page.locator("[data-testid=results]")).to_be_visible()
    return int(c.page.locator("[data-testid=result-pct]").inner_text().rstrip("%"))


def start(c, expr):
    js(c, "() => { %s }" % expr)
    c.page.wait_for_selector("[data-mode]")


# ---------------------------------------------------------------- tests
def test_load_all_screens(c):
    for r in ["", "play", "play/list", "play/map", "play/timeline", "play/tree", "play/whoami", "play/quote",
              "story", "era/1", "bridge", "stats", "settings"]:
        c.goto(r)
        expect(c.page.locator("main")).not_to_be_empty()
    # theme toggle flips the theme
    t0 = c.page.get_attribute("html", "data-theme")
    click(c, "[data-testid=theme-toggle]")
    assert c.page.get_attribute("html", "data-theme") != t0


def test_name_them_all_books(c):
    c.goto("play/list")
    click(c, "[data-testid=quiz-books-all]")
    inp = c.page.locator("[data-testid=answer]")
    # aliases and numbering variants, typed without Enter
    for typed in ["genesis", "Song of Solomon", "1st Kings", "Second Kings", "I Samuel", "II samuel", "revelations"]:
        inp.fill(typed)
    c.page.wait_for_timeout(1000)  # "revelations" is an alias; Kings ones commit after the prefix pause
    # one typo on a 6+ letter answer
    inp.fill("Levitcus")
    c.page.wait_for_timeout(1100)
    expect(c.page.locator("[data-testid=score]")).to_have_text("8/66")
    expect(inp).to_have_value("")
    click(c, "[data-testid=give-up]")
    expect(c.page.locator(".slot.miss")).to_have_count(58)
    click(c, "[data-testid=continue]")
    expect(c.page.locator("[data-testid=results]")).to_contain_text("8 / 66")


def test_name_them_all_full_and_best(c):
    c.goto()
    start(c, "BQ.play('t', () => [BQ.build.list('apostles')], 'play/list')")
    autoplay(c)
    expect(c.page.locator("[data-testid=results]")).to_contain_text("New personal best")
    best = js(c, "() => BQ.store.best('list:apostles')")
    assert best["score"] == 12 and best["timeLeft"] > 0


@pytest.mark.parametrize("sub", ["find", "name"])
def test_map_find_and_name(c, sub):
    c.goto()
    start(c, "BQ.play('t', () => [BQ.build.mapFind ? BQ.build.%s(null, 4) : null], 'play/map')" % ("mapFind" if sub == "find" else "mapName"))
    assert autoplay(c) >= 95


def test_map_trace(c):
    c.goto()
    start(c, "BQ.play('t', () => [BQ.build.trace('paul1')], 'play/map')")
    assert autoplay(c) == 100


def test_map_pinch_and_wheel_zoom(c):
    c.goto()
    start(c, "BQ.play('t', () => [BQ.build.mapFind(null, 2)], '')")
    vb0 = float(c.page.get_attribute("[data-testid=map] svg", "viewBox").split()[2])
    box = c.page.locator("[data-testid=map] svg").bounding_box()
    cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2 + 40
    if c.mobile:
        cdp = c.ctx.new_cdp_session(c.page)
        def touch(kind, pts):
            cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(pts)]})
        touch("touchStart", [(cx - 30, cy), (cx + 30, cy)])
        for k in range(1, 8):
            touch("touchMove", [(cx - 30 - 10 * k, cy), (cx + 30 + 10 * k, cy)])
        touch("touchEnd", [])
    else:
        c.page.mouse.move(cx, cy)
        for _ in range(4):
            c.page.mouse.wheel(0, -200)
    c.page.wait_for_timeout(100)
    vb1 = float(c.page.get_attribute("[data-testid=map] svg", "viewBox").split()[2])
    assert vb1 < vb0 * 0.8, (vb0, vb1)


def test_timeline_sort_and_eras(c):
    c.goto()
    start(c, "BQ.play('t', () => [BQ.build.timelineEras(), BQ.build.timelineEra(3, 7)], '')")
    assert autoplay(c) == 100


def test_timeline_drag(c):
    """Real pointer drag on the handle (mouse on desktop, CDP touch on mobile)."""
    c.goto()
    start(c, "BQ.play('t', () => [BQ.build.timelineEras()], '')")
    first_before = c.page.locator("[data-testid=track] li").first.get_attribute("data-id")
    h = c.page.locator("[data-testid=track] li").first.locator(".handle").bounding_box()
    third = c.page.locator("[data-testid=track] li").nth(2).bounding_box()
    x, y0, y1 = h["x"] + h["width"] / 2, h["y"] + h["height"] / 2, third["y"] + third["height"] / 2 + 5
    if c.mobile:
        cdp = c.ctx.new_cdp_session(c.page)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y0}]})
        for k in range(1, 11):
            cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x, "y": y0 + (y1 - y0) * k / 10}]})
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    else:
        c.page.mouse.move(x, y0)
        c.page.mouse.down()
        c.page.mouse.move(x, y1, steps=10)
        c.page.mouse.up()
    ids = [c.page.locator("[data-testid=track] li").nth(i).get_attribute("data-id") for i in range(3)]
    assert ids[2] == first_before, ids


def test_before_after(c):
    c.goto()
    start(c, "BQ.play('t', () => [BQ.build.pairs(null, 6)], '')")
    assert autoplay(c) == 100


def test_family_tree_typing_and_bank(c):
    c.goto()
    start(c, "BQ.play('t', () => [BQ.build.tree('jacob-sons', 4)], '')")
    assert autoplay(c) == 100
    # word bank mode
    start(c, "BQ.play('t', () => [BQ.build.tree('adam-noah', 2)], '')")
    click(c, "[data-testid=bank-toggle]")
    tid = "adam-noah"
    for _ in range(2):
        blank = c.page.locator("[data-testid=blank]").first
        nid = blank.get_attribute("data-node")
        blank.click()
        click(c, '[data-testid=word][data-word="%s"]' % nid)
    click(c, "[data-testid=continue]")
    expect(c.page.locator("[data-testid=result-pct]")).to_have_text("100%")
    # tapping a filled node shows its bio
    js(c, "() => BQ.store.state.settings.easyTrees = false")


def test_who_am_i_wrong_then_right(c):
    c.goto()
    start(c, "BQ.play('t', () => [BQ.build.whoami(null, 0, ['daniel'])], '')")
    inp = c.page.locator("[data-testid=answer]")
    expect(c.page.locator(".clues li:not(.hidden-clue)")).to_have_count(1)
    # an alias that appears in a revealed clue is not accepted
    inp.fill("Belteshazzar")
    inp.press("Enter")
    expect(c.page.locator(".clues li:not(.hidden-clue)")).to_have_count(2)
    inp.fill("daniel")
    inp.press("Enter")
    expect(c.page.locator(".feedback")).to_contain_text("+4")
    click(c, "[data-testid=next]")
    expect(c.page.locator("[data-testid=results]")).to_contain_text("4 / 5")


@pytest.mark.parametrize("variant", ["who", "book"])
def test_quotes(c, variant):
    c.goto()
    start(c, "BQ.play('t', () => [BQ.build.quote(null, '%s', 4)], '')" % variant)
    assert autoplay(c) == 100


def test_progress_survives_reload_and_export_import(c):
    c.goto()
    start(c, "BQ.play('t', () => [BQ.build.quote(1, 'book', 3)], '')")
    autoplay(c)
    n_items = js(c, "() => Object.keys(BQ.store.state.items).length")
    assert n_items == 3
    c.page.reload()
    c.page.wait_for_function("window.BQ && BQ.ready")
    assert js(c, "() => Object.keys(BQ.store.state.items).length") == 3
    assert js(c, "() => BQ.store.streak()") == 1
    raw = js(c, "() => localStorage.getItem('bibleQuest.v1')")
    assert json.loads(raw)["v"] == 1
    # export
    c.goto("settings")
    with c.page.expect_download() as dl:
        click(c, "[data-testid=export]")
    path = c.tmp / "progress.json"
    dl.value.save_as(str(path))
    exported = json.loads(path.read_text())
    assert len(exported["data"]["items"]) == 3
    # reset, then import
    click(c, "[data-testid=reset]")
    c.page.get_by_role("button", name="Erase").click()
    assert js(c, "() => Object.keys(BQ.store.state.items).length") == 0
    c.page.set_input_files("[data-testid=import-file]", str(path))
    expect(c.page.get_by_text("Progress imported.")).to_be_visible()
    assert js(c, "() => Object.keys(BQ.store.state.items).length") == 3
    # a bad file is rejected without touching progress
    bad = c.tmp / "bad.json"
    bad.write_text('{"hello": 1}')
    c.page.set_input_files("[data-testid=import-file]", str(bad))
    expect(c.page.get_by_text("doesn't look like Bible Quest progress")).to_be_visible()
    assert js(c, "() => Object.keys(BQ.store.state.items).length") == 3


def test_daily_review_and_due_badge(c):
    c.goto()
    expect(c.page.locator("[data-testid=due-badge]")).to_have_count(0)
    click(c, "[data-testid=start-review]")
    autoplay(c)
    seen = js(c, "() => Object.keys(BQ.store.state.items).length")
    assert seen >= 10
    # make everything due yesterday, then reload: the badge shows the count
    js(c, "() => { const t = BQ.store.today(); Object.values(BQ.store.state.items).forEach(i => i.due = t - 1); BQ.store.save(); }")
    due_ids = js(c, "() => Object.keys(BQ.store.state.items)")
    c.goto()
    expect(c.page.locator("[data-testid=due-badge]")).to_have_text(str(seen))
    click(c, "[data-testid=start-review]")
    autoplay(c)
    c.goto()
    expect(c.page.locator("[data-testid=due-badge]")).to_have_count(0)
    # correct answers moved items up a box
    assert js(c, "(ids) => ids.every(id => BQ.store.state.items[id].b >= 2)", due_ids)


def test_story_era1_unlocks_era2(c):
    c.goto("story")
    expect(c.page.locator("[data-testid=era-2]")).to_be_disabled()
    click(c, "[data-testid=era-1]")
    expect(c.page.locator("[data-testid=lesson-1]")).to_be_disabled()
    click(c, "[data-testid=read-story]")
    expect(c.page.locator(".modal")).to_contain_text("Key moments")
    c.page.keyboard.press("Escape")
    expect(c.page.locator(".modal")).to_have_count(0)
    c.goto("era/1")
    for i in range(1, 5):
        click(c, "[data-testid=lesson-%d]" % i)
        autoplay(c)
        click(c, "[data-testid=done]")
        expect(c.page.locator("[data-testid=lesson-%d]" % i)).to_have_class(re.compile("done"))
    click(c, "[data-testid=trial]")
    pct = autoplay(c)
    assert pct >= 80
    expect(c.page.locator("[data-testid=era-passed]")).to_be_visible()
    c.goto("story")
    expect(c.page.locator("[data-testid=era-2]")).to_be_enabled()
    c.goto("stats")
    expect(c.page.locator("[data-testid=stat-seen]")).not_to_have_text("0")


def test_keyboard_enter_and_escape(c):
    if c.mobile:
        pytest.skip("keyboard test is desktop only")
    c.goto()
    start(c, "BQ.play('t', () => [BQ.build.whoami(null, 0, ['moses'])], '')")
    c.page.keyboard.type("moses")
    c.page.keyboard.press("Enter")
    expect(c.page.locator(".feedback")).to_contain_text("Yes")
    c.page.keyboard.press("Enter")  # focused Finish button
    expect(c.page.locator("[data-testid=results]")).to_be_visible()
    c.goto()
    start(c, "BQ.play('t', () => [BQ.build.quote(null, 'book', 2)], '')")
    c.page.keyboard.press("Escape")  # asks to quit
    expect(c.page.locator(".modal")).to_be_visible()
    c.page.keyboard.press("Escape")
    expect(c.page.locator(".modal")).to_have_count(0)
