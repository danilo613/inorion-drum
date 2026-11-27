// アクセス解析（ページ側）。記録するのは、出来事の種類と回数だけ。名前や、鳴らした内容は送らない。
// 端末に置くのは、来たことがある印（id_visited）・最後に来た日（id_lastday）・自分の分を除く印（inorion_exclude_visit）だけ。
// 自分の端末を数えない：一度 ?owner=1 を付けて開く（?owner=0 で戻す）。国別の訪問数の除外と、同じ印を使う。
// 記録に失敗しても、ページの動きは止めない。
(function () {
  const HOSTS = ["inorion-drum.vercel.app"];

  function createStats(env) {
    const quiet = (fn, other) => { try { return fn(); } catch (e) { return other; } };
    const get = (k) => quiet(() => env.storage.getItem(k), null);
    const set = (k, v) => quiet(() => env.storage.setItem(k, v));
    const params = env.location.searchParams || new URLSearchParams(env.location.search);
    let on = false, base = null, shownAt = null, hits = 0, hitSeen = false;
    const seen = {};

    function allowed() { return on && !env.isDev(); }
    function post(e, extra, leaving) {
      if (!allowed()) return;
      quiet(() => {
        const first = seen[e] ? 0 : 1;
        seen[e] = true;
        env.send(JSON.stringify(Object.assign({ e, first, sc: env.scale() }, base, extra)), !!leaving);
      });
    }
    function source() {
      const from = (params.get("from") || "").toLowerCase().replace(/[^a-z0-9_.-]/g, "").slice(0, 24);
      if (from) return from;
      return quiet(() => { const h = new URL(env.referrer).hostname; return h === env.location.hostname ? "" : h; }, "");
    }

    return {
      open() {
        quiet(() => {
          const owner = params.get("owner");
          if (owner === "1") set("inorion_exclude_visit", "1");
          if (owner === "0") quiet(() => env.storage.removeItem("inorion_exclude_visit"));
          if (owner === "1" || (owner !== "0" && get("inorion_exclude_visit") === "1")) return;
          if (!HOSTS.includes(env.location.hostname)) return;
          on = true;
          const today = new Date(env.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);   // 日本の日付
          let visit = "";
          while (visit.length < 12) visit += Math.random().toString(36).slice(2);
          base = { v: visit.slice(0, 12), day: get("id_lastday") === today ? 0 : 1, ret: get("id_visited") ? 1 : 0, src: source(), touch: env.touch ? 1 : 0 };
          set("id_visited", "1");
          set("id_lastday", today);
          shownAt = env.now();
          post("access");
        });
      },
      event(name, extra) { post(name, extra); },
      hit() {
        if (!allowed()) return;
        hits++;
        if (!hitSeen) { hitSeen = true; post("firsthit"); }
      },
      // 裏に回る・離れる。前回からの増えた分だけ送るので、シートの合計がそのまま使える
      hide() {
        if (shownAt === null) return;
        const sec = Math.round((env.now() - shownAt) / 1000), n = hits;
        shownAt = null;
        hits = 0;
        if (sec >= 1 || n) post("end", { sec, hits: n }, true);
      },
      show() { if (on && shownAt === null) shownAt = env.now(); },
    };
  }

  if (typeof module !== "undefined" && module.exports) { module.exports = { createStats }; return; }

  const stats = createStats({
    location: new URL(window.location.href),
    referrer: document.referrer,
    storage: { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v), removeItem: (k) => localStorage.removeItem(k) },
    touch: navigator.maxTouchPoints > 1,
    now: () => Date.now(),
    isDev: () => false,
    scale: () => (typeof currentScale === "string" ? currentScale : ""),   // play.html の選んでいる音階
    send(text, leaving) {
      if (leaving && navigator.sendBeacon && navigator.sendBeacon("/api/log", new Blob([text], { type: "application/json" }))) return;
      fetch("/api/log", { method: "POST", headers: { "Content-Type": "application/json" }, body: text, keepalive: true }).catch(() => {});
    },
  });
  window.inorionStats = stats;
  document.addEventListener("visibilitychange", () => (document.visibilityState === "hidden" ? stats.hide() : stats.show()));
  window.addEventListener("pagehide", () => stats.hide());
  window.addEventListener("pageshow", () => stats.show());
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => stats.open());
  else stats.open();
})();
