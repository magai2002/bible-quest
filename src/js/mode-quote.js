/* mode-quote.js — Who said it? / Which book? (WEB quotes, 4 options). */
"use strict";
(function () {
  var el = BQ.el;

  function speakerOptions(q) {
    var all = BQ.D.quotes.filter(function (x) { return x.speaker; });
    var correct = q.speaker;
    var pool = [];
    [0, 1, 2, 3, 6, 12].some(function (d) {
      all.forEach(function (x) {
        if (Math.abs(x.era - q.era) <= d && x.speaker !== correct && pool.indexOf(x.speaker) < 0) pool.push(x.speaker);
      });
      return pool.length >= 6;
    });
    return BQ.shuffle([correct].concat(BQ.sample(pool, 3)));
  }
  function bookOptions(q) {
    var b = BQ.idx.books[q.book];
    var same = BQ.D.books.filter(function (x) { return x.id !== b.id && x.category === b.category; });
    var era = BQ.D.books.filter(function (x) { return x.id !== b.id && x.testament === b.testament && Math.abs(x.era - b.era) <= 1 && same.indexOf(x) < 0; });
    var rest = BQ.D.books.filter(function (x) { return x.id !== b.id && x.testament === b.testament && same.indexOf(x) < 0 && era.indexOf(x) < 0; });
    var pool = BQ.sample(same, 3);
    if (pool.length < 3) pool = pool.concat(BQ.sample(era, 3 - pool.length));
    if (pool.length < 3) pool = pool.concat(BQ.sample(rest, 3 - pool.length));
    return BQ.shuffle([b.name].concat(pool.map(function (x) { return x.name; })));
  }

  /** opts: { quoteIds: [...], variant: "who"|"book"|"mixed", title? } */
  BQ.modes.quote = function (root, opts, done) {
    var qs = opts.quoteIds.map(function (id) { return BQ.idx.quotes[id]; });
    var i = 0, right = 0, results = [];
    var prog = el("span.score", { "data-testid": "progress" });
    var stage = el("div");
    BQ.append(root, [el("div.gamebar", el("span.title", opts.title || (opts.variant === "book" ? "Which book?" : opts.variant === "who" ? "Who said it?" : "Quotes")), prog), stage]);
    var keyH = null;
    BQ.onCleanup(function () { if (keyH) document.removeEventListener("keydown", keyH); });

    function ask() {
      var q = qs[i];
      var v = opts.variant === "mixed" || !opts.variant ? (q.speaker && Math.random() < 0.5 ? "who" : "book") : opts.variant;
      if (v === "who" && !q.speaker) v = "book";
      var correct = v === "who" ? q.speaker : BQ.idx.books[q.book].name;
      var options = v === "who" ? speakerOptions(q) : bookOptions(q);
      prog.textContent = (i + 1) + "/" + qs.length + " · " + right + " ✓";
      var locked = false;
      var fb = el("div");
      var refSlot = el("span.src", { "data-testid": "quote-src" }, "WEB · reference shown after you answer");
      var btns = options.map(function (o, k) {
        return el("button.choice", { "data-testid": "option", "data-correct": o === correct ? "1" : "0", on: { click: function () { pickIt(k); } } },
          el("span.k", String(k + 1)), o);
      });
      BQ.clear(stage);
      BQ.append(stage, [el("div.card",
        el("div.muted.small", v === "who" ? "Who said (or wrote) this?" : "Which book is this from?"),
        el("p.quote", { "data-testid": "quote" }, q.text), refSlot),
        el("div.choices", { style: "margin-top:12px" }, btns), fb]);
      if (keyH) document.removeEventListener("keydown", keyH);
      keyH = function (e) { var n = parseInt(e.key, 10); if (n >= 1 && n <= btns.length && !locked) btns[n - 1].click(); };
      document.addEventListener("keydown", keyH);

      function pickIt(k) {
        if (locked) return;
        locked = true;
        var ok = options[k] === correct;
        if (ok) right++;
        results.push({ id: "quote:" + q.id, ok: ok });
        btns.forEach(function (b, j) {
          b.disabled = true;
          if (options[j] === correct) b.classList.add("right"); else if (j === k) b.classList.add("wrong");
        });
        BQ.clear(refSlot).appendChild(el("span", "WEB · ", BQ.refEl(q.ref)));
        var who = q.speaker ? q.speaker + ", " : "";
        BQ.append(fb, [el("div.feedback." + (ok ? "good" : "bad"),
          el("b", ok ? "Correct." : "It's " + correct + "."),
          el("div", who + BQ.idx.books[q.book].name + ": " + q.context),
          el("div", { style: "margin-top:8px" }, el("button.btn.primary", { "data-testid": "next", on: { click: function () {
            i++;
            if (i < qs.length) ask();
            else { done({ score: right, max: qs.length, items: results }); }
          } } }, i + 1 < qs.length ? "Next" : "Finish")))]);
        fb.querySelector("[data-testid=next]").focus();
      }
    }
    ask();
  };
})();
