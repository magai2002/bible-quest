/* mode-whoami.js — five clues, hardest first; 5 → 1 points. */
"use strict";
(function () {
  var el = BQ.el;

  /** opts: { personIds: [...], title? } */
  BQ.modes.whoami = function (root, opts, done) {
    var people = opts.personIds.map(function (id) { return BQ.idx.people[id]; });
    var i = 0, total = 0, results = [];
    var prog = el("span.score", { "data-testid": "progress" });
    var stage = el("div");
    BQ.append(root, [el("div.gamebar", el("span.title", opts.title || "Who am I?"), prog), stage]);

    function round() {
      var p = people[i], shown = 1, over = false, guesses = [];
      prog.textContent = (i + 1) + "/" + people.length + " · " + total + " pts";
      var cluesEl = el("ol.clues", { "data-testid": "clues" });
      var ptsEl = el("div.pts", { "aria-label": "points available" });
      var input = el("input.text-input", { type: "text", placeholder: "Who am I?", autocomplete: "off", autocapitalize: "off",
        spellcheck: "false", "aria-label": "Your guess", "data-testid": "answer" });
      var go = el("button.btn.primary", { "data-testid": "submit", on: { click: guess } }, "Guess");
      var more = el("button.btn", { "data-testid": "next-clue", on: { click: function () { reveal(); } } }, "Next clue");
      var fb = el("div");
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); guess(); } });
      BQ.clear(stage);
      BQ.append(stage, [el("div.row", { style: "margin-bottom:8px" }, el("span.muted.small", "Points if you get it now:"), ptsEl),
        cluesEl, el("div.row", { style: "margin-top:12px" }, el("div.grow", input), go, more), fb]);
      draw();
      setTimeout(function () { input.focus(); }, 30);

      function draw() {
        BQ.clear(cluesEl);
        p.clues.forEach(function (c, k) {
          if (k < shown || over) cluesEl.appendChild(el("li", el("span.cn", String(k + 1)), c.text, " ", over ? BQ.refEl(c.ref) : null));
          else cluesEl.appendChild(el("li.hidden-clue", el("span.cn", String(k + 1)), "…"));
        });
        BQ.clear(ptsEl);
        for (var k = 0; k < 5; k++) ptsEl.appendChild(el("i" + (k < 6 - shown && !over ? "" : ".off")));
      }
      // aliases that appear in a revealed clue are not accepted (they'd be a giveaway)
      function keysNow() {
        var txt = p.clues.slice(0, shown).map(function (c) { return BQ.norm(c.text); }).join(" | ");
        var main = BQ.norm(p.name);
        return p.keys.filter(function (k) { return k === main || (" " + txt + " ").indexOf(" " + k + " ") < 0; });
      }
      function guess() {
        if (over) return;
        var v = input.value.trim();
        if (!v) return;
        if (BQ.matchKeys(v, keysNow())) return end(true);
        guesses.push(v);
        input.value = "";
        input.classList.remove("shake"); void input.offsetWidth; input.classList.add("shake");
        if (shown >= 5) return end(false);
        BQ.toast("Not " + v + ". Here's another clue.", "bad", 1500);
        reveal();
      }
      function reveal() {
        if (over) return;
        if (shown >= 5) return end(false);
        shown++; draw();
      }
      function end(ok) {
        over = true;
        var pts = ok ? 6 - shown : 0;
        total += pts;
        results.push({ id: "person:" + p.id, ok: ok });
        input.disabled = true; go.disabled = true; more.disabled = true;
        draw();
        prog.textContent = (i + 1) + "/" + people.length + " · " + total + " pts";
        BQ.append(fb, [el("div.feedback." + (ok ? (pts >= 3 ? "good" : "meh") : "bad"),
          el("b", ok ? "Yes, " + p.name + "! +" + pts : "It was " + p.name + "."),
          el("div", p.bio), BQ.refEl(p.ref),
          el("div", { style: "margin-top:8px" }, el("button.btn.primary", { "data-testid": "next", on: { click: function () {
            i++;
            if (i < people.length) round(); else done({ score: total, max: 5 * people.length, items: results });
          } } }, i + 1 < people.length ? "Next person" : "Finish")))]);
        var nb = fb.querySelector("[data-testid=next]"); if (nb) nb.focus();
      }
    }
    round();
  };
})();
