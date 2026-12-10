/* session.js — run one or more mode rounds as a session; results; round builders; review/lesson/trial composers. */
"use strict";
(function () {
  var el = BQ.el, I = BQ.idx;

  /* ---------- round builders: each returns a task {mode, opts, weight, label} ---------- */
  var B = (BQ.build = {});
  B.list = function (quizId) {
    var q = I.quizzes[quizId];
    return { mode: "list", opts: { quiz: q }, label: q.title, bestKey: "list:" + quizId };
  };
  B.fillBooks = function (title, books, targets, n) {
    var q = BQ.bookQuiz(title, books);
    var t = targets || BQ.sample(q.items, Math.min(n || 3, q.items.length)).map(function (it) { return it.itemId; });
    return { mode: "list", opts: { quiz: q, targets: t, title: title }, weight: t.length, label: title };
  };
  B.fillList = function (quizId, targets) {
    var q = I.quizzes[quizId];
    return { mode: "list", opts: { quiz: q, targets: targets, title: "Fill the gaps: " + q.title }, weight: targets.length, label: q.title };
  };
  B.mapFind = function (era, n, ids) {
    var ps = ids || BQ.sample(BQ.placesFor(era), n || 8).map(function (p) { return p.id; });
    return { mode: "map", opts: { sub: "find", placeIds: ps }, weight: ps.length, label: "Find it", bestKey: "map:find:" + (era || "all") };
  };
  B.mapName = function (era, n) {
    var ps = BQ.sample(BQ.placesFor(era), n || 6).map(function (p) { return p.id; });
    return { mode: "map", opts: { sub: "name", placeIds: ps }, weight: ps.length, label: "Name it", bestKey: "map:name:" + (era || "all") };
  };
  B.trace = function (jid) {
    var j = I.journeys[jid];
    return { mode: "map", opts: { sub: "trace", journeyId: jid }, weight: j.stops.length - 1, label: j.title, bestKey: "trace:" + jid };
  };
  function evCard(e) {
    return { id: e.id, title: e.title, rank: e.seq, date: e.approxDate, dateNote: e.dateNote, ref: e.ref, itemId: "event:" + e.id };
  }
  B.timelineEras = function () {
    var cards = BQ.D.eras.map(function (e) {
      return { id: "era" + e.id, title: e.title, sub: e.subtitle, rank: e.order, date: e.dates, ref: e.range, plainRef: true };
    });
    return { mode: "timeline", opts: { sub: "sort", cards: cards, title: "Put the 12 eras in order" }, weight: 12, label: "The 12 eras", bestKey: "timeline:eras" };
  };
  B.timelineEra = function (era, n) {
    var evs = BQ.eventsFor(era);
    var pick = BQ.sample(evs, Math.min(n || 8, evs.length));
    return { mode: "timeline", opts: { sub: "sort", cards: pick.map(evCard), title: "Order: " + I.eras[era].title },
      weight: pick.length, label: "Timeline: " + I.eras[era].title, bestKey: "timeline:era:" + era };
  };
  B.timelineMixed = function (n) {
    var pool = BQ.D.events.filter(function (e) { return !e.loose; });
    var byEra = {}; pool.forEach(function (e) { (byEra[e.era] = byEra[e.era] || []).push(e); });
    var eras = BQ.sample(Object.keys(byEra), n || 8);
    var pick = eras.map(function (k) { return BQ.pick(byEra[k]); });
    return { mode: "timeline", opts: { sub: "sort", cards: pick.map(evCard), title: "Across the whole Bible" },
      weight: pick.length, label: "Mixed timeline", bestKey: "timeline:mixed" };
  };
  B.pairs = function (era, n, seconds, mustInclude) {
    var ps = BQ.makePairs(n || 10, era, mustInclude);
    return { mode: "timeline", opts: { sub: "pairs", pairs: ps, seconds: seconds }, weight: ps.length,
      label: "Before or after?", bestKey: seconds ? "pairs:" + (era || "all") : null };
  };
  B.tree = function (treeId, blankCount, blanks) {
    var t = I.trees[treeId];
    return { mode: "tree", opts: { treeId: treeId, blankCount: blankCount || 5, blanks: blanks }, weight: blanks ? blanks.length : (blankCount || 5),
      label: t.title, bestKey: blanks ? null : "tree:" + treeId };
  };
  B.whoami = function (era, n, ids) {
    var ps = ids || BQ.sample(BQ.cluePeople(era), n || 5).map(function (p) { return p.id; });
    return { mode: "whoami", opts: { personIds: ps }, weight: ps.length, label: "Who am I?", bestKey: "whoami:" + (era || "all") };
  };
  B.quote = function (era, variant, n, ids) {
    var qs = ids || BQ.sample(BQ.quotesFor(era, variant), n || 10).map(function (q) { return q.id; });
    return { mode: "quote", opts: { quoteIds: qs, variant: variant }, weight: qs.length,
      label: variant === "who" ? "Who said it?" : variant === "book" ? "Which book?" : "Quotes", bestKey: "quote:" + variant + ":" + (era || "all") };
  };

  /* ---------- story content ---------- */
  BQ.eraTrees = function (n) { return BQ.D.trees.filter(function (t) { return t.era === n; }); };
  BQ.eraJourneys = function (n) { return BQ.D.journeys.filter(function (j) { return j.era === n; }); };
  BQ.lessons = function (n) {
    var era = I.eras[n], trees = BQ.eraTrees(n), journeys = BQ.eraJourneys(n);
    return [
      { title: "People of " + era.title, make: function () {
        return [B.whoami(n, 2), trees.length ? B.tree(BQ.pick(trees).id, 4) : B.quote(n, "who", 4)];
      } },
      { title: "Places", make: function () {
        return [B.mapFind(n, Math.min(5, BQ.placesFor(n).length)), journeys.length ? B.trace(BQ.pick(journeys).id) : B.mapName(n, 3)];
      } },
      { title: "Events in order", make: function () {
        return [B.timelineEra(n, Math.min(7, BQ.eventsFor(n).length)), B.pairs(n, 6)];
      } },
      { title: "Words and books", make: function () {
        var books = BQ.eraBooks(n);
        return [B.quote(n, "mixed", 5), B.fillBooks("Books of this era (in Bible order)", books, null, Math.min(3, books.length))];
      } }
    ];
  };
  BQ.trial = function (n) {
    var trees = BQ.eraTrees(n), books = BQ.eraBooks(n);
    var t = [B.quote(n, "mixed", 4), B.mapFind(n, 3), B.pairs(n, 3), B.whoami(n, 2),
      B.fillBooks("Books of this era", books, null, Math.min(2, books.length))];
    if (trees.length) t.push(B.tree(BQ.pick(trees).id, 1)); else t.push(B.quote(n, "mixed", 1));
    t.forEach(function (x) { x.bestKey = null; });
    return t;
  };

  /* ---------- daily review ---------- */
  BQ.reviewPlan = function () {
    var due = BQ.store.dueIds(BQ.items);
    var ids = due.slice(0, 20), fresh = [];
    if (ids.length < 10) {
      // top up with unseen items from the eras the learner has reached in story mode
      var reach = 1;
      for (var k = 1; k <= 12; k++) { if (BQ.store.era(k).passed) reach = k + 1; }
      reach = Math.min(12, reach);
      var unseen = Object.keys(BQ.items).filter(function (id) {
        var it = BQ.items[id];
        return !BQ.store.item(id) && it.eras.some(function (e) { return e <= reach; });
      });
      // prefer the current era
      var cur = unseen.filter(function (id) { return BQ.items[id].eras.indexOf(reach) >= 0; });
      fresh = BQ.sample(cur, 10 - ids.length);
      if (fresh.length < 10 - ids.length) fresh = fresh.concat(BQ.sample(unseen.filter(function (id) { return fresh.indexOf(id) < 0; }), 10 - ids.length - fresh.length));
      ids = ids.concat(fresh);
    }
    return { ids: ids, due: due.length, fresh: fresh.length };
  };
  BQ.reviewTasks = function (ids) {
    var g = {};
    ids.forEach(function (id) { var it = BQ.items[id]; if (it) (g[it.type] = g[it.type] || []).push(it); });
    var tasks = [];
    (g.quote || []).length && tasks.push(B.quote(null, "mixed", 0, g.quote.map(function (x) { return x.quoteId; })));
    if (g.book) {
      var cats = {};
      g.book.forEach(function (it) { var b = I.books[it.bookId]; (cats[b.category] = cats[b.category] || []).push(it.id); });
      Object.keys(cats).forEach(function (c) {
        tasks.push(B.fillBooks("Fill the gaps: " + BQ.CAT[c], BQ.booksWhere({ category: c }), cats[c]));
      });
    }
    if (g.list) {
      var qz = {};
      g.list.forEach(function (it) { (qz[it.quizId] = qz[it.quizId] || []).push(it.id); });
      Object.keys(qz).forEach(function (q) { tasks.push(B.fillList(q, qz[q])); });
    }
    (g.place || []).length && tasks.push(B.mapFind(null, 0, g.place.map(function (x) { return x.placeId; })));
    (g.event || []).length && tasks.push(B.pairs(null, g.event.length, 0, g.event.map(function (x) { return x.eventId; })));
    if (g.tree) {
      var tr = {};
      g.tree.forEach(function (it) { (tr[it.treeId] = tr[it.treeId] || []).push(it.nodeId); });
      Object.keys(tr).forEach(function (t) { tasks.push(B.tree(t, 0, tr[t])); });
    }
    (g.person || []).length && tasks.push(B.whoami(null, 0, g.person.slice(0, 4).map(function (x) { return x.personId; })));
    tasks.forEach(function (t) { t.bestKey = null; });
    return tasks;
  };

  /* ---------- the runner ---------- */
  /**
   * cfg: { title, tasks, kind: "free"|"review"|"lesson"|"trial", again?: fn, back: route, onFinish?: fn(summary) }
   */
  BQ.runSession = function (cfg) {
    BQ.pending = cfg;
    if (location.hash !== "#/run") location.hash = "#/run"; else BQ.route();
  };
  BQ.screens.run = function (main) {
    var cfg = BQ.pending;
    if (!cfg) { location.hash = "#/"; return; }
    document.body.classList.add("in-game");
    var k = 0, log = [];
    var bar = el("div.progress", el("i", { style: "width:0%" }));
    var head = el("div.row", { style: "margin-bottom:10px" },
      el("button.btn.sm.ghost", { "data-testid": "quit", "aria-label": "Quit", on: { click: quit } }, "✕ Quit"),
      el("b.grow", cfg.title), cfg.tasks.length > 1 ? el("span.small.muted", { "data-testid": "step" }) : null);
    var stage = el("div");
    BQ.append(main, [head, cfg.tasks.length > 1 ? bar : null, el("div", { style: "height:10px" }), stage]);
    function quit() {
      if (k >= cfg.tasks.length) { leave(); return; }
      BQ.confirm("Quit this round? Answers you've already given are saved.", "Quit", leave);
    }
    function leave() { BQ.pending = null; location.hash = "#/" + (cfg.back || ""); }
    function next() {
      BQ.cleanup();
      BQ.clear(stage);
      if (k >= cfg.tasks.length) return results();
      var t = cfg.tasks[k];
      var step = head.querySelector("[data-testid=step]");
      if (step) step.textContent = "Part " + (k + 1) + " of " + cfg.tasks.length;
      bar.firstChild.style.width = BQ.pct(k, cfg.tasks.length) + "%";
      var box = el("div", { "data-mode": t.mode, "data-sub": t.opts.sub || "" });
      BQ.currentTask = t;
      stage.appendChild(box);
      window.scrollTo(0, 0);
      try {
        BQ.modes[t.mode](box, t.opts, function (res) {
          BQ.store.recordMany(res.items);
          log.push({ task: t, res: res });
          if (t.bestKey && cfg.kind === "free") res.newBest = BQ.store.setBest(t.bestKey, { score: res.score, max: res.max, timeLeft: res.timeLeft || 0 });
          k++;
          next();
        });
      } catch (e) {
        if (window.console) console.error(e);
        BQ.toast("Something went wrong with this round; skipping it.", "bad");
        k++; setTimeout(next, 10);
      }
    }
    function results() {
      bar.firstChild.style.width = "100%";
      var wsum = 0, ssum = 0;
      log.forEach(function (l) { var w = l.task.weight || 1; wsum += w; ssum += w * (l.res.max ? l.res.score / l.res.max : 0); });
      var pct = wsum ? Math.round((100 * ssum) / wsum) : 0;
      var summary = { pct: pct, log: log };
      var extra = cfg.onFinish ? cfg.onFinish(summary) : null;
      var missed = [];
      log.forEach(function (l) { l.res.items.forEach(function (r) { if (!r.ok && BQ.items[r.id] && missed.indexOf(r.id) < 0) missed.push(r.id); }); });
      var single = log.length === 1 ? log[0] : null;
      BQ.append(stage, [el("div.card.stack", { "data-testid": "results" },
        el("div.row", el("div.result-big", { "data-testid": "result-pct" }, pct + "%"),
          el("div.grow", single ? el("div", el("b", single.res.score + " / " + single.res.max),
            single.res.timeLeft ? el("div.small.muted", BQ.fmtTime(single.res.timeLeft) + " left on the clock") : null,
            single.res.newBest ? el("div", { style: "color:var(--good);font-weight:700" }, "New personal best!") : null,
            single.task.bestKey && BQ.store.best(single.task.bestKey) ? el("div.small.muted", "Best: " + fmtBest(BQ.store.best(single.task.bestKey))) : null)
            : el("div.small.muted", log.map(function (l) { return l.task.label + ": " + Math.round(l.res.score * 10) / 10 + "/" + l.res.max; }).join(" · ")))),
        extra,
        missed.length ? el("div", el("h3", "To review"), el("ul.missed", missed.slice(0, 30).map(function (id) {
          var it = BQ.items[id]; return el("li", it.label, " ", BQ.refEl(it.ref));
        }))) : el("p.muted", "Nothing missed. Well done!"),
        el("div.row", cfg.again ? el("button.btn.primary", { "data-testid": "again", on: { click: function () { cfg.again(); } } }, "Play again") : null,
          el("button.btn", { "data-testid": "done", on: { click: leave } }, "Done")))]);
      var a = stage.querySelector("[data-testid=again]") || stage.querySelector("[data-testid=done]");
      if (a) a.focus();
    }
    next();
  };
  function fmtBest(b) {
    return Math.round(b.score * 10) / 10 + "/" + b.max + (b.timeLeft ? " with " + BQ.fmtTime(b.timeLeft) + " left" : "") + (b.date ? " (" + b.date + ")" : "");
  }
  BQ.fmtBest = fmtBest;
})();
