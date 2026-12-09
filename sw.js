/* Барная книга · service worker. Кеширует только оболочку (index, app.js, app.css, config.js, иконки).
   Запросы к бэкенду (Apps Script, другой домен) и всё чужое не трогает. Стратегия: сначала сеть, при ошибке — кеш.
   Версия кеша — из ?v= в адресе самого sw.js (его ставит index.html из ?v= у app.js). */
"use strict";
const VER = new URL(self.location.href).searchParams.get("v") || "dev";
const CACHE = "bk-shell-" + VER;
const SHELL = ["./", "index.html", "app.js?v=" + VER, "app.css?v=" + VER, "config.js?v=" + VER,
  "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon-180.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("bk-shell-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;  // бэкенд и Telegram — мимо кеша
  const base = new URL("./", self.location.href).pathname;
  const path = u.pathname.slice(base.length);
  const shell = path === "" || /^(index\.html|app\.js|app\.css|config\.js|manifest\.webmanifest|icons\/[^/]+)$/.test(path);
  if (!shell) return;  // calendar.html, vinyl/ и прочее — как раньше
  // no-cache: сверяемся с сервером (304 — дёшево), иначе браузер до 10 минут отдаёт старую страницу из своего кеша GitHub Pages
  const net = r.mode === "navigate" ? fetch(r.url, { cache: "no-cache", credentials: "same-origin" }) : fetch(r, { cache: "no-cache" });
  e.respondWith(net.then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: path !== "app.js" && path !== "app.css" && path !== "config.js" })
    .then(m => m || caches.match(r, { ignoreSearch: true }) || (r.mode === "navigate" ? caches.match("index.html") : undefined))));
});
