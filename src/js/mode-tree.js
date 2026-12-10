/* mode-tree.js — family trees with blanks (typing or word bank). */
"use strict";
(function () {
  var el = BQ.el;

  /** opts: { treeId, blanks?: [nodeId], blankCount?, bank?: bool } */
  BQ.modes.tree = function (root, opts, done) {
    var t = BQ.idx.trees[opts.treeId];
    var nodes = {}; t.nodes.forEach(function (n) { nodes[n.id] = n; });
    var blanks = opts.blanks || BQ.sample(t.nodes.map(function (n) { return n.id; }), Math.min(opts.blankCount || 5, t.nodes.length));
    var state = {}; blanks.forEach(function (id) { state[id] = null; }); // null | "got" | "miss"
    var bank = opts.bank != null ? opts.bank : BQ.store.state.settings.easyTrees;
    var selected = null, finished = false, boxEls = {};

    var kids = {}, spouses = {};
    t.nodes.forEach(function (n) {
      if (n.spouseOf) (spouses[n.spouseOf] = spouses[n.spouseOf] || []).push(n);
      else if (n.parent) (kids[n.parent] = kids[n.parent] || []).push(n);
    });
    var roots = t.nodes.filter(function (n) { return !n.parent && !n.spouseOf; });

    var progress = el("span.score", { "data-testid": "progress" });
    var modeSeg = el("div.seg", el("button" + (bank ? "" : ".on"), { on: { click: function () { setBank(false); } } }, "Type"),
      el("button" + (bank ? ".on" : ""), { "data-testid": "bank-toggle", on: { click: function () { setBank(true); } } }, "Word bank"));
    var bankEl = el("div.bank", { "data-testid": "bank" });
    var treeEl = el("div.tree", { "data-testid": "tree" });
    var giveUp = el("button.btn", { "data-testid": "give-up", on: { click: function () { finish(); } } }, "Give up");
    var out = el("div");
    BQ.append(root, [el("div.gamebar", el("span.title", t.title), progress),
      t.note ? el("p.small.muted", t.note) : null,
      el("div.row", { style: "margin-bottom:10px" }, modeSeg, el("span.grow"), BQ.refEl(t.ref)),
      bankEl, el("div.card", { style: "overflow-x:auto" }, treeEl), el("div.row", { style: "margin-top:12px" }, giveUp), out]);

    function upd() {
      var n = blanks.filter(function (id) { return state[id] === "got"; }).length;
      progress.textContent = n + "/" + blanks.length;
      if (!finished && blanks.every(function (id) { return state[id]; })) finish();
    }
    function setBank(b) {
      bank = b; BQ.store.state.settings.easyTrees = b; BQ.store.save();
      modeSeg.children[0].classList.toggle("on", !b); modeSeg.children[1].classList.toggle("on", b);
      renderBank(); renderTree();
    }
    function renderBank() {
      BQ.clear(bankEl);
      if (!bank || finished) return;
      BQ.shuffle(blanks).forEach(function (id) {
        var c = el("button.chip" + (state[id] ? ".used" : ""), { "data-word": id, "data-testid": "word", on: { click: function () {
          if (!selected) { BQ.toast("Tap a blank first, then a name", null, 1400); return; }
          tryFill(selected, nodes[id].name, true);
        } } }, nodes[id].name);
        bankEl.appendChild(c);
      });
    }
    function box(n, cls) {
      var id = n.id;
      if (id in state && !state[id] && !finished) {
        var b = el("span.tbox.blank" + (cls ? "." + cls : "") + (selected === id ? ".sel" : ""), { "data-node": id, "data-testid": "blank" });
        if (bank) {
          b.textContent = "?";
          b.style.minWidth = "5em"; b.style.justifyContent = "center";
          b.addEventListener("click", function () { selected = id; renderTree(); });
        } else {
          var inp = el("input", { type: "text", placeholder: "?", "aria-label": "Name for blank", autocomplete: "off", autocapitalize: "off", spellcheck: "false" });
          inp.addEventListener("input", function () { if (BQ.matchKeys(inp.value, n.keys) === "exact") tryFill(id, inp.value); });
          inp.addEventListener("keydown", function (e) {
            if (e.key === "Enter") { e.preventDefault(); tryFill(id, inp.value, true); }
          });
          inp.addEventListener("focus", function () { selected = id; });
          b.appendChild(inp);
        }
        boxEls[id] = b;
        return b;
      }
      var k = state[id] === "got" ? ".got" : state[id] === "miss" ? ".miss" : "";
      return el("span.tbox" + k + (cls ? "." + cls : ""), { tabindex: 0, role: "button", "data-node": id, on: {
        click: function () { bio(n); }, keydown: function (e) { if (e.key === "Enter") bio(n); } } }, n.name);
    }
    function nodeEl(n) {
      var row = el("div.tn-row", box(n), (spouses[n.id] || []).map(function (s) { return [el("span.amp", "m."), box(s, "spouse")]; }));
      var wrapEl = el("div.tn", row);
      var ch = kids[n.id] || [];
      if (!ch.length) return wrapEl;
      var byMother = ch.some(function (c) { return c.mother; });
      if (ch.length === 1 && !byMother) {
        var chain = el("div.tchain"); chain.appendChild(nodeEl(ch[0])); wrapEl.appendChild(chain);
      } else {
        var kidsEl = el("div.tkids");
        if (byMother) {
          var groups = BQ.uniq(ch.map(function (c) { return c.mother || ""; }));
          groups.forEach(function (m) {
            var g = el("div.tn", el("div.mgroup", m ? "by " + (state[m] === null && !finished ? "?" : nodes[m].name) : "children"));
            var inner = el("div.tkids");
            ch.filter(function (c) { return (c.mother || "") === m; }).forEach(function (c) { inner.appendChild(nodeEl(c)); });
            g.appendChild(inner); kidsEl.appendChild(g);
          });
        } else ch.forEach(function (c) { kidsEl.appendChild(nodeEl(c)); });
        wrapEl.appendChild(kidsEl);
      }
      return wrapEl;
    }
    function renderTree() {
      var focusId = document.activeElement && document.activeElement.closest && document.activeElement.closest("[data-node]");
      focusId = focusId && focusId.getAttribute("data-node");
      BQ.clear(treeEl); boxEls = {};
      roots.forEach(function (r) { treeEl.appendChild(el("div", { style: "margin-bottom:12px" }, nodeEl(r))); });
      if (focusId && boxEls[focusId]) { var i = boxEls[focusId].querySelector("input"); if (i) i.focus(); }
    }
    function tryFill(id, text, explicit) {
      if (finished || state[id]) return;
      var n = nodes[id];
      if (BQ.matchKeys(text, n.keys)) {
        state[id] = "got"; selected = null;
        BQ.toast(n.name + " ✓", "good", 900);
        renderBank(); renderTree(); upd();
        var nextBlank = blanks.filter(function (b) { return !state[b]; })[0];
        if (nextBlank && !bank && boxEls[nextBlank]) boxEls[nextBlank].querySelector("input").focus();
      } else if (explicit) {
        BQ.toast("Not " + text.trim() + (bank ? "" : ". Try again or give up."), "bad", 1300);
        var b = boxEls[id]; if (b) { b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake"); }
      }
    }
    function bio(n) {
      BQ.modal(el("div", el("h3", n.name), el("p", n.bio), BQ.refEl(n.ref),
        n.personId && BQ.idx.people[n.personId] ? el("p.small.muted", BQ.idx.people[n.personId].bio) : null));
    }
    function finish() {
      if (finished) return;
      finished = true;
      blanks.forEach(function (id) { if (!state[id]) state[id] = "miss"; });
      giveUp.disabled = true;
      renderBank(); renderTree(); upd();
      var got = blanks.filter(function (id) { return state[id] === "got"; }).length;
      var items = blanks.map(function (id) { return { id: "tree:" + t.id + ":" + id, ok: state[id] === "got" }; });
      BQ.append(out, [el("div.feedback." + (got === blanks.length ? "good" : got ? "meh" : "bad"),
        el("b", got + " of " + blanks.length + " filled"),
        el("div.small", "Tap any name for a one-line bio and reference."),
        el("div.row", { style: "margin-top:8px" }, el("button.btn.primary", { "data-testid": "continue", on: { click: function () {
          done({ score: got, max: blanks.length, items: items });
        } } }, "Continue")))]);
    }
    renderBank(); renderTree(); upd();
  };
})();
