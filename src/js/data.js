/* data.js — index the inlined data and build the item registry used by SRS and stats. */
"use strict";
(function () {
  var D = BQ.D; // set by the build (inlined JSON)
  var I = (BQ.idx = {});
  function index(list) { var m = {}; list.forEach(function (x) { m[x.id] = x; }); return m; }

  I.books = index(D.books);
  I.eras = index(D.eras);
  I.people = index(D.people);
  I.places = index(D.places);
  I.events = index(D.events);
  I.journeys = index(D.journeys);
  I.trees = index(D.trees);
  I.quotes = index(D.quotes);
  I.quizzes = index(D.listQuizzes);
  D.books.sort(function (a, b) { return a.order - b.order; });
  D.eras.sort(function (a, b) { return a.order - b.order; });

  BQ.CAT = { law: "Law", history: "History", poetry: "Poetry & Wisdom", major: "Major Prophets", minor: "Minor Prophets",
    gospels: "Gospels", acts: "Acts", pauline: "Paul's Letters", general: "General Letters", revelation: "Revelation" };
  BQ.MODE_NAMES = { list: "Name-them-all", map: "Map", timeline: "Timeline", tree: "Family trees", whoami: "Who am I?", quote: "Who said it / Which book" };
  var TYPE_MODE = { book: "list", list: "list", place: "map", event: "timeline", tree: "tree", person: "whoami", quote: "quote" };
  BQ.typeMode = function (t) { return TYPE_MODE[t]; };

  BQ.slug = function (s) { return BQ.norm(s).replace(/ /g, "-"); };

  /* ---------- list quizzes: expand items ---------- */
  function bookItem(b) {
    var al = b.aliases.slice();
    if (/^\d /.test(b.name)) al.push(b.name.replace(" ", ""));
    return { answer: b.name, aliases: al, ref: b.abbr + " 1", group: BQ.CAT[b.category], itemId: "book:" + b.id, bookId: b.id };
  }
  BQ.booksWhere = function (f) {
    return D.books.filter(function (b) {
      return Object.keys(f).every(function (k) { return k === "ids" || b[k] === f[k]; }) && (!f.ids || f.ids.indexOf(b.id) >= 0);
    });
  };
  D.listQuizzes.forEach(function (q) {
    if (q.bookFilter) q.items = BQ.booksWhere(q.bookFilter).map(bookItem);
    q.items.forEach(function (it) {
      if (!it.itemId) it.itemId = "lq:" + q.id + ":" + BQ.slug(it.answer);
      it.keys = BQ.keys(it.answer, it.aliases);
    });
    q.shared = (q.sharedAliases || []).map(BQ.norm);
    q.hintMap = {};
    Object.keys(q.hints || {}).forEach(function (k) { q.hintMap[BQ.norm(k)] = q.hints[k]; });
  });
  /** a virtual quiz: the books of one category (used by review & lessons) */
  BQ.bookQuiz = function (title, books) {
    var items = books.map(bookItem);
    items.forEach(function (it) { it.keys = BQ.keys(it.answer, it.aliases); });
    return { id: "books-virtual", title: title, ordered: true, items: items, shared: [], hintMap: {}, showGroups: false, timeLimitSec: 30 + items.length * 8, virtual: true };
  };

  /* ---------- item registry ---------- */
  var R = (BQ.items = {});
  function add(id, type, eras, label, ref, extra) {
    if (R[id]) { R[id].eras = BQ.uniq(R[id].eras.concat(eras || [])); return; }
    var o = { id: id, type: type, eras: (eras || []).slice(), label: label, ref: ref };
    if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
    R[id] = o;
  }
  D.books.forEach(function (b) {
    add("book:" + b.id, "book", BQ.uniq([b.era].concat(b.eras || [])), b.name + " (book #" + b.order + ")", b.abbr + " 1", { bookId: b.id });
  });
  D.listQuizzes.forEach(function (q) {
    if (q.bookFilter) return;
    q.items.forEach(function (it) { add(it.itemId, "list", q.era || [], q.title + ": " + it.answer, it.ref, { quizId: q.id }); });
  });
  D.people.forEach(function (p) {
    if (p.clues && p.clues.length === 5) add("person:" + p.id, "person", p.era, "Who am I: " + p.name, p.ref, { personId: p.id });
  });
  D.places.forEach(function (p) { add("place:" + p.id, "place", p.era, "Map: " + p.name, p.ref, { placeId: p.id }); });
  D.events.forEach(function (e) { add("event:" + e.id, "event", [e.era], "Timeline: " + e.title, e.ref, { eventId: e.id }); });
  D.trees.forEach(function (t) {
    t.nodes.forEach(function (n) {
      add("tree:" + t.id + ":" + n.id, "tree", [t.era], t.title + ": " + n.name, n.ref, { treeId: t.id, nodeId: n.id });
      n.keys = BQ.keys(n.name, n.aliases);
    });
  });
  D.quotes.forEach(function (q) {
    add("quote:" + q.id, "quote", [q.era], "Quote: " + q.ref + (q.speaker ? " (" + q.speaker + ")" : ""), q.ref, { quoteId: q.id });
  });
  BQ.itemIdsForEra = function (n) { return Object.keys(R).filter(function (id) { return R[id].eras.indexOf(n) >= 0; }); };
  BQ.itemIdsForMode = function (m) { return Object.keys(R).filter(function (id) { return TYPE_MODE[R[id].type] === m; }); };

  /* ---------- people ---------- */
  D.people.forEach(function (p) { p.keys = BQ.keys(p.name, p.aliases); });
  BQ.cluePeople = function (era) {
    return D.people.filter(function (p) { return p.clues && p.clues.length === 5 && (!era || p.era.indexOf(era) >= 0); });
  };

  /* ---------- places ---------- */
  D.places.forEach(function (p) { p.keys = BQ.keys(p.name, p.aliases); });
  BQ.placesFor = function (era) { return D.places.filter(function (p) { return !era || p.era.indexOf(era) >= 0; }); };

  /* ---------- events ---------- */
  BQ.eventsFor = function (era) {
    return D.events.filter(function (e) { return !era || e.era === era; }).sort(function (a, b) { return a.seq - b.seq; });
  };
  BQ.pairOk = function (a, b) { return a.seq !== b.seq && (a.era === b.era || (!a.loose && !b.loose)); };
  /** n "before or after?" pairs, optionally limited to an era */
  BQ.makePairs = function (n, era, mustInclude) {
    var pool = BQ.eventsFor(era), out = [], guard = 0, seen = {};
    var base = (mustInclude || []).map(function (id) { return I.events[id]; }).filter(Boolean);
    while (out.length < n && guard++ < 500) {
      var a = base.length ? base.shift() : BQ.pick(pool);
      var cands = pool.filter(function (b) { return BQ.pairOk(a, b); });
      if (!era && !mustInclude) cands = cands.filter(function (b) { return Math.abs(b.era - a.era) <= 3 || Math.random() < 0.3; });
      if (!cands.length) continue;
      var b = BQ.pick(cands), k = [a.id, b.id].sort().join("|");
      if (seen[k]) continue;
      seen[k] = 1;
      out.push(Math.random() < 0.5 ? [a, b] : [b, a]);
    }
    return out;
  };

  /* ---------- quotes ---------- */
  BQ.quotesFor = function (era, variant) {
    return D.quotes.filter(function (q) { return (!era || q.era === era) && (variant !== "who" || q.speaker); });
  };

  /* ---------- quizzes for an era ---------- */
  BQ.quizzesFor = function (era) {
    return D.listQuizzes.filter(function (q) { return !era || !q.era || q.era.indexOf(era) >= 0; });
  };
  BQ.eraBooks = function (n) { return I.eras[n].books.map(function (id) { return I.books[id]; }).sort(function (a, b) { return a.order - b.order; }); };
})();
