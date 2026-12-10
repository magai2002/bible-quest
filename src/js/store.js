/* store.js — persistence (localStorage, versioned key), Leitner SRS, streak, export/import. */
"use strict";
(function () {
  var KEY = "bibleQuest.v1";
  var INTERVALS = [1, 2, 4, 8, 16]; // days for boxes 1..5
  var S = (BQ.store = {});
  S.KEY = KEY;
  S.INTERVALS = INTERVALS;
  S.persistent = true;

  function fresh() {
    return { v: 1, created: Date.now(), settings: { theme: "auto", mapLabels: true, mapBorders: false, easyTrees: false },
      items: {}, bests: {}, story: {}, days: {}, rounds: 0 };
  }

  S.today = function (d) {
    d = d || new Date();
    return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
  };
  S.dayKey = function (n) { return new Date(n * 86400000).toISOString().slice(0, 10); };

  S.valid = function (o) {
    return o && typeof o === "object" && o.v === 1 && o.items && typeof o.items === "object" && !Array.isArray(o.items);
  };
  function upgrade(o) {
    var f = fresh();
    Object.keys(f).forEach(function (k) { if (o[k] == null) o[k] = f[k]; });
    Object.keys(f.settings).forEach(function (k) { if (o.settings[k] == null) o.settings[k] = f.settings[k]; });
    return o;
  }

  S.load = function () {
    var st = null;
    try {
      var raw = window.localStorage.getItem(KEY);
      if (raw) { var o = JSON.parse(raw); if (S.valid(o)) st = upgrade(o); }
      // probe that writes work
      window.localStorage.setItem(KEY + ".probe", "1");
      window.localStorage.removeItem(KEY + ".probe");
    } catch (e) {
      S.persistent = false;
    }
    S.state = st || fresh();
    return S.state;
  };
  S.save = function () {
    try { window.localStorage.setItem(KEY, JSON.stringify(S.state)); S.persistent = true; return true; }
    catch (e) { S.persistent = false; return false; }
  };
  S.reset = function () {
    S.state = fresh();
    try { window.localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    S.save();
  };

  /* ---------- SRS ---------- */
  S.item = function (id) { return S.state.items[id]; };
  /** record one answer for an item id */
  S.record = function (id, ok) {
    if (!id) return;
    var t = S.today();
    var it = S.state.items[id] || (S.state.items[id] = { s: 0, c: 0, b: 0, due: t, last: t });
    it.s++;
    if (ok) { it.c++; it.b = Math.min(5, it.b + 1); }
    else { it.b = 1; }
    it.due = t + INTERVALS[it.b - 1];
    it.last = t;
  };
  S.recordMany = function (results) {
    (results || []).forEach(function (r) { S.record(r.id, r.ok); });
    S.markActive();
    S.state.rounds++;
    S.save();
  };
  S.dueIds = function (known) {
    var t = S.today(), items = S.state.items;
    return Object.keys(items).filter(function (id) {
      return items[id].due <= t && (!known || known[id]);
    }).sort(function (a, b) { return items[a].due - items[b].due || items[a].b - items[b].b; });
  };
  S.mastered = function (id) { var it = S.state.items[id]; return !!(it && it.b >= 3); };
  S.mastery = function (ids) {
    if (!ids.length) return 0;
    return ids.filter(S.mastered).length / ids.length;
  };

  /* ---------- streak ---------- */
  S.markActive = function () { S.state.days[S.dayKey(S.today())] = 1; };
  S.streak = function () {
    var t = S.today(), n = 0;
    if (!S.state.days[S.dayKey(t)]) t--; // today not played yet: streak from yesterday still counts
    while (S.state.days[S.dayKey(t)]) { n++; t--; }
    return n;
  };
  S.bestStreak = function () {
    var keys = Object.keys(S.state.days).sort(), best = 0, run = 0, prev = null;
    keys.forEach(function (k) {
      var d = Math.round(new Date(k + "T00:00:00Z").getTime() / 86400000);
      run = prev != null && d === prev + 1 ? run + 1 : 1;
      best = Math.max(best, run); prev = d;
    });
    return best;
  };

  /* ---------- bests ---------- */
  /** keep best by score fraction, then time left */
  S.setBest = function (key, rec) {
    var b = S.state.bests[key];
    var better = !b || rec.score / rec.max > b.score / b.max ||
      (rec.score / rec.max === b.score / b.max && (rec.timeLeft || 0) > (b.timeLeft || 0));
    if (better) { rec.date = S.dayKey(S.today()); S.state.bests[key] = rec; S.save(); }
    return better;
  };
  S.best = function (key) { return S.state.bests[key]; };

  /* ---------- story ---------- */
  S.era = function (n) {
    return S.state.story[n] || (S.state.story[n] = { read: false, lessons: [], best: 0, stars: 0, passed: false });
  };

  /* ---------- export / import ---------- */
  S.exportJSON = function () {
    return JSON.stringify({ app: "Bible Quest", exported: new Date().toISOString(), key: KEY, data: S.state }, null, 1);
  };
  S.download = function () {
    var blob = new Blob([S.exportJSON()], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "bible-quest-progress-" + S.dayKey(S.today()) + ".json";
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  /** returns error string or null */
  S.importText = function (text) {
    var o;
    try { o = JSON.parse(text); } catch (e) { return "That file isn't valid JSON."; }
    if (o && o.data) o = o.data;
    if (!S.valid(o)) return "That file doesn't look like Bible Quest progress.";
    S.state = upgrade(o);
    S.save();
    return null;
  };
})();
