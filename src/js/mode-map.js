/* mode-map.js — SVG map (pinch/pan via Pointer Events) + Find it / Name it / Trace the journey. */
"use strict";
(function () {
  var el = BQ.el, NS = "http://www.w3.org/2000/svg";
  function sv(tag, attrs) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  var M = BQ.D.map, P = M.proj;
  BQ.project = function (lat, lon) { return [(lon - P.lonMin) * P.cos * P.k, (P.latMax - lat) * P.k]; };
  BQ.unproject = function (x, y) { return [P.latMax - y / P.k, x / (P.cos * P.k) + P.lonMin]; };
  var KM_PER_UNIT = 111.2 / P.k;
  BQ.haversine = function (a, b) {
    var R = 6371, r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  function segDist(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    var t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
    var x = a[0] + t * dx - p[0], y = a[1] + t * dy - p[1];
    return Math.sqrt(x * x + y * y);
  }
  /** km from a lat/lon to a place (its point, or nearest point on its path) */
  BQ.placeDist = function (ll, place) {
    var d = BQ.haversine(ll, [place.lat, place.lon]);
    if (place.path) {
      var p = BQ.project(ll[0], ll[1]);
      var pts = place.path.map(function (q) { return BQ.project(q[0], q[1]); });
      for (var i = 1; i < pts.length; i++) d = Math.min(d, segDist(p, pts[i - 1], pts[i]) * KM_PER_UNIT);
    }
    return d;
  };
  BQ.findPoints = function (km, place) {
    var tol = place.tol || 35, span = 250;
    if (km <= tol) return 100;
    if (km >= tol + span) return 0;
    return Math.round(100 * (1 - (km - tol) / span));
  };

  var REGIONS = [
    ["EGYPT", 27.3, 30.9, 1], ["SINAI", 29.6, 33.9, 0], ["CANAAN", 31.3, 34.55, 0], ["GALILEE", 32.95, 35.25, 2], ["SAMARIA", 32.35, 35.05, 2],
    ["JUDEA", 31.55, 35.05, 2], ["PHILISTIA", 31.55, 34.45, 2], ["PHOENICIA", 33.85, 35.6, 2], ["MOAB", 31.35, 35.85, 2], ["EDOM", 30.45, 35.5, 2],
    ["AMMON", 31.95, 36.1, 2], ["ARAM", 33.9, 37.0, 0], ["ARABIA", 27.5, 40.5, 1], ["MESOPOTAMIA", 34.6, 41.8, 1], ["ASSYRIA", 36.7, 43.6, 0],
    ["BABYLONIA", 31.9, 45.4, 0], ["ELAM", 32.6, 48.3, 0], ["MEDIA", 35.6, 48.2, 0], ["PERSIA", 30.4, 50.0, 0], ["ASIA", 38.7, 28.7, 0],
    ["GALATIA", 39.4, 32.6, 0], ["CAPPADOCIA", 38.7, 35.6, 0], ["CILICIA", 37.1, 35.2, 2], ["PAMPHYLIA", 37.05, 31.1, 2], ["MACEDONIA", 41.0, 22.6, 0],
    ["ACHAIA", 37.6, 22.1, 0], ["ITALIA", 41.4, 14.9, 0], ["CYPRUS", 35.05, 33.2, 2], ["CRETE", 35.25, 24.85, 2], ["GREAT SEA", 34.3, 20.0, 1],
    ["RED SEA", 24.5, 37.0, 1], ["SALT SEA", 31.3, 35.25, 3]
  ];
  var RSIZE = [16, 22, 11, 9];

  /** A pannable/zoomable map in `host`. */
  BQ.MapView = function (host, opts) {
    opts = opts || {};
    var st = BQ.store.state.settings;
    var wrap = el("div.mapwrap", { "data-testid": "map" });
    var svg = sv("svg", { role: "img", "aria-label": "Map of the Bible lands" });
    var gBase = sv("g"), gReg = sv("g"), gMarks = sv("g"), gTop = sv("g");
    gBase.appendChild(sv("rect", { x: -2000, y: -2000, width: P.w + 4000, height: P.h + 4000, fill: "var(--sea)" }));
    gBase.appendChild(sv("path", { d: M.land, class: "land", "vector-effect": "non-scaling-stroke", "stroke-width": 1 }));
    var borders = sv("path", { d: M.borders, class: "mborder", "vector-effect": "non-scaling-stroke", "stroke-width": 1 });
    gBase.appendChild(borders);
    gBase.appendChild(sv("path", { d: M.lakes, class: "lake", "vector-effect": "non-scaling-stroke", "stroke-width": 1 }));
    gBase.appendChild(sv("path", { d: M.rivers, class: "river", "vector-effect": "non-scaling-stroke", "stroke-width": 1.6 }));
    var regionEls = REGIONS.map(function (r) {
      var p = BQ.project(r[1], r[2]);
      var t = sv("text", { x: p[0], y: p[1], class: "rlabel" }); t.textContent = r[0]; t._size = RSIZE[r[3]]; t._lvl = r[3];
      gReg.appendChild(t); return t;
    });
    svg.appendChild(gBase); svg.appendChild(gReg); svg.appendChild(gMarks); svg.appendChild(gTop);
    var prompt = el("div.map-prompt.hidden", { "data-testid": "map-prompt", "aria-live": "polite" });
    var ctl = el("div.map-ctl",
      el("button", { title: "Zoom in", "aria-label": "Zoom in", on: { click: function () { zoomBy(0.6); } } }, "+"),
      el("button", { title: "Zoom out", "aria-label": "Zoom out", on: { click: function () { zoomBy(1 / 0.6); } } }, "−"),
      el("button", { title: "Reset view", "aria-label": "Reset view", on: { click: function () { api.fit(api.home); } } }, "⟲"),
      el("button", { title: "Toggle region labels", "aria-label": "Toggle region labels", on: { click: function () {
        st.mapLabels = !st.mapLabels; BQ.store.save(); applyToggles(); } } }, "Aa"));
    wrap.appendChild(svg); wrap.appendChild(prompt); wrap.appendChild(ctl);
    host.appendChild(wrap);

    var view = { cx: P.w / 2, cy: P.h / 2, upp: 3 }, scaled = [];
    function size() { var r = svg.getBoundingClientRect(); return [Math.max(50, r.width), Math.max(50, r.height)]; }
    function maxUpp() { var s = size(); return Math.max(P.w / s[0], P.h / s[1]) * 1.15; }
    function apply() {
      var s = size();
      view.upp = Math.max(0.12, Math.min(maxUpp(), view.upp));
      var w = s[0] * view.upp, h = s[1] * view.upp;
      // keep the viewport over the map data where possible
      view.cx = w >= P.w ? P.w / 2 : Math.max(w / 2, Math.min(P.w - w / 2, view.cx));
      view.cy = h >= P.h ? P.h / 2 : Math.max(h / 2, Math.min(P.h - h / 2, view.cy));
      svg.setAttribute("viewBox", [view.cx - w / 2, view.cy - h / 2, w, h].map(function (v) { return v.toFixed(2); }).join(" "));
      var u = view.upp;
      scaled.forEach(function (n) {
        if (n._r) n.setAttribute("r", (n._r * u).toFixed(2));
        if (n._fs) { n.setAttribute("font-size", (n._fs * u).toFixed(2)); n.setAttribute("stroke-width", (3 * u).toFixed(2)); if (n._dx != null) { n.setAttribute("x", n._x + n._dx * u); n.setAttribute("y", n._y + n._dy * u); } }
        if (n._sw) n.setAttribute("stroke-width", (n._sw * u).toFixed(2));
      });
      regionEls.forEach(function (t) {
        t.setAttribute("font-size", (t._size * u).toFixed(2));
        // small labels only when zoomed in enough
        t.style.display = !st.mapLabels || (t._lvl >= 2 && u > 0.9) || (t._lvl === 3 && u > 0.5) ? "none" : "";
      });
    }
    function applyToggles() { borders.style.display = st.mapBorders ? "" : "none"; apply(); }
    function zoomAt(f, sx, sy) {
      var s = size(), before = [view.cx + (sx - s[0] / 2) * view.upp, view.cy + (sy - s[1] / 2) * view.upp];
      var nu = Math.max(0.12, Math.min(maxUpp(), view.upp * f));
      view.cx = before[0] - (sx - s[0] / 2) * nu; view.cy = before[1] - (sy - s[1] / 2) * nu; view.upp = nu;
      apply();
    }
    function zoomBy(f) { var s = size(); zoomAt(f, s[0] / 2, s[1] / 2); }

    /* pointer handling: pan with one pointer, pinch with two, tap detection */
    var ptrs = {}, gesture = null, tapCb = null;
    function local(e) { var r = svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    svg.addEventListener("pointerdown", function (e) {
      try { svg.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointer */ }
      ptrs[e.pointerId] = local(e);
      var ids = Object.keys(ptrs);
      if (ids.length === 1) gesture = { start: local(e), t: Date.now(), moved: 0, multi: false };
      else if (gesture) gesture.multi = true;
      e.preventDefault();
    });
    svg.addEventListener("pointermove", function (e) {
      if (!ptrs[e.pointerId]) return;
      var prev = ptrs[e.pointerId], cur = local(e), ids = Object.keys(ptrs);
      if (ids.length === 1) {
        view.cx -= (cur[0] - prev[0]) * view.upp; view.cy -= (cur[1] - prev[1]) * view.upp;
        if (gesture) gesture.moved += Math.abs(cur[0] - prev[0]) + Math.abs(cur[1] - prev[1]);
        ptrs[e.pointerId] = cur; apply();
      } else if (ids.length === 2) {
        var other = ptrs[ids[0] == e.pointerId ? ids[1] : ids[0]];
        var d0 = Math.hypot(prev[0] - other[0], prev[1] - other[1]), d1 = Math.hypot(cur[0] - other[0], cur[1] - other[1]);
        var mid = [(cur[0] + other[0]) / 2, (cur[1] + other[1]) / 2], pmid = [(prev[0] + other[0]) / 2, (prev[1] + other[1]) / 2];
        view.cx -= (mid[0] - pmid[0]) * view.upp; view.cy -= (mid[1] - pmid[1]) * view.upp;
        ptrs[e.pointerId] = cur;
        if (d0 > 0 && d1 > 0) zoomAt(d0 / d1, mid[0], mid[1]); else apply();
      }
    });
    function up(e) {
      if (!ptrs[e.pointerId]) return;
      var cur = local(e);
      delete ptrs[e.pointerId];
      if (Object.keys(ptrs).length === 0 && gesture) {
        var g = gesture; gesture = null;
        if (!g.multi && g.moved < 10 && Date.now() - g.t < 700 && tapCb && e.type === "pointerup") {
          var s = size();
          var x = view.cx + (cur[0] - s[0] / 2) * view.upp, y = view.cy + (cur[1] - s[1] / 2) * view.upp;
          tapCb(x, y, BQ.unproject(x, y));
        }
      }
    }
    svg.addEventListener("pointerup", up);
    svg.addEventListener("pointercancel", up);
    svg.addEventListener("wheel", function (e) {
      e.preventDefault();
      var c = local(e);
      zoomAt(Math.pow(1.0018, e.deltaY), c[0], c[1]);
    }, { passive: false });
    var ro = window.ResizeObserver ? new ResizeObserver(function () { apply(); }) : null;
    if (ro) ro.observe(wrap); else window.addEventListener("resize", apply);
    BQ.onCleanup(function () { if (ro) ro.disconnect(); else window.removeEventListener("resize", apply); });

    var api = {
      svg: svg, wrap: wrap, view: view, home: null,
      onTap: function (fn) { tapCb = fn; },
      prompt: function (html) {
        if (html == null) { prompt.classList.add("hidden"); return; }
        prompt.classList.remove("hidden"); BQ.clear(prompt); BQ.append(prompt, [html]);
      },
      /** fit lat/lon points (array of [lat, lon]) with padding; minSpan in svg units */
      fit: function (pts, minSpan) {
        pts = pts && pts.length ? pts : [[P.latMax, P.lonMin], [P.latMax - P.h / P.k, P.lonMin + P.w / (P.cos * P.k)]];
        var xy = pts.map(function (p) { return BQ.project(p[0], p[1]); });
        var xs = xy.map(function (p) { return p[0]; }), ys = xy.map(function (p) { return p[1]; });
        var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
        var ms = minSpan || 280, w = Math.max(ms, (x1 - x0) * 1.35), h = Math.max(ms * 0.7, (y1 - y0) * 1.35);
        var s = size();
        view.cx = (x0 + x1) / 2; view.cy = (y0 + y1) / 2; view.upp = Math.max(w / s[0], h / s[1]);
        apply();
      },
      clear: function () { BQ.clear(gMarks); BQ.clear(gTop); scaled = []; },
      dot: function (place, cls, r) {
        var p = BQ.project(place.lat, place.lon);
        var c = sv("circle", { cx: p[0], cy: p[1], class: "dot " + (cls || ""), "stroke-width": 1, "data-place": place.id });
        c._r = r || 6; c._sw = 1.5; scaled.push(c); gMarks.appendChild(c); apply(); return c;
      },
      path: function (place, cls) {
        if (!place.path) return null;
        var d = place.path.map(function (q, i) { var p = BQ.project(q[0], q[1]); return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("");
        var n = sv("path", { d: d, class: cls || "ppath" }); n._sw = 5; scaled.push(n); gMarks.insertBefore(n, gMarks.firstChild); apply(); return n;
      },
      label: function (place, text) {
        var p = BQ.project(place.lat, place.lon);
        var t = sv("text", { x: p[0], y: p[1], class: "plabel" }); t.textContent = text || place.name;
        t._fs = 13; t._x = p[0]; t._y = p[1]; t._dx = 8; t._dy = -6; scaled.push(t); gTop.appendChild(t); apply(); return t;
      },
      line: function (a, b, cls, w) {
        var n = sv("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: cls || "route" });
        n._sw = w || 3; scaled.push(n); gMarks.insertBefore(n, gMarks.firstChild); apply(); return n;
      },
      tapMark: function (x, y) {
        var c = sv("circle", { cx: x, cy: y, class: "tap", "stroke-width": 1 }); c._r = 6; c._sw = 2; scaled.push(c); gTop.appendChild(c); apply(); return c;
      },
      pxToUnits: function (px) { return px * view.upp; },
      centerOn: function (lat, lon) { var p = BQ.project(lat, lon); view.cx = p[0]; view.cy = p[1]; apply(); },
      /** client (screen) coordinates of a lat/lon, for tests and tooling */
      clientPoint: function (lat, lon) {
        var p = BQ.project(lat, lon), s = size(), r = svg.getBoundingClientRect();
        return [r.left + s[0] / 2 + (p[0] - view.cx) / view.upp, r.top + s[1] / 2 + (p[1] - view.cy) / view.upp];
      }
    };
    BQ.currentMap = api;
    applyToggles();
    requestAnimationFrame(apply);
    return api;
  };

  function placeOf(id) { return BQ.idx.places[id]; }
  function fb(kind, kids) { return el("div.feedback." + kind, kids); }
  function nextBtn(label, fn) {
    var b = el("button.btn.primary", { "data-testid": "next", on: { click: fn } }, label || "Next");
    setTimeout(function () { b.focus(); }, 30);
    return b;
  }

  /**
   * opts: { sub: "find"|"name"|"trace", placeIds?, journeyId?, title? }
   */
  BQ.modes.map = function (root, opts, done) {
    if (opts.sub === "trace") return trace(root, opts, done);
    var places = opts.placeIds.map(placeOf).filter(Boolean);
    var i = 0, score = 0, results = [];
    var bar = el("div.gamebar", el("span.title", opts.title || (opts.sub === "find" ? "Find it on the map" : "Name the place")),
      el("span.score", { "data-testid": "progress" }, ""));
    var host = el("div");
    var under = el("div");
    BQ.append(root, [bar, host, under]);
    var map = BQ.MapView(host);
    map.home = places.map(function (p) { return [p.lat, p.lon]; });
    map.fit(map.home, opts.sub === "find" ? 320 : 280);
    var answered = false, input = null, tries = 0;

    function progress() { bar.querySelector(".score").textContent = (i + 1) + "/" + places.length; }
    function ask() {
      answered = false; tries = 0;
      map.clear(); BQ.clear(under); progress();
      var p = places[i];
      if (opts.sub === "find") {
        map.prompt(el("span", "Tap: ", el("span", { "data-testid": "find-name" }, p.name)));
        BQ.append(under, [el("p.small.muted", "Pinch or scroll to zoom, drag to pan, tap to answer.")]);
      } else {
        map.prompt("Which place is this?");
        map.dot(p, "hl", 8);
        if (p.path) map.path(p, "ppath");
        map.fit([[p.lat, p.lon]], 520);
        input = el("input.text-input", { type: "text", placeholder: "Type the place name…", autocomplete: "off", autocapitalize: "off",
          spellcheck: "false", "aria-label": "Place name", "data-testid": "answer" });
        var go = el("button.btn.primary", { "data-testid": "submit", on: { click: submitName } }, "Answer");
        var skip = el("button.btn", { "data-testid": "skip", on: { click: function () { reveal(false); } } }, "Reveal");
        input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); submitName(); } });
        BQ.append(under, [el("div.row", { style: "margin-top:10px" }, el("div.grow", input), go, skip)]);
        setTimeout(function () { input.focus({ preventScroll: true }); }, 50);
      }
    }
    function after(kind, headline, p) {
      BQ.append(under, [fb(kind, [el("b", headline), el("div", p.note), el("div.row", BQ.refEl(p.ref),
        p.caveat ? el("span.small.muted", p.caveat) : null), el("div", { style: "margin-top:8px" },
        nextBtn(i + 1 < places.length ? "Next" : "Finish", next))])]);
    }
    function next() {
      i++;
      if (i < places.length) ask();
      else { map.prompt(null); done({ score: Math.round(score * 10) / 10, max: places.length, items: results }); }
    }
    map.onTap(function (x, y, ll) {
      if (opts.sub !== "find" || answered) return;
      answered = true;
      var p = places[i], km = BQ.placeDist(ll, p), pts = BQ.findPoints(km, p);
      score += pts / 100;
      results.push({ id: "place:" + p.id, ok: pts >= 50 });
      var t = BQ.project(p.lat, p.lon);
      if (p.path) map.path(p, "ppath");
      map.line([x, y], t, "tapline", 2);
      map.tapMark(x, y);
      map.dot(p, "target", 7);
      map.label(p);
      BQ.clear(under);
      after(pts >= 90 ? "good" : pts >= 40 ? "meh" : "bad", (pts === 100 ? "Spot on! " : km < 1000 ? Math.round(km) + " km away. " : "Far off. ") + pts + " points", p);
    });
    function submitName() {
      if (answered) return;
      var p = places[i], m = BQ.matchKeys(input.value, p.keys);
      if (m) { reveal(tries === 0 ? 1 : 0.5); return; }
      tries++;
      input.classList.remove("shake"); void input.offsetWidth; input.classList.add("shake");
      if (tries >= 2) reveal(0); else BQ.toast("Not quite. One more try.", "bad");
    }
    function reveal(pts) {
      if (answered) return;
      answered = true;
      var p = places[i];
      pts = pts || 0; score += pts;
      results.push({ id: "place:" + p.id, ok: pts > 0 });
      if (input) input.disabled = true;
      map.label(p);
      after(pts === 1 ? "good" : pts ? "meh" : "bad", (pts ? "Correct: " : "It's ") + p.name, p);
    }
    ask();
  };

  /* ---------- Trace the journey ---------- */
  function trace(root, opts, done) {
    var j = BQ.idx.journeys[opts.journeyId];
    var stops = j.stops.map(placeOf);
    var bar = el("div.gamebar", el("span.title", j.title), el("span.score", { "data-testid": "progress" }, ""));
    var host = el("div"), under = el("div");
    BQ.append(root, [bar, host, under]);
    var map = BQ.MapView(host);
    var ll = stops.map(function (p) { return [p.lat, p.lon]; });
    map.home = ll; map.fit(ll, 300);
    // candidate dots: the journey's stops plus nearby distractors
    var lat0 = Math.min.apply(null, ll.map(function (p) { return p[0]; })) - 1.5, lat1 = Math.max.apply(null, ll.map(function (p) { return p[0]; })) + 1.5;
    var lon0 = Math.min.apply(null, ll.map(function (p) { return p[1]; })) - 1.5, lon1 = Math.max.apply(null, ll.map(function (p) { return p[1]; })) + 1.5;
    // distractors: places from the same era inside the journey's area
    var cands = BQ.uniq(j.stops.concat(BQ.D.places.filter(function (p) {
      return !p.path && p.kind !== "region" && p.era.indexOf(j.era) >= 0 && p.lat > lat0 && p.lat < lat1 && p.lon > lon0 && p.lon < lon1;
    }).map(function (p) { return p.id; })));
    var dots = {};
    cands.forEach(function (id) { dots[id] = map.dot(placeOf(id), "dim", 5.5); });
    var k = 1, score = 0, results = [], hinted = false, busy = false;
    function mark(p) { var d = dots[p.id]; d.setAttribute("class", "dot target"); if (!d._lab) { d._lab = map.label(p); } }
    mark(stops[0]);
    function prompt() {
      bar.querySelector(".score").textContent = (k + 1) + "/" + stops.length;
      map.prompt(el("span", "Stop " + (k + 1) + " of " + stops.length + ": where next?"));
      BQ.clear(under);
      hinted = false;
      BQ.append(under, [el("p.small.muted", "Start: " + stops[0].name + ". Tap the dot for each stop in order."),
        el("div.row", el("button.btn.sm", { "data-testid": "hint", on: { click: function () {
          if (hinted) return; hinted = true; BQ.toast("Next stop: " + stops[k].name, null, 3500);
        } } }, "Hint (half points)"))]);
    }
    map.onTap(function (x, y) {
      if (busy || k >= stops.length) return;
      // snap to nearest candidate dot within ~32px
      var best = null, bd = Infinity;
      cands.forEach(function (id) {
        var p = placeOf(id), q = BQ.project(p.lat, p.lon), d = Math.hypot(q[0] - x, q[1] - y);
        if (d < bd) { bd = d; best = p; }
      });
      if (!best || bd > map.pxToUnits(34)) { BQ.toast("Tap one of the dots", null, 1200); return; }
      var target = stops[k], prev = stops[k - 1];
      var ok = best.id === target.id;
      var pts = ok ? (hinted ? 0.5 : 1) : 0;
      score += pts;
      results.push({ id: "place:" + target.id, ok: ok });
      if (!ok) {
        var wd = dots[best.id]; wd.setAttribute("class", "dot wrong");
        setTimeout(function () { if (wd.getAttribute("class") === "dot wrong") wd.setAttribute("class", "dot dim"); }, 900);
        BQ.toast("That's " + best.name + ". The stop was " + target.name + ".", "bad", 2600);
      } else BQ.toast(target.name + " ✓", "good", 900);
      map.line(BQ.project(prev.lat, prev.lon), BQ.project(target.lat, target.lon), "route", 3);
      mark(target);
      k++;
      if (k < stops.length) prompt();
      else {
        map.prompt(null);
        BQ.clear(under).appendChild(fb(score >= stops.length - 1 - 0.01 ? "good" : "meh", [
          el("b", "Journey complete: " + score + " / " + (stops.length - 1)),
          el("div", j.note), el("div.row", BQ.refEl(j.ref)),
          j.uncertain ? el("div.small.muted", "This route is the traditional one and is uncertain.") : null,
          el("div", { style: "margin-top:8px" }, nextBtn("Finish", function () {
            done({ score: score, max: stops.length - 1, items: results });
          }))]));
      }
    });
    prompt();
  }
})();
