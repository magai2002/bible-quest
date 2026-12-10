/* mode-timeline.js — drag-to-order (Pointer Events) and "Before or after?" rapid-fire. */
"use strict";
(function () {
  var el = BQ.el;

  /** Longest increasing subsequence length */
  BQ.lis = function (a) {
    var tails = [];
    a.forEach(function (x) {
      var lo = 0, hi = tails.length;
      while (lo < hi) { var m = (lo + hi) >> 1; if (tails[m] < x) lo = m + 1; else hi = m; }
      tails[lo] = x;
    });
    return tails.length;
  };
  /** score for an ordering of ranks (0..n-1): exact positions + longest ordered run; max 2n */
  BQ.orderScore = function (ranks) {
    var exact = ranks.filter(function (r, i) { return r === i; }).length;
    return { exact: exact, lis: BQ.lis(ranks), score: exact + BQ.lis(ranks), max: 2 * ranks.length };
  };

  function cardText(c) {
    return [el("b", c.title), c.sub ? el("small", c.sub) : null];
  }

  /**
   * opts: { sub: "sort", cards:[{id, title, sub?, rank, date?, ref?, itemId?}], title }
   *    or { sub: "pairs", pairs:[[evA, evB]], seconds?, title }
   */
  BQ.modes.timeline = function (root, opts, done) {
    if (opts.sub === "pairs") return pairs(root, opts, done);
    var cards = BQ.shuffle(opts.cards);
    // avoid starting already sorted
    if (cards.length > 2 && cards.every(function (c, i) { return c.rank === i; })) cards.reverse();
    var checked = false;
    var list = el("ol.track", { "data-testid": "track", "aria-label": "Events to put in order, earliest at the top" });
    var checkBtn = el("button.btn.primary", { "data-testid": "check", on: { click: check } }, "Check order");
    var out = el("div");
    BQ.append(root, [
      el("div.gamebar", el("span.title", opts.title || "Put these in order"), el("span.pill", cards.length + " cards")),
      el("p.small.muted", "Earliest at the top. Drag the ⋮⋮ handle, or use the arrows."),
      list, el("div.row", { style: "margin-top:12px" }, checkBtn), out
    ]);

    function render() {
      BQ.clear(list);
      cards.forEach(function (c, i) {
        var li = el("li.tcard", { "data-id": c.id, "data-testid": "tcard" },
          el("span.handle", { "aria-hidden": "true" }, "⋮⋮"),
          el("div.txt", cardText(c)),
          el("div.mv",
            el("button", { "aria-label": "Move up", disabled: i === 0 || checked, on: { click: function () { move(i, i - 1); } } }, "▲"),
            el("button", { "aria-label": "Move down", disabled: i === cards.length - 1 || checked, on: { click: function () { move(i, i + 1); } } }, "▼")));
        li._card = c;
        list.appendChild(li);
      });
    }
    function move(a, b) {
      if (checked || b < 0 || b >= cards.length) return;
      var c = cards.splice(a, 1)[0]; cards.splice(b, 0, c); render();
      var btn = list.children[b] && list.children[b].querySelectorAll(".mv button")[a < b ? 1 : 0];
      if (btn && !btn.disabled) btn.focus();
    }
    render();

    /* drag with Pointer Events on the handle */
    var drag = null;
    list.addEventListener("pointerdown", function (e) {
      var h = e.target.closest(".handle");
      if (!h || checked) return;
      var li = h.closest(".tcard");
      e.preventDefault();
      try { h.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointer */ }
      var rects = Array.prototype.map.call(list.children, function (n) { return n.getBoundingClientRect(); });
      drag = { li: li, from: Array.prototype.indexOf.call(list.children, li), y0: e.clientY, rects: rects, to: null, id: e.pointerId, h: h };
      drag.to = drag.from;
      li.classList.add("dragging");
    });
    list.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dy = e.clientY - drag.y0;
      drag.li.style.transform = "translateY(" + dy + "px)";
      var r = drag.rects[drag.from], mid = r.top + r.height / 2 + dy, to = drag.from;
      drag.rects.forEach(function (rr, i) {
        var m = rr.top + rr.height / 2;
        if (i < drag.from && mid < m) to = Math.min(to, i);
        if (i > drag.from && mid > m) to = Math.max(to, i);
      });
      drag.to = to;
      Array.prototype.forEach.call(list.children, function (n, i) {
        if (n === drag.li) return;
        var shift = 0, hgt = r.height + 8;
        if (drag.from < to && i > drag.from && i <= to) shift = -hgt;
        if (drag.from > to && i >= to && i < drag.from) shift = hgt;
        n.style.transform = shift ? "translateY(" + shift + "px)" : "";
        n.style.transition = "transform .12s";
      });
      // autoscroll near the viewport edges
      if (e.clientY < 70) window.scrollBy(0, -12); else if (e.clientY > window.innerHeight - 70) window.scrollBy(0, 12);
    });
    function endDrag(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var d = drag; drag = null;
      Array.prototype.forEach.call(list.children, function (n) { n.style.transform = ""; n.style.transition = ""; });
      d.li.classList.remove("dragging");
      if (d.to !== d.from) { var c = cards.splice(d.from, 1)[0]; cards.splice(d.to, 0, c); }
      render();
    }
    list.addEventListener("pointerup", endDrag);
    list.addEventListener("pointercancel", endDrag);

    function check() {
      if (checked) return;
      checked = true; checkBtn.disabled = true;
      var sorted = opts.cards.slice().sort(function (a, b) { return a.rank - b.rank; });
      var rankIdx = {}; sorted.forEach(function (c, i) { rankIdx[c.id] = i; });
      var ranks = cards.map(function (c) { return rankIdx[c.id]; });
      var sc = BQ.orderScore(ranks);
      render();
      Array.prototype.forEach.call(list.children, function (li, i) {
        var ok = ranks[i] === i;
        li.classList.add(ok ? "ok" : "no");
        li.querySelector(".handle").textContent = ok ? "✓" : String(ranks[i] + 1);
        li.querySelector(".handle").title = ok ? "Correct position" : "Belongs at position " + (ranks[i] + 1);
      });
      var items = cards.filter(function (c) { return c.itemId; }).map(function (c, i) { return { id: c.itemId, ok: ranks[cards.indexOf(c)] === cards.indexOf(c) }; });
      var res = { score: sc.score, max: sc.max, items: items };
      var kind = sc.exact === cards.length ? "good" : sc.score / sc.max >= 0.6 ? "meh" : "bad";
      BQ.append(out, [el("div.feedback." + kind,
        el("b", sc.exact + " of " + cards.length + " in the right place; longest correct run " + sc.lis + "."),
        el("div.small", "Score " + sc.score + " / " + sc.max + " (positions + run)")),
        el("h3", { style: "margin-top:14px" }, "Correct order"),
        el("ol.track", { "data-testid": "correct-order" }, sorted.map(function (c, i) {
          return el("li.tcard", el("span.pos", String(i + 1)), el("div.txt", el("b", c.title),
            el("small", [c.date || "", c.date && c.ref ? " · " : "", c.ref ? (c.plainRef ? c.ref : BQ.refEl(c.ref)) : null, c.dateNote ? el("div", c.dateNote) : null])));
        })),
        el("div.row", { style: "margin-top:12px" }, el("button.btn.primary", { "data-testid": "continue", on: { click: function () { done(res); } } }, "Continue"))]);
      out.scrollIntoView({ block: "start" });
    }
  };

  /* ---------- Before or after? ---------- */
  function pairs(root, opts, done) {
    var list = opts.pairs, i = 0, right = 0, log = [], items = [], over = false;
    var secs = opts.seconds || 0;
    var timerEl = el("span.timer", secs ? BQ.fmtTime(secs) : "");
    var prog = el("span.score", { "data-testid": "progress" });
    var stage = el("div"), out = el("div");
    BQ.append(root, [el("div.gamebar", el("span.title", opts.title || "Before or after?"), secs ? timerEl : null, prog),
      el("p.small.muted", "Tap the event that happened first. Keys: 1 or ←, 2 or →."), stage, out]);
    var timer = secs ? BQ.countdown(secs, function (l) { timerEl.textContent = BQ.fmtTime(l); timerEl.classList.toggle("low", l <= 10); }, finish) : null;
    function key(e) {
      if (over || !stage._btns) return;
      if (e.key === "1" || e.key === "ArrowLeft") stage._btns[0].click();
      if (e.key === "2" || e.key === "ArrowRight") stage._btns[1].click();
    }
    document.addEventListener("keydown", key);
    BQ.onCleanup(function () { document.removeEventListener("keydown", key); if (timer) timer.stop(); });
    function show() {
      if (i >= list.length) return finish();
      prog.textContent = right + " ✓ · " + (i + 1) + "/" + list.length;
      var p = list[i];
      var btns = p.map(function (ev, k) {
        return el("button.choice", { "data-testid": "pair-" + k, "data-first": p[k].seq < p[1 - k].seq ? "1" : "0", on: { click: function () { pickIt(k); } } },
          el("span", el("span.k", String(k + 1)), " ", ev.title));
      });
      stage._btns = btns;
      BQ.clear(stage).appendChild(el("div.pair", btns));
      var locked = false;
      function pickIt(k) {
        if (locked || over) return;
        locked = true;
        var first = p[0].seq < p[1].seq ? 0 : 1, ok = k === first;
        if (ok) right++;
        log.push({ p: p, ok: ok });
        p.forEach(function (ev) { items.push({ id: "event:" + ev.id, ok: ok }); });
        btns[first].classList.add("right");
        if (!ok) btns[k].classList.add("wrong");
        setTimeout(function () { i++; show(); }, ok ? 350 : 1100);
      }
    }
    function finish() {
      if (over) return;
      over = true;
      if (timer) timer.stop();
      BQ.clear(stage);
      var n = log.length;
      BQ.append(out, [el("div.feedback." + (right === n ? "good" : right / Math.max(1, n) >= 0.7 ? "meh" : "bad"),
        el("b", right + " of " + n + " correct")),
        el("table.list", { style: "margin-top:10px" }, log.map(function (r) {
          var a = r.p[0].seq < r.p[1].seq ? r.p[0] : r.p[1], b = a === r.p[0] ? r.p[1] : r.p[0];
          return el("tr", el("td", r.ok ? "✓" : "✗"), el("td", el("b", a.title), a.approxDate ? " (" + a.approxDate + ")" : "", " ", BQ.refEl(a.ref),
            el("div.small.muted", "then: " + b.title + (b.approxDate ? " (" + b.approxDate + ")" : ""))));
        })),
        el("div.row", { style: "margin-top:12px" }, el("button.btn.primary", { "data-testid": "continue", on: { click: function () {
          done({ score: right, max: Math.max(n, 1), items: items });
        } } }, "Continue"))]);
    }
    show();
  }
})();
