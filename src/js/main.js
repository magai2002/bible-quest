/* main.js — boot, theme, chrome, router. */
"use strict";
(function () {
  var el = BQ.el;
  var NAV = [["", "home", "Home"], ["play", "play", "Play"], ["story", "story", "Story"], ["stats", "stats", "Stats"], ["settings", "cog", "Settings"]];

  BQ.applyTheme = function () {
    var t = BQ.store.state.settings.theme;
    var dark = t === "dark" || (t === "auto" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    var b = BQ.$("#theme-btn"); if (b) b.textContent = dark ? "☀" : "☾";
  };

  BQ.route = function () {
    BQ.cleanup();
    BQ.closeModal();
    document.body.classList.remove("in-game");
    var h = (location.hash || "#/").replace(/^#\/?/, "");
    var parts = h.split("/"), name = parts[0] || "home", arg = parts.slice(1).join("/");
    if (name !== "run") BQ.pending = null;
    var main = BQ.clear(BQ.$("main"));
    BQ.$$(".nav button").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-route") === (name === "home" ? "" : name) ||
      (name === "era" || name === "bridge") && b.getAttribute("data-route") === "story"); });
    var fn = BQ.screens[name] || BQ.screens.home;
    try { fn(main, arg); }
    catch (e) {
      if (window.console) console.error(e);
      main.appendChild(el("div.card", el("p", "Something went wrong showing this page."), el("button.btn", { on: { click: function () { location.hash = "#/"; } } }, "Home")));
    }
  };

  function chrome() {
    var nav = el("nav.nav", { "aria-label": "Main" }, NAV.map(function (n) {
      return el("button", { "data-route": n[0], "data-testid": "nav-" + (n[0] || "home"), on: { click: function () { location.hash = "#/" + n[0]; } } },
        BQ.icon(n[1]), el("span", n[2]));
    }));
    var top = el("header.topbar", el("div.topbar-in",
      el("button.brand", { "aria-label": "Bible Quest home", on: { click: function () { location.hash = "#/"; } } },
        el("span", { html: '<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="4" y="5" width="24" height="22" rx="3" fill="var(--accent)"/><path d="M16 9v14M11 13h10" stroke="var(--accent-ink)" stroke-width="2.6" stroke-linecap="round"/></svg>' }),
        "Bible Quest"),
      el("button.btn.sm.ghost#theme-btn", { "aria-label": "Toggle light/dark theme", "data-testid": "theme-toggle", on: { click: function () {
        var st = BQ.store.state.settings;
        var dark = document.documentElement.getAttribute("data-theme") === "dark";
        st.theme = dark ? "light" : "dark"; BQ.store.save(); BQ.applyTheme();
      } } }, "☾"),
      nav));
    document.body.insertBefore(top, document.body.firstChild);
  }

  function boot() {
    BQ.store.load();
    chrome();
    BQ.applyTheme();
    if (window.matchMedia) {
      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      var h = function () { if (BQ.store.state.settings.theme === "auto") BQ.applyTheme(); };
      if (mq.addEventListener) mq.addEventListener("change", h); else if (mq.addListener) mq.addListener(h);
    }
    window.addEventListener("hashchange", BQ.route);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (BQ._modal) { BQ.closeModal(); e.preventDefault(); }
        else if (document.body.classList.contains("in-game")) { var q = BQ.$("[data-testid=quit]"); if (q) q.click(); }
      }
    });
    BQ.route();
    BQ.ready = true;
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
