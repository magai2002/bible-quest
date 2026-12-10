/* screens.js — home, free play, story path, era page, bridge, stats, settings. */
"use strict";
(function () {
  var el = BQ.el, I = BQ.idx, S = BQ.store, B = BQ.build;
  var X = BQ.screens;
  BQ.ui = BQ.ui || { era: 0 };

  function go(route) { location.hash = "#/" + route; }
  function play(title, tasksFn, back, kind) {
    var cfg = { title: title, kind: kind || "free", back: back };
    cfg.tasks = tasksFn();
    cfg.again = function () { cfg.tasks = tasksFn(); BQ.pending = cfg; BQ.route(); };
    BQ.runSession(cfg);
  }
  BQ.play = play;
  function eraName(n) { return n ? n + ". " + I.eras[n].title : "All eras"; }
  function eraSelect(onChange) {
    var s = el("select.text-input", { "aria-label": "Filter by era", "data-testid": "era-filter", style: "width:auto;min-height:40px;padding:6px 10px" },
      el("option", { value: "0" }, "All eras"),
      BQ.D.eras.map(function (e) { return el("option", { value: String(e.id) }, e.id + ". " + e.title); }));
    s.value = String(BQ.ui.era || 0);
    s.addEventListener("change", function () { BQ.ui.era = parseInt(s.value, 10) || 0; onChange(); });
    return s;
  }
  function bestText(key) { var b = S.best(key); return b ? "Best " + BQ.fmtBest(b) : "Not played yet"; }
  function storyReach() { var n = 1; for (var k = 1; k <= 12; k++) if (S.era(k).passed) n = Math.min(12, k + 1); return n; }

  /* ---------- home ---------- */
  X.home = function (main) {
    var plan = BQ.reviewPlan();
    var reach = storyReach(), er = I.eras[reach];
    var streak = S.streak();
    BQ.append(main, [
      !S.persistent ? el("div.banner", "Your browser isn't letting this page save progress. You can still play, and Export works from Settings.") : null,
      el("div.hero",
        el("div.card.review-card", { "data-testid": "review-card" },
          el("div.grow",
            el("h2", { style: "margin:0" }, "Daily Review ", plan.due ? el("span.badge", { "data-testid": "due-badge" }, String(plan.due)) : null),
            el("div.small.muted", plan.due ? plan.due + " item" + (plan.due === 1 ? "" : "s") + " due today" + (plan.fresh ? ", plus " + plan.fresh + " new" : "")
              : plan.ids.length ? "Nothing due. Try " + plan.ids.length + " new items from your current era." : "All caught up."),
            el("div.small", { style: "margin-top:4px" }, "🔥 ", el("span.streak", { "data-testid": "streak" }, String(streak)), " day streak")),
          el("button.btn.primary", { "data-testid": "start-review", disabled: !plan.ids.length, on: { click: function () {
            var p = BQ.reviewPlan();
            var cfg = { title: "Daily Review", kind: "review", back: "", tasks: BQ.reviewTasks(p.ids) };
            BQ.runSession(cfg);
          } } }, "Start")),
        el("button.card.review-card", { style: "text-align:left;cursor:pointer;width:100%", "data-testid": "continue-story", on: { click: function () { go("era/" + reach); } } },
          el("div.grow", el("div.small.muted", "Story mode · Era " + reach + " of 12"), el("h3", { style: "margin:2px 0" }, er.title), el("div.small.muted", er.subtitle)),
          el("span.btn", "Continue"))),
      el("h2", { style: "margin-top:20px" }, "Free play"),
      el("div.tiles", MODES.map(function (m) {
        return el("button.tile", { "data-testid": "tile-" + m.id, on: { click: function () { go("play/" + m.id); } } },
          el("span.ic", { "aria-hidden": "true" }, m.icon), el("b", m.name), el("span", m.desc));
      })),
      el("h3", { style: "margin-top:20px" }, "Quick warm-ups"),
      el("div.row", BQ.D.listQuizzes.filter(function (q) { return q.warmup; }).map(function (q) {
        return el("button.chip", { on: { click: function () { play(q.title, function () { return [B.list(q.id)]; }, ""); } } }, q.title);
      }))
    ]);
  };
  var MODES = [
    { id: "list", icon: "⌨️", name: "Name them all", desc: "Type every answer before time runs out" },
    { id: "map", icon: "🗺️", name: "Map", desc: "Find places, name them, trace journeys" },
    { id: "timeline", icon: "⏳", name: "Timeline", desc: "Sort events; before or after?" },
    { id: "tree", icon: "🌳", name: "Family trees", desc: "Fill in the missing names" },
    { id: "whoami", icon: "🕵️", name: "Who am I?", desc: "Five clues, hardest first" },
    { id: "quote", icon: "💬", name: "Who said it?", desc: "WEB quotes: speaker or book" }
  ];

  /* ---------- free play ---------- */
  X.play = function (main, arg) {
    if (arg) return (PLAY[arg] || X.home)(main);
    BQ.append(main, [el("h1", "Free play"), el("p.muted", "Everything is open. Filter by era, or play across the whole Bible."),
      el("div.tiles", MODES.map(function (m) {
        return el("button.tile", { on: { click: function () { go("play/" + m.id); } } }, el("span.ic", m.icon), el("b", m.name), el("span", m.desc));
      }))]);
  };
  function header(main, title, sub, rerender) {
    BQ.append(main, [el("div.row", el("button.btn.sm.ghost", { on: { click: function () { go("play"); } } }, "← Free play")),
      el("h1", title), sub ? el("p.muted", sub) : null, rerender ? el("div.row", { style: "margin-bottom:12px" }, el("span.small.muted", "Era:"), eraSelect(rerender)) : null]);
  }
  function rowBtn(title, sub, onClick, testid) {
    return el("button.step", { "data-testid": testid, on: { click: onClick } }, el("div.grow", el("b", title), el("div.small.muted", sub)), el("span", "▶"));
  }
  var PLAY = {
    list: function (main) {
      header(main, "Name them all", "Type answers as fast as you can. Spelling is forgiving.", function () { BQ.route(); });
      var qs = BQ.quizzesFor(BQ.ui.era);
      BQ.append(main, [el("div.steps", qs.map(function (q) {
        return rowBtn(q.title, q.items.length + " answers · " + BQ.fmtTime(q.timeLimitSec) + " · " + bestText("list:" + q.id),
          function () { play(q.title, function () { return [B.list(q.id)]; }, "play/list"); }, "quiz-" + q.id);
      }))]);
    },
    map: function (main) {
      header(main, "Map", "Pinch or scroll to zoom. Region labels can be toggled with Aa.", function () { BQ.route(); });
      var era = BQ.ui.era || null;
      var js = BQ.D.journeys.filter(function (j) { return !era || j.era === era; });
      BQ.append(main, [el("div.steps",
        rowBtn("Find it", "Tap the place named · " + bestText("map:find:" + (era || "all")), function () {
          play("Find it: " + eraName(era), function () { return [B.mapFind(era, Math.min(8, BQ.placesFor(era).length))]; }, "play/map");
        }, "map-find"),
        rowBtn("Name it", "A dot is highlighted; type its name · " + bestText("map:name:" + (era || "all")), function () {
          play("Name it: " + eraName(era), function () { return [B.mapName(era, Math.min(6, BQ.placesFor(era).length))]; }, "play/map");
        }, "map-name")),
        el("h3", { style: "margin-top:16px" }, "Trace the journey"),
        js.length ? el("div.steps", js.map(function (j) {
          return rowBtn(j.title, j.stops.length + " stops · " + bestText("trace:" + j.id), function () {
            play(j.title, function () { return [B.trace(j.id)]; }, "play/map");
          }, "trace-" + j.id);
        })) : el("p.muted", "No journeys in this era.")]);
    },
    timeline: function (main) {
      header(main, "Timeline", "Dates are approximate; contested ones are labelled.", function () { BQ.route(); });
      var era = BQ.ui.era || null;
      BQ.append(main, [el("div.steps",
        rowBtn("The 12 eras", "Put the eras in order · " + bestText("timeline:eras"), function () { play("The 12 eras", function () { return [B.timelineEras()]; }, "play/timeline"); }, "tl-eras"),
        era ? rowBtn("Inside " + I.eras[era].title, "6–8 events from this era · " + bestText("timeline:era:" + era), function () {
          play(I.eras[era].title, function () { return [B.timelineEra(era, 8)]; }, "play/timeline");
        }, "tl-era") : el("div.card.small.muted", "Pick an era above to sort events inside one era."),
        rowBtn("Across the whole Bible", "8 events from different eras · " + bestText("timeline:mixed"), function () { play("Mixed timeline", function () { return [B.timelineMixed(8)]; }, "play/timeline"); }, "tl-mixed"),
        rowBtn("Before or after?", "Rapid-fire, 60 seconds · " + bestText("pairs:" + (era || "all")), function () {
          play("Before or after?", function () { return [B.pairs(era, 25, 60)]; }, "play/timeline");
        }, "tl-pairs"))]);
    },
    tree: function (main) {
      header(main, "Family trees", "Fill the blanks by typing, or switch to the word bank (easy).", function () { BQ.route(); });
      var era = BQ.ui.era || null;
      var ts = BQ.D.trees.filter(function (t) { return !era || t.era === era; });
      BQ.append(main, [ts.length ? el("div.steps", ts.map(function (t) {
        return rowBtn(t.title, t.nodes.length + " people · " + bestText("tree:" + t.id), function () {
          play(t.title, function () { return [B.tree(t.id, Math.min(6, Math.ceil(t.nodes.length / 2)))]; }, "play/tree");
        }, "tree-" + t.id);
      })) : el("p.muted", "No trees in this era.")]);
    },
    whoami: function (main) {
      header(main, "Who am I?", "Five clues, hardest first. Guess early for more points (5 → 1).", function () { BQ.route(); });
      var era = BQ.ui.era || null;
      BQ.append(main, [el("div.steps", rowBtn("Play 5 people", eraName(era) + " · " + bestText("whoami:" + (era || "all")), function () {
        play("Who am I?", function () { return [B.whoami(era, Math.min(5, BQ.cluePeople(era).length))]; }, "play/whoami");
      }, "whoami-start"))]);
    },
    quote: function (main) {
      header(main, "Who said it? / Which book?", "Short quotes from the World English Bible (public domain).", function () { BQ.route(); });
      var era = BQ.ui.era || null;
      BQ.append(main, [el("div.steps",
        rowBtn("Who said it?", "10 quotes, 4 options · " + bestText("quote:who:" + (era || "all")), function () {
          play("Who said it?", function () { return [B.quote(era, "who", 10)]; }, "play/quote");
        }, "quote-who"),
        rowBtn("Which book?", "10 quotes, 4 options · " + bestText("quote:book:" + (era || "all")), function () {
          play("Which book?", function () { return [B.quote(era, "book", 10)]; }, "play/quote");
        }, "quote-book"))]);
    }
  };

  /* ---------- story ---------- */
  function unlocked(n) { return n === 1 || S.era(n - 1).passed; }
  X.story = function (main) {
    var path = el("div.path", { "data-testid": "story-path" });
    BQ.D.eras.forEach(function (e) {
      var st = S.era(e.id), open = unlocked(e.id);
      var cls = st.passed ? ".done" : open ? ".open" : ".locked";
      path.appendChild(el("button.era-node" + cls, { "data-testid": "era-" + e.id, disabled: !open,
        on: { click: function () { if (open) go("era/" + e.id); } } },
        el("span.disc", st.passed ? "✓" : String(e.id)),
        el("span.meta", el("b", e.title), el("span.small.muted", e.subtitle), el("div.row", el("span.small.muted", e.range.length > 60 ? e.range.slice(0, 58) + "…" : e.range),
          st.passed ? BQ.starsEl(st.stars) : !open ? el("span.small", "🔒") : null))));
      if (e.id === 8) path.appendChild(el("button.bridge-node", { "data-testid": "bridge", on: { click: function () { go("bridge"); } } },
        "⋯ ", el("b", "Between the Testaments"), " · about 400 years (background)"));
    });
    BQ.append(main, [el("h1", "Story mode"), el("p.muted", "Walk the Bible's storyline era by era. Read the story, play short lessons, then pass the Era Trial (80%+) to unlock the next era."), path]);
  };
  function strip(cur) {
    return el("div.timeline-strip", { "aria-label": "The 12 eras" }, BQ.D.eras.map(function (e) {
      return el("i" + (e.id === cur ? ".cur" : S.era(e.id).passed ? ".done" : ""), { title: e.title }, String(e.id));
    }));
  }
  function storyCard(e) {
    return el("div.stack.summary-text",
      el("div.row", el("span.pill", e.range), el("span.pill", e.dates)),
      e.dateNote ? el("p.small.muted", e.dateNote) : null,
      strip(e.id),
      e.summary.split("\n\n").map(function (p) { return el("p", p); }),
      el("h3", "Key moments"),
      el("ul.km", e.keyMoments.map(function (k) { return el("li", k.text, " ", BQ.refEl(k.ref)); })),
      el("h3", "Books for this era"),
      el("div.row", BQ.eraBooks(e.id).map(function (b) {
        return el("span.chip", { title: b.note || "" }, b.name + (b.note ? " *" : ""));
      })),
      BQ.eraBooks(e.id).filter(function (b) { return b.note && b.era === e.id; }).map(function (b) { return el("p.small.muted", "* " + b.name + ": " + b.note); }));
  }
  BQ.storyCard = storyCard;
  X.era = function (main, arg) {
    var n = parseInt(arg, 10);
    var e = I.eras[n];
    if (!e) return go("story");
    if (!unlocked(n)) { BQ.toast("Pass the previous era's trial first.", null); return go("story"); }
    var st = S.era(n);
    var lessons = BQ.lessons(n);
    var steps = el("div.steps", { "data-testid": "era-steps" });
    steps.appendChild(el("button.step" + (st.read ? ".done" : ""), { "data-testid": "read-story", on: { click: function () { showStory(); } } },
      el("span.num", st.read ? "✓" : "1"), el("div.grow", el("b", "Read the story"), el("div.small.muted", "Summary, key moments and books"))));
    lessons.forEach(function (l, i) {
      var ok = st.read && (i === 0 || st.lessons[i - 1]);
      steps.appendChild(el("button.step" + (st.lessons[i] ? ".done" : "") + (ok ? "" : ".locked"), { disabled: !ok, "data-testid": "lesson-" + (i + 1),
        on: { click: function () {
          var cfg = { title: e.title + " · Lesson " + (i + 1) + ": " + l.title, kind: "lesson", back: "era/" + n, tasks: l.make(),
            onFinish: function () { S.era(n).lessons[i] = true; S.save(); return null; } };
          BQ.runSession(cfg);
        } } },
        el("span.num", st.lessons[i] ? "✓" : String(i + 2)), el("div.grow", el("b", "Lesson " + (i + 1) + ": " + l.title), el("div.small.muted", "Two short rounds"))));
    });
    var allDone = st.read && lessons.every(function (_, i) { return st.lessons[i]; });
    steps.appendChild(el("button.step" + (st.passed ? ".done" : "") + (allDone ? "" : ".locked"), { disabled: !allDone, "data-testid": "trial",
      on: { click: function () { runTrial(n); } } },
      el("span.num", st.passed ? "✓" : "★"), el("div.grow", el("b", "Era Trial"),
        el("div.small.muted", "About 15 mixed questions · 80% to pass" + (st.best ? " · best " + st.best + "%" : ""))), st.passed ? BQ.starsEl(st.stars) : null));
    BQ.append(main, [el("div.row", el("button.btn.sm.ghost", { on: { click: function () { go("story"); } } }, "← Story")),
      el("h1", n + ". " + e.title), el("p.muted", e.subtitle + " · " + e.range), steps,
      el("p.small.muted", { style: "margin-top:14px" }, "Trials can be retaken any time; your best score counts.")]);
    function showStory() {
      if (!st.read) { st.read = true; S.save(); }
      BQ.modal(el("div", el("h2", e.title), storyCard(e)), { closeText: "Done reading", onClose: function () { BQ.route(); } });
    }
  };
  function runTrial(n) {
    var e = I.eras[n];
    var cfg = { title: e.title + " · Era Trial", kind: "trial", back: "era/" + n, tasks: BQ.trial(n),
      onFinish: function (sum) {
        var st = S.era(n), stars = BQ.starsFor(sum.pct), first = !st.passed;
        st.best = Math.max(st.best || 0, sum.pct);
        st.stars = Math.max(st.stars || 0, stars);
        if (sum.pct >= 80) st.passed = true;
        S.save();
        if (sum.pct < 80) return el("div.feedback.bad", el("b", "Not yet: 80% needed to pass."), el("div", "Retake the trial whenever you're ready, or replay the lessons."));
        return el("div.stack", { "data-testid": "era-passed" },
          el("div.feedback.good", el("b", first ? "Era passed! " : "Passed again. "), BQ.starsEl(stars),
            n < 12 ? el("div", "Era " + (n + 1) + ", " + I.eras[n + 1].title + ", is now unlocked.") : el("div", "You've walked the whole storyline. Keep it fresh with Daily Review.")),
          el("h3", e.title + ": where it fits"), storyCard(e),
          n < 12 ? el("button.btn.primary", { on: { click: function () { BQ.pending = null; go(n === 8 ? "bridge" : "era/" + (n + 1)); } } },
            n === 8 ? "Next: between the Testaments" : "Go to era " + (n + 1)) : null);
      } };
    cfg.again = function () { runTrial(n); };
    BQ.runSession(cfg);
  }
  X.bridge = function (main) {
    var b = BQ.D.bridge;
    BQ.append(main, [el("div.row", el("button.btn.sm.ghost", { on: { click: function () { go("story"); } } }, "← Story")),
      el("h1", b.title), el("div.row", el("span.pill", b.dates), el("span.pill", { style: "background:var(--warn-soft);color:var(--warn)" }, b.label)),
      el("div.card.summary-text", { style: "margin-top:12px" }, b.paragraphs.map(function (p) { return el("p", p); })),
      el("div.row", { style: "margin-top:12px" }, el("button.btn.primary", { on: { click: function () { go("era/9"); } } }, "On to era 9: the life of Jesus"))]);
  };

  /* ---------- stats ---------- */
  X.stats = function (main) {
    var items = S.state.items, ids = Object.keys(items);
    var weak = ids.filter(function (id) { return BQ.items[id] && items[id].s - items[id].c > 0; })
      .sort(function (a, b) { return (items[b].s - items[b].c) - (items[a].s - items[a].c) || items[a].c / items[a].s - items[b].c / items[b].s; }).slice(0, 12);
    function bar(label, frac, testid) {
      return el("div.bar", { "data-testid": testid }, el("span", label), el("div.progress.good", el("i", { style: "width:" + Math.round(frac * 100) + "%" })), el("b", Math.round(frac * 100) + "%"));
    }
    var quizBests = BQ.D.listQuizzes.filter(function (q) { return S.best("list:" + q.id); });
    BQ.append(main, [el("h1", "Your progress"),
      el("div.grid2",
        el("div.card", el("div.small.muted", "Daily streak"), el("div.result-big", { "data-testid": "stat-streak" }, String(S.streak())), el("div.small.muted", "Best " + S.bestStreak() + " days")),
        el("div.card", el("div.small.muted", "Items practised"), el("div.result-big", { "data-testid": "stat-seen" }, String(ids.length)),
          el("div.small.muted", ids.filter(S.mastered).length + " mastered (box 3+) · " + S.state.rounds + " rounds"))),
      el("h2", { style: "margin-top:18px" }, "Mastery by era"), el("p.small.muted", "Share of each era's facts you've answered correctly enough to reach box 3 or higher."),
      el("div.bars.card", BQ.D.eras.map(function (e) { return bar(e.id + ". " + e.title, S.mastery(BQ.itemIdsForEra(e.id)), "mastery-era-" + e.id); })),
      el("h2", { style: "margin-top:18px" }, "Mastery by mode"),
      el("div.bars.card", Object.keys(BQ.MODE_NAMES).map(function (m) { return bar(BQ.MODE_NAMES[m], S.mastery(BQ.itemIdsForMode(m)), "mastery-mode-" + m); })),
      el("h2", { style: "margin-top:18px" }, "Best Sporcle times"),
      quizBests.length ? el("table.list.card", quizBests.map(function (q) {
        var b = S.best("list:" + q.id);
        return el("tr", el("td", q.title), el("td.num", b.score + "/" + b.max), el("td.num", b.timeLeft ? BQ.fmtTime(b.timeLeft) + " left" : "—"));
      })) : el("p.muted", "Play a Name-them-all quiz to set a best."),
      el("h2", { style: "margin-top:18px" }, "Weak items"),
      weak.length ? el("table.list.card", { "data-testid": "weak" }, weak.map(function (id) {
        var it = BQ.items[id], r = items[id];
        return el("tr", el("td", it.label, " ", BQ.refEl(it.ref)), el("td.num", r.c + "/" + r.s + " right"));
      })) : el("p.muted", "No missed items yet.")]);
  };

  /* ---------- settings ---------- */
  X.settings = function (main) {
    var st = S.state.settings;
    function seg(opts, val, onPick, testid) {
      var s = el("div.seg", { "data-testid": testid });
      opts.forEach(function (o) {
        s.appendChild(el("button" + (o[0] === val ? ".on" : ""), { "data-value": String(o[0]), on: { click: function () { onPick(o[0]); BQ.route(); } } }, o[1]));
      });
      return s;
    }
    var file = el("input", { type: "file", accept: "application/json,.json", "data-testid": "import-file", class: "sr" });
    file.addEventListener("change", function () {
      var f = file.files && file.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        var errMsg = S.importText(String(r.result));
        if (errMsg) BQ.toast(errMsg, "bad", 3500);
        else { BQ.applyTheme(); BQ.toast("Progress imported.", "good"); BQ.route(); }
      };
      r.readAsText(f);
    });
    BQ.append(main, [el("h1", "Settings"),
      el("div.card.stack",
        el("div.row", el("b.grow", "Theme"), seg([["auto", "System"], ["light", "Light"], ["dark", "Dark"]], st.theme, function (v) { st.theme = v; S.save(); BQ.applyTheme(); }, "theme")),
        el("div.row", el("b.grow", "Map: ancient region labels"), seg([[true, "On"], [false, "Off"]], st.mapLabels, function (v) { st.mapLabels = v; S.save(); }, "labels")),
        el("div.row", el("b.grow", "Map: modern borders"), seg([[true, "On"], [false, "Off"]], st.mapBorders, function (v) { st.mapBorders = v; S.save(); }, "borders")),
        el("div.row", el("b.grow", "Family trees: start with word bank"), seg([[true, "On"], [false, "Off"]], st.easyTrees, function (v) { st.easyTrees = v; S.save(); }, "easy"))),
      el("h2", { style: "margin-top:18px" }, "Your progress"),
      el("div.card.stack",
        el("p.small.muted", "Progress is saved in this browser (key ", el("code", S.KEY), "). Export it to move it to another device."),
        el("div.row",
          el("button.btn", { "data-testid": "export", on: { click: S.download } }, "⬇ Export progress"),
          el("button.btn", { "data-testid": "import", on: { click: function () { file.click(); } } }, "⬆ Import progress"), file,
          el("button.btn.danger", { "data-testid": "reset", on: { click: function () {
            BQ.confirm("Erase all progress in this browser? This can't be undone (export first if unsure).", "Erase", function () { S.reset(); BQ.toast("Progress erased."); BQ.route(); });
          } } }, "Reset"))),
      el("h2", { style: "margin-top:18px" }, "About"),
      el("div.card.small.stack",
        el("p", "Bible Quest is a memory tool to use alongside reading the Bible, not a replacement for it. Story summaries are neutral retellings; where scholars or traditions disagree (dates, routes, authorship), the game says so."),
        el("p", "Scripture quotations are from the World English Bible (WEB), which is in the public domain. Map data: Natural Earth (public domain). Canon: the 66 books of the Protestant Bible."),
        el("p.muted", "Works offline: everything is inside this one file."))]);
  };
})();
