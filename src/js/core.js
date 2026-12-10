/* core.js — namespace, DOM helpers, answer matching, UI primitives. */
"use strict";
var BQ = (window.BQ = window.BQ || {});
BQ.modes = {};
BQ.screens = {};

/* ---------- DOM ---------- */
BQ.$ = function (sel, root) { return (root || document).querySelector(sel); };
BQ.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
/** el("div.card#x", {attrs, on:{click}}, children...) */
BQ.el = function (spec, attrs) {
  var m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(spec) || [];
  var node = document.createElement(m[1] || "div");
  (m[2] || "").replace(/([.#])([\w-]+)/g, function (_, t, v) {
    if (t === ".") node.classList.add(v); else node.id = v;
  });
  var kids = Array.prototype.slice.call(arguments, 2);
  if (attrs && (typeof attrs !== "object" || attrs.nodeType || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  if (attrs) {
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === "on") Object.keys(v).forEach(function (ev) { node.addEventListener(ev, v[ev]); });
      else if (k === "text") node.textContent = v;
      else if (k === "html") node.innerHTML = v;
      else if (k === "class") node.className += " " + v;
      else if (k === "style") node.setAttribute("style", v);
      else if (k in node && k !== "list" && k !== "form" && typeof v !== "string") node[k] = v;
      else node.setAttribute(k, v === true ? "" : v);
    });
  }
  BQ.append(node, kids);
  return node;
};
BQ.append = function (node, kids) {
  (kids || []).forEach(function (k) {
    if (k == null || k === false) return;
    if (Array.isArray(k)) BQ.append(node, k);
    else node.appendChild(k.nodeType ? k : document.createTextNode(String(k)));
  });
  return node;
};
BQ.clear = function (n) { while (n.firstChild) n.removeChild(n.firstChild); return n; };
BQ.esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };

/* ---------- random ---------- */
BQ.shuffle = function (a) {
  a = a.slice();
  for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
};
BQ.sample = function (a, n) { return BQ.shuffle(a).slice(0, n); };
BQ.pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
BQ.uniq = function (a) { var s = {}; return a.filter(function (x) { return s[x] ? false : (s[x] = true); }); };

/* ---------- answer matching ----------
   Keep `norm` identical to scripts/validate.py `norm`. */
var NUM = { first: "1", "1st": "1", i: "1", second: "2", "2nd": "2", ii: "2", third: "3", "3rd": "3", iii: "3" };
BQ.norm = function (s) {
  s = String(s || "").toLowerCase();
  if (s.normalize) s = s.normalize("NFD").replace(/[̀-ͯ]/g, "");
  s = s.replace(/[’‘'`]/g, "").replace(/&/g, " and ");
  s = s.replace(/[^a-z0-9]+/g, " ").trim();
  if (!s) return "";
  var t = s.split(" ").map(function (w) { return NUM[w] || w; });
  if (t.length > 1 && t[0] === "the") t.shift();
  return t.join(" ");
};
BQ.lev = function (a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 1) return 2;
  var prev = [], cur, i, j;
  for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++) {
    cur = [i];
    for (j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
};
/** typo tolerance: one edit, only for answers of 6+ letters */
BQ.fuzzyEq = function (typed, alias) {
  if (typed === alias) return true;
  if (alias.replace(/ /g, "").length < 6 || typed.replace(/ /g, "").length < 5) return false;
  return BQ.lev(typed, alias) <= 1;
};
/** Build normalised alias lists for answer objects {answer, aliases} */
BQ.keys = function (answer, aliases) {
  return BQ.uniq([answer].concat(aliases || []).map(BQ.norm).filter(Boolean));
};
/** Does typed text match one of `keys`? returns "exact" | "fuzzy" | null */
BQ.matchKeys = function (typed, keys) {
  var t = BQ.norm(typed);
  if (!t) return null;
  if (keys.indexOf(t) >= 0) return "exact";
  for (var i = 0; i < keys.length; i++) if (BQ.fuzzyEq(t, keys[i])) return "fuzzy";
  return null;
};

/* ---------- refs ---------- */
BQ.refEl = function (ref, prefix) {
  if (!ref) return null;
  return BQ.el("span.ref", { title: "World English Bible reference" }, (prefix || "") + ref);
};

/* ---------- toasts / modal ---------- */
BQ.toast = function (msg, kind, ms) {
  var box = BQ.$("#toasts");
  if (!box) return;
  var t = BQ.el("div.toast" + (kind ? "." + kind : ""), { role: "status" }, msg);
  box.appendChild(t);
  while (box.children.length > 3) box.removeChild(box.firstChild);
  setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, ms || 2200);
};
BQ.modal = function (content, opts) {
  opts = opts || {};
  BQ.closeModal();
  var back = BQ.el("div.modal-back", { role: "dialog", "aria-modal": "true" });
  var box = BQ.el("div.modal", content,
    BQ.el("div.row", { style: "margin-top:14px;justify-content:flex-end" },
      (opts.buttons || []).concat([BQ.el("button.btn" + (opts.buttons ? "" : ".primary"), { on: { click: BQ.closeModal }, "data-testid": "modal-close" }, opts.closeText || "Close")])));
  back.appendChild(box);
  back.addEventListener("click", function (e) { if (e.target === back) BQ.closeModal(); });
  document.body.appendChild(back);
  BQ._modal = back;
  BQ._modalClose = opts.onClose || null;
  var f = box.querySelector("button.primary, button");
  if (f) f.focus();
  return box;
};
BQ.closeModal = function () {
  var had = BQ._modal && BQ._modal.parentNode;
  if (had) BQ._modal.parentNode.removeChild(BQ._modal);
  BQ._modal = null;
  var cb = BQ._modalClose; BQ._modalClose = null;
  if (had && cb) setTimeout(cb, 0);
};
BQ.confirm = function (msg, okText, onOk) {
  var ok = BQ.el("button.btn.danger", { on: { click: function () { BQ.closeModal(); onOk(); } } }, okText || "OK");
  BQ.modal(BQ.el("p", msg), { buttons: [ok], closeText: "Cancel" });
};

/* ---------- timers ---------- */
/** Countdown. onTick(secLeft), onEnd(). Returns {stop, left} */
BQ.countdown = function (sec, onTick, onEnd) {
  var end = Date.now() + sec * 1000, stopped = false, id;
  function left() { return Math.max(0, Math.ceil((end - Date.now()) / 1000)); }
  function tick() {
    if (stopped) return;
    var l = left();
    onTick(l);
    if (l <= 0) { stopped = true; clearInterval(id); onEnd(); }
  }
  id = setInterval(tick, 250);
  onTick(sec);
  return { stop: function () { stopped = true; clearInterval(id); return left(); }, left: left };
};
BQ.fmtTime = function (s) { s = Math.max(0, s | 0); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); };

/* ---------- cleanup registry for the running game ---------- */
BQ._cleanups = [];
BQ.onCleanup = function (fn) { BQ._cleanups.push(fn); };
BQ.cleanup = function () {
  var c = BQ._cleanups; BQ._cleanups = [];
  c.forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } });
};

BQ.pct = function (a, b) { return b ? Math.round((100 * a) / b) : 0; };
BQ.starsFor = function (p) { return p >= 97 ? 3 : p >= 90 ? 2 : p >= 80 ? 1 : 0; };
BQ.starsEl = function (n) {
  return BQ.el("span.stars", { "aria-label": n + " of 3 stars" },
    [0, 1, 2].map(function (i) { return BQ.el("span" + (i < n ? "" : ".off"), "★"); }));
};
BQ.icon = function (name) {
  var P = {
    home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
    play: "M7 4v16l13-8z",
    story: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM6 19h13v2H6",
    stats: "M4 20V10m6 10V4m6 16v-7m4 7H2",
    cog: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8.5-3a8.5 8.5 0 0 0-.1-1.3l2-1.5-2-3.4-2.3.9a8 8 0 0 0-2.3-1.3L15.5 3h-4l-.3 2.4a8 8 0 0 0-2.3 1.3l-2.3-.9-2 3.4 2 1.5a8.5 8.5 0 0 0 0 2.6l-2 1.5 2 3.4 2.3-.9a8 8 0 0 0 2.3 1.3l.3 2.4h4l.3-2.4a8 8 0 0 0 2.3-1.3l2.3.9 2-3.4-2-1.5c.1-.4.1-.9.1-1.3z"
  };
  var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor");
  s.setAttribute("stroke-width", "1.8"); s.setAttribute("stroke-linejoin", "round"); s.setAttribute("stroke-linecap", "round");
  s.setAttribute("aria-hidden", "true");
  var p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", P[name] || ""); s.appendChild(p);
  return s;
};
