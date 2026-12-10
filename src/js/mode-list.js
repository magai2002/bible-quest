/* mode-list.js — Name-them-all (Sporcle-style). */
"use strict";
(function () {
  var el = BQ.el;

  /**
   * opts: { quiz | quizId, targets?: [itemId] (fill-the-gaps: other items are prefilled),
   *         timeLimitSec?, title? }
   * done({score, max, items:[{id, ok}], timeLeft, gaveUp})
   */
  BQ.modes.list = function (root, opts, done) {
    var q = opts.quiz || BQ.idx.quizzes[opts.quizId];
    var items = q.items;
    var targets = opts.targets ? items.filter(function (it) { return opts.targets.indexOf(it.itemId) >= 0; }) : items;
    var isTarget = function (it) { return targets.indexOf(it) >= 0; };
    var limit = opts.timeLimitSec || (opts.targets ? Math.max(30, 20 + targets.length * 15) : q.timeLimitSec);
    var filled = items.map(function (it) { return !isTarget(it); });
    var got = 0, finished = false, pending = null, hintsShown = {};

    var timerEl = el("span.timer", { "data-testid": "timer" }, BQ.fmtTime(limit));
    var scoreEl = el("span.score", { "data-testid": "score" }, "0/" + targets.length);
    var giveUp = el("button.btn.sm", { "data-testid": "give-up", on: { click: function () { finish(true); } } }, "Give up");
    var input = el("input.text-input", { type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: "false",
      placeholder: "Type an answer…", "aria-label": "Type an answer", "data-testid": "answer" });
    var slotEls = [];
    var grid = el("div.slots", { "data-testid": "slots" });
    var lastGroup = null;
    items.forEach(function (it, i) {
      if (it.group && it.group !== lastGroup) {
        grid.appendChild(el("div.slot-group", it.group)); lastGroup = it.group;
      }
      var s = el("div.slot" + (filled[i] ? ".pre" : ""), { "data-i": i },
        q.ordered ? el("span.n", String(i + 1)) : null, el("span.a", filled[i] ? it.answer : ""));
      slotEls.push(s); grid.appendChild(s);
    });
    var status = el("div");
    BQ.append(root, [
      el("div.gamebar", el("span.title", opts.title || q.title), timerEl, scoreEl, giveUp),
      q.note && !opts.targets ? el("p.small.muted", q.note) : null,
      el("div.sticky-input", input),
      status,
      grid
    ]);
    setTimeout(function () { input.focus(); }, 30);

    var timer = BQ.countdown(limit, function (l) {
      timerEl.textContent = BQ.fmtTime(l);
      timerEl.classList.toggle("low", l <= 10);
    }, function () { finish(false); });
    BQ.onCleanup(function () { timer.stop(); clearTimeout(pending && pending.t); });

    function commit(i) {
      if (filled[i] || finished) return;
      cancel();
      filled[i] = true; got++;
      var s = slotEls[i];
      s.classList.add("hit");
      s.querySelector(".a").textContent = items[i].answer;
      scoreEl.textContent = got + "/" + targets.length;
      input.value = "";
      if (got === targets.length) finish(false);
    }
    function cancel() { if (pending) { clearTimeout(pending.t); pending = null; } }
    function schedule(i) {
      if (pending && pending.i === i) return;
      cancel();
      pending = { i: i, t: setTimeout(function () { pending = null; commit(i); }, 900) };
    }
    function unfilledWith(fn) {
      var out = [];
      items.forEach(function (it, i) { if (!filled[i] && fn(it, i)) out.push(i); });
      return out;
    }
    function check() {
      if (finished) return;
      var t = BQ.norm(input.value);
      input.classList.remove("shake");
      if (!t) { cancel(); return; }
      var exact = unfilledWith(function (it) { return it.keys.indexOf(t) >= 0; });
      if (exact.length) {
        var i = exact[0];
        // if a different unfilled answer starts with what's typed, wait for more typing
        var longer = unfilledWith(function (it, j) {
          return j !== i && it.keys.some(function (k) { return k.length > t.length && k.indexOf(t) === 0; });
        });
        if (longer.length) schedule(i); else commit(i);
        return;
      }
      if (q.hintMap[t] && !hintsShown[t]) { hintsShown[t] = 1; BQ.toast(q.hintMap[t], null, 4000); }
      var fuzzy = unfilledWith(function (it) { return it.keys.some(function (k) { return BQ.fuzzyEq(t, k); }); });
      if (fuzzy.length) schedule(fuzzy[0]); else cancel();
    }
    input.addEventListener("input", check);
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        if (pending) { var i = pending.i; cancel(); commit(i); return; }
        var t = BQ.norm(input.value);
        if (!t) return;
        var already = items.some(function (it, i) { return filled[i] && it.keys.indexOf(t) >= 0; });
        if (q.hintMap[t]) BQ.toast(q.hintMap[t], null, 4000);
        else if (already) BQ.toast("Already found", null, 1200);
        void input.offsetWidth; input.classList.add("shake");
        input.select();
      }
    });

    function finish(gaveUp) {
      if (finished) return;
      finished = true; cancel();
      var timeLeft = timer.stop();
      input.disabled = true; giveUp.disabled = true;
      items.forEach(function (it, i) {
        if (!filled[i]) { slotEls[i].classList.add("miss"); slotEls[i].querySelector(".a").textContent = it.answer; }
      });
      var results = targets.map(function (it) { return { id: it.itemId, ok: filled[items.indexOf(it)] }; });
      var res = { score: got, max: targets.length, items: results, timeLeft: got === targets.length ? timeLeft : 0, gaveUp: gaveUp };
      BQ.clear(status).appendChild(el("div.feedback." + (got === targets.length ? "good" : got / targets.length >= 0.6 ? "meh" : "bad"),
        el("div.row", el("b.grow", "You got " + got + " of " + targets.length + (got === targets.length ? " with " + BQ.fmtTime(timeLeft) + " left" : "")),
          el("button.btn.primary.sm", { "data-testid": "continue", on: { click: function () { done(res); } } }, "Continue")),
        got < targets.length ? el("div.small.muted", "Missed answers are shown in red below. Each has its reference on the results screen.") : null));
      status.scrollIntoView({ block: "nearest" });
    }
  };
})();
