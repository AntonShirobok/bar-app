/* Бар · Mini App. Без сборки и зависимостей: один файл, экраны рисуются строками. */
"use strict";
const APP_VER = (document.currentScript && (document.currentScript.src.split("v=")[1] || "")) || "dev";  // номер из index.html — видно, свежая ли копия

// В браузере на компьютере скрипт Telegram тоже есть, но без подписи: там tg = null, и всё идёт по-браузерному
// (window.open, confirm, своя кнопка «Назад»), а вход — через бота (WEB, см. «вход с компьютера»).
const TGW = window.Telegram ? window.Telegram.WebApp : null;
const WEB = !(TGW && TGW.initData);
const tg = WEB ? null : TGW;
// Компьютерная раскладка (data-web) — в браузере и только на широком экране (от 760px); на узком — обычная мобильная, как в Telegram.
const WIDE_MQ = WEB ? window.matchMedia("(min-width: 760px)") : null;
const wide = () => !!(WIDE_MQ && WIDE_MQ.matches);
if (WEB) {
  document.documentElement.toggleAttribute("data-web", wide());
  const onWide = () => {
    document.documentElement.toggleAttribute("data-web", wide());
    if (typeof S !== "undefined" && S.me && !S.stack.length && view.dataset.s === "renderHome") go(S.tab);  // главная собирается по-разному
  };
  if (WIDE_MQ.addEventListener) WIDE_MQ.addEventListener("change", onWide); else WIDE_MQ.addListener(onWide);
}
if (tg) { tg.ready(); tg.expand(); document.documentElement.dataset.tg = "1"; }

/** Тема: auto — как в Telegram, light / dark — своя, сильнее телеграмной. Хранится на этом телефоне. */
const THEME_BG = { light: ["#f1f1f4", "#ffffff"], dark: ["#0e0e11", "#1a1a1f"] };
function applyTheme(t, fromUser) {
  const root = document.documentElement;
  if (THEME_BG[t]) root.dataset.theme = t; else delete root.dataset.theme;
  try { if (newLook()) { nlApply(); return; } } catch (e) { /* при запуске S ещё не объявлен */ }  // новый вид красит Telegram сам
  if (!tg || (!THEME_BG[t] && !fromUser)) return;  // «как в Telegram» при запуске — ничего не трогаем
  try {
    const [bg, card] = THEME_BG[t] || ["bg_color", "bg_color"];
    if (tg.setHeaderColor) tg.setHeaderColor(THEME_BG[t] ? bg : "bg_color");
    if (tg.setBackgroundColor) tg.setBackgroundColor(THEME_BG[t] ? bg : "bg_color");
    if (tg.setBottomBarColor) tg.setBottomBarColor(THEME_BG[t] ? card : "bottom_bar_bg_color");
  } catch (e) { /* старый Telegram — только страница */ }
}
let THEME = "auto";
try { THEME = localStorage.getItem("bar:theme") || "auto"; } catch (e) {}
applyTheme(THEME);

const $ = (s, el = document) => el.querySelector(s);
const view = $("#view");
const WD = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const MGEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

const S = { me: null, tab: "home", tk: null, stack: [], sched: { offset: 0, day: null }, menuMode: "bar",
            money: { offset: 0, week: 0 }, tkf: { sheet: 0, q: "", pf: false }, stockAll: false, alFilter: new Set() };

/**
 * Какой это бар — из ссылки: ?s=<id скрипта Google> (заведение на своём скрипте) или ?v=<заведение> (общий сервер
 * «Барная книга», адрес сервера — BAR_CONFIG.SERVER_URL или по умолчанию). Пусто — страница Bus (адрес скрипта из config.js).
 */
const SERVER_URL = String((window.BAR_CONFIG || {}).SERVER_URL || "https://barflysalon.antis1607.workers.dev").replace(/\/+$/, "");
const LINK = (() => {
  const okS = (x) => (/^AKfy[\w-]{20,200}$/.test(x || "") ? x : "");
  const okV = (x) => (/^[a-z0-9][a-z0-9-]{0,40}$/.test(x || "") ? x : "");
  const q = new URLSearchParams(location.search);
  let s = okS(q.get("s")), v = s ? "" : okV(q.get("v"));
  // Иконка на телефоне (PWA) открывает страницу без ?s= / ?v= — тогда берём заведение, с которым открывали в прошлый раз.
  // Ключ по адресу страницы: Bus и заведения живут на одном домене, страницу Bus это не трогает.
  const key = "bar:srv:" + location.pathname;
  try {
    if (s || v) localStorage.setItem(key, v ? "v:" + v : s);
    else if (!(window.BAR_CONFIG || {}).API_URL) {
      const x = localStorage.getItem(key) || "";
      if (x.startsWith("v:")) v = okV(x.slice(2)); else s = okS(x);
    }
  } catch (e) {}
  return { s, v };
})();
/** Заведение на общем сервере (?v=). */
const VENUE = LINK.v;
/** Есть ли у страницы заведение (скрипт или сервер): всё, что раньше зависело от ?s=, работает и для ?v=. */
const SRV = LINK.s || (VENUE ? "v:" + VENUE : "");
/** Хвост ссылки на это же заведение: ?s=… или ?v=… */
const SRV_Q = VENUE ? `?v=${VENUE}` : LINK.s ? `?s=${LINK.s}` : "";

/** Настройки заведения с сервера (S.me.cfg). Нет cfg (старый сервер Bus) — всё как у Bus; у заведения — ничего от Bus. */
const CFG_DEFAULT = SRV ? {
  bar_name: "", modules: {}, checkin_title: "", friends_title: "Друзья", counters: [],
  guest_role: "гость бара", bar_roles: [], waiter_roles: [], closes_at: 1,
} : {
  bar_name: "Bus", modules: {}, checkin_title: "Грязнульки", friends_title: "BusBro",
  counters: [{ key: "highball", title: "Хайболов выпито", icon: "🥃" }, { key: "champagne", title: "Шампейн шауэров", icon: "🍾" }],
  guest_role: "ВИП-гость", bar_roles: [], waiter_roles: [], closes_at: 1,
};
function cfg() { const c = (S.me && S.me.cfg) || {}; return { ...CFG_DEFAULT, ...c, modules: { ...CFG_DEFAULT.modules, ...(c.modules || {}) } }; }
const mod = k => cfg().modules[k] !== false;
/** Право на правку (делегирование админки по таблице прав): владелец — всегда, остальным — по S.me.perms. */
const canEd = k => !!(S.me && (S.me.is_owner || (S.me.perms && S.me.perms[k])));
/**
 * Возможности сервера: S.me.feat = {perms, login, push, venue}. perms — таблица прав, login — вход по почте/паролю, приглашение по почте,
 * сотрудник без Telegram, push; venue — заведение по шаблону (у Bus false: приглашения без ставки и графика, без увольнения).
 * Сервер без feat (старый) — как раньше: у страницы заведения (?s=) всё включено, у Bus — выключено.
 */
/** Заведение по шаблону (feat.venue). У Bus всё, что добавили заведения (редакторы, сток по-новому, ставки, увольнение), скрыто: экран как в miniapp main. */
const venue = () => !!feat().venue;
const feat = () => (S.me && S.me.feat) || { perms: !!SRV, login: !!SRV, push: !!SRV, venue: !!SRV };
/** Как называть гостевую роль коротко («В ВИП») и во множественном числе («ВИП-гости»). */
const guestShort = () => cfg().guest_role === "ВИП-гость" ? "ВИП" : "гости";
const guestPlural = () => cfg().guest_role === "ВИП-гость" ? "ВИП-гости" : cfg().guest_role;

// ---------- утилиты ----------
function h(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function fmt(x) {
  if (x === null || x === undefined || isNaN(x)) return "";
  const a = Math.abs(x);
  let s = a >= 10 ? String(Math.round(x)) : (a < 1 ? x.toFixed(2) : x.toFixed(1));
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s.replace(".", ",") || "0";
}
function money(v) { return v === null || v === undefined ? "—" : Math.round(v).toLocaleString("ru-RU") + " ₽"; }
function hrs(v) { return v === null || v === undefined ? "—" : String(Math.round(v * 100) / 100).replace(".", ","); }
function dt(iso) { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); }
function human(iso) { const d = dt(iso); return `${WD[d.getDay()]}, ${d.getDate()} ${MGEN[d.getMonth()]}`; }
function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("on"); el.classList.remove("undo"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 2600); }
/** Сообщение с кнопкой «Отменить» — для правок, которые сохраняются сразу. */
function toastUndo(t, undo) {
  toast(t);
  const el = $("#toast"), b = document.createElement("button");
  b.textContent = "Отменить";
  b.addEventListener("click", () => { el.classList.remove("on", "undo"); haptic(); undo(); });
  el.append(b);
  el.classList.add("undo");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("on", "undo"), 6000);
}
/** Ушли с экрана — «Отменить» убираем: иначе правка вернётся там, где её уже не видно. */
function undoHide() { const el = $("#toast"); if (el.classList.contains("undo")) el.classList.remove("on", "undo"); }
function haptic(kind = "light") { try { tg && tg.HapticFeedback.impactOccurred(kind); } catch (e) {} }
function setHead(title, sub = "") { $("#title").textContent = title; $("#sub").textContent = sub; const a = $("#headAct"); if (a) a.innerHTML = ""; }
function loading() { view.innerHTML = '<div class="loader"></div>'; }
function empty(icon, text) { return `<div class="empty"><span class="e">${icon}</span>${text}</div>`; }

/** Запрос к Apps Script: POST {action, initData, ...}. text/plain — чтобы браузер не делал лишний preflight. */
/**
 * Адрес скрипта: страница общая для всех заведений, бот кладёт id скрипта заведения в адрес (?s=…).
 * Берём только скрипт Google (script.google.com) — чужой сервер подставить нельзя. Нет ?s= — из config.js.
 */
const API_URL = VENUE ? `${SERVER_URL}/api` : LINK.s ? `https://script.google.com/macros/s/${LINK.s}/exec` : (window.BAR_CONFIG || {}).API_URL;

/** Вход с компьютера: ключ входа на этом компьютере {session, uid} — свой у каждого заведения. */
const WEB_KEY = `bar:web:${SRV ? SRV.slice(-16) : "bus"}`;
let WEBS = null;
try { WEBS = WEB ? JSON.parse(localStorage.getItem(WEB_KEY)) : null; } catch (e) { WEBS = null; }

async function api(action, params = {}) {
  const url = API_URL;
  if (!url) { const err = new Error("Приложение ещё не настроено: нет адреса скрипта в config.js"); err.status = 500; throw err; }
  let r;
  try {
    r = await fetch(url, { method: "POST", redirect: "follow", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, initData: tg && tg.initData ? tg.initData : "", ...(WEB && WEBS ? { session: WEBS.session } : {}), ...params, ...(VENUE ? { venue: VENUE } : {}) }) });
  } catch (e) { throw new Error("Нет связи с сервером. Проверь интернет и попробуй ещё раз."); }
  let j = {};
  try { j = await r.json(); } catch (e) { throw new Error("Сервер ответил странно — попробуй ещё раз через минуту"); }
  if (!j.ok) {
    const err = new Error(j.error || "Ошибка"); err.status = j.status || 500;
    if (WEB && err.status === 401 && WEBS && !/^web_login/.test(action)) { webForget(); renderLogin(j.error); }  // вход закончился или закрыт
    throw err;
  }
  return j.data;
}
function fail(e) { if (S.webOut) return; view.innerHTML = empty("😕", h(e.message)); }  // webOut: уже экран входа

// Кэш на телефоне: экран сразу рисуется из прошлых данных, свежие подтягиваются в фоне.
const UID = (tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.id) || (WEBS && WEBS.uid) || "x";
// Bus и все заведения — на одном адресе (github.io), хранилище у телефона общее: у заведения свой ключ,
// иначе при открытии на миг рисуется кэш Bus. У Bus ключ прежний — его кэш не теряется.
const LS_PREFIX = SRV ? `bar:${SRV.slice(-16)}:${UID}:` : `bar:${UID}:`;
/**
 * Кэш в localStorage своего префикса. Служебный ключ «~i» — когда что записано: при нехватке места
 * (лимит ~5 МБ на всё приложение) выкидываем самые старые записи, а не ломаем работу.
 */
const LS_MAX = 1500000;  // одна запись больше ~1,5 МБ в localStorage не кладём (останется только в памяти)
const LS = {
  get(k) { try { return JSON.parse(localStorage.getItem(LS_PREFIX + k)); } catch (e) { return null; } },
  set(k, v) {
    if (v === null || v === undefined) { this.del(k); return; }
    let j;
    try { j = JSON.stringify(v); } catch (e) { return; }
    if (j.length > LS_MAX) { this.del(k); return; }
    for (let tries = 0; tries < 3; tries++) {
      try { localStorage.setItem(LS_PREFIX + k, j); this.stamp(k); return; }
      catch (e) { if (!this.evict(k)) return; }  // нет места: освобождаем старое и пробуем ещё раз
    }
  },
  del(k) { try { localStorage.removeItem(LS_PREFIX + k); } catch (e) {} },
  stamp(k) {
    try {
      const ix = JSON.parse(localStorage.getItem(LS_PREFIX + "~i") || "{}"); ix[k] = Date.now();
      localStorage.setItem(LS_PREFIX + "~i", JSON.stringify(ix));
    } catch (e) {}
  },
  /** Убрать ~треть самых старых записей своего префикса (кроме «me» и текущей). false — убирать нечего. */
  evict(keep) {
    try {
      const own = [];
      for (let i = 0; i < localStorage.length; i++) { const n = localStorage.key(i); if (n && n.startsWith(LS_PREFIX) && n !== LS_PREFIX + "~i") own.push(n.slice(LS_PREFIX.length)); }
      const ix = JSON.parse(localStorage.getItem(LS_PREFIX + "~i") || "{}");
      const cand = own.filter(k => k !== "me" && k !== keep).sort((a, b) => (ix[a] || 0) - (ix[b] || 0));
      if (!cand.length) return false;
      cand.slice(0, Math.max(1, Math.ceil(cand.length / 3))).forEach(k => { localStorage.removeItem(LS_PREFIX + k); delete ix[k]; });
      localStorage.setItem(LS_PREFIX + "~i", JSON.stringify(ix));
      return true;
    } catch (e) { return false; }
  },
  /** Выход: стереть всё своё (кэш экранов, избранное, метки). */
  clear() {
    try {
      const del = [];
      for (let i = 0; i < localStorage.length; i++) { const n = localStorage.key(i); if (n && n.startsWith(LS_PREFIX)) del.push(n); }
      del.forEach(n => localStorage.removeItem(n));
    } catch (e) {}
    RD.mem = {}; RD.t = {};
  },
};
S.tok = 0; S.nav = 0;
/** Нарисовать из кэша (если есть), запросить свежее и перерисовать, если пользователь ещё на этом экране и данные изменились. */
async function fresh(key, action, params, draw) {
  const tok = ++S.tok, cached = LS.get(key);
  if (cached) draw(cached, true); else loading();
  try {
    const d = await api(action, params);
    LS.set(key, d);
    if (tok === S.tok && JSON.stringify(d) !== JSON.stringify(cached)) draw(d, false);
  } catch (e) {
    if (tok !== S.tok) return;
    if (!cached) fail(e); else toast("Не обновилось: " + e.message);
  }
}

/**
 * Чтение «кэш сначала»: есть прошлый ответ — отдаём сразу, а свежий запрашиваем в фоне; пришло другое и пользователь ещё
 * на том же экране — экран перерисовывается сам (та же функция, уже со свежими данными из кэша). Нет кэша — ждём сервер, как раньше.
 * Ключ кэша учитывает параметры (неделя, id человека). Секретное (коды, сессии, пароли) через rd() не читаем.
 *   opts.key — своё имя в кэше (общее с boot/prefetch);  opts.ttl — не обновлять чаще, мс (по умолчанию 15 с);
 *   opts.live — перерисовать экран, когда пришло другое (только экранам чтения: форма и правка не трогаются);
 *   opts.ok — вернуть false, чтобы не перерисовывать (идёт правка).
 */
const RD = { mem: {}, fly: {}, t: {} };
const RD_NEVER = /^(web_|email_|pass_|push_|tg_link|notg_|admin_pass|admin_invite|login)/;  // секретное и одноразовое — не кэшируем
const rdKey = (action, params) => "r:" + action + (params && Object.keys(params).length ? ":" + JSON.stringify(params) : "");
function curScreen() { return S.stack.length ? S.stack[S.stack.length - 1] : TABFN[S.tab]; }
function typing() { const a = document.activeElement; return !!(a && view.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); }
function rerun() {
  const f = curScreen(); if (!f) return;
  const y = window.scrollY;
  f();
  window.scrollTo(0, y); requestAnimationFrame(() => window.scrollTo(0, y));
}
async function rd(action, params = {}, opts = {}) {
  if (RD_NEVER.test(action)) return api(action, params);
  const key = opts.key || rdKey(action, params), ttl = opts.ttl === undefined ? 15000 : opts.ttl;
  const mem = key.startsWith("r:");  // свои ключи ("menu", "wm0") пишет ещё и fresh() — для них правда только в localStorage
  const cached = mem && RD.mem[key] !== undefined ? RD.mem[key] : LS.get(key);
  const load = () => RD.fly[key] || (RD.fly[key] = api(action, params).then(d => { if (mem) RD.mem[key] = d; LS.set(key, d); RD.t[key] = Date.now(); return d; })
    .finally(() => { delete RD.fly[key]; }));
  if (cached === null || cached === undefined) return load();
  if (mem) RD.mem[key] = cached;
  if (!RD.fly[key] && Date.now() - (RD.t[key] || 0) > ttl) {
    const nav = S.nav, before = JSON.stringify(cached);
    load().then(d => {
      if (nav !== S.nav || JSON.stringify(d) === before) return;
      if (!opts.live || typing() || (opts.ok && !opts.ok())) return;
      rerun();
    }).catch(e => {
      if (e && (e.status === 403 || e.status === 404)) { delete RD.mem[key]; LS.del(key); }
      else if (nav === S.nav && !/Нет связи/.test(e.message || "")) toast("Не обновилось: " + e.message);
    });
  }
  return cached;
}
/** Пометить «устарело»: при следующем чтении ответ запросится заново (но показан будет прежний). */
function rdStale(...prefixes) { Object.keys(RD.t).forEach(k => { if (prefixes.some(p => k.startsWith("r:" + p) || k === p)) RD.t[k] = 0; }); }
/** Положить ответ в кэш чтения (после записи, которая вернула свежие данные). */
function rdPut(action, params, d, key) { key = key || rdKey(action, params); if (key.startsWith("r:")) RD.mem[key] = d; LS.set(key, d); RD.t[key] = Date.now(); }
/** Забыть кэш чтения (после записи, которая его меняет): rdDrop("tk"), rdDrop("admin_") — по началу действия. */
function rdDrop(...prefixes) {
  const hit = k => prefixes.some(p => k.startsWith("r:" + p) || k === p);
  Object.keys(RD.mem).filter(hit).forEach(k => delete RD.mem[k]);
  Object.keys(RD.t).filter(hit).forEach(k => delete RD.t[k]);
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) { const n = localStorage.key(i); if (n && n.startsWith(LS_PREFIX) && hit(n.slice(LS_PREFIX.length))) localStorage.removeItem(n); }
  } catch (e) {}
}

// ---------- навигация ----------
const TABFN = {};  // вкладка → функция экрана (заполняется ниже: функции объявлены позже)
function go(tab) {
  undoHide();
  if (S.tab !== tab) S.mEd = false;  // правка меню не переезжает на другие вкладки
  S.tab = tab; S.stack = []; S.pos = []; S.nav++;
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  nlLens(tab);
  if (newLook()) nlPaint(cfg().accent);  // ушли из настроек, не сохранив цвет, — вернуть сохранённый
  backBtn();
  window.scrollTo(0, 0);
  const fn = TABFN[tab] || (Object.assign(TABFN, { home: renderHome, schedule: renderSchedule, menu: renderMenu, more: renderMore, bar: renderBar, vinyl: renderVinyl, admin: renderAdmin }), TABFN[tab]);
  view.dataset.s = fn.name;  // экран — для раскладки на компьютере (app.css, «компьютер»)
  fn();
}
/** Где остановились на каждом экране под открытым: S.pos[глубина] — прокрутка. «Назад» возвращает на то же место. */
S.pos = [];
/**
 * Вернуть прокрутку. Экран может дорисовываться (загрузка, свежие данные), поэтому место держим до 3 с —
 * пока человек сам не тронул экран и не ушёл дальше.
 */
function scrollBack(y) {
  if (!newLook()) return;  // бары на прежнем виде — как раньше
  if (!(y > 0)) { window.scrollTo(0, 0); return; }
  const nav = S.nav, till = Date.now() + 3000, evs = ["touchstart", "pointerdown", "wheel", "keydown"];
  let off = false;
  const stop = () => { off = true; evs.forEach(t => window.removeEventListener(t, stop, true)); };
  evs.forEach(t => window.addEventListener(t, stop, { capture: true, passive: true }));
  const step = () => {
    if (off) return;
    if (nav !== S.nav || Date.now() > till) { stop(); return; }
    const to = Math.min(y, document.documentElement.scrollHeight - window.innerHeight);
    if (Math.abs(window.scrollY - to) > 1) window.scrollTo(0, to);
    requestAnimationFrame(step);
  };
  step();
}
function push(fn) { undoHide(); S.pos[S.stack.length] = window.scrollY; S.stack.push(fn); S.nav++; backBtn(); window.scrollTo(0, 0); view.dataset.s = fn.name; fn(); }
function replaceTop(fn) { S.stack[S.stack.length - 1] = fn; S.nav++; view.dataset.s = fn.name; fn(); }
function back() { undoHide(); S.stack.pop(); const y = S.pos[S.stack.length] || 0; S.nav++; backBtn(); if (newLook()) nlPaint(cfg().accent); const f = S.stack[S.stack.length - 1]; if (f) { view.dataset.s = f.name; f(); } else go(S.tab); scrollBack(y); }
function backBtn() {
  const wb = document.getElementById("webBack");
  if (wb) wb.hidden = !S.stack.length;
  if (!tg) return;
  if (S.stack.length) tg.BackButton.show(); else tg.BackButton.hide();
}
if (tg) tg.BackButton.onClick(back);

/** Свайп вправо — назад, как в приложениях телефона. Не мешает каруселям, полям ввода и прокрутке. */
(function swipeBack() {
  let x0 = 0, y0 = 0, dx = 0, on = false, locked = false;
  const SKIP = ".wcar, .vn-row, input, textarea, select, [data-noswipe], #tabs, .sheet";  // слушаем весь экран, не только плитки
  document.addEventListener("touchstart", e => {
    on = false; locked = false; dx = 0;
    if (!S.stack.length || e.touches.length !== 1 || e.target.closest(SKIP)) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; on = true;
  }, { passive: true });
  document.addEventListener("touchmove", e => {
    if (!on) return;
    const ddx = e.touches[0].clientX - x0, ddy = e.touches[0].clientY - y0;
    if (!locked) {
      if (Math.abs(ddx) < 10 && Math.abs(ddy) < 10) return;
      if (ddx <= 0 || Math.abs(ddy) > Math.abs(ddx)) { on = false; return; }  // вертикальная прокрутка или влево
      locked = true; view.classList.add("swiping");
    }
    dx = Math.max(0, ddx);
    view.style.transform = `translateX(${dx}px)`;
    view.style.opacity = String(1 - Math.min(dx / window.innerWidth, 1) * .4);
  }, { passive: true });
  const end = () => {
    if (!on || !locked) { on = false; return; }
    on = false;
    view.classList.remove("swiping"); view.classList.add("swipe-back");
    const go = dx > Math.min(110, window.innerWidth * .28);
    view.style.transform = go ? `translateX(${window.innerWidth}px)` : "";
    view.style.opacity = go ? "0" : "";
    setTimeout(() => {
      view.classList.remove("swipe-back"); view.style.transform = ""; view.style.opacity = "";
      if (go && S.stack.length) { haptic(); back(); }
    }, 180);
  };
  document.addEventListener("touchend", end);
  document.addEventListener("touchcancel", end);
})();
$("#tabs").addEventListener("click", e => { if (e.currentTarget.dataset.dragged) return; const b = e.target.closest("button[data-tab]"); if (b) { haptic(); go(b.dataset.tab); } });
function onAct(e) {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const fn = ACT[el.dataset.act];
  if (!fn) return;
  haptic();
  const r = fn(el.dataset, el, e);
  // большие формы (сохранить техкарту, график, меню…): кнопка сразу «Сохраняю…» и не нажимается дважды; вернулась — как была
  if (SAVE_ACT.test(el.dataset.act) && el.tagName === "BUTTON" && !el.children.length && r && typeof r.then === "function") {
    const t = el.textContent;
    if (!el.disabled) { el.disabled = true; el.textContent = "Сохраняю…"; }
    Promise.resolve(r).catch(() => {}).then(() => { if (el.isConnected && el.textContent === "Сохраняю…") { el.textContent = t; el.disabled = false; } });
  }
}
const SAVE_ACT = /^(tkeSave|skSave|spSave|ssSave|srSave|sprSave|bmSave|kiSave|invCreate|stSave|aRatesSave|aSaveEmail|aSaveUser|aNm|nameSave|passSave)$/;
view.addEventListener("click", onAct);
$("#headAct") && $("#headAct").addEventListener("click", onAct);  // кнопки в шапке (избранное винила)
const ACT = {};

// ================= ГЛАВНАЯ =================
function firstName() {
  const n = (S.me.name || S.me.tg_name || "").trim().split(/\s+/)[0];
  return n || "";
}

/** Кольцо «ставка / процент от продаж» — из чего зарплата. Чаевые сюда не входят. Подписи рядом, чтобы читалось и без цвета. */
function donut(split) {
  const R = 34, C = 2 * Math.PI * R, a = C * split.base_pct / 100;
  return `<div class="split">
    <svg viewBox="0 0 88 88" width="88" height="88" role="img" aria-label="Ставка ${split.base_pct}%, процент от продаж ${split.pct_pct}%">
      <circle cx="44" cy="44" r="${R}" fill="none" stroke="var(--c-tips)" stroke-width="12"/>
      <circle cx="44" cy="44" r="${R}" fill="none" stroke="var(--c-base)" stroke-width="12"
        stroke-dasharray="${a} ${C - a}" transform="rotate(-90 44 44)"/>
    </svg>
    <div class="legend">
      <div><span class="dot" style="background:var(--c-base)"></span>${split.oklad ? "Оклад" : "Ставка"} <b>${split.base_pct}%</b><div class="muted small num">${money(split.base)}</div></div>
      <div><span class="dot" style="background:var(--c-tips)"></span>Процент <b>${split.pct_pct}%</b><div class="muted small num">${money(split.pct)}</div></div>
    </div></div>`;
}

async function renderHome() {
  setHead(firstName() ? `Привет, ${firstName()}` : "Главная", human(S.me.today));
  headMe();
  if (S.booting) { const c = LS.get("dash"); if (c) drawHome(c); else loading(); return; }  // главную принесёт boot
  fresh("dash", "dashboard", {}, drawHome);
}
/** Новый вид: профиль открывается кружком справа вверху (главная и «Ещё»), личные настройки — внутри него. */
const meOn = () => newLook() && !S.me.is_guest;
function headMe() {
  if (newLook() && $("#headAct")) $("#headAct").innerHTML = `<button class="nl-ava" data-act="open" data-s="profile" aria-label="Профиль">${h(initialsOf(S.me.name || firstName()))}</button>`;
}
function initialsOf(name) {
  const w = String(name || "").replace(/[^\p{L}\s]/gu, " ").trim().split(/\s+/);
  return ((w[0] || "?")[0] + (w[1] ? w[1][0] : "")).toUpperCase();
}
const num0 = v => parseFloat(String(v || "").replace(/\s/g, "").replace(",", ".")) || 0;

/** Главная: смена → деньги месяца → неделя → быстрые действия → бар → кто сегодня. */
function drawHome(d) {
  S.dash = d;
  let html = "";

  // 1. ближайшая смена — цветная карточка
  const nl = newLook();
  if (d.next && nl) {
    html += nlHero(d);
  } else if (d.next) {
    const n = d.next, when = n.day === d.today ? "сегодня" : n.day === addDaysIso(d.today, 1) ? "завтра" : human(n.day);
    const team = n.team || [];
    html += `<div class="card hero2 tapcard" data-act="openSchedule" role="button" aria-label="Открыть график"><div class="row between small"><span>Ближайшая смена · ${h(when)}</span><span aria-hidden="true">График ›</span></div>
      <div class="row between" style="align-items:flex-end;margin-top:2px"><div class="hero-time num">${n.no_end ? `с ${n.start}` : `${n.start}–${n.end}`}</div>
      <div class="small">${hrs(n.hours)} ч${n.station ? ` · точка ${h(n.station)}` : ""}</div></div>
      ${team.length ? `<div class="ava-row">${team.slice(0, 4).map(t => `<span class="ava-s" title="${h(t)}">${h(initialsOf(t))}</span>`).join("")}
        <span class="small">${team.length > 4 ? `и ещё ${team.length - 4}` : "с тобой"}</span></div>` : ""}</div>`;
  } else if (!mod("schedule")) {
    // график выключен — карточки смены нет
  } else if (S.me.schedule_name) {
    html += nl ? nlNote("sun", "Ближайших смен нет", "В графике пока пусто — загляни позже", 'data-act="openSchedule"')
      : `<div class="card">${empty("🌴", "Ближайших смен в графике нет")}</div>`;
  } else {
    html += nl ? nlNote("calendar", "Графика пока нет", "Владелец ещё не связал тебя с графиком")
      : `<div class="card">${empty("🙈", "Владелец ещё не связал тебя с графиком")}</div>`;
  }

  // на компьютере — две колонки: слева деньги, дела и бар; справа неделя и кто на смене (без пустот между рядами)
  const top = html, parts = [];
  html = "";
  const toL = () => { if (html) parts.push(["L", html]); html = ""; }, toR = () => { if (html) parts.push(["R", html]); html = ""; };

  // 1б. смена по шагам — в день смены, если раздел включён (лента заменяет плитки «Записать часы» и «Сток»)
  if (d.flow && modOn("shiftflow")) { html += flowCard(d.flow); toL(); }

  // 2. деньги за месяц: сумма, полоса «ставка / процент», плитки
  if (d.month && payOn()) html += mpCard(d);
  else if (d.month) {
    const m = d.month, x = m.row;
    const sp = m.split, basePct = sp ? sp.base_pct : 100;
    const done = d.month_shifts !== undefined ? d.month_shifts - d.month_left : null;
    html += `<div class="card"><div class="row between small muted"><span>${h(m.title)} · ${x ? (m.live ? "зарплата сейчас" : "зарплата к выплате") : "предварительно"}</span>
      ${m.prev_title ? `<span class="link" data-act="moPrev">${h(m.prev_title)} ›</span>` : ""}</div>`;
    if (x) {
      html += `<div class="big num" style="margin:2px 0 8px">${money(x.total)}</div>
        <div class="mbar"><i style="width:${basePct}%;background:var(--c-base)"></i><i style="width:${100 - basePct}%;background:var(--c-tips)"></i></div>
        <div class="legend2 small muted"><span><span class="dot" style="background:var(--c-base)"></span>${x.rate >= 5000 ? "оклад" : "ставка"} ${money(sp ? sp.base : 0)}</span>
        <span><span class="dot" style="background:var(--c-tips)"></span>${sp && sp.pct ? `процент ${money(sp.pct)}` : m.live ? "процент — ждём продажи" : "процент 0"}</span></div>
        ${x.deduct ? `<div class="small muted">Вычет −${money(x.deduct)}</div>` : ""}`;
    } else {
      html += `<div class="big num" style="margin:2px 0 4px">${m.estimate ? "≈" + money(m.estimate) : hrs(m.hours) + " ч"}</div>
        <div class="small muted">${m.estimate ? `по ставке за ${hrs(m.hours)} ч, без процента` : `отработано ${h(m.source || "")}`}</div>`;
    }
    html += `<div class="kpis"><div><small>Часы</small><b class="num">${hrs(x ? x.hours : m.hours)}</b></div>
      <div><small>Чаевые</small><b class="num">${m.tips ? money(m.tips.sum).replace(/\s?₽$/, "") : "—"}</b></div>
      <div><small>Смен</small><b class="num">${done !== null ? `${done} / ${d.month_shifts}` : "—"}</b></div></div></div>`;
  }

  // 2б. официант: свой месяц — ставка × часы и свои чаевые
  if (d.waiter) html += waiterCard(d.waiter);
  if (d.waiter_weeks && d.waiter_weeks.length) html += waiterWeeksHtml(d.waiter_weeks);
  toL();

  // 3. неделя: к выдаче и столбики по дням
  if (d.week && d.week.me && S.me.can_hours) {
    html += weekCarouselHtml(d.week);
  } else if (!S.me.tips_name && S.me.can_hours) {
    html += nl ? nlNote("wallet", "Деньги", "Появятся, когда владелец свяжет тебя с таблицей чаевых")
      : `<div class="card muted small">Деньги появятся, когда владелец свяжет тебя с таблицей чаевых.</div>`;
  }
  toR();

  // 4. быстрые действия
  const qa = [];
  if (d.waiter) qa.push(`<div class="card tapcard qa" data-act="wDay"><span class="qa-ic">💵</span><b>Чаевые за смену</b><small class="muted">и время, если не как в графике</small></div>`);
  if (S.me.can_hours && mod("hours")) qa.push(`<div class="card tapcard qa" data-act="hoursForm"><span class="qa-ic">🕒</span><b>Записать часы</b><small class="muted">за смену</small></div>`);
  if (d.stock_to_make !== undefined && mod("stock") && S.me.role === "бармен" && !venue()) {  // Bus: плитка «Заготовки», как было
    qa.push(`<div class="card tapcard qa" data-act="openStock"><span class="qa-ic">🧪</span><b>Заготовки</b>
    <small style="color:${d.stock_to_make ? "var(--warn)" : "var(--ok)"}">${d.stock_to_make ? `нужно ${d.stock_to_make} поз.` : "всё есть"}</small></div>`);
  } else if (d.stock_to_make !== undefined && mod("stock") && S.me.role === "бармен") {
    const mk = d.stock_to_make, od = d.stock_to_order || 0;  // у заведений: заготовки (в техкартах) и покупное (заказ); у Bus — одним счётчиком
    if (cards() && mod("tk")) qa.push(`<div class="card tapcard qa" data-act="openPrep"><span class="qa-ic">🧪</span><b>Заготовки</b>
    <small style="color:${mk ? "var(--warn)" : "var(--ok)"}">${mk ? `сделать ${mk}` : "всё есть"}</small></div>`, `<div class="card tapcard qa" data-act="openStock"><span class="qa-ic">📦</span><b>Сток</b>
    <small${od ? ' style="color:var(--warn)"' : ' class="muted"'}>${od ? `заказать ${od}` : "остатки"}</small></div>`);
    const txt = d.stock_to_order === undefined ? (mk ? `нужно ${mk} поз.` : "всё есть")
      : [mk ? `сделать ${mk} ${plural(mk, "заготовку", "заготовки", "заготовок")}` : "", od ? `заказать ${od}` : ""].filter(Boolean).join(" · ") || "всё есть";
    if (!(cards() && mod("tk"))) qa.push(`<div class="card tapcard qa" data-act="openStock"><span class="qa-ic">📦</span><b>Сток</b>
    <small style="color:${mk || od ? "var(--warn)" : "var(--ok)"}">${txt}</small></div>`);
  }
  if (d.flow && modOn("shiftflow")) qa.length = d.waiter ? 1 : 0;  // часы и сток — шаги ленты
  if (qa.length) html += `<div class="qa-grid ${qa.length === 1 ? "one" : ""}">${qa.join("")}</div>`;
  toL();

  // 5. бар сейчас — одной строкой
  if (d.bar && mod("checkin") && nl) {
    const titles = d.bar.counter_titles || cfg().counters, cn = d.bar.counters || {};
    html += `<div class="nl-list"><button class="nl-cell" data-act="openBar"><span class="nl-sq">${nlSvg("glass")}</span><span class="nl-tx"><b>${h(cfg().checkin_title)}</b>
      <small>отметились ${d.bar.total}${titles.length ? " · " + titles.map(t => `${t.icon} ${(cn[t.key] || 0).toLocaleString("ru-RU")}`).join(" · ") : ""}</small></span><span class="nl-chev">${nlSvg("right")}</span></button></div>`;
  } else if (d.bar && mod("checkin")) {
    const titles = d.bar.counter_titles || cfg().counters, cn = d.bar.counters || {};
    html += `<div class="card tapcard row between" data-act="openBar"><div><div class="small muted">${h(cfg().checkin_title)} · отметились ${d.bar.total}</div>
      ${titles.length ? `<div style="font-weight:600">${titles.map(t => `${t.icon} ${(cn[t.key] || 0).toLocaleString("ru-RU")}`).join(" · ")}</div>` : ""}</div><span class="chev"></span></div>`;
  }
  toL();

  // 6. кто сегодня
  if (d.today_team && d.today_team.length) {
    const groups = {};
    d.today_team.forEach(p => (groups[p.section] = groups[p.section] || []).push(p));
    html += nl ? `<div class="card"><div class="nl-lbl"><span>Сегодня на смене</span>${mod("schedule") ? `<span class="link" data-act="openSchedule">График ›</span>` : ""}</div>
      ${Object.entries(groups).map(([sec, ps]) => `<div class="nl-sect">${h(sec)}</div>${ps.map(p => `<div class="nl-who ${p.me ? "me" : ""}"><span class="nl-av">${h(initialsOf(p.name))}</span>
        <span class="grow">${p.me ? "<b>Ты</b>" : h(p.name)}</span><span class="num">${p.start ? "с " + h(p.start) : ""}</span></div>`).join("")}`).join("")}</div>`
    : `<div class="card"><h2>Сегодня на смене</h2>${Object.entries(groups).map(([sec, ps]) => `<div class="muted small" style="margin-top:6px">${h(sec)}</div>
      <div class="chips wrap">${ps.map(p => `<span class="chip ${p.me ? "on" : ""}">${h(p.name)} <span class="num">${p.start}</span></span>`).join("")}</div>`).join("")}</div>`;
  }
  toR();
  const side = x => parts.filter(p => p[0] === x).map(p => p[1]).join("");
  html = top + (wide() && parts.length ? `<div class="hcol">${side("L")}</div><div class="hcol">${side("R")}</div>` : parts.map(p => p[1]).join(""));
  if (d.errors && d.errors.length) html += `<div class="muted small" style="text-align:center">Не всё загрузилось: ${h(d.errors.join("; "))}</div>`;
  view.innerHTML = html;
  initWeekCarousel();
}
function addDaysIso(iso, n) { const x = dt(iso); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; }
/** Новый вид: карточка ближайшей смены как в прототипе — метка «через N ч», крупное время, кто с тобой. */
function nlHero(d) {
  const n = d.next, today = n.day === d.today, team = n.team || [];
  const when = today ? "Сегодня" : n.day === addDaysIso(d.today, 1) ? "Завтра" : human(n.day);
  let tag = "";
  if (today && n.start) {
    const now = new Date(), [hh, mm] = n.start.split(":").map(Number), left = hh * 60 + mm - (now.getHours() * 60 + now.getMinutes());
    tag = left > 0 ? (left >= 60 ? `через ${Math.round(left / 60)} ч` : `через ${left} мин`) : "идёт";
  }
  return `<div class="card nl-hero tapcard" data-act="openSchedule" role="button" aria-label="Открыть график">
    <div class="nl-lbl"><span>${h(when)} · смена</span>${tag ? `<span class="nl-tag">${tag}</span>` : `<span>График ›</span>`}</div>
    <div class="nl-time num">${n.no_end ? `с ${n.start}` : `${n.start}–${n.end}`}</div>
    <div class="small">${hrs(n.hours)} ч${n.station ? ` · ${h(n.station)}` : ""}</div>
    ${team.length ? `<div class="nl-meta"><span class="nl-avs">${team.slice(0, 4).map(t => `<span class="nl-av" title="${h(t)}">${h(initialsOf(t))}</span>`).join("")}</span>
      <span class="small">с тобой ещё ${team.length}</span></div>` : ""}</div>`;
}
const nlSvg = k => `<svg class="nl-ic" viewBox="0 0 24 24" aria-hidden="true">${k === "right" ? '<path d="m9 6 6 6-6 6"/>' : k === "left" ? '<path d="m15 6-6 6 6 6"/>' : NL_TILE[k]}</svg>`;
/** Новый вид: спокойная строка-пояснение с иконкой вместо большого эмодзи. */
const nlNote = (ic, t, sub, attr = "") => `<div class="card nl-note ${attr ? "tapcard" : ""}" ${attr}><span class="nl-sq">${nlSvg(ic)}</span><div><b>${h(t)}</b><small>${h(sub)}</small></div></div>`;
ACT.openStock = () => push(renderStock);
ACT.openSchedule = () => go("schedule");
ACT.moHistory = () => push(renderMoneyHistory);
ACT.moPrev = () => { S.money.offset = -1; push(renderMoneyHistory); };

// ================= ШАГИ СМЕНЫ И ВХОДЯЩИЕ (раздел shiftflow) =================
// Лента смены на главной (данные — d.flow из dashboard), «Входящие» управляющего и настройка шагов.
// Отметки — сразу на экране, на сервер следом; не сохранилось — откат и тост.
const FL_EMO = { check: "✅", play: "🔑", glass: "🍸", cup: "☕", flask: "🧪", box: "📦", cart: "🛒", clock: "🕒", sun: "☀️", moon: "🌙", inbox: "📥" };
const FL_COL = { check: "#2fae80", play: "#e8743b", glass: "#e2557a", cup: "#c9803c", flask: "#2fae80", box: "#6c7cf0", cart: "#3c9ad9", clock: "#e8a72c", sun: "#e8a72c", moon: "#a56cf0", inbox: "#3c9ad9" };
const FL_AT = ["s:-60", "s:-45", "s:-30", "s:-20", "s:-10", "s:0", "s:30", "s:60", "s:120", "s:240", "e:-120", "e:-60", "e:-30", "e:-15", "e:0", "e:15", "e:30"];
const flDur = m => (m >= 60 ? `${Math.floor(m / 60)} ч` : "") + (m % 60 ? `${m >= 60 ? " " : ""}${m % 60} мин` : "");
function flAtLabel(at) {
  const [w, m0] = String(at || "s:0").split(":"), m = +m0, a = w === "s" ? "начала" : "конца";
  return m === 0 ? (w === "s" ? "в начале смены" : "в конце смены") : m < 0 ? `за ${flDur(-m)} до ${a}` : `через ${flDur(m)} после ${a}`;
}
/** Бета-раздел: только явно включённый (старый скрипт заведения о нём не знает — modules без ключа). */
const modOn = k => cfg().modules[k] === true;
const tasksOn = () => feat().tasks === true;  // «Задачи на смену»: сервер ставит задачу сразу с днём и адресатом и шлёт оповещения
const canFlow = () => modOn("shiftflow") && (S.me.is_owner || canEd("edit_flow"));

/** Дни недели и общие отметки шага — только сервер, приславший feat.flow_days (скрипт Google их не хранит). */
const alOn = () => feat().al === true;  // аллергены напитков правятся в приложении, фильтр отделяет непроверенное — только на общем сервере
const glossOn = () => feat().gloss === true;  // сноски правятся в приложении, раздела «Соусы» в меню нет — только на общем сервере
const flDays = () => feat().flow_days === true;
const FL_WD = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];

/** Карточка «Смена по шагам» на главной. */
function flowCard(f) {
  const st = f.steps || [], done = st.filter(x => x.done).length;
  const now = new Date(); let nm = now.getHours() * 60 + now.getMinutes(); if (nm < 6 * 60) nm += 1440;
  const nowLine = `<div class="fl-now"><span>сейчас ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}</span><i></i></div>`;
  let nowPut = false, rows = "";
  st.forEach(x => {
    if (!nowPut && x.m > nm) { rows += nowLine; nowPut = true; }
    const open = (f.only || S.flOpen === x.id) && x.list && x.list.length, listDone = (x.list || []).filter(i => i.done).length;
    let sub = "", tap = "";
    if (x.tasks) { sub = `от управляющего · ${listDone} из ${x.list.length}`; tap = `data-act="flOpen" data-id="${h(x.id)}"`; }
    else if (x.task) sub = x.task === "me" ? "от управляющего · тебе" : `от управляющего · любой на смене${x.done_by ? ` · сделал(а) ${h(x.done_by)}` : ""}`;
    else if (x.auto === "hours") { sub = "отметь время — часы запишутся"; if (S.me.can_hours && mod("hours")) tap = `data-act="hoursForm"`; }
    else if (x.auto === "prep") { const n = (S.dash || {}).stock_to_make; sub = n ? `сделать ${n} ${plural(n, "заготовку", "заготовки", "заготовок")}` : "что сделать по стоку"; if (mod("stock")) tap = `data-act="${cards() && mod("tk") ? "openPrep" : "openStock"}"`; }
    else if (x.auto === "stock") { const n = (S.dash || {}).stock_to_order; sub = n ? `пересчитать · заказать ${n}` : "пересчитать остатки"; if (mod("stock")) tap = `data-act="${cntOn() ? "cntOpen" : "openStock"}"`; }
    else if (x.list && x.list.length) { sub = `${x.team ? "вместе" : "чек-лист"} · ${listDone} из ${x.list.length}`; tap = `data-act="flOpen" data-id="${h(x.id)}"`; }
    else sub = x.team ? (x.done && x.done_by ? `сделал(а) ${h(x.done_by)}` : "сделает любой на смене") : "отметь, когда сделано";
    rows += `<div class="fl-row ${x.done ? "ok" : ""}"><span class="fl-t num">${h(x.t)}</span>
      <span class="fl-pill" style="--c:${FL_COL[x.ic] || "var(--accent)"}" aria-hidden="true">${x.done ? "✓" : FL_EMO[x.ic] || "•"}</span>
      <${tap ? "button" : "div"} class="fl-tx ${x.task || x.tasks ? "from" : ""}" ${tap} ${tap.includes("flOpen") ? `aria-expanded="${!!open}"` : ""}><b>${h(x.n)}</b><small>${sub}</small></${tap ? "button" : "div"}>
      <button class="fl-ck" data-act="flMark" data-id="${h(x.id)}" role="checkbox" aria-checked="${!!x.done}" aria-label="${h(x.n)}: ${x.done ? "сделано" : "не сделано"}">${x.done ? "✓" : ""}</button></div>
      ${open ? `<div class="fl-ol">${x.list.map((it, i) => `<button class="fl-oi ${it.done ? "on" : ""}" data-act="flItem" data-id="${h(x.id)}" data-i="${i}" role="checkbox" aria-checked="${!!it.done}"><span class="fl-ob">${it.done ? "✓" : ""}</span><span>${h(it.t)}${it.by && (x.tasks || (x.team && it.done)) ? `<small class="muted"> · ${h(it.by)}</small>` : ""}</span></button>`).join("")}</div>` : ""}`;
  });
  if (!nowPut && st.length && !f.only) rows += nowLine;
  return `<div class="card fl"><div class="row between small muted"><span>${f.only ? "Мои задачи на сегодня" : "Смена по шагам"}</span><span class="num">${done} из ${st.length}</span></div>
    <div class="fl-prog"><i style="width:${st.length ? done / st.length * 100 : 0}%"></i></div>
    <div class="fl-list">${rows}</div>
    ${f.edit ? `<div class="small" style="margin-top:8px"><span class="link" data-act="open" data-s="inbox">${tasksOn() ? "Задачи на смену" : "Входящие"}</span> · <span class="link" data-act="open" data-s="flowEd">Настроить шаги</span></div>` : ""}</div>`;
}
const flStep = id => ((S.dash || {}).flow || { steps: [] }).steps.find(x => x.id === id);
function flRedraw() { LS.set("dash", S.dash); if (curScreen() === renderHome) drawHome(S.dash); }
/** Отметить на экране сразу, на сервер — следом; не вышло — вернуть как было. */
async function flSend(undo, action, params) {
  flRedraw();
  try { await api(action, params); }
  catch (e) { undo(); flRedraw(); toast("Не сохранилось: " + e.message); }
}
const flMe = () => String((S.me || {}).name || "").trim().split(/\s+/)[0];
function flRecalc(x) { if (x.list && x.list.length && !x.auto) x.done = x.list.every(i => i.done); }
ACT.flOpen = ds => { S.flOpen = S.flOpen === ds.id ? null : ds.id; drawHome(S.dash); };
ACT.flItem = ds => {
  const x = flStep(ds.id); if (!x) return;
  const it = x.list[+ds.i], was = it.done, wasStep = x.done;
  it.done = !was; flRecalc(x);
  if (x.team && it.done) it.by = flMe();
  if (x.done && !wasStep) { S.flOpen = null; toast(x.tasks ? "Поручения выполнены" : `${x.n} — готово`); }
  if (x.tasks) return flSend(() => { it.done = was; x.done = wasStep; }, "flow_task", { id: it.id, on: !was });
  return flSend(() => { it.done = was; x.done = wasStep; }, "flow_mark", { step: x.id, item: +ds.i, on: !was });
};
ACT.flMark = async ds => {
  const x = flStep(ds.id); if (!x) return;
  const on = !x.done, was = x.done, prev = (x.list || []).map(i => i.done);
  x.done = on; (x.list || []).forEach(i => { if (x.team && on && !i.done) i.by = flMe(); i.done = on; });
  if (x.team && on) x.done_by = flMe();
  if (on) toast(x.task ? "Готово — управляющий увидит" : x.tasks ? "Поручения выполнены" : "Готово");
  const undo = () => { x.done = was; (x.list || []).forEach((i, k) => i.done = prev[k]); };
  if (x.tasks) {  // поручения — каждое отдельно (их немного)
    flRedraw();
    try { for (const i of x.list) await api("flow_task", { id: i.id, on }); }
    catch (e) { undo(); flRedraw(); toast("Не сохранилось: " + e.message); }
    return;
  }
  if (x.task) return flSend(undo, "flow_task", { id: x.id.slice(2), on });
  if (x.list && x.list.length && !x.auto) return flSend(undo, "flow_mark", { step: x.id, items: x.list.map((_, k) => k), on });
  return flSend(undo, "flow_mark", { step: x.id, on });
};

// ---------- Входящие управляющего ----------
async function renderInbox() {
  if (tasksOn()) return renderTasks();
  setHead("Входящие", "накидай задачи — потом раздай на смену");
  S.inb = S.inb || { open: null };
  const nav = S.nav; if (!S.inb.d) loading();
  try { const d = await rd("admin_inbox", {}, { live: true, ok: () => !S.inb.open }); if (nav !== S.nav) return; S.inb.d = d; drawInbox(); }
  catch (e) { if (nav === S.nav) fail(e); }
}
function inWhoOpts(x, d) {
  return `<option value="bar" ${x.who === "bar" ? "selected" : ""}>Смена бара — сделает любой</option><option value="kitchen" ${x.who === "kitchen" ? "selected" : ""}>Кухня</option>`
    + d.staff.map(p => `<option value="${p.id}" ${String(x.who) === String(p.id) ? "selected" : ""}>${h(p.name)}${p.role ? " · " + h(p.role) : ""}</option>`).join("");
}
function drawInbox() {
  if (tasksOn()) return drawTasks();
  const b = S.inb, d = b.d; if (!d) return;
  const it = x => {
    const open = b.open === x.id, dn = x.done;
    const meta = !x.day ? "не раздано" : `${h(x.who_name || "")} · ${x.at ? flAtLabel(x.at) : "в любое время"}`;
    return `<div class="in-row ${dn ? "done" : ""}"><div class="in-hd"><span class="in-b" aria-hidden="true">${dn ? "✓" : ""}</span>
      <button class="fl-tx" data-act="inOpen" data-id="${h(x.id)}" aria-expanded="${open}"><b>${h(x.t)}</b><small>${dn ? `сделано · ${h(dn.by)}, ${h(dn.at)}` : meta}</small></button></div>
      ${!x.day ? `<div class="in-q"><button class="chip" data-act="inDay" data-id="${h(x.id)}" data-d="today">Сегодня</button><button class="chip" data-act="inDay" data-id="${h(x.id)}" data-d="tomorrow">Завтра</button></div>` : ""}
      ${open ? `<div class="in-body">
        <label class="small muted">Задача<input class="f" data-chg="inT" data-id="${h(x.id)}" value="${h(x.t)}" maxlength="120"></label>
        <div class="small muted">День</div><div class="seg three">${[["", "Не раздано"], ["today", "Сегодня"], ["tomorrow", "Завтра"]].map(([k, t]) =>
          `<button class="${(x.day === d.today ? "today" : x.day === d.tomorrow ? "tomorrow" : x.day ? "other" : "") === k ? "on" : ""}" data-act="inDay" data-id="${h(x.id)}" data-d="${k}">${t}</button>`).join("")}</div>
        ${x.day ? `<label class="small muted">Кому<select class="f" data-chg="inWho" data-id="${h(x.id)}">${inWhoOpts(x, d)}</select></label>
          <label class="small muted">Когда<select class="f" data-chg="inAt" data-id="${h(x.id)}"><option value="">В любое время на смене</option>${FL_AT.map(o => `<option value="${o}" ${o === x.at ? "selected" : ""}>${flAtLabel(o)}</option>`).join("")}</select></label>` : ""}
        <div class="row" style="gap:8px">${dn ? `<button class="btn sm ghost" data-act="inUndo" data-id="${h(x.id)}">Вернуть в работу</button>` : ""}<button class="btn sm danger" data-act="inDel" data-id="${h(x.id)}">Удалить</button></div>
      </div>` : ""}</div>`;
  };
  const grp = (t, l, emp) => `<h2 class="in-h">${t}</h2>` + (l.length ? `<div class="card in-list">${l.map(it).join("")}</div>` : `<div class="muted small" style="margin:0 4px 10px">${emp}</div>`);
  const items = d.items, un = items.filter(x => !x.day), td = items.filter(x => x.day === d.today), tm = items.filter(x => x.day === d.tomorrow),
    old = items.filter(x => x.day && x.day < d.today);
  const ord = l => l.slice().sort((a, b2) => !!a.done - !!b2.done);
  view.innerHTML = `<div class="row" style="gap:8px;margin-bottom:6px"><input class="f" id="inNew" placeholder="Что сделать? Например «Проверить лёд»" maxlength="120" aria-label="Новая задача" style="flex:1">
      <button class="btn sm" data-act="inAdd" style="flex:none;padding:10px 14px">Добавить</button></div>
    ${grp(`Не раздано · ${un.length}`, un, "Пусто — всё роздано.")}
    ${grp(`Сегодня · сделано ${td.filter(x => x.done).length} из ${td.length}`, ord(td), "На сегодня задач нет.")}
    ${grp(`Завтра · ${tm.length}`, tm, "На завтра пока ничего.")}
    ${old.length ? grp(`Не сделано раньше · ${old.length}`, old, "") : ""}
    <div class="muted small" style="margin:6px 4px">Задача со временем встаёт в ленту смены в нужное место, без времени — в общий шаг «Поручения». Кто сделал и когда — видно здесь.</div>`;
  const n = $("#inNew"); n.addEventListener("keydown", e => { if (e.key === "Enter") ACT.inAdd(); });
}
function inPut(x) { const l = S.inb.d.items, i = l.findIndex(y => y.id === x.id); if (i >= 0) l[i] = x; else l.unshift(x); rdDrop("admin_inbox"); drawInbox(); }
async function inSet(id, params, msg) {
  try { const x = await api("admin_inbox_set", Object.assign({ id }, params)); inPut(x); if (msg) toast(typeof msg === "function" ? msg(x) : msg); }
  catch (e) { toast(e.message); drawInbox(); }
}
ACT.inAdd = async () => {
  const n = $("#inNew"), t = n.value.replace(/\s+/g, " ").trim(); if (!t) { n.focus(); return; }
  n.value = "";
  try { inPut(await api("admin_inbox_add", { t })); const m = $("#inNew"); if (m) m.focus(); }
  catch (e) { toast(e.message); }
};
ACT.inOpen = ds => { S.inb.open = S.inb.open === ds.id ? null : ds.id; drawInbox(); };
ACT.inDay = ds => inSet(ds.id, { day: ds.d }, x => x.day ? `На ${ds.d === "today" ? "сегодня" : "завтра"} · ${x.who_name}` : "Вернули во входящие");
ACT.inUndo = ds => inSet(ds.id, { undo: true }, "Снова в работе");
ACT.inDel = async ds => {
  const x = S.inb.d.items.find(y => y.id === ds.id); if (!x) return;
  try { await api("admin_inbox_del", { id: ds.id }); S.inb.d.items = S.inb.d.items.filter(y => y !== x); S.inb.open = null; rdDrop("admin_inbox"); drawInbox(); toast(`Удалено: ${x.t}`); }
  catch (e) { toast(e.message); }
};
const CHG = {};
CHG.inT = el => { const v = el.value.replace(/\s+/g, " ").trim(); if (!v) { drawInbox(); return; } inSet(el.dataset.id, { t: v }, "Сохранено"); };
CHG.tsWho = el => { S.inb.nw.who = el.value; drawInbox(); };
CHG.tsAt = el => { S.inb.nw.at = el.value; };
CHG.tsDate = el => { if (!el.value) return; if (el.dataset.id) return inSet(el.dataset.id, { day: el.value }, x => `На ${tsDay(S.inb.d, x.day)} · ${x.who_name}`); S.inb.nw.day = el.value; drawInbox(); };
CHG.tsNote = async el => {
  const on = el.checked;
  try { S.inb.d.notify = (await api("admin_inbox_notify", { on })).notify; rdDrop("admin_inbox"); toast(on ? "Буду присылать" : "Больше не присылаю"); }
  catch (e) { el.checked = !on; toast(e.message); }
};
CHG.inWho = el => inSet(el.dataset.id, { who: el.value }, x => `Кому: ${x.who_name}`);
CHG.inAt = el => inSet(el.dataset.id, { at: el.value }, el.value ? flAtLabel(el.value) : "В любое время на смене");
view.addEventListener("change", e => { const t = e.target.closest("[data-chg]"); if (t && CHG[t.dataset.chg]) CHG[t.dataset.chg](t); });

// ---------- «Задачи на смену» (сервер с feat.tasks): поставить сразу, несделанное не теряется, оповещения в бот ----------
const isoAdd = (d, n) => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
const tsDay = (d, day) => !day ? "без дня" : day === d.today ? "сегодня" : day === d.tomorrow ? "завтра" : `${FL_WD[(new Date(day + "T12:00:00").getDay() + 6) % 7]} ${day.slice(8)}.${day.slice(5, 7)}`;
/** Не сделано к сегодняшнему дню — для счётчика в «Админе». */
const tsOver = d => d.items.filter(x => x.day && x.day < d.today && !x.done).length;
const tsStub = () => { const d = S.inb && S.inb.d; if (!d || !d.today) return "Раздать и проверить"; const o = tsOver(d), t = d.items.filter(x => x.day === d.today && !x.done).length;
  return o ? `<b>${o}</b> не сделано` : t ? `на сегодня: ${t}` : "Раздать и проверить"; };
async function renderTasks() {
  setHead("Задачи на смену");
  S.inb = S.inb || { open: null };
  S.inb.nw = S.inb.nw || { t: "", day: "today", who: "bar", at: "" };
  const nav = S.nav; if (!S.inb.d) loading();
  const here = () => S.inb.open || (document.activeElement && view.contains(document.activeElement));
  try { const d = await rd("admin_inbox", {}, { live: true, ok: () => !here() }); if (nav !== S.nav) return; S.inb.d = d; if (S.inb.nw.day > "0" && S.inb.nw.day < d.today) S.inb.nw.day = "today"; drawInbox(); }
  catch (e) { if (nav === S.nav) fail(e); }
}
const tsIso = (d, k) => k === "today" ? d.today : k === "tomorrow" ? d.tomorrow : k;
/** Предупреждение: по графику у человека в этот день смены нет. */
function tsOff(d, who, day) {
  const w = (d.work || {})[tsIso(d, day)], p = d.staff.find(x => String(x.id) === String(who));
  return w && p && w[String(who)] === false ? `<div class="small ts-warn">⚠ По графику ${h(p.name)} ${tsDay(d, tsIso(d, day)).replace(/^(\S+ )?(?=\d)/, "")} не работает. Задачу увидит, но на смене его не будет.</div>` : "";
}
function tsDays(d, cur, act, id) {
  const k = cur === d.today ? "today" : cur === d.tomorrow ? "tomorrow" : cur, own = !["today", "tomorrow", ""].includes(k), a = `data-act="${act}"${id ? ` data-id="${h(id)}"` : ""}`;
  return `<div class="ts-days">${[["today", "Сегодня"], ["tomorrow", "Завтра"]].map(([x, t]) => `<button class="chip ${k === x ? "on" : ""}" aria-pressed="${k === x}" ${a} data-d="${x}">${t}</button>`).join("")}
    <label class="chip ts-date ${own ? "on" : ""}">${own ? tsDay(d, k) : "Дата"}<input type="date" min="${d.today}" value="${own ? k : ""}" data-chg="tsDate" data-id="${h(id || "")}" aria-label="Выбрать дату"></label>
    <button class="chip ${k === "" ? "on" : ""}" aria-pressed="${k === ""}" ${a} data-d="">Позже</button></div>`;
}
const tsWhen = (at, id, chg) => `<select class="f" data-chg="${chg}" data-id="${h(id || "")}" aria-label="Когда"><option value="">В любое время смены</option>${FL_AT.concat(!at || FL_AT.includes(at) ? [] : [at]).map(o => `<option value="${o}" ${o === at ? "selected" : ""}>${flAtLabel(o)}</option>`).join("")}</select>`;
function drawTasks() {
  const b = S.inb, d = b.d, nw = b.nw; if (!d) return;
  const it = x => {
    const open = b.open === x.id, dn = x.done, over = x.day && x.day < d.today && !dn;
    const meta = dn ? `сделал(а) ${h(dn.by)}, ${h(dn.at)}` : [!x.day ? "без дня" : x.day === d.today || x.day === d.tomorrow ? "" : tsDay(d, x.day), x.day ? h(x.who_name || "адресат удалён") : "", x.day && x.at ? flAtLabel(x.at) : ""].filter(Boolean).join(" · ");
    return `<div class="in-row ts-row ${dn ? "done" : ""}"><div class="in-hd"><button class="fl-ck" data-act="tsDone" data-id="${h(x.id)}" role="checkbox" aria-checked="${!!dn}" aria-label="${h(x.t)}: ${dn ? "сделано" : "не сделано"}">${dn ? "✓" : ""}</button>
      <button class="fl-tx" data-act="inOpen" data-id="${h(x.id)}" aria-expanded="${open}"><b>${h(x.t)}</b><small>${meta}</small></button></div>
      ${!open && !dn && (over || !x.day) ? `<div class="in-q"><button class="chip" data-act="inDay" data-id="${h(x.id)}" data-d="today">На сегодня</button><button class="chip" data-act="inDay" data-id="${h(x.id)}" data-d="tomorrow">На завтра</button></div>` : ""}
      ${open ? `<div class="in-body">
        <label class="small muted">Задача<input class="f" data-chg="inT" data-id="${h(x.id)}" value="${h(x.t)}" maxlength="120"></label>
        <div class="small muted">День</div>${tsDays(d, x.day || "", "inDay", x.id)}
        ${x.day ? `<label class="small muted">Кому<select class="f" data-chg="inWho" data-id="${h(x.id)}">${inWhoOpts(x, d)}</select></label>${tsOff(d, x.who, x.day)}
          <label class="small muted">Когда${tsWhen(x.at, x.id, "inAt")}</label>` : ""}
        <div class="row" style="gap:8px"><button class="btn sm danger" data-act="inDel" data-id="${h(x.id)}">Удалить</button></div>
      </div>` : ""}</div>`;
  };
  const grp = (t, l, cls) => l.length ? `<h2 class="in-h ${cls || ""}">${t}</h2><div class="card in-list">${l.map(it).join("")}</div>` : "";
  const ord = l => l.slice().sort((a, c) => !!a.done - !!c.done || String(a.day || "").localeCompare(String(c.day || "")));
  const I = d.items, over = I.filter(x => x.day && x.day < d.today), td = I.filter(x => x.day === d.today), tm = I.filter(x => x.day === d.tomorrow), far = I.filter(x => x.day > d.tomorrow), un = I.filter(x => !x.day);
  view.innerHTML = `<div class="card ts-new"><input class="f" id="inNew" placeholder="Что сделать?" maxlength="120" aria-label="Новая задача" value="${h(nw.t)}">
      ${tsDays(d, nw.day, "tsDay")}
      ${nw.day !== "" ? `<div class="ts-two"><select class="f" data-chg="tsWho" aria-label="Кому">${inWhoOpts(nw, d)}</select>${tsWhen(nw.at, "", "tsAt")}</div>${tsOff(d, nw.who, nw.day)}` : '<div class="small muted">Сохранится в «Позже». На смене её пока никто не увидит.</div>'}
      <button class="btn" data-act="tsAdd">Добавить</button></div>
    ${grp(`Не сделано раньше · ${over.filter(x => !x.done).length}`, ord(over), "ts-over")}
    ${grp(`Сегодня · сделано ${td.filter(x => x.done).length} из ${td.length}`, ord(td))}
    ${grp(`Завтра · ${tm.length}`, ord(tm))}${grp(`Дальше · ${far.length}`, ord(far))}${grp(`Позже · ${un.length}`, ord(un))}
    ${I.length ? "" : `<div class="card">${empty("📌", "Задач пока нет")}<div class="muted small" style="text-align:center">Поставь первую — человек увидит её на главной в день смены.</div></div>`}
    <label class="card pm-row ts-note"><span class="grow"><b>Присылать мне о сделанном</b><small>Шаги смены и задачи — сообщением от бота, ночью без звука. Настройка только твоя.</small></span><span class="switch"><input type="checkbox" data-chg="tsNote" ${d.notify ? "checked" : ""} aria-label="Присылать мне о сделанном"><span></span></span></label>
    <div class="muted small" style="margin:6px 4px">Задачу лично человеку бот пришлёт ему сразу. Общие задачи смены видны на главной у всех, кто работает.</div>`;
  const n = $("#inNew");
  n.addEventListener("input", () => { nw.t = n.value; });
  n.addEventListener("keydown", e => { if (e.key === "Enter") ACT.tsAdd(); });
}
ACT.tsDay = ds => { S.inb.nw.day = ds.d; drawInbox(); };
ACT.tsAdd = async (ds, el) => {
  const nw = S.inb.nw, t = nw.t.replace(/\s+/g, " ").trim(); if (!t) { $("#inNew").focus(); return toast("Напиши, что сделать"); }
  if (S.inb.busy) return;
  S.inb.busy = true; if (el) el.disabled = true;
  try {
    const x = await api("admin_inbox_add", nw.day === "" ? { t } : { t, day: nw.day, who: nw.who, at: nw.at });
    nw.t = ""; inPut(x); toast(x.day ? `На ${tsDay(S.inb.d, x.day)} · ${x.who_name}` : "Добавлено в «Позже»");
  } catch (e) { toast(e.message); if (el) el.disabled = false; }
  finally { S.inb.busy = false; }
};
ACT.tsDone = async ds => {
  const x = S.inb.d.items.find(y => y.id === ds.id); if (!x) return;
  const was = x.done;
  if (was) return inSet(x.id, { undo: true }, "Снова в работе");
  x.done = { by: flMe(), at: new Date().toTimeString().slice(0, 5) }; drawInbox();
  try { x.done = (await api("flow_task", { id: x.id, on: true })).done; rdDrop("admin_inbox"); toast("Готово"); }
  catch (e) { x.done = was; drawInbox(); toast("Не сохранилось: " + e.message); }
};
// ---------- Настройка шагов смены ----------
async function renderFlowEd() {
  setHead("Шаги смены", "что сотрудник видит на главной в день смены");
  S.fe = S.fe || { st: "bar", open: null };
  const nav = S.nav; if (!S.fe.d) loading();
  try { const d = await rd("admin_flow", {}, { live: true, ok: () => !S.fe.open }); if (nav !== S.nav) return; S.fe.d = d; drawFlowEd(); }
  catch (e) { if (nav === S.nav) fail(e); }
}
const feList = () => S.fe.d.steps[S.fe.st];
const feMin = at => { const [w, m] = at.split(":"); return (w === "e" ? 10000 : 0) + +m; };
function drawFlowEd() {
  const f = S.fe, list = feList().slice().sort((a, b) => feMin(a.at) - feMin(b.at) || ((a.wd || [-1])[0] - (b.wd || [-1])[0])), on = list.filter(x => !x.off).length;
  const AUTO = { hours: "часы — из «Записать часы»", prep: "заготовки — из стока", stock: "пересчёт — из стока" };
  const row = x => {
    const open = f.open === x.id, n = (x.list || []).length;
    const sub = x.auto ? AUTO[x.auto] : n ? `чек-лист · ${n} ${plural(n, "пункт", "пункта", "пунктов")}` : "без чек-листа";
    return `<div class="fe-row ${x.off ? "off" : ""}"><div class="fe-hd">
      <span class="fl-pill" style="--c:${FL_COL[x.ic] || "var(--accent)"}" aria-hidden="true">${FL_EMO[x.ic] || "•"}</span>
      <button class="fl-tx" data-act="feOpen" data-id="${h(x.id)}" aria-expanded="${open}"><b>${h(x.n)}</b><small>${x.wd ? `<b class="fe-wd">${x.wd.map(d => FL_WD[d]).join(", ")}</b> · ` : ""}${flAtLabel(x.at)} · ${sub}</small></button>
      <label class="switch" title="Показывать на смене"><input type="checkbox" data-chg="feOn" data-id="${h(x.id)}" ${x.off ? "" : "checked"} aria-label="${h(x.n)}: показывать на смене"><span></span></label></div>
      ${open ? `<div class="fe-body">
        ${x.auto ? `<div class="small muted">Пункт берётся из приложения сам: ${AUTO[x.auto]}. Можно поменять название, время и значок.</div>` : ""}
        <label class="small muted">Название<input class="f" data-chg="feN" data-id="${h(x.id)}" value="${h(x.n)}" maxlength="40"></label>
        <label class="small muted">Когда<select class="f" data-chg="feAt" data-id="${h(x.id)}">${FL_AT.concat(FL_AT.includes(x.at) ? [] : [x.at]).map(o => `<option value="${o}" ${o === x.at ? "selected" : ""}>${flAtLabel(o)}</option>`).join("")}</select></label>
        ${flDays() ? `<div class="small muted">Дни</div><div class="fe-days"><button class="chip ${x.wd ? "" : "on"}" data-act="feWd" data-id="${h(x.id)}" data-d="" aria-pressed="${!x.wd}">Каждый день</button>${FL_WD.map((t, d) =>
          `<button class="chip ${x.wd && x.wd.includes(d) ? "on" : ""}" data-act="feWd" data-id="${h(x.id)}" data-d="${d}" aria-pressed="${!!(x.wd && x.wd.includes(d))}">${t}</button>`).join("")}</div>` : ""}
        ${flDays() && !x.auto ? `<div class="row between"><div class="grow"><div>Отмечают вместе</div><div class="muted small">Один сделал — видят все на смене</div></div>
          <label class="switch"><input type="checkbox" data-chg="feTeam" data-id="${h(x.id)}" ${x.team ? "checked" : ""} aria-label="Отмечают вместе"><span></span></label></div>` : ""}
        <div class="small muted">Значок</div><div class="fe-ics">${f.d.icons.filter(i => i !== "inbox").map(i => `<button class="fe-ic ${i === x.ic ? "on" : ""}" style="--c:${FL_COL[i]}" data-act="feIc" data-id="${h(x.id)}" data-i="${i}" aria-pressed="${i === x.ic}">${FL_EMO[i]}</button>`).join("")}</div>
        ${x.auto ? "" : `<div class="small muted">Чек-лист</div><div class="fe-items">${(x.list || []).map((t, i) => `<div class="fe-it"><span>${h(t)}</span>
            <button data-act="feLi" data-id="${h(x.id)}" data-i="${i}" data-op="up" ${i ? "" : "disabled"} aria-label="Выше">↑</button><button data-act="feLi" data-id="${h(x.id)}" data-i="${i}" data-op="down" ${i < n - 1 ? "" : "disabled"} aria-label="Ниже">↓</button><button data-act="feLi" data-id="${h(x.id)}" data-i="${i}" data-op="del" aria-label="Убрать «${h(t)}»">✕</button></div>`).join("")}</div>
          <div class="row" style="gap:8px"><input class="f" id="feAdd" placeholder="Новый пункт" maxlength="${flDays() ? 160 : 60}" style="flex:1"><button class="btn sm ghost" data-act="feAdd" data-id="${h(x.id)}" style="flex:none">Добавить</button></div>
          <button class="btn sm danger" data-act="feDel" data-id="${h(x.id)}" style="justify-self:start">Удалить шаг</button>`}
      </div>` : ""}</div>`;
  };
  view.innerHTML = `<div class="seg two">${[["bar", "Бар"], ["kitchen", "Кухня"]].map(([k, t]) => `<button class="${f.st === k ? "on" : ""}" data-act="feSt" data-st="${k}">${t}</button>`).join("")}</div>
    <div class="muted small" style="margin:0 4px 8px">Время считается от смены человека: при смене 18:00–02:00 «за 30 мин до начала» — это 17:30. Порядок — по времени, сам. Станция — по разделу графика (кухня или бар).</div>
    <h2 class="in-h">Шаги · показано ${on} из ${list.length}</h2>
    <div class="card fe-list">${list.map(row).join("")}</div>
    <button class="btn ghost" data-act="feNew" style="margin-top:10px">+ Свой шаг</button>
    <div class="muted small" style="margin:8px 4px">Выключенный шаг пропадает с ленты, настройки остаются.</div>
    <button class="btn link" data-act="feReset">Вернуть шаги по умолчанию</button>`;
  const a = $("#feAdd"); if (a) a.addEventListener("keydown", e => { if (e.key === "Enter") ACT.feAdd({ id: f.open }); });
}
const feStep = id => feList().find(x => x.id === id);
/** Сохранить станцию целиком; не вышло — перечитать с сервера. */
async function feSave(msg) {
  drawFlowEd();
  try { const r = await api("admin_flow_save", { station: S.fe.st, steps: feList() }); S.fe.d.steps = r.steps; rdDrop("admin_flow"); LS.del("dash"); drawFlowEd(); if (msg) toast(msg); }
  catch (e) { toast("Не сохранилось: " + e.message); rdDrop("admin_flow"); renderFlowEd(); }
}
ACT.feSt = ds => { S.fe.st = ds.st; S.fe.open = null; drawFlowEd(); };
ACT.feOpen = ds => { S.fe.open = S.fe.open === ds.id ? null : ds.id; drawFlowEd(); };
ACT.feWd = ds => {
  const x = feStep(ds.id), d = +ds.d;
  const wd = ds.d === "" ? [] : (x.wd || []).includes(d) ? x.wd.filter(k => k !== d) : (x.wd || []).concat(d).sort();
  if (wd.length && wd.length < 7) x.wd = wd; else delete x.wd;
  feSave(x.wd ? "Показываем: " + x.wd.map(k => FL_WD[k]).join(", ") : "Показываем каждый день");
};
ACT.feIc = ds => { feStep(ds.id).ic = ds.i; feSave(); };
ACT.feLi = ds => {
  const L = feStep(ds.id).list, i = +ds.i;
  if (ds.op === "del") { const [t] = L.splice(i, 1); feSave(`Убрано: ${t}`); return; }
  const j = ds.op === "up" ? i - 1 : i + 1; [L[i], L[j]] = [L[j], L[i]]; feSave();
};
ACT.feAdd = ds => {
  const a = $("#feAdd"), t = (a ? a.value : "").replace(/\s+/g, " ").trim(); if (!t) { if (a) a.focus(); return; }
  feStep(ds.id).list.push(t); feSave().then(() => { const b = $("#feAdd"); if (b) b.focus(); });
};
let feDelAsk = null;
ACT.feDel = ds => {
  const x = feStep(ds.id);
  if ((x.list || []).length >= 3 && feDelAsk !== x.id) { feDelAsk = x.id; toast(`Нажми ещё раз — удалить «${x.n}» и ${x.list.length} пунктов`); return; }
  feDelAsk = null; S.fe.d.steps[S.fe.st] = feList().filter(y => y !== x); S.fe.open = null; feSave(`Шаг «${x.n}» удалён`);
};
ACT.feNew = () => {
  const id = "f" + Date.now().toString(36);
  feList().push({ id, n: "Новый шаг", ic: "check", at: "s:60", list: [] }); S.fe.open = id;
  feSave().then(() => { const n = view.querySelector(`[data-chg="feN"][data-id="${id}"]`); if (n) { n.focus(); n.select(); n.scrollIntoView({ block: "center" }); } });
};
ACT.feReset = async () => {
  if (feDelAsk !== "reset") { feDelAsk = "reset"; toast("Нажми ещё раз — вернуть шаги по умолчанию"); return; }
  feDelAsk = null;
  try { const r = await api("admin_flow_save", { station: S.fe.st, reset: true }); S.fe.d.steps = r.steps; S.fe.open = null; rdDrop("admin_flow"); drawFlowEd(); toast("Шаги как по умолчанию"); }
  catch (e) { toast(e.message); }
};
CHG.feOn = el => { const x = feStep(el.dataset.id); if (el.checked) delete x.off; else x.off = true; feSave(x.off ? `«${x.n}» скрыт со смены` : `«${x.n}» снова на смене`); };
CHG.feTeam = el => { const x = feStep(el.dataset.id); if (el.checked) x.team = true; else delete x.team; feSave(x.team ? "Отметка общая на всех" : "Каждый отмечает за себя"); };
CHG.feN = el => { const x = feStep(el.dataset.id), v = el.value.replace(/\s+/g, " ").trim(); if (!v) { drawFlowEd(); toast("Название не может быть пустым"); return; } x.n = v; feSave("Сохранено"); };
CHG.feAt = el => { const x = feStep(el.dataset.id); x.at = el.value; feSave(flAtLabel(el.value)); };

/** Чаевые — отдельно от зарплаты: сумма колонки «Чаевые» по неделям месяца. */
function tipsLine(t) {
  if (!t || (!t.weeks && !t.missed)) return "";
  return `<div class="sep"></div><div class="stat"><span>Чаевые за месяц <span class="muted small">по неделям · ${t.weeks} нед.</span></span><b class="num">${money(t.sum)}</b></div>
    <div class="muted small">Выдаются понедельно, в зарплату не входят.${t.missed ? " Часть недель уже перезаписана в таблице." : ""}</div>`;
}
ACT.weekDetail = () => push(renderWeekDetail);

async function renderMoneyHistory() {
  setHead("Деньги по месяцам", S.me.tips_name || "");
  loading();
  let m;
  try { m = await rd("money", { offset: S.money.offset }, { live: true }); } catch (e) { return fail(e); }
  view.innerHTML = monthCard(m);
}
function monthCard(r) {
  let html = `<div class="monthnav"><button data-act="moMonth" data-d="-1">‹</button>
    <b>${h(r.title)}</b><button data-act="moMonth" data-d="1" ${S.money.offset >= 0 ? "disabled" : ""}>›</button></div><div class="card">`;
  if (r.row && r.live) html += `<div class="muted small" style="margin-bottom:6px"><span class="tag warn">идёт месяц</span> по «ТабельБот»</div>`;
  if (r.row) {
    const x = r.row, nl = newLook() && x.total !== null;
    if (nl) {  // новый вид: сумма крупно сверху, под ней полоса «ставка / процент»
      const sp = r.split, bp = sp && sp.pct ? sp.base_pct : 100;
      html += `<div class="nl-lbl"><span>${r.live ? "Зарплата сейчас" : "Зарплата к выплате"}</span></div><div class="big num" style="margin:2px 0 10px">${money(x.total)}</div>
        <div class="mbar"><i style="width:${bp}%;background:var(--c-base)"></i><i style="width:${100 - bp}%;background:var(--c-tips)"></i></div>
        <div class="legend2 small muted" style="margin-bottom:10px"><span><span class="dot" style="background:var(--c-base)"></span>${sp && sp.oklad ? "оклад" : "ставка"} ${money(sp ? sp.base : x.total)}</span>
        <span><span class="dot" style="background:var(--c-tips)"></span>процент ${money(sp ? sp.pct : 0)}</span></div>`;
    }
    html += `<div class="stat"><span>Часы</span><b class="num">${hrs(x.hours)}</b></div>`;
    if (x.rate && x.rate >= 5000) html += `<div class="stat"><span>Оклад</span><span class="num">${money(x.rate)}</span></div>`;
    else if (x.rate) html += `<div class="stat"><span>По ставке <span class="muted small">${hrs(x.hours)} × ${money(x.rate)}</span></span><span class="num">${money(x.hours * x.rate)}</span></div>`;
    if (x.pct) html += `<div class="stat"><span>Процент от продаж${x.share ? ` <span class="muted small">доля ${h(x.share)}</span>` : ""}</span><span class="num">${money(x.pct)}</span></div>`;
    else if (r.live && !(x.rate >= 5000)) html += `<div class="stat"><span>Процент от продаж</span><span class="muted small">ещё не внесён</span></div>`;
    if (x.deduct) html += `<div class="stat"><span>Вычет</span><span class="num" style="color:var(--danger)">−${money(x.deduct)}</span></div>`;
    for (const e of r.extra) html += `<div class="stat small muted"><span>в т.ч. «${h(e.name)}»</span><span class="num">${hrs(e.hours)} ч${e.total ? " · " + money(e.total) : ""}</span></div>`;
    if (x.total !== null && !nl) html += `<div class="total"><span>${r.live ? "Зарплата сейчас" : "Зарплата к выплате"}</span><span class="big num">${money(x.total)}</span></div>`;
    if (r.split && r.split.pct && !nl) html += donut(r.split);
    html += `<div class="muted small" style="margin-top:6px">Из листа «${h(r.tab)}»</div>`;
  } else {
    html += `<div class="stat"><span>Отработано пока</span><b class="num">${hrs(r.hours)} ч</b></div><div class="muted small">${h(r.source)}</div>`;
    if (r.rate_hint && r.rate_hint < 5000) html += `<div class="total"><span>По ставке ≈</span><span class="big num">${money(r.hours * r.rate_hint)}</span></div>
      <div class="muted small">${hrs(r.hours)} × ${money(r.rate_hint)}, без процента от продаж</div>`;
    else if (r.rate_hint) html += `<div class="stat"><span>Оклад</span><span class="num">${money(r.rate_hint)}</span></div>`;
    html += `<div class="muted small" style="margin-top:8px"><span class="tag warn">предварительно</span> Процент от продаж посчитается в «ТабельБот» и листе месяца.</div>`;
  }
  return html + tipsLine(r.tips) + "</div>";
}
ACT.moMonth = ds => { S.money.offset = Math.min(0, S.money.offset + Number(ds.d)); renderMoneyHistory(); };

/** Запрос недели: с правом «Чаевые всех» (tips_all) — вместе с командой (часы, «Взял», «К выдаче» каждого). */
const weekReq = () => ({ offset: S.money.week, ...(S.me.perms && S.me.perms.tips_all ? { team: 1 } : {}) });
async function renderWeekDetail() {
  setHead("Неделя", S.me.tips_name || "");
  loading();
  let w;
  try { w = await rd("week", weekReq(), { live: true }); } catch (e) {
    view.innerHTML = `<div class="card">${empty("😕", h(e.message))}${S.money.week ? '<button class="btn ghost" data-act="week" data-d="1">К текущей неделе</button>' : ""}</div>`;
    return;
  }
  view.innerHTML = weekCard(w);
}
function weekCard(w) {
  const me = w.me, mon = dt(w.monday), end = new Date(mon); end.setDate(end.getDate() + 6);
  const p2 = n => String(n).padStart(2, "0");
  let html = `<div class="card"><div class="row between"><h2 style="margin:0">${mon.getDate()}.${p2(mon.getMonth() + 1)} – ${end.getDate()}.${p2(end.getMonth() + 1)}</h2>
    <div class="btns" style="gap:4px;flex:none"><button class="btn sm ghost" data-act="week" data-d="-1">‹</button>
    <button class="btn sm ghost" data-act="week" data-d="1" ${S.money.week >= 0 ? "disabled" : ""}>›</button></div></div>
    ${w.archived ? '<div class="muted small">из архива недель</div>' : ""}`;
  if (me) html += `<div class="row between" style="margin:10px 0 4px"><div><div class="muted small">Тебе к выдаче</div><div class="big num">${h(me.pay || "—")}</div></div>
    <div class="right"><div class="muted small">Взял</div><div class="num" style="font-size:18px;font-weight:600">${h(me.took || "—")}</div></div></div>`;
  else if (w.tips_name) html += `<div class="muted small" style="margin:8px 0">Не нашёл «${h(w.tips_name)}» на листе «${h(w.tab)}».</div>`;
  if (me && newLook()) {  // новый вид: часы по дням столбиками
    const hh = me.hours.map(num0), max = Math.max(12, ...hh);
    html += `<div class="wbars" style="margin:12px 0 4px">${w.days.map((x, i) => `<div class="${x.date === S.me.today ? "on" : ""}"><i class="${hh[i] ? "f" : ""}" style="height:${hh[i] ? Math.max(18, hh[i] / max * 100) : 14}%"></i>
      <small>${WD[dt(x.date).getDay()].toLowerCase()}${hh[i] ? " " + hrs(hh[i]) : ""}</small></div>`).join("")}</div>`;
  }
  html += `<table class="t" style="margin-top:6px"><tr><th>День</th><th class="r">Мои часы</th><th class="r">Бар</th><th class="r">Зал</th></tr>`;
  const today = S.me.today;
  w.days.forEach((d, i) => {
    const mine = me ? me.hours[i] : "", sent = me && me.sent ? me.sent[i] : "";
    const canDel = me && (mine || (sent && sent !== "нет")) && d.date <= today;
    html += `<tr class="${d.date === today ? "hl" : ""}"><td>${WD[dt(d.date).getDay()]} ${dt(d.date).getDate()}</td>
      <td class="r">${mine ? h(mine) : '<span class="muted">—</span>'}${sent && sent !== "нет" ? `<div class="muted small">${h(sent)}</div>` : ""}
      ${canDel ? `<div><a class="pf small" data-act="hoursDel" data-date="${d.date}">удалить</a></div>` : ""}</td>
      <td class="r">${h(d.bar || "—")}</td><td class="r">${h(d.hall || "—")}</td></tr>`;
  });
  html += `</table><div class="muted small" style="margin-top:6px">${w.archived ? "Архив" : "Лист"} «${h(w.tab)}»${w.netmonet ? ` · Нетмонет ${h(w.netmonet)}` : ""}</div>`;
  if (S.money.week === 0 && S.me.can_hours) html += `<button class="btn" data-act="hoursForm">＋ Записать часы</button>`;
  return html + "</div>" + weekTeamCard(w);
}
/** Чаевые всей команды за неделю — по праву tips_all: тому, кому владелец доверил раздачу (только смотреть). */
function weekTeamCard(w) {
  if (!w.team) return "";
  if (!w.team.length) return `<div class="card"><h2>Команда</h2><div class="muted small">На листе «${h(w.tab)}» пока никого.</div></div>`;
  return `<div class="card"><h2>Команда</h2><table class="t"><tr><th>Кто</th><th class="r">Часы</th><th class="r">Взял</th><th class="r">К выдаче</th></tr>
    ${w.team.map(p => `<tr class="${w.me && w.me.person === p.name ? "hl" : ""}"><td>${h(p.name)}</td><td class="r">${p.hours ? hrs(p.hours) : '<span class="muted">—</span>'}</td>
      <td class="r">${h(p.took || "—")}</td><td class="r"><b>${h(p.pay || "—")}</b></td></tr>`).join("")}</table></div>`;
}
ACT.week = ds => { S.money.week = Math.min(0, S.money.week + Number(ds.d)); renderWeekDetail(); };

// ---------- неделя на главной: карусель — текущая справа, 4 прошлых подгружены заранее; тап — подробности ----------
const WEEKS_BACK = 4;
function weekTitle(w, off) {
  if (off === 0) return "Эта неделя";
  if (off === -1) return "Прошлая неделя";
  if (!w || !w.monday) return "Неделя";
  const m = dt(w.monday), e = new Date(m); e.setDate(e.getDate() + 6);
  return `${m.getDate()} ${MGEN[m.getMonth()].slice(0, 3)} – ${e.getDate()} ${MGEN[e.getMonth()].slice(0, 3)}`;
}
function homeWeekHtml(w, off) {
  const me = w.me, today = S.me.today;
  if (!me) return `<div class="row between small muted"><span>${h(weekTitle(w, off))}</span></div><div class="muted small" style="margin:12px 0">Тебя нет на листе «${h(w.tab)}»</div>`;
  const hh = me.hours.map(num0), total = hh.reduce((a, v) => a + v, 0), max = Math.max(12, ...hh);
  return `<div class="row between small muted"><span>${h(weekTitle(w, off))} · к выдаче</span><span>${hrs(total)} ч${me.took ? ` · взял ${h(me.took)}` : ""}</span></div>
    <div class="num" style="font-size:22px;font-weight:700;margin:2px 0 10px">${h(me.pay || "—")}</div>
    <div class="wbars">${w.days.map((x, i) => `<div class="${x.date === today ? "on" : ""}"><i class="${hh[i] ? "f" : ""}" style="height:${hh[i] ? Math.max(18, hh[i] / max * 100) : 14}%"></i>
      <small>${WD[dt(x.date).getDay()].toLowerCase()}${hh[i] ? " " + hrs(hh[i]) : ""}</small></div>`).join("")}</div>`;
}
function weekSlide(x) {
  const body = x.w ? homeWeekHtml(x.w, x.off)
    : `<div class="small muted">${x.off === -1 ? "Прошлая неделя" : "Неделя"}</div><div class="muted small" style="margin:12px 0">${x.error ? h(x.error) : "Загружаю…"}</div>`;
  return `<div class="card tapcard wslide" data-act="weekSlide" data-o="${x.off}">${body}</div>`;
}
function weekDots(off) {
  const all = [];
  for (let o = -WEEKS_BACK; o <= 0; o++) all.push(`<i class="${o === off ? "on" : ""}"></i>`);
  return `${all.join("")}<span>${off < 0 ? "← к этой неделе" : "свайп → прошлые недели"}</span>`;
}
function weekCarouselHtml(cur) {
  const prev = LS.get("wkPrev") || [];
  const slides = [];
  for (let o = -WEEKS_BACK; o < 0; o++) slides.push(prev.find(x => x.off === o) || { off: o });
  slides.push({ off: 0, w: cur });
  return `<div class="wcar" id="wcar">${slides.map(weekSlide).join("")}</div><div class="wdots" id="wdots">${weekDots(0)}</div>`;
}
/** Встать на текущую неделю, следить за листанием, подгрузить прошлые недели. */
/** Карусель недель: встать на текущую (справа), при листании — переключать точки. */
function bindCarousel(car) {
  S.homeWeek = 0;
  car.scrollLeft = car.scrollWidth;
  let t = null;
  car.addEventListener("scroll", () => {
    clearTimeout(t);
    t = setTimeout(() => {
      const idx = Math.round(car.scrollLeft / car.clientWidth), off = idx - WEEKS_BACK;
      if (off !== S.homeWeek) { S.homeWeek = off; haptic(); const d = $("#wdots"); if (d) d.innerHTML = weekDots(off); }
    }, 60);
  }, { passive: true });
}
function initWeekCarousel() {
  const car = $("#wcar");
  if (!car) return;
  bindCarousel(car);
  if (car.dataset.kind === "waiter") return;  // недели официанта уже пришли с главной
  if (S.wkPrevT && Date.now() - S.wkPrevT < 60000) return;  // главная рисуется дважды (кэш и свежая) — второй раз не грузим
  S.wkPrevT = Date.now();
  api("weeks_recent", { n: WEEKS_BACK }).then(r => {
    LS.set("wkPrev", r.weeks);
    const c = $("#wcar");
    if (!c) return;
    r.weeks.forEach(x => { const el = c.querySelector(`[data-o="${x.off}"]`); if (el) el.innerHTML = weekSlideInner(x); });
  }).catch(() => {});
}
function weekSlideInner(x) { const d = document.createElement("div"); d.innerHTML = weekSlide(x); return d.firstElementChild.innerHTML; }
ACT.weekSlide = ds => { S.money.week = Number(ds.o); push(renderWeekDetail); };

// ---------- неделя официанта на главной: та же карусель, столбики — часы, сверху — заработано за неделю ----------
function waiterWeekSlide(w) {
  const today = S.me.today, max = Math.max(10, ...w.days.map(x => x.hours));
  const title = weekTitle(w, w.off);
  return `<div class="card tapcard wslide" data-act="wWeek" data-o="${w.off}">
    <div class="row between small muted"><span>${h(title)} · заработано</span><span>${hrs(w.hours)} ч · чаевые ${money(w.tips)}</span></div>
    <div class="num" style="font-size:22px;font-weight:700;margin:2px 0 10px">${money(w.total)}</div>
    <div class="wbars">${w.days.map(x => `<div class="${x.date === today ? "on" : ""}"><i class="${x.hours ? "f" : ""}" style="height:${x.hours ? Math.max(18, x.hours / max * 100) : 14}%"></i>
      <small>${WD[dt(x.date).getDay()].toLowerCase()}${x.hours ? " " + hrs(x.hours) : ""}</small></div>`).join("")}</div></div>`;
}
function waiterWeeksHtml(weeks) {
  const list = weeks.slice(0, WEEKS_BACK + 1).reverse();  // слева прошлые, справа текущая
  return `<div class="wcar" id="wcar" data-kind="waiter">${list.map(waiterWeekSlide).join("")}</div><div class="wdots" id="wdots">${weekDots(0)}</div>`;
}
ACT.wWeek = ds => {  // неделя → экран месяца, где эта неделя
  const w = (S.dash && S.dash.waiter_weeks || []).find(x => x.off === Number(ds.o));
  const t = dt(S.me.today), m = w ? dt(w.days[6].date > S.me.today ? S.me.today : w.days[6].date) : t;
  push(() => renderWaiterMonth((m.getFullYear() - t.getFullYear()) * 12 + m.getMonth() - t.getMonth()));
};
ACT.hoursForm = () => push(renderHoursForm);
ACT.hoursDel = async ds => {
  if (!(await confirmBox(`Удалить часы за ${human(ds.date)}?`))) return;
  // сразу убираем часы с экрана и из кэша недели; запрос — в фоне, не получилось — вернём как было
  const key = rdKey("week", weekReq()), w = RD.mem[key], i = w && w.me ? w.days.findIndex(d => d.date === ds.date) : -1;
  const prev = i >= 0 ? { hours: w.me.hours[i], sent: w.me.sent ? w.me.sent[i] : undefined } : null;
  const paint = () => { if (view.dataset.s === "renderWeekDetail" && w) view.innerHTML = weekCard(w); };
  if (prev) { w.me.hours[i] = ""; if (w.me.sent) w.me.sent[i] = ""; paint(); }
  toast("Удаляю…");
  try {
    const r = await api("hours_delete", { date: ds.date });
    toast(`Удалил${r.old ? ` (было ${r.old} ч)` : ""}`);
    if (prev) rdPut("week", weekReq(), w);
    rdStale("week", "money", "my_month");
    if (!prev) rerun();
  } catch (e) {
    if (prev) { w.me.hours[i] = prev.hours; if (w.me.sent) w.me.sent[i] = prev.sent; paint(); }
    toast("Не удалилось: " + e.message);
  }
};
function confirmBox(text) {
  return new Promise(res => { if (tg && tg.showConfirm) tg.showConfirm(text, ok => res(ok)); else res(confirm(text)); });
}
/** Время в 24-часовом формате: два списка (часы 00–23, минуты), без AM/PM из настроек телефона. */
function timeSel(id, val) {
  const [hh, mm] = String(val || "12:00").split(":").map(Number);
  const p2 = n => String(n).padStart(2, "0");
  const mins = [...new Set([...Array(12).keys()].map(i => i * 5).concat([mm || 0]))].sort((a, b) => a - b);
  return `<div class="tsel"><select class="f" id="${id}H" aria-label="Часы">${[...Array(24).keys()].map(x => `<option ${x === hh ? "selected" : ""}>${p2(x)}</option>`).join("")}</select>
    <span>:</span><select class="f" id="${id}M" aria-label="Минуты">${mins.map(x => `<option ${x === mm ? "selected" : ""}>${p2(x)}</option>`).join("")}</select></div>`;
}
function timeVal(id) { return `${$(`#${id}H`).value}:${$(`#${id}M`).value}`; }

async function renderHoursForm() {
  setHead("Записать часы", S.me.tips_name);
  const roles = (S.dash && S.dash.week && S.dash.week.me && S.dash.week.me.roles) || [];
  const opts = [];
  for (let i = 0; i < 7; i++) {
    const d = dt(S.me.today); d.setDate(d.getDate() - i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    opts.push(`<option value="${iso}">${i === 0 ? "Сегодня, " : i === 1 ? "Вчера, " : ""}${human(iso)}</option>`);
  }
  const nx = S.dash && S.dash.next && S.dash.next.day === S.me.today ? S.dash.next : null;
  if (newLook() && !wide()) {
    view.innerHTML = `<div class="nl-sect2" style="padding-top:0">День</div><div class="card"><select class="f" id="hDay">${opts.join("")}</select></div>
      <div class="nl-tcards"><div class="card"><small class="muted">Пришёл</small>${timeSel("hS", nx ? nx.start : "12:00")}</div>
      <div class="card"><small class="muted">Ушёл</small>${timeSel("hE", nx ? nx.end : "00:00")}</div></div>
      ${roles.length ? `<div class="nl-sect2">За что</div><div class="card"><select class="f" id="hR"><option value="">Основная роль</option>${roles.map(r => `<option>${h(r)}</option>`).join("")}</select></div>` : ""}
      <div class="muted small" style="margin:0 6px 12px">Смена после полуночи считается за день, когда начиналась.</div>
      <button class="btn" data-act="hoursSave">${nlSvg("check")} Записать</button>`;
    return;
  }
  view.innerHTML = `<div class="card">
    <label class="l">День</label><select class="f" id="hDay">${opts.join("")}</select>
    <div class="grid2"><div><label class="l">Пришёл</label>${timeSel("hS", nx ? nx.start : "12:00")}</div>
    <div><label class="l">Ушёл</label>${timeSel("hE", nx ? nx.end : "00:00")}</div></div>
    ${roles.length ? `<label class="l">Роль</label><select class="f" id="hR"><option value="">Основная</option>${roles.map(r => `<option>${h(r)}</option>`).join("")}</select>` : ""}
    <div class="muted small" style="margin-top:8px">Смена после полуночи считается за день, когда начиналась.</div>
    <button class="btn" data-act="hoursSave">Записать</button></div>`;
}
ACT.hoursSave = async (ds, el) => {
  // сразу назад, запись — в фоне: пришёл ответ — обновляем экран; не записалось — говорим и предлагаем повторить
  const body = { date: $("#hDay").value, start: timeVal("hS"), end: timeVal("hE"), role: $("#hR") ? $("#hR").value : "" };
  el.disabled = true; el.textContent = "Записываю…";
  const nav = S.nav;
  back(); toast("Записываю часы…");
  try {
    const r = await api("hours_save", body);
    try { tg && tg.HapticFeedback.notificationOccurred("success"); } catch (e) {}
    toast(`✅ ${hrs(r.hours)} ч → «${r.tab}»`);
    rdDrop("week", "money", "my_month");
    if (S.nav === nav + 1 || S.nav === nav) rerun();  // всё ещё на экране, откуда открывали форму
  } catch (e) { toast("Не записалось: " + e.message); }
};

// ================= ГРАФИК: календарный месяц =================
async function renderSchedule() {
  setHead("График", S.me.schedule_name || "");
  if (cards() && mod("schedule") && canEd("edit_sched") && S.sched.offset >= -1) $("#headAct").innerHTML = edBtn("schEdit");
  fresh("sch" + S.sched.offset, "schedule", { offset: S.sched.offset }, d => { S.schedData = d; drawSchedule(); });
  if (S.me.can_wishes) rd("wishes").then(w => {
    S.wishes = w;
    let box = $("#wishBox");
    if (!box && S.tab === "schedule" && !S.stack.length) {  // график не открылся — пожелания всё равно показываем
      view.insertAdjacentHTML("beforeend", `<div id="wishBox"></div>`); box = $("#wishBox");
    }
    if (box) box.innerHTML = wishesBlock();
  }).catch(() => {});
}
/** «Мои пожелания выходных»: даты, статусы, какие половины месяца сейчас принимаются. */
function wishesBlock() {
  const w = S.wishes;
  if (!w) return "";
  const st = { wait: ["ждёт решения", "warn"], ok: ["выходной дали", "ok"], no: ["отказ", "bad"] };
  const sd = iso => { const d = dt(iso); return `${WD[d.getDay()].toLowerCase()} ${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const list = (w.list || []).map(x => { const t = st[x.status] || st.wait;
    return `<div class="item"><div class="grow"><div class="t">${sd(x.date)}${x.reason ? ` · ${h(x.reason)}` : ""}</div>
      ${x.note ? `<div class="s">${h(x.note)}</div>` : ""}</div><span class="tag ${t[1]}">${t[0]}</span></div>`; }).join("");
  const open = (w.open || []).map(o => `<div class="small">${h(o.label)} — принимаю до ${human(o.deadline)}</div>`).join("");
  return `<div class="card"><h3>Мои пожелания выходных</h3>${list ? `<div class="list">${list}</div>` : ""}
    ${open ? `<div class="muted" style="margin-top:8px">${open}</div>` : ""}
    ${w.how ? `<div class="muted small" style="margin-top:8px">${h(w.how)}</div>` : ""}</div>`;
}
function drawSchedule() {
  if (newLook() && !wide()) return nlDrawSchedule();
  const nlw = newLook() && wide();
  if (nlw && S.sched.view !== "month" && S.schedData.title) return nlDrawWeek();
  const d = S.schedData, title = `${MONTHS[d.month - 1]} ${d.year}`;
  let html = (nlw ? nlViewSeg("month") : "") + `<div class="monthnav"><button data-act="schMonth" data-d="-1" ${S.sched.offset <= -2 ? "disabled" : ""}>‹</button>
    <b>${title}</b><button data-act="schMonth" data-d="1" ${S.sched.offset >= 2 ? "disabled" : ""}>›</button></div>`;
  if (!d.title) { view.innerHTML = html + `<div class="card">${empty("🗓", `В таблице графика нет листа «${title}»`)}</div><div id="wishBox">${S.me.can_wishes ? wishesBlock() : ""}</div>`; return; }
  const days = new Date(d.year, d.month, 0).getDate();
  const todayD = dt(d.today), isCur = todayD.getFullYear() === d.year && todayD.getMonth() + 1 === d.month;
  if (!S.sched.day || S.sched.day > days) S.sched.day = isCur ? todayD.getDate() : 1;
  const mine = {};
  d.mine.forEach(s => { const k = dt(s.day).getDate(); (mine[k] = mine[k] || []).push(s); });
  const timed = d.mine.filter(s => s.start), total = timed.reduce((a, s) => a + (s.hours || 0), 0);
  if (d.me) html += `<div class="row between small" style="margin:0 4px 8px"><span><b>${timed.length}</b> смен · <b>${hrs(total)}</b> ч</span>
    <a class="pf" data-act="calendar">📅 В календарь телефона</a></div>`;
  else html += `<div class="card muted small">Владелец ещё не связал тебя с графиком — ниже общий график.</div>`;
  const lead = (new Date(d.year, d.month - 1, 1).getDay() + 6) % 7;
  html += `<div class="cal"><div class="wd">Пн</div><div class="wd">Вт</div><div class="wd">Ср</div><div class="wd">Чт</div><div class="wd">Пт</div><div class="wd">Сб</div><div class="wd">Вс</div>`;
  for (let i = 0; i < lead; i++) html += `<div></div>`;
  for (let i = 1; i <= days; i++) {
    const my = mine[i] || [], first = my.find(s => s.start) || my[0];
    const cls = ["cd", my.length ? (first && first.start ? "mine" : "mark") : "", i === S.sched.day ? "sel" : "", isCur && i === todayD.getDate() ? "today" : "",
      isCur && i < todayD.getDate() ? "past" : ""].join(" ");
    html += `<button class="${cls}" data-act="schDay" data-i="${i}"><b>${i}</b><small>${first ? h(first.start || first.text) : ""}</small></button>`;
  }
  html += `</div>`;
  html += `<div id="dayPanel">${dayPanel(d, S.sched.day, mine[S.sched.day] || [])}</div>`;
  html += `<div id="wishBox">${S.me.can_wishes ? wishesBlock() : ""}</div>`;
  view.innerHTML = html;
}
function dayPanel(d, day, my) {
  const iso = `${d.year}-${String(d.month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  let html = `<div class="card"><h3>${human(iso)}</h3>`;
  if (my.length) html += my.map(s => `<div class="myshift"><b class="num">${s.start ? (s.noEnd ? `с ${s.start}` : `${s.start}–${s.end}`) : h(s.text)}</b>
    <span class="muted small">${h(s.section)}${s.station ? ` · точка ${h(s.station)}` : ""}${s.hours ? ` · ${hrs(s.hours)} ч` : ""}</span></div>`).join("");
  else if (d.me) html += `<div class="muted small" style="margin-bottom:6px">У тебя выходной</div>`;
  const groups = {};
  for (const p of d.people) {
    const v = p.shifts[String(day)];
    if (!v) continue;
    (groups[p.section] = groups[p.section] || []).push([p.name === p.section ? "" : p.name, v, p.name === d.me]);
  }
  const keys = Object.keys(groups);
  if (!keys.length) html += `<div class="muted small">Никого нет в графике</div>`;
  for (const sec of keys) {
    html += `<div class="muted small" style="margin-top:10px">${h(sec)}</div><div class="list">`;
    for (const [name, v, me] of groups[sec]) html += `<div class="item${me ? " meitem" : ""}"><div class="grow">${h(name || v)}</div>${name ? `<div class="num muted small">${h(v)}</div>` : ""}</div>`;
    html += `</div>`;
  }
  return html + `</div>`;
}
/**
 * Новый вид, телефон (как в прототипе): «Мои смены» — список своих смен месяца;
 * «Весь бар» — полоса недели и кто работает в выбранный день, по разделам.
 */
const NL_WD = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
const NL_WDL = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
function nlDrawSchedule() {
  const d = S.schedData, sc = S.sched, title = `${MONTHS[d.month - 1]} ${d.year}`;
  let html = `<div class="nl-mnav"><button data-act="schMonth" data-d="-1" ${sc.offset <= -2 ? "disabled" : ""} aria-label="Прошлый месяц">${nlSvg("left")}</button>
    <b>${title}</b><button data-act="schMonth" data-d="1" ${sc.offset >= 2 ? "disabled" : ""} aria-label="Следующий месяц">${nlSvg("right")}</button></div>`;
  const wish = `<div id="wishBox">${S.me.can_wishes ? wishesBlock() : ""}</div>`;
  if (!d.title) { view.innerHTML = html + nlNote("calendar", "Графика нет", `В таблице нет листа «${title}»`) + wish; return; }
  const days = new Date(d.year, d.month, 0).getDate();
  const todayD = dt(d.today), isCur = todayD.getFullYear() === d.year && todayD.getMonth() + 1 === d.month, tday = isCur ? todayD.getDate() : 0;
  if (!sc.day || sc.day > days) sc.day = tday || 1;
  if (sc.mode !== "mine" || !d.me) sc.mode = "cal";
  const mine = {};
  d.mine.forEach(x => { const k = dt(x.day).getDate(); (mine[k] = mine[k] || []).push(x); });
  const wdOf = i => new Date(d.year, d.month - 1, i).getDay();
  if (d.me) html += `<div class="seg nl-seg"><button data-act="schMode" data-m="cal" class="${sc.mode === "cal" ? "on" : ""}">Календарь</button>
    <button data-act="schMode" data-m="mine" class="${sc.mode === "mine" ? "on" : ""}">Мои смены списком</button></div>`;
  else html += nlNote("calendar", "Тебя нет в графике", "Владелец ещё не связал тебя с графиком — ниже общий");

  if (sc.mode === "mine") {
    const timed = d.mine.filter(x => x.start), total = timed.reduce((a, x) => a + (x.hours || 0), 0);
    html += `<div class="card nl-sum"><div class="nl-lbl"><span>Мои смены · ${MONTHS[d.month - 1].toLowerCase()}</span><span class="num nl-sumh">${hrs(total)} ч</span></div>
      <div class="nl-sumrow"><span><b class="num">${timed.length}</b> ${plural(timed.length, "смена", "смены", "смен")}</span>
      <span class="link" data-act="calendar">В календарь телефона ›</span></div></div>`;
    const list = Object.keys(mine).map(Number).sort((a, b) => a - b);
    if (!list.length) html += nlNote("sun", "Смен нет", "В этом месяце у тебя смен в графике нет");
    else html += `<div class="nl-list">${list.map(i => mine[i].map(x => {
      const time = x.start ? (x.noEnd ? `с ${x.start}` : `${x.start}–${x.end}`) : h(x.text);
      const sub = [i === tday ? "сегодня" : NL_WDL[wdOf(i)], x.section, x.station ? `точка ${x.station}` : ""].filter(Boolean).map(h).join(" · ");
      return `<button class="nl-cell ${tday && i < tday ? "past" : ""} ${i === tday ? "today" : ""}" data-act="schPick" data-i="${i}">
        <span class="nl-sq nl-dnum num">${i}</span><span class="nl-tx"><b class="num">${time}</b><small>${sub}</small></span>
        <span class="nl-chev">${x.hours ? `<span class="num">${hrs(x.hours)} ч</span>` : ""}${nlSvg("right")}</span></button>`; }).join("")).join("")}</div>`;
  } else {
    // календарь месяца, как было: свои смены подсвечены, под ним — выбранный день
    if (d.me) {
      const timed = d.mine.filter(x => x.start), total = timed.reduce((a, x) => a + (x.hours || 0), 0);
      html += `<div class="nl-calsum"><span><b class="num">${timed.length}</b> ${plural(timed.length, "смена", "смены", "смен")} · <b class="num">${hrs(total)}</b> ч</span>
        <span class="link" data-act="calendar">В календарь телефона ›</span></div>`;
    }
    const lead = (wdOf(1) + 6) % 7;
    html += `<div class="nl-cal">${["пн", "вт", "ср", "чт", "пт", "сб", "вс"].map(w => `<div class="wd">${w}</div>`).join("")}${"<div></div>".repeat(lead)}`;
    for (let i = 1; i <= days; i++) {
      const my = mine[i] || [], first = my.find(x => x.start) || my[0];
      const cls = [my.length ? (first && first.start ? "mine" : "mark") : "", i === sc.day ? "sel" : "", i === tday ? "today" : "", tday && i < tday ? "past" : ""].join(" ");
      html += `<button class="${cls}" data-act="schPick" data-i="${i}"><b class="num">${i}</b><small class="num">${first ? h(first.start || first.text) : ""}</small></button>`;
    }
    html += `</div>`;
    const iso = `${d.year}-${String(d.month).padStart(2, "0")}-${String(sc.day).padStart(2, "0")}`;
    html += `<div id="dayPanel" class="nl-dayh"><b>${sc.day === tday ? "Сегодня" : h(human(iso))}</b>${d.me && !mine[sc.day] ? `<small>у тебя выходной</small>` : ""}</div>`;
    (mine[sc.day] || []).forEach(x => { html += `<div class="card nl-myday"><b class="num">${x.start ? (x.noEnd ? `с ${x.start}` : `${x.start}–${x.end}`) : h(x.text)}</b>
      <small>${[x.section, x.station ? `точка ${x.station}` : "", x.hours ? `${hrs(x.hours)} ч` : ""].filter(Boolean).map(h).join(" · ")}</small></div>`; });
    const groups = {};
    for (const p of d.people) {
      const v = p.shifts[String(sc.day)];
      if (v) (groups[p.section] = groups[p.section] || []).push([p.name === p.section ? "" : p.name, v, p.name === d.me]);
    }
    const keys = Object.keys(groups);
    if (!keys.length) html += nlNote("calendar", "Никого нет в графике", "На этот день смен не стоит");
    for (const sec of keys) html += `<div class="nl-sect2">${h(sec)}</div><div class="nl-list">${groups[sec].map(([name, v, me]) => name
      ? `<div class="nl-cell nl-pers ${me ? "me" : ""}"><span class="nl-av">${h(initialsOf(name))}</span><span class="nl-tx"><b>${me ? "Ты" : h(name)}</b></span><span class="num nl-t">${h(v)}</span></div>`
      : `<div class="nl-cell"><span class="nl-tx"><b>${h(v)}</b></span></div>`).join("")}</div>`;
  }
  view.innerHTML = html + wish;
}
/** Новый вид, компьютер: переключатель «Неделя / Месяц» над графиком. */
const nlViewSeg = v => `<div class="seg nl-vseg"><button data-act="schView" data-v="week" class="${v === "week" ? "on" : ""}">Неделя</button><button data-act="schView" data-v="month" class="${v === "month" ? "on" : ""}">Месяц</button></div>`;
const isoOf = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
const addDays = (iso, n) => { const x = dt(iso); x.setDate(x.getDate() + n); return isoOf(x); };
const mondayOf = iso => addDays(iso, -((dt(iso).getDay() + 6) % 7));
/** В каком месяце неделя: по четвергу (как в ISO). Сдвиг относительно загруженного месяца. */
const nlWkDiff = (mon, d) => { const t = dt(addDays(mon, 3)); return (t.getFullYear() - d.year) * 12 + t.getMonth() + 1 - d.month; };
function nlDrawWeek() {
  const d = S.schedData, sc = S.sched, p2 = n => String(n).padStart(2, "0");
  const todayD = dt(d.today), isCur = todayD.getFullYear() === d.year && todayD.getMonth() + 1 === d.month;
  if (!sc.wk || nlWkDiff(sc.wk, d) !== 0) {
    sc.wk = mondayOf(isCur ? d.today : `${d.year}-${p2(d.month)}-01`);
    if (nlWkDiff(sc.wk, d) !== 0) sc.wk = addDays(sc.wk, 7);
  }
  const mon = sc.wk, dates = [...Array(7).keys()].map(i => addDays(mon, i)), a = dt(dates[0]), b = dt(dates[6]);
  const title = a.getMonth() === b.getMonth() ? `${MONTHS[a.getMonth()]} · неделя ${a.getDate()}–${b.getDate()}`
    : `${a.getDate()} ${MGEN[a.getMonth()].slice(0, 3)} – ${b.getDate()} ${MGEN[b.getMonth()].slice(0, 3)}`;
  const prevDis = sc.offset + nlWkDiff(addDays(mon, -7), d) < -2, nextDis = sc.offset + nlWkDiff(addDays(mon, 7), d) > 2;
  let html = `<div class="nl-wkh">${nlViewSeg("week")}<b>${h(title)}</b><span class="nl-wkn"><button data-act="wkNav" data-d="-1" ${prevDis ? "disabled" : ""} aria-label="Прошлая неделя">${nlSvg("left")}</button>
    <button data-act="wkNav" data-d="1" ${nextDis ? "disabled" : ""} aria-label="Следующая неделя">${nlSvg("right")}</button></span></div>`;
  const inMonth = iso => { const x = dt(iso); return x.getFullYear() === d.year && x.getMonth() + 1 === d.month; };
  // «Мои смены» на этой неделе
  if (d.me) {
    const my = d.mine.filter(x => dates.includes(x.day)), timed = my.filter(x => x.start), tot = timed.reduce((s2, x) => s2 + (x.hours || 0), 0);
    html += `<div class="card nl-mys"><span class="nl-lbl">Мои смены</span><div class="nl-mysl">${my.length ? my.map(x => `<span class="nl-mychip ${x.day === d.today ? "today" : ""}"><b>${NL_WD[dt(x.day).getDay()]} ${dt(x.day).getDate()}</b>
      <small class="num">${x.start ? (x.noEnd ? `с ${h(x.start)}` : `${h(x.start)}–${h(x.end)}`) : h(x.text)}</small></span>`).join("") : '<span class="muted small">на этой неделе смен нет</span>'}</div>
      <b class="num nl-mysh">${hrs(tot)} ч</b></div>`;
  } else html += nlNote("calendar", "Тебя нет в графике", "Владелец ещё не связал тебя с графиком — ниже общий");
  // таблица: строки — люди по разделам, столбцы — дни
  const groups = {};
  d.people.forEach(p => (groups[p.section] = groups[p.section] || []).push(p));
  const shift = v => { const m = /^(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})$/.exec(v); return m ? `${h(m[1])}–<br>${h(m[2])}` : h(v); };
  html += `<div class="nl-wkt"><table><thead><tr><th></th>${dates.map(iso => { const x = dt(iso), t = iso === d.today;
    return `<th class="${t ? "tdy" : ""} ${inMonth(iso) ? "" : "out"}"><small>${t ? "сегодня" : NL_WD[x.getDay()]}</small><b class="num">${x.getDate()}</b></th>`; }).join("")}</tr></thead><tbody>`;
  const keys = Object.keys(groups);
  for (const sec of keys) {
    html += `<tr class="sec"><td colspan="8">${h(sec)}</td></tr>`;
    for (const p of groups[sec]) {
      const me = p.name === d.me, nm = p.name === p.section ? p.section : p.name;
      html += `<tr class="${me ? "me" : ""}"><th scope="row"><span class="nl-av">${h(initialsOf(nm))}</span><span>${me ? "Ты" : h(nm)}</span></th>${dates.map(iso => {
        const v = inMonth(iso) ? p.shifts[String(dt(iso).getDate())] : "";
        return `<td class="${iso === d.today ? "tdy" : ""}">${v ? `<span class="nl-sh">${shift(v)}</span>` : '<span class="nl-no">—</span>'}</td>`; }).join("")}</tr>`;
    }
  }
  if (!keys.length) html += `<tr><td colspan="8" class="muted small" style="padding:16px">Никого нет в графике</td></tr>`;
  html += `</tbody></table></div>`;
  if (dates.some(iso => !inMonth(iso))) html += `<div class="muted small" style="margin:0 6px 12px">Дни соседнего месяца в этой таблице пустые — они в графике того месяца.</div>`;
  view.innerHTML = html + `<div id="wishBox">${S.me.can_wishes ? wishesBlock() : ""}</div>`;
}
ACT.schView = ds => { S.sched.view = ds.v; drawSchedule(); };
ACT.wkNav = ds => {
  const sc = S.sched, d = S.schedData;
  sc.wk = addDays(sc.wk, 7 * Number(ds.d));
  const diff = nlWkDiff(sc.wk, d);
  if (diff) { sc.offset += diff; sc.day = null; renderSchedule(); } else drawSchedule();
};
ACT.schMode = ds => { S.sched.mode = ds.m; drawSchedule(); };
ACT.schPick = ds => { S.sched.day = Number(ds.i); S.sched.mode = "cal"; drawSchedule(); };
ACT.schWeek = ds => {
  const d = S.schedData, days = new Date(d.year, d.month, 0).getDate();
  S.sched.day = Math.min(days, Math.max(1, S.sched.day + Number(ds.d))); drawSchedule();
};
ACT.schMonth = ds => { S.sched.offset += Number(ds.d); S.sched.day = null; renderSchedule(); };
ACT.schDay = ds => { S.sched.day = Number(ds.i); drawSchedule(); $("#dayPanel").scrollIntoView({ behavior: "smooth", block: "nearest" }); };
ACT.calendar = async (ds, el) => {
  el.style.pointerEvents = "none";
  try {
    const c = await api("calendar");
    if (tg) tg.openLink(c.page); else window.open(c.page);
  } catch (e) { toast(e.message); }
  el.style.pointerEvents = "";
};

// ================= ЕДИНАЯ КАРТОЧКА КОКТЕЙЛЯ =================
// Только сервер, приславший feat.cards: бары на скрипте Google всё это не видят.
const cards = () => feat().cards === true;
const menuEd = () => cards() && mod("menu") && canEd("edit_menu");
/** Напитки с рецептами живут в «Меню», «Тех. карты» — только заготовки. Нет раздела «Меню» или сервер старый — всё по-прежнему. */
const split = () => cards() && mod("menu") && mod("tk");
const priceOk = s => /[1-9]/.test(String(s)) && !String(s).trim().startsWith("-");
const priceText = p => typeof p === "number" ? money(p) : String(p || "").trim() ? String(p).replace(/\s*₽/g, "").trim() + " ₽" : "";
const itemPrice = i => i.price ? money(i.price) : priceText(i.price_text);
/** Свежие данные о меню: тем, кто правит меню, — как в «Админ → Меню»; остальным — обычное меню. */
async function loadTkMenu(live) {
  if (!cards() || !mod("menu")) return;
  if (menuEd()) [S.amEdit, S.amData] = await Promise.all([rd("admin_barmenu", {}, { live }).catch(() => null), rd("admin_menu", {}, { live }).catch(() => null)]);
  else S.menu = await rd("menu", {}, { key: "menu", ttl: 60000, live }).catch(() => S.menu);
}
/** Меню изменили: сбросить копии и взять свежее. */
async function menuApply(r) {
  S.rcpPos = null; S.amEdit = r; S.menu = null; LS.set("menu", null); rdDrop("menu", "admin_menu", "admin_barmenu", "allergens");
  await loadTkMenu();
}
/** Название раздела, как в ключах скрытия («Пиво · Разливное»). */
function secTitle(sc, adm) {
  const x = sc.items[0] && ((adm && adm.bar) || []).find(i => i.row === sc.items[0].row && i.name === sc.items[0].name);
  return x ? x.section : sc.name;
}
/** Позиции меню с разделом и тем, видят ли их гости. */
function menuEntries(ed, adm) {
  const hid = (adm && adm.hidden) || { s: {}, i: {} }, bar = (adm && adm.bar) || [], out = [];
  for (const sc of ed.sections) for (const it of sc.items) {
    const a = bar.find(x => x.row === it.row && x.name === it.name) || bar.find(x => x.name === it.name);
    const sec = a ? a.section : sc.name, secHidden = !!hid.s["bar|" + sec];
    out.push({ it, sc, sec, secHidden, on: !secHidden && !hid.i["bar|" + sec + "|" + it.name], tk: it.tk || it.tk_auto || "" });
  }
  return out;
}
/** id техкарты → её позиция в меню {on, price, photo, name, e}. null — про меню ничего не известно. */
function tkMenuMap() {
  if (!cards() || !S.tk || !mod("menu")) return null;
  const map = new Map(), put = (id, x) => { const c = map.get(id); if (!c || (!c.on && x.on)) map.set(id, x); };
  if (menuEd() && S.amEdit && S.amData) {
    const ids = new Map();
    S.tk.recipes.forEach(r => { const k = tkeKey(r.name); if (!ids.has(k)) ids.set(k, r.id); });
    menuEntries(S.amEdit, S.amData).forEach(e => {
      const id = e.tk ? ids.get(tkeKey(e.tk)) : undefined;
      if (id !== undefined) put(id, { on: e.on, price: priceText(e.it.price), photo: e.it.photo_url, name: e.it.name, e });
    });
  } else {
    const mn = S.menu || LS.get("menu");
    if (!mn) return null;
    (mn.bar || []).forEach(i => { if (i.tk_id) put(i.tk_id, { on: true, price: itemPrice(i), photo: i.photo, name: i.name }); });
  }
  return map;
}
const tkSheetOf = r => S.tk.sheets.find(s => s.idx === r.sheet) || {};
const isPrepCard = r => !!(r.pf || tkSheetOf(r).pf);
/** Коктейли для счёта и фильтра: без заготовок и без «вывод». */
const isCocktail = r => !isPrepCard(r) && !/вывод/i.test(r.marker || "");
/** Техкарты, которых в меню нет совсем (скрытые позиции сюда не входят). */
function tkAddable(map) {
  const seen = new Set();
  S.tk.recipes.forEach(r => { if (map.has(r.id)) seen.add(tkeKey(r.name)); });
  return S.tk.recipes.filter(r => {
    const k = tkeKey(r.name);
    if (!isCocktail(r) || tkSheetOf(r).hidden || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// ---------- «Из техкарт»: отметить, поставить цены, добавить разом ----------
function t2mStart(name, sec) {
  S.t2m = { sel: new Set(name ? [name] : []), price: {}, q: name || "", same: "", sec: sec || "", newName: "" };
  push(renderTkToMenu);
}
ACT.t2mOpen = async ds => {
  try { await loadTK(); await loadTkMenu(); } catch (e) { return toast(e.message); }
  if (!S.amEdit || !S.amData) return toast("Меню сейчас не открылось — попробуй ещё раз");
  t2mStart("", ds.sec);
};
const t2mAll = () => tkAddable(tkMenuMap() || new Map());
const t2mShown = () => t2mAll().filter(r => !S.t2m.q.trim() || norm(r.name).includes(norm(S.t2m.q.trim())));
function renderTkToMenu() {
  const st = S.t2m;
  setHead(split() ? "Добавить в меню" : "Из техкарт", split() ? "рецепты, которых в меню ещё нет" : "заготовки сюда не попадают");
  if (!S.tk || !S.amEdit || !S.amData) {
    loading();
    const nav = S.nav;
    Promise.all([loadTK(), loadTkMenu()]).then(() => { if (nav === S.nav && S.amEdit && S.amData) renderTkToMenu(); else if (nav === S.nav) view.innerHTML = empty("😕", "Меню сейчас не открылось"); }).catch(e => { if (nav === S.nav) fail(e); });
    return;
  }
  if (!t2mAll().length) { view.innerHTML = '<div class="card"><h3>Всё в меню</h3><div class="muted">Новые рецепты появятся здесь сами.</div></div>'; return; }
  const secs = S.amEdit.sections;
  if (st.sec !== "new" && !secs.some(s => String(s.row) === st.sec)) st.sec = secs.length ? String(secs[0].row) : "new";
  view.innerHTML = `<div class="card cf">
      <label class="l" for="t2mSec">Раздел меню</label><select class="f" id="t2mSec">${secs.map(s => `<option value="${s.row}" ${String(s.row) === st.sec ? "selected" : ""}>${h(secTitle(s, S.amData))}</option>`).join("")}<option value="new" ${st.sec === "new" ? "selected" : ""}>Новый раздел…</option></select>
      <input class="f" id="t2mNew" maxlength="120" autocomplete="off" placeholder="Название раздела" aria-label="Название нового раздела" value="${h(st.newName)}" ${st.sec === "new" ? "" : "hidden"} style="margin-top:8px">
      <label class="l" for="t2mSame">Цена всем отмеченным, ₽</label><input class="f num" id="t2mSame" inputmode="decimal" maxlength="20" autocomplete="off" placeholder="750" value="${h(st.same)}">
    </div>
    <input class="search" id="t2mQ" type="search" placeholder="Поиск по названию" aria-label="Поиск напитка" autocomplete="off" value="${h(st.q)}">
    <button class="btn ghost cf-btn" data-act="t2mAll" id="t2mAllBtn"></button>
    <div class="card cf" id="t2mList"></div>
    <div class="t2m-bar"><div class="muted small" id="t2mNeed" aria-live="polite"></div><button class="btn" data-act="t2mAdd" id="t2mGo"></button></div>`;
  $("#t2mSec").addEventListener("change", e => { st.sec = e.target.value; $("#t2mNew").hidden = st.sec !== "new"; t2mFoot(); });
  $("#t2mNew").addEventListener("input", e => { st.newName = e.target.value; });
  $("#t2mSame").addEventListener("input", e => { st.same = e.target.value; });
  $("#t2mSame").addEventListener("change", e => {
    const v = e.target.value.trim();
    if (!v) return;
    if (!priceOk(v)) return toast("Цена — число, например 750");
    const list = t2mAll().filter(r => st.sel.has(r.name));
    if (!list.length) return toast("Сначала отметь напитки");
    list.forEach(r => { st.price[r.name] = v; });
    t2mDraw();
    toast("Цена поставлена всем отмеченным");
  });
  $("#t2mQ").addEventListener("input", e => { st.q = e.target.value; t2mDraw(); });
  t2mDraw();
}
function t2mDraw() {
  const st = S.t2m, list = t2mShown(), box = $("#t2mList");
  box.innerHTML = list.length ? list.map((r, n) => `<div class="t2m-row" data-i="${n}">
      <label class="t2m-ck"><input type="checkbox" ${st.sel.has(r.name) ? "checked" : ""} aria-label="Выбрать ${h(r.name)}"><span><b>${h(r.name)}</b><small>${h(tkSheetOf(r).title || "")}</small></span></label>
      <input class="f t2m-p num" inputmode="decimal" maxlength="20" autocomplete="off" placeholder="цена" aria-label="Цена: ${h(r.name)}" value="${h(st.price[r.name] || "")}"></div>`).join("")
    : '<div class="muted">Ничего не нашлось</div>';
  box.querySelectorAll(".t2m-row").forEach(row => {
    const r = list[Number(row.dataset.i)], ck = row.querySelector("input[type=checkbox]"), pr = row.querySelector(".t2m-p");
    ck.addEventListener("change", () => { if (ck.checked) st.sel.add(r.name); else st.sel.delete(r.name); t2mFoot(); });
    pr.addEventListener("input", () => {
      st.price[r.name] = pr.value;
      if (pr.value.trim() && !ck.checked) { ck.checked = true; st.sel.add(r.name); }
      t2mFoot();
    });
  });
  t2mFoot();
}
function t2mFoot() {
  const st = S.t2m, sel = t2mAll().filter(r => st.sel.has(r.name)), bad = sel.filter(r => !priceOk(st.price[r.name] || "")).length;
  const shown = t2mShown(), all = shown.length > 0 && shown.every(r => st.sel.has(r.name));
  $("#t2mAllBtn").textContent = all ? "Снять все" : "Выбрать все";
  view.querySelectorAll("#t2mList .t2m-row").forEach(row => {
    const r = shown[Number(row.dataset.i)];
    row.querySelector(".t2m-p").classList.toggle("need", st.sel.has(r.name) && !priceOk(st.price[r.name] || ""));
  });
  $("#t2mNeed").textContent = !sel.length ? "Отметь напитки" : bad ? `Без цены: ${bad}. Поставь цену или сними отметку` : "Все цены стоят";
  const go = $("#t2mGo");
  go.textContent = st.busy ? "Добавляю…" : sel.length ? `Добавить ${sel.length} в меню` : "Добавить в меню";
  go.disabled = !!st.busy || !sel.length || bad > 0;
}
ACT.t2mAll = () => {
  const st = S.t2m, shown = t2mShown(), all = shown.every(r => st.sel.has(r.name));
  shown.forEach(r => { if (all) st.sel.delete(r.name); else st.sel.add(r.name); });
  t2mDraw();
};
/** Телефон накрыл низ страницы клавиатурой (iPhone) — поднимаем панель над ней. */
function t2mKb() {
  const bar = $(".t2m-bar"), vv = window.visualViewport;
  if (!bar) return;
  const kb = Math.round(window.innerHeight - vv.height - vv.offsetTop);
  bar.style.bottom = kb > 80 ? kb + "px" : "";
}
if (window.visualViewport) ["resize", "scroll"].forEach(t => window.visualViewport.addEventListener(t, t2mKb));
ACT.t2mAdd = async () => {
  const st = S.t2m, list = t2mAll().filter(r => st.sel.has(r.name));
  if (st.busy || !list.length || list.some(r => !priceOk(st.price[r.name] || ""))) return;
  if (list.length > 200) return toast("За один раз — не больше 200");
  const secs = S.amEdit.sections, sc = secs.find(s => String(s.row) === st.sec);
  if (!sc && !st.newName.trim()) { toast("Впиши название раздела"); $("#t2mNew").focus(); return; }
  // по названию надёжнее, чем по номеру строки; одинаковые названия различаем строкой
  const where = !sc ? { section_name: st.newName.trim() } : secs.filter(s => tkeKey(s.name) === tkeKey(sc.name)).length === 1 ? { section_name: sc.name } : { section_row: sc.row };
  st.busy = true; t2mFoot();
  try {
    const r = await api("admin_barmenu_save", { op: "add_items", ...where, items: list.map(x => ({ name: x.name, price: st.price[x.name].trim(), tk: x.name })) });
    await menuApply(r);
    st.busy = false; st.sel.clear();
    toast(`Добавлено в меню: ${r.added}` + (r.skipped.length ? `, уже были: ${r.skipped.length}` : ""));
    if (S.t2m === st && S.stack[S.stack.length - 1] === renderTkToMenu) back();
  } catch (e) {
    st.busy = false; toast(e.message);
    if (S.t2m === st && $("#t2mGo")) t2mFoot();
  }
};

// ================= ТК =================
const stkIdle = () => !(S.nd && (S.nd.q.size || S.nd.busy)) && !(S.stk && ((S.stk.q && S.stk.q.size) || S.stk.busy || S.stk.made));  // сток: правок в пути нет
async function loadTK(live) {
  S.tk = await rd("tk", {}, { ttl: 60000, live, ok: stkIdle });  // из кэша сразу; свежие — в фоне, экран перерисуется
  // владелец: данные для правки (с номерами строк); ошибка («правится в таблице») — кнопок правки нет
  if (venue() && canEd("edit_tk") && (S.tkAdm === undefined || S.tkAdm)) S.tkAdm = await rd("admin_tk", {}, { ttl: 60000, live }).catch(() => false);
  return S.tk;
}
async function renderTK() {
  if (split()) return renderPreps();
  setHead("Тех. карты");
  if (!S.tk) loading();
  let d;
  try { d = await loadTK(true); } catch (e) { return fail(e); }
  await stkLoadForTK();
  if (cards()) {
    const nav = S.nav;
    await loadTkMenu(true).catch(() => {});
    if (nav !== S.nav) return;
  }
  const f = S.tkf;
  let html = `<input class="search" id="tkq" placeholder="Поиск по названию или составу" value="${h(f.q)}">`;
  html += `<div class="chips">${d.sheets.map(s => `<button class="chip ${!f.q && f.sheet === s.idx ? "on" : ""}" data-act="tkSheet" data-i="${s.idx}">${h(s.title)}</button>`).join("")}</div>`;
  if (S.tkAdm) html += `<div style="margin:0 0 10px"><button class="btn ghost sm" data-act="tkNew">＋ Техкарта</button></div>`;
  html += `<div id="tkList"></div>`;
  view.innerHTML = html;
  $("#tkq").addEventListener("input", e => { f.q = e.target.value; drawTKList(); view.querySelectorAll('[data-act="tkSheet"]').forEach(c => c.classList.toggle("on", !f.q && Number(c.dataset.i) === f.sheet)); });
  drawTKList();
}
/** «Заготовки»: то, что готовят заранее; рецепты напитков — в «Меню». */
async function renderPreps() {
  setHead("Заготовки");
  if (!S.tk) loading();
  const nav = S.nav;
  try { await loadTK(true); } catch (e) { return nav === S.nav ? fail(e) : null; }
  await stkLoadForTK();
  if (nav !== S.nav) return;
  const f = S.tkf, any = S.tk.recipes.some(isPrepCard);
  if (S.tkAdm && any) $("#headAct").innerHTML = '<button class="ed-btn" data-act="prepNew">＋ Заготовка</button>';
  if (!any) {
    view.innerHTML = `<div class="card nl-start">${empty("🧪", "<b>Заготовок пока нет</b>")}<div class="muted">Здесь всё, что готовят заранее: сиропы, премиксы, соки. Приложение подскажет, что пора сделать, и пересчитает рецепт на нужный объём.</div>
      ${S.tkAdm ? '<button class="btn cf-btn" data-act="prepNew">Добавить первую заготовку</button>' : ""}</div>`;
    return;
  }
  view.innerHTML = `<div class="muted small" style="margin:0 4px 10px">Премиксы, сиропы, соки — то, что готовят заранее.</div><input class="search" id="tkq" type="search" placeholder="Название или состав" aria-label="Поиск заготовки" autocomplete="off" value="${h(f.q)}"><div id="tkList"></div>`;
  $("#tkq").addEventListener("input", e => { f.q = e.target.value; drawTKList(); });
  drawTKList();
}
/** Поиск по названию и составу: все слова запроса должны найтись. */
function tkHit(r, q) { const hay = norm(r.name + " " + r.ing.map(i => i.name).join(" ")); return norm(q).split(/\s+/).filter(Boolean).every(w => hay.includes(w)); }
function drawPreps() {
  const q = S.tkf.q.trim(), list = S.tk.recipes.filter(r => isPrepCard(r) && tkHit(r, q)), groups = new Map();
  list.forEach(r => {
    const sh = tkSheetOf(r), g = !sh.pf ? "Другие заготовки" : r.section || String(sh.title || "").replace(/^[^0-9a-zа-яё]+/i, "") || "Заготовки";
    groups.set(g, (groups.get(g) || []).concat(r));
  });
  $("#tkList").innerHTML = (q ? "" : prepBlock()) + (list.length ? [...groups].map(([g, rs]) => tkGroup(g, rs, () => "")).join("") : `<div class="card">${empty("🔍", "Ничего не нашлось")}</div>`);
  stkBind();
}
/** Группа рецептов списком; mark — что показать под названием. */
function tkGroup(g, rs, mark) {
  const sub = r => h(r.ing.slice(0, 4).map(i => i.name).join(", ")) + (r.ing.length > 4 ? "…" : "");
  return newLook() && !wide()
    ? `<div class="nl-sect2">${h(g)} · ${rs.length}</div>${tkCells(rs, mark)}`
    : `<div class="card"><h2>${h(g)} · ${rs.length}</h2><div class="list">${rs.map(r => `<div class="item tap chev" data-act="recipe" data-id="${r.id}"><div class="grow"><div class="t">${r.pf ? "🧪 " : ""}${h(r.name)} ${badge(r)}</div>${mark(r)}<div class="s">${sub(r)}</div></div></div>`).join("")}</div></div>`;
}
const tkCells = (rs, mark) => `<div class="nl-list">${rs.map(r => `<button class="nl-cell" data-act="recipe" data-id="${r.id}"><span class="nl-sq">${nlSvg(isPrepCard(r) ? "flask" : "cocktail")}</span><span class="nl-tx"><b>${h(r.name)} ${badge(r)}</b>${mark(r)}
  <small>${h(r.ing.slice(0, 4).map(i => i.name).join(", "))}${r.ing.length > 4 ? "…" : ""}</small></span><span class="nl-chev">${nlSvg("right")}</span></button>`).join("")}</div>`;
function norm(s) { return s.toLowerCase().replace(/ё/g, "е"); }
/** 1 заявка, 2 заявки, 5 заявок */
function plural(n, one, few, many) { const a = n % 100, b = n % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many; }
function drawTKList() {
  if (split()) return drawPreps();
  const d = S.tk, f = S.tkf;
  const map = tkMenuMap();
  let list;
  if (f.q.trim()) {
    const words = norm(f.q).split(/\s+/).filter(Boolean);
    list = d.recipes.filter(r => { const hay = norm(r.name + " " + r.ing.map(i => i.name).join(" ")); return words.every(w => hay.includes(w)); });
    list.sort((a, b) => (norm(a.name).includes(words[0]) ? 0 : 1) - (norm(b.name).includes(words[0]) ? 0 : 1) || a.pf - b.pf);
  } else {
    list = d.recipes.filter(r => r.sheet === f.sheet);
  }
  const box = $("#tkList");
  const shPf = !f.q.trim() && (d.sheets.find(s => s.idx === f.sheet) || {}).pf;
  let head = shPf ? prepBlock() : "";  // заведения: на листе заготовок сверху — что нужно сделать
  const inMenu = r => !!(map.get(r.id) && map.get(r.id).on);
  if (map && menuEd() && !shPf) {
    // считаем только то, что на экране: открытую вкладку или найденное поиском; всё в меню — строки нет
    const out = list.filter(r => !isPrepCard(r) && !inMenu(r)), only = f.m === "out" && out.length > 0;
    const add = new Set(tkAddable(map).map(r => r.id)), canAdd = out.some(r => add.has(r.id));
    if (out.length) head = `<div class="chips tk-out"><button class="chip ${only ? "on" : ""}" data-act="tkFilter" aria-pressed="${only}">Не в меню · ${out.length}</button>${canAdd ? '<button class="chip" data-act="t2mOpen">＋ Добавить в меню</button>' : ""}</div>`;
    if (only) list = out;
  }
  const mst = r => !map || isPrepCard(r) ? "" : inMenu(r)
    ? `<span class="tk-st on">в меню${map.get(r.id).price ? " · " + h(map.get(r.id).price) : ""}</span>` : '<span class="tk-st off">не в меню</span>';
  if (!list.length) { box.innerHTML = head + `<div class="card">${empty("🔍", f.q.trim() ? "Ничего не нашёл" : "Здесь пока пусто")}</div>`; stkBind(); return; }
  const groups = [];
  for (const r of list) {
    const g = f.q ? (r.pf ? "ПФ и допы" : "Позиции") : (r.pf ? "ПФ и допы" : (r.section || "Позиции"));
    let grp = groups.find(x => x[0] === g); if (!grp) groups.push(grp = [g, []]);
    grp[1].push(r);
  }
  groups.sort((a, b) => (a[0] === "ПФ и допы") - (b[0] === "ПФ и допы"));
  if (newLook() && !wide()) {
    box.innerHTML = head + groups.map(([g, rs]) => `<div class="nl-sect2">${h(g)} · ${rs.length}</div><div class="nl-list">${rs.slice(0, 200).map(r =>
      `<button class="nl-cell" data-act="recipe" data-id="${r.id}"><span class="nl-sq">${nlSvg(r.pf ? "flask" : "cocktail")}</span><span class="nl-tx"><b>${h(r.name)} ${badge(r)}</b>${mst(r)}
        <small>${h(r.ing.slice(0, 4).map(i => i.name).join(", "))}${r.ing.length > 4 ? "…" : ""}</small></span><span class="nl-chev">${nlSvg("right")}</span></button>`).join("")}</div>`).join("");
    stkBind();
    return;
  }
  box.innerHTML = head + groups.map(([g, rs]) => `<div class="card"><h2>${h(g)} · ${rs.length}</h2><div class="list">${rs.slice(0, 200).map(r => `
    <div class="item tap chev" data-act="recipe" data-id="${r.id}"><div class="grow"><div class="t">${r.pf ? "🧪 " : ""}${h(r.name)} ${badge(r)}</div>${mst(r)}
    <div class="s">${h(r.ing.slice(0, 4).map(i => i.name).join(", "))}${r.ing.length > 4 ? "…" : ""}</div></div></div>`).join("")}</div></div>`).join("");
  stkBind();
}
/** Заведения: заготовки стока (связаны с ТК по названию), остатки правят бармены. */
const prepItems = () => venue() && S.stock && S.stock.venue && S.stock.editable_have ? S.stock.items.filter(i => i.link) : [];
async function stkLoadForTK() {
  if (!venue() || !mod("stock") || (S.stock && Date.now() - (S.stockT || 0) < 30000)) return;
  try { S.stock = await rd("stock", {}, { live: true, ok: stkIdle }); S.stockT = Date.now(); } catch (e) { /* стока нет или нет доступа — блок просто не показываем */ }
}
/** «Нужно сделать»: заготовки с make > 0 (и те, что трогали только что — чтобы строка не прыгала). */
function prepBlock() {
  const all = prepItems();
  if (!all.length) return "";
  all.forEach(i => { i.make = stkMake(i); });
  const st = stkState(), list = all.filter(i => i.make > 0 || st.q.has(i.row) || st.made === i.row);
  const n = all.filter(i => i.make > 0).length;
  if (cards() && !list.length && !all.some(i => i.need > 0)) return `<div class="card"><h2 style="margin:0">Нужно сделать</h2><div class="muted small" style="padding:8px 0 2px">Пока ни у одной заготовки не указано, сколько держать. ${needOn() ? "Впиши минимумы — и здесь появится" : "Когда их укажут, здесь появится"}, что пора сделать.</div>${needOn() ? '<button class="btn cf-btn" style="margin-top:12px" data-act="needOpen" data-k="prep">Указать минимумы</button>' : ""}</div>`;
  return `<div class="card"><div class="row between"><h2 style="margin:0">Нужно сделать · <span id="tkMakeCnt">${n}</span></h2><span class="muted small" id="stkStat" style="min-height:1.2em"></span></div>
    ${list.length ? `<div class="list" style="margin-top:6px">${list.map(i => stkRow(i, true, st, "prep")).join("")}</div>` : `<div class="muted small" style="padding:8px 0 2px">Всё есть, делать ничего не нужно ✅</div>`}${needOn() ? '<button class="btn ghost cf-btn" style="margin-top:10px" data-act="needOpen" data-k="prep">Минимумы</button>' : ""}</div>`;
}
function badge(r) {
  const m = (r.marker || "").toUpperCase();
  if (m.includes("NEW")) return '<span class="tag ok">NEW</span>';
  if (m.includes("ВЫВОД")) return '<span class="tag bad">выводим</span>';
  return "";
}
ACT.tkSheet = ds => { S.tkf.sheet = Number(ds.i); S.tkf.q = ""; S.tkf.m = "all"; renderTK(); };
ACT.tkFilter = () => { S.tkf.m = S.tkf.m === "out" ? "all" : "out"; drawTKList(); };
ACT.recipe = ds => { S.rcpPos = null; push(() => renderRecipe(ds.id)); };

function byId(id) { return S.tk.recipes.find(r => r.id === id); }
function packetSize(r) { return r.yield && r.packets ? r.yield / r.packets : null; }
function scale(r, vol) {
  return r.ing.map(i => {
    if (i.per !== null && r.portion) return i.per * vol / r.portion;
    if (i.amount !== null && r.yield) return i.amount * vol / r.yield;
    return null;
  });
}
function renderRecipe(id, calc) {
  const r = byId(id);
  if (!r) { view.innerHTML = empty("😕", "Тех. карта пропала — обнови список"); return; }
  // единая карточка: цена и «в меню»; pos — позиция, с которой открыли из меню
  const map = cards() && !isPrepCard(r) ? tkMenuMap() : null, mx = map && map.get(r.id);
  const pos = map && S.rcpPos && S.rcpPos.id === r.id ? S.rcpPos : null, inMenu = !!(pos || (mx && mx.on));
  const price = !map ? "" : pos ? pos.price : inMenu ? mx.price : "не в меню";
  setHead(r.name, [(S.tk.sheets.find(s => s.idx === r.sheet) || {}).title || "", map ? (inMenu ? "в меню" : "не в меню") : ""].filter(Boolean).join(" · "));
  const ps = packetSize(r);
  const si = prepItems().find(x => x.link === r.id) || null;  // заведения: остаток этой заготовки в стоке
  if (si) si.make = stkMake(si);
  const c = calc || (si && si.make > 0 ? stockCalc(si, r) : { mode: "batch", n: 1 });  // нужно сделать — сразу пересчёт на «сделать»
  S.rcp = { id, top: S.stack[S.stack.length - 1] };
  const vol = c.mode === "ml" ? c.n : c.mode === "pack" ? c.n * (ps || 0) : c.mode === "port" ? c.n * (r.portion || 0) : (r.yield || null);
  const amounts = vol ? scale(r, vol) : r.ing.map(i => i.amount);
  let html = si ? `<div class="card soft"><div class="row between" style="margin-bottom:4px"><div class="muted small">Остаток · держать ${stkAmt(si, si.need || 0) || 0}</div><span class="muted small" id="stkStat" style="min-height:1.2em"></span></div>
      ${stkRow(si, true, stkState(), "card")}${c.note ? `<div class="muted small" style="margin-top:6px">${h(c.note)}</div>` : ""}</div>`
    : c.stock && !venue() ? `<div class="card soft"><div class="row between"><div><div class="muted small">Сток · ${h(c.stock.name)}</div>
      <div>Нужно сделать <b class="num">${fmt(c.stock.make)} ${h(c.stock.unit)}</b>${c.note ? ` <span class="muted small">— ${h(c.note)}</span>` : ""}</div></div>
      <button class="btn sm ghost" data-act="stockPick" data-n="${h(c.stock.name)}">Другая ТК</button></div></div>` : "";
  const nlr = newLook() && !wide();
  const rfact = (t, v) => v ? `<div><small>${t}</small><b class="num">${v}</b></div>` : "";
  html += nlr ? `${badge(r) ? `<div class="nl-dtitle">${badge(r)}</div>` : ""}
    <div class="nl-facts">${rfact("Цена", h(price))}${rfact("Выход", r.yield ? `${fmt(r.yield)} ${h(r.unit)}` : "")}${rfact("Пакетов", r.packets && !r.pf ? fmt(r.packets) : "")}${rfact("Порция", r.portion && !r.pf ? `${fmt(r.portion)} ${h(r.unit)}` : "")}</div><div class="nl-top">`
    : `<div class="card"><div class="row between"><h3>${r.pf ? "🧪 " : ""}${h(r.name)}</h3>${badge(r)}</div>
    <div class="muted small">${[h(price), r.yield ? `выход ${fmt(r.yield)} ${h(r.unit)}` : "", r.packets && !r.pf ? `${fmt(r.packets)} пак.` : "", r.portion && !r.pf ? `порция ${fmt(r.portion)} ${h(r.unit)}` : ""].filter(Boolean).join(" · ")}</div>`;
  const ed = tkAdmFind(r.name);
  if (cards()) {
    if (ed || (menuEd() && !isPrepCard(r) && S.amEdit && S.amData && (mx || isCocktail(r)))) html += `<button class="btn ghost cf-btn" data-act="cardEdit" data-id="${r.id}">${nlSvg("pencil")} Изменить</button>`;
    if (split() && map && menuEd() && S.amEdit && S.amData) html += inMenu ? `<button class="btn ghost cf-btn" data-act="rcpMenu" data-id="${r.id}" data-hide="1">Убрать из меню</button>`
      : `<button class="btn cf-btn" data-act="rcpMenu" data-id="${r.id}">${mx ? "Вернуть в меню" : "Поставить цену и добавить в меню"}</button>`;
  } else if (ed) html += `<button class="btn ghost sm" style="margin-top:8px" data-act="tkEdit" data-from="recipe" data-sheet="${h(ed.sh.name)}" data-row="${ed.rec.row}">✎ Править</button>`;
  const mal = alOn() && map ? alOfRecipe(r, mx, pos) : null;
  if (mal) html += mal;
  else if (r.allergens.length) html += `<div style="margin-top:8px">${r.allergens.map(a => `<span class="tag warn">${h(S.tk.allergen_titles[a])}</span>`).join(" ")}
    ${r.allergens_checked ? "" : '<span class="muted small">— подсказка, не проверено</span>'}</div>`;
  html += `</div><div class="card"><h2>Пересчитать</h2><div class="chips">
    ${[["batch", "Как в ТК"], ["ml", r.unit === "гр" ? "Граммы" : "Миллилитры"], ...(ps && (!r.pf || c.mode === "pack") ? [["pack", "Пакеты"]] : []), ...(r.portion && !r.pf ? [["port", "Порции"]] : [])]
      .map(([m, t]) => `<button class="chip ${c.mode === m ? "on" : ""}" data-act="calcMode" data-id="${r.id}" data-m="${m}">${t}</button>`).join("")}</div>`;
  if (c.mode !== "batch") html += `<div class="row"><input class="f num" id="calcN" type="number" inputmode="decimal" min="0" step="any" value="${c.n}" style="max-width:140px">
    <span class="muted">${c.mode === "ml" ? h(r.unit) : c.mode === "pack" ? `пак. × ${fmt(ps)} ${h(r.unit)}` : `порц. × ${fmt(r.portion)} ${h(r.unit)}`}</span></div>
    ${vol ? `<div class="muted small" style="margin-top:6px">Итого выход: <b>${fmt(vol)} ${h(r.unit)}</b></div>` : ""}`;
  html += `<table class="t" style="margin-top:8px"><tr><th>Компонент</th><th class="r">Кол-во</th></tr>`;
  r.ing.forEach((i, n) => {
    const a = amounts[n];
    const name = i.link ? `<span class="pf" data-act="recipe" data-id="${i.link}">🧪 ${h(i.name)}</span>` : h(i.name);
    html += `<tr><td>${name}${venue() && i.brand ? ` <span class="muted small">${h(i.brand)}</span>` : ""}</td><td class="r num">${a !== null && a !== undefined ? `${fmt(a)} ${h(i.unit)}` : '<span class="muted">—</span>'}</td></tr>`;
  });
  html += `</table></div>`;
  if (r.method) html += nlr ? `<div class="card"><h2>Приготовление</h2><ol class="nl-steps">${r.method.trim().split(/\n+/).map(x => x.trim().replace(/^\d+[.)]\s*/, "")).filter(Boolean).map(x => `<li>${h(x)}</li>`).join("")}</ol></div>`
    : `<div class="card"><h2>Приготовление</h2><div class="method">${h(r.method.trim())}</div></div>`;
  const usedIn = S.tk.recipes.filter(x => x.ing.some(i => i.link === r.id));
  if (usedIn.length) html += nlr ? `<div class="nl-sect2">Используется в</div><div class="nl-list">${usedIn.map(x => `<button class="nl-cell" data-act="recipe" data-id="${x.id}"><span class="nl-sq">${nlSvg(x.pf ? "flask" : "cocktail")}</span><span class="nl-tx"><b>${h(x.name)}</b></span><span class="nl-chev">${nlSvg("right")}</span></button>`).join("")}</div>`
    : `<div class="card"><h2>Используется в</h2><div class="list">${usedIn.map(x => `<div class="item tap chev" data-act="recipe" data-id="${x.id}"><div class="t">${h(x.name)}</div></div>`).join("")}</div></div>`;
  // фото позиции меню бара, связанной с этой ТК, — из уже загруженного меню, сервер не ждём
  const mn = S.menu || LS.get("menu"), mi = ((mn && mn.bar) || []).find(x => x.tk_id === r.id && x.photo);
  const ph = pos && pos.photo ? { photo: pos.photo, name: r.name } : mx && mx.photo ? mx : mi;
  view.innerHTML = (ph ? `<img class="hero-photo" src="${h(photoSrc(ph.photo, 1000))}" alt="${h(ph.name)}">` : "") + html;
  stkBind();
  const inp = $("#calcN");
  if (inp) inp.addEventListener("change", e => {
    const v = parseFloat(String(e.target.value).replace(",", "."));
    replaceTop(() => renderRecipe(id, { ...c, n: v > 0 ? v : 1, note: "" }));
  });
}
/** С карточки: убрать напиток из меню (рецепт и цена остаются) или вернуть. */
ACT.rcpMenu = async (ds, el) => {
  const r = byId(ds.id), hide = !!ds.hide, p = S.rcpPos && S.rcpPos.id === ds.id ? S.rcpPos : null;
  if (!r) return;
  el.disabled = true;
  const nav = S.nav;
  try {
    await loadTkMenu();
    const es = menuEntries(S.amEdit, S.amData).filter(e => tkeKey(e.tk) === tkeKey(r.name));
    const e = es.find(x => p && x.it.name === p.name && x.sec === p.section) || es.find(x => x.on === hide) || es[0];
    if (!e) return nav === S.nav ? t2mStart(r.name) : null;
    if (!hide && e.secHidden) { el.disabled = false; return toast(`Раздел «${e.sec}» скрыт целиком — включи его в «Меню» → «Изменить»`); }
    if (!hide && !priceOk(e.it.price)) return nav === S.nav ? ACT.cardEdit({ id: ds.id }) : null;
    await api("admin_menu_hide", { kind: "i", key: "bar|" + e.sec + "|" + e.it.name, hide });
    await menuApply(S.amEdit);
    toast(hide ? "Убрано из меню. Рецепт — внизу «Меню», в блоке «Не в меню»" : "Снова в меню");
    if (nav === S.nav) replaceTop(() => renderRecipe(ds.id));
  } catch (err) { toast(err.message); el.disabled = false; }
};
ACT.calcMode = ds => {
  const r = byId(ds.id), ps = packetSize(r);
  const n = ds.m === "ml" ? (r.yield || 1000) : ds.m === "pack" ? (r.packets || 1) : ds.m === "port" ? Math.round((r.yield || 0) / (r.portion || 1)) || 10 : 1;
  replaceTop(() => renderRecipe(ds.id, { mode: ds.m, n }));
};

// ================= ТК: правка (только владелец) =================
const TK_UNITS = ["мл", "г", "шт", "дэш", "ст.л"];
const tkeKey = s => norm(String(s || "")).replace(/\s+/g, " ").trim();
/** Рецепт в данных для правки (admin_tk) — по названию; там же настоящие номера строк в таблице. */
function tkAdmFind(name) {
  if (!S.tkAdm) return null;
  for (const sh of S.tkAdm.sheets) { const rec = sh.recipes.find(r => r.name === name); if (rec) return { sh, rec }; }
  return null;
}
function tkeNum(s) { const t = String(s === null || s === undefined ? "" : s).replace(",", ".").replace(/\s/g, ""); return t === "" ? null : Number(t); }
function tkeBlank() { return { name: "", brand: "", bm: false, amount: "", unit: "мл", per: null, oa: undefined }; }
const tkIsPfName = n => /заготов|(^|\s)пф(\s|$)/i.test(String(n || ""));
/** Рецепт из admin_tk → значения полей формы. */
function tkeVals(rec) {
  const nz = x => x === null || x === undefined ? "" : String(x);
  return { name: rec.name, marker: /new/i.test(rec.marker) ? "NEW" : /вывод/i.test(rec.marker) ? "вывод" : "", yield: nz(rec.yield), portion: nz(rec.portion), packets: nz(rec.packets), method: rec.method || "",
    stock_need: rec.stock && rec.stock.need !== null && rec.stock.need !== undefined ? nz(rec.stock.need) : "", stock_unit: rec.stock ? rec.stock.unit : "",
    ing: rec.ing.map(i => ({ name: i.name, amount: nz(i.amount), unit: i.unit || "", per: i.per, oa: i.amount,
      sm0: i.stock_match === undefined ? undefined : i.stock_match, n0: i.name, u0: i.unit || "", brand: i.brand || "", b0: i.brand || "", bm: !!i.brand_menu })) };
}
/** mk — листа ещё нет, заведём при сохранении; menu — что поставить в блоке «Меню» новому напитку. */
function tkeOpen(sheet, row, from, mk, menu) {
  const sh = S.tkAdm && S.tkAdm.sheets.find(s => s.name === sheet), rec = row && sh ? sh.recipes.find(r => r.row === row) : null;
  if (!S.tkAdm || (!sh && !mk) || (row && !rec)) return toast("Техкарты изменились — обнови экран");
  const v = rec ? tkeVals(rec)
    : { name: "", marker: "", yield: "", portion: "", packets: "", method: "", stock_need: "", stock_unit: "", ing: [tkeBlank()] };
  S.tke = { sheet, row: row || null, was: rec ? rec.name : "", from, v, pf: !!(rec && rec.pf), stock_row: rec && rec.stock ? rec.stock.row : null, oy: rec ? rec.yield : null, op: rec ? rec.portion : null };
  if (menuEd() && S.amEdit && S.amData) S.tke.m = tkeMenuInit(rec ? rec.name : "");
  S.tke.mk = !sh;
  if (menu && S.tke.m) Object.assign(S.tke.m.v, menu);
  push(renderTkForm);
}
ACT.tkEdit = async ds => {
  if (cards()) await loadTkMenu().catch(() => {});
  tkeOpen(ds.sheet, Number(ds.row), ds.from || "recipe");
};
/** «Изменить» на карточке: есть право на рецепт — полная форма, только на меню — форма позиции. */
ACT.cardEdit = async ds => {
  try { await loadTkMenu(); } catch (e) { return toast(e.message); }
  const r = byId(ds.id);
  if (!r) return;
  const ed = canEd("edit_tk") && tkAdmFind(r.name);
  if (ed) return tkeOpen(ed.sh.name, ed.rec.row, "recipe");
  const x = (tkMenuMap() || new Map()).get(r.id);
  if (!x || !x.e) return t2mStart(r.name);  // в меню ещё нет — сразу ставим цену
  S.bm = { kind: "item", row: x.e.it.row, sec: x.e.sc.row, sk: "", was: x.e.it.name, v: x.e.it };
  push(renderBarMenuForm);
};
/** Что открывает «Добавить» в разделе меню: напиток с рецептом, а без права на рецепты — просто позиция. */
const drinkAct = () => split() && S.tkAdm ? "drinkNew" : "bmItem";
ACT.prepNew = () => {
  if (!S.tkAdm) return;
  const sh = S.tkAdm.sheets.find(s => tkIsPfName(s.name) && !s.hidden) || S.tkAdm.sheets.find(s => tkIsPfName(s.name));
  tkeOpen(sh ? sh.name : "ТК Заготовки", 0, "list", !sh);
};
ACT.drinkNew = async ds => {
  const nav = S.nav;
  if (cards()) await loadTkMenu().catch(() => {});
  if (nav !== S.nav || !S.tkAdm) return;
  const sc = ds.sec && S.amEdit ? S.amEdit.sections.find(x => String(x.row) === ds.sec) : null;
  if (ds.sec && !sc) return toast("Меню изменилось — обнови экран");
  // лист таблицы человеку не важен: одноимённый с разделом, иначе первый обычный
  const drinks = S.tkAdm.sheets.filter(s => !tkIsPfName(s.name) && !s.hidden), bare = s => tkeKey(s.name.replace(/^ТК\s*/i, ""));
  const sh = (sc && drinks.find(s => bare(s) === tkeKey(sc.name))) || drinks[0];
  tkeOpen(sh ? sh.name : "ТК Напитки", 0, "list", !sh, sc ? { on: true, sec: String(sc.row), secName: sc.name } : null);
};
ACT.tkNew = async ds => {
  if (cards()) await loadTkMenu().catch(() => {});
  const adm = S.tkAdm;
  if (!adm || !adm.sheets.length) return toast("Сначала заведи лист (Админ → Техкарты)");
  let name = ds.sheet;
  if (!name) {  // по открытой вкладке списка
    const cur = S.tk && S.tk.sheets.find(s => s.idx === S.tkf.sheet);
    const m = cur && adm.sheets.find(s => cur.title.includes(s.name.replace(/^ТК\s*/i, "")));
    name = (m || adm.sheets[0]).name;
  }
  tkeOpen(name, 0, ds.from || "list");
};
/** Значения формы → в состояние (перед любой перерисовкой). */
function tkeRead() {
  const b = S.tke, g = id => { const e = $("#" + id); return e ? e.value : ""; };
  if (b.m && $("#tkeOn")) {
    const sec = $("#tkeSec"), o = sec.options[sec.selectedIndex];
    Object.assign(b.m.v, { on: $("#tkeOn").checked, price: g("tkePrice"), sec: sec.value, secName: o ? o.dataset.n || "" : "", desc: g("tkeDesc"), name_en: g("tkeNameEn"), desc_en: g("tkeDescEn") });
    b.m.en = $("#tkeEnBox").open;
  }
  if ($("#tkeSheet")) b.sheet = g("tkeSheet");
  if ($("#tkeRare")) b.rare = $("#tkeRare").open;
  Object.assign(b.v, { name: g("tkeName"), marker: g("tkeMarker"), yield: g("tkeYield"), portion: g("tkePortion"), packets: g("tkePackets"), method: g("tkeMethod"), stock_need: $("#tkeNeed") ? g("tkeNeed") : b.v.stock_need });
  view.querySelectorAll(".tke-ing").forEach(row => {
    const i = b.v.ing[Number(row.dataset.i)];
    if (!i) return;
    i.name = row.querySelector(".tke-n").value; i.amount = row.querySelector(".tke-a").value; i.unit = row.querySelector(".tke-u").value;
    if (row.querySelector(".tke-b")) i.brand = row.querySelector(".tke-b").value.trim();
  });
}
/** Поле «Держать на остатке»: у заготовок (лист заготовок или уже заготовка) при включённом стоке. */
function tkeStockOn() { const b = S.tke; return (!cards() || canEd("edit_stock")) && !!(S.tkAdm && S.tkAdm.stock_on && (b.row ? b.pf : tkIsPfName(b.sheet))); }
/** Единица стока для заготовки: из стока, а пока строки нет — по ингредиентам (мл → л, г → кг). */
function tkeStockUnit() {
  const b = S.tke, first = (b.v.ing.find(i => i.unit && i.unit.trim()) || {}).unit || "мл";
  if (b.stock_row && b.v.stock_unit) return b.v.stock_unit;
  if (b.v.ing.some(i => /^мл\.?$/i.test(String(i.unit).trim()))) return "л";
  const u = String(first).trim().toLowerCase().replace(/\.$/, "");
  return u === "мл" ? "л" : u === "г" || u === "гр" ? "кг" : first;
}
function tkeStockSync() {
  const box = $("#tkeStockBox"), u = $("#tkeNeedU");
  if (!box) return;
  tkeRead();
  box.hidden = !tkeStockOn();
  if (u) u.textContent = tkeStockUnit();
}
function tkeRow(i, n, total, pf) {
  const isPf = pf.has(tkeKey(i.name));
  return `<div class="tke-ing" data-i="${n}">
    <div class="tke-l1"><input class="f tke-n" maxlength="120" autocomplete="off" role="combobox" aria-expanded="false" aria-autocomplete="list" placeholder="Ингредиент" value="${h(i.name)}" aria-label="Ингредиент">
      <input class="f tke-a num" inputmode="decimal" placeholder="Кол-во" value="${h(i.amount)}" aria-label="Количество">
      <input class="f tke-u" list="tkeUnits" maxlength="20" autocomplete="off" placeholder="Ед." value="${h(i.unit)}" aria-label="Единица">
      <div class="tke-dd" role="listbox" hidden></div></div>
    <div class="tke-sm small" hidden></div><div class="tke-add" hidden></div>
    <div class="tke-l2"><span class="tke-pf" title="заготовка" ${isPf ? "" : "hidden"}>🧪</span>
      ${cards() ? `<input class="f tke-b" list="tkeBrands" maxlength="80" autocomplete="off" placeholder="Бренд" value="${h(i.brand || "")}" aria-label="Бренд" ${isPf ? "hidden" : ""}>` : ""}<span class="grow"></span>
      <span class="tke-ctl"><button class="btn ghost sm" data-act="tkeMove" data-i="${n}" data-d="-1" ${n === 0 ? "disabled" : ""} aria-label="Выше">↑</button><button class="btn ghost sm" data-act="tkeMove" data-i="${n}" data-d="1" ${n === total - 1 ? "disabled" : ""} aria-label="Ниже">↓</button><button class="btn ghost sm" data-act="tkeDelIng" data-i="${n}" aria-label="Убрать">✕</button></span></div></div>`;
}
/** Форма, когда напитки в «Меню»: сперва главное, редкие поля — под «Дополнительно». */
function tkeSplitHtml(fld, pf) {
  const b = S.tke, v = b.v, adm = S.tkAdm, drink = tkeCocktail(), pfs = adm.sheets.filter(s => tkIsPfName(s.name));
  setHead(b.row ? b.was : drink ? "Новый напиток" : "Новая заготовка", b.row ? "правка" : "");
  const group = !drink && !b.row && !b.mk && pfs.length > 1 ? `<label class="l" for="tkeSheet">Группа</label><select class="f" id="tkeSheet">${pfs.map(s => `<option value="${h(s.name)}" ${s.name === b.sheet ? "selected" : ""}>${h(s.name.replace(/^ТК\s*/i, ""))}</option>`).join("")}</select>` : "";
  const stock = `<div id="tkeStockBox" ${tkeStockOn() ? "" : "hidden"}><label class="l" for="tkeNeed">Держать на остатке</label>
      <div class="row" style="gap:8px"><input class="f num" id="tkeNeed" inputmode="decimal" autocomplete="off" placeholder="0" value="${h(v.stock_need)}" style="max-width:120px"><span class="muted" id="tkeNeedU">${h(tkeStockUnit())}</span></div>
      <div class="muted small" style="margin-top:6px">Сколько должно быть к закрытию. По этому числу бармены видят, что пора сделать. Пусто — не держим.</div></div>`;
  const yld = fld("tkeYield", drink ? "Выход" : "Сколько получается по рецепту", v.yield, 'inputmode="decimal" placeholder="1000"');
  const rare = `<label class="l" for="tkeMarker">Пометка</label><select class="f" id="tkeMarker">${[["", "нет"], ["NEW", "NEW — новинка"], ["вывод", "вывод — убираем"]].map(([k, t]) => `<option value="${k}" ${v.marker === k ? "selected" : ""}>${t}</option>`).join("")}</select>
      ${drink ? yld : ""}<div class="tke-2"><div>${fld("tkePortion", "Порция", v.portion, 'inputmode="decimal"')}</div><div>${fld("tkePackets", "Пакеты", v.packets, 'inputmode="decimal"')}</div></div>`;
  return `<div class="card cf">${fld("tkeName", "Название", v.name, `maxlength="120" placeholder="${drink ? "Например, Банановый" : "Например, Имбирный сироп"}"`)}${group}${drink ? "" : yld + stock}</div>
  ${drink ? tkeMenuBlocks() : ""}
  <div class="card tke-sp"><h2>Состав</h2>${v.ing.map((i, n) => tkeRow(i, n, v.ing.length, pf)).join("")}
    <div class="row tke-more"><button class="btn ghost sm" data-act="tkeAdd">＋ Ингредиент</button>
      <select class="f" id="tkePfAdd" aria-label="Добавить заготовку" ${adm.pf.length ? "" : "hidden"}><option value="">＋ Заготовка…</option>${adm.pf.map(x => `<option>${h(x)}</option>`).join("")}</select></div>
    ${drink && !b.row && b.m ? '<div class="muted small" style="margin-top:8px">Пиво, вино и другое без рецепта: состав можно не заполнять.</div>' : ""}</div>
  <div class="card cf"><label class="l" for="tkeMethod">Приготовление</label><textarea class="f" id="tkeMethod" rows="4" maxlength="1000" placeholder="Каждый шаг с новой строки">${h(v.method)}</textarea>
    <details id="tkeRare" ${b.rare ? "open" : ""}><summary class="cf-sum">Дополнительно</summary>${rare}</details></div>
  <div class="card"><button class="btn" style="width:100%" data-act="tkeSave">Сохранить</button>
    ${drink && b.m && !b.m.row ? '<div class="muted small" style="margin-top:8px">Фото можно добавить после сохранения.</div>' : ""}
    ${b.row ? `<button class="btn danger" style="margin-top:10px" data-act="tkeDel">Удалить ${drink ? "рецепт" : "заготовку"}</button>` : ""}</div>
  <datalist id="tkeUnits">${TK_UNITS.map(x => `<option value="${x}">`).join("")}</datalist>`;
}
function renderTkForm() {
  const b = S.tke, v = b.v, adm = S.tkAdm;
  if (!adm) { view.innerHTML = empty("😕", "Правка недоступна"); return; }
  const pf = new Set(adm.pf.map(tkeKey));
  setHead(b.row ? "Техкарта" : "Новая техкарта", b.sheet.replace(/^ТК\s*/i, ""));
  const fld = (id, label, val, extra) => `<label class="l" for="${id}">${label}</label><input class="f" id="${id}" autocomplete="off" value="${h(val)}" ${extra || ""}>`;
  const top = `${b.row ? "" : `<label class="l" for="tkeSheet">Лист</label><select class="f" id="tkeSheet">${adm.sheets.map(s => `<option value="${h(s.name)}" ${s.name === b.sheet ? "selected" : ""}>${h(s.name.replace(/^ТК\s*/i, ""))}</option>`).join("")}</select>`}
    ${fld("tkeName", "Название", v.name, 'maxlength="120" placeholder="Например, Негрони"')}`, menu = tkeMenuBlocks();
  if (menu && b.row) setHead(b.was, "правка");
  // единая карточка: сперва название, потом фото и меню, ниже рецепт; без неё форма прежняя
  view.innerHTML = split() ? tkeSplitHtml(fld, pf) : `${menu ? `<div class="card cf">${top}</div>${menu}` : ""}<div class="card">
    ${menu ? "<h2>Рецепт</h2>" : top}
    <label class="l" for="tkeMarker">Пометка</label><select class="f" id="tkeMarker">${[["", "нет"], ["NEW", "NEW — новинка"], ["вывод", "вывод — убираем"]].map(([k, t]) => `<option value="${k}" ${v.marker === k ? "selected" : ""}>${t}</option>`).join("")}</select>
    <div class="tke-3"><div>${fld("tkeYield", "Выход", v.yield, 'inputmode="decimal"')}</div><div>${fld("tkePortion", "Порция", v.portion, 'inputmode="decimal"')}</div><div>${fld("tkePackets", "Пакеты", v.packets, 'inputmode="decimal"')}</div></div>
    <label class="l" for="tkeMethod">Приготовление</label><textarea class="f" id="tkeMethod" rows="4" maxlength="1000" placeholder="Как готовить">${h(v.method)}</textarea>
    <div id="tkeStockBox" ${tkeStockOn() ? "" : "hidden"}><label class="l" for="tkeNeed">Держать на остатке</label>
      <div class="row" style="gap:8px"><input class="f num" id="tkeNeed" inputmode="decimal" autocomplete="off" placeholder="0" value="${h(v.stock_need)}" style="max-width:120px"><span class="muted" id="tkeNeedU">${h(tkeStockUnit())}</span></div>
      <div class="muted small" style="margin-top:6px">Заготовка сама появляется в стоке. Сколько должно быть к закрытию — по этому числу бармены видят, что сделать. Пусто — не держим.</div></div></div>
  <div class="card"><h2>Ингредиенты</h2>${v.ing.map((i, n) => tkeRow(i, n, v.ing.length, pf)).join("")}
    <div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap"><button class="btn ghost sm" data-act="tkeAdd">＋ Ингредиент</button>
      <select class="f" id="tkePfAdd" style="width:auto;max-width:60%" ${adm.pf.length ? "" : "disabled"}><option value="">＋ Заготовка…</option>${adm.pf.map(x => `<option>${h(x)}</option>`).join("")}</select></div>
    <div class="muted small" style="margin-top:8px">🛒 Выбери ингредиент из стока — тогда заказ посчитает бутылки и фасовку.</div></div>
  <div class="card"><div class="row" style="gap:8px"><button class="btn" data-act="tkeSave">Сохранить</button></div>
    ${b.row ? `<button class="btn danger" style="margin-top:10px" data-act="tkeDel">Удалить техкарту</button>` : ""}</div>
  <datalist id="tkeUnits">${TK_UNITS.map(x => `<option value="${x}">`).join("")}</datalist>`;
  if (cards()) view.insertAdjacentHTML("beforeend", `<datalist id="tkeBrands">${((adm.suggest && adm.suggest.brands) || []).map(x => `<option value="${h(x)}">`).join("")}</datalist>`);
  view.querySelectorAll(".tke-ing").forEach(row => {
    const inp = row.querySelector(".tke-n"), br = row.querySelector(".tke-b");
    if (br) { br.addEventListener("input", () => tkeLabel(row)); inp.addEventListener("input", () => { br.hidden = pf.has(tkeKey(inp.value)); }); }
    inp.addEventListener("input", () => { row.querySelector(".tke-pf").hidden = !pf.has(tkeKey(inp.value)); tkeLabel(row); tkeDdOpen(row, true); });
    row.querySelector(".tke-u").addEventListener("input", () => { tkeLabel(row); tkeStockSync(); });
    inp.addEventListener("focus", () => tkeDdOpen(row, false));
    inp.addEventListener("click", () => { if (row.querySelector(".tke-dd").hidden) tkeDdOpen(row, false); });
    inp.addEventListener("blur", () => setTimeout(() => tkeDdClose(row), 160));
    inp.addEventListener("keydown", e => tkeDdKey(e, row));
    tkeLabel(row);
  });
  const shSel = $("#tkeSheet");
  if (shSel) shSel.addEventListener("change", () => { b.sheet = shSel.value; tkeStockSync(); const mb = $("#tkeMenuBox"); if (mb) mb.hidden = !tkeCocktail(); });
  tkeMenuBind();
  $("#tkePfAdd").addEventListener("change", e => {
    const name = e.target.value;
    if (!name) return;
    tkeRead();
    const last = v.ing[v.ing.length - 1];
    const x = Object.assign(tkeBlank(), { name });
    if (last && !last.name.trim() && last.amount === "") v.ing[v.ing.length - 1] = x; else v.ing.push(x);
    renderTkForm();
    const rows = view.querySelectorAll(".tke-ing"), a = rows[v.ing.indexOf(x)].querySelector(".tke-a");
    a.focus(); a.scrollIntoView({ block: "center" });
  });
}
// --- выпадающий список ингредиента: покупное из стока, заготовки, прочее ---
const tkeBare = s => norm(String(s || "")).replace(/[^0-9a-zа-я]+/g, " ").trim();
const tkeWords = s => [...new Set(norm(String(s || "")).split(/[^0-9a-zа-я]+/).filter(w => w && !["пф", "п", "ф", "q"].includes(w)))];
function tkeUb(u) {
  u = String(u || "").toLowerCase().replace(/\.$/, "").trim();
  return u === "л" ? "мл" : u === "кг" || u === "г" ? "гр" : u;
}
/** Позиция стока для ингредиента — как в заказе (buyFind_): то же название или алиас, либо слова одного названия целиком в другом. */
const tkeBrandOf = row => { const e = row.querySelector(".tke-b"); return e && !e.hidden ? e.value.trim() : ""; };
/** Название бутылки: ингредиент + бренд («Джин» + «Bosford» → «Джин Bosford»), слова не повторяем. Так же считает сервер. */
function bottleName(name, brand) {
  const n = tkeWords(name), b = tkeWords(brand);
  return !b.length || b.every(x => n.includes(x)) ? name : b.length && n.every(x => b.includes(x)) ? brand : `${name} ${brand}`;
}
/** Бренды по рецептам: ключ ингредиента → {ключ бренда: бренд}. */
function brandMap(recipes) {
  const m = new Map();
  for (const r of recipes) for (const i of r.ing) if (i.brand && !i.link && !i.link_name) { const k = tkeKey(i.name); if (!m.has(k)) m.set(k, new Map()); if (!m.get(k).has(tkeKey(i.brand))) m.get(k).set(tkeKey(i.brand), i.brand); }
  return m;
}
/** Бренд ингредиента; не указан, а в других рецептах он один — тот же. */
const brandOf = (m, i) => { const x = m.get(tkeKey(i.name)); return i.brand || (x && x.size === 1 ? [...x.values()][0] : ""); };
/** Позиция стока с учётом бренда: сперва «Джин Bosford», потом просто «Джин». */
function tkeFindB(name, unit, brand) {
  if (cards() && S.tkAdm) brand = brandOf(brandMap(S.tkAdm.sheets.flatMap(s => s.recipes)), { name, brand });
  return (brand && tkeFind(bottleName(name, brand), unit)) || tkeFind(name, unit);
}
function tkeFind(name, unit) {
  const items = (S.tkAdm && S.tkAdm.stock_items) || [], u = tkeUb(unit), same = items.filter(x => tkeUb(x.unit) === u);
  const bare = tkeBare(name);
  if (!bare) return null;
  const hit = same.find(x => [x.name].concat(x.alias || []).some(a => tkeBare(a) === bare));
  if (hit) return hit;
  const w = tkeWords(name);
  if (w.length < 2) return null;
  const c = same.filter(x => {
    const bw = tkeWords(x.name), sm = w.length <= bw.length ? w : bw, bg = sm === w ? bw : w;
    return sm.length >= 2 && sm.every(t => bg.includes(t));
  });
  return c.length === 1 ? c[0] : null;
}
function tkePack(x) { return x.pack ? `${stkQty(x.pack)} ${x.pack_unit || x.unit || ""}`.trim() : ""; }
/** Метка под названием: связано со стоком / не в стоке (+ кнопка) / в стоке в другой единице. Заготовки метку не показывают. */
function tkeLabel(row) {
  const adm = S.tkAdm, lb = row.querySelector(".tke-sm");
  if (!adm || !adm.stock_items) { lb.hidden = true; return; }
  const name = row.querySelector(".tke-n").value.trim(), unit = row.querySelector(".tke-u").value;
  if (!name || (adm.pf || []).some(x => tkeKey(x) === tkeKey(name))) { lb.hidden = true; lb.innerHTML = ""; return; }
  const i = S.tke.v.ing[Number(row.dataset.i)], brand = tkeBrandOf(row);
  let x;
  if (i && i.sm0 !== undefined && tkeKey(i.n0) === tkeKey(name) && tkeUb(i.u0) === tkeUb(unit) && (!cards() || tkeKey(i.b0) === tkeKey(brand))) x = i.sm0 ? adm.stock_items.find(y => y.name === i.sm0) || null : null;  // как посчитал сервер
  else x = tkeFindB(name, unit, brand);
  lb.hidden = false;
  if (x) { const p = tkePack(x); lb.className = "tke-sm small tke-ok"; lb.innerHTML = `🛒 ${h(x.name)}${p ? ` · ${h(p)}` : ""}`; return; }
  const other = adm.stock_items.find(y => [y.name].concat(y.alias || []).some(a => tkeBare(a) === tkeBare(name)));
  lb.className = "tke-sm small muted";
  lb.innerHTML = other ? `⚠ «${h(other.name)}» в стоке в другой единице (${h(other.unit)})`
    : cards() && !canEd("edit_stock") ? "не в стоке" : `не в стоке <button class="btn ghost sm" data-act="tkeStock" data-i="${row.dataset.i}">＋ В сток</button>`;
}
function tkeDdClose(row) {
  const dd = row.querySelector(".tke-dd");
  dd.hidden = true; dd.innerHTML = ""; row.querySelector(".tke-n").setAttribute("aria-expanded", "false");
}
/** Открыть список; filter — отфильтровать по набранному (при простом фокусе показываем всё). */
function tkeDdOpen(row, filter) {
  view.querySelectorAll(".tke-ing").forEach(r => { if (r !== row) tkeDdClose(r); });
  const adm = S.tkAdm, dd = row.querySelector(".tke-dd"), inp = row.querySelector(".tke-n");
  const q = filter ? norm(inp.value).trim() : "", has = t => !q || norm(t).includes(q);
  const st = (adm.stock_items || []).filter(x => has(x.name) || (x.alias || []).some(has));
  const pfs = adm.pf.filter(has), skip = new Set(adm.pf.concat((adm.stock_items || []).map(x => x.name)).map(tkeKey));
  const oth = adm.suggest.names.filter(x => !skip.has(tkeKey(x)) && has(x)).slice(0, 40);
  const opt = (k, v, sub) => `<div class="tke-o" role="option" data-k="${k}" data-v="${h(v)}"><span class="tke-ot">${h(v)}</span>${sub ? `<span class="tke-os">${h(sub)}</span>` : ""}</div>`;
  const grp = (t, a) => a.length ? `<div class="tke-g">${t}</div>${a.join("")}` : "";
  const html = grp("🛒 Из стока", st.map(x => opt("s", x.name, [tkePack(x), x.sup].filter(Boolean).join(" · "))))
    + grp("🧪 Заготовки", pfs.map(x => opt("p", x))) + grp("Другое", oth.map(x => opt("o", x)));
  if (!html) { tkeDdClose(row); return; }
  dd.innerHTML = html; dd.hidden = false; dd.scrollTop = 0; inp.setAttribute("aria-expanded", "true");
  if (!filter) setTimeout(() => { if (!dd.hidden) dd.scrollIntoView({ block: "nearest" }); }, 250);
}
function tkeDdKey(e, row) {
  const dd = row.querySelector(".tke-dd");
  if (e.key === "Escape") { if (!dd.hidden) { e.preventDefault(); tkeDdClose(row); } return; }
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    if (dd.hidden) tkeDdOpen(row, false);
    const os = [...dd.querySelectorAll(".tke-o")];
    if (!os.length) return;
    e.preventDefault();
    let n = os.findIndex(o => o.classList.contains("on"));
    os.forEach(o => o.classList.remove("on"));
    n = e.key === "ArrowDown" ? (n + 1) % os.length : (n <= 0 ? os.length - 1 : n - 1);
    os[n].classList.add("on"); os[n].scrollIntoView({ block: "nearest" });
    return;
  }
  if (e.key === "Enter") {
    const o = dd.querySelector(".tke-o.on");
    if (o) { e.preventDefault(); tkePick(row, o); }
    else if (!dd.hidden) tkeDdClose(row);
  }
}
/** Выбор: название ровно как в списке; из стока ещё и единица (л → мл, кг → г, остальное как в стоке) — всегда, без пересчёта количества. */
function tkePick(row, o) {
  const inp = row.querySelector(".tke-n"), un = row.querySelector(".tke-u"), am = row.querySelector(".tke-a");
  const br = row.querySelector(".tke-b"), was = tkeKey(inp.value);
  inp.value = o.dataset.v;
  if (br && o.dataset.k === "s") {  // «Джин Bosford» из стока → ингредиент «Джин», бренд Bosford
    let hit = null;
    for (const s of S.tkAdm.sheets) for (const r of s.recipes) for (const i of r.ing) if (!hit && i.brand && !i.link_name && tkeKey(bottleName(i.name, i.brand)) === tkeKey(o.dataset.v)) hit = i;
    if (hit) inp.value = hit.name;
    br.value = hit ? hit.brand : "";
  } else if (br && was !== tkeKey(inp.value)) br.value = "";
  if (br) br.hidden = o.dataset.k === "p";
  if (o.dataset.k === "s") {
    const x = S.tkAdm.stock_items.find(y => y.name === o.dataset.v), u = x ? String(x.unit || "").toLowerCase().replace(/\.$/, "").trim() : "";
    if (u) {
      const nu = u === "л" ? "мл" : u === "кг" ? "г" : String(x.unit).trim();
      if (un.value.trim() !== nu) { un.value = nu; un.classList.remove("flash"); void un.offsetWidth; un.classList.add("flash"); setTimeout(() => un.classList.remove("flash"), 1100); }
    }
  }
  row.querySelector(".tke-pf").hidden = !S.tkAdm.pf.some(p => tkeKey(p) === tkeKey(inp.value));
  tkeDdClose(row); tkeLabel(row);
  am.focus();
}
document.addEventListener("pointerdown", e => {  // тап по пункту: не отдаём фокус полю, чтобы список не закрылся раньше выбора
  if (e.target.closest && e.target.closest(".tke-dd") && e.pointerType === "mouse") e.preventDefault();
});
document.addEventListener("click", e => {
  const o = e.target.closest && e.target.closest(".tke-o");
  if (o && S.tke) { e.preventDefault(); tkePick(o.closest(".tke-ing"), o); return; }
  if (S.tke && !(e.target.closest && e.target.closest(".tke-l1"))) view.querySelectorAll(".tke-ing").forEach(tkeDdClose);
});
// --- «＋ В сток»: покупная позиция прямо из строки ингредиента ---
ACT.tkeStock = async (ds, el) => {
  const row = view.querySelector(`.tke-ing[data-i="${ds.i}"]`), box = row && row.querySelector(".tke-add");
  if (!box) return;
  if (!box.hidden) { box.hidden = true; return; }
  el.disabled = true;
  let d;
  try { d = await api("admin_stock"); } catch (e) { toast(e.message); el.disabled = false; return; }
  el.disabled = false;
  S.stkEdit = d;
  const secs = d.sections, buyIdx = secs.map((x, k) => /покупн/i.test(x.name) ? k : -1).filter(k => k >= 0).pop();
  const def = buyIdx === undefined ? 0 : buyIdx;
  const u0 = String(row.querySelector(".tke-u").value || "").toLowerCase().replace(/\.$/, "").trim();
  const unit = u0 === "мл" ? "л" : u0 === "г" || u0 === "гр" ? "кг" : row.querySelector(".tke-u").value.trim();
  const sups = [...new Set(d.suppliers.concat(S.tkAdm.stock_items.map(x => x.sup).filter(Boolean)))];
  box.innerHTML = `<div class="tke-ah">Новая покупная позиция в стоке</div>
    <div class="tke-ag"><div><label class="l">Единица</label><input class="f ta-u" maxlength="20" autocomplete="off" value="${h(unit)}"></div>
      <div><label class="l">Нужно на остатке</label><input class="f ta-n num" inputmode="decimal" autocomplete="off" value="0"></div>
      <div><label class="l">Фасовка</label><input class="f ta-p num" inputmode="decimal" autocomplete="off" placeholder="0,7"></div>
      <div><label class="l">Поставщик</label><input class="f ta-s" list="tkeSups${ds.i}" maxlength="80" autocomplete="off"><datalist id="tkeSups${ds.i}">${sups.map(x => `<option value="${h(x)}">`).join("")}</datalist></div></div>
    <label class="l">Раздел</label><select class="f ta-r">${secs.map((x, k) => `<option value="${x.row ?? ""}" ${k === def ? "selected" : ""}>${h(x.name || "Без раздела")}</option>`).join("")}</select>
    <div class="row" style="gap:8px;margin-top:10px"><button class="btn sm" data-act="tkeStockOk" data-i="${ds.i}">Добавить в сток</button><button class="btn ghost sm" data-act="tkeStock" data-i="${ds.i}">Отмена</button></div>`;
  box.hidden = false;
  box.querySelector(".ta-p").focus();
};
ACT.tkeStockOk = async (ds, el) => {
  const row = view.querySelector(`.tke-ing[data-i="${ds.i}"]`), box = row && row.querySelector(".tke-add");
  if (!box) return;
  const name = bottleName(row.querySelector(".tke-n").value.trim(), tkeBrandOf(row)), g = c => box.querySelector(c).value.trim();
  if (!name) return toast("Впиши название ингредиента");
  const unit = g(".ta-u"), pack = g(".ta-p");
  el.disabled = true;
  try {
    const r = await api("admin_stock_save", { op: "add_item", section_row: g(".ta-r") === "" ? null : Number(g(".ta-r")), name, unit, need: g(".ta-n") || "0",
      sup: g(".ta-s"), pack, pack_unit: unit });
    S.stkEdit = r; S.stock = null; S.orders = null; rdDrop("stock", "admin_stock", "orders");
    const x = { name, unit, pack: pack ? tkeNum(pack) : null, pack_unit: pack ? unit : "", sup: g(".ta-s"), alias: [] };
    S.tkAdm.stock_items.push(x);
    S.tke.v.ing.forEach(i => { i.sm0 = undefined; });  // расчёт сервера устарел — дальше считаем на месте
    box.hidden = true; box.innerHTML = "";
    view.querySelectorAll(".tke-ing").forEach(tkeLabel);
    toast("Добавлено в сток");
  } catch (e) { toast(e.message); el.disabled = false; }
};
ACT.tkeAdd = () => {
  tkeRead(); S.tke.v.ing.push(tkeBlank()); renderTkForm();
  const rows = view.querySelectorAll(".tke-ing"), n = rows[rows.length - 1].querySelector(".tke-n");
  n.focus(); n.scrollIntoView({ block: "center" });
};
ACT.tkeDelIng = ds => { tkeRead(); S.tke.v.ing.splice(Number(ds.i), 1); renderTkForm(); };
ACT.tkeMove = ds => {
  tkeRead();
  const a = S.tke.v.ing, i = Number(ds.i), j = i + Number(ds.d);
  if (j < 0 || j >= a.length) return;
  [a[i], a[j]] = [a[j], a[i]]; renderTkForm();
};
// --- блоки «Фото» и «Меню» в форме техкарты (единая карточка) ---
const tkeCocktail = () => !(S.tke.row ? S.tke.pf : tkIsPfName(S.tke.sheet));
/** Что сейчас в меню у этой техкарты: значения полей и позиция, к которой они относятся. */
function tkeMenuInit(name) {
  const es = name ? menuEntries(S.amEdit, S.amData).filter(e => tkeKey(e.tk) === tkeKey(name)) : [];
  const pos = S.rcpPos;  // открыли из меню — правим именно ту позицию, с которой пришли
  const e = es.find(x => pos && x.it.name === pos.name && x.sec === pos.section) || es.find(x => x.on) || es[0] || null, sc = e ? e.sc : S.amEdit.sections[0], it = e ? e.it : {};
  const v = { on: !!e && e.on, price: String(it.price === undefined || it.price === null ? "" : it.price), sec: sc ? String(sc.row) : "", secName: sc ? sc.name : "",
    desc: it.desc || "", name_en: it.name_en || "", desc_en: it.desc_en || "" };
  return { row: e ? it.row : null, was: e ? it.name : "", photo: it.photo_url || "", link: name, secHidden: !!(e && e.secHidden), v, v0: { ...v }, en: false };
}
function tkeMenuBlocks() {
  const b = S.tke, m = b.m;
  if (!m || !S.amEdit) return "";
  const v = m.v, secs = S.amEdit.sections;
  return `<div id="tkeMenuBox" class="cf" ${tkeCocktail() ? "" : "hidden"}>
    ${S.amEdit.photos && !(split() && !m.row) ? `<div class="card"><h2>Фото</h2><div id="tkePhoto">${tkePhotoHtml()}</div></div>` : ""}
    <div class="card"><h2>Меню</h2>
      <label class="tke-sw"><span class="grow"><b>В меню</b><small class="muted" id="tkeOnSub"></small></span><span class="switch"><input type="checkbox" id="tkeOn" aria-label="В меню" ${v.on ? "checked" : ""}><span></span></span></label>
      ${m.secHidden ? '<div class="muted small">Раздел скрыт целиком — гости пока не видят.</div>' : ""}
      <div id="tkeMenuF" ${v.on ? "" : "hidden"}>
        <label class="l" for="tkePrice">Цена, ₽</label><input class="f num" id="tkePrice" inputmode="decimal" maxlength="40" autocomplete="off" placeholder="750 или 350 / 800" value="${h(v.price)}">
        <label class="l" for="tkeSec">Раздел</label><select class="f" id="tkeSec">${secs.length ? secs.map(s => `<option value="${s.row}" data-n="${h(s.name)}" ${String(s.row) === v.sec ? "selected" : ""}>${h(secTitle(s, S.amData))}</option>`).join("") : '<option value="" data-n="Коктейли">Коктейли (новый раздел)</option>'}</select>
        <label class="l" for="tkeDesc">Что прочитает гость</label><textarea class="f" id="tkeDesc" rows="2" maxlength="500" placeholder="Пусто — состав возьмётся из ${split() ? "рецепта" : "техкарты"}">${h(v.desc)}</textarea>
        <details id="tkeEnBox" ${m.en ? "open" : ""}><summary class="cf-sum">На английском</summary>
          <label class="l" for="tkeNameEn">Название ENG</label><input class="f" id="tkeNameEn" maxlength="120" autocomplete="off" value="${h(v.name_en)}">
          <label class="l" for="tkeDescEn">Описание ENG</label><textarea class="f" id="tkeDescEn" rows="2" maxlength="500">${h(v.desc_en)}</textarea></details>
      </div></div></div>`;
}
function tkePhotoHtml() {
  const m = S.tke.m;
  if (!m.row) return '<div class="muted small">Фото можно добавить, когда напиток в меню и сохранён</div>';
  return `${m.photo ? `<img class="tke-img" src="${h(photoSrc(m.photo, 1000))}" alt="Фото напитка">` : '<div class="muted small">Фото пока нет</div>'}
    <button class="btn ghost cf-btn" data-act="tkePhPick">${nlSvg("pencil")} ${m.photo ? "Заменить фото" : "Загрузить фото"}</button>
    ${m.photo ? '<button class="btn ghost cf-btn" data-act="tkePhDel">Убрать фото</button>' : ""}<input type="file" id="tkeFile" accept="image/*" hidden>`;
}
function tkeMenuBind() {
  const on = $("#tkeOn");
  if (!on) return;
  const sync = () => { $("#tkeMenuF").hidden = !on.checked; $("#tkeOnSub").textContent = on.checked ? "видят гости и команда" : split() ? "рецепт останется в «Не в меню»" : "видит только команда"; };
  on.addEventListener("change", sync);
  sync();
  tkeFileBind();
}
function tkeFileBind() {
  const fi = $("#tkeFile");
  if (!fi) return;
  fi.addEventListener("change", async () => {
    const file = fi.files && fi.files[0], b = S.tke;
    if (!file) return;
    toast("Сжимаю и загружаю…");
    try { await tkePhotoSend(b, { data: await photoCompress(file) }, "Фото загружено"); }
    catch (e) { toast(e.message); fi.value = ""; }
  });
}
async function tkePhotoSend(b, body, msg) {
  const m = b.m, r = await api("admin_barmenu_photo", { row: m.row, was: m.was, ...body });
  await menuApply(r);
  const it = r.sections.flatMap(s => s.items).find(x => x.row === m.row);
  m.photo = it ? it.photo_url || "" : "";
  toast(msg);
  if (S.tke === b && S.stack[S.stack.length - 1] === renderTkForm && $("#tkePhoto")) { $("#tkePhoto").innerHTML = tkePhotoHtml(); tkeFileBind(); }
}
ACT.tkePhPick = () => { const fi = $("#tkeFile"); if (fi) fi.click(); };
ACT.tkePhDel = async (ds, el) => {
  const b = S.tke;
  if (!(await confirmBox(`Убрать фото у «${b.m.was}»?`))) return;
  el.disabled = true;
  try { await tkePhotoSend(b, { remove: true }, "Фото убрано"); }
  catch (e) { toast(e.message); el.disabled = false; }
};
/** Меню после сохранения рецепта. Каждый шаг отмечается в b.m — повтор после ошибки не задваивает. Возвращает пояснение для человека. */
async function tkeMenuSave(b) {
  const m = b.m, v = m.v, name = b.was;
  let ed = await api("admin_barmenu");
  const all = () => ed.sections.flatMap(sc => sc.items.map(it => ({ it, sc })));
  const linked = x => tkeKey(x.it.tk || x.it.tk_auto) === tkeKey(name);
  const atRow = row => all().find(x => x.it.row === row);
  const keep = x => { m.row = x.it.row; m.was = x.it.name; };
  const section = () => {
    const same = ed.sections.filter(s => s.name === v.secName);
    const sc = same.find(s => String(s.row) === v.sec) || (same.length === 1 ? same[0] : null);
    if (!sc) throw new Error("раздел меню изменился — выбери его ещё раз");
    return sc;
  };
  const fields = () => ({ price: v.price.trim(), desc: v.desc.trim(), name_en: v.name_en.trim(), desc_en: v.desc_en.trim() });
  let cur = m.row ? all().find(x => x.it.row === m.row && x.it.name === m.was) || all().find(x => x.it.name === m.was && linked(x)) || all().find(x => x.it.name === m.was) : all().find(linked);
  if (m.row && !cur) throw new Error("позиция в меню изменилась — обнови экран");
  let moved = false;
  if (!cur) {
    if (!v.on) return "";
    const where = ed.sections.length ? { section_row: section().row } : { section_name: "Коктейли" };
    ed = await api("admin_barmenu_save", { op: "add_items", ...where, items: [{ name, price: v.price.trim(), tk: name, desc: v.desc.trim() }] });
    S.amEdit = ed;
    cur = all().find(linked);
    if (!ed.added || !cur) throw new Error("такой напиток уже есть в меню — обнови экран");
    keep(cur); m.link = name;
    v.sec = m.v0.sec = String(cur.sc.row); v.secName = m.v0.secName = cur.sc.name;
    if (v.name_en.trim() || v.desc_en.trim()) {
      ed = await api("admin_barmenu_save", { op: "update_item", row: m.row, was: m.was, name: m.was, ...fields(), tk: name });
      S.amEdit = ed; cur = atRow(m.row);
    }
  } else {
    const found = !m.row;  // позиция уже была, просто форма о ней не знала
    if (found && !v.on) return "";
    const renamed = !found && m.link !== name, it = cur.it;
    const want = v.on ? fields() : { price: String(it.price), desc: it.desc, name_en: it.name_en, desc_en: it.desc_en };
    if (found) ["desc", "name_en", "desc_en"].forEach(k => { want[k] = want[k] || it[k]; });
    keep(cur);
    if (renamed || Object.keys(want).some(k => String(want[k]) !== String(it[k]))) {
      const nm = renamed && tkeKey(it.name) === tkeKey(m.link) ? name : it.name;
      ed = await api("admin_barmenu_save", { op: "update_item", row: it.row, was: it.name, name: nm, ...want, tk: name });
      S.amEdit = ed; cur = atRow(it.row);
      keep(cur); m.link = name;
    }
    if (v.on && !found && v.sec !== m.v0.sec) {
      const to = section();
      ed = await api("admin_barmenu_save", { op: "move_to_section", row: m.row, was: m.was, section_row: to.row });
      S.amEdit = ed;
      const sc = ed.sections.filter(s => s.name === to.name).find(s => s.items.length && s.items[s.items.length - 1].name === m.was);
      if (!sc) throw new Error("не получилось найти позицию после переноса — обнови экран");
      cur = { it: sc.items[sc.items.length - 1], sc };
      keep(cur); moved = true;
      v.sec = m.v0.sec = String(sc.row); v.secName = m.v0.secName = sc.name;
    }
    if (found) m.link = name;
  }
  let note = "";
  if (v.on !== m.v0.on || (v.on && moved)) {  // скрытие — по названиям, поэтому после переименования и переноса
    const adm = await api("admin_menu"), a = adm.bar.find(x => x.row === m.row && x.name === m.was);
    if (!a) throw new Error("позиция в меню изменилась — обнови экран");
    const key = "bar|" + a.section + "|" + a.name;
    if (!v.on) await api("admin_menu_hide", { kind: "i", key, hide: true });
    else {
      if (adm.hidden.i[key]) await api("admin_menu_hide", { kind: "i", key, hide: false });
      if (adm.hidden.s["bar|" + a.section]) note = `Сохранено, но раздел «${a.section}» скрыт целиком — включи его в «Админ → Меню»`;
    }
    m.v0.on = v.on;
  }
  return note;
}
/** Сохранить рецепт и меню одной кнопкой. */
async function tkeSaveCard(b, body, el) {
  b.busy = true; el.disabled = true;
  let r;
  try { r = await api("admin_tk_save", body); }
  catch (e) { toast(e.message); b.busy = false; el.disabled = false; return; }
  const sh = r.sheets.find(s => s.name === b.sheet), same = sh ? sh.recipes.filter(x => tkeKey(x.name) === tkeKey(body.name)) : [];
  const rec = same.find(x => x.row === b.row) || same[same.length - 1];
  if (!rec) { b.busy = false; tkeApply(r, "Рецепт сохранён. Меню проверь отдельно"); return; }
  // форма теперь о сохранённом рецепте: повторное нажатие его обновит, а не заведёт второй
  Object.assign(b, { row: rec.row, was: rec.name, v: tkeVals(rec), pf: !!rec.pf, stock_row: rec.stock ? rec.stock.row : null, oy: rec.yield, op: rec.portion });
  const drop = () => { S.menu = null; LS.set("menu", null); rdDrop("tk", "menu", "admin_menu", "admin_barmenu", "allergens", "stock"); };
  S.tkAdm = r; drop(); rdPut("admin_tk", {}, r);
  let note = "", err = null;
  try { note = await tkeMenuSave(b); } catch (e) { err = e; }
  drop();
  try { await loadTK(); await loadTkMenu(); } catch (e) { /* покажем то, что есть */ }
  b.busy = false;
  const here = S.tke === b && S.stack[S.stack.length - 1] === renderTkForm;
  toast(err ? "Рецепт сохранён, а меню — нет: " + err.message : note || "Сохранено");
  if (!here) return;
  if (err) { renderTkForm(); return; }
  const fresh = b.from === "recipe" && S.tk && S.tk.recipes.find(x => x.name === b.was);
  if (b.from === "recipe") S.stack.pop();
  if (!fresh) return back();
  S.rcpPos = null;
  replaceTop(() => renderRecipe(fresh.id));  // карточка под формой — уже с новыми данными
  backBtn(); window.scrollTo(0, 0);
}
/** Правка записана: свежие данные для правки, локальные кеши сброшены, форма (и экран рецепта под ней) закрыты. */
function tkeApply(r, msg) {
  S.tkAdm = r; S.tk = null; S.menu = null; LS.set("menu", null); rdDrop("tk", "admin_tk", "menu", "admin_menu", "allergens", "stock"); rdPut("admin_tk", {}, r);
  if (cards()) rdDrop("admin_barmenu");
  toast(msg || "Сохранено");
  if (S.tke && S.tke.from === "recipe") S.stack.pop();  // карточка рецепта под формой устарела — сразу к списку
  back();
}
ACT.tkeSave = async (ds, el) => {
  if (S.tke.busy) return;
  tkeRead();
  const b = S.tke, v = b.v, Y = tkeNum(v.yield), P = tkeNum(v.portion);
  if (!v.name.trim()) return toast("Впиши название");
  const rows = v.ing.filter(i => i.name.trim());
  if (!rows.length && split() && !b.row && b.m && tkeCocktail()) return drinkPlain(b, el);
  if (!rows.length) return toast("Добавь хотя бы один ингредиент");
  const ing = rows.map(i => {
    const A = tkeNum(i.amount);
    let per = null;
    if (A !== null && isFinite(A) && Y && P && isFinite(Y) && isFinite(P)) {
      const same = i.per !== null && i.per !== undefined && A === i.oa && Y === b.oy && P === b.op;
      per = same ? i.per : Math.round(A * P / Y * 100) / 100;  // «на порцию» пересчитываем, только если поменяли количество, выход или порцию
    } else if (A === null && i.per !== undefined) per = i.per;
    return { name: i.name, amount: i.amount, unit: i.unit, per, ...(cards() ? { brand: i.brand || "", brand_menu: !!(i.brand && i.bm) } : {}) };  // старому серверу бренд не шлём — он сохранит прежний
  });
  const card = !!b.m && tkeCocktail();
  if (card && b.m.v.on && !priceOk(b.m.v.price)) { toast("Поставь цену, чтобы напиток был в меню"); $("#tkePrice").focus(); return; }
  const body = { op: "save_recipe", sheet: b.sheet, row: b.row, was: b.was, name: v.name, marker: v.marker,
    yield: v.yield, portion: v.portion, packets: v.packets, method: v.method, ing, ...(tkeStockOn() ? { stock_need: v.stock_need } : {}) };
  if (b.mk) {  // первый рецепт бара: лист таблицы заводим сами
    b.busy = true; el.disabled = true;
    try {
      if (!S.tkAdm.sheets.some(s => s.name === b.sheet)) { S.tkAdm = await api("admin_tk_save", { op: "add_sheet", name: b.sheet }); S.tk = null; rdDrop("tk", "admin_tk"); }
      b.mk = false;
    } catch (e) { toast(e.message); el.disabled = false; return; }
    finally { b.busy = false; }
  }
  if (card && split() && b.m.v.on) (S.menuOpen = S.menuOpen || new Set()).add("bar|" + b.m.v.secName);
  if (card) return tkeSaveCard(b, body, el);
  el.disabled = true;
  try { tkeApply(await api("admin_tk_save", body)); }
  catch (e) { toast(e.message); el.disabled = false; }
};
/** Напиток без рецепта (пиво, вино): только позиция меню, техкарту не заводим. */
async function drinkPlain(b, el) {
  const m = b.m.v;
  if (!m.on) return toast("Добавь состав или включи «В меню»");
  if (!priceOk(m.price)) { toast("Поставь цену, чтобы напиток был в меню"); return $("#tkePrice").focus(); }
  if (b.v.method.trim()) return toast("Чтобы сохранить приготовление, добавь состав");
  b.busy = true; el.disabled = true;
  try {
    let ed = S.amEdit;
    if (!ed.sections.length) { ed = await api("admin_barmenu_save", { op: "add_section", name: "Коктейли" }); S.amEdit = ed; m.sec = String(ed.sections[0].row); m.secName = ed.sections[0].name; }
    const r = await api("admin_barmenu_save", { op: "add_item", section_row: Number(m.sec), name: b.v.name.trim(), price: m.price.trim(), desc: m.desc.trim(), name_en: m.name_en.trim(), desc_en: m.desc_en.trim() });
    (S.menuOpen = S.menuOpen || new Set()).add("bar|" + m.secName);
    await menuApply(r);
    b.busy = false;
    toast("Сохранено");
    if (S.tke === b && S.stack[S.stack.length - 1] === renderTkForm) back();
  } catch (e) { b.busy = false; el.disabled = false; toast(e.message); }
}
ACT.tkeDel = async (ds, el) => {
  const b = S.tke;
  const st = b.stock_row ? ` и строку «${b.was}» из стока` : "";
  let inMenu = b.m && b.m.row ? b.m.was : "";
  if (!inMenu && cards() && S.tk) {
    const r = S.tk.recipes.find(x => x.name === b.was), x = r && (tkMenuMap() || new Map()).get(r.id);
    if (x) inMenu = x.name;
  }
  const left = inMenu ? ` Позиция «${inMenu}» в меню останется без рецепта.` : "";
  if (!(await confirmBox(`Удалить ${split() ? "рецепт" : "техкарту"} «${b.was}»${st}? Строки уберутся из таблицы.${left}`))) return;
  el.disabled = true;
  try { tkeApply(await api("admin_tk_save", { op: "delete_recipe", sheet: b.sheet, row: b.row, was: b.was }), "Удалено"); }
  catch (e) { toast(e.message); el.disabled = false; }
};

// ================= ЗАГОТОВКИ =================
const STK_WAIT = 600;
/** Число для глаз и ввода: до трёх знаков, запятая («0,5», «1,25»). */
function stkQty(x) { return x === null || x === undefined || x === "" || isNaN(x) ? "" : String(Math.round(x * 1000) / 1000).replace(".", ","); }
/** Шаг степпера по единице: л и кг — по 0,5, остальное (шт, бут…) — по 1. */
function stkStep(unit) { const u = String(unit || "").toLowerCase().replace(/\.$/, "").trim(); return u === "л" || u === "кг" ? 0.5 : 1; }
/** Ввод → число ≥ 0 или null (пусто); undefined — не число. */
function stkParse(s) {
  const t = String(s ?? "").trim().replace(/\s+/g, "").replace(",", ".");
  if (t === "") return null;
  if (!/^\d+(\.\d+)?$/.test(t)) return undefined;
  return Math.round(parseFloat(t) * 1000) / 1000;
}
function stkState() { return S.stk || (S.stk = { q: new Map(), t: null, busy: false, stat: "", mode: "make", made: 0 }); }
function stkStat(t) { const st = stkState(); if (t !== undefined) st.stat = t; const el = $("#stkStat"); if (el) el.textContent = st.stat || ""; }
const stkCnt = m => ((S.stock && S.stock.items) || []).filter(i => m === "make" ? i.link && i.make > 0 : !i.link && ((i.buy && i.buy.order > 0) || i.make > 0)).length;
/** Сколько не хватает; заготовку делают целыми порциями рецепта (i.batch присылает сервер). */
const stkMake = i => { const m = Math.max(0, (i.need || 0) - (i.have || 0)); return i.batch > 0 && m > 0 ? Math.round(Math.ceil(m / i.batch - 1e-6) * i.batch * 1000) / 1000 : m; };
/** Объём одной бутылки: у покупного — фасовка, у премикса — выход рецепта; 0 — считаем в своей единице. */
const stkVol = i => !cards() ? 0 : !i.link ? cntVol(i) : i.batch >= 0.25 && i.batch <= 1.5 && /премикс|пребатч|premix|prebatch/i.test(i.name) && cntK(i.unit) === 1 ? i.batch : 0;
const stkBut = (i, x) => stkQty(Math.round(x / stkVol(i) * 100) / 100) + " бут.";
/** Количество для глаз: бутылки — штуками, остальное — в своей единице. */
const stkAmt = (i, x) => stkVol(i) ? stkBut(i, x) : `${stkQty(x)} ${h(i.unit)}`;
function stkItem(row) { return ((S.stock && S.stock.items) || []).find(x => x.row === row); }

// Bus: сток как раньше («Заготовки», одним списком)
async function renderStockBus() {
  setHead("Заготовки", "Сток ПФ");
  loading();
  let d;
  try { [d] = await Promise.all([rd("stock", {}, { live: true, ok: stkIdle }), loadTK()]); } catch (e) { return fail(e); }
  S.stock = d;
  const items = S.stockAll ? d.items : d.items.filter(i => i.make > 0);
  const need = d.items.filter(i => i.make > 0).length;
  let html = `${S.me.is_owner ? '<button class="btn ghost" data-act="open" data-s="orders" style="margin:0 0 10px">🧾 Собрать заказ поставщикам</button>' : ""}
    <div class="seg"><button data-act="stockModeBus" data-a="0" class="${S.stockAll ? "" : "on"}">Нужно сделать · ${need}</button>
    <button data-act="stockModeBus" data-a="1" class="${S.stockAll ? "on" : ""}">Весь сток</button></div>`;
  if (!items.length) { view.innerHTML = html + `<div class="card">${empty("✅", "Всё есть, ничего делать не нужно")}</div>`; return; }
  const groups = {};
  for (const i of items) (groups[i.section] = groups[i.section] || []).push(i);
  for (const [sec, list] of Object.entries(groups)) {
    html += `<div class="card"><h2>${h(sec)}</h2><div class="list">${list.map(i => `<div class="item ${i.link ? "tap chev" : ""}" ${i.link ? `data-act="stockOpen" data-n="${h(i.name)}"` : ""}><div class="grow"><div class="t">${i.link ? "🧪 " : ""}${h(i.name)}</div>
      <div class="s">есть ${fmt(i.have ?? 0) || 0} из ${fmt(i.need ?? 0) || 0} ${h(i.unit)}${i.link ? "" : ` · <span class="link" data-act="stockPick" data-n="${h(i.name)}">привязать ТК</span>`}</div></div>
      ${i.make > 0 ? `<div class="right"><b class="num">${fmt(i.make)}</b> <span class="muted small">${h(i.unit)}</span></div>` : '<span class="tag ok">есть</span>'}</div>`).join("")}</div></div>`;
  }
  view.innerHTML = html;
}
ACT.stockModeBus = ds => { S.stockAll = ds.a === "1"; renderStockBus(); };
async function renderStock() {
  if (!venue()) return renderStockBus();
  setHead("Сток", cards() ? "сколько сейчас есть" : "остатки, заказ");
  loading();
  let d;
  try { [d] = await Promise.all([rd("stock", {}, { live: true, ok: stkIdle }), loadTK()]); } catch (e) { return fail(e); }
  S.stock = d; S.stockT = Date.now();
  stkState().q = new Map();
  drawStock();
}
function drawStock() {
  const d = S.stock, st = stkState(), edit = !!d.editable_have, venue = !!d.venue;
  if (cards() && st.mode === "make") st.mode = "all";  // открываем сразу остатки
  if (venue && st.mode === "make") st.mode = "buy";  // у заведений «Сток» — только покупное, заготовки в техкартах
  if (cards() && edit && canEd("edit_stock")) $("#headAct").innerHTML = edBtn("stockEdit");
  if (!edit && st.mode === "inv") st.mode = venue ? "buy" : "make";
  d.items.forEach(i => { i.make = stkMake(i); });
  const seg = (m, t) => `<button data-act="stockMode" data-a="${m}" class="${st.mode === m ? "on" : ""}">${t}</button>`;
  const segs = cards() ? seg("all", "Весь сток") + seg("buy", `Заказать · ${stkCnt("buy")}`) + (edit ? seg("inv", "Инвентаризация") : "")
    : venue ? seg("buy", `Заказать · ${stkCnt("buy")}`) + (edit ? seg("inv", "Инвентаризация") : "") + seg("all", "Весь сток")
    : seg("make", `Сделать · ${stkCnt("make")}`) + seg("buy", `Заказать · ${stkCnt("buy")}`) + (edit ? seg("inv", "Инвентаризация") : "") + seg("all", "Весь сток");
  let html = `${canEd("edit_stock") ? `<div class="btns tight"><button class="btn ghost" data-act="open" data-s="orders">🧾 Собрать заказ</button>
      ${needOn() && d.items.some(i => !i.link) ? '<button class="btn ghost" data-act="needOpen" data-k="buy">Минимумы</button>' : ""}${edit && !cards() ? '<button class="btn ghost" data-act="stockEdit">✎ Править список</button>' : ""}</div>` : ""}
    <div class="seg ${venue ? (edit ? "three" : "two") : "four"}">${segs}</div>
    ${edit ? '<div class="muted small" id="stkStat" style="margin:0 4px 8px;min-height:1.2em"></div>' : ""}`;
  if (st.mode === "inv" && cntOn()) html += '<button class="btn sc-start" data-act="cntOpen">👆 Считать по одной — свайпом</button>';
  const nPrep = venue && !cards() ? stkCnt("make") : 0;  // что сделать — на экране «Заготовки»
  if (venue && st.mode !== "inv" && nPrep) html += `<div class="card soft"><div class="item tap chev" data-act="openPrep" style="padding:2px 0;border:0"><div class="grow"><div class="t">🧪 Заготовок сделать: ${nPrep}</div><div class="s">смотри в техкартах, на листе заготовок</div></div></div></div>`;
  let items;
  if (venue) items = st.mode === "buy" ? d.items.filter(i => !i.link && ((i.buy && i.buy.order > 0) || i.make > 0 || st.q.has(i.row)))
    : st.mode === "inv" || cards() ? d.items : d.items.filter(i => !i.link);
  else items = st.mode === "make" ? d.items.filter(i => i.link && (i.make > 0 || st.q.has(i.row) || st.made === i.row))
    : st.mode === "buy" ? d.items.filter(i => !i.link && ((i.buy && i.buy.order > 0) || i.make > 0 || st.q.has(i.row)))
    : d.items;
  if (cards() && st.mode !== "buy") {
    const noBuy = !d.items.some(i => !i.link), can = edit && canEd("edit_stock");
    if (noBuy) html += `<div class="card"><h3 style="margin:0 0 4px">Бутылок в стоке пока нет</h3><div class="muted small">${can ? "Джин, вермут, ликёры и всё, что покупаете. Проще всего взять их из рецептов." : "Их добавляет владелец бара."}</div>
      ${can ? `<div style="display:grid;gap:8px;margin-top:12px">${feat().stock_add ? '<button class="btn" data-act="skFrom">Добавить из рецептов</button>' : ""}<button class="btn ghost" data-act="skNew">Вписать вручную</button></div>` : ""}</div>`;
    if (!items.length) { view.innerHTML = html; stkStat(); return; }
    if (st.mode === "all" && items.length > 12) html += `<input class="search" id="stkQ" type="search" placeholder="Найти в стоке" aria-label="Найти в стоке" autocomplete="off" value="${h(st.find || "")}">`;
  }
  if (!items.length) { view.innerHTML = html + `<div class="card">${empty("✅", st.mode === "buy" ? "Заказывать нечего" : "Всё есть, ничего делать не нужно")}</div>`; stkStat(); return; }
  const groups = {};
  const prepLast = venue && (st.mode === "inv" || cards());
  for (const i of items) { const g = prepLast && i.link ? "Заготовки" : i.section; (groups[g] = groups[g] || []).push(i); }
  const entries = Object.entries(groups).sort((a, b) => (a[0] === "Заготовки" && prepLast) - (b[0] === "Заготовки" && prepLast));  // заготовки — отдельной группой внизу
  if (st.mode === "inv") html += '<div class="muted small" style="margin:0 4px 8px">Впиши, сколько есть сейчас. Enter — к следующей позиции. Пусто — не считал.</div>';
  for (const [sec, list] of entries) {
    html += newLook() && !wide() ? `<div class="stk-sec"><div class="nl-sect2">${h(sec)} · ${list.length}</div><div class="nl-list nl-stk">${list.map(i => stkRow(i, edit, st)).join("")}</div></div>`
      : `<div class="card stk-sec"><h2>${h(sec)}</h2><div class="list">${list.map(i => stkRow(i, edit, st)).join("")}</div></div>`;
  }
  view.innerHTML = html;
  stkStat();
  stkBind();
  const q = $("#stkQ");
  if (q) { q.addEventListener("input", () => { st.find = q.value; stkFind(); }); stkFind(); }
}
/** Поиск по стоку: прячем лишние строки, не перерисовывая (числа в полях остаются). */
function stkFind(t) {
  const q = norm((t === undefined ? stkState().find || "" : t).trim());
  view.querySelectorAll(".stk-sec").forEach(sec => {
    let any = false;
    sec.querySelectorAll(".item.stk").forEach(el => { const i = stkItem(Number(el.dataset.row)), ok = !q || (i && norm(i.name).includes(q)); el.hidden = !ok; if (ok) any = true; });
    sec.hidden = !any;
  });
}
// --- «Минимумы»: сколько держать, всем списком. Сохраняется само, пачкой ---
const needOn = () => cards() && feat().stock_need === true && canEd("edit_stock");
function needState() { return S.nd || (S.nd = { q: new Map(), t: null, busy: false, k: "buy", find: "" }); }
ACT.needOpen = async ds => {
  await stkFlushNow();
  Object.assign(needState(), { k: ds.k, find: "" });
  push(renderNeeds);
};
async function renderNeeds() {
  const st = needState(), prep = st.k === "prep";
  setHead("Минимумы", prep ? "заготовки" : "бутылки и покупное");
  if (!S.stock) {
    loading();
    const nav = S.nav;
    try { S.stock = await rd("stock", {}, { live: true, ok: stkIdle }); S.stockT = Date.now(); } catch (e) { return nav === S.nav ? fail(e) : null; }
    if (nav !== S.nav) return;
  }
  const items = S.stock.items.filter(i => !!i.link === prep), groups = new Map();
  items.forEach(i => groups.set(i.section, (groups.get(i.section) || []).concat(i)));
  const row = i => {
    const v = stkVol(i), sub = [v ? `бутылка ${stkQty(v)} ${h(i.unit)}` : prep && i.batch ? `за раз выходит ${stkQty(i.batch)} ${h(i.unit)}` : "", i.have === null || i.have === undefined ? "" : `сейчас ${stkAmt(i, i.have)}`].filter(Boolean).join(" · ");
    return `<div class="item stk" data-row="${i.row}"><div class="grow"><div class="t">${h(i.name)}</div>${sub ? `<div class="s">${sub}</div>` : ""}</div>
      <input class="f stk-inv nd-in" inputmode="decimal" autocomplete="off" data-row="${i.row}" aria-label="Держать: ${h(i.name)}" value="${needText(i)}" placeholder="—"><span class="nd-un muted small">${v ? "бут." : h(i.unit)}</span></div>`;
  };
  view.innerHTML = `<div class="muted small" style="margin:0 4px 4px">${prep ? "Сколько заготовки должно быть всегда. Станет меньше — появится в «Нужно сделать»." : "Сколько должно быть всегда. Станет меньше — появится в «Заказать»."} Пусто — не следим.</div>
    <div class="muted small" id="ndStat" aria-live="polite" style="margin:0 4px 8px;min-height:1.2em"></div>
    ${items.length > 12 ? `<input class="search" id="ndQ" type="search" placeholder="Найти" aria-label="Найти" autocomplete="off" value="${h(st.find)}">` : ""}
    ${items.length ? [...groups].map(([g, l]) => `<div class="stk-sec">${newLook() && !wide() ? `<div class="nl-sect2">${h(g)} · ${l.length}</div><div class="nl-list nl-stk">${l.map(row).join("")}</div>` : `<div class="card"><h2>${h(g)}</h2><div class="list">${l.map(row).join("")}</div></div>`}</div>`).join("") : `<div class="card"><div class="muted">${prep ? "Заготовок в стоке пока нет." : "Сначала добавь бутылки в сток."}</div></div>`}`;
  const all = [...view.querySelectorAll(".nd-in")];
  all.forEach((inp, n) => {
    inp.addEventListener("focus", () => inp.select());
    inp.addEventListener("change", () => needSet(inp));
    inp.addEventListener("keydown", e => { if (e.key !== "Enter") return; e.preventDefault(); const nx = all.slice(n + 1).find(x => x.offsetParent); inp.blur(); if (nx) nx.focus(); });
  });
  const q = $("#ndQ");
  if (q) { q.addEventListener("input", () => { st.find = q.value; stkFind(st.find); }); if (st.find) stkFind(st.find); }
}
const needText = i => i.need > 0 ? stkVol(i) ? stkQty(Math.round(i.need / stkVol(i) * 100) / 100) : stkQty(i.need) : "";
const needStat = t => { const el = $("#ndStat"); if (el) el.textContent = t; };
function needSet(inp) {
  const i = stkItem(Number(inp.dataset.row)), v = stkParse(inp.value), st = needState();
  if (!i) return;
  if (v === undefined) { toast("Впиши число, например 2"); inp.value = needText(i); return; }
  if (inp.value.trim().replace(".", ",") === needText(i)) return;  // не меняли — не пересчитываем
  i.need = Math.round((v || 0) * (stkVol(i) || 1) * 1000) / 1000; i.make = stkMake(i);
  inp.value = needText(i);
  st.q.set(i.row, { row: i.row, was: i.name, need: i.need });
  needStat("Сохраняю…");
  clearTimeout(st.t); st.t = setTimeout(needFlush, STK_WAIT);
}
async function needFlush() {
  const st = needState();
  clearTimeout(st.t); st.t = null;
  if (!st.q.size) return;
  if (st.busy) { st.t = setTimeout(needFlush, 200); return; }
  const batch = [...st.q.values()];
  st.q = new Map(); st.busy = true;
  try {
    const r = await api("admin_stock_save", { op: "set_needs", items: batch });
    S.stkEdit = null; S.orders = null; rdDrop("admin_stock", "orders", "admin_tk");
    if (S.tkAdm) S.tkAdm = undefined;
    st.busy = false;
    if (!st.q.size && stkIdle()) { S.stock = r; S.stockT = Date.now(); rdPut("stock", {}, r); stkSyncTile(); }
    needStat(st.q.size ? "Сохраняю…" : "Сохранено ✓");
    if (!st.q.size && ["renderStock", "renderTK"].includes(view.dataset.s) && stkIdle()) stkRedraw();  // уже ушли с экрана — обновить список под ним
  } catch (e) {
    toast(e.message); needStat("Не сохранилось");
    S.stock = null; rdDrop("stock");  // показать то, что на самом деле в таблице
    if (S.stack[S.stack.length - 1] === renderNeeds) { st.q.clear(); renderNeeds(); }
  } finally { st.busy = false; }
  if (st.q.size && !st.t) st.t = setTimeout(needFlush, STK_WAIT);
}
addEventListener("pagehide", () => { if (S.nd && S.nd.q.size) needFlush(); });
/** Подпись строки остатка: сколько это бутылок, сколько держать, мало ли. Заготовки «мало» не пишут — это на экране «Заготовки». */
function stkHold(i) {
  const v = stkVol(i), out = [];
  if (v && i.have > 0) out.push(`${stkQty(Math.round(i.have / v * 10) / 10)} бут. по ${stkQty(v)} ${h(i.unit)}`);
  else if (v) out.push(`бутылка ${stkQty(v)} ${h(i.unit)}`);
  if (i.need > 0) out.push(`держать ${stkAmt(i, i.need)}`);
  if (!i.link && i.make > 0) out.push('<span class="stk-low">мало</span>');
  return out.join(" · ");
}
/** Поля «есть» на экране: сохранение при изменении, Enter — к следующей. Вызывать после каждой отрисовки строк. */
function stkBind() {
  const st = stkState();
  view.querySelectorAll("input.stk-have").forEach(inp => {
    inp.addEventListener("change", () => stkInput(inp));
    inp.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const all = [...view.querySelectorAll("input.stk-have")], nx = all[all.indexOf(inp) + 1];
      inp.blur();
      if (nx) { nx.focus(); nx.select(); }
    });
    if (inp.classList.contains("stk-inv")) inp.addEventListener("focus", () => inp.select());
  });
  const mi = $("#stkMadeIn");
  if (mi) mi.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); ACT.stockMadeGo({ row: String(st.made) }, e.target); } });
}
/** Перерисовать экран, где сейчас лежат строки остатков: сток, ТК-список или карточка заготовки. */
function stkRedraw() {
  const cur = view.dataset.s, top = S.stack[S.stack.length - 1];
  if (cur === "renderStock") drawStock();
  else if (cur === "renderTK") drawTKList();
  else if (S.rcp && top && S.rcp.top === top) replaceTop(() => renderRecipe(S.rcp.id));
}
ACT.openPrep = async () => {
  try { await loadTK(); } catch (e) { return toast(e.message); }
  const s = S.tk.sheets.find(x => x.pf);
  if (s) { S.tkf.sheet = s.idx; S.tkf.q = ""; S.tkf.m = "all"; }
  push(renderTK);
};
/** «заказать 5 бут. (0,7 л)» — по покупной позиции с заказом; без фасовки — просто сколько. */
function buyShort(b) {
  const q = x => stkQty(x) || 0, un = h(b.unit);
  if (!b.packs) return `заказать ${q(b.order)} ${un}`;
  const pu = h(b.pack_unit || b.unit), word = ["л", "мл", "бут", "бут."].includes(String(pu).toLowerCase()) ? "бут." : "уп.";
  return `заказать ${b.packs} ${word} (${q(b.pack)} ${pu})`;
}
/** Разбор: на продажу 5 л + на заготовки 0,8 л (Маргарита) − есть 0,7 л = 5,1 л → 8 × 0,7 л. */
function buyBreak(b) {
  const q = x => stkQty(x) || 0, un = h(b.unit), prep = b.for_preps.reduce((a, p) => a + p.amount, 0);
  let t = `на продажу ${q(b.for_sale)} ${un}`;
  if (b.for_preps.length) t += ` + на заготовки ${q(prep)} ${un} (${b.for_preps.map(p => h(p.name)).join(", ")})`;
  t += ` − есть ${q(b.have)} ${un} = ${q(b.order)} ${un}`;
  if (b.packs) t += ` → ${b.packs} × ${q(b.pack)} ${h(b.pack_unit || b.unit)}`;
  return t;
}
function buyBlock(i, st) {
  const b = i.buy;
  if (!b || !(b.order > 0)) return "";
  return `<div class="s link" role="button" tabindex="0" data-act="stockBuy" data-row="${i.row}" style="margin-top:2px">🛒 ${buyShort(b)} ${st.buy === i.row ? "▴" : "▾"}</div>
    ${st.buy === i.row ? `<div class="small muted" style="margin-top:2px">${buyBreak(b)}</div>` : ""}`;
}
ACT.stockBuy = (ds, el, e) => { if (e) e.stopPropagation(); const st = stkState(), row = Number(ds.row); st.buy = st.buy === row ? 0 : row; drawStock(); };
/** Строка остатка. kind: пусто — экран стока; "prep" — заготовка в блоке «Нужно сделать» (техкарты); "card" — в карточке рецепта. */
function stkRow(i, edit, st, kind) {
  const un = h(i.unit), act = i.link && kind !== "card" ? ` data-act="stockOpen" data-n="${h(i.name)}"` : "";
  const title = kind === "card" ? `<div class="t">Сколько есть</div>` : `<div class="t">${i.link ? "🧪 " : ""}${h(i.name)}</div>`;
  if (!edit) {  // у Bus — как раньше, только чтение
    return `<div class="item ${i.link ? "tap chev" : ""}"${act}><div class="grow">${title}
      <div class="s">есть ${stkQty(i.have ?? 0) || 0} из ${stkQty(i.need ?? 0) || 0} ${un}</div>${buyBlock(i, st)}</div>
      ${i.make > 0 ? `<div class="right"><b class="num">${stkQty(i.make)}</b> <span class="muted small">${un}</span></div>` : '<span class="tag ok">есть</span>'}</div>`;
  }
  const sub = kind === "card" ? "" : cards() ? `<div class="s">держать ${stkAmt(i, i.need || 0)}</div>` : `<div class="s">${i.link ? "держать" : "нужно"} ${stkQty(i.need ?? 0) || 0} ${un}</div>`;
  const head = `<div class="grow ${act ? "tap" : ""}"${act}>${title}${sub}</div>`;
  if (cards() && st.mode === "all" && !kind && view.dataset.s === "renderStock") {
    return `<div class="item stk" data-row="${i.row}"><div class="grow ${act ? "tap" : ""}"${act}>${title}<div class="s stk-hold">${stkHold(i)}</div></div>
      <div class="stepper"><button data-act="stockStep" data-row="${i.row}" data-d="-1" aria-label="Меньше">−</button>
        <input class="stk-have" inputmode="decimal" autocomplete="off" data-row="${i.row}" aria-label="Сколько есть: ${h(i.name)}" value="${stkQty(i.have)}" placeholder="—">
        <button data-act="stockStep" data-row="${i.row}" data-d="1" aria-label="Больше">+</button></div><span class="stk-u2 muted small">${un}</span></div>`;
  }
  const buy = buyBlock(i, st);
  if (st.mode === "inv" && !kind && view.dataset.s === "renderStock") {
    return `<div class="item stk" data-row="${i.row}">${head}
      <input class="f stk-have stk-inv" inputmode="decimal" autocomplete="off" data-row="${i.row}" aria-label="Сколько есть: ${h(i.name)}" value="${stkQty(i.have)}" placeholder="—">
      <span class="stk-un muted small">${un}</span>${buy ? `<div class="stk-full">${buy}</div>` : ""}</div>`;
  }
  return `<div class="item stk" data-row="${i.row}">${head}
    <div class="stepper"><button data-act="stockStep" data-row="${i.row}" data-d="-1" aria-label="Меньше">−</button>
      <input class="stk-have" inputmode="decimal" autocomplete="off" data-row="${i.row}" aria-label="Сколько есть: ${h(i.name)}" value="${stkQty(i.have)}" placeholder="0">
      <button data-act="stockStep" data-row="${i.row}" data-d="1" aria-label="Больше">+</button></div>
    <div class="stk-full stk-sub"><span class="stk-make">${stkMakeHtml(i)}</span>
      ${i.link ? `<button class="btn sm ghost" data-act="stockMade" data-row="${i.row}">Сделал…</button>` : ""}</div>
    ${buy ? `<div class="stk-full">${buy}</div>` : ""}
    ${st.made === i.row ? `<div class="stk-full stk-made">
      <input class="f" id="stkMadeIn" inputmode="decimal" autocomplete="off" placeholder="сколько" value="${stkQty(i.make > 0 ? i.make : "")}"><span class="muted small">${un}</span>
      <button class="btn sm" data-act="stockMadeGo" data-row="${i.row}">Записать</button></div>` : ""}</div>`;
}
const stkMakeHtml = i => i.make > 0 && stkVol(i) ? `${i.link ? "Нужно сделать" : "Не хватает"} <b class="num">${stkBut(i, i.make)}</b> <span class="muted small">${stkQty(i.make)} ${h(i.unit)}</span>` : i.make > 0 ? `${i.link ? "Нужно сделать" : "Не хватает"} <b class="num">${stkQty(i.make)}</b> <span class="muted small">${h(i.unit)}</span>` : cards() && i.buy && i.buy.order > 0 ? "" : '<span class="tag ok">есть</span>';
ACT.stockMode = ds => { if (!venue()) return ACT.stockModeBus(ds); const st = stkState(); st.mode = ds.a; st.made = 0; drawStock(); if (st.mode === "inv") { const f = view.querySelector("input.stk-have"); if (f) f.focus(); } };

/** Поставить «есть» у позиции: на экране сразу, на сервер — пакетом через 600 мс. */
function stkSet(row, value) {
  const i = stkItem(row), st = stkState();
  if (!i || i.have === value) return;
  const q = st.q.get(row);
  st.q.set(row, { row, was: i.name, have: value, prev: q ? q.prev : i.have });
  i.have = value; i.make = stkMake(i);
  const mk = view.querySelector(`.item[data-row="${row}"] .stk-make`);
  if (mk) mk.innerHTML = stkMakeHtml(i);
  const hd = view.querySelector(`.item[data-row="${row}"] .stk-hold`);
  if (hd) hd.innerHTML = stkHold(i);
  view.querySelectorAll(`input.stk-have[data-row="${row}"]`).forEach(inp => { if (document.activeElement !== inp) inp.value = stkQty(value); });
  [["make", "Сделать"], ["buy", "Заказать"]].forEach(([m, t]) => { const hdr = view.querySelector(`.seg button[data-a="${m}"]`); if (hdr) hdr.textContent = `${t} · ${stkCnt(m)}`; });
  const mc = $("#tkMakeCnt"); if (mc) mc.textContent = stkCnt("make");
  if (S.rcp && S.stack[S.stack.length - 1] === S.rcp.top) setTimeout(stkRedraw, 0);  // карточка заготовки: пересчитать рецепт на новое «сделать»
  stkStat("Сохраняю…");
  clearTimeout(st.t); st.t = setTimeout(stkFlush, STK_WAIT);
}
function stkInput(inp) {
  const row = Number(inp.dataset.row), v = stkParse(inp.value), i = stkItem(row);
  if (v === undefined) { toast("Впиши число, например 0,5"); inp.value = stkQty(i && i.have); return; }
  stkSet(row, v);
  inp.value = stkQty(v);
}
ACT.stockStep = ds => {
  const row = Number(ds.row), i = stkItem(row);
  if (!i) return;
  const step = stkVol(i) || stkStep(i.unit), cur = i.have || 0;
  stkSet(row, Math.max(0, Math.round((cur + Number(ds.d) * step) * 1000) / 1000));
};
async function stkFlush() {
  const st = stkState();
  if (!st.q.size) return;
  if (st.busy) { clearTimeout(st.t); st.t = setTimeout(stkFlush, 200); return; }
  st.t = null;
  const batch = [...st.q.values()];
  st.q = new Map(); st.busy = true;
  try {
    const r = await api("stock_have", { changes: batch.map(c => ({ row: c.row, was: c.was, have: c.have === null ? "" : c.have })) });
    if (!st.q.size && S.stock) { S.stock.items = r.items; S.stock.items.forEach(i => { i.make = stkMake(i); }); rdPut("stock", {}, S.stock); }
    stkStat(st.q.size ? "Сохраняю…" : "Сохранено ✓");
    stkSyncTile();
  } catch (e) {
    toast(e.message);
    stkStat("Не сохранилось");
    batch.forEach(c => { const i = stkItem(c.row); if (i && !st.q.has(c.row)) { i.have = c.prev; i.make = stkMake(i); } });  // откат на то, что было
    { const keep = st.stat; stkRedraw(); stkStat(keep); }
  } finally { st.busy = false; }
  if (st.q.size && !st.t) st.t = setTimeout(stkFlush, STK_WAIT);
}
function stkSyncTile() {
  if (!(S.dash && S.dash.stock_to_make !== undefined && S.stock)) return;
  const v = S.stock.venue;
  S.dash.stock_to_make = S.stock.items.filter(i => i.make > 0 && (!v || i.link)).length;
  if (v) S.dash.stock_to_order = stkCnt("buy");
}
/** Уйти с экрана — не потерять недосохранённое. */
addEventListener("pagehide", () => { const st = S.stk; if (st && st.q.size) stkFlush(); });

// ---------- Пересчёт стока по одной (бета-раздел stockcount) ----------
// Одна позиция на экран, свайп влево — следующая (значение сохраняется), вправо — назад.
// Бутылка — позиция в л/мл с объёмом бутылки (фасовка в «Закупке»): закрытые кнопками, открытая — пальцем по силуэту.
// Сохранение — тем же stkSet, что и список стока (пакетом через 600 мс).
const cntOn = () => modOn("stockcount") && venue() && mod("stock") && !!(S.stock ? S.stock.editable_have : true);
const CNT_U = { "л": 1, "мл": 0.001 };
const cntK = u => CNT_U[String(u || "").toLowerCase().replace(/\.$/, "").trim()];
/** Объём бутылки в единицах позиции (0 — не бутылка). */
function cntVol(i) {
  const p = i.pack ?? (i.buy && i.buy.pack), ku = cntK(i.unit), kp = cntK(i.pack_unit || (i.buy && i.buy.pack_unit) || i.unit);
  if (!(p > 0) || !ku || !kp) return 0;
  const l = p * kp;
  return l >= 0.05 && l <= 3 ? l / ku : 0;
}
function cntRows() {  // порядок — как в списке «Инвентаризация»: по разделам, заготовки в конце
  const g = {};
  for (const i of (S.stock && S.stock.items) || []) { const k = i.link ? "Заготовки" : i.section; (g[k] = g[k] || []).push(i); }
  return Object.entries(g).sort((a, b) => (a[0] === "Заготовки") - (b[0] === "Заготовки")).flatMap(([sec, l]) => l.map(i => ({ row: i.row, sec })));
}
function cntState() { return S.cnt || (S.cnt = { k: 0, done: {}, was: {}, cl: {}, lv: {}, rows: null }); }
const cntR2 = v => String(Math.round(v * 100) / 100).replace(".", ",");
const CNT_Y = l => 292 - l * 222;  // уровень 0…1 → y в силуэте (дно 292, горлышко 70)
const CNT_TXT = l => l <= 0 ? "пустая" : l >= 1 ? "полная" : `${Math.round(l * 100)}%`;
const CNT_PATH = "M50 8h20v14c0 6 2 10 4 18 3 12 22 26 26 44 2 8 2 14 2 22v176c0 6-4 10-10 10H28c-6 0-10-4-10-10V106c0-8 0-14 2-22 4-18 23-32 26-44 2-8 4-12 4-18z";
function cntBottle(i) {  // [закрытых, уровень открытой] — из остатка, пока не трогали
  const c = cntState(), v = cntVol(i), have = i.have || 0;
  if (c.cl[i.row] === undefined) { const n = Math.floor(have / v + 1e-9); c.cl[i.row] = n; c.lv[i.row] = Math.min(1, Math.round((have - n * v) / v * 20) / 20); }
  return [c.cl[i.row], c.lv[i.row]];
}
function cntSetBottle(i, cl, lv) {
  const c = cntState(), v = cntVol(i);
  c.cl[i.row] = Math.max(0, cl); c.lv[i.row] = Math.min(1, Math.max(0, lv)); c.done[i.row] = 1;
  stkSet(i.row, Math.round((c.cl[i.row] + c.lv[i.row]) * v * 1000) / 1000);
  cntLive(i);
}
ACT.cntOpen = () => { S.cnt = null; push(renderStockCount); };
async function renderStockCount() {
  setHead("Пересчёт", "по одной");
  const nav = S.nav;
  if (!S.stock) {
    loading();
    try { S.stock = await rd("stock", {}, { live: true, ok: stkIdle }); S.stockT = Date.now(); } catch (e) { if (nav === S.nav) fail(e); return; }
    if (nav !== S.nav) return;
  }
  const c = cntState();
  if (!c.rows) { c.rows = cntRows(); c.rows.forEach(r => { const i = stkItem(r.row); c.was[r.row] = i ? i.have : null; }); }
  drawCount();
}
function drawCount(dir) {
  const c = cntState(), n = c.rows.length, done = c.rows.filter(r => c.done[r.row]).length, cur = c.rows[c.k], i = cur && stkItem(cur.row);
  $("#sub").textContent = `посчитано ${done} из ${n}`;
  const dots = `<div class="sc-dots">${c.rows.map((r, j) => `<button data-act="cntGo" data-k="${j}" class="${j === c.k ? "now" : ""} ${c.done[r.row] ? "ok" : ""}" aria-label="${h((stkItem(r.row) || {}).name || "")}"></button>`).join("")}</div>`;
  const stat = '<div class="muted small sc-stat" id="stkStat"></div>';
  if (!n) { view.innerHTML = `<div class="card">${empty("📦", "В стоке пока нет позиций")}</div>`; return; }
  if (!i) {  // итог
    const skip = c.rows.filter(r => !c.done[r.row] && stkItem(r.row)), bc = stkCnt("buy");
    view.innerHTML = `${dots}${stat}<div class="card sc-fin"><div class="sc-big">✅</div><b>Посчитано ${done} из ${n}</b>
        <div class="muted small">${skip.length ? "Остатки сохранены. Пропущенные — ниже, можно вернуться" : "Всё посчитано, остатки сохранены"}</div></div>
      <button class="btn sc-wide" data-act="cntBuy">🛒 Что заказать · ${bc}</button>
      ${skip.length ? `<div class="card"><h2>Не посчитано · ${skip.length}</h2><div class="list">${skip.map(r => { const x = stkItem(r.row);
        return `<div class="item tap chev" data-act="cntGo" data-k="${c.rows.indexOf(r)}"><div class="grow"><div class="t">${h(x.name)}</div><div class="s">в прошлый раз ${stkQty(c.was[r.row]) || "—"} ${h(x.unit)}</div></div></div>`; }).join("")}</div></div>`
        : `<button class="btn ghost sc-wide" data-act="cntGo" data-k="0">Пройти ещё раз</button>`}`;
    stkStat();
    return;
  }
  view.innerHTML = `${dots}${stat}<div class="sc-deck" data-noswipe>${cntCard(i, cur.sec)}</div>
    <div class="sc-nav"><button class="btn ghost" data-act="cntGo" data-k="${c.k - 1}" ${c.k ? "" : "disabled"} aria-label="Предыдущая">‹</button>
      <button class="btn sc-wide" data-act="cntNext">${c.done[i.row] ? "Дальше" : "Верно, дальше"} ›</button></div>
    <div class="muted small" style="text-align:center;margin-top:8px">${c.k + 1} из ${n} · ${h(cur.sec)}</div>`;
  stkStat();
  cntBind(i);
  const cd = $("#scCard"); if (cd && dir) { cd.classList.add(dir > 0 ? "in-r" : "in-l"); setTimeout(() => cd.classList.remove("in-r", "in-l"), 260); }
}
function cntCard(i, sec) {
  const c = cntState(), was = c.was[i.row], un = h(i.unit), vol = cntVol(i);
  const top = `<div class="sc-top"><span class="muted small">${h(sec)}</span>${c.done[i.row] ? '<span class="sc-ok">✓ посчитано</span>' : ""}</div>
    <div class="sc-name">${h(i.name)}</div>
    <div class="muted small">${i.link ? "держать" : "нужно"} ${stkQty(i.need ?? 0) || 0} ${un}${was !== null && was !== undefined && was !== "" ? ` · в прошлый раз ${stkQty(was)} ${un}` : ""}</div>`;
  if (vol) {
    const [cl, lv] = cntBottle(i), y = CNT_Y(lv);
    return `<div class="card sc-card" id="scCard">${top}
      <div class="sc-btl"><div class="sc-bw" id="scB" role="slider" tabindex="0" aria-label="Уровень в открытой бутылке" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(lv * 100)}" aria-valuetext="${CNT_TXT(lv)}">
          <svg viewBox="0 0 120 300" aria-hidden="true"><defs><clipPath id="scClip"><path d="${CNT_PATH}"/></clipPath></defs>
            <path d="${CNT_PATH}" class="sc-glass"/><g clip-path="url(#scClip)"><rect class="sc-liq" x="0" y="${y}" width="120" height="${300 - y}"/>
            <rect class="sc-surf" x="0" y="${y - 1.5}" width="120" height="3"/><rect x="26" y="96" width="7" height="186" rx="3.5" class="sc-shine"/></g>
            <path d="${CNT_PATH}" class="sc-edge"/></svg>
          <span class="sc-tag" id="scTag" style="top:${y / 3}%">${CNT_TXT(lv)}</span></div>
        <div class="sc-side"><span class="muted small">открытая · ${cntR2(vol)} ${un}</span><b class="sc-v" id="scLv">≈ ${cntR2(lv * vol)} ${un}</b>
          <span class="muted small" style="margin-top:10px">закрытых</span>
          <div class="stepper"><button data-act="cntCl" data-d="-1" aria-label="Меньше закрытых">−</button><b class="sc-cl" id="scCl">${cl}</b><button data-act="cntCl" data-d="1" aria-label="Больше закрытых">+</button></div></div></div>
      <div class="sc-q">${[[0, "пусто"], [.25, "¼"], [.5, "½"], [.75, "¾"], [1, "полная"]].map(([v, t]) => `<button data-act="cntLv" data-v="${v}" class="${Math.abs(lv - v) < .01 ? "on" : ""}" aria-label="${CNT_TXT(v)}">${t}</button>`).join("")}</div>
      <div class="sc-tot"><span class="muted">всего</span><b id="scTot">${cntR2(i.have || 0)} ${un}</b></div>
      <div class="muted small sc-hint">Пальцем по бутылке — уровень · свайп — следующая</div></div>`;
  }
  const st = stkStep(i.unit), u = String(i.unit || "").toLowerCase().replace(/\.$/, "").trim(), pk = i.pack ?? (i.buy && i.buy.pack);
  const qs = u === "л" || u === "кг" ? [0.1, 0.5, 1] : [1, 6].concat(pk > 1 && pk !== 6 ? [pk] : []);
  return `<div class="card sc-card" id="scCard">${top}
    <div class="sc-num"><button class="sc-pm" data-act="cntStep" data-d="-${st}" aria-label="Меньше">−</button>
      <label class="sc-in"><input id="scIn" inputmode="decimal" autocomplete="off" value="${stkQty(i.have)}" placeholder="0" aria-label="Сколько есть: ${h(i.name)}"><span>${un}</span></label>
      <button class="sc-pm" data-act="cntStep" data-d="${st}" aria-label="Больше">+</button></div>
    <div class="sc-q">${qs.map(q => `<button data-act="cntStep" data-d="${q}">+${stkQty(q)}${q === pk && pk > 1 ? " · уп." : ""}</button>`).join("")}<button data-act="cntZero">0</button></div>
    <div class="muted small sc-hint">Нажми на число, чтобы вписать · свайп — следующая</div></div>`;
}
/** Обновить карточку без перерисовки: жест по бутылке не должен прерываться. */
function cntLive(i) {
  const c = cntState(), un = i.unit;
  const ok = $("#scCard .sc-top"); if (ok && !ok.querySelector(".sc-ok")) ok.insertAdjacentHTML("beforeend", '<span class="sc-ok">✓ посчитано</span>');
  $("#sub").textContent = `посчитано ${c.rows.filter(r => c.done[r.row]).length} из ${c.rows.length}`;
  const d = view.querySelector(".sc-dots .now"); if (d) d.classList.add("ok");
  const nb = view.querySelector('[data-act="cntNext"]'); if (nb) nb.textContent = "Дальше ›";
  const b = $("#scB");
  if (b) {
    const [cl, lv] = cntBottle(i), y = CNT_Y(lv), vol = cntVol(i);
    const liq = b.querySelector(".sc-liq"); liq.setAttribute("y", y); liq.setAttribute("height", 300 - y); b.querySelector(".sc-surf").setAttribute("y", y - 1.5);
    const tag = $("#scTag"); tag.textContent = CNT_TXT(lv); tag.style.top = y / 3 + "%";
    b.setAttribute("aria-valuenow", Math.round(lv * 100)); b.setAttribute("aria-valuetext", CNT_TXT(lv));
    $("#scLv").textContent = `≈ ${cntR2(lv * vol)} ${un}`; $("#scCl").textContent = cl; $("#scTot").textContent = `${cntR2(i.have || 0)} ${un}`;
    view.querySelectorAll('[data-act="cntLv"]').forEach(x => x.classList.toggle("on", Math.abs(lv - Number(x.dataset.v)) < .01));
  }
  const inp = $("#scIn"); if (inp && document.activeElement !== inp) inp.value = stkQty(i.have);
}
function cntGo(k, dir) { const c = cntState(); c.k = Math.max(0, Math.min(c.rows.length, k)); window.scrollTo(0, 0); drawCount(dir); }
function cntNext() {
  const c = cntState(), r = c.rows[c.k], i = r && stkItem(r.row);
  if (i) { if (i.have === null || i.have === undefined || i.have === "") stkSet(i.row, 0); c.done[i.row] = 1; }
  cntGo(c.k + 1, 1);
}
ACT.cntGo = ds => { const c = cntState(), k = Number(ds.k); cntGo(k, k > c.k ? 1 : -1); };
ACT.cntNext = () => cntNext();
ACT.cntBuy = () => { stkState().mode = "buy"; replaceTop(renderStock); };
const cntCur = () => { const c = cntState(), r = c.rows[c.k]; return r && stkItem(r.row); };
ACT.cntLv = ds => { const i = cntCur(); if (i) cntSetBottle(i, cntBottle(i)[0], Number(ds.v)); };
ACT.cntCl = ds => { const i = cntCur(); if (!i) return; const [cl, lv] = cntBottle(i); cntSetBottle(i, cl + Number(ds.d), lv); };
ACT.cntStep = ds => { const i = cntCur(); if (!i) return; cntState().done[i.row] = 1; stkSet(i.row, Math.max(0, Math.round(((i.have || 0) + Number(ds.d)) * 1000) / 1000)); cntLive(i); };
ACT.cntZero = () => { const i = cntCur(); if (!i) return; cntState().done[i.row] = 1; stkSet(i.row, 0); cntLive(i); };
function cntBind(i) {
  const c = cntState(), card = $("#scCard"), b = $("#scB");
  if (b) {
    const setY = e => { const r = b.querySelector("svg").getBoundingClientRect(), y = (e.clientY - r.top) / r.height * 300;
      cntSetBottle(i, cntBottle(i)[0], Math.round(Math.min(1, Math.max(0, (292 - y) / 222)) * 20) / 20); };
    const vs = on => { try { if (tg && tg[on ? "enableVerticalSwipes" : "disableVerticalSwipes"]) tg[on ? "enableVerticalSwipes" : "disableVerticalSwipes"](); } catch (e) {} };  // ведём по бутылке вниз — Telegram не должен закрыть приложение
    b.addEventListener("pointerdown", e => { e.stopPropagation(); vs(false); b.setPointerCapture(e.pointerId); b.classList.add("drag"); setY(e); });
    b.addEventListener("pointermove", e => { if (b.hasPointerCapture(e.pointerId)) setY(e); });
    b.addEventListener("pointerup", () => { b.classList.remove("drag"); vs(true); });
    b.addEventListener("pointercancel", () => { b.classList.remove("drag"); vs(true); });
    b.addEventListener("keydown", e => { const d = { ArrowUp: .05, ArrowRight: .05, ArrowDown: -.05, ArrowLeft: -.05 }[e.key]; if (d === undefined) return;
      e.preventDefault(); const [cl, lv] = cntBottle(i); cntSetBottle(i, cl, Math.round((lv + d) * 20) / 20); });
  }
  const inp = $("#scIn");
  if (inp) {
    inp.addEventListener("focus", () => inp.select());
    inp.addEventListener("change", () => { const v = stkParse(inp.value);
      if (v === undefined) { toast("Впиши число, например 0,5"); inp.value = stkQty(i.have); return; }
      c.done[i.row] = 1; stkSet(i.row, v); cntLive(i); });
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); cntNext(); } });
  }
  // свайп карточки: тянем по горизонтали, дальше 80 px — следующая / предыдущая
  let x0 = null, y0 = 0, dx = 0, lock = null;
  card.addEventListener("pointerdown", e => { if (e.target.closest("button,input,#scB")) return; x0 = e.clientX; y0 = e.clientY; dx = 0; lock = null; });
  card.addEventListener("pointermove", e => {
    if (x0 === null) return; dx = e.clientX - x0; const dy = e.clientY - y0;
    if (!lock && Math.abs(dx) + Math.abs(dy) > 8) { lock = Math.abs(dx) > Math.abs(dy) ? "x" : "y"; if (lock === "x") card.setPointerCapture(e.pointerId); }
    if (lock === "x") { card.style.transition = "none"; card.style.transform = `translateX(${dx}px) rotate(${dx / 30}deg)`; card.classList.toggle("go-n", dx < -80); card.classList.toggle("go-p", dx > 80); }
  });
  const end = () => {
    if (x0 === null) return; x0 = null; card.style.transition = "";
    if (lock === "x" && Math.abs(dx) > 80 && (dx < 0 || c.k > 0)) {
      card.style.transform = `translateX(${dx < 0 ? -130 : 130}%) rotate(${dx < 0 ? -8 : 8}deg)`; card.style.opacity = "0";
      setTimeout(() => dx < 0 ? cntNext() : cntGo(c.k - 1, -1), 170);
    } else { card.style.transform = ""; card.classList.remove("go-n", "go-p"); }
  };
  card.addEventListener("pointerup", end); card.addEventListener("pointercancel", end);
}

ACT.stockMade = ds => { const st = stkState(), row = Number(ds.row); st.made = st.made === row ? 0 : row; stkRedraw(); const f = $("#stkMadeIn"); if (f) { f.focus(); f.select(); } };
ACT.stockMadeGo = async (ds, el) => {
  const st = stkState(), row = Number(ds.row), i = stkItem(row), inp = $("#stkMadeIn");
  if (!i) return;
  const n = stkParse(inp ? inp.value : "");
  if (!n) return toast(n === undefined ? "Впиши число, например 0,5" : "Впиши, сколько сделал");
  if (el && el.disabled !== undefined) el.disabled = true;
  stkStat("Сохраняю…");
  try {
    clearTimeout(st.t); await stkFlushNow();
  } catch (e) { toast(e.message); stkStat("Не сохранилось"); if (el && el.disabled !== undefined) el.disabled = false; return; }
  // сразу прибавляем к остатку на экране; запрос — в фоне, не получилось — вернём как было
  const prev = i.have;
  i.have = Math.round(((i.have || 0) + n) * 1000) / 1000; i.make = stkMake(i); st.made = 0; st.busy = true;
  stkRedraw(); stkSyncTile(); toast(`Записал: ${stkQty(n)} ${i.unit}`);
  try {
    const r = await api("stock_made", { row, was: i.name, amount: n });
    if (!st.q.size) { S.stock = r; rdPut("stock", {}, r); }
    S.stockT = Date.now();
    stkRedraw(); stkSyncTile(); stkStat("Сохранено ✓");
  } catch (e) {
    i.have = prev; i.make = stkMake(i);
    stkRedraw(); stkSyncTile(); stkStat("Не сохранилось"); toast("Не записалось: " + e.message);
  } finally { st.busy = false; }
};
async function stkFlushNow() { const st = stkState(); while (st.busy) await new Promise(r => setTimeout(r, 100)); if (st.q.size) await stkFlush(); }

// --- владелец: список ---
ACT.stockEdit = async () => {
  if (cards()) { const nav = S.nav; await stkFlushNow(); if (nav !== S.nav) return; }  // отмеченные остатки сначала записать
  push(renderStockEdit);
};
async function renderStockEdit() {
  setHead(cards() ? "Сток" : "Список стока", cards() ? "правка · нажми на позицию" : "покупное");
  if (cards()) $("#headAct").innerHTML = ED_DONE;
  if (!S.stkEdit) loading();
  try { [S.stkEdit] = await Promise.all([api("admin_stock"), S.stock ? 0 : rd("stock").then(d => { S.stock = d; })]); } catch (e) { return fail(e); }
  drawStockEdit();
}
function drawStockEdit() {
  const d = S.stkEdit;
  // заготовки правятся в техкартах — здесь их не показываем; раздел, где были одни заготовки, тоже скрыт
  const shown = d.sections.map(sc => ({ sc, items: sc.items.filter(i => !i.prep) })).filter(x => x.items.length || !x.sc.items.length);
  if (cards()) {  // тот же вид, что у правки меню; порядок строк — в форме позиции
    view.innerHTML = (feat().stock_add ? '<button class="btn ghost cf-btn" data-act="skFrom">Добавить бутылки из рецептов</button>' : "") + shown.map(({ sc, items }) => `<div class="med-h"><h2>${h(sc.name)}</h2>${sc.row ? `<button class="med-eye" data-act="skSec" data-row="${sc.row}" aria-label="Раздел «${h(sc.name)}»: название">${nlSvg("pencil")}</button>` : ""}</div>
      <div class="med-list">${items.map(i => `<button class="med-row med-tap" data-act="skItem" data-row="${i.row}" data-sec="${sc.row ?? ""}"><span class="med-n"><b>${h(i.name)}</b><small>${[`держать ${stkQty(i.need ?? 0) || 0} ${h(i.unit)}`, i.pack ? `по ${stkQty(i.pack)} ${h(i.pack_unit || i.unit)}` : "", h(i.sup || "")].filter(Boolean).join(" · ")}</small></span>${nlSvg("pencil")}</button>`).join("")}
        <button class="med-add" data-act="skItem" data-row="0" data-sec="${sc.row ?? ""}">＋ Добавить в «${h(sc.name)}»</button></div>`).join("")
      + `<button class="btn ghost cf-btn" data-act="skSec" data-row="0">＋ Раздел</button>
      <div class="muted small" style="margin:10px 4px 0">Здесь только покупное. Заготовки попадают в сток сами — из ${split() ? "раздела «Заготовки»" : "техкарт"}.</div>`;
    return;
  }
  const blocks = shown.map(({ sc, items }) => `<div class="card"><div class="row between" style="align-items:center"><h2 style="margin:0">${h(sc.name)}</h2>
      ${sc.row ? `<button class="btn sm ghost" data-act="skSec" data-row="${sc.row}">Раздел…</button>` : ""}</div>
    <div class="list">${items.map((i, n) => `<div class="item"><div class="grow tap" role="button" tabindex="0" data-act="skItem" data-row="${i.row}" data-sec="${sc.row ?? ""}">
        <div class="t">${h(i.name)}</div><div class="s">нужно ${stkQty(i.need ?? 0) || 0} ${h(i.unit)}${i.sup ? " · " + h(i.sup) : ""}</div></div>
      <button class="btn sm ghost" data-act="skMove" data-row="${i.row}" data-d="-1" ${n === 0 ? "disabled" : ""} aria-label="Выше">↑</button>
      <button class="btn sm ghost" data-act="skMove" data-row="${i.row}" data-d="1" ${n === items.length - 1 ? "disabled" : ""} aria-label="Ниже">↓</button></div>`).join("") || '<div class="muted small" style="padding:10px 14px">Пока пусто</div>'}</div>
    <div style="padding:8px 0 2px"><button class="btn sm ghost" data-act="skItem" data-row="0" data-sec="${sc.row ?? ""}">＋ Позиция</button></div></div>`).join("");
  view.innerHTML = `<div class="muted small" style="margin:0 4px 4px" id="skStat">Здесь — покупное: названия, единицы, «нужно на остатке», поставщик и фасовка. Всё сразу в таблице. «Сколько есть» ведут бармены.</div>
    <div class="muted small" style="margin:0 4px 8px">🧪 Заготовки — в техкартах (они сами попадают в сток).</div>${blocks}
    <button class="btn ghost" data-act="skSec" data-row="0">＋ Раздел</button>`;
}
// --- бутылки из рецептов: отметил → все сразу в сток (op add_items) ---
const SK_NEW = "Бутылки";
/** Ингредиенты рецептов, которых в стоке нет (ни по названию, ни по «как называется в техкартах»); заготовки не берём. Разные бренды — разные бутылки. */
function skFromAll() {
  const have = new Set(S.stkEdit.sections.flatMap(sc => sc.items.flatMap(i => [i.name, ...String(i.alias || "").split(",")])).map(tkeKey).filter(Boolean));
  const preps = new Set(S.tk.recipes.filter(isPrepCard).map(r => tkeKey(r.name))), m = new Map(), bm = brandMap(S.tk.recipes), total = new Map();
  for (const r of S.tk.recipes) for (const i of r.ing) {
    const base = tkeKey(i.name), brand = brandOf(bm, i), full = bottleName(i.name.trim(), brand), k = tkeKey(full), u = tkeKey(i.unit).replace(/\.$/, "");
    if (!base || i.link || preps.has(base)) continue;
    total.set(base, (total.get(base) || 0) + 1);
    if (have.has(k)) continue;
    let x = m.get(k);
    if (!x) m.set(k, x = { k, name: full, base, many: !brand && (bm.get(base) || new Map()).size > 1, liq: false, unit: "", in: new Set() });
    x.in.add(r.id);
    if (u === "мл" || u === "л") { x.liq = true; x.unit = "л"; } else if (!x.unit) x.unit = u === "г" || u === "гр" || u === "кг" ? "кг" : i.unit.trim() || "шт";
  }
  return [...m.values()].sort((a, b) => b.liq - a.liq || total.get(b.base) - total.get(a.base) || a.base.localeCompare(b.base, "ru") || a.many - b.many || b.in.size - a.in.size || a.name.localeCompare(b.name, "ru"));
}
const skFromShown = () => { const q = norm(S.skFr.q.trim()); return S.skFr.all.filter(x => (S.skFr.rest || x.liq) && (!q || norm(x.name).includes(q))); };
ACT.skNew = async () => { try { S.stkEdit = await api("admin_stock"); } catch (e) { return toast(e.message); } const sc = S.stkEdit.sections.find(x => x.row && tkeKey(x.name) !== "заготовки"); ACT.skItem({ row: "0", sec: sc ? String(sc.row) : "" }); S.skf.mkSec = !sc; };
ACT.skFrom = async (ds, el) => {
  el.disabled = true;
  try { await stkFlushNow(); [S.stkEdit] = await Promise.all([api("admin_stock"), loadTK()]); } catch (e) { el.disabled = false; return toast(e.message); }
  el.disabled = false;
  const secs = skFromSecs();
  S.skFr = { all: skFromAll(), sel: new Set(), vol: {}, same: "0,7", q: "", rest: false, sec: secs.length ? String(secs[0].row) : "new", newName: SK_NEW };
  push(renderSkFrom);
};
const skFromSecs = () => S.stkEdit.sections.filter(x => x.row && tkeKey(x.name) !== "заготовки");
function renderSkFrom() {
  const st = S.skFr, secs = skFromSecs(), pack = S.stkEdit.buy_enabled;
  setHead("Бутылки из рецептов", "каждый бренд — отдельная бутылка");
  if (!st.all.length) { view.innerHTML = '<div class="card"><h3>Всё уже в стоке</h3><div class="muted">Новые ингредиенты из рецептов появятся здесь сами.</div></div>'; return; }
  const rest = st.all.filter(x => !x.liq).length;
  if (!st.all.some(x => x.liq)) st.rest = true;
  view.innerHTML = `<div class="card cf"><label class="l" for="skfSec">Раздел стока</label><select class="f" id="skfSec">${secs.map(x => `<option value="${x.row}" ${String(x.row) === st.sec ? "selected" : ""}>${h(x.name)}</option>`).join("")}<option value="new" ${st.sec === "new" ? "selected" : ""}>Новый раздел…</option></select>
      <input class="f" id="skfNew" maxlength="120" autocomplete="off" aria-label="Название нового раздела" placeholder="Название раздела" value="${h(st.newName)}" ${st.sec === "new" ? "" : "hidden"} style="margin-top:8px">
      ${pack ? `<label class="l" for="skfSame">Объём бутылки, л</label><input class="f num" id="skfSame" inputmode="decimal" autocomplete="off" value="${h(st.same)}"><div class="muted small" style="margin-top:6px">Для всех сразу. У отдельных бутылок можно поправить в списке.</div>` : ""}</div>
    <input class="search" id="skfQ" type="search" placeholder="Поиск по названию" aria-label="Поиск ингредиента" autocomplete="off" value="${h(st.q)}">
    <button class="btn ghost cf-btn" data-act="skfAll" id="skfAllBtn"></button>
    <div class="card cf" id="skfList"></div>
    ${rest && !st.rest ? `<button class="btn ghost cf-btn" data-act="skfRest">Показать остальное: фрукты, сахар… · ${rest}</button>` : ""}
    <div class="t2m-bar"><button class="btn" data-act="skfAdd" id="skfGo"></button></div>`;
  $("#skfSec").addEventListener("change", e => { st.sec = e.target.value; $("#skfNew").hidden = st.sec !== "new"; });
  $("#skfNew").addEventListener("input", e => { st.newName = e.target.value; });
  if (pack) $("#skfSame").addEventListener("input", e => { st.same = e.target.value; view.querySelectorAll("#skfList .t2m-p").forEach(p => { p.placeholder = st.same; }); });
  $("#skfQ").addEventListener("input", e => { st.q = e.target.value; skfDraw(); });
  skfDraw();
}
function skfDraw() {
  const st = S.skFr, list = skFromShown(), box = $("#skfList"), pack = S.stkEdit.buy_enabled;
  box.innerHTML = list.length ? list.map((x, n) => `<div class="t2m-row" data-i="${n}"><label class="t2m-ck"><input type="checkbox" ${st.sel.has(x.k) ? "checked" : ""}><span><b>${h(x.name)}</b><small>${x.many ? "бренд в рецепте не указан · " : ""}в ${x.in.size} ${plural(x.in.size, "рецепте", "рецептах", "рецептах")}</small></span></label>
      ${pack && x.liq ? `<input class="f t2m-p skf-v num" inputmode="decimal" maxlength="6" autocomplete="off" aria-label="Объём бутылки, л: ${h(x.name)}" placeholder="${h(st.same)}" value="${h(st.vol[x.k] || "")}"><span class="muted small">л</span>` : ""}</div>`).join("") : '<div class="muted">Ничего не нашлось</div>';
  box.querySelectorAll(".t2m-row").forEach(row => {
    const x = list[Number(row.dataset.i)], ck = row.querySelector("input[type=checkbox]"), v = row.querySelector(".skf-v");
    ck.addEventListener("change", () => { if (ck.checked) st.sel.add(x.k); else st.sel.delete(x.k); skfFoot(); });
    if (v) v.addEventListener("input", () => { st.vol[x.k] = v.value; if (v.value.trim() && !ck.checked) { ck.checked = true; st.sel.add(x.k); skfFoot(); } });
  });
  skfFoot();
}
function skfFoot() {
  const st = S.skFr, shown = skFromShown(), n = st.sel.size, go = $("#skfGo"), all = shown.length > 0 && shown.every(x => st.sel.has(x.k));
  $("#skfAllBtn").textContent = all ? "Снять все" : "Выбрать все";
  go.textContent = st.busy ? "Добавляю…" : n ? `Добавить в сток · ${n}` : "Отметь бутылки";
  go.disabled = !!st.busy || !n;
}
ACT.skfAll = () => { const st = S.skFr, l = skFromShown(), all = l.every(x => st.sel.has(x.k)); l.forEach(x => { if (all) st.sel.delete(x.k); else st.sel.add(x.k); }); skfDraw(); };
ACT.skfRest = () => { S.skFr.rest = true; renderSkFrom(); };
ACT.skfAdd = async () => {
  const st = S.skFr, list = st.all.filter(x => st.sel.has(x.k)), pack = S.stkEdit.buy_enabled;
  if (st.busy || !list.length) return;
  if (list.length > 200) return toast("За один раз — не больше 200");
  const sc = skFromSecs().find(x => String(x.row) === st.sec), name = sc ? sc.name : st.newName.trim();
  if (!name) { toast("Впиши название раздела"); return $("#skfNew").focus(); }
  const items = [];
  for (const x of list) {
    const it = { name: x.name, unit: x.unit, need: 0 };
    if (pack && x.liq) {
      const v = stkParse(st.vol[x.k] && st.vol[x.k].trim() ? st.vol[x.k] : st.same);
      if (v === undefined || v === 0 || v > 30) return toast(`Объём бутылки — в литрах, например 0,7 (${x.name})`);
      if (v) Object.assign(it, { pack: v, pack_unit: "л" });
    }
    items.push(it);
  }
  st.busy = true; skfFoot();
  try {
    const r = await api("admin_stock_save", { op: "add_items", section_name: name, items });
    st.busy = false; st.sel.clear();
    skApply(r, `Добавлено в сток: ${r.added}` + (r.skipped.length ? `, уже были: ${r.skipped.length}` : ""));
    if (S.skFr === st && S.stack[S.stack.length - 1] === renderSkFrom) back();
  } catch (e) { st.busy = false; toast(e.message); if (S.skFr === st && $("#skfGo")) skfFoot(); }
};
function skFind(row) {
  for (const sc of S.stkEdit.sections) { const n = sc.items.findIndex(x => x.row === row); if (n >= 0) return { sc, n, it: sc.items[n] }; }
  return null;
}
function skApply(r, msg) {
  S.stkEdit = r; S.stock = null; S.orders = null; rdDrop("stock", "admin_stock", "orders");
  if (cards()) { rdDrop("admin_tk"); if (S.tkAdm) S.tkAdm = undefined; }  // в форме рецепта — свежий список бутылок
  if (msg) toast(msg);
}
async function skCall(body, el) {
  if (el) el.disabled = true;
  try { return await api("admin_stock_save", body); }
  catch (e) { toast(e.message); if (el) el.disabled = false; return null; }
}
ACT.skMove = async (ds, el) => {
  const row = Number(ds.row), f = skFind(row);
  if (!f) return;
  const dir = Number(ds.d), stat = $("#skStat"), keep = stat ? stat.textContent : "";
  if (stat) stat.textContent = "Сохраняю…";
  // соседние заготовки не видны — перешагиваем через них, пока не встретим покупную позицию
  let steps = 1, k = f.n + dir;
  while (f.sc.items[k] && f.sc.items[k].prep) { steps++; k += dir; }
  let cur = f.it.name, curRow = row, r = null;
  for (let s = 0; s < steps; s++) {
    r = await skCall({ op: "move_item", row: curRow, was: cur, dir }, null);
    if (!r) { if (stat) stat.textContent = "Не сохранилось"; return; }
    S.stkEdit = r;
    const nf = r.sections.flatMap(sc => sc.items).find(x => x.name === cur);
    if (!nf) break;
    curRow = nf.row;
  }
  skApply(r); drawStockEdit();
  const s2 = $("#skStat"); if (s2) s2.textContent = keep && /Сохранено/.test(keep) ? "Сохранено ✓" : "Сохранено ✓";
};
ACT.skItem = ds => {
  const row = Number(ds.row), f = row ? skFind(row) : null;
  if (row && !f) return toast("Список изменился — обнови экран");
  S.skf = { kind: "item", row, sec: ds.sec === "" ? null : Number(ds.sec), was: f ? f.it.name : "", v: f ? { name: f.it.name, unit: f.it.unit, need: f.it.need, alias: f.it.alias || "", sup: f.it.sup || "", sup_title: f.it.sup_title || "", pack: f.it.pack, pack_unit: f.it.pack_unit || "" }
    : { name: ds.n || "", unit: cards() ? "л" : "", need: "", alias: "", sup: "", sup_title: "", pack: null, pack_unit: "" } };
  push(renderStockForm);
};
ACT.skSec = ds => {
  const row = Number(ds.row), sc = row ? S.stkEdit.sections.find(x => x.row === row) : null;
  S.skf = { kind: "section", row, was: sc ? sc.name : "", empty: sc ? !sc.items.length : true, v: { name: sc ? sc.name : "" } };
  push(renderStockForm);
};
function renderStockForm() {
  const b = S.skf, v = b.v, it = b.kind === "item", f = it && b.row ? skFind(b.row) : null;
  setHead(it ? (b.row ? "Позиция" : "Новая позиция") : (b.row ? "Раздел" : "Новый раздел"), "список стока");
  view.innerHTML = `<div class="card"><label class="l" for="skName">Название</label>
    <input class="f" id="skName" maxlength="120" autocomplete="off" placeholder="${it ? cards() ? "Например, Bombay Sapphire" : "Например, Сахарный сироп" : "Например, Настойки"}" value="${h(v.name)}">
    ${it ? `<div class="grid2" style="margin-top:12px"><div><label class="l" for="skUnit">Единица</label><input class="f" id="skUnit" maxlength="20" list="skUnits" autocomplete="off" placeholder="л, кг, шт" value="${h(v.unit)}">
        <datalist id="skUnits"><option>л</option><option>кг</option><option>шт</option><option>мл</option><option>гр</option><option>бут</option></datalist></div>
      <div><label class="l" for="skNeed">Нужно на остатке</label><input class="f" id="skNeed" inputmode="decimal" autocomplete="off" placeholder="2" value="${stkQty(v.need)}"></div></div>
      <div class="muted small" style="margin-top:6px">${cards() ? "Сколько должно быть к закрытию. Станет меньше — попадёт в «Заказать». Пусто — просто следим за остатком." : "Сколько должно быть к закрытию. «Сколько сделать» таблица считает сама."}</div>
      <label class="l" for="skAlias" style="margin-top:12px">Как называется в техкартах</label>
      <input class="f" id="skAlias" maxlength="200" autocomplete="off" placeholder="Jose Cuervo, Хосе Куэрво" value="${h(v.alias)}">
      <div class="muted small" style="margin-top:6px">Если в ТК заготовок это называется иначе (через запятую) — расход на заготовки сложится с «нужно на остатке».</div>
      ${S.stkEdit.buy_enabled ? `<label class="l" for="skSup" style="margin-top:12px">Поставщик</label>
      <input class="f" id="skSup" maxlength="80" list="skSups" autocomplete="off" placeholder="Выбери или впиши нового" value="${h(v.sup)}">
      <datalist id="skSups">${(S.stkEdit.suppliers || []).map(x => `<option value="${h(x)}">`).join("")}</datalist>
      <div class="grid2" style="margin-top:8px"><div><label class="l" for="skPack">${cards() ? "Бутылка / упаковка" : "Фасовка"}</label><input class="f" id="skPack" inputmode="decimal" autocomplete="off" placeholder="0,7" value="${stkQty(v.pack)}"></div>
        <div><label class="l" for="skPackU">Ед. фасовки</label><input class="f" id="skPackU" maxlength="10" list="skPackUs" autocomplete="off" placeholder="л, шт" value="${h(v.pack_unit)}">
          <datalist id="skPackUs"><option>л</option><option>мл</option><option>кг</option><option>гр</option><option>шт</option></datalist></div></div>
      <label class="l" for="skSupT" style="margin-top:8px">Как называется у поставщика</label>
      <input class="f" id="skSupT" maxlength="120" autocomplete="off" placeholder="Patron Silver 0,7" value="${h(v.sup_title)}">
      <div class="muted small" style="margin-top:6px">Одна бутылка/упаковка: 0,7 л, 1 л, 24 шт. Попадает в лист «Закупка» — по ней считается, сколько бутылок заказать.</div>` : ""}` : ""}
    <div class="row" style="margin-top:12px;gap:8px"><button class="btn" data-act="skSave">Сохранить</button>
      ${f ? `<button class="btn ghost sm" data-act="skMoveForm" data-d="-1" ${f.n === 0 ? "disabled" : ""} aria-label="Выше">↑</button>
        <button class="btn ghost sm" data-act="skMoveForm" data-d="1" ${f.n === f.sc.items.length - 1 ? "disabled" : ""} aria-label="Ниже">↓</button>` : ""}</div>
    ${b.row && (it || b.empty) ? `<button class="btn danger" style="margin-top:10px" data-act="skDel">Удалить${it ? " позицию" : " раздел"}</button>` : ""}
    ${b.row && !it && !b.empty ? '<div class="muted small" style="margin-top:10px">Удалить можно только пустой раздел — сначала перенеси или удали позиции.</div>' : ""}</div>`;
}
ACT.skSave = async (ds, el) => {
  const b = S.skf, g = id => ($("#" + id) ? $("#" + id).value : "");
  const name = g("skName").trim();
  if (!name) return toast("Впиши название");
  let body;
  if (b.kind === "item") {
    let need = stkParse(g("skNeed"));
    if (need === null && cards()) { need = 0; if (!g("skUnit").trim()) return toast("Впиши единицу: л, кг, шт"); }
    if (need === undefined || need === null) return toast(need === null ? "Впиши, сколько нужно на остатке" : "Впиши число, например 0,5");
    const buy = { alias: g("skAlias") };
    if ($("#skSup")) {
      const pack = stkParse(g("skPack"));
      if (pack === undefined) return toast("Фасовка — число, например 0,7");
      if (pack === 0) return toast("Фасовка должна быть больше нуля");
      Object.assign(buy, { sup: g("skSup"), sup_title: g("skSupT"), pack, pack_unit: g("skPackU") });
    }
    body = { name, unit: g("skUnit"), need, ...buy, ...(b.row ? { op: "update_item", row: b.row, was: b.was } : { op: "add_item", section_row: b.sec }) };
  } else body = { name, ...(b.row ? { op: "rename_section", row: b.row, was: b.was } : { op: "add_section" }) };
  el.textContent = "Сохраняю…";
  if (b.mkSec) {  // своего раздела для бутылок ещё нет — сначала он
    const x = await skCall({ op: "add_section", name: SK_NEW }, el);
    if (!x) { el.textContent = "Сохранить"; return; }
    S.stkEdit = x; b.mkSec = false; b.sec = body.section_row = x.sections[x.sections.length - 1].row;
  }
  const r = await skCall(body, el);
  if (!r) { el.textContent = "Сохранить"; return; }
  skApply(r, "Сохранено ✓"); back();
};
ACT.skDel = async (ds, el) => {
  const b = S.skf;
  if (!(await confirmBox(b.kind === "item" ? `Удалить «${b.was}» из стока?` : `Удалить раздел «${b.was}»?`))) return;
  const r = await skCall(b.kind === "item" ? { op: "delete_item", row: b.row, was: b.was } : { op: "delete_section", row: b.row, was: b.was }, el);
  if (r) { skApply(r, "Удалено"); back(); }
};
ACT.skMoveForm = async (ds, el) => {
  const b = S.skf, f = skFind(b.row);
  if (!f) return;
  const d = Number(ds.d), r = await skCall({ op: "move_item", row: b.row, was: b.was, dir: d }, el);
  if (!r) return;
  skApply(r, "Порядок изменён");
  const sc = r.sections.find(x => x.row === f.sc.row), ni = sc && sc.items[f.n + d];
  if (ni && ni.name === b.was) b.row = ni.row;
  renderStockForm();
};

/** Сколько сделать по ТК: пакеты/бутылки/штуки — пакетами ТК, кг — граммами, л — миллилитрами. */
function stockCalc(i, r) {
  const u = String(i.unit || "").toLowerCase().replace(/\.$/, ""), make = i.make > 0 ? i.make : 0;
  const stock = { name: i.name, make, unit: i.unit };
  if (!make) return { mode: "batch", n: 1, stock, note: "по стоку всё есть" };
  if (u === "кг" && r.unit === "гр") return { mode: "ml", n: make * 1000, stock };
  if (u === "л" && r.unit === "мл") return { mode: "ml", n: make * 1000, stock };
  if (r.yield && r.packets) return { mode: "pack", n: make, stock };
  return { mode: "batch", n: 1, stock, note: "в ТК нет пакетов — посчитай по выходу" };
}
ACT.stockOpen = ds => {
  const i = (S.stock && S.stock.items || []).find(x => x.name === ds.n), r = i && byId(i.link);
  if (!r) return toast("Тех. карта не найдена — обнови список");
  push(() => renderRecipe(r.id, stockCalc(i, r)));
};
ACT.stockPick = (ds, el, e) => { if (e) e.stopPropagation(); push(() => renderStockPick(ds.n)); };

/** Выбор тех. карты для позиции стока: сначала похожие по словам, поиск по всем. */
function renderStockPick(name) {
  setHead("Привязать ТК", name);
  const words = s => String(s).toLowerCase().replace(/ё/g, "е").replace(/\([^)]*\)/g, " ").split(/[^0-9a-zа-я]+/).filter(w => w.length > 2);
  const mine = words(name);
  const score = r => words(r.name).filter(w => mine.some(m => m.slice(0, 4) === w.slice(0, 4))).length;
  const i = (S.stock && S.stock.items || []).find(x => x.name === name);
  const draw = q => {
    const qq = q.trim().toLowerCase().replace(/ё/g, "е");
    let list = S.tk.recipes.map(r => ({ r, s: score(r) }));
    list = qq ? list.filter(x => x.r.name.toLowerCase().replace(/ё/g, "е").includes(qq)) : list.filter(x => x.s > 0 || x.r.pf);
    list.sort((a, b) => b.s - a.s || (b.r.pf - a.r.pf) || a.r.name.localeCompare(b.r.name));
    $("#spList").innerHTML = list.length ? `<div class="list">${list.slice(0, 60).map(x => `<div class="item tap" data-act="stockLink" data-n="${h(name)}" data-id="${x.r.id}">
      <div class="grow"><div class="t">${x.r.pf ? "🧪 " : ""}${h(x.r.name)}</div><div class="s">${h((S.tk.sheets.find(s => s.idx === x.r.sheet) || {}).title || "")}</div></div></div>`).join("")}</div>` : empty("🔎", "Ничего не нашлось");
  };
  view.innerHTML = `<input class="search" id="spq" placeholder="Поиск тех. карты">
    ${i && i.link ? `<button class="btn ghost" data-act="stockLink" data-n="${h(name)}" data-id="">Убрать привязку</button>` : ""}
    <div class="card" style="padding:0" id="spList"></div>`;
  $("#spq").addEventListener("input", e => draw(e.target.value));
  draw("");
}
ACT.stockLink = async ds => {
  try {
    const res = await api("stock_link", { stock: ds.n, recipe_id: ds.id || null });
    const i = S.stock && S.stock.items.find(x => x.name === ds.n);
    if (i) { i.link = res.link; i.link_saved = !!res.link; rdPut("stock", {}, S.stock); }
    toast(res.link ? "Привязано — теперь открывается из заготовок" : "Привязка убрана");
    S.stack.pop();  // экран выбора
    const top = S.stack[S.stack.length - 1];
    if (res.link && i && top && top !== renderStock && top !== renderStockForm) { S.stack[S.stack.length - 1] = () => renderRecipe(res.link, stockCalc(i, byId(res.link))); }
    backBtn(); (S.stack[S.stack.length - 1] || (() => go(S.tab)))();
  } catch (e) { toast(e.message); }
};

// ================= ЗАКАЗ ПОСТАВЩИКАМ =================
/** Количество для глаз: 60000 гр → 60 кг, 1500 мл → 1,5 л. */
function fmtNeed(v, u) {
  if (u === "гр" && v >= 1000) return `${fmt(v / 1000)} кг`;
  if (u === "мл" && v >= 1000) return `${fmt(v / 1000)} л`;
  return `${fmt(v)} ${u}`;
}
async function renderOrders() {
  setHead("Заказ поставщикам", "по стоку");
  loading();
  let d;
  try { d = await rd("orders"); } catch (e) { return fail(e); }
  S.ord = d;
  S.ordQty = {};
  d.suppliers.forEach((s, si) => s.lines.forEach((l, li) => (S.ordQty[si + ":" + li] = l.packs === null ? 0 : l.packs)));
  drawOrders();
}
function orderText(si) {
  const s = S.ord.suppliers[si], date = human(addDaysIso(S.ord.date, 1));
  const lines = s.lines.map((l, li) => {
    const q = Number(S.ordQty[si + ":" + li] || 0);
    if (!q) return null;
    return l.pack === 1 && l.pack_unit ? `— ${l.name} — ${fmt(q)} ${l.pack_unit}` : `— ${l.name} × ${fmt(q)}`;
  }).filter(Boolean);
  if (!lines.length) return "";
  return `${s.greet || "Здравствуйте! Заказ для бара " + cfg().bar_name}\n${lines.join("\n")}\n\nНа ${date}. Спасибо!`;
}
function drawOrders() {
  const d = S.ord;
  let html = "";
  if (!d.configured) {
    html += `<div class="card"><h2>Поставщики ещё не заведены</h2><div class="small">В таблице приложения нужны два листа:
      <b>«Поставщики»</b> (поставщик · контакт · приветствие) и <b>«Закупка»</b> (что · поставщик · у поставщика · фасовка · ед.).
      «Что» — название из стока или ингредиент из ТК. Поставщик «свой» — не заказываем (вода и т. п.).</div>
      ${S.me.is_owner ? '<button class="btn" data-act="ordExample">Создать пример с вымышленными поставщиками</button>' : '<div class="muted small" style="margin-top:6px">Завести их может владелец.</div>'}</div>`;
  } else if (d.example) {
    html += `<div class="card soft small">🧪 Сейчас в таблице <b>пример</b> с вымышленными поставщиками («ПРИМЕР · …»). Замени их своими в листах «Поставщики» и «Закупка».</div>`;
  }
  if (!d.suppliers.length && d.configured) html += `<div class="card">${empty("✅", "Заказывать нечего: по стоку всё есть или поставщики не назначены")}</div>`;
  d.suppliers.forEach((s, si) => {
    const tgUser = /^@[\w\d_]{4,}$/.test(s.contact) ? s.contact.slice(1) : "";
    html += `<div class="card"><div class="row between"><h2 style="margin:0">${h(s.name)}</h2><span class="muted small">${h(s.contact || "")}</span></div>
      <div class="list" style="margin-top:6px">${s.lines.map((l, li) => `<div class="item"><div class="grow"><div class="t">${h(l.name)}</div>
        <div class="s">нужно ${fmtNeed(l.need, l.unit)}${l.pack !== 1 || !l.pack_unit ? ` · фасовка ${fmt(l.pack)} ${h(l.pack_unit || "")}` : ""} · ${h(l.src.join(", "))}</div>
        ${venue() && l.buy ? `<div class="small muted">${buyBreak(l.buy)}</div>` : ""}
        ${l.mismatch ? '<div class="small" style="color:var(--warn)">единицы в «Закупке» не сходятся с ТК — проверь количество</div>' : ""}</div>
        <input class="f num" style="max-width:78px" type="number" inputmode="decimal" min="0" step="any" value="${S.ordQty[si + ":" + li]}" data-q="${si}:${li}">
        <span class="muted small" style="min-width:28px">${h(l.pack === 1 && l.pack_unit ? l.pack_unit : "уп.")}</span></div>`).join("")}</div>
      <div class="btns" style="margin-top:8px;flex-wrap:wrap"><button class="btn sm" data-act="ordCopy" data-i="${si}">Скопировать</button>
        <button class="btn sm ghost" data-act="ordShare" data-i="${si}">Отправить в Telegram</button>
        ${tgUser ? `<button class="btn sm ghost" data-act="link" data-url="https://t.me/${h(tgUser)}">Чат ${h(s.contact)}</button>` : ""}</div></div>`;
  });
  if (d.unknown.length) {
    html += `<div class="card"><h2>Нет поставщика · ${d.unknown.length}</h2><div class="muted small" style="margin-bottom:6px">Впиши их в лист «Закупка» — появятся у нужного поставщика.
      Заготовка из стока без привязки к ТК заказывается целиком — привяжи ТК в «Заготовках», и она разложится на ингредиенты.</div>
      <div class="list">${d.unknown.map(u => `<div class="item"><div class="grow"><div class="t">${h(u.name)}${u.stock ? ' <span class="tag">из стока</span>' : ""}</div>
        <div class="s">нужно ${fmtNeed(u.need, u.unit)}${u.stock ? "" : ` · для ${h(u.src.join(", "))}`}</div>
        ${venue() && u.buy ? `<div class="small muted">${buyBreak(u.buy)}</div>` : ""}</div></div>`).join("")}</div></div>`;
  }
  if (d.own.length) html += `<div class="muted small" style="margin:0 4px 10px">Не заказываем («свой»): ${h(d.own.join(", "))}</div>`;
  view.innerHTML = html;
  view.querySelectorAll("input[data-q]").forEach(inp => inp.addEventListener("input", () => { S.ordQty[inp.dataset.q] = inp.value; }));
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select();
    const ok = document.execCommand("copy"); ta.remove(); return ok;
  }
}
ACT.ordCopy = async ds => {
  const t = orderText(Number(ds.i));
  if (!t) return toast("Все количества — ноль");
  toast((await copyText(t)) ? "Заказ скопирован — вставь в чат поставщику" : "Не получилось скопировать");
};
ACT.ordShare = ds => {
  const t = orderText(Number(ds.i));
  if (!t) return toast("Все количества — ноль");
  const url = "https://t.me/share/url?url=" + encodeURIComponent(" ") + "&text=" + encodeURIComponent(t);
  if (tg && tg.openTelegramLink) tg.openTelegramLink(url); else window.open(url);
};
ACT.ordExample = async (ds, el) => {
  el.disabled = true;
  try { const r = await api("admin_orders_example"); toast(`Пример создан: ${r.suppliers} поставщика, ${r.rows} строк`); renderOrders(); }
  catch (e) { toast(e.message); el.disabled = false; }
};

// ================= МЕНЮ =================
async function renderMenu() {
  if (menuEd() && S.mEd) return renderMenuEd();
  setHead("Меню");
  if (menuEd()) $("#headAct").innerHTML = edBtn("mEdit");
  fresh("menu", "menu", {}, d => { S.menu = d; preloadPhotos(d); drawMenuScreen(); menuOutLoad(); });
}
function drawMenuScreen() {
  const m = S.menu;
  // гостю владелец мог оставить только бар или только кухню: тогда без переключателя «Бар / Кухня»
  const gp = S.me.is_guest ? guestMenuParts() : null, one = !!gp && gp.bar !== gp.kitchen;
  if (one) S.menuMode = gp.bar ? "bar" : "kitchen";
  let html = (S.me.is_visitor ? `<div class="muted small" style="text-align:center;margin:0 8px 8px">Нажми /start в боте — откроются разделы для пользователей</div>` : "")
    + (one ? "" : `<div class="seg"><button data-act="menuMode" data-m="bar" class="${S.menuMode === "bar" ? "on" : ""}">Бар</button>
    <button data-act="menuMode" data-m="kitchen" class="${S.menuMode === "kitchen" ? "on" : ""}">Кухня</button></div>`);
  const kitchen = S.menuMode === "kitchen";
  if (kitchen && m.kitchen.error && !m.kitchen.items.length) {
    view.innerHTML = html + `<div class="card">${empty("🍽", h(m.kitchen.error))}</div>`;
    return;
  }
  if (newLook()) return nlMenuScreen(html);
  html += `<input class="search" id="mq" placeholder="Поиск по названию или составу" value="${h(S.menuQ || "")}">`;
  html += `<div class="muted small" style="margin:0 4px 6px">Показать <b>без</b>:</div><div class="chips">${Object.keys(m.titles).map(c =>
    `<button class="chip ${S.alFilter.has(c) ? "on" : ""}" data-act="menuAl" data-c="${c}">${h(m.titles[c])}</button>`).join("")}</div><div id="menuList"></div><div id="menuOut"></div>`;
  view.innerHTML = html;
  $("#mq").addEventListener("input", e => { S.menuQ = e.target.value; drawMenu(); });
  drawMenu();
}
// ---------- правка прямо в меню (общий сервер): цена в строке, глаз, добавить; всё сохраняется сразу ----------
/** Записи идут строго по очереди: «Отменить» не обгонит саму правку. */
let mEdQ = Promise.resolve(), mEdN = 0;
function mEdSend(run, fail) {
  mEdN++;
  mEdQ = mEdQ.then(run).then(() => { S.menu = null; LS.set("menu", null); rdDrop("menu", "allergens"); }).catch(e => { fail(); toast("Не сохранилось: " + e.message); });
  return mEdQ;
}
const edBtn = act => `<button class="ed-btn" data-act="${act}">${nlSvg("pencil")}Изменить</button>`;
const ED_DONE = '<button class="ed-btn on" data-act="edDone">Готово</button>';
/** «Готово» на экранах правки графика и стока: дождаться записи и вернуться туда, откуда пришли. */
ACT.edDone = async () => {
  const nav = S.nav;
  undoHide();
  if (seTop()) {
    await seIdle();
    if (nav !== S.nav) return;
    if (S.tab === "schedule" && S.stack.length === 1) { S.sched.offset = seOff(); S.sched.day = S.se.day || null; }  // остаёмся на том же дне
  }
  back();
};
ACT.schEdit = async () => {
  const nav = S.nav, t = dt(S.me.today), m = new Date(t.getFullYear(), t.getMonth() + S.sched.offset, 1);
  if (S.se) await seIdle();  // прошлые правки — в свой месяц
  if (nav !== S.nav) return;
  S.seGo = { y: m.getFullYear(), m: m.getMonth() + 1, day: S.sched.day || 0 };
  push(renderSchedEd);
};
ACT.mEdit = async () => {
  if (!S.mEd) { S.mEd = true; S.menuQ = ""; S.alFilter.clear(); window.scrollTo(0, 0); return renderMenu(); }
  const nav = S.nav;
  undoHide();
  await mEdQ;  // последняя цена должна успеть записаться
  if (nav !== S.nav) return;
  S.mEd = false; S.menuQ = "";
  window.scrollTo(0, 0);
  renderMenu();
};
async function renderMenuEd() {
  setHead("Меню", "правка · сохраняется сразу");
  $("#headAct").innerHTML = '<button class="ed-btn on" data-act="mEdit">Готово</button>';
  const kit = S.menuMode === "kitchen", nav = S.nav;
  S.am = S.am || { mode: "bar", open: new Set() };
  const had = !!(S.amData && (kit ? S.amKit : S.amEdit));
  if (had) drawMenuEd(); else loading();  // то, что уже знаем, — сразу; свежее подставим, если человек ещё ничего не тронул
  await mEdQ;
  const n = mEdN, tk0 = S.tk, was = had ? JSON.stringify([S.amData, kit ? S.amKit : S.amEdit]) : "", other = () => nav !== S.nav || !S.mEd || kit !== (S.menuMode === "kitchen");
  try {
    const [d, m] = await Promise.all([api("admin_menu"), api(kit ? "admin_kitchen" : "admin_barmenu"), !kit && mod("tk") ? loadTK().catch(() => {}) : null]);
    if (other() || n !== mEdN || (had && typing())) return;
    S.amData = d; rdPut("admin_menu", {}, d);
    if (kit) S.amKit = m; else S.amEdit = m;
    rdPut(kit ? "admin_kitchen" : "admin_barmenu", {}, m);
    if (had && JSON.stringify([d, m]) === was && S.tk === tk0) return;
  } catch (e) {
    if (other()) return;
    if (had) return toast("Не обновилось: " + e.message);
    view.innerHTML = mEdSeg() + `<div class="card">${empty("😕", h(e.message))}</div>`;
    return;
  }
  drawMenuEd();
}
const mEdSeg = () => `<div class="seg"><button data-act="menuMode" data-m="bar" class="${S.menuMode === "kitchen" ? "" : "on"}">Бар</button><button data-act="menuMode" data-m="kitchen" class="${S.menuMode === "kitchen" ? "on" : ""}">Кухня</button></div>`;
/** Разделы для правки: бар и кухня в одном виде; sk — ключ скрытия раздела. */
function mEdSections() {
  return S.menuMode === "kitchen"
    ? S.amKit.sections.map(sc => ({ sc, title: sc.name, sk: "kitchen|" + sc.name, price: sc.fields.includes("price") }))
    : S.amEdit.sections.map(sc => { const t = secTitle(sc, S.amData); return { sc, title: t, sk: "bar|" + t, price: true }; });
}
function drawMenuEd() {
  const nAdd = S.menuMode !== "kitchen" && mod("tk") && S.tk ? tkAddable(tkMenuMap() || new Map()).length : 0;
  view.innerHTML = mEdSeg() + `<input class="search" id="mq" type="search" placeholder="Поиск по названию" aria-label="Поиск по названию" autocomplete="off" value="${h(S.menuQ || "")}">
    ${nAdd && !split() ? `<button class="btn ghost cf-btn" data-act="t2mOpen">Добавить из техкарт · ${nAdd}</button>` : ""}${alTodoBtn()}<div id="mEdList"></div>
    <button class="btn ghost cf-btn" data-act="${S.menuMode === "kitchen" ? 'kiSec" data-sheet="' : 'bmSec" data-row="0'}">＋ Раздел</button>
    ${S.menuMode === "kitchen" && glossOn() ? `<button class="btn ghost cf-btn" data-act="glList">Сноски к составу · ${(S.amKit.glossary_names || []).length}</button>` : ""}<div id="menuOut"></div>`;
  view.style.removeProperty("--mfold");
  $("#mq").addEventListener("input", e => { S.menuQ = e.target.value; drawMenuEdList(); });
  drawMenuEdList();
}
function drawMenuEdList() {
  const kit = S.menuMode === "kitchen", hid = S.amData.hidden, q = norm((S.menuQ || "").trim()), secs = mEdSections();
  const eye = (kind, key, on, name) => `<button class="med-eye ${on ? "" : "off"}" data-act="mEye" data-kind="${kind}" data-key="${h(key)}" data-n="${h(name)}" aria-pressed="${on}" aria-label="${on ? "Спрятать" : "Показать"}: ${h(name)}">${nlSvg(on ? "eye" : "eyeoff")}</button>`;
  const html = secs.map(({ sc, title, sk, price }, n) => {
    const list = sc.items.filter(i => !q || norm(i.name).includes(q)), secOn = !hid.s[sk];
    if (q && !list.length) return "";
    const open = secs.length === 1 || !sc.items.length || mFoldOpen(title);
    return `<section class="fold"><div class="med-h">${mFoldHead(title, sc.items.length, open)}${sc.items.length ? eye("s", sk, secOn, "раздел «" + title + "»") : ""}
        <button class="med-eye" data-act="${kit ? "kiSec" : "bmSec"}" data-sheet="${h(sc.sheet || "")}" data-row="${sc.row || ""}" aria-label="Раздел «${h(title)}»: название">${nlSvg("pencil")}</button></div>
      ${open ? `<div class="med-list">${list.map(i => {
        const on = !hid.i[sk + "|" + i.name], see = secOn && on && i.show !== false;
        const why = i.show === false ? "скрыто в таблице" : !secOn ? "раздел спрятан" : on ? "" : "спрятано из меню";
        return `<div class="med-row ${see ? "" : "dim"}">${eye("i", sk + "|" + i.name, on, i.name)}
          <button class="med-n" data-act="${kit ? "kiItem" : "bmItem"}" data-row="${i.row}" data-sec="${sc.row || ""}" data-sheet="${h(sc.sheet || "")}" data-sk="${h(sk)}"><b>${h(i.name)}</b>${why ? `<small>${why}</small>` : ""}</button>
          ${price ? `<input class="f num med-p" inputmode="${/[^\d.,\s]/.test(String(i.price ?? "")) ? "text" : "decimal"}" maxlength="40" autocomplete="off" placeholder="цена" aria-label="Цена: ${h(i.name)}" data-s="${n}" data-row="${i.row}" value="${h(i.price ?? "")}">` : ""}</div>`; }).join("")}
        ${q ? "" : `<button class="med-add" data-act="${kit ? "kiItem" : drinkAct()}" data-row="0" data-sec="${sc.row || ""}" data-sheet="${h(sc.sheet || "")}" data-sk="${h(sk)}">＋ Добавить в «${h(title)}»</button>`}</div>` : ""}</section>`;
  }).join("");
  const box = $("#mEdList");
  box.innerHTML = html || `<div class="card">${empty("🔍", q ? "Ничего не нашлось" : "Меню пока пустое — добавь раздел")}</div>`;
  drawMenuOut();
  box.querySelectorAll(".med-p").forEach(inp => {
    inp.addEventListener("keydown", e => { if (e.key === "Enter") inp.blur(); });
    inp.addEventListener("change", () => {
      const { sc } = secs[Number(inp.dataset.s)], it = sc.items.find(x => x.row === Number(inp.dataset.row));
      mEdPrice(kit, sc, it, inp);
    });
  });
}
function mEdPrice(kit, sc, it, inp) {
  const old = String(it.price ?? ""), val = inp.value.trim();
  if (val === old) return;
  if (!priceOk(val)) { inp.value = old; return toast("Цена — число, например 750 или 350 / 800"); }
  const show = p => { it.price = p; const e = view.querySelector(`.med-p[data-row="${it.row}"][aria-label="${CSS.escape("Цена: " + it.name)}"]`); if (e) e.value = p; };
  const put = (p, prev) => {
    show(p);
    mEdSend(async () => {
      const r = kit ? await api("admin_kitchen_save", { op: "update_item", sheet: sc.sheet, row: it.row, was: it.name, price: p })
        : await api("admin_barmenu_save", { op: "set_price", row: it.row, was: it.name, price: p });
      rdPut(kit ? "admin_kitchen" : "admin_barmenu", {}, r);
      S.rcpPos = null;  // карточка, открытая из меню, показывала прежнюю цену
    }, () => show(prev));
  };
  put(val, old);
  const text = `${it.name}: ${priceText(val)}`;
  if (priceOk(old)) toastUndo(text, () => put(old, val)); else toast(text);
}
ACT.mEye = ds => {
  const { kind, key, n } = ds, H = () => S.amData.hidden[kind];
  const paint = hide => { if (hide) H()[key] = 1; else delete H()[key]; if ($("#mEdList")) drawMenuEdList(); };
  const put = hide => {
    paint(hide);
    mEdSend(async () => { await api("admin_menu_hide", { kind, key, hide }); rdDrop("admin_menu"); }, () => paint(!hide));
  };
  const hide = !H()[key];
  put(hide);
  toastUndo(hide ? `Спрятано из меню: ${n}` : `Снова в меню: ${n}`, () => put(!hide));
};
/** Первое число в строке: «58 кл на 100гр.» → 58, «139 гр» → 139. */
function firstNum(v) {
  const m = /(\d+(?:[.,]\d+)?)/.exec(String(v || ""));
  return m ? parseFloat(m[1].replace(",", ".")) : null;
}
/** Калорийность порции: из КБЖУ (лист «КБЖУ»), иначе из меню кухни. В меню обычно уже на порцию;
 *  если написано «на 100 гр» — пересчитываем на выход. */
function kcalTotal(i) {
  if (i.kbju) return `${Math.round(i.kbju.kcal)} ккал`;
  const v = firstNum(i.calories), w = firstNum(i.weight);
  if (v === null) return i.calories ? h(i.calories) : "";
  if (/100/.test(String(i.calories).replace(/^\s*\d+/, ""))) return w ? `${Math.round(v * w / 100)} ккал` : `${Math.round(v)} ккал/100 г`;
  return `${Math.round(v)} ккал`;
}
const g1 = v => v === null || v === undefined ? "—" : String(Math.round(v * 10) / 10).replace(".", ",");
function kcal(v) { return kcalTotal({ calories: v }); }
function menuItems() {
  const m = S.menu, q = norm(S.menuQ || "");
  return (S.menuMode === "kitchen" ? m.kitchen.items : m.bar)
    .filter(i => !(i.glossary && glossOn()) && (!q || norm(i.name + " " + (i.name_en || "") + " " + i.composition + " " + (i.sauce || "")).includes(q)) && ![...S.alFilter].some(c => i.allergens.includes(c)));
}
/** Включён фильтр «без…»: непроверенные позиции — отдельным списком, а не вперемешку с проверенными. → [проверенные, непроверенные] */
const alSplit = items => alOn() && S.alFilter.size ? [items.filter(i => i.checked), items.filter(i => !i.checked)] : [items, []];
const AL_NONE = '<div class="muted small" style="margin:8px 6px">Среди проверенных позиций ничего не нашлось.</div>';
const alUnsure = () => `<div class="muted small" style="margin:0 6px 10px">${S.me.is_guest ? "Состав этих позиций ещё не проверен. Если есть аллергия, уточни у бара." : "Отмеченных аллергенов здесь не видно, но состав никто не проверял. Уточни, прежде чем советовать гостю с аллергией."}</div>`;
function alTags(i) {
  const m = S.menu;
  const tags = i.allergens.map(a => `<span class="tag bad">${h(m.titles[a])}</span>`).concat((i.allergens_other || []).map(a => `<span class="tag">${h(a)}</span>`));
  return tags.length ? `<div class="tags">${tags.join(" ")}${i.checked ? "" : ' <span class="muted small">не проверено</span>'}</div>` : "";
}
/** Рецепты, которых гости в меню не видят: сезонные, снятые, ещё без цены. Только бармену и тем, кто правит меню. */
const OUT = "Не в меню";
function menuOutList() {
  const map = split() && S.tk && S.me.can_bar && S.menuMode !== "kitchen" ? tkMenuMap() : null;
  return map ? S.tk.recipes.filter(r => { const x = map.get(r.id); return !isPrepCard(r) && !(x && x.on); }) : null;
}
function drawMenuOut() {
  const box = $("#menuOut"), all = box && menuOutList();
  if (!box) return;
  const q = (S.menuQ || "").trim(), list = !all || (!S.mEd && S.alFilter.size) ? [] : all.filter(r => tkHit(r, q)), add = !!S.tkAdm && !q && !!all;
  if (!list.length && !(add && !menuEd())) { box.innerHTML = ""; return; }
  const open = mFoldOpen(OUT), nAdd = menuEd() && !q ? tkAddable(tkMenuMap()).length : 0;
  box.innerHTML = `<section class="nl-msec fold">${mFoldHead(OUT, list.length, open)}${open ? `<div class="muted small" style="margin:0 6px 10px">Сезонные, снятые и новые рецепты. Гости и официанты этот блок не видят.</div>
    ${nAdd ? `<button class="btn ghost cf-btn" style="margin:0 0 10px" data-act="t2mOpen">Поставить цены и добавить в меню · ${nAdd}</button>` : ""}
    ${list.length ? tkCells(list, () => "") : ""}${add ? '<button class="btn ghost cf-btn" style="margin:0 0 12px" data-act="drinkNew">＋ Рецепт не для меню</button>' : ""}` : ""}</section>`;
  const none = $("#menuList");
  if (q && list.length && none && !menuItems().length) none.innerHTML = '<div class="muted small" style="margin:8px 6px">В меню такого нет, но есть рецепт:</div>';
}
/** Рецепты для блока «Не в меню» приходят отдельно — само меню их не ждёт. */
async function menuOutLoad() {
  if (!split() || !S.me.can_bar || S.menuMode === "kitchen") return;
  const nav = S.nav;
  try { await loadTK(); await loadTkMenu(); } catch (e) { return; }  // нет доступа к рецептам — блока просто нет
  if (nav === S.nav) drawMenuOut();
}
/** Меню по разделам, разделы свёрнуты: нажал на раздел — открылся. При поиске и фильтре открыты все, где что-то нашлось. */
function drawMenu() {
  if (newLook() && $("#nlMenu")) return nlDrawMenu();
  drawMenuList();
  drawMenuOut();
}
function drawMenuList() {
  const all = menuItems(), box = $("#menuList"), kitchen = S.menuMode === "kitchen", m = S.menu;
  const [items, unsure] = alSplit(all);
  if (!all.length) { box.innerHTML = `<div class="card">${empty("🔍", "Ничего не подходит")}</div>`; return; }
  const groups = {};
  items.forEach(i => (groups[i.section || "Меню"] = groups[i.section || "Меню"] || []).push(i));
  let order = Object.entries(groups).sort((x, y) => (/соус/i.test(x[0]) ? 1 : 0) - (/соус/i.test(y[0]) ? 1 : 0));
  const meta = {};
  if (!kitchen && m.bar_sections) {  // порядок и пояснения разделов — как в таблице меню
    const idx = Object.fromEntries(m.bar_sections.map((x, n) => [x.name, n]));
    m.bar_sections.forEach(x => (meta[x.name] = x));
    order = order.sort((x, y) => (idx[x[0]] ?? 99) - (idx[y[0]] ?? 99));
  }
  const searching = !!(S.menuQ || "").trim() || S.alFilter.size > 0;
  S.menuOpen = S.menuOpen || new Set();
  box.innerHTML = order.map(([g, list]) => {
    const key = S.menuMode + "|" + g, open = searching || S.menuOpen.has(key), x = meta[g] || {};
    const sub = [x.note, x.volume ? `цена за ${x.volume.replace(/(\d)\s*мл/, "$1 мл")}` : ""].filter(Boolean).join(" · ");
    const anyPhoto = list.some(i => i.photo);
    return `<div class="card acc ${open ? "open" : ""}"><button class="acc-h" data-act="menuSec" data-k="${h(key)}">
        <span class="grow"><b>${h(g)}</b>${sub ? `<span class="muted small"> · ${h(sub)}</span>` : ""}</span><span class="muted small num">${list.length}</span><span class="acc-c"></span></button>
      ${open ? `<div class="acc-b">${list.map(i => menuRow(i, kitchen, anyPhoto)).join("")}</div>` : ""}</div>`;
  }).join("") + (unsure.length ? `${items.length ? "" : AL_NONE}<div class="card"><h2>Не проверено · ${unsure.length}</h2>${alUnsure()}${unsure.map(i => menuRow(i, kitchen, unsure.some(x => x.photo))).join("")}</div>` : "");
}
/** Нажатие на строку меню → карточка; bar отличает позицию бара от блюда кухни с тем же «раздел|название». */
const dishAttr = (i, kitchen) => `data-act="dish" data-k="${h(i.section + "|" + i.name)}"${kitchen ? "" : ' data-bar="1"'}`;
function menuRow(i, kitchen, anyPhoto) {
  const price = i.price ? money(i.price) : i.price_text ? h(i.price_text) + " ₽" : "";
  const info = kitchen ? [h(i.weight || ""), kcalTotal(i), i.kbju ? `Б ${g1(i.kbju.p)} · Ж ${g1(i.kbju.f)} · У ${g1(i.kbju.c)}` : ""]
    : [i.volume ? h(i.volume.replace(/(\d)\s*мл/, "$1 мл")) : "", i.name_en && i.name_en !== i.name ? h(i.name_en) : ""];
  const line = info.filter(Boolean).join(" · ");
  const tap = kitchen || cards() || !!i.photo;  // на скрипте позиция бара открывается, только если у неё есть фото
  return `<div class="dish ${tap ? "tap" : ""}" ${tap ? dishAttr(i, kitchen) + (cards() && !kitchen ? ' role="button" tabindex="0"' : "") : ""}>${i.photo ? `<img src="${h(photoSrc(i.photo, 240))}" alt="" width="76" height="76" decoding="async">` : (anyPhoto ? `<div class="nophoto">${kitchen ? "🍽" : "🍸"}</div>` : "")}
      <div class="grow"><div class="row between" style="align-items:flex-start"><div class="t">${h(i.name)} ${i.new ? '<span class="tag ok">NEW</span>' : ""}</div>
      ${price ? `<b class="num" style="white-space:nowrap">${price}</b>` : ""}</div>
      ${line ? `<div class="muted small">${line}</div>` : ""}
      ${i.composition ? `<div class="s ${tap ? "clamp" : ""}">${h(i.composition)}</div>` : ""}
      ${alTags(i)}
      ${venue() && !cards() && i.tk_id && S.me.can_bar ? `<button class="btn ghost sm" style="margin-top:6px" data-act="menuTk" data-id="${h(i.tk_id)}">Техкарта</button>` : ""}
    </div></div>`;
}
/**
 * Меню в новом виде (как в прототипе): поиск с кнопкой «Аллергены», разделы чипами для перехода,
 * все разделы открыты списком с заголовком; у позиции — название, цена, объём, состав, аллергены.
 */
const NL_SEARCH = '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>';
function nlMenuScreen(top) {
  const m = S.menu, n = S.alFilter.size;
  view.innerHTML = top + `<div class="nl-stick" id="nlMenu">
    <div class="nl-srow"><label class="nl-search"><svg class="nl-ic" viewBox="0 0 24 24" aria-hidden="true">${NL_SEARCH}</svg>
      <input id="mq" type="search" placeholder="Название или состав" value="${h(S.menuQ || "")}" autocomplete="off"></label>
      <button class="nl-fbtn ${S.alOpen || n ? "on" : ""}" data-act="nlAlOpen" aria-expanded="${!!S.alOpen}">${nlSvg("wheat")}Аллергены${n ? `<span class="nl-badge">${n}</span>` : ""}</button></div>
    <div id="nlAl"></div><div class="nl-chips" id="nlNav"></div></div><div id="menuList"></div><div id="menuOut"></div>`;
  $("#mq").addEventListener("input", e => { S.menuQ = e.target.value; nlDrawMenu(); });
  nlDrawMenu();
}
function nlMenuGroups(items) {
  const m = S.menu, kitchen = S.menuMode === "kitchen", groups = {};
  items.forEach(i => (groups[i.section || "Меню"] = groups[i.section || "Меню"] || []).push(i));
  let order = Object.entries(groups).sort((x, y) => (/соус/i.test(x[0]) ? 1 : 0) - (/соус/i.test(y[0]) ? 1 : 0));
  const meta = {};
  if (!kitchen && m.bar_sections) {
    const idx = Object.fromEntries(m.bar_sections.map((x, n) => [x.name, n]));
    m.bar_sections.forEach(x => (meta[x.name] = x));
    order = order.sort((x, y) => (idx[x[0]] ?? 99) - (idx[y[0]] ?? 99));
  }
  return [order, meta];
}
function nlDrawMenu() { nlDrawMenuList(); drawMenuOut(); }
function nlDrawMenuList() {
  const m = S.menu, kitchen = S.menuMode === "kitchen", found = menuItems(), n = S.alFilter.size, [items, unsure] = alSplit(found);
  const al = $("#nlAl");
  al.innerHTML = S.alOpen ? `<div class="nl-alpanel"><div class="small muted" style="margin:0 2px 6px">Скрыть позиции, где есть:</div><div class="nl-wrap">${Object.keys(m.titles).map(c =>
      `<button class="chip ${S.alFilter.has(c) ? "on" : ""}" data-act="menuAl" data-c="${c}">${h(m.titles[c])}</button>`).join("")}</div></div>`
    : n ? `<div class="nl-chips">${[...S.alFilter].map(c => `<button class="chip on" data-act="menuAl" data-c="${c}">без: ${h(m.titles[c])} ✕</button>`).join("")}</div>` : "";
  const fb = view.querySelector(".nl-fbtn");
  if (fb) { fb.classList.toggle("on", !!(S.alOpen || n)); fb.innerHTML = `${nlSvg("wheat")}Аллергены${n ? `<span class="nl-badge">${n}</span>` : ""}`; }
  const box = $("#menuList"), nav = $("#nlNav");
  if (!found.length && split() && !kitchen && !m.bar.length) {
    nav.innerHTML = "";
    box.innerHTML = `<div class="card nl-start">${empty("🍸", "<b>Меню пока пустое</b>")}<div class="muted">${menuEd() ? "Начни с раздела: коктейли, милкшейки, кофе. Потом добавь в него напитки с ценой и рецептом." : "Напитки появятся здесь, как только их добавят."}</div>
      ${menuEd() ? '<button class="btn cf-btn" data-act="mEdit">Заполнить меню</button>' : ""}</div>`;
    return;
  }
  if (!found.length) {
    nav.innerHTML = "";
    box.innerHTML = `${nlNote("search", "Ничего не нашлось", n ? "Попробуй убрать часть фильтров" : "Проверь, как написано название")}
      <button class="btn ghost" style="width:100%;margin-top:4px" data-act="nlMenuReset">Сбросить поиск и фильтры</button>`;
    return;
  }
  const [order, meta] = nlMenuGroups(items);
  nav.innerHTML = order.map(([g, list], k) => `<button class="chip" data-act="nlSec" data-i="${k}">${h(g)} <small>${list.length}</small></button>`).join("")
    + (unsure.length ? `<button class="chip" data-act="nlSec" data-i="u">Не проверено <small>${unsure.length}</small></button>` : "");
  box.innerHTML = order.map(([g, list], k) => {
    const x = meta[g] || {}, anyPhoto = list.some(i => i.photo);
    const sub = [x.note, x.volume ? `цена за ${x.volume.replace(/(\d)\s*мл/, "$1 мл")}` : ""].filter(Boolean).join(" · ");
    const rows = () => `<div class="nl-list">${list.map(i => nlDish(i, kitchen, anyPhoto)).join("")}</div>`;
    if (cards()) {
      const open = order.length === 1 || mFoldOpen(g);
      return `<section class="nl-msec fold" id="nlsec${k}">${mFoldHead(g, list.length, open, sub)}${open ? rows() : ""}</section>`;
    }
    return `<section class="nl-msec" id="nlsec${k}"><div class="nl-msec-h"><h2>${h(g)}</h2>${sub ? `<span>${h(sub)}</span>` : ""}</div>
      ${rows()}</section>`;
  }).join("") + (unsure.length ? `${items.length ? "" : AL_NONE}<section class="nl-msec al-unsure" id="nlsecu"><div class="nl-msec-h"><h2>Не проверено</h2></div>${alUnsure()}
      <div class="nl-list">${unsure.map(i => nlDish(i, kitchen, unsure.some(x => x.photo))).join("")}</div></section>` : "");
  mFoldTop();
}
/** Разделы меню свёрнуты, нажатие на заголовок открывает; при поиске и фильтре открыты все найденные. Открытые помним, пока открыто приложение. */
const mFoldKey = g => S.menuMode + "|" + g;
const mFoldOpen = g => !!(S.menuQ || "").trim() || (!S.mEd && S.alFilter.size > 0) || !!(S.menuOpen && S.menuOpen.has(mFoldKey(g)));
const mFoldHead = (g, n, open, sub) => `<h2 class="mfold ${open ? "open" : ""}"><button data-act="menuSec" data-k="${h(mFoldKey(g))}" aria-expanded="${open}"><b>${h(g)}</b>${sub ? `<span>${h(sub)}</span>` : ""}<small class="num">${n}</small><i class="acc-c" aria-hidden="true"></i></button></h2>`;
/** Заголовок открытого раздела держится под поиском — свернуть можно с любого места списка. */
function mFoldTop() { const st = $("#nlMenu"); view.style.setProperty("--mfold", (st ? st.offsetHeight : 0) + "px"); }
function nlDish(i, kitchen, anyPhoto) {
  const m = S.menu, price = i.price ? money(i.price) : i.price_text ? h(i.price_text) + " ₽" : "";
  const info = kitchen ? [h(i.weight || ""), kcalTotal(i)] : [i.volume ? h(i.volume.replace(/(\d)\s*мл/, "$1 мл")) : "", i.name_en && i.name_en !== i.name ? h(i.name_en) : ""];
  const line = info.filter(Boolean).join(" · ");
  const als = i.allergens.map(a => `<span class="nl-al">${h(m.titles[a])}</span>`).concat((i.allergens_other || []).map(a => `<span class="nl-al q">${h(a)}</span>`));
  const whole = kitchen || cards();  // вся строка — кнопка
  const tap = whole || !!i.photo, tag = whole ? "button" : "div";  // на скрипте у бара внутри строки своя ссылка «Техкарта» — не button
  return `<${tag} class="nl-dish ${tap ? "tap" : ""}" ${tap ? dishAttr(i, kitchen) + (whole ? "" : ' role="button" tabindex="0"') : ""}>
    ${i.photo ? `<img src="${h(photoSrc(i.photo, 240))}" alt="" width="72" height="72" decoding="async">` : anyPhoto ? `<span class="nl-thumb">${nlSvg(kitchen ? "menu" : "cocktail")}</span>` : ""}
    <span class="nl-dtx"><span class="nl-nm"><b>${h(i.name)}${i.new ? '<span class="nl-new">new</span>' : ""}</b>${price ? `<span class="num">${price}</span>` : ""}</span>
      ${line ? `<span class="nl-meta">${line}</span>` : ""}${i.composition ? `<span class="nl-cmp">${h(i.composition)}</span>` : ""}
      ${als.length ? `<span class="nl-als">${als.join("")}${i.checked ? "" : '<span class="nl-al q">не проверено</span>'}</span>` : ""}
      ${venue() && !cards() && i.tk_id && S.me.can_bar && !kitchen ? `<span class="link nl-tkl" data-act="menuTk" data-id="${h(i.tk_id)}">Техкарта ›</span>` : ""}</span></${tag}>`;
}
ACT.nlAlOpen = () => { S.alOpen = !S.alOpen; haptic(); nlDrawMenu(); };
ACT.nlMenuReset = () => { S.menuQ = ""; S.alFilter.clear(); const q = $("#mq"); if (q) q.value = ""; nlDrawMenu(); };
ACT.nlSec = ds => {
  let el = $("#nlsec" + ds.i);
  const st = $("#nlMenu"), fold = el && el.querySelector(".mfold:not(.open) button");
  if (!el) return;
  if (fold) { (S.menuOpen = S.menuOpen || new Set()).add(fold.dataset.k); nlDrawMenu(); el = $("#nlsec" + ds.i); }
  const y = el.getBoundingClientRect().top + window.scrollY - (st ? st.offsetHeight : 0) - 8;
  window.scrollTo({ top: y, behavior: "smooth" });
};
ACT.menuSec = ds => {
  S.menuOpen = S.menuOpen || new Set();
  if (S.menuOpen.has(ds.k)) S.menuOpen.delete(ds.k); else S.menuOpen.add(ds.k);
  haptic();
  if (!cards() || !view.querySelector(".mfold")) return drawMenu();
  const find = () => [...view.querySelectorAll(".mfold button")].find(b => b.dataset.k === ds.k);
  if (S.mEd) drawMenuEdList(); else drawMenu();
  const b = find();
  if (!b) return;
  b.focus({ preventScroll: true });
  // свернули из середины длинного списка — остаёмся у этого раздела, а не улетаем вниз
  const st = $("#nlMenu"), y = b.closest("section").getBoundingClientRect().top - (st ? st.offsetHeight : 0);
  if (y < 0) window.scrollTo(0, Math.max(0, window.scrollY + y - 8));
};
/** Бармену: из меню — в карточку рецепта на экране техкарт. */
ACT.menuTk = async ds => {
  try { await loadTK(); } catch (e) { return toast(e.message); }
  push(() => renderRecipe(ds.id));
};
ACT.menuMode = ds => { S.menuMode = ds.m; renderMenu(); };
ACT.menuAl = (ds, el) => { S.alFilter.has(ds.c) ? S.alFilter.delete(ds.c) : S.alFilter.add(ds.c); if (!newLook()) el.classList.toggle("on"); drawMenu(); };
ACT.dish = async ds => {
  // единая карточка: бармену позиция с техкартой открывается рецептом, гостю и официанту — как раньше
  const i = ds.bar && cards() && venue() && S.me.can_bar && S.menu && S.menu.bar.find(x => x.section + "|" + x.name === ds.k);
  if (i && i.tk_id) {
    const nav = S.nav, pos = { id: i.tk_id, name: i.name, section: i.section, price: itemPrice(i), photo: i.photo };
    try { await loadTK(); await loadTkMenu(); } catch (e) { return toast(e.message); }
    if (nav !== S.nav) return;  // пока грузили, ушли на другой экран или уже открыли
    if (byId(pos.id)) { S.rcpPos = pos; return push(() => renderRecipe(pos.id)); }
  }
  push(() => renderDish(ds.k, !!ds.bar));
};
view.addEventListener("keydown", e => {  // строка меню прежнего вида — не button: открываем с клавиатуры
  if ((e.key === "Enter" || e.key === " ") && cards() && e.target.matches('.dish[role="button"]')) { e.preventDefault(); e.target.click(); }
});
/** Карточка блюда кухни или (bar) позиции бара с фото. */
function renderDish(k, bar) {
  const i = (bar ? S.menu.bar : S.menu.kitchen.items).find(x => x.section + "|" + x.name === k);
  if (!i) { view.innerHTML = empty("😕", bar ? "Позиция пропала из меню" : "Блюдо пропало из меню"); return; }
  setHead(i.name, i.section);
  const price = i.price ? money(i.price) : bar && i.price_text ? i.price_text + " ₽" : "";
  const sec = bar ? (S.menu.bar_sections || []).find(x => x.name === i.section) : null;
  const volume = bar ? (i.volume || (sec && sec.volume) || "").replace(/(\d)\s*мл/, "$1 мл") : "";
  const descr = bar ? (i.name_en && i.name_en !== i.name ? i.name_en : "") : i.description;
  const text = x => bar ? h(x) : linkify(x, i.name);  // словарик есть только у кухни
  const composition = bar && !i.composition && !i.composition_en ? "" : `<div class="card"><h2>Состав</h2><div>${i.composition ? text(i.composition) : "—"}</div>
        ${i.composition_en ? `<div class="muted small" style="margin-top:6px">${h(i.composition_en)}</div>` : ""}
        ${i.sauce ? `<h2 style="margin-top:12px">Соус</h2><div>${text(i.sauce)}</div>` : ""}</div>`;
  const row = (t, v) => v ? `<div class="stat"><span>${t}</span><span class="right">${h(v)}</span></div>` : "";
  if (newLook() && !wide()) {
    const outW = i.weight || (i.kbju && i.kbju.g ? i.kbju.g + " г" : ""), kc = i.calories || i.kbju ? kcalTotal(i) : "";
    const fact = (t, v) => v ? `<div><small>${t}</small><b class="num">${h(v)}</b></div>` : "";
    const facts = fact("Цена", price) + fact(bar ? "Объём" : "Выход", bar ? volume : outW) + fact("Ккал", kc) + fact("Время", i.time);
    const via = Object.keys(i.allergens_via || {}).length ? '<p class="muted small" style="margin:6px 0 0">' + Object.entries(i.allergens_via).map(([c, n]) => h(S.menu.titles[c]) + ' — из «' + h(n.join('», «')) + '»').join('; ') + '</p>' : "";
    const als = (i.allergens || []).length || (i.allergens_other || []).length, unsure = alOn() && !i.checked;
    view.innerHTML = `${i.photo ? `<img class="hero-photo" src="${h(photoSrc(i.photo, 1000))}" alt="${h(i.name)}">` : ""}
      ${descr ? `<div class="nl-ddesc">${h(descr)}</div>` : ""}
      ${facts ? `<div class="nl-facts">${facts}</div>` : ""}
      ${als ? `<div class="nl-warn"><div class="h">${nlSvg("alert")}Содержит</div>${alTags(i)}${via}</div>`
        : unsure ? `<div class="nl-okbox al-q">${nlSvg("alert")}<b>Аллергены не проверены</b></div>` : bar && !i.checked ? "" : `<div class="nl-okbox">${nlSvg("check")}<b>Аллергенов из списка нет</b>${i.checked ? "" : '<span class="muted small"> · не проверено</span>'}</div>`}
      ${alEditBtn(k, bar)}${composition}
      ${(i.details || []).length ? `<div class="card">${i.details.map(x => `<h2 style="margin-top:8px">${h(x.label)}</h2><div>${h(x.value)}</div>`).join("")}</div>` : ""}
      ${i.kbju ? `<div class="card"><div class="stat"><span>Белки · жиры · углеводы</span><span class="right num">${g1(i.kbju.p)} · ${g1(i.kbju.f)} · ${g1(i.kbju.c)} г</span></div></div>` : ""}
      ${i.allergens_text ? `<div class="card">${row("Аллергены / диета", i.allergens_text)}</div>` : ""}
      ${i.notes && i.notes.length ? `<div class="card"><h2>Пояснения</h2>${i.notes.map(n => `<p class="small" style="margin:0 0 8px">${h(n)}</p>`).join("")}</div>` : ""}
      ${venue() && i.tk_id && S.me.can_bar ? `<button class="btn" data-act="menuTk" data-id="${h(i.tk_id)}">${nlSvg("card")} Открыть тех. карту</button>` : ""}`;
    return;
  }
  view.innerHTML = `${i.photo ? `<img class="hero-photo" src="${h(photoSrc(i.photo, 1000))}" alt="${h(i.name)}">` : ""}
    <div class="card"><div class="row between" style="align-items:flex-start"><h3>${h(i.name)}</h3>${price ? `<b class="num" style="font-size:18px">${h(price)}</b>` : ""}</div>
      ${descr ? `<div style="margin-top:6px">${h(descr)}</div>` : ""}${volume ? `<div class="muted small" style="margin-top:4px">${h(volume)}</div>` : ""}
      ${venue() && i.tk_id && S.me.can_bar ? `<button class="btn ghost sm" style="margin-top:8px" data-act="menuTk" data-id="${h(i.tk_id)}">Техкарта</button>` : ""}
      ${alTags(i)}${Object.keys(i.allergens_via || {}).length ? '<div class="muted small" style="margin-top:4px">' + Object.entries(i.allergens_via).map(([c, n]) => h(S.menu.titles[c]) + ' — из «' + h(n.join('», «')) + '»').join('; ') + '</div>' : ''}
      ${alOn() && !(i.allergens || []).length && !(i.allergens_other || []).length ? `<div class="muted small" style="margin-top:6px">${i.checked ? "Аллергенов из списка нет" : "Аллергены не проверены"}</div>` : ""}${alEditBtn(k, bar)}</div>
    ${composition}
    ${(i.details || []).length ? `<div class="card">${i.details.map(x => `<h2 style="margin-top:8px">${h(x.label)}</h2><div>${h(x.value)}</div>`).join("")}</div>` : ""}
    ${bar ? "" : `<div class="card">${row("Выход", i.weight || (i.kbju && i.kbju.g ? i.kbju.g + " г" : ""))}${i.calories || i.kbju ? `<div class="stat"><span>Калорийность, порция</span><span class="right">${kcalTotal(i)}</span></div>` : ""}
      ${i.kbju ? `<div class="stat"><span>Белки · жиры · углеводы</span><span class="right num">${g1(i.kbju.p)} · ${g1(i.kbju.f)} · ${g1(i.kbju.c)} г</span></div>` : ""}${row("Время приготовления", i.time)}${row("Аллергены / диета", i.allergens_text)}</div>`}
    ${i.notes && i.notes.length ? `<div class="card"><h2>Пояснения</h2>${i.notes.map(n => `<p class="small" style="margin:0 0 8px">${h(n)}</p>`).join("")}</div>` : ""}`;
}

// ================= ЕЩЁ =================
function renderMore() {
  setHead("Ещё");
  if (meOn()) headMe();
  // плитки: значок, название, короткая подпись; группы — подписью сверху
  const nlm = newLook() && !wide();  // новый вид на телефоне: сгруппированные списки вместо плиток
  const tile = (s, icon, t, sub) => nlm
    ? `<button class="nl-cell" data-act="open" data-s="${s}"><span class="nl-sq">${nlSvg(NL_EMO[icon] || "info")}</span><span class="nl-tx"><b>${t}</b><small>${sub}</small></span><span class="nl-chev">${nlSvg("right")}</span></button>`
    : `<button class="mtile" data-act="open" data-s="${s}"><span class="mtile-ic" aria-hidden="true">${icon}</span><b>${t}</b><small>${sub}</small></button>`;
  const group = (title, tiles) => { tiles = tiles.filter(Boolean); return tiles.length ? (nlm ? `<div class="nl-sect2">${title}</div><div class="nl-list">${tiles.join("")}</div>` : `<div class="mgroup">${title}</div><div class="mtiles">${tiles.join("")}</div>`) : ""; };
  let html = "";
  if (S.me.can_bar) html += group("Бар", [
    mod("tk") && (split() ? tile("tk", "🧪", "Заготовки", "премиксы, сиропы, что сделать") : tile("tk", "🍸", "Тех. карты", "поиск, ПФ, батч")),
    mod("stock") && (venue() ? tile("stock", "📦", "Сток", cards() ? "бутылки и остатки" : "остатки, заказ") : tile("stock", "🧪", "Заготовки", "что сделать по стоку")),
    mod("guestshift") && (evOn() ? tile("guest", "🎪", "Расчёт на мероприятие", "что приготовить и купить") : tile("guest", "🎪", "Гостевая смена", "заказ и Excel"))]);
  if (S.me.is_manager && !S.me.is_owner) html += group("Управление", [  // делегированная правка: только то, что владелец разрешил роли
    venue() && canEd("edit_menu") && mod("menu") && tile("mgMenu", "🍽", "Меню", "позиции бара и кухни"),
    venue() && canEd("edit_tk") && mod("tk") && !split() && tile("mgTk", "📋", "Техкарты", "рецепты и заготовки"),
    venue() && canEd("edit_stock") && mod("stock") && tile("mgStock", "📦", "Сток", "список и заказ"),
    venue() && canEd("edit_sched") && mod("schedule") && tile("mgSched", "🗓", "График", "править смены"),
    canEd("edit_staff") && tile("mgStaff", "👥", "Сотрудники", feat().login ? "доступ, роли, приглашения" : "доступ и роли"),
    canFlow() && tile("inbox", "📥", tasksOn() ? "Задачи на смену" : "Входящие", "раздать и проверить"),
    canFlow() && tile("flowEd", "🧭", "Шаги смены", "приход, открытие, закрытие")]);  // у владельца оба — в «Админе»
  html += group("Моё", [
    S.me.can_hours && mod("hours") && !(payOn() && S.me.tips_name) && tile("myhours", "🕒", "Мои часы", "смены по дням"),
    S.me.can_waiter && mod("waiters") && tile("waiter", "💵", "Смены и чаевые", "деньги за месяц"),
    !S.me.is_owner && S.me.perms && S.me.perms.tips_all && mod("tips") && tile("teamTips", "🫙", "Чаевые команды", "кто сколько за неделю"),
    S.me.can_quiz && mod("quiz") && !quizBeta() && tile("quiz", "🎓", "Тесты", "меню, аллергены, стандарты"),
    !meOn() && tile("profile", "🙋", "Профиль", h(S.me.role || "роль не назначена"))]);
  html += group("Общее", [
    mod("checkin") && tile("bar", "🍻", h(cfg().checkin_title), "кто сейчас в баре"),
    mod("menu") && !alOn() && tile("allergens", "🥜", "Аллергены", "фильтр «без…»"),
    S.me.is_owner && tile("admin", "🔐", "Админ", "люди, зарплаты"),
    !meOn() && (S.me.can_web || WEB) && tile("web", "💻", "Компьютер", WEB ? "вы вошли здесь · выйти" : "открыть в браузере"),
    devItems().length && tile("dev", "🚧", "В разработке", devItems().map(d => d.title).join(", "))]);
  html += `${meOn() ? "" : themeCard()}
    <div class="muted small" style="text-align:center;margin-top:14px">Данные из Google Таблиц обновляются раз в 10 минут<br>версия ${APP_VER}</div>`;
  view.innerHTML = html;
}
/** Тема и цвет: в новом виде — в «Профиле», в прежнем — внизу «Ещё». */
const themeCard = () => `<div class="card" id="themeCard" style="margin-top:14px"><h2>Тема</h2><div class="seg theme">${[["auto", WEB ? "Как в системе" : "Как в Telegram"], ["light", "Светлая"], ["dark", "Тёмная"]]
      .map(([k, t]) => `<button data-act="theme" data-t="${k}" class="${THEME === k ? "on" : ""}">${t}</button>`).join("")}</div>
      ${newLook() ? `<div class="muted small" style="margin:10px 0 4px">Цвет в светлой теме</div><div class="seg theme">${[["calm", "Спокойный"], ["bright", "Яркий"]]
        .map(([k, t]) => `<button data-act="tone" data-t="${k}" class="${NL_TONE === k ? "on" : ""}">${t}</button>`).join("")}</div>` : ""}</div>`;
const themeDraw = () => { const b = $("#themeCard"); if (b) b.outerHTML = themeCard(); };  // только карточка: почта и уведомления рядом не перезагружаются
ACT.tone = ds => {
  NL_TONE = ds.t;
  try { localStorage.setItem("bar:tone", NL_TONE); } catch (e) {}
  nlApply(); themeDraw();
};
ACT.theme = ds => {
  THEME = ds.t;
  try { localStorage.setItem("bar:theme", THEME); } catch (e) {}
  applyTheme(THEME, true);
  themeDraw();
};
ACT.open = ds => push({ orders: renderOrders, waiter: () => renderWaiterMonth(0), myhours: renderMyHours, bar: renderBar, tk: renderTK, stock: renderStock, allergens: renderAllergens, guest: renderGuest, quiz: renderQuiz, dev: renderDev, schedfill: renderAdminSchedfill, admin: renderAdmin, profile: renderProfile, web: renderWeb, teamTips: () => { S.money.week = 0; return renderWeekDetail(); },
  inbox: renderInbox, flowEd: renderFlowEd,
  mgMenu: renderAdminMenu, mgTk: renderAdminTk, mgStock: renderStock, mgSched: renderSchedEd, mgStaff: () => renderAdminList("users") }[ds.s]);

// ---------- в разработке: то, что пока пробует только владелец ----------
const quizBeta = () => S.me.quiz_beta !== false;
function devItems() {
  return [
    S.me.can_quiz && mod("quiz") && quizBeta() && { s: "quiz", icon: "🎓", title: "Тесты", sub: "меню, аллергены, стандарты" },
    S.me.is_owner && mod("orders") && { s: "orders", icon: "🧾", title: "Заказ", sub: "поставщикам" },
    S.me.is_owner && mod("wishes") && S.me.schedfill_beta !== false && { s: "schedfill", icon: "🗓", title: "Автозаполнение графика", sub: "пожелания и расстановка" },
  ].filter(Boolean);
}
function renderDev() {
  setHead("В разработке", "видно только тебе");
  const items = devItems();
  view.innerHTML = `<div class="muted small" style="margin:0 4px 10px">Пробуем сами, прежде чем открыть команде. Когда раздел готов — он переезжает на своё место в «Ещё».</div>
    ${items.length ? `<div class="mtiles">${items.map(d => `<button class="mtile" data-act="open" data-s="${d.s}"><span class="mtile-ic" aria-hidden="true">${d.icon}</span><b>${h(d.title)}</b><small>${h(d.sub)}</small></button>`).join("")}</div>`
      : `<div class="card">${empty("🚧", "Сейчас ничего не в работе")}</div>`}`;
}

// ---------- официант: месяц, день ----------
/** Карточка на главной: сколько заработал за месяц — ставка за часы и свои чаевые. */
function waiterCard(m) {
  const sum = m.base + m.tips, bp = sum ? Math.round(m.base / sum * 100) : 100;
  if (!m.linked) return `<div class="card muted small">Владелец ещё не связал тебя с графиком — часы посчитать не из чего.</div>`;
  return `<div class="card tapcard" data-act="wMonth"><div class="row between small muted"><span>${h(MONTHS[m.month - 1])} · заработано</span>
      ${m.prev_title ? `<span class="link" data-act="wPrev">${h(m.prev_title)} ›</span>` : ""}</div>
    <div class="big num" style="margin:2px 0 8px">${money(sum)}</div>
    <div class="mbar"><i style="width:${bp}%;background:var(--c-base)"></i><i style="width:${100 - bp}%;background:var(--c-tips)"></i></div>
    <div class="legend2 small muted"><span><span class="dot" style="background:var(--c-base)"></span>ставка ${money(m.base)} <span class="muted">(${hrs(m.hours)} ч × ${money(m.rate)})</span></span>
      <span><span class="dot" style="background:var(--c-tips)"></span>чаевые ${money(m.tips)}</span></div>
    <div class="kpis"><div><small>Часы</small><b class="num">${hrs(m.hours)}</b></div><div><small>Смен</small><b class="num">${m.shifts}</b></div>
      <div><small>Ещё смен</small><b class="num">${m.left}</b></div></div></div>`;
}
ACT.wMonth = () => push(() => renderWaiterMonth(0));
ACT.wPrev = (ds, el, e) => { if (e) e.stopPropagation(); push(() => renderWaiterMonth(-1)); };
ACT.wDay = ds => push(() => renderWaiterDay(ds.d || null));

function renderWaiterMonth(off) {
  S.wOff = off;
  setHead("Мои смены и чаевые", S.me.schedule_name || "");
  fresh("wm" + off, "waiter_month", { offset: off }, d => { if (S.wOff === off) { S.wm = d; drawWaiterMonth(d, off); } });
}
function drawWaiterMonth(m, off) {
  const today = S.me.today;
  let html = `<div class="monthnav"><button data-act="wNav" data-o="${off - 1}">‹</button><b>${h(m.title)}</b>
    <button data-act="wNav" data-o="${off + 1}" ${off >= 0 ? "disabled" : ""}>›</button></div>`;
  html += `<div class="card"><div class="row between"><div><div class="muted small">Заработано</div><div class="big num">${money(m.total)}</div></div>
    <div class="right small muted">ставка ${money(m.base)}<br>чаевые ${money(m.tips)}</div></div>
    <div class="muted small" style="margin-top:6px">${hrs(m.hours)} ч × ${money(m.rate)}${m.personal ? " (личная ставка)" : ""} · смен ${m.shifts}</div></div>`;
  if (!m.linked) html += `<div class="card muted small">Владелец ещё не связал тебя с графиком.</div>`;
  if (!m.days.length) html += `<div class="card">${empty("🗓", "Смен в этом месяце нет")}</div>`;
  else if (newLook() && !wide()) html += `<div class="nl-list">${m.days.map(d => {
    const fut = d.date > today;
    const time = d.off ? '<span class="tag">не работал</span>' : d.start ? `${h(d.start)}–${h(d.end)} · ${hrs(d.hours)} ч${d.edited ? ' <span class="tag">поправлено</span>' : ""}` : "—";
    const tips = d.tips ? `<b class="num">${money(d.tips)}</b>` : fut ? "" : '<span class="muted small">чаевые?</span>';
    return `<${fut ? "div" : "button"} class="nl-cell ${d.date === today ? "today" : ""} ${fut ? "past" : ""}" ${fut ? "" : `data-act="wDay" data-d="${d.date}"`}><span class="nl-sq nl-dnum">${dt(d.date).getDate()}</span>
      <span class="nl-tx"><b>${h(human(d.date))}${d.date === today ? ' <span class="tag ok">сегодня</span>' : ""}</b><small>${time}</small></span><span class="nl-val">${tips}</span>${fut ? "" : `<span class="nl-chev">${nlSvg("right")}</span>`}</${fut ? "div" : "button"}>`;
  }).join("")}</div>`;
  else html += `<div class="card" style="padding:0"><div class="list" style="margin:0">${m.days.map(d => {
    const fut = d.date > today;
    const time = d.off ? '<span class="tag">не работал</span>' : d.start ? `${h(d.start)}–${h(d.end)} · ${hrs(d.hours)} ч${d.edited ? ' <span class="tag">поправлено</span>' : ""}` : "—";
    const tips = d.tips ? `<b class="num">${money(d.tips)}</b>` : fut ? "" : '<span class="muted small">чаевые?</span>';
    return `<div class="item ${fut ? "" : "tap chev"}" ${fut ? "" : `data-act="wDay" data-d="${d.date}"`}><div class="grow">
      <div class="t">${h(human(d.date))}${d.date === today ? ' <span class="tag ok">сегодня</span>' : ""}</div><div class="s">${time}</div></div><div class="right">${tips}</div></div>`;
  }).join("")}</div></div>`;
  html += `<button class="btn" data-act="wDay">＋ Чаевые за смену</button>`;
  view.innerHTML = html;
}
ACT.wNav = ds => replaceTop(() => renderWaiterMonth(Math.min(0, Number(ds.o))));

/** День официанта: чаевые, время (по умолчанию — из графика), «не работал». */
async function renderWaiterDay(date) {
  setHead("Чаевые за смену", S.me.schedule_name || "");
  // этот и прошлый месяц — чтобы у каждого дня было время из графика (записать можно до начала прошлого месяца)
  S.wmc = S.wmc || {};
  if (!S.wmc[0] && S.dash && S.dash.waiter) S.wmc[0] = S.dash.waiter;
  if (!S.wmc[0] || !S.wmc[-1]) {
    loading();
    try { [S.wmc[0], S.wmc[-1]] = await Promise.all([S.wmc[0] || rd("waiter_month", { offset: 0 }, { key: "wm0" }), S.wmc[-1] || rd("waiter_month", { offset: -1 }, { key: "wm-1" })]); }
    catch (e) { return fail(e); }
  }
  const m = S.wmc[0], today = S.me.today, byDate = {};
  [S.wmc[-1], S.wmc[0], S.wm].forEach(x => ((x && x.days) || []).forEach(d => (byDate[d.date] = d)));
  S.wDays = byDate;
  const opts = [], t = dt(today), first = `${t.getMonth() === 0 ? t.getFullYear() - 1 : t.getFullYear()}-${String(t.getMonth() === 0 ? 12 : t.getMonth()).padStart(2, "0")}-01`;
  for (let i = 0, iso = today; iso >= first; i++, iso = addDaysIso(today, -i)) {
    const x = byDate[iso];
    opts.push({ iso, label: `${i === 0 ? "Сегодня, " : i === 1 ? "Вчера, " : ""}${human(iso)}${x && x.off ? " · не работал" : x && x.start ? ` · ${x.start}–${x.end}` : ""}${x && x.tips ? ` · ${money(x.tips)}` : ""}` });
  }
  if (!date) {  // последний день со сменой, где чаевых ещё нет
    const cand = Object.values(byDate).filter(x => x.date <= today && !x.off && x.start).sort((a, b) => a.date < b.date ? -1 : 1).reverse();
    date = (cand.find(x => !x.tips) || cand[0] || { date: today }).date;
  }
  if (!opts.some(o => o.iso === date)) opts.push({ iso: date, label: human(date) });
  const draw = () => {
    const x = byDate[date] || {};
    view.innerHTML = `<div class="card">
      <label class="l" style="margin-top:0">День</label>
      <select class="f" id="wDay">${opts.map(o => `<option value="${o.iso}" ${o.iso === date ? "selected" : ""}>${h(o.label)}</option>`).join("")}</select>
      <label class="l">Мои чаевые за смену, ₽</label>
      <input class="f num" id="wTips" type="number" inputmode="numeric" min="0" step="50" placeholder="1500" value="${x.tips || ""}">
      <div class="grid2"><div><label class="l">Пришёл</label>${timeSel("wS", x.start || x.sched_start || "12:00")}</div>
      <div><label class="l">Ушёл</label>${timeSel("wE", x.end || x.sched_end || "00:00")}</div></div>
      <div class="muted small" style="margin-top:6px">${x.sched_start ? `По графику ${h(x.sched_start)}–${h(x.sched_end)}. Время меняй, только если ушёл раньше или задержался.` : "В графике смены на этот день нет — укажи время сам."}</div>
      <button class="btn" data-act="wSave">Записать</button>
      ${x.sched_start && !x.off ? '<button class="btn ghost" data-act="wOff">Не работал в этот день</button>' : ""}
      ${x.edited ? '<button class="btn ghost" data-act="wReset">Время — как в графике</button>' : ""}</div>`;
    $("#wDay").addEventListener("change", e => { date = e.target.value; draw(); });
  };
  draw();
}
async function wSend(body, msg) {
  try {
    const m = await api("waiter_save", body);
    S.wm = m; S.wmc = {};
    if (S.dash && S.dash.waiter && m.month === S.dash.waiter.month) { S.dash.waiter = Object.assign(m, { prev_title: S.dash.waiter.prev_title }); LS.set("dash", S.dash); }
    try { tg && tg.HapticFeedback.notificationOccurred("success"); } catch (e) {}
    toast(msg(m)); back();
  } catch (e) { toast(e.message); }
}
ACT.wSave = (ds, el) => {
  const tips = $("#wTips").value.trim(), date = $("#wDay").value, d = (S.wDays || {})[date] || {};
  const start = timeVal("wS"), end = timeVal("wE");
  const same = d.sched_start && start === d.sched_start && end === d.sched_end;  // время как в графике — не храним
  const t = el.textContent;
  el.disabled = true; el.textContent = "Сохраняю…";
  wSend({ date, tips, start: same ? "" : start, end: same ? "" : end }, m => `✅ Записал · за месяц ${money(m.total)}`).finally(() => { el.disabled = false; el.textContent = t; });
};
ACT.wOff = () => { const date = $("#wDay").value; wSend({ date, off: true, tips: $("#wTips").value.trim() }, () => "Отметил: не работал"); };
ACT.wReset = () => { const date = $("#wDay").value; wSend({ date, tips: $("#wTips").value.trim() }, () => "Время — как в графике"); };

// ---------- часы и зарплата: карточка на главной и подробный экран ----------
const payOn = () => feat().pay === true && mod("salary");

/** Из чего сложился месяц: ставка (или оклад) + процент − вычет + чаевые. */
function mpParts(m) {
  const x = m.row, rate = (x ? x.rate : m.rate_hint) || 0, hours = (x ? x.hours : m.hours) || 0, oklad = rate >= 5000;
  const base = rate ? (oklad ? rate : hours * rate) : 0, pct = (x && x.pct) || 0, deduct = (x && x.deduct) || 0;
  const salary = x && x.total !== null ? x.total : base + pct - deduct, tips = m.tips ? m.tips.sum : 0;
  return { rate, hours, oklad, base, pct, deduct, salary, tips, total: salary + tips, live: !x || !!m.live };
}
const mpSeg = p => [["base", p.oklad ? "оклад" : "ставка", p.base], ["pct", "процент", p.pct], ["tips", "чаевые", p.tips]].filter(s => s[2] > 0);
const MPREP = ["январе", "феврале", "марте", "апреле", "мае", "июне", "июле", "августе", "сентябре", "октябре", "ноябре", "декабре"];
const shiftsWord = n => plural(n, "смена", "смены", "смен");

function mpCard(d) {
  const m = d.month, p = mpParts(m), seg = mpSeg(p), n = d.month_shifts, sum = p.total > 0;
  const facts = [`${hrs(p.hours)} ч`, n ? `смен ${n - d.month_left} из ${n}` : "", !p.rate && sum ? "ставку ещё не указали" : ""].filter(Boolean).join(" · ");
  return `<div class="card tapcard py-home" data-act="mpOpen" role="button" tabindex="0">
    <div class="row between small muted"><span>${sum ? "Заработано" : "Отработано"} в ${MPREP[m.month - 1]}</span><span class="nl-chev">${nlSvg("right")}</span></div>
    <div class="big num">${sum ? money(p.total) : hrs(p.hours) + " ч"}</div>
    ${seg.length ? `<div class="py-bar" aria-hidden="true">${seg.map(s => `<i class="py-${s[0]}" style="flex:${s[2]}"></i>`).join("")}</div>
      <div class="legend2 small muted">${seg.map(s => `<span><span class="dot py-${s[0]}"></span>${s[1]}</span>`).join("")}</div>` : ""}
    <div class="small muted num" style="margin-top:6px">${sum ? facts : [n ? `смен ${n - d.month_left} из ${n}` : "", p.rate ? "" : "ставку ещё не указали"].filter(Boolean).join(" · ")}</div></div>`;
}
ACT.mpOpen = () => { S.myPay = 0; push(renderMyPay); };
ACT.mpM = ds => { S.myPay = Math.min(0, (S.myPay || 0) + Number(ds.d)); renderMyPay(); };

function renderMyPay() {
  const off = S.myPay = S.myPay || 0;
  setHead("Часы и зарплата", S.me.tips_name || "");
  fresh("r:my_month" + off, "my_month", { offset: off }, d => { if (S.myPay === off) drawMyPay(d); });
}
/** Кольцо месяца: сегменты по порядку, сумма в середине. */
function mpRing(p, seg, n) {
  const all = seg.reduce((a, s) => a + s[2], 0), gap = seg.length > 1 ? 1 : 0;
  let at = 0;
  const arcs = seg.map(s => { const w = s[2] / all * 100, o = at; at += w; return `<circle class="py-s-${s[0]}" cx="100" cy="100" r="86" pathLength="100" stroke-dasharray="${Math.max(w - gap, .6)} 100" stroke-dashoffset="${-o}"/>`; }).join("");
  return `<svg class="py-ring" viewBox="0 0 200 200" role="img" aria-label="Заработано ${h(money(p.total))}: ${h(seg.map(s => s[1] + " " + money(s[2])).join(", "))}">
    <g fill="none" stroke-width="16" transform="rotate(-90 100 100)"><circle cx="100" cy="100" r="86" class="py-s-bg"/>${arcs}</g>
    <text x="100" y="82" class="py-t1">${seg.length ? "заработано" : "отработано"}</text><text x="100" y="110" class="py-t2">${seg.length ? h(money(p.total)) : hrs(p.hours) + " ч"}</text>
    <text x="100" y="131" class="py-t1">${[seg.length ? hrs(p.hours) + " ч" : "", n ? `${n} ${shiftsWord(n)}` : ""].filter(Boolean).join(" · ")}</text></svg>`;
}
/** Столбики по неделям: ставка за смены и чаевые. Чаевые недели — в месяце, где её воскресенье. */
function mpWeeks(d, p, rows) {
  const by = {}, get = k => by[k] = by[k] || { base: 0, tips: 0 }, rate = p.oklad ? 0 : p.rate;
  rows.forEach(r => { get(mondayOf(r.date)).base += (r.hours || 0) * rate; });
  (d.tips_weeks || []).forEach(w => { get(w.monday).tips += w.sum; });
  const ks = Object.keys(by).filter(k => by[k].base + by[k].tips > 0).sort();
  if (!ks.length) return "";
  const max = Math.max(...ks.map(k => by[k].base + by[k].tips)), last = new Date(d.year, d.month, 0).getDate(), px = v => v > 0 ? Math.max(3, Math.round(v / max * 104)) : 0;
  const lbl = k => { const a = dt(k), b = dt(addDays(k, 6)), i = a.getMonth() + 1 === d.month ? a.getDate() : 1, j = b.getMonth() + 1 === d.month ? b.getDate() : last; return i === j ? i : i + "–" + j; };
  const hasB = ks.some(k => by[k].base), hasT = ks.some(k => by[k].tips), cut = hasT && dt(addDays(ks[ks.length - 1], 6)).getMonth() + 1 !== d.month;
  return `<div class="card"><div class="nl-lbl"><span>По неделям</span></div><div class="py-weeks">${ks.map(k => { const w = by[k]; return `<div><b class="num">${Math.round(w.base + w.tips).toLocaleString("ru-RU")}</b>
      ${w.tips ? `<i class="py-tips" style="height:${px(w.tips)}px"></i>` : ""}${w.base ? `<i class="py-base" style="height:${px(w.base)}px"></i>` : ""}<small>${lbl(k)}</small></div>`; }).join("")}</div>
    <div class="legend2 small muted">${hasB ? '<span><span class="dot py-base"></span>ставка</span>' : ""}${hasT ? '<span><span class="dot py-tips"></span>чаевые</span>' : ""}</div>
    ${cut ? '<div class="muted small" style="margin-top:6px">Чаевые последней недели попадут в следующий месяц: там её воскресенье.</div>' : ""}</div>`;
}
function drawMyPay(d) {
  const sh = d.shifts, p = mpParts(d.row || d.hours ? d : { ...d, hours: sh.total }), seg = mpSeg(p), rows = sh.rows, off = S.myPay || 0;
  const line = (k, t, sub, v) => `<div class="stat"><span>${k ? `<span class="dot py-${k}"></span>` : ""}${t}${sub ? ` <span class="muted small">${sub}</span>` : ""}</span><b class="num">${v}</b></div>`;
  let main = `<div class="card">${mpRing(p, seg, rows.length)}`;
  if (p.rate) main += p.oklad ? line("base", "Оклад", "за месяц", money(p.base)) : line("base", "Ставка", `<span class="num">${hrs(p.hours)} ч × ${money(p.rate)}</span>`, money(p.base));
  if (p.pct) main += line("pct", "Процент от продаж", d.row.share && Number(String(d.row.share).replace(",", ".")) !== 1 ? "доля " + h(d.row.share) : "", money(p.pct));
  else if (p.rate && !p.oklad && p.live) main += `<div class="stat"><span><span class="dot py-pct"></span>Процент от продаж</span><span class="muted small">ещё не внесён</span></div>`;
  if (d.tips) main += line("tips", "Чаевые", "выдают по неделям", money(p.tips));
  if (p.deduct) main += `<div class="stat"><span>Вычет</span><b class="num" style="color:var(--danger)">−${money(p.deduct)}</b></div>`;
  for (const e of d.extra || []) main += `<div class="stat small muted"><span>в т.ч. «${h(e.name)}»</span><span class="num">${hrs(e.hours)} ч${e.total ? " · " + money(e.total) : ""}</span></div>`;
  if (!p.live) main += `<div class="total"><span>Зарплата к выплате<br><span class="muted small">без чаевых</span></span><b class="num">${money(p.salary)}</b></div>`;
  if (!p.rate) main += `<div class="py-note small">Ставку ещё не указали, поэтому ${p.salary > 0 ? "за часы здесь ничего не начислено" : "видны только часы"}.${S.me.is_owner && venue() ? ` <span class="link" data-act="aPay" role="button" tabindex="0">Указать ставку</span>` : " Её указывает владелец."}</div>`;
  if (d.tips && d.tips.missed) main += `<div class="muted small" style="margin-top:6px">Чаевые за часть недель уже перезаписаны в таблице, в сумме их нет.</div>`;
  main += "</div>" + mpWeeks(d, p, rows);
  let list = "";
  if (d.row && p.rate && !p.oklad && Math.abs(sh.total - p.hours) > .01) list += `<div class="card small">В списке смен <b class="num">${hrs(sh.total)} ч</b>, а деньги посчитаны за <b class="num">${hrs(p.hours)} ч</b>. ${S.me.is_owner ? "Сверь табель и таблицу чаевых." : "Если это ошибка, напиши владельцу."}</div>`;
  list += mpCal(d, rows);
  if (!rows.length) list += `<div class="card">${empty("🕒", "В этом месяце смен пока нет")}</div>`;
  else list += `<div class="nl-sect2">Смены</div><div class="nl-list">${rows.slice().reverse().map(r => `<div class="nl-cell ${r.date === S.me.today ? "today" : ""}" style="cursor:default"><span class="nl-sq nl-dnum">${dt(r.date).getDate()}</span>
      <span class="nl-tx"><b>${h(human(r.date))}</b><small class="num">${h(r.start || "?")} – ${h(r.end || "?")}${p.rate && !p.oklad ? ` · ${hrs(r.hours)} ч` : ""}</small></span><span class="nl-val num">${p.rate && !p.oklad ? money((r.hours || 0) * p.rate) : hrs(r.hours) + " ч"}</span></div>`).join("")}</div>
      ${p.rate && !p.oklad ? '<div class="muted small" style="text-align:center">Сумма за смену — по ставке, без процента и чаевых</div>' : ""}`;
  view.innerHTML = `<div class="monthnav"><button data-act="mpM" data-d="-1" aria-label="Раньше">‹</button><b>${h(d.title)}</b><button data-act="mpM" data-d="1" ${off >= 0 ? "disabled" : ""} aria-label="Позже">›</button></div>
    <div class="py-cols"><div>${main}</div><div>${list}</div></div>`;
}
function mpCal(d, rows) {
  const by = {}, n = new Date(d.year, d.month, 0).getDate(), first = (new Date(d.year, d.month - 1, 1).getDay() + 6) % 7;
  rows.forEach(r => { const k = dt(r.date).getDate(); by[k] = (by[k] || 0) + (r.hours || 0); });
  const t = dt(S.me.today), cur = t.getFullYear() === d.year && t.getMonth() + 1 === d.month ? t.getDate() : 0;
  const cells = Array.from({ length: first + n }, (_, i) => i - first + 1).map(k => k < 1 ? "<span></span>" :
    `<span class="nl-hc ${k in by ? "py-on" : ""} ${k === cur ? "today" : ""}"><b class="num">${k}</b>${k in by ? `<small class="num">${hrs(by[k])}</small>` : ""}</span>`).join("");
  return `<div class="card"><div class="nl-hcal"><span>пн</span><span>вт</span><span>ср</span><span>чт</span><span>пт</span><span>сб</span><span>вс</span>${cells}</div></div>`;
}

// ---------- мои часы ----------
function renderMyHours() {
  S.myh = S.myh || 0;
  setHead("Мои часы", S.me.tips_name || "");
  const off = S.myh;
  fresh("myh" + off, "my_hours", { offset: off }, d => { if (S.myh === off) drawMyHours(d); });
}
function drawMyHours(d) {
  if (newLook() && !wide()) return drawMyHoursNL(d);
  let html = `<div class="card"><div class="row between"><button class="btn sm ghost" data-act="myhM" data-d="-1">‹</button>
    <h2 style="margin:0">${h(d.title)}</h2>
    <button class="btn sm ghost" data-act="myhM" data-d="1" ${d.offset >= 0 ? "disabled" : ""}>›</button></div>
    <div class="row between" style="margin-top:10px"><div><div class="big num">${hrs(d.total)} ч</div>
    <div class="muted small">смен: ${d.rows.length}</div></div></div></div>`;
  if (!d.rows.length) html += `<div class="card">${empty("🕒", "В этом месяце смен пока нет")}</div>`;
  else html += `<div class="card"><table class="t"><tr><th>День</th><th>С – до</th><th class="r">Часы</th></tr>
    ${d.rows.map(r => `<tr class="${r.date === S.me.today ? "hl" : ""}"><td>${WD[dt(r.date).getDay()]} ${dt(r.date).getDate()}</td>
      <td class="num">${h(r.start || "?")} – ${h(r.end || "?")}</td><td class="r num">${hrs(r.hours)}</td></tr>`).join("")}</table></div>`;
  html += `<div class="muted small" style="text-align:center">Откуда: ${h(d.source)}</div>`;
  view.innerHTML = html;
}
/** «Мои часы» в новом виде: цифры месяца, календарь-тепловая карта, смены списком. */
function drawMyHoursNL(d) {
  const t = dt(S.me.today), base = new Date(t.getFullYear(), t.getMonth() + (d.offset || 0), 1);
  const y = base.getFullYear(), mo = base.getMonth(), n = new Date(y, mo + 1, 0).getDate(), first = (base.getDay() + 6) % 7;
  const p2 = x => String(x).padStart(2, "0"), iso = day => `${y}-${p2(mo + 1)}-${p2(day)}`;
  const by = {}; d.rows.forEach(r => { by[r.date] = r; });
  const cells = [...Array(first).fill(0), ...Array.from({ length: n }, (_, i) => i + 1)].map(day => {
    if (!day) return "<span></span>";
    const r = by[iso(day)], fut = iso(day) > S.me.today;
    return `<span class="nl-hc ${iso(day) === S.me.today ? "today" : ""} ${fut ? "fut" : ""}" ${r ? `style="background:color-mix(in srgb,var(--accent) ${Math.round(25 + Math.min(r.hours, 10) / 10 * 70)}%,var(--card2));color:var(--accent-text)"` : ""}><b class="num">${day}</b>${r ? `<small class="num">${hrs(r.hours)}</small>` : ""}</span>`;
  }).join("");
  const avg = d.rows.length ? hrs(Math.round(d.total / d.rows.length * 10) / 10) : "—";
  let html = `<div class="monthnav"><button data-act="myhM" data-d="-1">‹</button><b>${h(d.title)}</b><button data-act="myhM" data-d="1" ${d.offset >= 0 ? "disabled" : ""}>›</button></div>
    <div class="card"><div class="nl-facts" style="margin-top:0"><div><small>Часов</small><b class="num">${hrs(d.total)}</b></div><div><small>Смен</small><b class="num">${d.rows.length}</b></div><div><small>В среднем</small><b class="num">${avg} ч</b></div></div>
      <div class="nl-hcal"><span>пн</span><span>вт</span><span>ср</span><span>чт</span><span>пт</span><span>сб</span><span>вс</span>${cells}</div></div>`;
  if (!d.rows.length) html += `<div class="card">${empty("🕒", "В этом месяце смен пока нет")}</div>`;
  else html += `<div class="nl-sect2">Смены</div><div class="nl-list">${d.rows.slice().reverse().map(r => `<div class="nl-cell ${r.date === S.me.today ? "today" : ""}"><span class="nl-sq nl-dnum">${dt(r.date).getDate()}</span>
    <span class="nl-tx"><b>${h(human(r.date))}</b><small class="num">${h(r.start || "?")} – ${h(r.end || "?")}</small></span><span class="nl-val num">${hrs(r.hours)} ч</span></div>`).join("")}</div>`;
  html += `<div class="muted small" style="text-align:center">Откуда: ${h(d.source)}</div>`;
  view.innerHTML = html;
}
ACT.myhM = ds => { S.myh = Math.min(0, (S.myh || 0) + Number(ds.d)); renderMyHours(); };

/** «Моё имя»: показывает имя в приложении и даёт его сменить (1–32 символа). Для всех, включая гостей. */
function nameCard() {
  const nm = S.me.name || S.me.tg_name || "";
  if (newLook() && !wide() && $("#view") && S.profileNL)  // новый вид: крупный кружок, имя, роль
    return `<div class="card nl-pf" id="nameCard"><span class="nl-av xl">${h(initialsOf(nm))}</span><div class="nl-pn"><b>${h(nm || "—")}</b>${S.me.role ? `<span class="nl-tag">${h(S.me.role)}</span>` : ""}</div>
      <div class="muted small">${h(cfg().bar_name || "")}</div><button class="btn sm ghost" data-act="nameEdit">${nlSvg("pencil")} Изменить имя</button></div>`;
  return `<div class="card" id="nameCard"><div class="row between"><div class="grow"><div class="muted small">Моё имя в приложении</div><b style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block">${h(nm || "—")}</b></div>
    <button class="btn sm ghost" data-act="nameEdit">Изменить</button></div></div>`;
}
ACT.nameEdit = () => {
  const box = $("#nameCard");
  if (!box) return;
  box.classList.remove("nl-pf");
  box.innerHTML = `<div class="muted small" style="margin-bottom:6px">Так тебя видят в приложении (например, в «${h(cfg().checkin_title)}»). Ник в Telegram не меняется.</div>
    <div class="row"><input class="f" id="nameIn" maxlength="32" autocomplete="off" placeholder="Имя, до 32 символов" value="${h(S.me.name || S.me.tg_name || "")}">
    <button class="btn sm" data-act="nameSave">Сохранить</button><button class="btn sm ghost" data-act="nameCancel">Отмена</button></div>`;
  const inp = $("#nameIn");
  inp.focus(); inp.select();
  inp.addEventListener("keydown", e => { if (e.key === "Enter") ACT.nameSave({}, $("[data-act=nameSave]")); });
};
ACT.nameCancel = () => { const box = $("#nameCard"); if (box) box.outerHTML = nameCard(); };
ACT.nameSave = async (ds, el) => {
  const inp = $("#nameIn");
  const v = (inp ? inp.value : "").replace(/\s+/g, " ").trim();
  if (!v) { toast("Имя не может быть пустым"); return; }
  if (v.length > 32) { toast("Не длиннее 32 символов"); return; }
  if (el) el.disabled = true;
  try {
    const r = await api("set_name", { name: v });
    S.me.name = r.name; LS.set("me", S.me);
    haptic("medium"); toast("Имя изменено");
    const box = $("#nameCard"); if (box) box.outerHTML = nameCard();
  } catch (e) { toast(e.message); if (el) el.disabled = false; }
};

/** Профиль в новом виде: кто я → уведомления → вход → оформление → связь с таблицами. */
function drawProfileNL() {
  const cell = (ic, t, v, act) => `<${act ? `button data-act="open" data-s="${act}"` : "div"} class="nl-cell"><span class="nl-sq">${nlSvg(ic)}</span><span class="nl-tx"><b>${t}</b></span><span class="nl-val">${h(v)}</span>${act ? `<span class="nl-chev">${nlSvg("right")}</span></button>` : "</div>"}`;
  const sect = t => wide() ? "" : `<div class="nl-sect2">${t}</div>`;  // на компьютере карточки идут в две колонки — подписи разделов мешают
  const links = (S.me.no_tg ? "" : cell("chat", "Telegram", S.me.tg_name || "привязан")) + (S.me.can_web || WEB ? cell("laptop", "Компьютер", WEB ? "вы вошли здесь" : "открыть в браузере", "web") : "");
  view.innerHTML = nameCard() + (WEB && feat().push ? '<div class="card" id="pushCard"><div class="loader"></div></div>' : "") + sect("Вход") +
    (links ? `<div class="nl-list">${links}</div>` : "") +
    (S.me.no_tg ? `<div class="card" id="tgCard"><h2>Telegram</h2><div class="muted small">Вы вошли без Telegram. Привяжите его — и приложение откроется и из бота; всё (роль, часы, права) останется у вас.</div>
      <button class="btn" data-act="tgLink" style="margin-top:8px">Привязать Telegram</button></div>` : "") +
    (S.me.can_email ? '<div class="card" id="mailCard"><div class="loader"></div></div>' : "") +
    sect("Оформление") + themeCard() + sect("В таблицах заведения") +
    `<div class="nl-list">${cell("user", "Роль", S.me.role || "не назначена")}${cell("calendar", "В графике", S.me.schedule_name || "—")}${cell("wallet", "В таблице чаевых", S.me.tips_name || "—")}</div>
    <div class="muted small" style="margin:-4px 6px 12px">Роль и имена назначает владелец. Если что-то не так — напиши ему.${S.me.no_tg ? "" : `<br>Ваш ID: ${S.me.id}`}</div>`;
}
function renderProfile() {
  setHead("Профиль");
  S.profileNL = newLook() && !wide();
  if (meOn()) {
    drawProfileNL();
    if (WEB && feat().push) pushLoad();
    if (S.me.can_email) mailLoad();
    return;
  }
  view.innerHTML = nameCard() + `<div class="card">
    <div class="stat"><span>Роль</span><b>${h(S.me.role || "не назначена")}</b></div>
    <div class="stat"><span>В графике</span><span>${h(S.me.schedule_name || "—")}</span></div>
    <div class="stat"><span>В таблице чаевых</span><span>${h(S.me.tips_name || "—")}</span></div>
    <div class="muted small" style="margin-top:10px">Роль и имена назначает владелец. Если что-то не так — напиши ему.</div></div>` + `
    ${WEB && feat().push ? '<div class="card" id="pushCard"><div class="loader"></div></div>' : ""}
    ${S.me.can_email ? '<div class="card" id="mailCard"><div class="loader"></div></div>' : ""}
    ${S.me.no_tg ? `<div class="card" id="tgCard"><h2>Telegram</h2><div class="muted small">Вы вошли без Telegram. Привяжите его — и приложение откроется и из бота; всё (роль, часы, права) останется у вас.</div>
      <button class="btn" data-act="tgLink" style="margin-top:8px">Привязать Telegram</button></div>
      <div class="muted small" style="text-align:center">Вход без Telegram</div>`
      : `<div class="muted small" style="text-align:center">Telegram: ${h(S.me.tg_name)} · ID ${S.me.id}</div>`}`;
  if (WEB && feat().push) pushLoad();
  if (S.me.can_email) mailLoad();
}
// ---------- профиль: уведомления на этом устройстве (web push; только в браузере и установленном приложении, в Telegram — нет) ----------
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => navigator.standalone === true || !!(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
/** Публичный ключ VAPID (base64url) → байты для pushManager.subscribe. */
function b64uBytes(s) {
  const raw = atob((s + "=".repeat((4 - s.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
/** Регистрация service worker; не дольше 4 секунд — иначе (например, не по https) уведомления просто недоступны. */
function pushReg() {
  return Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error("sw")), 4000))]);
}
async function pushLoad() {
  if (!$("#pushCard")) return;
  let st;
  try { st = await api("push_key"); } catch (e) { const b = $("#pushCard"); if (b) b.remove(); return; }  // Bus и сервер без push — блока нет
  if (!st.enabled) { const b = $("#pushCard"); if (b) b.remove(); return; }
  let sub = null;
  if (pushSupported() && (!IOS || standalone())) { try { sub = await (await pushReg()).pushManager.getSubscription(); } catch (e) {} }
  S.pushSt = st; S.pushSub = sub;
  pushDraw();
}
function pushDraw() {
  const box = $("#pushCard"), st = S.pushSt;
  if (!box || !st) return;
  const mine = !!(S.pushSub && st.devices.some(d => d.endpoint === S.pushSub.endpoint));
  let body;
  if (IOS && !standalone()) body = `<div class="muted small">Добавьте приложение на главный экран, иначе iPhone не покажет уведомления: «Поделиться» → «На экран Домой», затем откройте его с иконки.</div>`;
  else if (!pushSupported()) body = `<div class="muted small">Этот браузер не умеет показывать уведомления приложения.</div>`;
  else if (Notification.permission === "denied" && !mine) body = `<div class="muted small">Уведомления для этого сайта запрещены в настройках браузера. Разрешите их там и обновите страницу.</div>`;
  else body = `<div class="stat"><span>Это устройство</span><span class="tag ${mine ? "ok" : "warn"}">${mine ? "включены" : "выключены"}</span></div>
    <div class="muted small">${mine ? "Сообщения придут сюда, даже если Telegram закрыт." : "Включите — и смены, напоминания и сообщения заведения будут приходить на это устройство."}${st.bot_online ? "" : " Бот сейчас не на связи — уведомления придут, когда он включится."}</div>
    <div class="btns" style="margin-top:8px">${mine ? '<button class="btn ghost" data-act="pushTest">Проверить</button><button class="btn danger" data-act="pushOff">Выключить</button>' : '<button class="btn" data-act="pushOn">Включить</button>'}</div>`;
  const others = st.devices.length - (mine ? 1 : 0);
  box.innerHTML = `<h2>Уведомления на этом устройстве</h2>${body}
    ${others > 0 ? `<div class="muted small" style="margin-top:6px">Ещё устройств с уведомлениями: ${others}.</div>` : ""}
    ${!st.no_tg && st.devices.length ? `<div class="row between" style="margin-top:12px"><div class="grow">Дублировать сообщения бота сюда<div class="muted small">Всё, что бот пишет вам в Telegram, придёт и уведомлением.</div></div>
      <label class="switch"><input type="checkbox" data-act="pushDup" ${st.dup ? "checked" : ""}><span></span></label></div>` : ""}
    ${st.no_tg ? '<div class="muted small" style="margin-top:6px">Вы без Telegram — все сообщения заведения приходят сюда.</div>' : ""}`;
}
ACT.pushOn = async (ds, el) => {
  if (el.disabled) return;
  el.disabled = true;
  try {
    const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (perm !== "granted") { toast("Без разрешения уведомления не включить"); el.disabled = false; pushDraw(); return; }
    const reg = await pushReg();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uBytes(S.pushSt.key) });
    S.pushSt = await api("push_subscribe", { subscription: sub.toJSON(), ua: (IOS ? "iPhone" : /Android/.test(navigator.userAgent) ? "Android" : "компьютер") + (standalone() ? " · приложение" : " · браузер") });
    S.pushSub = sub; haptic("medium"); toast("Уведомления включены");
  } catch (e) {
    toast(e && e.name === "NotAllowedError" ? "Уведомления запрещены в браузере" : (e && e.message) || "Не получилось включить");
  }
  pushDraw();
};
ACT.pushOff = async (ds, el) => {
  el.disabled = true;
  try {
    const sub = S.pushSub;
    if (sub) { const ep = sub.endpoint; await sub.unsubscribe().catch(() => {}); S.pushSt = await api("push_unsubscribe", { endpoint: ep }); S.pushSub = null; }
    toast("Уведомления на этом устройстве выключены");
  } catch (e) { toast(e.message); }
  pushDraw();
};
ACT.pushTest = async (ds, el) => {
  el.disabled = true;
  try {
    const r = await api("push_test");
    toast(r.bot_online ? "Отправлено — уведомление придёт через полминуты" : "Поставлено в очередь, но бот сейчас не на связи");
  } catch (e) { toast(e.message); }
  setTimeout(() => { if (el.isConnected) el.disabled = false; }, 4000);
};
ACT.pushDup = async (ds, el) => {
  const on = el.checked;
  try { S.pushSt = await api("push_dup", { on }); toast(on ? "Сообщения бота будут дублироваться сюда" : "Дублирование выключено"); }
  catch (e) { el.checked = !on; toast(e.message); }
};
// ---------- профиль: привязать Telegram (для входа без Telegram) ----------
ACT.tgLink = async (ds, el) => {
  el.disabled = true;
  let r;
  try { r = await api("tg_link_start"); } catch (e) { toast(e.message); el.disabled = false; return; }
  const box = $("#tgCard");
  if (!box) return;
  box.innerHTML = `<h2>Привязать Telegram</h2>
    <ol class="wl-steps"><li><a class="btn" href="${h(r.link)}" target="_blank" rel="noopener">Открыть бота @${h(r.bot)}</a></li>
      <li>В боте нажмите «Запустить» (Start).</li><li>Вернитесь сюда — страница обновится сама.</li></ol>
    ${r.bot_online ? "" : '<div class="small" style="color:var(--danger)">Бот сейчас не на связи — он ответит, когда включится.</div>'}
    <div class="muted small" id="tgState">Жду, пока бот ответит…</div>
    <div class="muted small" style="margin-top:4px">Ссылка одноразовая и действует 15 минут.</div>
    <div class="btns" style="margin-top:8px"><button class="btn ghost" data-act="tgLinkStop">Отмена</button></div>`;
  const t0 = Date.now(), until = t0 + (r.ttl || 900) * 1000;
  clearInterval(S.tgPoll);
  S.tgPoll = setInterval(async () => {
    if (!$("#tgCard")) { clearInterval(S.tgPoll); return; }
    if (Date.now() > until) { clearInterval(S.tgPoll); renderProfile(); toast("Ссылка устарела — нажмите «Привязать Telegram» ещё раз"); return; }
    if (Date.now() - t0 > 90000 && $("#tgState")) $("#tgState").textContent = "Бот пока не ответил. Проверьте, что нажали «Запустить». Если бота ещё не обновили для привязки — она заработает позже.";
    let me;
    try { me = await api("me"); } catch (e) { return; }
    if (me.no_tg) return;
    clearInterval(S.tgPoll);
    try { if (WEBS) localStorage.setItem(WEB_KEY, JSON.stringify({ session: WEBS.session, uid: me.id })); } catch (e) {}
    toast("Telegram привязан");
    location.reload();
  }, 3000);
};
ACT.tgLinkStop = () => { clearInterval(S.tgPoll); renderProfile(); };
// ---------- профиль: почта для входа без Telegram ----------
async function mailLoad() {
  let st;
  try { st = await api("email_status"); } catch (e) { if ($("#mailCard")) $("#mailCard").remove(); return; }
  S.mailSt = null;
  mailDraw(st);
  if (S.passOpen) { S.passOpen = false; if (st.email) ACT.passForm(); }
}
function mailDraw(st) {
  const box = $("#mailCard");
  if (!box) return;
  clearInterval(S.mailTimer);
  st = { ...(S.mailSt || {}), ...st }; S.mailSt = st;  // ответы привязки/отвязки не несут has_password — держим прежнее
  if (!st.email) st.has_password = false;
  box.innerHTML = `<h2>Почта для входа без Telegram</h2>
    ${st.email ? `<div class="stat"><span>${h(st.email)}</span><span class="tag ${st.verified ? "ok" : "warn"}">${st.verified ? "подтверждена" : "не подтверждена"}</span></div>
      ${st.verified ? "" : '<div class="muted small">Подтвердится первым входом по этой почте.</div>'}
      <div class="btns" style="margin-top:8px"><button class="btn ghost" data-act="mailChange">Сменить</button>${S.me.no_tg ? "" : '<button class="btn danger" data-act="mailUnbind">Отвязать</button>'}</div>
      <div class="stat" style="margin-top:14px"><span>Пароль</span><span class="tag ${st.has_password ? "ok" : "warn"}">${st.has_password ? "задан" : "не задан"}</span></div>
      <div class="muted small">${st.has_password ? "Входите по почте и паролю — без кода." : "Задайте пароль, чтобы входить без кода из письма."}</div>
      <div class="btns" style="margin-top:8px"><button class="btn ${st.has_password ? "ghost" : ""}" data-act="passForm">${st.has_password ? "Сменить пароль" : "Задать пароль"}</button>${st.has_password ? '<button class="btn danger" data-act="passClear">Убрать</button>' : ""}</div>`
    : `<div class="muted small">Привяжите почту — и сможете открывать приложение в браузере или с иконки на телефоне без Telegram. Права те же. Письмо придёт с кодом.</div>
      <button class="btn" data-act="mailChange" style="margin-top:8px">Привязать почту</button>`}`;
}
/** Поле пароля с кнопкой «показать/скрыть». */
function pwField(id, auto, ph) {
  return `<div class="pwrap"><input class="f" id="${id}" type="password" autocomplete="${auto}" autocapitalize="off" spellcheck="false" maxlength="100" placeholder="${h(ph)}">
    <button type="button" class="pweye" data-act="pwToggle" aria-label="Показать пароль">👁</button></div>`;
}
ACT.pwToggle = (ds, el) => {
  const inp = el.parentNode.querySelector("input"), show = inp.type === "password";
  inp.type = show ? "text" : "password"; el.textContent = show ? "🙈" : "👁"; el.setAttribute("aria-label", show ? "Скрыть пароль" : "Показать пароль");
};
ACT.passForm = () => {
  const st = S.mailSt || {}, old = st.has_password && st.pass_need_old;
  $("#mailCard").innerHTML = `<h2>${st.has_password ? "Сменить пароль" : "Задать пароль"}</h2>
    <div class="muted small" style="margin-bottom:6px">Для входа по почте <b>${h(st.email || "")}</b>. От 4 до 100 символов.</div>
    ${old ? `<label class="l">Старый пароль</label>${pwField("pwOld", "current-password", "Старый пароль")}` : ""}
    <label class="l">Новый пароль</label>${pwField("pwNew", "new-password", "Новый пароль")}
    <label class="l">Ещё раз</label>${pwField("pwNew2", "new-password", "Повторите новый пароль")}
    <div class="btns" style="margin-top:10px"><button class="btn" data-act="passSave">Сохранить</button><button class="btn ghost" data-act="mailCancel">Отмена</button></div>`;
  (old ? $("#pwOld") : $("#pwNew")).focus();
  $("#pwNew2").addEventListener("keydown", e => { if (e.key === "Enter") ACT.passSave({}, $("[data-act=passSave]")); });
};
ACT.passSave = async (ds, el) => {
  const a = $("#pwNew").value, b = $("#pwNew2").value, old = $("#pwOld") ? $("#pwOld").value : "";
  if (a.length < 4) { toast("Пароль короче 4 символов"); return; }
  if (a !== b) { toast("Пароли не совпадают"); return; }
  if ($("#pwOld") && !old) { toast("Введите старый пароль"); return; }
  if (el.disabled) return;
  el.disabled = true;
  try {
    await api("pass_set", old ? { password: a, old_password: old } : { password: a });
    toast("Пароль сохранён"); mailLoad();
  } catch (e) {
    toast(e.message); el.disabled = false;
    if (/Старый пароль/.test(e.message) && !$("#pwOld")) { try { S.mailSt = { ...S.mailSt, ...(await api("email_status")) }; } catch (x) {} ACT.passForm(); }
  }
};
ACT.passClear = async (ds, el) => {
  if (!(await confirmBox("Убрать пароль? Входить можно будет по коду из письма."))) return;
  el.disabled = true;
  try { await api("pass_clear"); toast("Пароль убран"); mailLoad(); } catch (e) { toast(e.message); el.disabled = false; }
};
/** После входа по коду из почты, если пароля нет: один раз мягко предлагаем его задать. */
async function passHint() {
  let on = false;
  try { on = sessionStorage.getItem(PASS_HINT_KEY) === "1"; sessionStorage.removeItem(PASS_HINT_KEY); } catch (e) {}
  if (!on || !S.me || !S.me.can_email) return;
  let st;
  try { st = await api("email_status"); } catch (e) { return; }
  if (!st.email || st.has_password) return;
  const box = document.createElement("div");
  box.className = "passhint"; box.id = "passHint";
  box.innerHTML = `<div class="grow">Задайте пароль, чтобы входить без кода</div><button class="btn sm" data-act="passHintGo">Задать пароль</button><button class="x" data-act="passHintX" aria-label="Закрыть">×</button>`;
  document.body.appendChild(box);
}
ACT.passHintX = () => { const b = $("#passHint"); if (b) b.remove(); };
ACT.passHintGo = () => { ACT.passHintX(); S.passOpen = true; if (S.stack[S.stack.length - 1] === renderProfile) renderProfile(); else ACT.open({ s: "profile" }); };
ACT.mailChange = () => {
  $("#mailCard").innerHTML = `<h2>Почта для входа без Telegram</h2>
    <input class="f" id="mbEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="off" placeholder="name@example.com" maxlength="120">
    <div class="btns" style="margin-top:8px"><button class="btn" data-act="mailBindSend">Получить код</button><button class="btn ghost" data-act="mailCancel">Отмена</button></div>`;
  $("#mbEmail").focus();
};
ACT.mailCancel = () => mailLoad();
ACT.mailBindSend = async (ds, el) => {
  const email = (ds.again ? S.mailBind : $("#mbEmail").value).trim().toLowerCase();
  if (!MAIL_RE.test(email)) { toast("Проверьте адрес почты"); return; }
  el.disabled = true;
  let r;
  try { r = await api("email_bind_start", { email }); } catch (e) { toast(e.message); el.disabled = false; return; }
  S.mailBind = r.email;
  $("#mailCard").innerHTML = `<h2>Почта для входа без Telegram</h2>
    <div class="muted small">Код отправлен на <b>${h(r.email)}</b>, действует 10 минут. Проверьте и папку «Спам».</div>
    <input class="f num" id="mbCode" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" maxlength="6" placeholder="······" style="text-align:center;font-size:24px;letter-spacing:.3em;margin-top:8px">
    <div class="btns" style="margin-top:8px"><button class="btn" data-act="mailBindGo">Подтвердить</button>
      <button class="btn ghost" id="mbResend" data-act="mailBindSend" data-again="1" disabled>Отправить код ещё раз</button>
      <button class="btn ghost" data-act="mailCancel">Отмена</button></div>`;
  mailResendTimer("#mbResend", 60);
  const inp = $("#mbCode");
  inp.addEventListener("input", () => { inp.value = inp.value.replace(/\D/g, "").slice(0, 6); if (inp.value.length === 6) ACT.mailBindGo({}, $("[data-act=mailBindGo]")); });
  inp.focus();
};
ACT.mailBindGo = async (ds, el) => {
  const code = $("#mbCode").value.replace(/\D/g, "");
  if (code.length !== 6) { toast("Код — 6 цифр"); return; }
  if (el.disabled) return;
  el.disabled = true;
  try { const r = await api("email_bind_confirm", { code }); toast("Почта подтверждена"); mailDraw(r); }
  catch (e) { toast(e.message); el.disabled = false; }
};
ACT.mailUnbind = async (ds, el) => {
  if (!confirm("Отвязать почту? Войти по ней больше не получится.")) return;
  el.disabled = true;
  try { const r = await api("email_unbind"); toast("Почта отвязана"); mailDraw(r); } catch (e) { toast(e.message); el.disabled = false; }
};
// ---------- аллергены: правка (общий сервер) ----------
const alTitles = () => (S.amEdit && S.amEdit.allergen_titles) || (S.amKit && S.amKit.allergen_titles) || (S.menu && S.menu.titles) || {};
const alOther = x => String(x || "").split(/[,;\n]/).map(t => t.trim()).filter(Boolean);
/** Метки аллергенов и подпись, проверены ли. al — {allergens, other, checked, stale}. */
function alLine(al) {
  const t = alTitles(), tags = al.allergens.map(a => `<span class="nl-al">${h(t[a] || a)}</span>`).concat(alOther(al.other).map(a => `<span class="nl-al q">${h(a)}</span>`));
  const st = al.checked ? (tags.length ? "проверено" : "аллергенов из списка нет") : al.stale ? "рецепт изменился, проверь заново" : "не проверено";
  return `<span class="nl-als">${tags.join("")}<span class="nl-al ${al.checked ? "ok" : "q"}">${st}</span></span>`;
}
/** Аллергены на карточке рецепта — той позиции меню, с которой открыли; тому, кто правит меню, — с переходом к правке. */
function alOfRecipe(r, mx, pos) {
  if (menuEd() && S.amEdit && S.amData) {
    const es = menuEntries(S.amEdit, S.amData).filter(e => e.it.al);
    const e = (pos && es.find(x => x.it.name === pos.name && x.sec === pos.section)) || (mx && mx.e && mx.e.it.al ? mx.e : null);
    return e ? `<button class="btn ghost al-line" data-act="alRow" data-row="${e.it.row}"><span class="nl-tx"><small>Аллергены</small>${alLine(e.it.al)}</span><span class="nl-chev">${nlSvg("right")}</span></button>` : null;
  }
  const bar = ((S.menu || LS.get("menu") || {}).bar) || [], i = (pos && bar.find(x => x.name === pos.name && x.section === pos.section)) || bar.find(x => x.tk_id === r.id);
  return i ? `<div style="margin:10px 2px"><span class="muted small">Аллергены</span>${alLine({ allergens: i.allergens, other: (i.allergens_other || []).join(", "), checked: i.checked })}</div>` : null;
}
const alEditBtn = (k, bar) => alOn() && menuEd() ? `<button class="btn ghost cf-btn" style="margin:0 0 12px" data-act="alDish" data-k="${h(k)}"${bar ? ' data-bar="1"' : ""}>${nlSvg("wheat")} Изменить аллергены</button>` : "";
/** Что ещё не проверено: видимые в меню позиции открытой вкладки. */
function alTodo() {
  if (!alOn() || !S.amData) return [];
  const hid = S.amData.hidden;
  if (S.menuMode === "kitchen") return ((S.amKit || {}).sections || []).filter(sc => sc.fields.includes("allergens_checked") && sc.fields.includes("allergens") && !hid.s["kitchen|" + sc.name])
    .flatMap(sc => sc.items.filter(i => !i.allergens_checked && i.show !== false && !hid.i["kitchen|" + sc.name + "|" + i.name]).map(i => ({ sec: sc.name, name: i.name, row: i.row, sheet: sc.sheet, al: alKit(i) })));
  return S.amEdit ? menuEntries(S.amEdit, S.amData).filter(e => e.on && e.it.al && !e.it.al.checked).map(e => ({ sec: e.sec, name: e.it.name, row: e.it.row, al: e.it.al })) : [];
}
const alKit = i => ({ allergens: Object.keys(i.allergens || {}).filter(c => i.allergens[c]), other: i.allergens_other || "", checked: !!i.allergens_checked, stale: false, composition: i.composition || "" });
const alTodoBtn = () => { const n = alTodo().length; return n ? `<button class="btn ghost cf-btn" data-act="alList">${nlSvg("wheat")} Аллергены не проверены · ${n}</button>` : ""; };
ACT.alList = () => push(renderAlTodo);
function renderAlTodo() {
  setHead("Проверить аллергены", S.menuMode === "kitchen" ? "кухня" : "бар");
  const list = alTodo(), by = {};
  if (!list.length) { view.innerHTML = `<div class="card">${empty("✅", "Всё проверено")}</div>`; return; }
  list.forEach(x => (by[x.sec] = by[x.sec] || []).push(x));
  view.innerHTML = `<p class="muted" style="margin:4px 6px 12px">Приложение отметило то, что нашло в составе. Открой позицию, сверь с этикетками и подтверди.</p>`
    + Object.entries(by).map(([g, xs]) => `<div class="nl-sect2">${h(g)}</div><div class="nl-list">${xs.map(x => `<button class="nl-cell" data-act="alRow" data-row="${x.row}" data-sheet="${h(x.sheet || "")}"><span class="nl-tx"><b>${h(x.name)}</b>${x.al.allergens.length || x.al.other || x.al.stale ? alLine(x.al) : "<small>аллергенов не найдено</small>"}</span><span class="nl-chev">${nlSvg("right")}</span></button>`).join("")}</div>`).join("");
}
/** Открыть правку: строка меню бара или (sheet) блюдо кухни. */
ACT.alRow = ds => {
  const row = Number(ds.row), kf = ds.sheet ? kiFind(ds.sheet, row) : null, bf = ds.sheet ? null : bmFind(row), it = kf ? kf.it : bf && bf.it;
  if (!it || (!ds.sheet && !it.al)) return toast("Меню изменилось — обнови экран");
  const al = ds.sheet ? alKit(it) : it.al;
  S.alf = { sheet: ds.sheet || "", row, name: it.name, codes: ds.sheet ? kf.sc.allergen_codes : Object.keys(alTitles()), other: !ds.sheet || kf.sc.fields.includes("allergens_other"),
    check: !ds.sheet || kf.sc.fields.includes("allergens_checked"), al, on: new Set(al.allergens), txt: al.other };
  push(renderAlForm);
};
ACT.alBm = () => { bmCollect(); ACT.alRow({ row: S.bm.row }); };
ACT.alDish = async (ds, el) => {
  const [sec, ...rest] = ds.k.split("|"), name = rest.join("|"), nav = S.nav;
  el.disabled = true;
  try {
    if (ds.bar) await loadTkMenu(); else S.amKit = await rd("admin_kitchen", {}, { live: true });
  } catch (e) { el.disabled = false; return toast(e.message); }
  if (nav !== S.nav) return;
  el.disabled = false;
  if (ds.bar) {
    const i = S.menu && S.menu.bar.find(x => x.section === sec && x.name === name), f = i && S.amEdit ? bmFind(i.row) : null;
    return f && f.it.name === name ? ACT.alRow({ row: i.row }) : toast("Меню изменилось — обнови экран");
  }
  const sc = S.amKit.sections.find(x => x.name === sec && x.items.some(i => i.name === name));
  if (!sc || !sc.fields.includes("allergens")) return toast(sc ? "В таблице этого раздела нет колонок аллергенов" : "Меню изменилось — обнови экран");
  ACT.alRow({ sheet: sc.sheet, row: sc.items.find(i => i.name === name).row });
};
function renderAlForm() {
  const f = S.alf, t = alTitles();
  setHead(f.name, "аллергены");
  view.innerHTML = `${f.al.stale ? `<div class="nl-okbox al-q">${nlSvg("alert")}<b>Рецепт изменился после прошлой проверки</b></div>` : ""}
    <div class="card"><h2>Состав</h2><div>${f.al.composition ? h(f.al.composition) : '<span class="muted">Состав не указан: сверься с этикеткой</span>'}</div></div>
    <div class="card"><h2>Что содержит</h2><div class="nl-wrap al-pick">${f.codes.map(c => `<button class="chip ${f.on.has(c) ? "on" : ""}" data-act="alTgl" data-c="${c}" aria-pressed="${f.on.has(c)}">${h(t[c] || c)}</button>`).join("")}</div>
      ${f.other ? `<label class="l" for="alTxt">Другое</label><input class="f" id="alTxt" maxlength="200" autocomplete="off" placeholder="Через запятую: киви, мёд" value="${h(f.txt)}">` : ""}
      <div class="muted small" style="margin-top:10px">${f.al.checked || !f.al.allergens.length ? "" : "Отмечено то, что приложение нашло в составе. "}Если аллергенов нет, не отмечай ничего.</div></div>
    <button class="btn" data-act="alSave" data-ok="1">${f.check ? "Проверено, сохранить" : "Сохранить"}</button>
    ${f.check ? '<button class="btn ghost" style="margin-top:10px" data-act="alSave">Сохранить без отметки «проверено»</button>' : ""}`;
}
ACT.alTgl = (ds, el) => { const on = S.alf.on; if (!on.delete(ds.c)) on.add(ds.c); el.classList.toggle("on", on.has(ds.c)); el.setAttribute("aria-pressed", on.has(ds.c)); haptic(); };
ACT.alSave = async (ds, el) => {
  const f = S.alf, ok = !!ds.ok, nav = S.nav, inp = $("#alTxt"), btns = view.querySelectorAll('[data-act="alSave"]');
  f.txt = inp ? inp.value.trim() : f.txt;
  const allergens = Object.fromEntries(f.codes.map(c => [c, f.on.has(c)]));
  btns.forEach(b => (b.disabled = true));
  try {
    await mEdQ;  // правки меню, сделанные до этого, уже записаны — номера строк свежие
    if (f.sheet) S.amKit = await api("admin_kitchen_save", { op: "update_item", sheet: f.sheet, row: f.row, was: f.name, allergens, ...(f.other ? { allergens_other: f.txt } : {}), ...(f.check ? { allergens_checked: ok } : {}) });
    else S.amEdit = await api("admin_bar_allergens", { row: f.row, was: f.name, allergens, other: f.txt, checked: ok });
  } catch (e) { btns.forEach(b => (b.disabled = false)); return toast(e.message); }
  LS.set("menu", null); rdDrop("menu", "admin_menu", "admin_barmenu", "admin_kitchen", "tk");
  rdPut(f.sheet ? "admin_kitchen" : "admin_barmenu", {}, f.sheet ? S.amKit : S.amEdit);
  try { S.menu = await rd("menu", {}, { key: "menu", ttl: 0 }); } catch (e) {}  // карточке позиции нужно свежее меню
  toast(ok && f.check ? "Проверено" : "Сохранено");
  if (nav === S.nav) back();
};
// ---------- аллергены ----------
async function renderAllergens() {
  setHead("Аллергены");
  loading();
  let d;
  try { d = S.al = await rd("allergens", {}, { ttl: 120000, live: true }); } catch (e) { return fail(e); }
  const codes = Object.keys(d.titles);
  let html = `<input class="search" id="alq" placeholder="Поиск позиции">
    <div class="muted small" style="margin:0 4px 6px">Показать позиции <b>без</b>:</div>
    <div class="chips" style="flex-wrap:wrap">${codes.map(c => `<button class="chip ${S.alFilter.has(c) ? "on" : ""}" data-act="alF" data-c="${c}">${h(d.titles[c])}</button>`).join("")}</div>`;
  if (!d.configured) html += `<div class="card small"><span class="tag warn">не проверено</span> Таблица аллергенов ещё не подключена — ниже подсказки по составу ТК. Проверяйте по этикеткам.</div>`;
  html += `<div id="alList"></div>`;
  view.innerHTML = html;
  $("#alq").addEventListener("input", drawAl);
  drawAl();
}
function drawAl() {
  const d = S.al, q = norm(($("#alq") || {}).value || "");
  const list = d.items.filter(i => (!q || norm(i.name + " " + i.composition).includes(q)) && ![...S.alFilter].some(c => i.allergens.includes(c)));
  const box = $("#alList");
  if (!list.length) { box.innerHTML = `<div class="card">${empty("🔍", "Ничего не подходит")}</div>`; return; }
  const groups = {};
  for (const i of list) (groups[i.section || "Без раздела"] = groups[i.section || "Без раздела"] || []).push(i);
  box.innerHTML = Object.entries(groups).map(([g, items]) => `<div class="card"><h2>${h(g)} · ${items.length}</h2><div class="list">${items.slice(0, 150).map(i => `
    <div class="item"><div class="grow"><div class="t">${h(i.name)} ${i.checked ? '<span class="tag ok">проверено</span>' : '<span class="tag warn">не проверено</span>'}</div>
    <div class="s">${h(i.composition)}</div>
    <div style="margin-top:4px">${i.allergens.length ? i.allergens.map(a => `<span class="tag bad">${h(d.titles[a])}</span>`).join(" ") : '<span class="muted small">аллергены не найдены</span>'}</div>
    ${i.note ? `<div class="s">${h(i.note)}</div>` : ""}</div></div>`).join("")}</div></div>`).join("");
}
ACT.alF = (ds, el) => { S.alFilter.has(ds.c) ? S.alFilter.delete(ds.c) : S.alFilter.add(ds.c); el.classList.toggle("on"); drawAl(); };

// ---------- расчёт на мероприятие (feat.ev) ----------
const evOn = () => feat().ev === true;
const evN = x => String(Math.round(x * 100) / 100).replace(".", ",");
/** 2300 мл → «2,3 л», 1250 гр → «1,25 кг». Так же считает сервер (event.qty). */
const evQty = (x, u) => (u === "мл" || u === "гр") && x >= 1000 ? `${evN(x / 1000)} ${u === "мл" ? "л" : "кг"}` : `${fmt(x)} ${u === "гр" ? "г" : u}`.trim();
async function renderEvent() {
  setHead("Расчёт на мероприятие");
  loading();
  const nav = S.nav;
  let r;
  try { [r] = await Promise.all([api("event_plan"), loadTK()]); } catch (e) { return nav === S.nav && fail(e); }
  if (nav !== S.nav) return;
  S.guest = r.order;
  S.ev = { ...r, link: "", t: 0, seq: 0, wait: null };
  drawEvent();
}
function drawEvent() {
  const o = S.guest;
  view.innerHTML = `<div class="ev-cols"><div>
    <div class="card"><label class="l" style="margin-top:0" for="evT">Название</label><input class="f" id="evT" maxlength="100" autocomplete="off" placeholder="Например, выездной бар, 100 гостей" value="${h(o.title)}"></div>
    <div class="card"><div class="row between"><h2 style="margin:0">Коктейли</h2><span class="muted small" id="evSum"></span></div>
      ${o.items.length ? `<div class="list ev-list">${o.items.map((i, n) => `<div class="item"><div class="grow"><div class="t">${h(i.name)}</div><div class="s" id="evS${n}"></div></div>
        <div class="stepper"><button data-act="evQ" data-n="${n}" data-d="-10" aria-label="${h(i.name)}: меньше на 10">−</button><input class="num" data-n="${n}" type="number" inputmode="numeric" min="0" max="5000" aria-label="${h(i.name)}: порций" value="${i.n}">
        <button data-act="evQ" data-n="${n}" data-d="10" aria-label="${h(i.name)}: больше на 10">+</button></div></div>`).join("")}</div>` : empty("🍹", "Добавь коктейли, и посчитаем, что приготовить и купить")}
      <button class="btn ghost" data-act="evAdd">＋ Добавить коктейль</button></div></div>
    <div id="evOut"></div></div>`;
  $("#evT").addEventListener("input", e => { o.title = e.target.value; evSave(700); });
  view.querySelectorAll(".ev-list input").forEach(inp => inp.addEventListener("change", e => {
    const v = parseInt(e.target.value, 10), n = Number(e.target.dataset.n);
    if (v > 0) { o.items[n].n = Math.min(5000, v); evSave(); drawEvent(); } else evDrop(n);
  }));
  evDraw();
}
/** Итог. Пока ждём свежий расчёт, старый остаётся на месте приглушённым. */
function evDraw() {
  const box = $("#evOut"), e = S.ev, o = S.guest;
  if (!box) return;
  $("#evSum").textContent = o.items.length ? `${o.items.reduce((a, i) => a + i.n, 0)} порций` : "";
  const p = e.plan, info = new Map(p.items.map(i => [i.name, i]));
  o.items.forEach((i, n) => { const el = $("#evS" + n), x = info.get(i.name); if (el) el.innerHTML = x && x.assumed ? "Порция не указана: весь рецепт за одну" : p.missing.includes(i.name) ? '<span class="ev-warn">Нет в рецептах, не посчитан</span>' : ""; });
  if (!o.items.length) { box.innerHTML = ""; return; }
  const row = (t, s, v) => `<div class="item"><div class="grow"><div class="t">${h(t)}</div>${s ? `<div class="s">${s}</div>` : ""}</div><b class="ev-v">${v}</b></div>`;
  const card = (t, rows) => rows.length ? `<div class="card"><h2>${t}</h2><div class="list">${rows.join("")}</div></div>` : "";
  box.innerHTML = `<div class="ev-res${e.busy ? " wait" : ""}" aria-busy="${!!e.busy}">
    ${card("Приготовить", p.prep.map(i => row(i.name, i.why ? `<span class="ev-warn">${h(i.why)}</span>` : "Состав уже в покупках", evQty(i.need, i.unit))))}
    ${card("Купить: бутылки", p.bottles.map(i => row(i.name, `${evQty(i.need, i.unit)} · бутылка ${evN(i.size / 1000)} л`, `${i.count} бут.`)))}
    ${card("Купить: остальное", p.other.map(i => row(i.name, "", evQty(i.need, i.unit))).concat(p.loose.map(n => row(n, "В рецепте нет количества", "по вкусу"))))}</div>
    ${p.items.length ? `<div class="card">
      ${e.sheet ? `<button class="btn" data-act="evSheet">Сделать Google Таблицу</button>
        <div class="muted small" style="margin:6px 2px 10px">Для принимающей стороны: порции, заготовки и закупка, без рецептов. Откроется у любого, у кого есть ссылка, но только для просмотра.</div>
        <div id="evLink">${evLinkHtml()}</div>` : ""}
      ${e.no_tg ? '<div class="muted small">Excel приходит в чат с ботом. Чтобы его получать, привяжи Telegram в профиле.</div>'
        : `<button class="btn ${e.sheet ? "ghost" : ""}" data-act="evXlsx">Прислать Excel мне в чат</button><div class="muted small" style="margin:6px 2px 0">Файл для своих: внутри рецепты, порции можно менять.</div>`}
      </div>` : ""}
    <button class="btn danger" data-act="evClear">Очистить</button>`;
}
const evLinkHtml = () => !S.ev.link ? "" : `<div class="ev-link"><div class="s muted small">Ссылка готова</div><div class="row" style="flex-wrap:wrap;gap:8px;margin-top:8px">
  <button class="btn sm" data-act="link" data-url="${h(S.ev.link)}">Открыть</button><button class="btn sm" data-act="evCopy">Скопировать</button><button class="btn sm" data-act="evShare">Отправить в Telegram</button></div></div>`;
/** Правка → через полсекунды сохраняем и считаем одним запросом; ответ на устаревшую правку не показываем. */
function evSave(ms = 450) {
  const e = S.ev;
  e.busy = true; e.link = ""; e.seq++;
  clearTimeout(e.t);
  e.t = setTimeout(() => evFlush().catch(() => {}), ms);
  evDraw();
}
function evFlush() {
  const e = S.ev;
  clearTimeout(e.t);
  if (!e.busy) return e.wait || Promise.resolve();
  const seq = e.seq, o = S.guest;
  const run = async () => {
    try {
      const r = await api("event_plan", { title: o.title, items: o.items });
      if (S.ev !== e || seq !== e.seq) return;
      e.plan = r.plan; e.busy = false;
      evDraw();
    } catch (x) { if (S.ev === e && seq === e.seq) toast("Не сохранилось: " + x.message); throw x; }
  };
  return e.wait = (e.wait || Promise.resolve()).catch(() => {}).then(run);  // запросы по одному: последняя правка записывается последней
}
function evDrop(n) { S.guest.items.splice(n, 1); evSave(); drawEvent(); }
ACT.evQ = ds => {
  const n = Number(ds.n), it = S.guest.items[n];
  it.n = Math.min(5000, it.n + Number(ds.d));
  if (it.n <= 0) return evDrop(n);
  const inp = $(`.ev-list input[data-n="${n}"]`); if (inp) inp.value = it.n;
  evSave();
};
ACT.evAdd = async () => { try { await evFlush(); } catch (e) { return; } push(renderGuestPick); };
ACT.evClear = async () => {
  if (!await confirmBox("Очистить расчёт? Следующая Google Таблица получит новую ссылку.")) return;
  S.guest = { title: "", items: [] };
  evSave(0); drawEvent();
};
ACT.evXlsx = async (ds, el) => {
  el.disabled = true;
  try { await evFlush(); await api("event_xlsx"); toast("Excel отправлен в чат с ботом"); } catch (e) { toast(e.message); }
  const b = $('[data-act="evXlsx"]'); if (b) b.disabled = false;
};
ACT.evSheet = async () => {
  const e = S.ev, btn = on => { const b = $('[data-act="evSheet"]'); if (b) { b.disabled = on; b.textContent = on ? "Делаю таблицу…" : "Сделать Google Таблицу"; } };
  btn(true);
  try {
    await evFlush();
    btn(true);
    const seq = e.seq, r = await api("event_sheet");
    if (S.ev === e && seq === e.seq) { e.link = r.url; const l = $("#evLink"); if (l) l.innerHTML = evLinkHtml(); }
  } catch (x) { toast(x.message); }
  btn(false);
};
ACT.evCopy = async () => toast((await copyText(S.ev.link)) ? "Ссылка скопирована" : "Не получилось скопировать");
ACT.evShare = () => {
  const url = "https://t.me/share/url?url=" + encodeURIComponent(S.ev.link) + "&text=" + encodeURIComponent(S.guest.title || "Расчёт на мероприятие");
  if (tg && tg.openTelegramLink) tg.openTelegramLink(url); else window.open(url);
};

// ---------- гостевая смена (бары на скрипте Google) ----------
async function renderGuest() {
  if (evOn()) return renderEvent();
  setHead("Гостевая смена");
  loading();
  let o;
  try { [o] = await Promise.all([api("guest_get"), loadTK()]); } catch (e) { return fail(e); }
  S.guest = o;
  drawGuest();
}
function drawGuest() {
  const o = S.guest;
  const total = o.items.reduce((a, i) => a + i.n, 0);
  let html = `<div class="card"><label class="l" style="margin-top:0">Название смены</label>
    <input class="f" id="gTitle" placeholder="Гостевая смена · дата, место" value="${h(o.title)}"></div>`;
  html += `<div class="card"><h2>Коктейли · ${total} порций</h2>`;
  if (!o.items.length) html += empty("🍹", "Пока пусто — добавь коктейли");
  else html += `<div class="list">${o.items.map((i, n) => `<div class="item"><div class="grow t">${h(i.name)}</div>
    <div class="stepper"><button data-act="gQty" data-n="${n}" data-d="-10">−</button><input class="num" data-n="${n}" type="number" inputmode="numeric" value="${i.n}">
    <button data-act="gQty" data-n="${n}" data-d="10">+</button></div></div>`).join("")}</div>`;
  html += `<button class="btn ghost" data-act="gAdd">＋ Добавить коктейль</button></div>`;
  if (o.items.length) html += `<div class="card"><button class="btn" data-act="gSend">💬 Прислать в чат</button>
    <div class="muted small" style="margin-top:8px">В чат с ботом придёт состав на все порции и ПФ на смену, под ним — кнопка «📄 Собрать таблицу» (Excel).</div>
    <button class="btn danger" data-act="gClear">Очистить</button></div>`;
  view.innerHTML = html;
  $("#gTitle").addEventListener("change", e => { o.title = e.target.value; saveGuest(); });
  view.querySelectorAll(".stepper input").forEach(inp => inp.addEventListener("change", e => {
    const v = parseInt(e.target.value, 10); const n = Number(e.target.dataset.n);
    if (v > 0) o.items[n].n = v; else o.items.splice(n, 1);
    saveGuest(); drawGuest();
  }));
}
async function saveGuest() { try { S.guest = await api("guest_put", S.guest); } catch (e) { toast(e.message); } }
ACT.gQty = ds => { const it = S.guest.items[Number(ds.n)]; it.n = it.n + Number(ds.d); if (it.n <= 0) S.guest.items.splice(Number(ds.n), 1); saveGuest(); drawGuest(); };
ACT.gClear = async () => { if (await confirmBox("Очистить список?")) { S.guest = { title: "", items: [] }; await saveGuest(); drawGuest(); } };
ACT.gSend = async (ds, el) => { el.disabled = true; try { const r = await api("guest_send"); toast(r.bot_online ? "Отправил в чат с ботом" : "Отправил в чат. Таблицу бот соберёт, когда включится компьютер"); } catch (e) { toast(e.message); } el.disabled = false; };
ACT.gAdd = () => push(renderGuestPick);
function renderGuestPick() {
  setHead("Добавить коктейль");
  view.innerHTML = `<input class="search" id="gq" placeholder="Поиск коктейля"><div class="card" style="padding:0"><div class="list" style="margin:0" id="gList"></div></div>`;
  const draw = () => {
    const q = norm($("#gq").value);
    const have = new Set(S.guest.items.map(i => i.name));
    const list = S.tk.recipes.filter(r => !r.pf && (r.portion || evOn()) && (!q || norm(r.name).includes(q))).slice(0, 80);
    $("#gList").innerHTML = list.map(r => `<div class="item tap" data-act="gPick" data-id="${r.id}"><div class="grow"><div class="t">${h(r.name)}</div>
      <div class="s">${h((S.tk.sheets.find(s => s.idx === r.sheet) || {}).title || "")} ${r.portion ? ` · ${fmt(r.portion)} ${h(r.unit)}` : " · порция не указана"}</div></div>${have.has(r.name) ? '<span class="tag ok">в списке</span>' : ""}</div>`).join("") || empty("🔍", "Ничего не нашёл");
  };
  $("#gq").addEventListener("input", draw);
  draw();
}
ACT.gPick = async ds => {
  const r = byId(ds.id);
  const ex = S.guest.items.find(i => i.name === r.name);
  if (ex) ex.n += 50; else S.guest.items.push({ id: r.id, name: r.name, n: 50 });
  await saveGuest();
  toast(`${r.name}: ${(ex || S.guest.items[S.guest.items.length - 1]).n} порций`);
  back();
};

// ---------- админ ----------
/** Роль «ВИП-гость»; старое «гость» (из кэша или старого скрипта) считаем тем же. */
const isVipRole = r => r === cfg().guest_role || r === "ВИП-гость" || r === "гость";
/** Роль «Пользователь» — нажал /start в боте, пускается сразу; это гость, но не ВИП. */
const USER_ROLE = "Пользователь";
const isUserRole = r => r === USER_ROLE;
/** Любая гостевая роль (не сотрудник). */
const isGuestRoleName = r => isVipRole(r) || isUserRole(r);
// Админка: стартовый экран — плитки-разделы, внутри — список людей. Открывается из сохранённых данных.
const ADMIN_CATS = {
  users: { icon: "👥", title: "Все люди", hint: "Все, кто заходил", test: u => !u.owner },
  staff: { icon: "🧑‍🍳", title: "Сотрудники", get hint() { return `Все, у кого роль не «${cfg().guest_role}» и не «${USER_ROLE}»`; }, test: u => u.status === "approved" && (u.owner || (u.role && !isGuestRoleName(u.role))) },
  plain: { icon: "🙋", title: "Пользователи", hint: "Нажали /start в боте. Что видят — «Права → Гости»", test: u => !u.owner && u.status === "approved" && isUserRole(u.role) },
  guests: { icon: "🍽", get title() { return guestPlural(); }, hint: "Пущены тобой. Что видят — «Права → Гости»", test: u => !u.owner && u.status === "approved" && (!u.role || isVipRole(u.role)) },
  closed: { icon: "🚫", title: "Доступ закрыт", hint: "Бот им ничего не показывает", test: u => u.status === "rejected" },
};
async function renderAdmin() {
  setHead("Админ");
  if (venue() && mod("schedule") && S.schedEdOk === undefined) S.schedEdOk = LS.get("schedEdOk") === true;
  const probe = venue() && mod("schedule") && !S.schedEdProbed;
  fresh("adm", "admin_overview", {}, d => { S.adm = d; drawAdminHome(); });
  if (tasksOn() && modOn("shiftflow")) rd("admin_inbox", {}, { live: true }).then(d => { (S.inb = S.inb || { open: null }).d = d; if (view.dataset.s === "renderAdmin" && S.adm) drawAdminHome(); }).catch(() => {});  // счётчик на плитке
  // правка графика — только у заведений с шаблонной таблицей: ответ-ошибка — пункт не показываем
  if (probe) {
    S.schedEdProbed = true;
    api("admin_sched", { offset: 0 }).then(() => true, e => (e && e.status ? false : null)).then(ok => {  // нет связи — оставляем как было
      if (ok === null) return;
      LS.set("schedEdOk", ok);
      if (ok !== S.schedEdOk) { S.schedEdOk = ok; if (view.dataset.s === "renderAdmin" && S.adm) drawAdminHome(); }
    });
  }
}
function drawAdminHome() {
  const a = S.adm, n = c => a.users.filter(ADMIN_CATS[c].test).length;
  const t = (act, key, icon, title, sub, warn) => `<div class="tile" data-act="${act}" data-c="${key}">
    <div class="ticon">${icon}</div><div class="t">${title}</div><div class="muted small">${sub}</div>${warn ? '<span class="dotwarn"></span>' : ""}</div>`;
  view.innerHTML = `<div class="tiles">
    ${(() => { const p = a.users.filter(u => !u.owner && u.status === "pending").length;
      return t("aCat", "users", ADMIN_CATS.users.icon, ADMIN_CATS.users.title, p ? `<b>${p}</b> ${plural(p, "заявка", "заявки", "заявок")}` : `${n("users")} чел.`, p > 0); })()}
    ${t("aCat", "staff", ADMIN_CATS.staff.icon, "Сотрудники", `${n("staff")} чел.`)}
    ${(() => { const nw = a.users.filter(u => ADMIN_CATS.plain.test(u) && u.new).length;
      return t("aCat", "plain", ADMIN_CATS.plain.icon, ADMIN_CATS.plain.title, nw ? `<b>${nw}</b> новых · всего ${n("plain")}` : `${n("plain")} чел.`, nw > 0); })()}
    ${t("aCat", "guests", ADMIN_CATS.guests.icon, guestPlural(), `${n("guests")} чел.`)}
    ${t("aCat", "closed", ADMIN_CATS.closed.icon, "Доступ закрыт", `${n("closed")} чел.`)}
    ${mod("checkin") && cfg().counters.length ? t("aSec", "counters", "🥃", "Счётчики", h(cfg().counters.map(c => c.title).join(", "))) : ""}
    ${mod("tips") || mod("salary") || mod("waiters") ? t("aSec", "money", "💰", "Деньги", "Выплаты, зарплаты, Нетмонет") : ""}
    ${mod("menu") ? t("aSec", "menu", "🍽", "Меню", venue() ? "Править и скрывать позиции" : "Скрыть разделы и позиции") : ""}
    ${venue() && mod("tk") ? t("aSec", "tk", "📋", split() ? "Все рецепты" : "Техкарты", split() ? "Как в таблице, по листам" : "Править рецепты и заготовки") : ""}
    ${venue() && mod("schedule") && S.schedEdOk ? t("aSec", "sched", "🗓", "График · Править смены", "Смены, люди, шаблоны") : ""}
    ${modOn("shiftflow") ? t("aSec", "inbox", "📥", tasksOn() ? "Задачи на смену" : "Входящие", tasksOn() ? tsStub() : "Раздать задачи на смену", tasksOn() && S.inb && S.inb.d && tsOver(S.inb.d) > 0) + t("aSec", "flowEd", "🧭", "Шаги смены", "Приход, открытие, закрытие") : ""}
    ${t("aSec", "settings", "🛠", "Настройки бара", "Название, разделы, роли")}
    ${t("aSec", "data", "⚙️", "Данные", a.bot_online ? "бот на связи" : "бот не на связи", !a.bot_online)}
  </div>`;
}
ACT.aCat = ds => push(() => renderAdminList(ds.c));
ACT.aSec = ds => push(ds.c === "money" ? renderAdminMoney : ds.c === "counters" ? renderAdminCounters : ds.c === "menu" ? renderAdminMenu : ds.c === "tk" ? renderAdminTk : ds.c === "sched" ? renderSchedEd
  : ds.c === "inbox" ? renderInbox : ds.c === "flowEd" ? renderFlowEd : ds.c === "settings" ? renderAdminSettings : renderAdminData);

// ---------- админка: график смен ----------
// Лист месяца целиком в памяти (S.se.d); правка клетки сразу видна на экране, на сервер уходит пакетом через 600 мс (op cells).
// Не сохранилось — откат и тост. Структура (люди, разделы, шаблоны) — отдельные запросы без накопления.
const SE_WAIT = 600;
const SE_OFF = /^(0|-|—|в|вых|выходной)$/i;
const seIsOff = v => !v || SE_OFF.test(String(v).trim());
const sePad = n => String(n).padStart(2, "0");
const seWeekend = w => w === "Сб" || w === "Вс";
/** «15:00-01:00» → «15–01» для узкой клетки; всё остальное как есть. */
function seShort(v) {
  const m = /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/.exec(v || "");
  return m ? `${m[1]}${m[2] === "00" ? "" : ":" + m[2]}–${m[3]}${m[4] === "00" ? "" : ":" + m[4]}` : String(v || "");
}
function seOff() { const t = dt(S.me.today), se = S.se; return (se.y - t.getFullYear()) * 12 + se.m - (t.getMonth() + 1); }
function seIso(day) { return `${S.se.y}-${sePad(S.se.m)}-${sePad(day)}`; }
function sePersonAt(row) {
  for (const sc of S.se.d.sections) { const p = sc.people.find(x => x.row === row); if (p) return p; }
  return null;
}
function seSecAt(row) { return S.se.d.sections.find(x => x.row === row) || null; }
const seTop = () => view.dataset.s === "renderSchedEd";
/** Кеш графика у сотрудников: после правки сбрасываем, чтобы «График» и главная взяли свежее. */
function seDropCaches() {
  S.schedData = null;
  for (let o = -3; o <= 3; o++) LS.set("sch" + o, null);
  LS.set("dash", null);
}
function seStat(t) { const se = S.se; if (t !== undefined) se.stat = t; const el = $("#seStat"); if (el) el.textContent = se.stat || ""; }
const seSleep = ms => new Promise(r => setTimeout(r, ms));
async function seIdle() {  // дождаться, пока накопленное уйдёт на сервер
  const se = S.se;
  clearTimeout(se.t);
  for (let i = 0; i < 100 && (se.busy || se.q.size); i++) { if (!se.busy) await seFlush(); else await seSleep(80); }
}

async function renderSchedEd() {
  setHead("График", cards() ? "правка · сохраняется сразу" : "править смены");
  if (cards()) $("#headAct").innerHTML = ED_DONE;
  const se = S.se = S.se || { y: 0, m: 0, view: wide() ? "table" : "days", day: 0, sel: new Set(), pick: false, q: new Map(), stat: "", busy: false };
  if (S.seGo) { Object.assign(se, S.seGo, { sel: new Set(), pick: false, stat: "" }); S.seGo = null; }  // открыли из «Графика» — тот же месяц и день
  if (!se.y) { const t = dt(S.me.today); se.y = t.getFullYear(); se.m = t.getMonth() + 1; }
  if (!se.d || se.d.year !== se.y || se.d.month !== se.m) loading();
  if (se.d && se.d.year === se.y && se.d.month === se.m && se.q.size) return drawSchedEd();  // вернулись с другого экрана, а правки ещё уходят
  try {
    const [dd, rr] = await Promise.all([api("admin_sched", { year: se.y, month: se.m }), api("admin_sched_rules", { year: se.y, month: se.m }).catch(() => null)]);
    se.d = dd; se.rules = rr;  // правил нет (не прочитались) — просто без счёта «нужно/стоит»
  } catch (e) { return fail(e); }
  seReapply();
  drawSchedEd();
}
/** После свежей загрузки поверх кладём то, что ещё не ушло на сервер. */
function seReapply() {
  const se = S.se;
  se.q.forEach(c => { const p = sePersonAt(c.row); if (p) { if (c.value) p.shifts[c.day] = c.value; else delete p.shifts[c.day]; } });
}

function drawSchedEd() {
  if (!seTop()) return;
  const se = S.se, d = se.d, off = seOff();
  const keep = { y: window.scrollY, x: ($(".sewrap") || {}).scrollLeft || 0, sx: ($(".sedays") || {}).scrollLeft || 0 };
  const nav = `<div class="monthnav"><button data-act="seMonth" data-d="-1" ${off <= -1 ? "disabled" : ""} aria-label="Раньше">‹</button>
    <b>${MONTHS[d.month - 1]} ${d.year}</b><button data-act="seMonth" data-d="1" ${off >= 2 ? "disabled" : ""} aria-label="Позже">›</button></div>`;
  if (!d.exists) {
    view.innerHTML = nav + `<div class="card">${empty("🗓", `В таблице графика нет листа «${h(d.title)}»`)}
      ${d.prev_exists ? `<label class="row" style="gap:8px;margin:6px 0"><input type="checkbox" id="seCopy" checked> Перенести людей и разделы из прошлого месяца (смены пустые)</label>` : ""}
      <button class="btn" data-act="seCreate">Создать лист «${h(d.title)}»</button></div>`;
    return;
  }
  if (!se.day || se.day > d.days) { const t = dt(S.me.today); se.day = t.getFullYear() === d.year && t.getMonth() + 1 === d.month ? t.getDate() : 1; }
  const cnt = se.sel.size;
  view.innerHTML = nav + `<div class="seg"><button data-act="seView" data-v="days" class="${se.view === "days" ? "on" : ""}">По дням</button>
      <button data-act="seView" data-v="table" class="${se.view === "table" ? "on" : ""}">Таблица</button></div>
    <div class="row between small" style="margin:0 4px 8px;gap:8px;flex-wrap:wrap">
      <span class="row" style="gap:6px"><button class="btn ghost sm" data-act="sePeople">👥 Люди</button><button class="btn ghost sm" data-act="sePresets">⏱ Шаблоны</button><button class="btn ghost sm" data-act="seRules">📋 Правила</button>
        ${se.view === "table" ? `<button class="btn ${se.pick ? "" : "ghost"} sm" data-act="sePickMode">${se.pick ? "Готово" : "Выделить"}</button>` : ""}</span>
      <span class="muted" id="seStat">${h(se.stat || "")}</span></div>
    ${se.view === "table" ? seTable(d, se) : seDays(d, se)}
    ${se.view === "table" && se.pick ? `<div class="sebar"><span><b>${cnt}</b> ${plural(cnt, "клетка", "клетки", "клеток")}</span>
      <button class="btn sm" data-act="seSelSet" ${cnt ? "" : "disabled"}>Смена…</button>
      <button class="btn ghost sm" data-act="seSelOff" ${cnt ? "" : "disabled"}>Выходной</button>
      <button class="btn ghost sm" data-act="seSelClear" ${cnt ? "" : "disabled"}>Снять</button></div>` : ""}`;
  const w = $(".sewrap"), sd = $(".sedays");
  if (w) w.scrollLeft = keep.x;
  if (sd) sd.scrollLeft = keep.sx;
  window.scrollTo(0, keep.y);
  if (!w && sd) { const on = sd.querySelector(".seday.sel"); if (on && !keep.sx) sd.scrollLeft = Math.max(0, on.offsetLeft - sd.clientWidth / 2 + on.offsetWidth / 2); }
}

/** Таблица: люди × дни, имена закреплены слева. */
function seTable(d, se) {
  const td = seTodayDay(d);
  let head = `<tr><th class="sename">${h(d.title)}</th>`;
  for (let i = 1; i <= d.days; i++) {
    const wd = d.wd[i - 1];
    head += `<th class="${seWeekend(wd) ? "we" : ""} ${i === td ? "td" : ""}" ${se.pick ? `data-act="seColHead" data-day="${i}"` : ""}><b>${i}</b><small>${wd}</small></th>`;
  }
  let body = "";
  for (const sc of d.sections) {
    body += `<tr class="sesec"><th class="sename">${h(sc.name)}</th><td colspan="${d.days}"></td></tr>`;
    const sum = seSumRow(d, sc, td);
    for (const p of sc.people) {
      body += `<tr><th class="sename" ${se.pick ? `data-act="seRowHead" data-row="${p.row}"` : ""}>${h(p.free ? "· " + p.name : p.name)}</th>`;
      for (let i = 1; i <= d.days; i++) {
        const v = p.shifts[i] || "", wd = d.wd[i - 1], on = se.sel.has(p.row + ":" + i);
        body += `<td class="secell ${v ? (seIsOff(v) ? "off" : "on") : ""} ${seWeekend(wd) ? "we" : ""} ${i === td ? "td" : ""} ${on ? "pick" : ""}" data-act="seCell" data-row="${p.row}" data-day="${i}"
          title="${h(v)}">${v ? h(seShort(v)) : ""}</td>`;
      }
      body += `</tr>`;
    }
    body += sum;
  }
  return `<div class="sewrap"><table class="setbl"><thead>${head}</thead><tbody>${body}</tbody></table></div>
    <div class="muted small" style="margin:6px 4px 0">${se.pick ? "Нажимай на клетки, имена и числа — выделение. Потом «Смена…» или «Выходной»." : "Нажми на клетку — выбрать смену. Долгое нажатие — выделить несколько."}</div>`;
}
// --- «нужно / стоит» по правилам графика (se.rules из admin_sched_rules) ---
const SE_WD = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
/** Название раздела для сравнения с правилами — так же, как в автозаполнении. */
const srKey = s => seNorm(s).replace(/[^a-zа-я0-9 ]/g, "");
function seShiftKey(s) {
  const m = /^(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})$/.exec(String(s || "").trim());
  return m ? `${sePad(+m[1])}:${m[2]}-${sePad(+m[3])}:${m[4]}` : seNorm(s).replace(/\s+/g, "");
}
/** Сколько человек нужно разделу в этот день: сумма по сменам, особые даты заменяют; null — правил для раздела нет. */
function seNeed(secName, day) {
  const r = S.se.rules, d = S.se.d;
  if (!r || !d) return null;
  const key = srKey(secName), w = SE_WD.indexOf(d.wd[day - 1]);
  const list = r.shifts.filter(x => srKey(x.section) === key).map(x => ({ shift: x.shift, need: x.need[w] || 0 }));
  let any = list.length > 0;
  (r.special || []).forEach(sp => {
    if (sp.d !== day || sp.m !== d.month || (sp.y && sp.y !== d.year) || srKey(sp.section) !== key) return;
    any = true;
    const hit = list.find(x => seShiftKey(x.shift) === seShiftKey(sp.shift));
    if (hit) hit.need = sp.need; else list.push({ shift: sp.shift, need: sp.need });
  });
  return any ? list.reduce((a, x) => a + x.need, 0) : null;
}
function seCover(sc, day) {
  const need = seNeed(sc.name, day);
  return need === null ? null : { need, have: sc.people.filter(p => !seIsOff(p.shifts[day])).length };
}
function seCovHtml(c) {
  const cls = c.have < c.need ? "low" : c.have > c.need ? "over" : "";
  return `<span class="secov ${cls}" title="стоит ${c.have}, нужно ${c.need}">${c.have}/${c.need}</span>`;
}
/** Строка-итог под разделом в таблице: «стоит/нужно» по дням. Нет правил у раздела — пусто. */
function seSumRow(d, sc, td) {
  let cells = "", any = false;
  for (let i = 1; i <= d.days; i++) {
    const c = seCover(sc, i);
    if (c && (c.need || c.have)) { any = true; cells += `<td class="${i === td ? "td" : ""}">${seCovHtml(c)}</td>`; }
    else cells += `<td class="${i === td ? "td" : ""}"></td>`;
  }
  return any ? `<tr class="sesum"><th class="sename" title="стоит / нужно по правилам">стоит / нужно</th>${cells}</tr>` : "";
}
function seTodayDay(d) { const t = dt(S.me.today); return t.getFullYear() === d.year && t.getMonth() + 1 === d.month ? t.getDate() : 0; }

/** По дням: лента чисел и список людей выбранного дня. */
function seDays(d, se) {
  const td = seTodayDay(d), day = se.day;
  let strip = "";
  for (let i = 1; i <= d.days; i++) {
    const wd = d.wd[i - 1], has = d.sections.some(sc => sc.people.some(p => !seIsOff(p.shifts[i])));
    const low = cards() && i >= td && seOff() >= 0 && d.sections.some(sc => { const c = seCover(sc, i); return c && c.have < c.need; });  // по правилам графика людей не хватает
    strip += `<button class="seday ${i === day ? "sel" : ""} ${i === td ? "td" : ""} ${seWeekend(wd) ? "we" : ""}" data-act="seDay" data-i="${i}"><small>${wd}</small><b>${i}</b><i class="${low ? "low" : has ? "has" : ""}"></i></button>`;
  }
  let html = `<div class="sedays">${strip}</div><div class="card"><h3>${human(seIso(day))}</h3>`;
  if (!d.sections.some(sc => sc.people.length)) html += `<div class="muted small">Людей в графике нет — добавь их в «👥 Люди».</div>`;
  for (const sc of d.sections) {
    if (!sc.people.length) continue;
    const n = sc.people.filter(p => !seIsOff(p.shifts[day])).length;
    const cov = seCover(sc, day);
    html += `<div class="muted small" style="margin-top:10px">${h(sc.name)} · ${n} на смене${cov ? ` · по правилам ${seCovHtml(cov)}` : ""}</div><div class="list">`;
    for (const p of sc.people) {
      const v = p.shifts[day] || "", off = seIsOff(v);
      html += `<div class="item tap" data-act="seCell" data-row="${p.row}" data-day="${day}"><div class="grow"><div class="t">${h(p.name)}</div></div>
        <span class="seval ${off ? "off" : ""}">${off ? "выходной" : h(v)}</span></div>`;
    }
    html += `</div>`;
  }
  return html + `</div>`;
}

ACT.seMonth = async (ds, el) => {
  el.disabled = true;
  await seIdle();
  const se = S.se, t = new Date(se.y, se.m - 1 + Number(ds.d), 1);
  se.y = t.getFullYear(); se.m = t.getMonth() + 1; se.sel = new Set(); se.pick = false; se.d = null; se.day = 0;
  renderSchedEd();
};
ACT.seView = ds => { S.se.view = ds.v; S.se.pick = false; S.se.sel = new Set(); drawSchedEd(); };
ACT.seDay = ds => { S.se.day = Number(ds.i); drawSchedEd(); };
ACT.sePickMode = () => { const se = S.se; se.pick = !se.pick; se.sel = new Set(); drawSchedEd(); };
ACT.seSelClear = () => { S.se.sel = new Set(); drawSchedEd(); };
ACT.seColHead = ds => {
  const se = S.se, day = Number(ds.day), keys = se.d.sections.flatMap(sc => sc.people.map(p => p.row + ":" + day));
  const all = keys.every(k => se.sel.has(k));
  keys.forEach(k => all ? se.sel.delete(k) : se.sel.add(k));
  drawSchedEd();
};
ACT.seRowHead = ds => {
  const se = S.se, row = Number(ds.row), keys = [];
  for (let i = 1; i <= se.d.days; i++) keys.push(row + ":" + i);
  const all = keys.every(k => se.sel.has(k));
  keys.forEach(k => all ? se.sel.delete(k) : se.sel.add(k));
  drawSchedEd();
};
ACT.seCell = (ds, el, e) => {
  const se = S.se;
  if (se.noClick) { se.noClick = false; return; }  // после долгого нажатия
  const row = Number(ds.row), day = Number(ds.day);
  if (se.pick && se.view === "table") {
    const k = row + ":" + day;
    if (se.sel.has(k)) se.sel.delete(k); else se.sel.add(k);
    return drawSchedEd();
  }
  sePicker([{ row, day }]);
};
ACT.seSelSet = () => { const t = seSelTargets(); if (t.length) sePicker(t); };
ACT.seSelOff = () => { const t = seSelTargets(); if (t.length) seApply(t, ""); };
function seSelTargets() { return [...S.se.sel].map(k => { const [r, d] = k.split(":"); return { row: Number(r), day: Number(d) }; }).filter(t => sePersonAt(t.row)); }
// долгое нажатие на клетку таблицы — режим выделения
(() => {
  let timer = null, sx = 0, sy = 0;
  const stop = () => { clearTimeout(timer); timer = null; };
  view.addEventListener("pointerdown", e => {
    const c = e.target.closest(".secell");
    if (!c || !S.se || !seTop()) return;
    sx = e.clientX; sy = e.clientY;
    timer = setTimeout(() => {
      timer = null;
      const se = S.se; se.pick = true; se.noClick = true; se.sel.add(c.dataset.row + ":" + c.dataset.day);
      haptic("medium"); drawSchedEd();
      setTimeout(() => { if (S.se) S.se.noClick = false; }, 400);
    }, 520);
  });
  view.addEventListener("pointermove", e => { if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) stop(); });
  ["pointerup", "pointercancel", "pointerleave", "scroll"].forEach(n => view.addEventListener(n, stop, true));
})();

// --- выбор смены ---
const seNorm = v => String(v || "").trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
/** Шаблоны раздела: свои, иначе частые смены раздела из листа (общего списка в интерфейсе нет). */
function sePresetsOf(name) {
  const d = S.se.d, by = d.presets_by_section || {};
  const k = Object.keys(by).find(x => seNorm(x) === seNorm(name));
  return k && by[k].length ? by[k] : d.presets || [];
}
/** Группы шаблонов для выбранных клеток: по разделам тех, кого выделили (без повторов). */
function sePresetGroups(targets) {
  const seen = new Set(), out = [];
  targets.forEach(t => {
    const sc = S.se.d.sections.find(x => x.people.some(p => p.row === t.row));
    if (!sc || seen.has(sc.row)) return;
    seen.add(sc.row); out.push({ name: sc.name, list: sePresetsOf(sc.name) });
  });
  return out.length ? out : [{ name: "", list: S.se.d.presets || [] }];
}
function sePicker(targets) {
  const se = S.se, d = se.d, one = targets.length === 1;
  const p0 = sePersonAt(targets[0].row);
  if (!p0) return toast("График изменился — обнови экран");
  const cur = one ? (p0.shifts[targets[0].day] || "") : "";
  const groups = sePresetGroups(targets);
  se.pk = { targets, wd: new Set(), groups };
  const title = one ? `${p0.name} · ${human(seIso(targets[0].day))}` : `Выбрано ${targets.length} ${plural(targets.length, "клетка", "клетки", "клеток")}`;
  const [a, b] = /^(\d{2}:\d{2})-(\d{2}:\d{2})$/.test(cur) ? cur.split("-") : ["15:00", "01:00"];
  const bg = document.createElement("div");
  bg.id = "sePick"; bg.className = "sebg";
  bg.innerHTML = `<div class="sesheet" role="dialog" aria-label="Смена"><div class="row between"><h3 style="margin:0">${h(title)}</h3>
      <button class="btn ghost sm" data-act="sePickClose" aria-label="Закрыть">✕</button></div>
    ${one ? `<div class="muted small" style="margin:2px 0 8px">Сейчас: ${cur ? h(cur) : "пусто"}</div>` : `<div style="height:8px"></div>`}
    ${groups.length > 1 ? groups.map((g, gi) => `<div class="muted small" style="margin:6px 0 2px">${h(g.name)}</div>
      <div class="sechips">${g.list.map((v, i) => `<button class="chip" data-act="sePickVal" data-g="${gi}" data-i="${i}">${h(v)}</button>`).join("") || `<span class="muted small">Шаблонов нет</span>`}</div>`).join("")
      + `<div class="sechips" style="margin-top:6px"><button class="chip" data-act="sePickVal" data-i="-1">Выходной</button></div>`
      : `<div class="sechips">${groups[0].list.map((v, i) => `<button class="chip ${v === cur ? "on" : ""}" data-act="sePickVal" data-g="0" data-i="${i}">${h(v)}</button>`).join("")}
      <button class="chip" data-act="sePickVal" data-i="-1">Выходной</button></div>`}
    <label class="l">Своё время</label>
    <div class="row" style="gap:8px">${timeSel("seA", a)}<span>–</span>${timeSel("seB", b)}<button class="btn sm" data-act="sePickTime">Поставить</button></div>
    <label class="l" for="seTxt">Или текст (до 40 символов)</label>
    <div class="row" style="gap:8px"><input class="f" id="seTxt" maxlength="40" autocomplete="off" placeholder="например, отпуск"><button class="btn sm" data-act="sePickText">Поставить</button></div>
    ${one ? `<label class="l">Повторить по дням недели (весь месяц)</label>
      <div class="sechips">${["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map(w => `<button class="chip" data-act="sePickWd" data-w="${w}">${w}</button>`).join("")}</div>` : ""}</div>`;
  bg.addEventListener("click", e => { if (e.target === bg) sePickClose(); else onAct(e); });
  document.body.appendChild(bg);
}
function sePickClose() { const el = $("#sePick"); if (el) el.remove(); if (S.se) S.se.pk = null; }
ACT.sePickClose = sePickClose;
ACT.sePickWd = (ds, el) => { const w = S.se.pk.wd; if (w.has(ds.w)) w.delete(ds.w); else w.add(ds.w); el.classList.toggle("on", w.has(ds.w)); };
ACT.sePickVal = ds => { const i = Number(ds.i); sePickDone(i < 0 ? "" : S.se.pk.groups[Number(ds.g || 0)].list[i]); };
ACT.sePickTime = () => sePickDone(`${timeVal("seA")}-${timeVal("seB")}`);
ACT.sePickText = () => { const v = $("#seTxt").value.trim(); if (!v) return toast("Впиши текст или нажми «Выходной»"); sePickDone(v); };
function sePickDone(value) {
  const se = S.se, pk = se.pk;
  if (!pk) return;
  let targets = pk.targets.slice();
  if (targets.length === 1 && pk.wd.size) {  // «каждый пн/ср»: все такие дни месяца у этого человека
    const row = targets[0].row, ex = new Set([targets[0].day]);
    for (let i = 1; i <= se.d.days; i++) if (pk.wd.has(se.d.wd[i - 1])) ex.add(i);
    targets = [...ex].map(day => ({ row, day }));
  }
  sePickClose();
  se.sel = new Set(); se.pick = false;
  seApply(targets, value);
}
/** Поставить значение в клетки: сразу на экране, на сервер — пакетом. */
function seApply(targets, value, back1) {
  const se = S.se;
  value = String(value || "").trim();
  let n = 0;
  const undo = [], y = se.y, m = se.m;
  targets.forEach(t => {
    const p = sePersonAt(t.row);
    if (!p) return;
    const key = t.row + ":" + t.day, old = p.shifts[t.day] || "", q = se.q.get(key);
    if (old === value) return;
    se.q.set(key, { row: t.row, was: p.name, day: t.day, value, prev: q ? q.prev : old });
    if (value) p.shifts[t.day] = value; else delete p.shifts[t.day];
    n++;
    undo.push({ row: t.row, name: p.name, day: t.day, old });
  });
  se.sel = new Set(); se.pick = false;
  drawSchedEd();
  if (n && cards() && !back1) {
    const o = undo[0], text = value ? seShort(value) : "выходной";
    toastUndo(n === 1 ? `${o.name}, ${o.day} ${MGEN[m - 1]}: ${text}` : `${n} ${plural(n, "смена", "смены", "смен")}: ${text}`, () => {
      if (S.se.y !== y || S.se.m !== m) return toast("Вернись в тот же месяц и поправь смену");
      const by = new Map();  // прежние значения могли быть разными
      undo.forEach(u => { const p = sePersonAt(u.row); if (p && p.name === u.name) by.set(u.old, [...(by.get(u.old) || []), { row: u.row, day: u.day }]); });
      by.forEach((list, old) => seApply(list, old, true));
    });
  }
  if (n) { seStat("Сохраняю…"); clearTimeout(se.t); se.t = setTimeout(seFlush, SE_WAIT); }
}
async function seFlush() {
  const se = S.se;
  if (!se || !se.q.size) return;
  if (se.busy) { clearTimeout(se.t); se.t = setTimeout(seFlush, 200); return; }
  se.t = null;
  const batch = [...se.q.values()], y = se.y, m = se.m;
  se.q = new Map(); se.busy = true;
  try {
    const r = await api("admin_sched_save", { op: "cells", year: y, month: m, changes: batch.map(c => ({ row: c.row, was: c.was, day: c.day, value: c.value })) });
    seDropCaches();
    if (se.y === y && se.m === m && !se.q.size) se.d = r;
    seStat("Сохранено ✓");
    if (cards() && S.tab === "schedule" && !S.stack.length) renderSchedule();  // вернулись, не дождавшись записи, — показать новое
  } catch (e) {
    toast(e.message);
    seStat("Не сохранилось");
    if (se.y === y && se.m === m) {  // откат: берём то, что сейчас в таблице, и кладём поверх то, что ещё не отправляли
      batch.forEach(c => { const p = sePersonAt(c.row); if (p && !se.q.has(c.row + ":" + c.day)) { if (c.prev) p.shifts[c.day] = c.prev; else delete p.shifts[c.day]; } });
      try { se.d = await api("admin_sched", { year: y, month: m }); seReapply(); } catch (e2) { /* останется откат на месте */ }
    }
  } finally { se.busy = false; }
  if (se.q.size && !se.t) se.t = setTimeout(seFlush, SE_WAIT);
  drawSchedEd();
}

// --- лист месяца ---
async function seCall(body, el) {
  const se = S.se;
  await seIdle();
  if (el) el.disabled = true;
  try {
    const r = await api("admin_sched_save", { year: se.y, month: se.m, ...body });
    seDropCaches();
    se.d = r;
    return r;
  } catch (e) { toast(e.message); if (el) el.disabled = false; return null; }
}
ACT.seCreate = async (ds, el) => {
  const copy = $("#seCopy") ? $("#seCopy").checked : false;
  const r = await seCall({ op: "create_month", copy_people: copy }, el);
  if (r) { toast("Лист создан"); drawSchedEd(); }
};

// --- люди и разделы ---
function renderSchedPeople() {
  const se = S.se, d = se.d;
  setHead("Люди и разделы", `${MONTHS[d.month - 1]} ${d.year}`);
  view.innerHTML = d.sections.map(sc => `<div class="card"><div class="row between" style="gap:8px"><h3 style="margin:0">${h(sc.name)}</h3>
      <span class="row" style="gap:6px"><button class="btn ghost sm" data-act="seSecEdit" data-row="${sc.row}" aria-label="Раздел">✏️</button>
        <button class="btn ghost sm" data-act="seAddPerson" data-sec="${sc.row}">＋ Человек</button></span></div>
      <div class="list" style="margin-top:6px">${sc.people.length ? sc.people.map(p => `<div class="item tap chev" data-act="sePerson" data-row="${p.row}">
        <div class="grow"><div class="t">${h(p.name)}</div><div class="s">${p.free ? "строка раздела со сменами" : p.phone ? h(p.phone) : "без телефона"}</div></div></div>`).join("")
        : `<div class="muted small" style="padding:8px 14px">Раздел пустой</div>`}</div></div>`).join("")
    + (() => {
      const miss = (d.roles || []).filter(r => !r.section);
      return miss.length ? `<div class="card"><h3 style="margin:0 0 2px">Позиции без раздела в графике</h3>
        <div class="muted small" style="margin-bottom:8px">Роли сотрудников, для которых в листе этого месяца ещё нет раздела.</div>
        <div class="sechips">${miss.map(r => `<button class="btn ghost sm" data-act="seRoleSec" data-role="${h(r.role)}">＋ ${h(seRoleSecName(r.role))}</button>`).join("")}</div></div>` : "";
    })()
    + `<button class="btn ghost" data-act="seAddSec">＋ Раздел</button>
    <div class="muted small" style="margin:8px 4px">Люди добавляются в лист этого месяца. В следующий месяц они переедут, когда создашь лист кнопкой «Создать лист».</div>`;
}
ACT.sePeople = () => push(renderSchedPeople);
/** Название раздела для роли — как на сервере (schedRoleSectionName_). */
function seRoleSecName(role) {
  const t = String(role || "").trim();
  const u = t.charAt(0).toUpperCase() + t.slice(1);
  return /(ер|ор|ант|мен)$/i.test(u) ? u + "ы" : u;
}
ACT.seRoleSec = async (ds, el) => {
  const r = await seCall({ op: "add_section", name: seRoleSecName(ds.role) }, el);
  if (r) { toast("Раздел добавлен"); renderSchedPeople(); }
};
ACT.sePerson = ds => {
  const row = Number(ds.row), p = sePersonAt(row), sc = S.se.d.sections.find(x => x.people.some(q => q.row === row));
  if (!p) return toast("График изменился — обнови экран");
  S.sp = { row, was: p.name, free: p.free, sec: sc.row, secName: sc.name, v: { name: p.name, phone: p.phone } };
  push(renderSchedPerson);
};
ACT.seAddPerson = ds => {
  const sc = seSecAt(Number(ds.sec));
  S.sp = { row: 0, was: "", sec: sc.row, secName: sc.name, v: { name: "", phone: "" } };
  push(renderSchedPerson);
};
function renderSchedPerson() {
  const sp = S.sp, d = S.se.d, sc = seSecAt(sp.sec);
  setHead(sp.row ? "Человек" : "Новый человек", sp.secName);
  const have = new Set(d.sections.flatMap(s => s.people.map(p => normN(p.name))));
  const users = sp.row ? [] : d.users.filter(u => !have.has(normN(u.name)));
  const idx = sc ? sc.people.findIndex(p => p.row === sp.row) : -1;
  view.innerHTML = `<div class="card">
    ${users.length ? `<label class="l" for="spUser">Сотрудник из приложения</label>
      <select class="f" id="spUser"><option value="">— выбрать или впиши имя ниже —</option>${users.map((u, i) => `<option value="${i}">${h(u.name)}${u.role ? " · " + h(u.role) : ""}</option>`).join("")}</select>` : ""}
    ${sp.row ? "" : `<label class="l" for="spSec">Раздел</label>
      <select class="f" id="spSec">${d.sections.map(s => `<option value="${s.row}" ${s.row === sp.sec ? "selected" : ""}>${h(s.name)}</option>`).join("")}</select>`}
    <label class="l" for="spName">Имя в графике</label>
    <input class="f" id="spName" maxlength="80" autocomplete="off" placeholder="Фамилия Имя" value="${h(sp.v.name)}">
    ${sp.free ? "" : `<label class="l" for="spPhone">Телефон (можно не указывать)</label>
    <input class="f" id="spPhone" maxlength="30" inputmode="tel" autocomplete="off" placeholder="+7 900 000-00-00" value="${h(sp.v.phone)}">`}
    <div class="row" style="margin-top:12px;gap:8px"><button class="btn" data-act="spSave">Сохранить</button>
      ${sp.row && !sp.free ? `<button class="btn ghost sm" data-act="spMove" data-d="-1" ${idx <= 0 ? "disabled" : ""} aria-label="Выше">↑</button>
        <button class="btn ghost sm" data-act="spMove" data-d="1" ${idx < 0 || idx >= sc.people.length - 1 ? "disabled" : ""} aria-label="Ниже">↓</button>` : ""}</div>
    ${sp.row ? `<button class="btn danger" data-act="spDel">${sp.free ? "Убрать смены" : "Удалить из графика"}</button>
      <div class="muted small" style="margin-top:6px">${sp.free ? "Раздел останется, смены в его строке очистятся." : "Строка человека уйдёт из листа этого месяца вместе со сменами."}</div>` : ""}</div>`;
  const sel = $("#spUser");
  if (sel) sel.addEventListener("change", () => {
    const u = users[Number(sel.value)];
    if (!u) return;
    $("#spName").value = u.name;
    // раздел по умолчанию — по роли сотрудника; раздела нет — создадим при сохранении
    const ss = $("#spSec"), r = u.role && (d.roles || []).find(x => seNorm(x.role) === seNorm(u.role));
    if (ss && r) {
      const old = ss.querySelector('option[value="role"]'); if (old) old.remove();
      const own = r.section && d.sections.find(x => x.name === r.section);
      if (own) ss.value = String(own.row);
      else { const o = document.createElement("option"); o.value = "role"; o.textContent = `${seRoleSecName(u.role)} (новый раздел)`; ss.appendChild(o); ss.value = "role"; }
    }
    sp.userId = u.id;
  });
}
const normN = s => String(s || "").trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
ACT.spSave = async (ds, el) => {
  const sp = S.sp, name = $("#spName").value.trim(), phone = $("#spPhone") ? $("#spPhone").value.trim() : undefined;
  if (!name) return toast("Впиши имя");
  let body;
  if (sp.row) body = { op: "rename_person", row: sp.row, was: sp.was, name, ...(phone !== undefined ? { phone } : {}) };
  else {
    const v = $("#spSec") ? $("#spSec").value : String(sp.sec), sc = seSecAt(Number(v));
    body = v === "role" && sp.userId ? { op: "add_person", user_id: sp.userId, name, phone: phone || "" }  // раздела роли ещё нет — создаст сервер
      : { op: "add_person", section_row: sc ? sc.row : sp.sec, section_name: sc ? sc.name : sp.secName, name, phone: phone || "" };
  }
  const r = await seCall(body, el);
  if (r) { toast("Сохранено"); back(); }
};
ACT.spDel = async (ds, el) => {
  const sp = S.sp;
  if (!(await confirmBox(sp.free ? `Очистить смены в строке «${sp.was}»?` : `Удалить «${sp.was}» из графика этого месяца?`))) return;
  const r = await seCall({ op: "delete_person", row: sp.row, was: sp.was }, el);
  if (r) { toast("Удалено"); back(); }
};
ACT.spMove = async (ds, el) => {
  const sp = S.sp, dir = Number(ds.d), r = await seCall({ op: "move_person", row: sp.row, was: sp.was, dir }, el);
  if (!r) return;
  const sc = r.sections.find(x => x.row === sp.sec) || r.sections.find(x => x.people.some(p => p.name === sp.was)), np = sc && sc.people.find(p => p.name === sp.was);
  if (np) sp.row = np.row;
  toast("Порядок изменён");
  renderSchedPerson();
};
ACT.seSecEdit = ds => {
  const sc = seSecAt(Number(ds.row));
  S.ss = { row: sc.row, was: sc.name, empty: !sc.people.length };
  push(renderSchedSection);
};
ACT.seAddSec = () => { S.ss = { row: 0, was: "", empty: true }; push(renderSchedSection); };
function renderSchedSection() {
  const ss = S.ss;
  setHead(ss.row ? "Раздел" : "Новый раздел", "график");
  view.innerHTML = `<div class="card"><label class="l" for="ssName">Название</label>
    <input class="f" id="ssName" maxlength="80" autocomplete="off" placeholder="Например, Бармены" value="${h(ss.was)}">
    <button class="btn" data-act="ssSave" style="margin-top:12px">Сохранить</button>
    ${ss.row ? `<button class="btn danger" data-act="ssDel" ${ss.empty ? "" : "disabled"}>Удалить раздел</button>
      ${ss.empty ? "" : `<div class="muted small" style="margin-top:6px">Удалить можно только пустой раздел — сначала убери людей.</div>`}` : ""}</div>`;
}
ACT.ssSave = async (ds, el) => {
  const ss = S.ss, name = $("#ssName").value.trim();
  if (!name) return toast("Впиши название");
  const r = await seCall(ss.row ? { op: "rename_section", row: ss.row, was: ss.was, name } : { op: "add_section", name }, el);
  if (r) { toast("Сохранено"); back(); }
};
ACT.ssDel = async (ds, el) => {
  const ss = S.ss;
  if (!(await confirmBox(`Удалить раздел «${ss.was}»?`))) return;
  const r = await seCall({ op: "delete_section", row: ss.row, was: ss.was }, el);
  if (r) { toast("Удалено"); back(); }
};

// --- правила графика («📋 Правила») ---
// Лист «Правила графика» целиком: по карточке на раздел (смены × дни недели), особые даты, лимиты. Сохраняется одной кнопкой.
const SR_OWN = "__own__";
const srDate = x => `${sePad(x.d)}.${sePad(x.m)}${x.y ? "." + x.y : ""}`;
ACT.seRules = async () => {
  const se = S.se;
  await seIdle();
  loading();
  let r;
  try { r = await api("admin_sched_rules", { year: se.y, month: se.m }); } catch (e) { return fail(e); }
  se.rules = r;
  const secs = (r.sections || []).slice();
  [...r.shifts, ...r.special].forEach(x => { if (!secs.some(n => srKey(n) === srKey(x.section))) secs.push(x.section); });
  S.sr = { secs, graph: r.sections || [], presets: r.presets_by_section || {}, errors: r.errors || [],
    shifts: r.shifts.map(x => ({ section: x.section, shift: x.shift, need: x.need.slice(), allowOff: !!x.allowOff, own: false })),
    special: r.special.map(x => ({ date: srDate(x), section: x.section, shift: x.shift, need: x.need, allowOff: x.allowOff })),
    limits: { run: r.limits.run, week: r.limits.week } };
  push(renderSchedRules);
};
function srPresets(sec) {
  const sr = S.sr, key = srKey(sec), out = [];
  const g = Object.keys(sr.presets).find(k => srKey(k) === key);
  (g ? sr.presets[g] : []).forEach(v => out.push(v));
  sr.shifts.forEach(x => { if (srKey(x.section) === key && x.shift && !out.some(v => seShiftKey(v) === seShiftKey(x.shift))) out.push(x.shift); });
  return out;
}
/** Что сейчас введено на экране — в S.sr (перед перерисовкой и сохранением). */
function srSync() {
  const sr = S.sr;
  if (!sr || !$("#srBox")) return;
  document.querySelectorAll(".srrow").forEach(row => {
    const x = sr.shifts[Number(row.dataset.i)];
    if (!x) return;
    const sel = row.querySelector(".srsh"), own = row.querySelector(".srown");
    x.own = sel.value === SR_OWN;
    x.shift = x.own ? own.value.trim() : sel.value;
    row.querySelectorAll(".srn").forEach(inp => { x.need[Number(inp.dataset.w)] = inp.value; });
    x.allowOff = row.querySelector(".sroff").checked;
  });
  document.querySelectorAll(".srsp").forEach(row => {
    const x = sr.special[Number(row.dataset.i)];
    if (!x) return;
    x.date = row.querySelector(".srdt").value.trim(); x.section = row.querySelector(".srsc").value;
    x.shift = row.querySelector(".srshi").value.trim(); x.need = row.querySelector(".srnn").value;
    const o = row.querySelector(".srof").value; x.allowOff = o === "" ? null : o === "1";
  });
  if ($("#srRun")) { sr.limits.run = $("#srRun").value; sr.limits.week = $("#srWeek").value; }
}
function renderSchedRules() {
  const sr = S.sr;
  setHead("Правила графика", "сколько человек на смене");
  const noGraph = n => !sr.graph.some(g => srKey(g) === srKey(n));
  const wdHead = `<div class="srwd">${SE_WD.map(w => `<small class="${seWeekend(w) ? "we" : ""}">${w}</small>`).join("")}</div>`;
  const shiftRow = (x, i) => {
    const list = srPresets(x.section), own = x.own || !x.shift;
    return `<div class="srrow" data-i="${i}"><div class="row" style="gap:6px">
      <select class="f srsh" data-i="${i}">${list.map(v => `<option value="${h(v)}" ${!own && seShiftKey(v) === seShiftKey(x.shift) ? "selected" : ""}>${h(v)}</option>`).join("")}
        <option value="${SR_OWN}" ${own ? "selected" : ""}>✎ своя…</option></select>
      <input class="f srown" maxlength="40" autocomplete="off" placeholder="15:00-01:00" value="${h(x.shift)}" style="${own ? "" : "display:none"}">
      <button class="btn ghost sm" data-act="srDel" data-i="${i}" aria-label="Убрать смену">✕</button></div>
      <div class="srwd">${x.need.map((n, w) => `<input class="f srn" type="number" inputmode="numeric" min="0" max="20" data-w="${w}" value="${h(n)}" aria-label="${SE_WD[w]}">`).join("")}</div>
      <label class="row small" style="gap:8px;margin-top:6px"><input type="checkbox" class="sroff" ${x.allowOff ? "checked" : ""}> Давать выходной при нехватке</label></div>`;
  };
  const card = name => {
    const rows = sr.shifts.map((x, i) => srKey(x.section) === srKey(name) ? shiftRow(x, i) : "").join("");
    return `<div class="card"><h3 style="margin:0 0 2px">${h(name)}</h3>
      ${noGraph(name) ? `<div class="small" style="color:var(--warn);margin-bottom:6px">В графике этого месяца такого раздела нет</div>` : ""}
      ${rows ? wdHead + rows : `<div class="muted small" style="margin:4px 0 8px">Смен нет — раздел не заполняется автоматически.</div>`}
      <button class="btn ghost sm" data-act="srAdd" data-sec="${h(name)}">＋ Смена</button></div>`;
  };
  const allSecs = sr.secs;
  const spRow = (x, i) => {
    const secs = allSecs.some(n => n === x.section) ? allSecs : allSecs.concat([x.section]);
    return `<div class="srsp" data-i="${i}"><div class="row" style="gap:6px">
      <input class="f srdt" maxlength="10" autocomplete="off" placeholder="31.12" value="${h(x.date)}" style="width:92px;flex:none">
      <select class="f srsc">${secs.map(n => `<option ${n === x.section ? "selected" : ""}>${h(n)}</option>`).join("")}</select>
      <button class="btn ghost sm" data-act="srSpDel" data-i="${i}" aria-label="Убрать">✕</button></div>
      <div class="row" style="gap:6px;margin-top:6px"><input class="f srshi" maxlength="40" autocomplete="off" list="srDl${i}" placeholder="Смена" value="${h(x.shift)}">
        <datalist id="srDl${i}">${srPresets(x.section).map(v => `<option value="${h(v)}">`).join("")}</datalist>
        <input class="f srnn" type="number" inputmode="numeric" min="0" max="20" value="${h(x.need)}" style="width:64px;flex:none" aria-label="Сколько человек">
        <select class="f srof" style="width:auto;flex:none"><option value="" ${x.allowOff === null ? "selected" : ""}>выходной: как у смены</option>
          <option value="1" ${x.allowOff === true ? "selected" : ""}>выходной: да</option><option value="0" ${x.allowOff === false ? "selected" : ""}>выходной: нет</option></select></div></div>`;
  };
  view.innerHTML = `<div id="srBox">${sr.errors.length ? `<div class="card small" style="color:var(--danger)">${sr.errors.map(h).join("<br>")}</div>` : ""}
    <div class="muted small" style="margin:0 2px 8px">В каждой клетке — сколько человек нужно на смене в этот день недели. 0 — смены в этот день нет. «Выходной при нехватке»: если включено, пожелание выходного выполняем, даже если людей не хватит.</div>
    ${allSecs.map(card).join("")}
    <div class="card"><h3 style="margin:0 0 2px">Особые даты</h3>
      <div class="muted small" style="margin-bottom:8px">Заменяют число людей на смену в этот день (ДД.ММ, каждый год; с годом — только в этот год). 0 — смены нет.</div>
      ${sr.special.length ? sr.special.map(spRow).join("") : `<div class="muted small" style="margin-bottom:8px">Особых дат нет.</div>`}
      <button class="btn ghost sm" data-act="srSpAdd">＋ Особая дата</button></div>
    <div class="card"><h3 style="margin:0 0 6px">Лимиты на человека</h3>
      <div class="row between" style="gap:10px"><span>Смен подряд, не больше</span><input class="f" id="srRun" type="number" inputmode="numeric" min="1" max="20" style="width:70px" value="${h(sr.limits.run)}"></div>
      <div class="row between" style="gap:10px;margin-top:8px"><span>Смен в неделю, не больше</span><input class="f" id="srWeek" type="number" inputmode="numeric" min="1" max="20" style="width:70px" value="${h(sr.limits.week)}"></div></div>
    <button class="btn" data-act="srSave">Сохранить правила</button></div>`;
  view.querySelectorAll(".srsh").forEach(sel => sel.addEventListener("change", () => {
    const own = sel.closest(".srrow").querySelector(".srown");
    own.style.display = sel.value === SR_OWN ? "" : "none";
    if (sel.value === SR_OWN) own.focus();
  }));
  view.querySelectorAll(".srsc").forEach(sel => sel.addEventListener("change", () => {  // подсказки смен — под выбранный раздел
    const row = sel.closest(".srsp"), dl = row.querySelector("datalist");
    dl.innerHTML = srPresets(sel.value).map(v => `<option value="${h(v)}">`).join("");
  }));
}
ACT.srAdd = ds => {
  srSync();
  const sr = S.sr, first = srPresets(ds.sec)[0] || "";
  sr.shifts.push({ section: ds.sec, shift: first, need: [1, 1, 1, 1, 1, 1, 1], allowOff: false, own: !first });
  renderSchedRules();
};
ACT.srDel = ds => { srSync(); S.sr.shifts.splice(Number(ds.i), 1); renderSchedRules(); };
ACT.srSpAdd = () => {
  srSync();
  const sr = S.sr, sec = sr.secs[0] || "";
  sr.special.push({ date: "", section: sec, shift: srPresets(sec)[0] || "", need: 1, allowOff: null });
  renderSchedRules();
};
ACT.srSpDel = ds => { srSync(); S.sr.special.splice(Number(ds.i), 1); renderSchedRules(); };
ACT.srSave = async (ds, el) => {
  srSync();
  const sr = S.sr, num = v => String(v).trim() === "" ? 0 : Number(v);
  if (sr.shifts.some(x => !x.shift)) return toast("У смены не выбрано время");
  if (sr.special.some(x => !x.date || !x.shift)) return toast("В особой дате впиши дату и смену");
  el.disabled = true;
  try {
    const r = await api("admin_sched_rules_save", {
      shifts: sr.shifts.map(x => ({ section: x.section, shift: x.shift, need: x.need.map(num), allowOff: x.allowOff })),
      special: sr.special.map(x => ({ date: x.date, section: x.section, shift: x.shift, need: num(x.need), allowOff: x.allowOff })),
      limits: { run: num(sr.limits.run), week: num(sr.limits.week) } });
    S.se.rules = r; S.sr = null;
    toast("Правила сохранены");
    back();
  } catch (e) { toast(e.message); el.disabled = false; }
};

// --- шаблоны смен ---
ACT.sePresets = () => {
  const d = S.se.d, by = d.presets_by_section || {}, cs = d.presets_custom_sections || [];
  S.spr = {
    secs: d.sections.map(sc => ({ name: sc.name, list: (by[sc.name] || []).slice(), custom: cs.some(x => seNorm(x) === seNorm(sc.name)) })),
    common: { list: (d.presets || []).slice(), custom: !!d.presets_custom },
  };
  push(renderSchedPresets);
};
/** Карточка шаблонов: g — номер раздела, -1 — общие. */
function sprCard(c, g, title, hint, resetText) {
  return `<div class="card"><h3 style="margin:0 0 2px">${h(title)}</h3><div class="muted small" style="margin-bottom:8px">${hint}</div>
    <div class="list">${c.list.length ? c.list.map((v, i) => `<div class="item"><div class="grow"><div class="t num">${h(v)}</div></div>
      <button class="btn ghost sm" data-act="sprDel" data-g="${g}" data-i="${i}" aria-label="Убрать">✕</button></div>`).join("") : `<div class="muted small" style="padding:8px 14px">Шаблонов нет</div>`}</div>
    <label class="l">Добавить время</label>
    <div class="row" style="gap:8px">${timeSel("sprA" + g, "15:00")}<span>–</span>${timeSel("sprB" + g, "01:00")}<button class="btn sm" data-act="sprAddTime" data-g="${g}">＋</button></div>
    <label class="l" for="sprTxt${g}">Или текст</label>
    <div class="row" style="gap:8px"><input class="f" id="sprTxt${g}" maxlength="40" autocomplete="off" placeholder="например, отпуск"><button class="btn sm" data-act="sprAddText" data-g="${g}">＋</button></div>
    <button class="btn" data-act="sprSave" data-g="${g}" style="margin-top:12px">Сохранить</button>
    ${c.custom ? `<button class="btn ghost" data-act="sprReset" data-g="${g}">${resetText}</button>` : ""}</div>`;
}
function renderSchedPresets() {
  const spr = S.spr;
  setHead("Шаблоны смен", "по разделам");
  view.innerHTML = `<div class="muted small" style="margin:0 2px 8px">Эти кнопки появляются, когда выбираешь смену у человека из раздела. Не больше 12 на раздел.</div>`
    + spr.secs.map((c, g) => sprCard(c, g, c.name, c.custom ? "Свои шаблоны раздела." : "Сейчас — самые частые смены раздела из листа.", "Сбросить к частым")).join("");
}
const sprOf = ds => Number(ds.g) < 0 ? S.spr.common : S.spr.secs[Number(ds.g)];
function sprAdd(ds, v) {
  v = String(v).trim();
  if (!v) return;
  const c = sprOf(ds);
  if (c.list.includes(v)) return toast("Такой уже есть");
  if (c.list.length >= 12) return toast("Не больше 12 шаблонов");
  c.list.push(v); renderSchedPresets();
}
ACT.sprAddTime = ds => sprAdd(ds, `${timeVal("sprA" + ds.g)}-${timeVal("sprB" + ds.g)}`);
ACT.sprAddText = ds => sprAdd(ds, $("#sprTxt" + ds.g).value);
ACT.sprDel = ds => { sprOf(ds).list.splice(Number(ds.i), 1); renderSchedPresets(); };
/** После ответа сервера обновляем только ту карточку, что сохраняли; несохранённые правки других не теряем. */
function sprSync(ds, r) {
  const g = Number(ds.g), cs = r.presets_custom_sections || [];
  if (g < 0) S.spr.common = { list: (r.presets || []).slice(), custom: !!r.presets_custom };
  else {
    const c = S.spr.secs[g];
    c.list = ((r.presets_by_section || {})[c.name] || []).slice();
    c.custom = cs.some(x => seNorm(x) === seNorm(c.name));
  }
  renderSchedPresets();
}
ACT.sprSave = async (ds, el) => {
  const c = sprOf(ds), body = { op: "presets", list: c.list };
  if (Number(ds.g) >= 0) body.section = c.name;
  const r = await seCall(body, el);
  if (r) { toast("Сохранено"); sprSync(ds, r); }
};
ACT.sprReset = async (ds, el) => {
  const body = { op: "presets", list: [] };
  if (Number(ds.g) >= 0) body.section = sprOf(ds).name;
  const r = await seCall(body, el);
  if (r) { toast(Number(ds.g) >= 0 ? "Шаблоны раздела вернулись к частым" : "Шаблоны вернулись к частым сменам"); sprSync(ds, r); }
};

// ---------- админка: что показывать в меню ----------
/** Разделы и позиции с переключателями: выключил — у всех пропало из меню (в таблицах ничего не меняется). */
async function renderAdminMenu() {
  setHead("Меню", venue() ? "правка и показ" : "что показывать");
  S.am = S.am || { mode: "bar", open: new Set() };
  if (!S.amData) loading();
  // три чтения сразу (раньше шли по очереди), из кэша — мгновенно
  // правка меню бара — только у заведений с шаблонной таблицей; ответ-ошибка («правится в таблице») — остаётся
  // правка меню кухни — так же, только у заведений с папкой; грузим, когда открыта вкладка «Кухня»
  const wantK = venue() && S.am.mode === "kitchen";
  try {
    [S.amData, S.amEdit, S.amKit] = await Promise.all([rd("admin_menu", {}, { live: true }), venue() ? rd("admin_barmenu").catch(() => null) : null,
      wantK ? rd("admin_kitchen").catch(() => null) : undefined]);
  } catch (e) { return fail(e); }
  if (menuEd() && mod("tk")) await loadTK().catch(() => {});  // для «Добавить из техкарт»
  drawAdminMenu();
}
function drawAdminMenu() {
  const d = S.amData, mode = S.am.mode, hid = d.hidden, list = d[mode], edit = mode === "bar" ? !!S.amEdit : !!S.amKit;
  const groups = {};
  list.forEach(i => (groups[i.section] = groups[i.section] || []).push(i));
  let order = Object.keys(groups);
  if (mode === "bar" && d.bar_sections.length) order = d.bar_sections.filter(x => groups[x]);
  const sw = (kind, key, on, label) => `<label class="switch" title="${h(label)}"><input type="checkbox" data-kind="${kind}" data-key="${h(key)}" ${on ? "checked" : ""}><span></span></label>`;
  const hiddenCount = Object.keys(hid.s).filter(k => k.startsWith(mode + "|")).length + Object.keys(hid.i).filter(k => k.startsWith(mode + "|")).length;
  const tkm = mode === "bar" && edit && menuEd() && mod("tk") ? tkMenuMap() : null, nAdd = tkm ? tkAddable(tkm).length : 0;
  view.innerHTML = `<div class="seg"><button data-act="amMode" data-m="bar" class="${mode === "bar" ? "on" : ""}">Бар</button>
      <button data-act="amMode" data-m="kitchen" class="${mode === "kitchen" ? "on" : ""}">Кухня</button></div>
    <div class="muted small" style="margin:0 4px 8px">Выключил — у всех пропадает из меню. В таблицах ничего не меняется, включить обратно можно здесь же.${hiddenCount ? ` Сейчас скрыто: <b>${hiddenCount}</b>.` : ""}</div>
    ${nAdd ? `<button class="btn cf-btn" data-act="t2mOpen" style="margin-bottom:10px">Добавить из техкарт · ${nAdd}</button>` : ""}
    ${edit ? (mode === "bar" ? barEditBlocks(d, hid, sw) : kitEditBlocks(d, hid, sw)) : ""}
    ${edit ? "" : order.map(g => {
      const sk = mode + "|" + g, secOn = !hid.s[sk], open = S.am.open.has(sk), items = groups[g];
      const off = items.filter(i => hid.i[sk + "|" + i.name]).length;
      return `<div class="card acc ${open ? "open" : ""}"><div class="acc-h" style="cursor:default">
          <button class="grow acc-t" data-act="amSec" data-k="${h(sk)}"><b style="${secOn ? "" : "opacity:.45"}">${h(g)}</b>
            <span class="muted small"> · ${items.length - off}/${items.length}</span><span class="acc-c"></span></button>
          ${sw("s", sk, secOn, "Показывать раздел")}</div>
        ${open ? `<div class="acc-b">${items.map(i => { const ik = sk + "|" + i.name, on = !hid.i[ik];
          return `<div class="item" style="${secOn ? "" : "opacity:.45"}"><div class="grow"><div class="t" style="${on ? "" : "text-decoration:line-through;color:var(--hint)"}">${h(i.name)}</div>
            ${i.price ? `<div class="s num">${money(i.price)}</div>` : ""}</div>${sw("i", ik, on, "Показывать позицию")}</div>`; }).join("")}</div>` : ""}</div>`;
    }).join("")}`;
  view.querySelectorAll(".switch input").forEach(inp => inp.addEventListener("change", async () => {
    const kind = inp.dataset.kind, key = inp.dataset.key, hide = !inp.checked, H = () => S.amData.hidden;
    if (hide) H()[kind][key] = 1; else delete H()[kind][key];
    drawAdminMenu();
    try {
      await api("admin_menu_hide", { kind, key, hide });  // на экране уже переключено — ответ не подставляем, чтобы не затереть быстрые нажатия
      S.menu = null; LS.set("menu", null); rdDrop("menu", "admin_menu");
    } catch (e) { toast(e.message); if (hide) delete H()[kind][key]; else H()[kind][key] = 1; drawAdminMenu(); }
  }));
}
/** Меню бара с правкой: разделы и позиции из таблицы (в т. ч. пустые разделы), нажатие на позицию — форма. */
function barEditBlocks(d, hid, sw) {
  const secOf = {};  // строка таблицы → название раздела для ключей скрытия («Пиво · Разливное»)
  d.bar.forEach(i => { if (i.row) secOf[i.row] = i.section; });
  const priceTxt = p => typeof p === "number" ? money(p) : String(p || "");
  const blocks = S.amEdit.sections.map(sc => {
    const name = (sc.items[0] && secOf[sc.items[0].row]) || sc.name, sk = "bar|" + name, secOn = !hid.s[sk], open = S.am.open.has(sk);
    const off = sc.items.filter(i => hid.i[sk + "|" + i.name]).length;
    return `<div class="card acc ${open ? "open" : ""}"><div class="acc-h" style="cursor:default">
        <button class="grow acc-t" data-act="amSec" data-k="${h(sk)}"><b style="${secOn ? "" : "opacity:.45"}">${h(sc.name)}</b>
          <span class="muted small"> · ${sc.items.length - off}/${sc.items.length}</span><span class="acc-c"></span></button>
        ${sc.items.length ? sw("s", sk, secOn, "Показывать раздел") : ""}</div>
      ${open ? `<div class="acc-b">${sc.items.map(i => { const ik = sk + "|" + i.name, on = !hid.i[ik];
        return `<div class="item" style="${secOn ? "" : "opacity:.45"}"><div class="grow" role="button" tabindex="0" style="cursor:pointer" data-act="bmItem" data-row="${i.row}" data-sec="${sc.row}" data-sk="${h(sk)}">
          <div class="t" style="${on ? "" : "text-decoration:line-through;color:var(--hint)"}">${h(i.name)}</div>
          ${i.price !== "" && i.price !== null ? `<div class="s num">${h(priceTxt(i.price))}</div>` : ""}</div>${sw("i", ik, on, "Показывать позицию")}</div>`; }).join("")}
        <div class="row" style="padding:10px 0 6px;gap:8px"><button class="btn sm ghost" data-act="${drinkAct()}" data-row="0" data-sec="${sc.row}" data-sk="${h(sk)}">＋ Позиция</button>
          <button class="btn sm ghost" data-act="bmSec" data-row="${sc.row}">Раздел…</button></div></div>` : ""}</div>`;
  }).join("");
  return blocks + `<button class="btn ghost" data-act="bmSec" data-row="0">＋ Раздел</button>`;
}
function bmFind(row) {
  for (const sc of S.amEdit.sections) { const i = sc.items.findIndex(x => x.row === row); if (i >= 0) return { sc, i, it: sc.items[i] }; }
  return null;
}
ACT.bmItem = ds => {
  const row = Number(ds.row), f = row ? bmFind(row) : null;
  if (row && !f) return toast("Меню изменилось — обнови экран");
  S.bm = { kind: "item", row, sec: Number(ds.sec), sk: ds.sk, was: f ? f.it.name : "", v: f ? f.it : { name: "", name_en: "", price: "", desc: "", desc_en: "", tk: "", tk_auto: "" } };
  push(renderBarMenuForm);
};
ACT.bmSec = ds => {
  const row = Number(ds.row), sc = row ? S.amEdit.sections.find(x => x.row === row) : null;
  S.bm = { kind: "section", row, was: sc ? sc.name : "", empty: sc ? !sc.items.length : true, v: sc ? { name: sc.name, name_en: sc.name_en } : { name: "", name_en: "" } };
  push(renderBarMenuForm);
};
const SEC_IDEAS = ["Коктейли", "Милкшейки", "Лимонады", "Кофе", "Чай", "Безалкогольные", "Шоты", "Пиво", "Вино"];
ACT.bmIdea = ds => { $("#bmName").value = ds.n; };
function renderBarMenuForm() {
  const b = S.bm, v = b.v, it = b.kind === "item", fld = (id, label, val, ph, area) => `<label class="l" for="${id}">${label}</label>` +
    (area ? `<textarea class="f" id="${id}" rows="2" maxlength="500" placeholder="${ph}">${h(val)}</textarea>`
      : `<input class="f" id="${id}" maxlength="120" autocomplete="off" placeholder="${ph}" value="${h(val)}">`);
  setHead(it ? (b.row ? "Позиция" : "Новая позиция") : (b.row ? "Раздел" : "Новый раздел"), "меню бара");
  const f = it && b.row ? bmFind(b.row) : null;
  view.innerHTML = `<div class="card">${fld("bmName", "Название", v.name, "Например, Негрони")}
    ${fld("bmEn", "Название ENG", v.name_en, "Negroni")}
    ${it ? fld("bmPrice", "Цена", typeof v.price === "number" ? String(v.price) : v.price, "750 или 350 / 800").replace("<input", '<input inputmode="decimal"') : ""}
    ${it ? fld("bmDesc", "Описание", v.desc, "Состав, объём порции", true) + fld("bmDescEn", "Описание ENG", v.desc_en, "", true) : ""}
    ${it ? '<div class="muted small" style="margin-top:8px">Нужна цена или описание — иначе таблица посчитает строку разделом.</div>' : ""}
    ${it ? bmTkField(v) : ""}
    ${it && f && f.it.al ? `<label class="l">Аллергены</label><button class="btn ghost al-line" data-act="alBm">${alLine(f.it.al)}<span class="nl-chev">${nlSvg("right")}</span></button>` : ""}
    ${it && S.amEdit.photos ? bmPhotoBlock(b) : ""}
    ${!it && !b.row && split() ? `<div class="chips wrap" style="margin-top:10px">${SEC_IDEAS.filter(x => !S.amEdit.sections.some(s => tkeKey(s.name) === tkeKey(x))).map(x => `<button class="chip" data-act="bmIdea" data-n="${x}">${x}</button>`).join("")}</div>` : ""}
    <div class="row" style="margin-top:12px;gap:8px"><button class="btn" data-act="bmSave">Сохранить</button>
      ${it && f ? `<button class="btn ghost sm" data-act="bmMove" data-d="-1" ${f.i === 0 ? "disabled" : ""} aria-label="Выше">↑</button>
        <button class="btn ghost sm" data-act="bmMove" data-d="1" ${f.i === f.sc.items.length - 1 ? "disabled" : ""} aria-label="Ниже">↓</button>` : ""}</div>
    ${b.row && (it || b.empty) ? `<button class="btn danger" style="margin-top:10px" data-act="bmDel">Удалить${it ? " позицию" : " раздел"}</button>` : ""}
    ${b.row && !it && !b.empty ? '<div class="muted small" style="margin-top:10px">Удалить можно только пустой раздел — сначала перенеси или удали позиции.</div>' : ""}</div>`;
  const fi = $("#bmFile");
  if (fi) fi.addEventListener("change", bmUpload);
}
/** Блок «Фото» позиции бара — только когда сервер прислал photos (скрипт Google фото бара не умеет). */
function bmPhotoBlock(b) {
  const url = b.v.photo_url;
  return `<label class="l">Фото</label>${url ? `<img src="${h(photoSrc(url, 1000))}" alt="" style="width:100%;max-height:240px;object-fit:cover;border-radius:12px">` : '<div class="muted small">Фото пока нет</div>'}`
    + (b.row ? `<div class="row" style="gap:8px;margin-top:8px"><button class="btn ghost sm" data-act="bmPick">${url ? "Заменить" : "Загрузить фото"}</button>
        ${url ? '<button class="btn ghost sm" data-act="bmNoPhoto">Убрать фото</button>' : ""}</div><input type="file" id="bmFile" accept="image/*" hidden>
      <div class="muted small" style="margin-top:4px">Фото сожмётся до 1600 px и сразу попадёт в таблицу.</div>`
      : '<div class="muted small" style="margin-top:6px">Сначала сохрани позицию — потом можно загрузить фото.</div>');
}
/** Набранное в форме позиции → S.bm.v (копия: в списке несохранённое не появится). */
function bmCollect() {
  const v = { ...S.bm.v };
  [["bmName", "name"], ["bmEn", "name_en"], ["bmPrice", "price"], ["bmDesc", "desc"], ["bmDescEn", "desc_en"], ["bmTk", "tk"]].forEach(([id, k]) => {
    const e = $("#" + id);
    if (e) v[k] = e.value;
  });
  S.bm.v = v;
}
/** Отправить фото (или «убрать») и перерисовать форму, не теряя набранного. */
async function bmPhotoSend(b, body, msg) {
  const r = await api("admin_barmenu_photo", { row: b.row, was: b.was, ...body });
  const onForm = S.bm === b && S.stack[S.stack.length - 1] === renderBarMenuForm;
  if (onForm) bmCollect();
  bmApply(r, msg);
  const f = bmFind(b.row);
  b.v = { ...b.v, photo_url: f ? f.it.photo_url : "" };
  if (onForm) renderBarMenuForm();
}
ACT.bmPick = () => { const fi = $("#bmFile"); if (fi) fi.click(); };
async function bmUpload(e) {
  const file = e.target.files && e.target.files[0], b = S.bm;
  if (!file) return;
  toast("Сжимаю и загружаю…");
  try { await bmPhotoSend(b, { data: await photoCompress(file) }, "Фото загружено"); }
  catch (err) { toast(err.message); e.target.value = ""; }
}
ACT.bmNoPhoto = async (ds, el) => {
  const b = S.bm;
  if (!(await confirmBox(`Убрать фото у «${b.was}»?`))) return;
  el.disabled = true;
  try { await bmPhotoSend(b, { remove: true }, "Фото убрано"); }
  catch (e) { toast(e.message); el.disabled = false; }
};
/** Поле «Техкарта»: выбор рецепта; пусто — связь подберётся по названию (серым «авто»), в таблицу она не пишется. */
function bmTkField(v) {
  const list = (S.amEdit && S.amEdit.tk_list) || [];
  if (!list.length && !v.tk) return "";
  const bySheet = {};
  list.forEach(x => (bySheet[x.sheet] = bySheet[x.sheet] || []).push(x));
  const known = list.some(x => x.name === v.tk);
  const opts = `<option value="">${v.tk_auto ? "Не выбрана (подберётся сама)" : "Не выбрана"}</option>`
    + (v.tk && !known ? `<option value="${h(v.tk)}" selected>${h(v.tk)} — нет в техкартах</option>` : "")
    + Object.entries(bySheet).map(([sh, xs]) => `<optgroup label="${h(sh)}">${xs.map(x => `<option value="${h(x.name)}" ${x.name === v.tk ? "selected" : ""}>${h(x.name)}</option>`).join("")}</optgroup>`).join("");
  return `<label class="l" for="bmTk">Техкарта</label><select class="f" id="bmTk">${opts}</select>
    ${!v.tk && v.tk_auto ? `<div class="muted small" style="margin-top:4px">авто: ${h(v.tk_auto)}</div>` : ""}
    <div class="muted small" style="margin-top:4px">Из техкарты берутся состав (если описание пустое), бренды «в меню» и аллергены.</div>
    <button class="btn ghost sm" style="margin-top:8px" data-act="bmFromTk">Состав из техкарты</button>`;
}
ACT.bmFromTk = () => {
  const sel = $("#bmTk"), name = (sel && sel.value) || (S.bm.v && S.bm.v.tk_auto) || "";
  const x = ((S.amEdit && S.amEdit.tk_list) || []).find(t => t.name === name);
  if (!x || !x.composition) return toast(name ? "В этой техкарте нет состава" : "Сначала выбери техкарту");
  $("#bmDesc").value = x.composition.slice(0, 500);
  toast("Состав вставлен — не забудь сохранить");
};
function bmApply(r, msg) {
  S.rcpPos = null;  // цена с карточки, открытой из меню, могла устареть
  S.amEdit = r; S.menu = null; LS.set("menu", null); rdDrop("menu", "admin_menu", "admin_barmenu", "allergens");
  if (S.bm && S.bm.sk && S.am) S.am.open.add(S.bm.sk);
  toast(msg || "Сохранено");
}
async function bmCall(body, el) {
  if (el) el.disabled = true;
  try { return await api("admin_barmenu_save", body); }
  catch (e) { toast(e.message); if (el) el.disabled = false; return null; }
}
ACT.bmSave = async (ds, el) => {
  const b = S.bm, g = id => ($("#" + id) ? $("#" + id).value : "");
  const body = b.kind === "item"
    ? { name: g("bmName"), name_en: g("bmEn"), price: g("bmPrice"), desc: g("bmDesc"), desc_en: g("bmDescEn"), ...($("#bmTk") ? { tk: g("bmTk") } : {}),
      ...(b.row ? { op: "update_item", row: b.row, was: b.was } : { op: "add_item", section_row: b.sec }) }
    : { name: g("bmName"), name_en: g("bmEn"), ...(b.row ? { op: "rename_section", row: b.row, was: b.was } : { op: "add_section" }) };
  if (!body.name.trim()) return toast("Впиши название");
  const r = await bmCall(body, el);
  if (r) {
    bmApply(r);
    if (cards()) await loadTkMenu();
    if (split() && b.kind === "section" && !b.row) (S.menuOpen = S.menuOpen || new Set()).add("bar|" + body.name.trim());  // новый раздел сразу открыт
    back();
  }
};
ACT.bmDel = async (ds, el) => {
  const b = S.bm;
  if (!(await confirmBox(b.kind === "item" ? `Удалить «${b.was}» из меню?` : `Удалить раздел «${b.was}»?`))) return;
  const r = await bmCall(b.kind === "item" ? { op: "delete_item", row: b.row, was: b.was } : { op: "delete_section", row: b.row, was: b.was }, el);
  if (r) { bmApply(r, "Удалено"); if (cards()) await loadTkMenu(); back(); }
};
ACT.bmMove = async (ds, el) => {
  const b = S.bm, f = bmFind(b.row);
  if (!f) return;
  const d = Number(ds.d), r = await bmCall({ op: "move_item", row: b.row, was: b.was, dir: d }, el);
  if (!r) return;
  bmApply(r, "Порядок изменён");
  const sc = r.sections.find(x => x.row === f.sc.row), ni = sc && sc.items[f.i + d];
  if (ni && ni.name === b.was) b.row = ni.row;
  renderBarMenuForm();
};
// ---------- админка: правка меню кухни ----------
/** Блоки формы блюда: ключ, заголовок, поля (показываем только те, что есть в листе раздела). */
const KI_BLOCKS = [["main", "Основное"], ["sauce", "Соусы и заготовки"], ["kbju", "КБЖУ и время"], ["al", "Аллергены"], ["staff", "Для персонала"], ["photo", "Фото"]];
/** Меню кухни с правкой: разделы (листы таблицы) и блюда, нажатие на блюдо — форма. */
function kitEditBlocks(d, hid, sw) {
  const priceTxt = p => typeof p === "number" ? money(p) : String(p || "");
  const blocks = S.amKit.sections.map(sc => {
    const sk = "kitchen|" + sc.name, secOn = !hid.s[sk], open = S.am.open.has(sk);
    const off = sc.items.filter(i => hid.i[sk + "|" + i.name]).length;
    return `<div class="card acc ${open ? "open" : ""}"><div class="acc-h" style="cursor:default">
        <button class="grow acc-t" data-act="amSec" data-k="${h(sk)}"><b style="${secOn ? "" : "opacity:.45"}">${h(sc.name)}</b>
          <span class="muted small"> · ${sc.items.length - off}/${sc.items.length}</span><span class="acc-c"></span></button>
        ${sc.items.length ? sw("s", sk, secOn, "Показывать раздел") : ""}</div>
      ${open ? `<div class="acc-b">${sc.items.map(i => { const ik = sk + "|" + i.name, on = !hid.i[ik];
        return `<div class="item" style="${secOn ? "" : "opacity:.45"}"><div class="grow" role="button" tabindex="0" style="cursor:pointer" data-act="kiItem" data-row="${i.row}" data-sheet="${h(sc.sheet)}">
          <div class="t" style="${on ? "" : "text-decoration:line-through;color:var(--hint)"}">${h(i.name)}${i.show ? "" : ' <span class="tag">скрыто в таблице</span>'}</div>
          ${i.price !== "" && i.price !== null ? `<div class="s num">${h(priceTxt(i.price))}</div>` : ""}</div>${sw("i", ik, on, "Показывать блюдо")}</div>`; }).join("")}
        <div class="row" style="padding:10px 0 6px;gap:8px"><button class="btn sm ghost" data-act="kiItem" data-row="0" data-sheet="${h(sc.sheet)}">＋ Блюдо</button>
          <button class="btn sm ghost" data-act="kiSec" data-sheet="${h(sc.sheet)}">Раздел…</button></div></div>` : ""}</div>`;
  }).join("");
  return blocks + `<button class="btn ghost" data-act="kiSec" data-sheet="">＋ Раздел</button>`;
}
const kiSc = () => S.amKit.sections.find(x => x.sheet === S.ki.sheet);
function kiFind(sheet, row) {
  const sc = S.amKit.sections.find(x => x.sheet === sheet), i = sc ? sc.items.findIndex(x => x.row === row) : -1;
  return i >= 0 ? { sc, i, it: sc.items[i] } : null;
}
ACT.kiItem = ds => {
  const row = Number(ds.row), sc = S.amKit.sections.find(x => x.sheet === ds.sheet), f = row ? kiFind(ds.sheet, row) : null;
  if (!sc || (row && !f)) return toast("Меню изменилось — обнови экран");
  const blank = { name: "", price: "", weight: "", desc: "", composition: "", sauces: Array(sc.sauce_n).fill(""), kcal: "", protein: "", fat: "", carbs: "", time: "",
    allergens: {}, allergens_other: "", allergens_checked: false, taste: "", pairing: "", serving: "", cutlery: "", staff_notes: "", photo: "", photo_url: "", show: true, tk: "", tk_auto: "" };
  S.ki = { kind: "item", sheet: ds.sheet, row, was: f ? f.it.name : "", v: f ? JSON.parse(JSON.stringify(f.it)) : blank, open: new Set(["main"]) };
  push(renderKitchenForm);
};
ACT.kiSec = ds => {
  const sc = ds.sheet ? S.amKit.sections.find(x => x.sheet === ds.sheet) : null;
  if (ds.sheet && !sc) return toast("Меню изменилось — обнови экран");
  S.ki = { kind: "section", sheet: ds.sheet, row: 0, was: sc ? sc.name : "", empty: sc ? !sc.items.length : true, v: { name: sc ? sc.name : "" }, open: new Set() };
  push(renderKitchenForm);
};
function renderKitchenForm() {
  const b = S.ki, v = b.v, it = b.kind === "item", sc = it ? kiSc() : null;
  setHead(it ? (b.row ? "Блюдо" : "Новое блюдо") : (b.sheet ? "Раздел" : "Новый раздел"), "меню кухни");
  if (it && !sc) { view.innerHTML = empty("😕", "Раздел пропал из таблицы — обнови экран"); return; }
  const has = k => it && sc.fields.includes(k);
  const fld = (k, label, ph, o = {}) => `<label class="l" for="ki_${k}">${label}</label>` + (o.area
    ? `<textarea class="f" id="ki_${k}" rows="${o.rows || 2}" maxlength="${o.max || 500}" placeholder="${h(ph || "")}">${h(v[k] === undefined ? "" : v[k])}</textarea>`
    : `<input class="f" id="ki_${k}" maxlength="${o.max || 120}" autocomplete="off" ${o.num ? 'inputmode="decimal"' : ""} placeholder="${h(ph || "")}" value="${h(v[k] === undefined || v[k] === null ? "" : v[k])}">`);
  const det = (key, title, inner) => inner.trim() ? `<details class="card acc" data-blk="${key}" ${b.open.has(key) ? "open" : ""}><summary class="acc-h"><b class="grow">${title}</b><span class="acc-c"></span></summary>
    <div class="acc-b" style="padding-bottom:12px">${inner}</div></details>` : "";
  let html = "";
  if (!it) {
    html = `<div class="card"><label class="l" for="ki_name">Название раздела</label><input class="f" id="ki_name" maxlength="60" autocomplete="off" placeholder="Например, Горячее" value="${h(v.name)}">
      <div class="muted small" style="margin-top:6px">Раздел — отдельный лист в таблице меню кухни; шапка колонок берётся с первого раздела.</div>
      <div class="row" style="margin-top:12px;gap:8px"><button class="btn" data-act="kiSave">Сохранить</button></div>
      ${b.sheet && b.empty ? `<button class="btn danger" style="margin-top:10px" data-act="kiDel">Удалить раздел</button>` : ""}
      ${b.sheet && !b.empty ? '<div class="muted small" style="margin-top:10px">Удалить можно только пустой раздел — сначала перенеси или удали блюда.</div>' : ""}</div>`;
    view.innerHTML = html;
    return;
  }
  const kit = S.amKit, tkList = kit.tk_list || [];
  const tkField = () => {
    if (!tkList.length && !v.tk) return "";
    const bySheet = {};
    tkList.forEach(x => (bySheet[x.sheet] = bySheet[x.sheet] || []).push(x));
    const known = tkList.some(x => x.name === v.tk);
    const opts = `<option value="">${v.tk_auto ? "Не выбрана (подберётся сама)" : "Не выбрана"}</option>`
      + (v.tk && !known ? `<option value="${h(v.tk)}" selected>${h(v.tk)} — нет в техкартах</option>` : "")
      + Object.entries(bySheet).map(([s, xs]) => `<optgroup label="${h(s)}">${xs.map(x => `<option value="${h(x.name)}" ${x.name === v.tk ? "selected" : ""}>${h(x.name)}</option>`).join("")}</optgroup>`).join("");
    return `<label class="l" for="ki_tk">Техкарта</label><select class="f" id="ki_tk">${opts}</select>
      ${!v.tk && v.tk_auto ? `<div class="muted small" style="margin-top:4px">авто: ${h(v.tk_auto)}</div>` : ""}
      <div class="muted small" style="margin-top:4px">Из техкарты берутся состав (если он пустой), бренды «в меню» и аллергены (если не отмечены).</div>`;
  };
  const main = fld("name", "Название", "Например, Тартар из лосося")
    + (has("price") ? fld("price", "Цена", "690", { num: true, max: 40 }) : "") + (has("weight") ? fld("weight", "Выход", "180 г", { max: 40 }) : "")
    + (has("desc") ? fld("desc", "Красочное описание", "Одна-две строки для гостя", { area: true }) : "")
    + (has("composition") ? fld("composition", "Состав", "Ингредиенты через запятую", { area: true, rows: 3, max: 1000 }) : "")
    + (has("composition") && (tkList.length || v.tk) ? '<button class="btn ghost sm" style="margin-top:8px" data-act="kiFromTk">Состав из техкарты</button>' : "")
    + tkField()
    + (has("show") ? `<label class="row" style="gap:8px;margin-top:12px"><input type="checkbox" id="ki_show" ${v.show ? "checked" : ""}> Показывать в меню (колонка «Показывать»)</label>` : "");
  const gl = kit.glossary_names || [];
  const sauces = has("sauces") ? Array.from({ length: sc.sauce_n }, (_, n) => {
    const cur = (v.sauces || [])[n] || "";
    return `<label class="l" for="ki_sauce${n}">Соус / заготовка ${n + 1}</label><select class="f" id="ki_sauce${n}" data-sauce="${n}"><option value="">—</option>
      ${cur && !gl.includes(cur) ? `<option value="${h(cur)}" selected>${h(cur)}</option>` : ""}${gl.map(x => `<option value="${h(x)}" ${x === cur ? "selected" : ""}>${h(x)}</option>`).join("")}</select>`;
  }).join("") : "";
  const kbju = (has("kcal") ? fld("kcal", "Ккал", "", { num: true, max: 12 }) : "") + (has("protein") ? fld("protein", "Белки, г", "", { num: true, max: 12 }) : "")
    + (has("fat") ? fld("fat", "Жиры, г", "", { num: true, max: 12 }) : "") + (has("carbs") ? fld("carbs", "Углеводы, г", "", { num: true, max: 12 }) : "")
    + (has("time") ? fld("time", "Время приготовления", "10 мин", { max: 40 }) : "");
  const titles = kit.allergen_titles || (S.menu && S.menu.titles) || {};
  const al = (has("allergens") ? `<div style="margin-top:6px">${sc.allergen_codes.map(c => `<label class="row" style="gap:8px;padding:6px 0"><input type="checkbox" data-al="${c}" ${v.allergens && v.allergens[c] ? "checked" : ""}> ${h(titles[c] || c)}</label>`).join("")}</div>` : "")
    + (has("allergens_other") ? fld("allergens_other", "Другое", "Через запятую", { max: 200 }) : "")
    + (has("allergens_checked") ? `<label class="row" style="gap:8px;margin-top:12px"><input type="checkbox" id="ki_allergens_checked" ${v.allergens_checked ? "checked" : ""}> Аллергены проверены</label>` : "");
  const staff = (has("taste") ? fld("taste", "Вкус и ноты", "", { area: true, max: 300 }) : "") + (has("pairing") ? fld("pairing", "Пэйринг", "", { area: true, max: 300 }) : "")
    + (has("serving") ? fld("serving", "Подача", "", { area: true, max: 300 }) : "") + (has("cutlery") ? fld("cutlery", "Приборы", "", { max: 300 }) : "")
    + (has("staff_notes") ? fld("staff_notes", "Пояснения для персонала", "", { area: true, rows: 3, max: 1500 }) : "");
  const photo = has("photo") ? (v.photo_url ? `<img src="${h(v.photo_url)}" alt="" style="width:100%;max-height:240px;object-fit:cover;border-radius:12px">` : '<div class="muted small">Фото пока нет</div>')
    + (b.row ? `<button class="btn ghost sm" style="margin-top:8px" data-act="kiPick">Загрузить фото</button><input type="file" id="kiFile" accept="image/*" hidden>
      <div class="muted small" style="margin-top:4px">Фото сожмётся до 1600 px и сразу попадёт в таблицу.</div>`
      : '<div class="muted small" style="margin-top:6px">Сначала сохрани блюдо — потом можно загрузить фото.</div>') : "";
  const f = b.row ? kiFind(b.sheet, b.row) : null;
  view.innerHTML = det("main", "Основное", main) + det("sauce", "Соусы и заготовки", sauces) + det("kbju", "КБЖУ и время", kbju) + det("al", "Аллергены", al)
    + det("staff", "Для персонала", staff) + det("photo", "Фото", photo)
    + `<div class="card"><div class="row" style="gap:8px"><button class="btn" data-act="kiSave">Сохранить</button>
      ${f ? `<button class="btn ghost sm" data-act="kiMove" data-d="-1" ${f.i === 0 ? "disabled" : ""} aria-label="Выше">↑</button>
        <button class="btn ghost sm" data-act="kiMove" data-d="1" ${f.i === f.sc.items.length - 1 ? "disabled" : ""} aria-label="Ниже">↓</button>` : ""}</div>
      ${b.row ? `<button class="btn danger" style="margin-top:10px" data-act="kiDel">Удалить блюдо</button>` : ""}</div>`;
  view.querySelectorAll("details[data-blk]").forEach(d => d.addEventListener("toggle", () => { if (d.open) b.open.add(d.dataset.blk); else b.open.delete(d.dataset.blk); }));
  const fi = $("#kiFile");
  if (fi) fi.addEventListener("change", kiUpload);
}
/** Значения формы → S.ki.v и тело запроса (только поля, которые есть на экране). */
function kiCollect() {
  const v = S.ki.v, body = {};
  ["name", "desc", "composition", "weight", "price", "time", "kcal", "protein", "fat", "carbs", "taste", "pairing", "serving", "cutlery", "staff_notes", "allergens_other"].forEach(k => {
    const e = $("#ki_" + k);
    if (e) { v[k] = e.value; body[k] = e.value; }
  });
  const tk = $("#ki_tk"); if (tk) { v.tk = tk.value; body.tk = tk.value; }
  const sh = $("#ki_show"); if (sh) { v.show = sh.checked; body.show = sh.checked; }
  const ac = $("#ki_allergens_checked"); if (ac) { v.allergens_checked = ac.checked; body.allergens_checked = ac.checked; }
  const sauces = [...view.querySelectorAll("[data-sauce]")].map(e => e.value);
  if (sauces.length) { v.sauces = sauces; body.sauces = sauces; }
  const als = view.querySelectorAll("input[data-al]");
  if (als.length) { body.allergens = {}; v.allergens = {}; als.forEach(e => { body.allergens[e.dataset.al] = e.checked; if (e.checked) v.allergens[e.dataset.al] = true; }); }
  return body;
}
ACT.kiFromTk = () => {
  const sel = $("#ki_tk"), name = (sel && sel.value) || (S.ki.v && S.ki.v.tk_auto) || "";
  const x = ((S.amKit && S.amKit.tk_list) || []).find(t => t.name === name);
  if (!x || !x.composition) return toast(name ? "В этой техкарте нет состава" : "Сначала выбери техкарту");
  $("#ki_composition").value = x.composition.slice(0, 1000);
  toast("Состав вставлен — не забудь сохранить");
};
function kiApply(r, msg) {
  S.amKit = r; S.menu = null; LS.set("menu", null); rdDrop("menu", "admin_menu", "admin_kitchen", "allergens");
  if (S.ki && S.ki.sheet) S.am.open.add("kitchen|" + S.ki.sheet);
  toast(msg || "Сохранено");
}
async function kiCall(action, body, el) {
  if (el) el.disabled = true;
  try { return await api(action, body); }
  catch (e) { toast(e.message); if (el) el.disabled = false; return null; }
}
ACT.kiSave = async (ds, el) => {
  const b = S.ki;
  if (b.kind === "section") {
    const name = ($("#ki_name").value || "").trim();
    if (!name) return toast("Впиши название");
    const r = await kiCall("admin_kitchen_save", b.sheet ? { op: "rename_section", sheet: b.sheet, name } : { op: "add_section", name }, el);
    if (r) { b.sheet = name; kiApply(r); back(); }
    return;
  }
  const body = kiCollect();
  if (!(body.name || "").trim()) return toast("Впиши название");
  const r = await kiCall("admin_kitchen_save", { ...body, sheet: b.sheet, ...(b.row ? { op: "update_item", row: b.row, was: b.was } : { op: "add_item" }) }, el);
  if (r) { kiApply(r); back(); }
};
ACT.kiDel = async (ds, el) => {
  const b = S.ki;
  if (!(await confirmBox(b.kind === "item" ? `Удалить «${b.was}» из меню кухни?` : `Удалить раздел «${b.was}»?`))) return;
  const r = await kiCall("admin_kitchen_save", b.kind === "item" ? { op: "delete_item", sheet: b.sheet, row: b.row, was: b.was } : { op: "delete_section", sheet: b.sheet }, el);
  if (r) { kiApply(r, "Удалено"); back(); }
};
ACT.kiMove = async (ds, el) => {
  const b = S.ki, f = kiFind(b.sheet, b.row);
  if (!f) return;
  kiCollect();  // набранное не теряем
  const d = Number(ds.d), r = await kiCall("admin_kitchen_save", { op: "move_item", sheet: b.sheet, row: b.row, was: b.was, dir: d }, el);
  if (!r) return;
  kiApply(r, "Порядок изменён");
  const sc = r.sections.find(x => x.sheet === b.sheet), ni = sc && sc.items[f.i + d];
  if (ni && ni.name === b.was) b.row = ni.row;
  renderKitchenForm();
};
ACT.kiPick = () => { const fi = $("#kiFile"); if (fi) fi.click(); };
/** Фото с телефона (меню бара и кухни) → jpeg до 1600 px по длинной стороне, качество 0.85; возвращает base64 без приставки. */
function photoCompress(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const x = c.getContext("2d");
      x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL("image/jpeg", 0.85).split(",")[1]);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Не получилось открыть картинку")); };
    img.src = url;
  });
}
// ---------- сноски: слова в составе, по нажатию — окно с расшифровкой ----------
ACT.glList = () => push(renderGloss);
async function renderGloss() {
  setHead("Сноски", "меню кухни");
  if (!S.gl) loading(); else drawGloss();
  const nav = S.nav;
  try { S.gl = await api("admin_gloss"); } catch (e) { if (nav === S.nav && !(S.gl && S.gl.items)) fail(e); return; }
  if (nav === S.nav) drawGloss();
}
function drawGloss() {
  const it = S.gl.items;
  view.innerHTML = `<p class="muted" style="margin:4px 6px 12px">Если название сноски есть в составе блюда, оно подчёркнуто. Нажал — открылось окно с составом и аллергенами.</p>
    <div class="med-list">${it.map(i => `<div class="med-row"><button class="med-n gl-n" data-act="glItem" data-row="${i.row}"><b>${h(i.name)}</b>
        <small>${i.dishes.length ? h(i.dishes.join(", ")) : "пока не встречается в блюдах"}${i.composition || i.desc ? "" : " · не заполнена"}</small></button></div>`).join("")}
      <button class="med-add" data-act="glItem" data-row="0">＋ Новая сноска</button></div>`;
}
function glOpen(i) {
  S.gi = { row: i ? i.row : 0, was: i ? i.name : "", v: i ? { ...i, allergens: { ...i.allergens } } : { name: "", aliases: "", composition: "", desc: "", allergens: {}, allergens_other: "" } };
  push(renderGlossForm);
}
ACT.glItem = ds => {
  const row = Number(ds.row), i = row ? S.gl.items.find(x => x.row === row) : null;
  if (row && !i) return toast("Сноски изменились — обнови экран");
  glOpen(i);
};
/** «Изменить» прямо в окне сноски. */
async function glEdit(name) {
  closeGloss();
  const nav = S.nav;
  try { S.gl = await api("admin_gloss"); } catch (e) { return toast(e.message); }
  if (nav !== S.nav) return;
  const i = S.gl.items.find(x => x.name === name);
  if (i) glOpen(i); else toast("Сноски изменились — обнови экран");
}
function renderGlossForm() {
  const b = S.gi, v = b.v, t = S.gl.allergen_titles;
  setHead(b.row ? "Сноска" : "Новая сноска", "меню кухни");
  view.innerHTML = `<div class="card">
      <label class="l" for="gl_name">Название — как написано в составе</label><input class="f" id="gl_name" maxlength="120" autocomplete="off" placeholder="Например, Соус цезарь" value="${h(v.name)}">
      <label class="l" for="gl_aliases">Другие написания, через запятую</label><input class="f" id="gl_aliases" maxlength="300" autocomplete="off" placeholder="соусом цезарь, заправка цезарь" value="${h(v.aliases)}">
      <label class="l" for="gl_composition">Состав</label><textarea class="f" id="gl_composition" rows="3" maxlength="1000" placeholder="Ингредиенты через запятую">${h(v.composition)}</textarea>
      <label class="l" for="gl_desc">Пояснение</label><textarea class="f" id="gl_desc" rows="2" maxlength="500" placeholder="Необязательно: вкус, что ответить гостю">${h(v.desc)}</textarea></div>
    <div class="card"><h2>Аллергены</h2><div class="nl-wrap">${S.gl.allergen_codes.map(c => `<button class="chip ${v.allergens[c] ? "on" : ""}" data-act="glAl" data-c="${c}" aria-pressed="${!!v.allergens[c]}">${h(t[c] || c)}</button>`).join("")}</div>
      <label class="l" for="gl_allergens_other">Другое</label><input class="f" id="gl_allergens_other" maxlength="200" autocomplete="off" placeholder="Через запятую" value="${h(v.allergens_other)}"></div>
    ${b.row ? `<p class="muted small" style="margin:0 6px 12px">${v.dishes.length ? "Встречается в блюдах: " + h(v.dishes.join(", ")) : "Пока не встречается ни в одном блюде: проверь, что название написано так же, как в составе."}</p>` : ""}
    <button class="btn" data-act="glSave">Сохранить</button>
    ${b.row ? '<button class="btn danger" style="margin-top:10px" data-act="glDel">Удалить сноску</button>' : ""}`;
}
ACT.glAl = (ds, el) => { const a = S.gi.v.allergens; if (a[ds.c]) delete a[ds.c]; else a[ds.c] = true; el.classList.toggle("on", !!a[ds.c]); el.setAttribute("aria-pressed", !!a[ds.c]); haptic(); };
function glDone(r, msg) {
  S.gl = r;
  if (S.amKit) S.amKit.glossary_names = r.items.map(i => i.name);
  LS.set("menu", null); rdDrop("menu", "admin_menu", "admin_kitchen", "allergens");
  toast(msg);
}
/** После сохранения — туда, откуда открыли; карточке блюда и меню нужно свежее меню. */
async function glBack() {
  const nav = S.nav;
  try { S.menu = await rd("menu", {}, { key: "menu", ttl: 0 }); } catch (e) {}
  if (nav === S.nav) back();
}
ACT.glSave = async (ds, el) => {
  const b = S.gi, body = {};
  ["name", "aliases", "composition", "desc", "allergens_other"].forEach(k => (body[k] = b.v[k] = $("#gl_" + k).value));
  if (!body.name.trim()) return toast("Впиши название");
  body.allergens = b.v.allergens;
  const r = await kiCall("admin_gloss_save", { ...body, ...(b.row ? { op: "update", row: b.row, was: b.was } : { op: "add" }) }, el);
  if (r) { glDone(r, "Сохранено"); await glBack(); }
};
ACT.glDel = async (ds, el) => {
  const b = S.gi;
  if (!(await confirmBox(`Удалить сноску «${b.was}»? Блюда не изменятся, пропадёт только расшифровка.`))) return;
  const r = await kiCall("admin_gloss_save", { op: "delete", row: b.row, was: b.was }, el);
  if (r) { glDone(r, "Удалено"); await glBack(); }
};
async function kiUpload(e) {
  const file = e.target.files && e.target.files[0], b = S.ki;
  if (!file) return;
  toast("Сжимаю и загружаю…");
  try {
    const data = await photoCompress(file);
    kiCollect();  // набранное не теряем
    const r = await api("admin_kitchen_photo", { sheet: b.sheet, row: b.row, was: b.was, name: b.was, data });
    kiApply(r, "Фото загружено");
    const f = kiFind(b.sheet, b.row);
    if (f) { b.v.photo = f.it.photo; b.v.photo_url = f.it.photo_url; }
    renderKitchenForm();
  } catch (err) { toast(err.message); e.target.value = ""; }
}

ACT.amMode = async ds => {
  S.am.mode = ds.m;
  if (venue() && ds.m === "kitchen" && S.amKit === undefined) { loading(); try { S.amKit = await api("admin_kitchen"); } catch (e) { S.amKit = null; } }
  drawAdminMenu();
};
ACT.amSec = ds => { if (S.am.open.has(ds.k)) S.am.open.delete(ds.k); else S.am.open.add(ds.k); drawAdminMenu(); };

// ---------- админка: техкарты ----------
async function renderAdminTk() {
  setHead(split() ? "Все рецепты" : "Техкарты", split() ? "как в таблице, по листам" : "рецепты и заготовки");
  if (!S.tkAdm) loading();
  try { S.tkAdm = await rd("admin_tk", {}, { ttl: 60000, live: true }); } catch (e) { return fail(e); }
  drawAdminTk();
}
function drawAdminTk() {
  const d = S.tkAdm;
  view.innerHTML = `<div class="muted small" style="margin:0 4px 8px">Правки сразу записываются в таблицу техкарт.</div>` +
    d.sheets.map(s => `<div class="card"><h2>${h(s.name.replace(/^ТК\s*/i, ""))} · ${s.recipes.length}${s.hidden ? " · скрыт" : ""}</h2>
      <div class="list">${s.recipes.map(r => `<div class="item tap chev" data-act="tkEdit" data-from="admin" data-sheet="${h(s.name)}" data-row="${r.row}">
        <div class="grow"><div class="t">${r.pf ? "🧪 " : ""}${h(r.name)} ${badge(r)}</div><div class="s">${h(r.ing.slice(0, 4).map(i => i.name).join(", "))}${r.ing.length > 4 ? "…" : ""}</div></div></div>`).join("")}</div>
      <button class="btn ghost sm" style="margin-top:10px" data-act="tkNew" data-from="admin" data-sheet="${h(s.name)}">＋ Техкарта</button></div>`).join("") +
    `<div class="card"><h2>Новый лист</h2><div class="row" style="gap:8px"><input class="f" id="tkSheetName" maxlength="60" autocomplete="off" placeholder="Например, Кухня">
      <button class="btn sm" data-act="tkAddSheet">Создать</button></div><div class="muted small" style="margin-top:6px">Лист получит название «ТК …» и шапку колонок.</div></div>`;
}
ACT.tkAddSheet = async (ds, el) => {
  const name = $("#tkSheetName").value.trim();
  if (!name) return toast("Впиши название листа");
  el.disabled = true;
  try { S.tkAdm = await api("admin_tk_save", { op: "add_sheet", name }); S.tk = null; rdDrop("tk", "admin_tk"); rdPut("admin_tk", {}, S.tkAdm); toast("Лист создан"); drawAdminTk(); }
  catch (e) { toast(e.message); el.disabled = false; }
};

// ---------- админка: автозаполнение графика ----------
async function renderAdminSchedfill() {
  setHead("Автозаполнение", "график");
  if (!S.sf) loading();
  try { S.sf = await api("admin_schedfill"); } catch (e) { return fail(e); }
  drawAdminSchedfill();
}
function sfReport(x, r) {
  const sd = iso => human(iso);
  const sec = (t, rows) => rows.length ? `<div class="muted small" style="margin-top:8px">${t}</div>${rows.join("")}` : "";
  return `<div style="margin-top:10px;border-top:1px solid var(--line, rgba(128,128,128,.25));padding-top:8px"><b>Отчёт</b> <span class="muted small">${h(r.at || "")}${r.sheet ? ` · лист «${h(r.sheet)}»` : ""}</span>
    <div class="stat"><span>Поставлено смен</span><span><b>${r.assigned || 0}</b></span></div>
    <div class="stat"><span>Ручных клеток оставлено</span><span><b>${r.kept || 0}</b></span></div>
    ${r.granted != null ? `<div class="stat"><span>Выходных дано</span><span><b>${r.granted}</b></span></div>` : ""}
    ${sec("Недоборы", (r.short || []).map(s => `<div class="small">${sd(s.date)} · ${h(s.section)} · ${h(s.shift)} — нужно ${s.need}, стоит ${s.got}${s.note ? ` <span class="muted">(${h(s.note)})</span>` : ""}</div>`))}
    ${sec("Отказы", (r.refused || []).map(s => `<div class="small">${h(s.name)} · ${sd(s.date)}${s.note ? ` <span class="muted">— ${h(s.note)}</span>` : ""}</div>`))}
    ${sec("Прочее", (r.other || []).map(s => `<div class="small">${h(s.name)} · ${sd(s.date)}${s.note ? ` <span class="muted">— ${h(s.note)}</span>` : ""}</div>`))}
    ${(r.rules_errors || []).length ? `<div class="small" style="color:var(--danger);margin-top:8px">${r.rules_errors.map(h).join("<br>")}</div>` : ""}
    ${(r.hours || []).length ? `<div class="muted small" style="margin-top:8px">Часы: ${r.hours.map(o => `${h(o.name)} ${hrs(o.hours)}`).join(" · ")}</div>` : ""}
    <div style="margin-top:10px">${r.published ? '<span class="tag ok">сотрудники видят</span>'
      : `<button class="btn sm" data-act="sfPublish" data-y="${x.year}" data-m="${x.month}" data-hf="${x.half}">Показать сотрудникам</button>`}</div></div>`;
}
function drawAdminSchedfill() {
  const d = S.sf, ru = d.rules || {}, errs = ru.errors || [];
  let html = `<div class="card"><h3>Таблица графика</h3>`;
  if (d.sheet_url) html += `<a class="pf" data-act="link" data-url="${h(d.sheet_url)}">Открыть таблицу</a>`;
  else if (d.own_sheet) html += `<div class="muted small">Таблица графика заведения не открылась — проверь, что файл графика — Google Таблица.</div>`;  // у заведения таблица своя, ссылку не просим
  else html += `<label class="l" style="margin-top:0">Ссылка на Google-таблицу</label>
    <input class="f" id="sfSheet" autocomplete="off" placeholder="https://docs.google.com/spreadsheets/…">
    <div class="btns" style="margin-top:8px"><button class="btn sm" data-act="sfSheet">Сохранить</button>
    <button class="btn sm ghost" data-act="sfCopy">Создать копию из xlsx</button></div>`;
  if (d.sheet_error) html += `<div class="small" style="color:var(--danger);margin-top:8px">${h(d.sheet_error)}</div>`;
  html += `</div><div class="card"><h3>Правила</h3>
    <div class="stat"><span>Строк смен</span><span>${Array.isArray(ru.shifts) ? ru.shifts.length : (ru.shifts || 0)}</span></div>
    <div class="stat"><span>Особые правила</span><span>${Array.isArray(ru.special) ? ru.special.length : (ru.special || 0)}</span></div>
    ${ru.limits ? `<div class="stat"><span>Лимиты</span><span>подряд ${ru.limits.run}, в неделю ${ru.limits.week}</span></div>` : ""}
    ${errs.length ? `<div class="small" style="color:var(--danger);margin-top:6px">${errs.map(h).join("<br>")}</div>` : ""}
    ${ru.url ? `<a class="pf" data-act="link" data-url="${h(ru.url)}">Открыть лист правил</a>` : ""}</div>`;
  for (const x of d.halves || []) {
    const ws = x.wishes || [];
    html += `<div class="card"><div class="row between"><h3>${h(x.label)}</h3><span class="muted small">${x.closed ? "приём закрыт" : `приём до ${human(x.deadline)}`}</span></div>
      <div class="muted small">Пожеланий: <b>${ws.length}</b></div>
      ${ws.length ? `<div class="list">${ws.map(w => `<div class="item"><div class="grow"><div class="t">${h(w.name)} · ${human(w.date)}</div>
        <div class="s">${h(w.reason || "")}${w.note ? ` · ${h(w.note)}` : ""}</div></div>
        <span class="tag ${w.status === "ok" ? "ok" : w.status === "no" ? "bad" : "warn"}">${w.status === "ok" ? "дали" : w.status === "no" ? "отказ" : w.status === "other" ? "решай сам" : "ждёт"}</span></div>`).join("")}</div>` : ""}
      <button class="btn" data-act="sfRun" data-y="${x.year}" data-m="${x.month}" data-hf="${x.half}">Заполнить</button>
      ${x.report ? sfReport(x, x.report) : ""}</div>`;
  }
  view.innerHTML = html;
}
ACT.sfSheet = async (ds, el) => {
  const sheet = $("#sfSheet").value.trim();
  if (!sheet) return toast("Вставь ссылку на таблицу");
  el.disabled = true;
  try { await api("admin_schedfill_sheet", { sheet }); toast("Сохранил"); renderAdminSchedfill(); } catch (e) { toast(e.message); el.disabled = false; }
};
ACT.sfCopy = async (ds, el) => {
  el.disabled = true;
  try { await api("admin_schedfill_copy"); toast("Копия создана"); renderAdminSchedfill(); }
  catch (e) { S.sf.sheet_error = e.message; drawAdminSchedfill(); }
};
ACT.sfRun = async (ds, el) => {
  const p = { year: Number(ds.y), month: Number(ds.m), half: Number(ds.hf) };
  el.disabled = true;
  try {
    try { await api("admin_schedfill_run", p); }
    catch (e) {
      if (e.status !== 409) throw e;
      if (!(await confirmBox(`${e.message}. Всё равно заполнить сейчас?`))) { el.disabled = false; return; }
      await api("admin_schedfill_run", { ...p, force: true });
    }
    toast("Заполнил"); renderAdminSchedfill();
  } catch (e) { toast(e.message); el.disabled = false; }
};
ACT.sfPublish = async (ds, el) => {
  el.disabled = true;
  try { await api("admin_schedfill_publish", { year: Number(ds.y), month: Number(ds.m), half: Number(ds.hf) }); toast("Сотрудники увидят"); renderAdminSchedfill(); }
  catch (e) { toast(e.message); el.disabled = false; }
};

/** Гостевой вход: заходил сам, владелец не пускал и не закрывал. */
const isVisitorRow = u => !u.owner && !["approved", "pending", "rejected"].includes(u.status);
/** Метка человека в списках админки. */
function userTag(u) {
  if (u.owner) return '<span class="tag">владелец</span>';
  if (u.status === "pending") return '<span class="tag warn">заявка</span>';
  if (u.fired) return `<span class="tag bad">уволен ${h(u.fired.slice(8, 10) + "." + u.fired.slice(5, 7))}</span>`;
  if (u.status === "rejected") return '<span class="tag bad">закрыт</span>';
  if (isVisitorRow(u)) return '<span class="tag">гостевой вход</span>';
  return `<span class="tag">${h(u.role || cfg().guest_role)}</span>${u.new ? ' <span class="tag warn">новый</span>' : ""}${u.no_tg ? ' <span class="tag warn">без Telegram</span>' : ""}`;
}
function renderAdminList(cat) {
  const c = ADMIN_CATS[cat], withSearch = cat === "users";
  setHead(c.title, c.hint);
  const row = u => {
    const linked = isVisitorRow(u) ? (u.requested ? `впервые ${h(u.requested.slice(8, 10) + "." + u.requested.slice(5, 7))}` : "")
      : h([u.schedule_name, u.tips_name].filter(Boolean).join(" · ") || "не связан с таблицами");
    const quick = u.status === "pending" ? `<div class="btns" style="gap:4px;flex:none"><button class="btn sm" data-act="aUser" data-id="${u.id}" data-ok="1">Пустить</button>
        <button class="btn sm danger" data-act="aUser" data-id="${u.id}" data-ok="0">✕</button></div>`
      : isVisitorRow(u) ? `<button class="btn sm" style="flex:none" data-act="aUser" data-id="${u.id}" data-ok="1">В ${guestShort()}</button>` : '<span class="chev"></span>';
    if (newLook() && !wide()) return `<div class="nl-cell nl-pers" data-act="aEdit" data-id="${u.id}"><span class="nl-av">${h(initials(u.name))}</span>
        <span class="nl-tx"><b>${h(u.name || "Без имени")} ${u.username ? `<span class="muted small">@${h(u.username)}</span>` : ""}</b><small>${userTag(u)} ${linked}</small></span>
        ${quick.includes("chev") ? `<span class="nl-chev">${nlSvg("right")}</span>` : quick}</div>`;
    return `<div class="item tap" data-act="aEdit" data-id="${u.id}"><div class="ava">${h(initials(u.name))}</div>
        <div class="grow"><div class="t">${h(u.name || "Без имени")} ${u.username ? `<span class="muted small">@${h(u.username)}</span>` : ""}</div>
        <div class="s">${userTag(u)} ${linked}</div></div>${quick}</div>`;
  };
  const drawList = () => {
    const q = withSearch ? norm(S.admQ || "") : "";
    const all = S.adm.users.filter(c.test);
    const list = q ? all.filter(u => [u.name, u.username, "@" + (u.username || ""), u.schedule_name, u.tips_name, u.role, String(u.id)]
      .some(x => x && norm(x).includes(q))) : all;
    if (!list.length) { $("#aList").innerHTML = `<div class="card">${empty(q ? "🔍" : c.icon, q ? "Никого не нашёл" : "Здесь пока никого")}</div>`; return; }
    if (!withSearch) { $("#aList").innerHTML = newLook() && !wide() ? `<div class="nl-list">${list.map(row).join("")}</div>` : `<div class="card" style="padding:0"><div class="list" style="margin:0">${list.map(row).join("")}</div></div>`; return; }
    // «Пользователи»: группы-раскрывашки; «В системе» и «Доступ закрыт» свёрнуты, при поиске раскрываются сами
    S.admOpen = S.admOpen || new Set(["pending", "visitor"]);
    const groupOf = u => u.status === "pending" ? "pending" : u.status === "approved" ? "in" : u.fired ? "fired" : u.status === "rejected" ? "closed" : "visitor";
    const groups = [["pending", "🔔 Заявки"], ["visitor", "👋 Гостевой вход"], ["in", "✅ В системе"], ["closed", "🚫 Доступ закрыт"], ["fired", "🧳 Уволены"]];
    $("#aList").innerHTML = groups.map(([k, title]) => {
      const g = list.filter(u => groupOf(u) === k);
      if (!g.length) return "";
      const open = q || S.admOpen.has(k);
      const sub = k === "in" ? (() => { const v = g.filter(u => isVipRole(u.role || cfg().guest_role)).length, p = g.filter(u => isUserRole(u.role)).length; return `сотрудники ${g.length - v - p} · ${guestShort()} ${v} · пользователи ${p}`; })() : "";
      return `<div class="card acc ${open ? "open" : ""}"><button class="acc-h" data-act="aGrp" data-k="${k}">
        <span class="grow"><b>${title}</b>${sub ? `<span class="muted small"> · ${sub}</span>` : ""}</span><span class="muted small num">${g.length}</span><span class="acc-c"></span></button>
        ${open ? `<div class="list" style="margin:0">${g.map(row).join("")}</div>` : ""}</div>`;
    }).join("");
  };
  if (withSearch) S.admRedraw = drawList;
  const draw = () => {
    if (!$("#aList")) {
      view.innerHTML = `${withSearch ? `<div id="aInv"></div><input class="search" id="aq" type="search" placeholder="Имя, @ник, роль" autocomplete="off" enterkeyhint="search" value="${h(S.admQ || "")}">` : ""}
        <div id="aList"></div><div class="muted small" style="text-align:center">${withSearch ? `«В ${guestShort()}» — откроет то, что разрешено в «Права → Гости». ` : ""}Нажми на человека, чтобы назначить роль и имена в таблицах.</div>`;
      if (withSearch) $("#aq").addEventListener("input", e => { S.admQ = e.target.value; drawList(); });
    }
    drawList();
    if (withSearch) drawInvites();
  };
  if (S.adm) draw();
  fresh("adm", "admin_overview", {}, d => { S.adm = d; draw(); });
  if (withSearch) loadInvites();
}
// ================= ПРИГЛАШЕНИЕ СОТРУДНИКА =================
/** QR-код без внешних сервисов: байтовый режим, коррекция M, версии 1–10 (до ~200 байт). Возвращает SVG-строку. */
const QR = (() => {
  const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLK = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  const raw = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; if (v >= 7) r -= 36; } return r; };
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; };
  const gen = n => { const r = new Array(n).fill(0); r[n - 1] = 1; let root = 1;
    for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { r[j] = mul(r[j], root); if (j + 1 < n) r[j] ^= r[j + 1]; } root = mul(root, 2); } return r; };
  const rem = (data, g) => { const res = new Array(g.length).fill(0); data.forEach(b => { const f = b ^ res.shift(); res.push(0); g.forEach((c, i) => { res[i] ^= mul(c, f); }); }); return res; };
  function make(text) {
    const bytes = Array.from(new TextEncoder().encode(text));
    let v = 1;
    while (v <= 10 && (Math.floor(raw(v) / 8) - ECC[v] * BLK[v]) * 8 < 4 + (v < 10 ? 8 : 16) + 8 * bytes.length) v++;
    if (v > 10) return null;
    const bits = [], put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
    const cap = (Math.floor(raw(v) / 8) - ECC[v] * BLK[v]) * 8;
    put(0, Math.min(4, cap - bits.length)); while (bits.length % 8) bits.push(0);
    for (let p = 0xEC; bits.length < cap; p ^= 0xEC ^ 0x11) put(p, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
    const nb = BLK[v], el = ECC[v], rc = Math.floor(raw(v) / 8), ns = nb - rc % nb, sl = Math.floor(rc / nb), g = gen(el), blocks = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const d = data.slice(k, k + sl - el + (i < ns ? 0 : 1)); k += d.length;
      const e = rem(d, g); if (i < ns) d.push(0); blocks.push(d.concat(e));
    }
    const words = []; for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== sl - el || j >= ns) words.push(b[i]); });
    const size = v * 4 + 17, m = Array.from({ length: size }, () => new Array(size).fill(false)), fn = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (x, y, d) => { m[y][x] = d; fn[y][x] = true; };
    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const finder = (x, y) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy)), xx = x + dx, yy = y + dy;
      if (xx >= 0 && xx < size && yy >= 0 && yy < size) set(xx, yy, d !== 2 && d !== 4); } };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    const na = v === 1 ? 0 : Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2, pos = [6];
    for (let p = size - 7; pos.length < na; p -= step) pos.splice(1, 0, p);
    pos.forEach((a, i) => pos.forEach((b, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
    const fmt = mask => {
      const d = (0 << 3) | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((d << 10) | r) ^ 0x5412, bit = i => ((b >>> i) & 1) !== 0;
      for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
      set(8, size - 8, true);
    };
    fmt(0);
    if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      const b = (v << 12) | r; for (let i = 0; i < 18; i++) { const bit = ((b >>> i) & 1) !== 0, a = size - 11 + i % 3, c = Math.floor(i / 3); set(a, c, bit); set(c, a, bit); } }
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - vert : vert;
        if (!fn[y][x] && i < words.length * 8) { m[y][x] = ((words[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0; i++; }
      }
    }
    const masks = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
      (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
    const apply = k => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && masks[k](x, y)) m[y][x] = !m[y][x]; };
    const penalty = () => {  // одноцветные ряды, блоки 2×2 и перекос тёмных/светлых — по правилам стандарта (без поиска «ложных» меток)
      let p = 0, dark = 0;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        if (m[y][x]) dark++;
        if (x + 1 < size && y + 1 < size && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
      }
      for (let a = 0; a < size; a++) [0, 1].forEach(t => { let run = 1;
        for (let b = 1; b <= size; b++) {
          const same = b < size && (t ? m[b][a] === m[b - 1][a] : m[a][b] === m[a][b - 1]);
          if (same) run++; else { if (run >= 5) p += run - 2; run = 1; }
        } });
      return p + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
    };
    let best = 0, bp = Infinity;
    for (let k = 0; k < 8; k++) { apply(k); fmt(k); const p = penalty(); if (p < bp) { bp = p; best = k; } apply(k); }
    apply(best); fmt(best);
    return { size, m };
  }
  return { svg(text) {
    const q = make(text); if (!q) return "";
    const n = q.size + 8; let d = "";
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.m[y][x]) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    return `<svg viewBox="0 0 ${n} ${n}" role="img" aria-label="QR-код приглашения" shape-rendering="crispEdges" style="width:100%;height:auto;display:block"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }, make };
})();

const invDay = s => s ? `${s.slice(8, 10)}.${s.slice(5, 7)}` : "";
/** Группа «Приглашены» над списком людей и кнопка «＋ Сотрудник». S.invs: null — ещё не знаем, false — у этого бара приглашений нет (Bus). */
function drawInvites() {
  const box = $("#aInv");
  if (!box) return;
  if (S.invs === false || S.invs === undefined) { box.innerHTML = ""; return; }
  const list = S.invs || [];
  box.innerHTML = `<button class="btn" data-act="invNew" style="margin-bottom:10px">${feat().venue ? "＋ Сотрудник" : "✉️ Пригласить по почте"}</button>
    ${list.length ? `<div class="card" style="padding:0"><div class="muted small" style="padding:12px 14px 0"><b>✉️ Приглашены</b> · ${list.length}</div><div class="list" style="margin:0">${list.map(i => `<div class="item tap" data-act="invShow" data-code="${h(i.code)}">
      <div class="ava">${h(initials(i.name))}</div><div class="grow"><div class="t">${h(i.name)}</div>
      <div class="s"><span class="tag">${h(i.role)}</span> ${i.via === "mail" ? "✉️ по почте · " : ""}ждёт · до ${h(invDay(i.expires))}</div></div>
      <button class="btn sm danger" style="flex:none" data-act="invCancel" data-code="${h(i.code)}" aria-label="Отменить приглашение">✕</button></div>`).join("")}</div></div>` : ""}`;
}
async function loadInvites() {
  if (!feat().login) { S.invs = false; drawInvites(); return; }  // у этого бара приглашений нет
  try { S.invs = (await api("admin_invites")).invites; } catch (e) { S.invs = e.status ? false : S.invs; }
  drawInvites();
}
ACT.invNew = () => push(() => renderInviteForm());
ACT.invShow = (ds, el, e) => {
  if (e.target.closest("[data-act=invCancel]")) return;
  const i = (S.invs || []).find(x => x.code === ds.code);
  if (i) push(() => renderInviteShow(i));
};
ACT.invCancel = async (ds, el) => {
  const i = (S.invs || []).find(x => x.code === ds.code);
  if (!(await confirmBox(`Отменить приглашение для «${i ? i.name : ""}»? Ссылка перестанет работать.`))) return;
  el.disabled = true;
  try { S.invs = (await api("admin_invite_cancel", { code: ds.code })).invites; toast("Приглашение отменено"); drawInvites(); }
  catch (e) { toast(e.message); el.disabled = false; }
};
async function renderInviteForm() {
  const bus = !feat().venue;  // у Bus приглашение только по почте и только роль: ставки, график и таблица чаевых — в таблицах
  setHead(bus ? "Приглашение по почте" : "Новый сотрудник", bus ? "роль и почта" : "приглашение по ссылке");
  loading();
  let roles = [];
  if (bus || !S.me.is_owner) {  // ставки назначает только владелец; у Bus их нет вовсе: роли берём из списка приглашений
    try { roles = (await api("admin_invites")).roles.map(r => ({ role: r, rate: 0, coef: 1 })); } catch (e) { return fail(e); }
  } else try {
    const p = await rd("admin_pay");
    roles = p.roles.map(r => ({ role: r.role, rate: r.rate_set ? r.rate : 0, coef: r.coef }));
  } catch (e) {
    try { roles = (await rd("admin_rates")).roles.map(r => ({ role: r.role, rate: r.rate, coef: 1 })); } catch (e2) { return fail(e2); }
  }
  S.invRoles = roles;
  S.invVia = bus ? "mail" : "telegram";
  if (bus) {
    view.innerHTML = `<div class="card">
      <label class="l" style="margin-top:0">Имя</label><input class="f" id="ivName" autocomplete="off" placeholder="Иван Котов" maxlength="80">
      <label class="l">Роль</label><select class="f" id="ivRole">${roles.map(r => `<option>${h(r.role)}</option>`).join("")}</select>
      <label class="l">Почта человека <span class="muted small">(на неё придёт письмо со ссылкой)</span></label><input class="f" id="ivEmail" type="email" inputmode="email" autocomplete="off" autocapitalize="off" maxlength="120" placeholder="name@example.com">
      <button class="btn" data-act="invCreate" style="margin-top:14px">Отправить приглашение на почту</button></div>
      <div class="muted small" style="text-align:center">Человеку уйдёт письмо со ссылкой на приложение. Он введёт код из письма и придумает пароль — Telegram не нужен. Ссылка действует 7 дней. С таблицами (график, чаевые) его свяжете вы в карточке человека.</div>`;
    return;
  }
  view.innerHTML = `<div class="seg" id="ivVia"><button data-act="ivVia" data-v="telegram" class="on">Telegram</button><button data-act="ivVia" data-v="mail">Почта</button></div>
    <div class="card">
    <label class="l" style="margin-top:0">Имя</label><input class="f" id="ivName" autocomplete="off" placeholder="Иван Котов" maxlength="80">
    <label class="l">Роль</label><select class="f" id="ivRole">${roles.map(r => `<option>${h(r.role)}</option>`).join("")}</select>
    <label class="l">Телефон <span class="muted small">(для графика, не обязательно)</span></label><input class="f" id="ivPhone" type="tel" inputmode="tel" autocomplete="off" placeholder="+7 900 000-00-00">
    <label class="l">Имя в таблице чаевых</label><input class="f" id="ivTips" autocomplete="off" maxlength="80" placeholder="как в таблице">
    <label class="l" id="ivEmailL">Почта для входа без Telegram <span class="muted small">(не обязательно)</span></label><input class="f" id="ivEmail" type="email" inputmode="email" autocomplete="off" autocapitalize="off" maxlength="120" placeholder="name@example.com">
    ${S.me.is_owner ? `<div class="row" style="margin-top:10px;gap:10px"><div class="grow"><label class="l" style="margin-top:0">Ставка, ₽/ч</label><input class="f num" id="ivRate" type="number" inputmode="decimal" min="0" step="10"></div>
      <div class="grow"><label class="l" style="margin-top:0">Коэффициент</label><input class="f num" id="ivCoef" type="number" inputmode="decimal" min="0" max="10" step="0.1"></div></div>
    <div class="muted small" id="ivHint" style="margin-top:4px"></div>` : ""}
    <div class="row between" style="margin-top:14px"><div class="grow"><div class="t">Сразу добавить в график</div><div class="muted small">Текущий месяц и следующий, если лист уже есть</div></div>
      <label class="switch"><input type="checkbox" id="ivSched" checked><span></span></label></div>
    <button class="btn" data-act="invCreate" style="margin-top:14px">Создать приглашение</button></div>
    <div class="muted small" id="ivNote" style="text-align:center">Ссылку отправьте человеку — он откроет её в Telegram, и доступ откроется сам, без заявки.</div>`;
  const hint = () => {
    const r = roles.find(x => x.role === $("#ivRole").value) || {};
    if (!$("#ivRate")) return;
    $("#ivRate").placeholder = r.rate ? "по роли: " + r.rate : "по роли";
    $("#ivCoef").placeholder = "по роли: " + (r.coef ?? 1);
    $("#ivHint").textContent = `Пустые поля — как у роли «${r.role || ""}»: ставка ${r.rate ? r.rate + " ₽/ч" : "не задана"}, коэффициент ${r.coef ?? 1}.`;
  };
  $("#ivRole").addEventListener("change", hint); hint();
  let touched = false;
  $("#ivTips").addEventListener("input", () => { touched = true; });
  $("#ivName").addEventListener("input", e => { if (!touched) $("#ivTips").value = e.target.value; });  // пока имя в таблице не правили руками — то же, что имя
}
ACT.ivVia = (ds, el) => {
  S.invVia = ds.v;
  document.querySelectorAll("#ivVia button").forEach(b => b.classList.toggle("on", b.dataset.v === ds.v));
  const mail = ds.v === "mail";
  $("#ivEmailL").innerHTML = mail ? 'Почта человека <span class="muted small">(обязательно: на неё придёт письмо со ссылкой)</span>' : 'Почта для входа без Telegram <span class="muted small">(не обязательно)</span>';
  $("#ivNote").textContent = mail ? "Человеку уйдёт письмо со ссылкой на приложение. Он введёт код из письма и придумает пароль — Telegram не нужен. Ссылка действует 7 дней."
    : "Ссылку отправьте человеку — он откроет её в Telegram, и доступ откроется сам, без заявки.";
  $("[data-act=invCreate]").textContent = mail ? "Отправить приглашение на почту" : "Создать приглашение";
};
ACT.invCreate = async (ds, el) => {
  const name = $("#ivName").value.trim(), mail = S.invVia === "mail";
  if (!name) { toast("Впишите имя"); $("#ivName").focus(); return; }
  if (mail && !MAIL_RE.test($("#ivEmail").value.trim())) { toast("Впишите почту человека"); $("#ivEmail").focus(); return; }
  el.disabled = true;
  const bus = !feat().venue;
  const body = bus ? { name, role: $("#ivRole").value } : { name, role: $("#ivRole").value, phone: $("#ivPhone").value.trim(), tips_name: $("#ivTips").value.trim(),
    add_to_schedule: $("#ivSched").checked };
  if ($("#ivEmail").value.trim()) body.email = $("#ivEmail").value.trim();
  if (mail) body.via = "mail";
  if ($("#ivRate")) { body.rate = $("#ivRate").value.trim(); body.coef = $("#ivCoef").value.trim(); }
  try {
    const r = await api("admin_invite_create", body);
    S.invs = [r.invite].concat((S.invs || []).filter(x => x.code !== r.invite.code));
    renderInviteShow(r.invite, r.schedule, r.mail);
  } catch (e) { toast(e.message); el.disabled = false; }
};
function renderInviteShow(inv, sched, mail) {
  setHead("Приглашение", inv.name);
  const days = Math.max(1, Math.ceil((Date.parse(inv.expires) - Date.now()) / 864e5)), qr = QR.svg(inv.link);
  const sc = sched || null;
  view.innerHTML = `<div class="card"><div class="row" style="gap:12px"><div class="ava big">${h(initials(inv.name))}</div>
      <div class="grow"><h3>${h(inv.name)}</h3><div class="muted small">${h(inv.role)}${inv.phone ? " · " + h(inv.phone) : ""}</div></div></div>
    ${sc ? `<div class="small" style="margin-top:10px">${sc.months.length ? `📅 Добавлен в график: ${sc.months.map(h).join(", ")}` : "📅 В график не добавлен"}${sc.notes.length ? `<div class="muted small">${sc.notes.map(h).join("<br>")}</div>` : ""}</div>` : (inv.schedule && inv.schedule.length ? `<div class="small" style="margin-top:10px">📅 В графике: ${inv.schedule.map(h).join(", ")}</div>` : "")}</div>
    ${inv.via === "mail" ? `<div class="card"><div class="t">✉️ Письмо на ${h(inv.email)}</div>
      ${mail && !mail.sent ? `<div class="small" style="color:var(--danger);margin-top:4px">Письмо не ушло: ${h(mail.error || "ошибка")}. Приглашение сохранено — отправьте письмо ещё раз.</div>`
        : `<div class="muted small" style="margin-top:4px">${mail ? "Письмо со ссылкой отправлено." : "Письмо со ссылкой отправлено при создании."} Человек откроет ссылку, введёт код из письма и задаст пароль.</div>`}
      <button class="btn ghost" data-act="invResend" data-code="${h(inv.code)}" style="margin-top:8px">Отправить письмо ещё раз</button></div>` : ""}
    <div class="card"><label class="l" style="margin-top:0">Ссылка-приглашение</label>
      <div class="row"><input class="f" readonly id="ivLink" value="${h(inv.link)}"><button class="btn sm" data-act="invCopy">Скопировать</button></div>
      <button class="btn" data-act="invShare" style="margin-top:10px">Поделиться</button>
      ${qr ? `<div style="max-width:220px;margin:14px auto 0;border-radius:10px;overflow:hidden;border:1px solid var(--line)">${qr}</div><div class="muted small" style="text-align:center;margin-top:6px">Можно показать QR с экрана — человек наведёт камеру</div>` : ""}
      <div class="muted small" style="margin-top:12px">Ссылка действует ${days} ${days === 1 ? "день" : days < 5 ? "дня" : "дней"} (до ${h(invDay(inv.expires))}), одна на человека. Отменить можно в списке людей, в группе «Приглашены».</div></div>`;
  S.invCur = inv;
}
ACT.invResend = async (ds, el) => {
  el.disabled = true;
  try { S.invs = (await api("admin_invite_resend", { code: ds.code })).invites; toast("Письмо отправлено ещё раз"); }
  catch (e) { toast(e.message); }
  el.disabled = false;
};
ACT.invCopy = async () => toast((await copyText(S.invCur.link)) ? "Ссылка скопирована" : "Не получилось скопировать");
ACT.invShare = async () => {
  const inv = S.invCur, text = inv.via === "mail" ? `${inv.name}, вас приглашают в приложение бара. Откройте ссылку и зарегистрируйтесь по коду из письма:`
    : `${inv.name}, вас приглашают в приложение бара. Откройте ссылку в Telegram — доступ откроется сразу:`;
  if (navigator.share) { try { await navigator.share({ text, url: inv.link }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
  const url = "https://t.me/share/url?url=" + encodeURIComponent(inv.link) + "&text=" + encodeURIComponent(text);
  if (tg && tg.openTelegramLink) tg.openTelegramLink(url); else window.open(url);
};
function initials(name) { return initialsOf(name); }
function renderAdminMoney() {
  setHead("Деньги");
  const a = S.adm;
  view.innerHTML = `<div class="card" style="padding:0"><div class="list" style="margin:0">
    ${mod("tips") ? `<div class="item tap chev" data-act="aOpen" data-s="tips"><div class="t">Неделя: к выдаче по всем</div></div>` : ""}
    ${mod("salary") ? `<div class="item tap chev" data-act="aOpen" data-s="salary"><div class="t">Зарплата всех за месяц</div></div>` : ""}
    ${venue() && LS.get("payOk") === true ? `<div class="item tap chev" data-act="aPay"><div class="t">Ставки и чаевые</div><div class="s">ставки, «Взял», выручка, процент</div></div>` : ""}
    ${mod("waiters") && !(venue() && LS.get("payOk") === true) ? `<div class="item tap chev" data-act="aRates"><div class="t">Ставка за час по ролям</div></div>` : ""}</div></div>
    ${mod("tips") ? `<div class="card"><label class="l" style="margin-top:0">Нетмонет</label>
    <select class="f" id="aNmWeek">${nmOptions(LS.get("nmWeeks")) || `<option value="">Эта неделя · «${h(a.week.tab)}»</option><option disabled>загружаю прошлые недели…</option>`}</select>
    <div class="row" style="margin-top:8px"><input class="f num" id="aNm" type="number" inputmode="decimal" placeholder="9080"><button class="btn sm" data-act="aNm">Записать</button></div>
    <div class="muted small" style="margin-top:8px">Можно за эту неделю или за прошлые, пока их лист не занят новой неделей. Лист для этой недели выбирается сам; исправить — в «Данных».</div></div>` : ""}`;
  if (venue() && mod("tips") && LS.get("payOk") === null) {  // «Ставки и чаевые» есть не у всех заведений: узнаём один раз (у Bus деньги правятся в таблице)
    api("admin_pay").then(r => { S.pay = { seg: "people", d: r, at: Date.now() }; LS.set("payOk", true); if (view.dataset.s === "renderAdminMoney") renderAdminMoney(); })
      .catch(e => { if (e.status) { LS.set("payOk", false); if (view.dataset.s === "renderAdminMoney" && mod("waiters")) renderAdminMoney(); } });
  }
  if (mod("tips")) api("admin_netmonet_weeks").then(r => {  // прошлые недели и что уже вписано; запоминаем — в следующий раз список сразу полный
    LS.set("nmWeeks", r.weeks);
    const sel = $("#aNmWeek");
    if (!sel) return;
    const keep = sel.value;
    sel.innerHTML = nmOptions(r.weeks);
    sel.value = keep;
    if (sel.selectedIndex < 0) sel.selectedIndex = 0;
  }).catch(() => { const sel = $("#aNmWeek"); if (sel && sel.options[1] && sel.options[1].disabled) sel.options[1].remove(); });
}
function nmOptions(weeks) {
  if (!weeks || !weeks.length) return "";
  const dm = iso => `${+iso.slice(8, 10)}.${iso.slice(5, 7)}`;
  return weeks.map((w, n) => `<option value="${n ? w.monday : ""}">${n === 0 ? "Эта неделя · " : n === 1 ? "Прошлая · " : ""}${dm(w.monday)}–${dm(addDaysIso(w.monday, 6))} · ${h(w.tab)}${w.value ? ` · ${h(w.value)}` : ""}</option>`).join("");
}
function renderAdminData() {
  setHead("Данные");
  const a = S.adm;
  view.innerHTML = `<div class="card"><button class="btn ghost" data-act="aRefresh">🔄 Перечитать таблицы сейчас</button>
    ${mod("menu") && !alOn() ? `<button class="btn ghost" data-act="aAllergen">🧾 Дописать аллергены из ТК в таблицу</button>` : ""}</div>
    ${mod("salary") ? `<div class="card tapcard row between" data-act="aClear"><div><div class="t">🧹 Очистить листы недель</div>
      <div class="muted small">Перед новым месяцем: стирает часы и чаевые, сначала копирует в архив</div></div><span class="chev"></span></div>` : ""}
    ${mod("tips") ? `<div class="card"><label class="l" style="margin-top:0">Лист для этой недели (с ${h(human(a.week.monday))})</label>
    <select class="f" id="aWeek">${a.week.tabs.map(t => `<option ${t === a.week.tab ? "selected" : ""}>${h(t)}</option>`).join("") || `<option>${h(a.week.tab)}</option>`}</select>
    <div class="muted small" style="margin-top:6px">Выбирается сам: следующий после прошлой недели. Меняй, только если программа ошиблась — сюда пойдут все часы и чаевые этой недели. Посмотреть другие недели — «Деньги» → «Неделя».</div></div>` : ""}
    <div class="card"><div class="stat"><span>Бот на компьютере</span><span>${a.bot_online ? '<span class="tag ok">на связи</span>' : '<span class="tag bad">не на связи</span>'}</span></div>
    ${mod("menu") && !alOn() ? `<div class="stat"><span>Лист «Аллергены»</span><span>${a.allergen_sheet ? "заполнен" : "пустой"}</span></div>` : ""}
    <div class="muted small" style="margin-top:6px">Без бота не работают «Чай» в чате, часы в личке и напоминания. Приложение работает и без него.</div></div>`;
  if ($("#aWeek")) $("#aWeek").addEventListener("change", async e => {
    const t = e.target.value;
    if (!confirm(`Писать неделю с ${human(a.week.monday)} в лист «${t}»? Все часы и чаевые этой недели пойдут туда.`)) { e.target.value = a.week.tab; return; }
    try { await api("admin_week", { tab: t }); a.week.tab = t; toast("Лист недели изменён"); }
    catch (er) { e.target.value = a.week.tab; toast(er.message); }
  });
}

// ---------- админка: настройки бара ----------
/**
 * Настройки заведения кнопками и полями — пишутся в лист «Настройки». Изменения копятся в черновике
 * и уходят одной кнопкой «Сохранить»; уйти назад без сохранения — черновик пропадёт.
 */
// ---------- «Права»: таблица ролей × права (только владелец; у заведений) ----------
ACT.stPerms = () => push(renderAdminPerms);
async function renderAdminPerms() {
  setHead("Права", cards() ? "по ролям и отдельным людям" : "по ролям");
  loading();
  if (cards()) try { S.adm = await rd("admin_overview", {}, { key: "adm", ttl: 0 }); } catch (e) {}
  try { S.pm = await rd("admin_perms", {}, { live: true, ok: () => !S.pmPend }); } catch (e) { return fail(e); }
  drawAdminPerms();
}
function drawAdminPerms() {
  const pm = S.pm, groups = pm.groups.map(g => ({ ...g, keys: pm.keys.filter(k => k.group === g.key) })).filter(g => g.keys.length);
  const sw = (r, k) => `<label class="switch"><input type="checkbox" data-pmr="${h(r)}" data-pmk="${k}" ${pm.table[r] && pm.table[r][k] ? "checked" : ""}><span></span></label>`;
  const table = `<div class="card pm-wide"><div class="pm-scroll"><table class="t pm-t"><tr><th rowspan="2">Роль</th>${groups.map(g => `<th class="pm-g" colspan="${g.keys.length}">${h(g.title)}</th>`).join("")}</tr>
    <tr>${groups.flatMap(g => g.keys).map(k => `<th class="pm-k">${h(pmT(k))}</th>`).join("")}</tr>
    ${pm.roles.map(r => `<tr><td><b>${h(r)}</b></td>${groups.flatMap(g => g.keys).map(k => `<td class="pm-c">${sw(r, k.key)}</td>`).join("")}</tr>`).join("")}</table></div></div>`;
  const roleCards = `<div class="pm-cards">${pm.roles.map(r => `<div class="card"><h2>${h(r)}</h2>${groups.map(g => `<div class="mgroup">${h(g.title)}</div>
    <div class="list" style="margin:0">${g.keys.map(k => `<div class="item"><div class="grow t">${h(pmT(k))}</div>${sw(r, k.key)}</div>`).join("")}</div>`).join("")}</div>`).join("")}</div>`;
  view.innerHTML = `<div class="muted small" style="margin:0 4px 10px">«Видит» — что открывается роли в приложении. «Может править» — какие экраны админки роль получает в «Ещё → Управление». Деньги, настройки и права остаются только у владельца. ${cards() ? "" : "Исключения для одного человека — в его карточке."}</div>${pmPeopleCard()}${cards() ? '<h2 class="pm-h">Права ролей</h2>' : ""}${table}${roleCards}${guestPermsCard()}`;
  view.querySelectorAll("input[data-pmr]").forEach(inp => inp.addEventListener("change", () => pmSetRole(inp.dataset.pmr, inp.dataset.pmk, inp.checked)));
  view.querySelectorAll("input[data-pmg]").forEach(inp => inp.addEventListener("change", () => pmSetGuest(inp.dataset.pmg, inp.dataset.pmk, inp.checked)));
}
/** Названия прав — словами экранов приложения. */
const PM_T = { tk: "Рецепты и заготовки", stock: "Сток: видеть и отмечать остатки", edit_tk: "Рецепты и заготовки (добавлять, менять, удалять)", edit_stock: "Сток (бутылки, минимумы, заказ поставщикам)", edit_flow: "Задачи на смену и шаги смены (раздавать, получать оповещения)" };
const pmT = k => (cards() && PM_T[k.key]) || k.title;
/** Кому из сотрудников можно выдать личные права: пущен, не владелец, не гость, не уволен. */
const pmStaff = () => ((S.adm && S.adm.users) || []).filter(u => u.status === "approved" && !u.owner && !u.fired && !isGuestRoleName(u.role))
  .sort((a, b) => (pmDiff(b).length > 0) - (pmDiff(a).length > 0) || String(a.name).localeCompare(String(b.name), "ru"));
/** Личные отличия человека от его роли: [{k, on}]. Совпадающее с ролью не показываем. */
function pmDiff(u) {
  const base = S.pm.table[u.role] || {}, ov = S.pm.users[String(u.id)] || {};
  return S.pm.keys.filter(k => k.key in ov && ov[k.key] !== !!base[k.key]).map(k => ({ k, on: ov[k.key] }));
}
/** «Меню бара и кухни» → «правит меню бара и кухни»: в двух группах есть права с одинаковым названием. */
const pmName = k => (k.group === "edit" ? "правка: " : "") + pmT(k).replace(/\s*\(.*\)$/, "").toLowerCase();
const pmDiffText = d => d.map(x => (x.on ? "＋ " : "− ") + pmName(x.k)).join(" · ");
function pmPeopleCard() {
  if (!cards()) return "";
  const list = pmStaff();
  return `<div class="card pm-ppl"><h2>Отдельным людям</h2><div class="muted small" style="margin-bottom:6px">Нажми на человека, чтобы дать или убрать права только ему. Роль при этом не меняется.</div>
    ${list.length ? list.map(u => { const d = pmDiff(u);
      return `<button class="pm-p" data-act="pmPerson" data-id="${u.id}"><span class="grow"><b>${h(u.name || "Без имени")}</b><small>${h(u.role || "роль не назначена")}${d.length ? "" : " · права как у роли"}</small>${d.length ? `<small class="pm-d">${h(pmDiffText(d))}</small>` : ""}</span><span class="acc-c" aria-hidden="true"></span></button>`; }).join("")
      : '<div class="muted">Здесь появятся сотрудники, когда ты пустишь их в приложение.</div>'}</div>`;
}
ACT.pmPerson = ds => { const id = Number(ds.id); push(() => renderPmPerson(id)); };
/** Права одного человека: переключатель показывает, что доступно на деле; отличие от роли подписано. */
async function renderPmPerson(id) {
  setHead("Права человека");
  if (!S.pm || !S.adm) { loading(); try { [S.pm, S.adm] = await Promise.all([rd("admin_perms"), rd("admin_overview", {}, { key: "adm" })]); } catch (e) { return fail(e); } }
  S.pmPid = id;
  drawPmPerson();
}
function drawPmPerson() {
  const pm = S.pm, u = S.adm.users.find(x => x.id === S.pmPid);
  if (!u) { view.innerHTML = empty("😕", "Человек не найден"); return; }
  setHead(u.name || "Без имени", u.role ? `права · роль «${u.role}»` : "права · роль не назначена");
  const base = pm.table[u.role] || {}, ov = pm.users[String(u.id)] || {}, d = pmDiff(u);
  view.innerHTML = `<p class="muted" style="margin:4px 6px 12px">Переключатели действуют только на этого человека и сохраняются сразу. Он увидит изменения, когда откроет приложение заново.</p>
    ${pm.groups.map(g => { const ks = pm.keys.filter(k => k.group === g.key); return ks.length ? `<div class="card"><h2>${h(g.title)}</h2>${ks.map(k => {
      const own = d.some(x => x.k.key === k.key), on = k.key in ov ? ov[k.key] : !!base[k.key];
      return `<label class="pm-row"><span class="grow"><b>${h(pmT(k))}</b>${own ? `<small class="pm-d">лично · у роли ${base[k.key] ? "есть" : "нет"}</small>` : ""}</span><span class="switch"><input type="checkbox" data-pmp="${k.key}" ${on ? "checked" : ""}><span></span></span></label>`; }).join("")}</div>` : ""; }).join("")}
    <p class="muted small" style="margin:0 6px 12px">Деньги, настройки бара и сами права остаются только у владельца.</p>
    ${Object.keys(ov).length ? '<button class="btn ghost" data-act="pmReset">Вернуть как у роли</button>' : ""}`;
  view.querySelectorAll("input[data-pmp]").forEach(i => i.addEventListener("change", async () => {
    const key = i.dataset.pmp;
    haptic();
    // совпало с ролью — личное право не нужно: дальше человек снова живёт по роли
    await pmUserSet(u.id, key, i.checked === !!base[key] ? null : i.checked, () => { const y = window.scrollY; drawPmPerson(); window.scrollTo(0, y); const e = view.querySelector(`input[data-pmp="${key}"]`); if (e) e.focus({ preventScroll: true }); }, () => S.pmPid === u.id && !!view.querySelector("input[data-pmp]"));
  }));
}
ACT.pmReset = async (ds, el) => {
  const id = S.pmPid, u = S.adm.users.find(x => x.id === id), ov = S.pm.users[String(id)] || {};
  if (!(await confirmBox(`Вернуть «${(u && u.name) || ""}» права роли? Личные отличия пропадут.`))) return;
  el.disabled = true;
  try {
    for (const key of Object.keys(ov)) S.pm = await api("admin_perms_save", { user_id: id, key, value: null });
    rdPut("admin_perms", {}, S.pm); toast("Права как у роли");
  } catch (e) { rdDrop("admin_perms"); toast(e.message); }
  if (S.pmPid === id && view.querySelector("input[data-pmp]")) drawPmPerson();
};
/** Блок «Гости»: что видит «Гость» (вход без одобрения) и «ВИП-гость». Служебное гостям не открывается никакой галочкой. */
function guestPermsCard() {
  const g = S.pm.guests;
  if (!g || !g.keys.length) return "";
  const title = k => k.key === "g_bar" && cfg().checkin_title ? cfg().checkin_title + (cfg().friends_title && mod("friends") ? " и " + cfg().friends_title : "") : k.title;
  const cell = (kind, k) => k.who.includes(kind) ? `<label class="switch"><input type="checkbox" data-pmg="${kind}" data-pmk="${k.key}" ${g.table[kind] && g.table[kind][k.key] ? "checked" : ""}><span></span></label>` : `<span class="muted" title="Этому виду гостей недоступно">—</span>`;
  return `<div class="card"><h2>Гости</h2><div class="muted small" style="margin-bottom:8px">Что видят гости приложения. «Гость» — открыл приложение, не нажав /start в боте. «Пользователь» — нажал /start, пускается сразу. «${h(cfg().guest_role || "ВИП-гость")}» — пущен тобой. Техкарты, сток, график, деньги и прочее служебное гостям не открывается.</div>
    <div class="pm-scroll"><table class="t pm-t"><tr><th>Раздел</th>${g.kinds.map(x => `<th class="pm-k">${h(x.key === "vip" ? cfg().guest_role || x.title : x.title)}</th>`).join("")}</tr>
    ${g.keys.map(k => `<tr><td>${h(title(k))}</td>${g.kinds.map(x => `<td class="pm-c">${cell(x.key, k)}</td>`).join("")}</tr>`).join("")}</table></div></div>`;
}
async function pmSetGuest(kind, key, val) {
  const g = S.pm.guests, was = !!(g.table[kind] && g.table[kind][key]);
  g.table[kind][key] = val;
  const sync = v => view.querySelectorAll("input[data-pmg]").forEach(x => { if (x.dataset.pmg === kind && x.dataset.pmk === key) x.checked = v; });
  S.pmPend++;
  try {
    const r = await api("admin_guest_perms_save", { who: kind, key, value: val });
    if (--S.pmPend === 0) { S.pm = r; rdPut("admin_perms", {}, r); }
    toast("Сохранено");
  } catch (e) {
    S.pmPend--; g.table[kind][key] = was; sync(was); toast(e.message);
  }
}
S.pmPend = 0;
async function pmSetRole(role, key, val) {
  const pm = S.pm, was = !!(pm.table[role] && pm.table[role][key]);
  pm.table[role] = pm.table[role] || {};
  if (val) pm.table[role][key] = true; else delete pm.table[role][key];
  const sync = v => view.querySelectorAll("input[data-pmr]").forEach(x => { if (x.dataset.pmr === role && x.dataset.pmk === key) x.checked = v; });
  sync(val); S.pmPend++;
  try {
    const r = await api("admin_perms_save", { role, key, value: val });
    if (--S.pmPend === 0) { S.pm = r; rdPut("admin_perms", {}, r); }
    toast("Сохранено");
  } catch (e) {
    S.pmPend--;
    if (was) pm.table[role][key] = true; else delete pm.table[role][key];
    sync(was); toast(e.message);
  }
}
async function renderAdminSettings() {
  setHead("Настройки бара");
  if (!S.st) loading();
  try { S.st = { d: await rd("admin_settings", {}, { live: true, ok: () => !(S.st && Object.keys(S.st.draft).length) }), draft: {} }; } catch (e) { return fail(e); }
  // свой бот и таблицы, которые сервер сам создать не может (только общий сервер; у прежнего скрипта такого действия нет — тогда блока нет)
  try { S.stBot = await api("admin_bot"); } catch (e) { S.stBot = null; }
  drawAdminSettings();
}
function stVal(key, item) { return key in S.st.draft ? S.st.draft[key] : item ? item.value : undefined; }
function stModOn(key) {
  const m = S.st.d.modules.find(x => x.key === key);
  if (!m) return true;
  const k = "MOD_" + key.toUpperCase();
  return k in S.st.draft ? S.st.draft[k] : m.on;
}
function stRoles() { const it = S.st.d.groups.flatMap(g => g.items).find(i => i.key === "ROLES"); return stVal("ROLES", it) || []; }
function drawAdminSettings() {
  const d = S.st.d, dirty = Object.keys(S.st.draft).length;
  const field = i => {
    const v = stVal(i.key, i), help = i.help ? `<div class="muted small" style="margin-top:4px">${h(i.help)}</div>` : "";
    const lab = `<label class="l">${h(i.label)}</label>`;
    if (i.kind === "text") return `<div>${lab}<input class="f" data-st="${i.key}" value="${h(v)}" autocomplete="off">${help}</div>`;
    if (i.kind === "num") return `<div>${lab}<input class="f num" style="max-width:120px" type="number" inputmode="numeric" min="${i.min ?? ""}" max="${i.max ?? ""}" data-st="${i.key}" value="${h(v)}">${help}</div>`;
    if (i.kind === "area") return `<div>${lab}<textarea class="f" rows="3" data-st="${i.key}" placeholder="Пусто — стандартное">${h(v)}</textarea>${help}</div>`;
    if (i.kind === "tags") return `<div>${lab}<div class="chips wrap">${(v || []).map((t, n) => `<span class="chip on">${h(t)}<button class="chipx" data-act="stTagDel" data-k="${i.key}" data-n="${n}" aria-label="Убрать">✕</button></span>`).join("") || '<span class="muted small">пусто</span>'}</div>
      <div class="row"><input class="f" id="stAdd_${i.key}" placeholder="Добавить…" autocomplete="off" enterkeyhint="done"><button class="btn sm" data-act="stTagAdd" data-k="${i.key}">Добавить</button></div>${help}</div>`;
    if (i.kind === "color") { const cur = String(v || "").toLowerCase(), own = cur && !NL_ACCS.some(x => x[0] === cur);
      return `<div>${lab}<div class="nl-sws">${NL_ACCS.map(([c, t], n) => `<button class="nl-sw ${cur === c || (!cur && !n) ? "on" : ""}" style="--c:${c}" data-act="stColor" data-c="${c}" aria-label="${t}" title="${t}"></button>`).join("")}
        <label class="nl-sw nl-own ${own ? "on" : ""}" style="--c:${own ? cur : "#888"}" title="Свой цвет"><input type="color" data-stc="${i.key}" value="${own ? cur : "#2468c4"}" aria-label="Свой цвет"></label></div>${help}</div>`; }
    if (i.kind === "pick") { const pick = new Set(v || []);
      return `<div>${lab}<div class="chips wrap">${stRoles().map(r => `<button class="chip ${pick.has(r) ? "on" : ""}" data-act="stPick" data-k="${i.key}" data-r="${h(r)}">${h(r)}</button>`).join("")}</div>${help}</div>`; }
    return "";
  };
  const group = g => {
    const items = g.items.filter(i => !i.mod || stModOn(i.mod));
    return items.length ? `<div class="card"><h2>${h(g.title)}</h2>${items.map(field).join("")}</div>` : "";
  };
  const mods = `<div class="card"><h2>Разделы приложения</h2><div class="muted small">Выключенный раздел пропадает у всех. Данные в таблицах остаются.</div>
    <div class="list" style="margin-top:6px">${d.modules.map(m => {
      const on = stModOn(m.key), blocked = on && m.need.length && !m.need.every(n => { const x = d.modules.find(y => y.title === n); return x && stModOn(x.key); });
      return `<div class="item"><div class="grow"><div class="t" style="${on ? "" : "color:var(--hint)"}">${h(m.key === "guestshift" && evOn() ? "Расчёт на мероприятие" : m.title)}</div>
        ${m.need.length ? `<div class="s">${blocked ? '<span class="tag warn">не работает</span> ' : ""}нужен раздел «${h(m.need.join("», «"))}»</div>` : ""}</div>
        ${m.own ? '<span class="tag">только у вас</span>' : `<label class="switch"><input type="checkbox" data-stmod="${m.key}" ${on ? "checked" : ""}><span></span></label>`}</div>`;
    }).join("")}</div></div>`;
  const tables = d.tables.length || d.sheet_url ? `<div class="card"><h2>Таблицы</h2><div class="list">
      ${d.tables.map(t => `<div class="item tap chev" data-act="link" data-url="${h(t.url)}"><div class="t">📄 ${h(t.title)}</div></div>`).join("")}
      ${d.sheet_url ? `<div class="item tap chev" data-act="link" data-url="${h(d.sheet_url)}"><div class="grow"><div class="t">⚙️ Лист «Настройки»</div><div class="s">Все настройки списком — для тонкой правки</div></div></div>` : ""}</div>
    ${d.can_look ? `<button class="btn ghost" data-act="stLook">🎨 Оформить таблицы заново</button><div class="muted small" style="margin-top:6px">Цвета, подсказки в заголовках и лист «Как заполнять». Данные не меняются.</div>` : ""}</div>` : "";
  const warn = d.warnings && d.warnings.length ? `<div class="card"><h2>Проверьте</h2>${d.warnings.map(w => `<div class="small">⚠️ ${h(w)}</div>`).join("")}</div>` : "";
  const perms = d.perms ? `<div class="card" style="padding:0"><div class="item tap chev" data-act="stPerms"><div class="grow"><div class="t">🔑 Права</div>
    <div class="s">${cards() ? "Кто что видит и может править: роли и отдельные люди" : "Что видит и что может править каждая роль"}</div></div></div></div>` : "";
  const sb = S.stBot, bot = sb && sb.bot;
  const botState = { ok: "работает", conflict: "токен ещё опрашивает другой процесс — остановите бота на старом месте", error: "нет связи с Telegram", unauthorized: "токен отозван", starting: "запускается", stopped: "остановлен" };
  const botCard = sb ? `<div class="card"><h2>Свой бот</h2>
    <div class="muted small">${bot.connected ? `Подключён: @${h(bot.username)} — ${h(botState[bot.state] || bot.state)}.` : "Сейчас бар работает через общий бот «Барная книга». Свой бот — по желанию: создай его у @BotFather (/newbot) и вставь токен."}</div>
    ${sb.note ? `<div class="small" style="margin-top:6px">⚠️ ${h(sb.note)}</div>` : ""}
    <input class="f" id="stBotToken" placeholder="123456789:AAE…" autocomplete="off" spellcheck="false" style="margin-top:8px">
    <div class="row"><button class="btn sm" data-act="stBotSave">${bot.connected ? "Заменить бота" : "Подключить бота"}</button>${bot.connected ? '<button class="btn sm ghost" data-act="stBotOff">Отключить</button>' : ""}</div>
    <div class="muted small" style="margin-top:6px">Токен — как пароль: в таблицу он не пишется и после сохранения нигде не показывается.</div></div>` : "";
  const formCard = sb && sb.form ? `<div class="card"><h2>Таблицы для разделов</h2><div class="small">${h(sb.form.text)}</div>
    ${sb.form.url ? `<button class="btn" style="margin-top:8px" data-act="link" data-url="${h(sb.form.url)}">Открыть форму</button>` : ""}
    <div class="muted small" style="margin-top:6px">Откройте под тем же аккаунтом Google, которым создавали бар.</div></div>` : "";
  view.innerHTML = `${warn}${perms}${group(d.groups[0])}${mods}${d.groups.slice(1).map(group).join("")}${formCard}${botCard}${tables}
    <div style="height:64px"></div>
    <div class="savebar ${dirty ? "on" : ""}"><button class="btn" data-act="stSave">Сохранить изменения${dirty ? ` (${dirty})` : ""}</button></div>`;
  view.querySelectorAll("[data-st]").forEach(inp => inp.addEventListener("input", () => {
    const it = d.groups.flatMap(g => g.items).find(i => i.key === inp.dataset.st);
    const v = it.kind === "num" ? (inp.value === "" ? "" : Number(inp.value)) : inp.value;
    if (String(v) === String(it.value)) delete S.st.draft[it.key]; else S.st.draft[it.key] = v;
    stBar();
  }));
  view.querySelectorAll("[data-stmod]").forEach(inp => inp.addEventListener("change", () => {
    const m = d.modules.find(x => x.key === inp.dataset.stmod), k = "MOD_" + m.key.toUpperCase();
    if (inp.checked === m.on) delete S.st.draft[k]; else S.st.draft[k] = inp.checked;
    drawAdminSettings();
  }));
  view.querySelectorAll("input[data-stc]").forEach(inp => inp.addEventListener("change", () => ACT.stColor({ c: inp.value })));
  view.querySelectorAll("input[id^=stAdd_]").forEach(inp => inp.addEventListener("keydown", e => { if (e.key === "Enter") ACT.stTagAdd({ k: inp.id.slice(6) }); }));
}
function stBar() {  // кнопка «Сохранить» без перерисовки — чтобы не терять фокус в поле
  const n = Object.keys(S.st.draft).length, bar = view.querySelector(".savebar");
  if (!bar) return;
  bar.classList.toggle("on", n > 0);
  bar.querySelector("button").textContent = "Сохранить изменения" + (n ? ` (${n})` : "");
}
function stSetList(key, list) {
  const it = S.st.d.groups.flatMap(g => g.items).find(i => i.key === key);
  if (JSON.stringify(list) === JSON.stringify(it.value)) delete S.st.draft[key]; else S.st.draft[key] = list;
  if (key === "ROLES") S.st.d.groups.flatMap(g => g.items).filter(i => i.kind === "pick").forEach(p => {  // убранная роль уходит и из выборов
    const cur = stVal(p.key, p) || [], keep = cur.filter(r => list.includes(r));
    if (keep.length !== cur.length) S.st.draft[p.key] = keep;
  });
  drawAdminSettings();
}
ACT.stTagAdd = ds => {
  const inp = $("#stAdd_" + ds.k), t = (inp && inp.value || "").trim().replace(/\s+/g, " ");
  if (!t) return;
  const it = S.st.d.groups.flatMap(g => g.items).find(i => i.key === ds.k), cur = stVal(ds.k, it) || [];
  const add = t.split(",").map(x => x.trim()).filter(x => x && !cur.some(c => c.toLowerCase() === x.toLowerCase()));
  if (!add.length) { toast("Уже есть"); return; }
  stSetList(ds.k, cur.concat(add));
  const again = $("#stAdd_" + ds.k); if (again) again.focus();
};
ACT.stTagDel = ds => {
  const it = S.st.d.groups.flatMap(g => g.items).find(i => i.key === ds.k), cur = (stVal(ds.k, it) || []).slice();
  cur.splice(+ds.n, 1);
  stSetList(ds.k, cur);
};
ACT.stPick = ds => {
  const it = S.st.d.groups.flatMap(g => g.items).find(i => i.key === ds.k), cur = stVal(ds.k, it) || [];
  stSetList(ds.k, cur.includes(ds.r) ? cur.filter(r => r !== ds.r) : stRoles().filter(r => r === ds.r || cur.includes(r)));
};
/** Цвет заведения: черновик и сразу видно на экране (до «Сохранить»). */
ACT.stColor = ds => {
  const it = S.st.d.groups.flatMap(g => g.items).find(i => i.key === "ACCENT_COLOR"), c = String(ds.c).toLowerCase();
  if (c === String(it.value || "").toLowerCase() || (!it.value && c === NL_ACCS[0][0])) delete S.st.draft.ACCENT_COLOR; else S.st.draft.ACCENT_COLOR = c;
  if (newLook()) nlPaint(c);
  drawAdminSettings();
};
ACT.stSave = async (ds, el) => {
  if (!Object.keys(S.st.draft).length) return;
  el.disabled = true;
  try {
    const r = await api("admin_settings_save", { values: S.st.draft });
    S.st = { d: r, draft: {} }; rdPut("admin_settings", {}, r);
    if (r.cfg && S.me) { S.me.cfg = r.cfg; nlApply(); }  // название, разделы и цвет меняются в приложении сразу
    if (r.form && S.stBot) S.stBot.form = r.form;  // раздел включили, а таблицы на Диске создаёт форма от имени владельца
    toast(r.form ? "Сохранено. Для новых разделов нужны таблицы — см. «Таблицы для разделов» внизу" : r.made && r.made.length ? `Сохранено. Создано: ${r.made.join(", ")}` : "Сохранено");
    drawAdminSettings();
  } catch (e) { toast(e.message); el.disabled = false; }
};
async function stBotApply(token, el) {
  el.disabled = true;
  try {
    const r = await api("admin_settings_save", { bot_token: token });
    S.stBot = { ...(S.stBot || {}), bot: r.bot, note: r.bot.note || "" };
    toast(r.bot.connected ? "Бот @" + r.bot.username + " подключён" : "Свой бот отключён");
    drawAdminSettings();
  } catch (e) { toast(e.message); el.disabled = false; }
}
ACT.stBotSave = (ds, el) => {
  const t = ($("#stBotToken") || {}).value;
  if (!t || !t.trim()) { toast("Вставь токен от @BotFather"); return; }
  stBotApply(t.trim(), el);
};
ACT.stBotOff = (ds, el) => {
  if (!confirm("Отключить свой бот? Бар останется в общем боте «Барная книга», а этот бот перестанет отвечать.")) return;
  stBotApply("", el);
};
ACT.stLook = async (ds, el) => {
  if (!confirm("Оформить таблицы бара заново? Поменяются только цвета, ширина колонок и подсказки — данные останутся.")) return;
  el.disabled = true; el.textContent = "Оформляю… (до минуты)";
  try { const r = await api("admin_tables_look"); toast(r.done.length ? "Готово: " + r.done.length + " табл." : "Таблиц нет"); }
  catch (e) { toast(e.message); }
  el.disabled = false; el.textContent = "🎨 Оформить таблицы заново";
};

/** Ставка за час по ролям. Сейчас считает деньги официантов; у барменов деньги — из «ТабельБот». */
ACT.aRates = () => push(renderRates);
async function renderRates() {
  setHead("Ставка за час");
  loading();
  let r;
  try { r = await rd("admin_rates"); } catch (e) { return fail(e); }
  view.innerHTML = `<div class="card" style="padding:0"><div class="list" style="margin:0">${r.roles.map(x => `<div class="item"><div class="grow"><div class="t">${h(x.role)}</div>
      <div class="s">${r.waiter_roles.includes(x.role) ? "считает деньги в приложении" : "пока не используется"}</div></div>
      <input class="f num" style="max-width:96px" type="number" inputmode="numeric" min="0" step="10" value="${x.rate || ""}" placeholder="0" data-role="${h(x.role)}">
      <span class="muted small">₽/ч</span></div>`).join("")}</div></div>
    <button class="btn" data-act="aRatesSave">Сохранить</button>
    <div class="muted small" style="margin-top:8px">Личную ставку человека — в его карточке (Админ → человек). Она сильнее ставки роли.
      Деньги барменов считаются по «ТабельБот», эти ставки на них не влияют.</div>`;
  S.ratesWas = Object.fromEntries(r.roles.map(x => [x.role, String(x.rate || "")]));
}
ACT.aRatesSave = async (ds, el) => {
  el.disabled = true;
  try {
    for (const inp of view.querySelectorAll("input[data-role]")) {
      if (inp.value.trim() === (S.ratesWas[inp.dataset.role] || "")) continue;
      await api("admin_rate_set", { role: inp.dataset.role, rate: Number(inp.value || 0) }); rdDrop("admin_rates", "admin_pay");
    }
    toast("Ставки сохранены"); back();
  } catch (e) { toast(e.message); el.disabled = false; }
};

// ---------- админка: «Ставки и чаевые» (деньги без правки таблицы) ----------
// Всё считает и пишет в таблицу скрипт (admin_pay / admin_pay_save). Сохранение — по уходу из поля (blur) или Enter,
// ответ приходит со свежими цифрами и подставляется на месте, чтобы не сбивать фокус.
const PAY_SEGS = [["people", "Люди"], ["week", "Неделя"], ["month", "Месяц"], ["rule", "Правило"]];
let payQ = Promise.resolve();
const payIn = v => v === null || v === undefined || v === "" || Number(v) === 0 ? "" : String(Math.round(v * 100) / 100).replace(".", ",");
const payDm = iso => `${+iso.slice(8, 10)}.${iso.slice(5, 7)}`;
ACT.aPay = () => { S.pay = S.pay || { seg: "people" }; push(renderPay); };
async function renderPay() {
  setHead("Ставки и чаевые", "деньги");
  S.pay = S.pay || { seg: "people" };
  if (!S.pay.d) { const c = LS.get("r:admin_pay"); if (c) { S.pay.d = c; S.pay.at = 0; } }  // с прошлого раза: рисуем сразу, свежее — ниже
  const stale = !S.pay.d || Date.now() - (S.pay.at || 0) > 15000;
  if (S.pay.d) drawPay(); else loading();
  if (!stale) return;
  try { S.pay.d = await api("admin_pay"); S.pay.at = Date.now(); LS.set("r:admin_pay", S.pay.d); } catch (e) { return view.dataset.s === "renderPay" && !S.pay.d ? fail(e) : toast(e.message); }
  if (view.dataset.s === "renderPay") drawPay();
}
function drawPay() {
  const p = S.pay, d = p.d;
  view.innerHTML = `<div class="seg">${PAY_SEGS.map(([k, t]) => `<button data-act="paySeg" data-s="${k}" class="${p.seg === k ? "on" : ""}">${t}</button>`).join("")}</div>${payBody(d, p.seg)}`;
  payWire();
}
ACT.paySeg = ds => { S.pay.seg = ds.s; drawPay(); };
function payBody(d, seg) {
  if (seg === "people") return `<div class="card" style="padding:0"><div class="list" style="margin:0">${d.roles.map(x => `<div class="item"><div class="grow"><div class="t">${h(x.role)}</div>
      <div class="s">ставка и коэффициент роли</div></div>
      <input class="f num pay-in" inputmode="decimal" placeholder="0" aria-label="Ставка роли ${h(x.role)}" data-prole="${h(x.role)}" data-f="rate" data-was="${payIn(x.rate_set ? x.rate : 0)}" value="${payIn(x.rate_set ? x.rate : 0)}"><span class="muted small">₽/ч</span>
      <input class="f num pay-in sm" inputmode="decimal" placeholder="1" aria-label="Коэффициент роли ${h(x.role)}" data-prole="${h(x.role)}" data-f="coef" data-was="${payIn(x.coef_set ? x.coef : 0)}" value="${payIn(x.coef_set ? x.coef : 0)}"><span class="muted small">коэф.</span></div>`).join("")}</div></div>
    <div class="muted small" style="margin:0 4px 10px">Коэффициент — вес человека при делении чаевых: часы × коэффициент. Личное значение сильнее роли, роль — сильнее таблицы.</div>
    <div class="card" style="padding:0"><div class="list" style="margin:0" id="payPeople">${payPeopleHtml(d)}</div></div>`;
  if (seg === "week") return payWeekHtml(d);
  if (seg === "month") return payMonthHtml(d);
  return `<div class="card"><label class="l" for="payPct" style="margin-top:0">Процент от выручки</label>
    <div class="row" style="gap:8px"><input class="f num" id="payPct" inputmode="decimal" placeholder="3" value="${payIn(d.month.percent)}" style="max-width:120px"><span class="muted">%</span></div>
    <div class="muted small" style="margin-top:8px" id="payPctInfo">${payPctInfo(d)}</div></div>
    <div class="muted small" style="margin:0 4px">Процент от выручки месяца делится между всеми по доле часов. Выручку и вычет инвентаризации — на вкладке «Месяц».</div>`;
}
function payPctInfo(d) { return d.month.has ? `Сейчас ${hrs(d.month.percent)}% от выручки ${money(d.month.revenue)} = <b>${money(d.month.percent_sum)}</b> на всех.` : "В таблице нет листа «ТабельБот» — выручки пока нет."; }
function payPeopleHtml(d) {
  if (!d.people.length) return `<div class="item"><div class="muted">В таблице чаевых нет людей — впиши их на листе «1 неделя».</div></div>`;
  return d.people.map(p => {
    const own = p.rate_src === "own" || p.coef_src === "own", sheet = p.rate_src === "sheet" && p.coef_src === "sheet";
    return `<div class="item tap chev" data-act="payPerson" data-n="${h(p.name)}"><div class="grow"><div class="t">${h(p.name)}</div>
      <div class="s num">${money(p.rate)}/ч · коэф. ${hrs(p.coef)}${p.role ? " · " + h(p.role) : ""}${p.user_id ? "" : " · без аккаунта"}</div></div>
      ${own ? '<span class="tag">личное</span>' : sheet ? '<span class="tag warn">в таблице</span>' : ""}</div>`;
  }).join("");
}
function payWeekHtml(d) {
  const w = d.week;
  return `<div class="card"><div class="muted small">Неделя ${payDm(w.monday)}–${payDm(addDaysIso(w.monday, 6))} · «${h(w.tab)}»</div>
      <div class="big num" id="payWTotal">${money(w.total)}</div><div class="muted small">итог недели (чаевые бар + зал + другое + Нетмонет) · ${hrs(w.hours)} ч</div></div>
    <div class="card" style="padding:0"><div class="list" style="margin:0">${d.people.map(p => `<div class="item"><div class="grow"><div class="t">${h(p.name)}</div>
        <div class="s num">${hrs(p.hours_week)} ч · коэф. ${hrs(p.coef)}</div></div>
        <div class="right"><div class="muted small">взял</div><input class="f num pay-in" inputmode="decimal" placeholder="0" aria-label="Взял: ${h(p.name)}" data-took="${h(p.name)}" data-was="${payIn(p.took_week)}" value="${payIn(p.took_week)}"></div>
        <div class="right" style="min-width:84px"><div class="muted small">к выдаче</div><b class="num" data-wpay="${h(p.name)}">${p.pay_week === null ? "—" : money(p.pay_week)}</b></div></div>`).join("")}</div></div>
    <div class="muted small" style="margin:0 4px">«Взял» — сколько человек уже забрал из чаевых этой недели; к выдаче = его доля минус взятое.</div>`;
}
function payMonthHtml(d) {
  const m = d.month;
  if (!m.has) return `<div class="card muted">В таблице чаевых нет листа «ТабельБот».</div>`;
  return `<div class="card"><div class="muted small" style="margin-bottom:6px">${h(m.title)}</div><div class="grid2">
      <div><label class="l" for="payRev" style="margin-top:0">Выручка, ₽</label><input class="f num" id="payRev" inputmode="decimal" placeholder="0" data-mf="revenue" data-was="${payIn(m.revenue)}" value="${payIn(m.revenue)}"></div>
      <div><label class="l" for="payDed" style="margin-top:0">Вычет инвентаризации, ₽</label><input class="f num" id="payDed" inputmode="decimal" placeholder="0" data-mf="deduct" data-was="${payIn(m.deduct)}" value="${payIn(m.deduct)}"></div></div></div>
    <div id="payMTbl">${payMonthTbl(d)}</div>`;
}
function payMonthTbl(d) {
  const m = d.month;
  return `<div class="card" style="padding:0"><div class="list" style="margin:0">${d.people.map(p => `<div class="item"><div class="grow"><div class="t">${h(p.name)}</div>
      <div class="s num">${hrs(p.hours_month)} ч × ${money(p.rate)} = ${money(p.rate_sum)}<br>процент +${money(p.pct_month)} · вычет −${money(p.deduct_month)}</div></div>
      <b class="num">${money(p.total_month)}</b></div>`).join("")}
      <div class="item"><div class="grow"><div class="t">Всего</div><div class="s num">${hrs(m.hours)} ч · процент ${hrs(m.percent)}% = ${money(m.percent_sum)}</div></div><b class="num">${money(m.total)}</b></div></div></div>`;
}
/** Подставить свежие цифры на месте. Поле, в котором сейчас пишут, не трогаем (force — всё сбросить к данным сервера). */
function payRefresh(force) {
  if (view.dataset.s !== "renderPay" || !S.pay.d) return;
  const d = S.pay.d, seg = S.pay.seg, setIn = (el, v) => { if (force || document.activeElement !== el) { el.value = v; el.dataset.was = v; } };
  if (seg === "people") {
    const box = $("#payPeople"); if (box) box.innerHTML = payPeopleHtml(d);
    view.querySelectorAll("input[data-prole]").forEach(el => { const x = d.roles.find(r => r.role === el.dataset.prole); if (x) setIn(el, el.dataset.f === "rate" ? payIn(x.rate_set ? x.rate : 0) : payIn(x.coef_set ? x.coef : 0)); });
  } else if (seg === "week") {
    const t = $("#payWTotal"); if (t) t.textContent = money(d.week.total);
    view.querySelectorAll("[data-wpay]").forEach(el => { const p = d.people.find(x => x.name === el.dataset.wpay); if (p) el.textContent = p.pay_week === null ? "—" : money(p.pay_week); });
    view.querySelectorAll("input[data-took]").forEach(el => { const p = d.people.find(x => x.name === el.dataset.took); if (p) setIn(el, payIn(p.took_week)); });
  } else if (seg === "month") {
    const t = $("#payMTbl"); if (t) t.innerHTML = payMonthTbl(d);
    view.querySelectorAll("input[data-mf]").forEach(el => setIn(el, payIn(d.month[el.dataset.mf])));
  } else {
    const el = $("#payPct"); if (el) setIn(el, payIn(d.month.percent));
    const i = $("#payPctInfo"); if (i) i.innerHTML = payPctInfo(d);
  }
}
/** Записать правку; запросы идут по очереди, чтобы ответы не обгоняли друг друга. */
function paySave(body, msg) {
  const run = async () => {
    try { S.pay.d = await api("admin_pay_save", body); S.pay.at = Date.now(); LS.set("r:admin_pay", S.pay.d); toast(msg || "Сохранено"); payRefresh(); return true; }
    catch (e) { toast(e.message); payRefresh(true); return false; }
  };
  payQ = payQ.then(run, run);
  return payQ;
}
/** Поля сохраняются, когда из них ушли (change) или нажали Enter. */
function payWire() {
  const onChange = (sel, make) => view.querySelectorAll(sel).forEach(el => {
    el.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); el.blur(); } });
    el.addEventListener("change", () => {
      const v = el.value.trim();
      if (v === (el.dataset.was || "")) return;
      el.dataset.was = v;
      make(el, v);
    });
  });
  onChange("input[data-prole]", (el, v) => {
    if (el.dataset.f === "rate" && v === "") return payRefresh(true);  // ставку роли очистить нельзя — вернём прежнюю
    paySave({ op: "role", role: el.dataset.prole, [el.dataset.f]: v });
  });
  onChange("input[data-took]", (el, v) => paySave({ op: "took", name: el.dataset.took, amount: v }, "Взял записан"));
  onChange("input[data-mf]", (el, v) => paySave({ op: "month", [el.dataset.mf]: v }, el.dataset.mf === "revenue" ? "Выручка записана" : "Вычет записан"));
  onChange("#payPct", (el, v) => v === "" ? payRefresh(true) : paySave({ op: "percent", value: v + "%" }, "Процент сохранён"));
}
ACT.payPerson = ds => { S.payPerson = ds.n; push(renderPayPerson); };
function renderPayPerson() {
  const p = S.pay.d.people.find(x => x.name === S.payPerson);
  if (!p) return back();
  setHead(p.name, "ставка и коэффициент");
  const byRole = p.role_rate !== null || p.role_coef !== null;
  const hint = byRole ? `по роли «${h(p.role)}»: ${p.role_rate !== null ? money(p.role_rate) + "/ч" : "ставка не задана"} · ${p.role_coef !== null ? hrs(p.role_coef) : "1"}`
    : p.role ? `у роли «${h(p.role)}» ставка и коэффициент не заданы — сейчас берутся из таблицы` : "Роли нет — сейчас ставка и коэффициент берутся из таблицы";
  view.innerHTML = `<div class="card">
    <label class="l" for="ppRate" style="margin-top:0">Ставка, ₽/ч</label>
    <input class="f num" id="ppRate" inputmode="decimal" placeholder="${p.role_rate !== null ? payIn(p.role_rate) : payIn(p.rate) || "0"}" value="${p.rate_src === "own" ? payIn(p.rate) : ""}">
    <label class="l" for="ppCoef">Коэффициент</label>
    <input class="f num" id="ppCoef" inputmode="decimal" placeholder="${p.role_coef !== null ? payIn(p.role_coef) : payIn(p.coef) || "1"}" value="${p.coef_src === "own" ? payIn(p.coef) : ""}">
    <div class="muted small" style="margin-top:8px">${hint}</div>
    <div class="muted small" style="margin-top:4px">Пусто — как у роли. ${p.user_id ? "" : "Человек не связан с аккаунтом — значения хранятся по имени в таблице. "}Связать можно в карточке человека («имя в таблице чаевых»).</div>
    <button class="btn" data-act="ppSave">Сохранить</button>
    ${p.rate_src === "own" || p.coef_src === "own" ? `<button class="btn ghost" data-act="ppReset">Как у роли</button>` : ""}</div>`;
}
async function ppCall(body, el) {
  el.disabled = true;
  const ok = await paySave(body, "Сохранено");
  if (ok) back(); else el.disabled = false;
}
ACT.ppSave = (ds, el) => {
  const p = S.pay.d.people.find(x => x.name === S.payPerson), body = { op: "person", name: S.payPerson };
  const r = $("#ppRate").value.trim(), c = $("#ppCoef").value.trim();
  if (r !== (p.rate_src === "own" ? payIn(p.rate) : "")) body.rate = r;
  if (c !== (p.coef_src === "own" ? payIn(p.coef) : "")) body.coef = c;
  if (body.rate === undefined && body.coef === undefined) return back();
  ppCall(body, el);
};
ACT.ppReset = (ds, el) => ppCall({ op: "person", name: S.payPerson, rate: "", coef: "" }, el);

/** Очистка листов недель по кнопке: что выбрано — копируется в «Архив недель» и стирается. */
ACT.aClear = () => push(renderWeeksClear);
async function renderWeeksClear(done, tr, mo) {
  setHead("Очистить листы недель");
  loading();
  let w;
  try { w = await api("admin_weeks_info"); } catch (e) { return fail(e); }
  const pick = new Set(w.tabs.filter(t => t.filled > 0 && !t.current).map(t => t.tab));
  const trInfo = w.transfer, mp = w.month || {};
  const draw = () => {
    const nx = n => n ? ` «ТабельБот» переключится на ${h(n.month.toLowerCase())} ${h(n.year)}.` : "";
    view.innerHTML = `${mo && (mo.action === "create" || mo.next) ? `<div class="card soft small">📄 ${mo.action === "create" ? `Месяц закреплён: лист «${h(mo.name)}» — копия «ТабельБот» значениями.` : ""}${mo.next ? ` «ТабельБот» переключён на ${h(mo.next.month.toLowerCase())} ${h(mo.next.year)}.` : ""}</div>` : ""}
      ${mp.error ? `<div class="card small">⚠️ Очистка закрыта: ${h(mp.error)}.</div>`
        : mp.action === "create" ? `<div class="card small">📄 Сначала сохраню «ТабельБот» в новый лист «${h(mp.name)}» — значениями, чтобы со следующего месяца ничего не переходило.${nx(mp.next)}</div>`
        : mp.action === "exists" && !mo ? `<div class="card small muted">Лист «${h(mp.name)}» уже есть — его не трогаю.${nx(mp.next)}</div>` : ""}
      ${tr ?`<div class="card soft small">${tr.error ? `⚠️ ${h(tr.error)}` : `Неделя с ${h(human(tr.monday))} перенесена из «${h(tr.from)}» в «${h(tr.to)}»: ${tr.moved} записей. Дальше пишется в «${h(tr.to)}».`}</div>` : ""}
      ${trInfo ? `<div class="card small">🔁 Эта неделя (с ${h(human(trInfo.monday))}) — переходная, сейчас пишется в «${h(trInfo.from)}». После очистки она сама переедет в «${h(trInfo.to)}» со всеми записями${pick.has(trInfo.to) ? "" : ` — для этого отметь «${h(trInfo.to)}»`}.</div>` : ""}
      ${done ? `<div class="card soft">${done.map(x => `<div class="small">«${h(x.tab)}»: ${x.skipped ? h(x.skipped) : `стёрто ${x.cleared}, в архив — ${x.archived} строк`}</div>`).join("")}</div>` : ""}
      <div class="card" style="padding:0"><div class="list" style="margin:0">${w.tabs.map(t => `<label class="item tap">
        <input type="checkbox" data-t="${h(t.tab)}" ${pick.has(t.tab) ? "checked" : ""} style="width:20px;height:20px;flex:none">
        <div class="grow"><div class="t">${h(t.tab)} ${t.current ? '<span class="tag warn">эта неделя</span>' : ""}</div>
        <div class="s">${t.monday ? `неделя с ${h(human(t.monday))} · ` : ""}${t.filled ? `заполнено ячеек: ${t.filled}` : "пустой"}</div></div></label>`).join("")}</div></div>
      <button class="btn danger" id="wcGo" ${pick.size && !mp.error ? "" : "disabled"}>Очистить выбранные · ${pick.size}</button>
      <div class="muted small" style="margin-top:8px">Стираются часы по дням, «Чаевые бар/зал», «Взял» и Нетмонет. Имена, проценты и формулы остаются.
        Перед очисткой всё копируется в лист «Архив недель» в таблице приложения — чаевые прошлых недель в приложении не пропадут.
        Месяц из «ТабельБот» закрепляется сам: если листа месяца ещё нет, он создаётся до очистки.</div>`;
    view.querySelectorAll("input[type=checkbox]").forEach(cb => cb.addEventListener("change", () => {
      if (cb.checked) pick.add(cb.dataset.t); else pick.delete(cb.dataset.t);
      draw();
    }));
    $("#wcGo").addEventListener("click", async () => {
      const list = [...pick];
      const cur = w.tabs.find(t => t.current && pick.has(t.tab));
      if (!confirm(`Очистить: ${list.join(", ")}?${cur ? `\n\n«${cur.tab}» — лист этой недели, в нём текущие часы и чаевые.` : ""}${mp.action === "create" ? `\n\nСначала будет создан лист «${mp.name}» из «ТабельБот».` : ""}\n\nПеред очисткой всё сохранится в «Архив недель».`)) return;
      $("#wcGo").disabled = true; $("#wcGo").textContent = "Очищаю…";
      try { const r = await api("admin_weeks_clear", { tabs: list }); toast("Готово"); replaceTop(() => renderWeeksClear(r.done, r.transfer, r.month)); }
      catch (e) { toast(e.message); draw(); }
    });
  };
  draw();
}

/** Открыть / закрыть доступ: на экране сразу, запрос — в фоне. */
ACT.aUser = async (ds, el, e) => {
  if (e) e.stopPropagation();
  const id = Number(ds.id), ok = ds.ok === "1";
  const u = S.adm && S.adm.users.find(x => x.id === id);
  const prev = u && { status: u.status, new: u.new };
  if (u) { u.status = ok ? "approved" : "rejected"; u.new = false; if (ok && !u.role) u.role = cfg().guest_role; LS.set("adm", S.adm); }
  S.stack[S.stack.length - 1]();
  try {
    await api("admin_user", { id, ok });
    toast(ok ? "Доступ открыт" : "Доступ закрыт");
    S.stack[S.stack.length - 1]();  // список, запрошенный до записи, мог вернуть старый статус — перечитать
  } catch (er) {
    if (u) { Object.assign(u, prev); LS.set("adm", S.adm); S.stack[S.stack.length - 1](); }
    toast(er.message);
  }
};
ACT.aGrp = ds => { if (S.admQ) return; S.admOpen.has(ds.k) ? S.admOpen.delete(ds.k) : S.admOpen.add(ds.k); S.admRedraw && S.admRedraw(); };
ACT.aEdit = (ds, el, e) => { if (e.target.closest("button")) return; push(() => renderAdminUser(Number(ds.id))); };

/** Экран сотрудника: доступ, роль, имя в графике и в таблице чаевых. Подсказки — по графику. */
function renderAdminUser(id) {
  setHead("Сотрудник");
  fresh("admp" + id, "admin_people", { id }, p => drawAdminUser(p));
}
function drawAdminUser(p) {
  const u = p.user, sg = p.suggest;
  const cur = S.adm && S.adm.users.find(x => x.id === u.id);
  if (cur) { u.status = cur.status; u.fired = cur.fired || ""; u.fired_role = cur.fired_role || u.fired_role || ""; }
  const secs = {};
  p.schedule.forEach(x => (secs[x.section] = secs[x.section] || []).push(x.name));
  const sn = u.schedule_name || sg.schedule_name || "", tn = u.tips_name || sg.tips_name || "";
  const rl = u.role && !isGuestRoleName(u.role) ? u.role : (sg.role || u.role || "");
  const hint = (c, s) => !c && s ? ' <span class="tag warn">подсказка</span>' : "";
  const status = u.fired ? `уволен · последняя смена ${h(human(u.fired))}` : u.owner ? "владелец" : ({ approved: "есть доступ", pending: "ждёт разрешения", rejected: "доступ закрыт" }[u.status] || "гостевой вход, без доступа") + (u.no_tg ? " · без Telegram" : "");
  const nlp = newLook() && !wide();
  const permsBox = S.me.is_owner && !u.owner && !u.fired && u.status === "approved" && !isGuestRoleName(u.role) ? '<div id="uPerms"></div>' : "";
  view.innerHTML = (nlp ? `<div class="card nl-pf"><span class="nl-av xl">${h(initials(u.name))}</span><div class="nl-pn"><b>${h(u.name || "Без имени")}</b>${u.role && !isGuestRoleName(u.role) ? `<span class="nl-tag">${h(u.role)}</span>` : ""}</div>
    <div class="muted small">${u.username ? "@" + h(u.username) + " · " : ""}${status}</div></div>`
    : `<div class="card row" style="gap:12px"><div class="ava big">${h(initials(u.name))}</div>
    <div class="grow"><h3>${h(u.name || "Без имени")}</h3><div class="muted small">${u.username ? "@" + h(u.username) + " · " : ""}${status}</div></div></div>`) + `
    ${u.fired ? `<div class="card"><div class="muted small">Последняя роль: ${h(u.fired_role || u.role || "—")}. Ставка и имена в таблицах сохранены. «Вернуть» откроет доступ с этой ролью; в график человека добавьте сами («График → 👥 Люди»).</div>
      <div class="btns" style="margin-top:10px"><button class="btn" data-act="aUnfire" data-id="${u.id}">Вернуть</button>
      ${S.me.is_owner ? `<button class="btn danger" data-act="aUserDel" data-id="${u.id}">Удалить навсегда</button>` : ""}</div></div>` : ""}
    ${u.owner || u.fired ? "" : `<div class="btns" style="margin-bottom:10px">${u.status === "approved"
      ? `<button class="btn danger" data-act="aUser" data-id="${u.id}" data-ok="0">Закрыть доступ</button>${canFire(u) ? `<button class="btn ghost fire" data-act="aFire" data-id="${u.id}">Уволить</button>` : ""}`
      : `<button class="btn" data-act="aUser" data-id="${u.id}" data-ok="1">${u.status === "pending" ? "Пустить" : isVisitorRow(u) ? (cfg().guest_role === "ВИП-гость" ? "Сделать ВИП-гостем" : `Сделать: ${h(cfg().guest_role)}`) : "Открыть доступ"}</button>
         ${u.status === "pending" ? `<button class="btn danger" data-act="aUser" data-id="${u.id}" data-ok="0">Отклонить</button>` : ""}`}</div>`}
    ${cards() ? permsBox : ""}
    <div class="card">
      <label class="l" style="margin-top:0">Роль${hint(u.role && !isGuestRoleName(u.role) ? u.role : "", sg.role)}</label>
      <select class="f" id="uRole"><option value="">— не назначена —</option>${p.roles.map(r => `<option ${r === rl ? "selected" : ""}>${h(r)}</option>`).join("")}</select>
      <div class="muted small" style="margin-top:4px">Что видят гости («${h(cfg().guest_role)}», «${USER_ROLE}») — в «Права → Гости». ТК, заготовки и учёт часов — бармены и администраторы.</div>
      <label class="l">Кто в графике${hint(u.schedule_name, sg.schedule_name)}</label>
      <select class="f" id="uSched"><option value="">— не связан —</option>${Object.entries(secs).map(([s, ns]) => `<optgroup label="${h(s)}">${ns.map(n => `<option ${n === sn ? "selected" : ""}>${h(n)}</option>`).join("")}</optgroup>`).join("")}</select>
      <label class="l">Кто в таблице чаевых${hint(u.tips_name, sg.tips_name)}</label>
      <select class="f" id="uTips"><option value="">— не связан —</option>${p.tips.map(n => `<option ${n === tn ? "selected" : ""}>${h(n)}</option>`).join("")}</select>
      ${p.tips.length ? "" : '<div class="small" style="color:var(--danger);margin-top:4px">Таблица чаевых сейчас недоступна</div>'}
      ${p.rate ? `<label class="l">Личная ставка, ₽/ч</label>
      <input class="f num" id="uRate" type="number" inputmode="numeric" min="0" step="10" value="${p.rate.personal ? p.rate.rate : ""}" placeholder="по роли: ${p.rate.role_rate || 0}">
      <div class="muted small" style="margin-top:4px">Пусто — ставка роли (Админ → Деньги → Ставка за час). Сейчас считает деньги официантов.</div>` : ""}
      <button class="btn" data-act="aSaveUser" data-id="${u.id}">Сохранить</button></div>
    ${u.status === "approved" && !u.owner && !u.fired && feat().login && !isGuestRoleName(u.role) ? `<div class="card"><div class="t">✉️ Почта для входа без Telegram</div>
      <div class="muted small" style="margin:2px 0 6px">${u.email ? `<span class="tag ${u.email_verified ? "ok" : "warn"}">${u.email_verified ? "подтверждена" : "не подтверждена"}</span> ${u.email_verified ? "" : "Подтвердится первым входом."}` : "Не привязана."} ${u.no_tg ? "Это его единственный вход (Telegram не привязан): убрать почту нельзя." : "Войти по ней можно под этим человеком, права те же."}</div>
      <div class="row" style="gap:8px"><input class="f grow" id="uEmail" type="email" inputmode="email" autocomplete="off" autocapitalize="off" maxlength="120" placeholder="name@example.com" value="${h(u.email || "")}">
      <button class="btn sm" data-act="aSaveEmail" data-id="${u.id}">Сохранить</button></div></div>` : ""}
    ${u.status === "approved" && !u.owner && !u.fired && feat().login && !isGuestRoleName(u.role) && u.email ? `<div class="card row between"><div class="grow"><div class="t">🔒 Пароль для входа</div>
      <div class="muted small"><span class="tag ${u.has_password ? "ok" : "warn"}">${u.has_password ? "задан" : "не задан"}</span> ${u.has_password ? "Сброс удалит пароль и закроет все входы человека в браузере." : "Входит по коду из письма."}</div></div>
      ${u.has_password ? `<button class="btn sm danger" data-act="aPassReset" data-id="${u.id}">Сбросить пароль</button>` : ""}</div>` : ""}
    ${S.me.is_owner ? tsCard(p, u) : ""}
    ${cards() ? "" : permsBox}`;
  if ($("#uPerms")) loadUserPerms(u);
}
/** «Уволить» — только заведениям (feat.venue: у Bus увольнения нет, график и ставки правятся в таблице) и только сотруднику с ролью. */
const canFire = u => u.status === "approved" && !u.owner && feat().venue && S.invs !== false && u.role && !isGuestRoleName(u.role);
ACT.aFire = ds => push(() => renderFire(Number(ds.id)));
async function renderFire(id) {
  const u = (S.adm && S.adm.users.find(x => x.id === id)) || { name: "" };
  setHead("Уволить", u.name || "");
  const today = S.me.today, min = (() => { const d = dt(today); d.setDate(d.getDate() - 31); return iso10(d); })();
  S.fire = { id, day: today, notify: false, text: "" };
  view.innerHTML = `<div class="card"><label class="l" style="margin-top:0">Дата последней смены</label>
      <input class="f" id="fDay" type="date" value="${today}" min="${min}">
      <div class="muted small" style="margin-top:4px">Смены в графике после этой даты уберутся.</div></div>
    <div id="fInfo"></div>
    <div class="card"><label class="row" style="gap:8px"><input type="checkbox" id="fNotify"> Написать человеку</label>
      <div id="fTextBox" style="display:none"><textarea class="f" id="fText" rows="3" maxlength="500" placeholder="Доступ к приложению закрыт. Спасибо за работу!"></textarea></div></div>
    <button class="btn danger" id="fGo" disabled>Уволить</button>
    <div class="muted small" style="margin-top:8px">Доступ закроется, входы с компьютера тоже. Часы и деньги за этот месяц останутся в таблице чаевых — рассчитайтесь, имя уберётся при переходе на новый месяц.</div>`;
  $("#fNotify").addEventListener("change", e => { S.fire.notify = e.target.checked; $("#fTextBox").style.display = e.target.checked ? "" : "none"; });
  $("#fText").addEventListener("input", e => { S.fire.text = e.target.value; });
  $("#fDay").addEventListener("change", e => { if (e.target.value) { S.fire.day = e.target.value; fireLoad(); } });
  $("#fGo").addEventListener("click", fireGo);
  fireLoad();
}
function iso10(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
async function fireLoad() {
  const f = S.fire, box = $("#fInfo");
  if (!box) return;
  box.innerHTML = `<div class="card"><div class="muted small">Считаю…</div></div>`; $("#fGo").disabled = true;
  try {
    const d = await api("admin_fire_preview", { id: f.id, last_day: f.day });
    if (S.fire !== f || !$("#fInfo")) return;
    f.name = d.name;
    const sc = d.schedule || {}, pay = d.pay;
    const rows = [];
    rows.push(sc.error ? `<div class="small">📅 График: ${h(sc.error)}</div>`
      : `<div>📅 В графике уберутся смены: <b>${sc.cleared || 0}</b>${sc.days && sc.days.length ? ` <span class="muted small">(${h(sc.days.length > 6 ? human(sc.days[0]) + " … " + human(sc.days[sc.days.length - 1]) : sc.days.map(human).join(", "))})</span>` : ""}${sc.removed ? `<div class="small muted">Из графика ${sc.removed === 1 ? "будущего месяца" : "будущих месяцев"} (${h(sc.months.join(", "))}) строка уберётся.</div>` : ""}</div>`);
    rows.push(pay ? `<div>💰 К выдаче: за неделю <b>${money(pay.week)}</b>, за ${h(pay.title ? pay.title.toLowerCase() : "месяц")} <b>${money(pay.month)}</b>${(pay.week || pay.month) ? `<div class="small" style="color:var(--danger)">Не забудьте рассчитаться.</div>` : ""}</div>`
      : `<div class="muted small">💰 Таблицы чаевых для расчёта нет — посмотрите деньги вручную.</div>`);
    if (d.invites && d.invites.length) rows.push(`<div>✉️ Отменятся приглашения на это имя: ${d.invites.length}</div>`);
    box.innerHTML = `<div class="card soft"><h2 style="margin-top:0">${h(d.name)}${d.role ? ` · ${h(d.role)}` : ""}</h2>${rows.join('<div style="height:8px"></div>')}</div>`;
    $("#fGo").disabled = false;
  } catch (e) { if (S.fire === f && $("#fInfo")) box.innerHTML = `<div class="card small">${h(e.message)}</div>`; }
}
async function fireGo() {
  const f = S.fire, el = $("#fGo");
  if (!(await confirmBox(`Уволить ${f.name || "сотрудника"}? Последняя смена — ${human(f.day)}. Доступ к приложению закроется${f.notify ? ", человеку придёт сообщение" : ""}.`))) return;
  el.disabled = true;
  try {
    const r = await api("admin_fire", { id: f.id, last_day: f.day, notify: f.notify, text: f.notify ? f.text.trim() : "" });
    const u = S.adm && S.adm.users.find(x => x.id === f.id);
    if (u) { u.status = "rejected"; u.fired = f.day; u.fired_role = u.role; LS.set("adm", S.adm); }
    try { localStorage.removeItem(LS_PREFIX + "admp" + f.id); } catch (e) {}
    toast(`Уволен(а)${r.pay && (r.pay.week || r.pay.month) ? `. К выдаче: неделя ${money(r.pay.week)}, месяц ${money(r.pay.month)}` : ""}`);
    back();
  } catch (e) { toast(e.message); el.disabled = false; }
}
ACT.aUnfire = async (ds, el) => {
  const id = Number(ds.id);
  if (!(await confirmBox("Вернуть сотрудника? Откроется доступ с прежней ролью. В график добавьте его сами."))) return;
  el.disabled = true;
  try {
    const r = await api("admin_unfire", { id });
    const u = S.adm && S.adm.users.find(x => x.id === id);
    if (u) { u.status = "approved"; u.fired = ""; if (r.role) u.role = r.role; LS.set("adm", S.adm); }
    toast(r.tips_error ? `Вернул, но в таблицу чаевых не вписал: ${r.tips_error}` : "Вернул, доступ открыт");
    back();
  } catch (e) { toast(e.message); el.disabled = false; }
};
ACT.aUserDel = async (ds, el) => {
  const id = Number(ds.id);
  if (!(await confirmBox("Удалить насовсем? Человек пропадёт из списка, его ставки и коэффициент удалятся. История часов и чаевых в таблицах и личный табель останутся. Вернуть уже не получится."))) return;
  el.disabled = true;
  try {
    await api("admin_user_delete", { id });
    if (S.adm) { S.adm.users = S.adm.users.filter(x => x.id !== id); LS.set("adm", S.adm); }
    toast("Удалён"); back();
  } catch (e) { toast(e.message); el.disabled = false; }
};
/** Карточка человека (владелец): права «как у роли» или исключение — да / нет. */
async function loadUserPerms(u) {
  S.pmUser = u;
  if (!feat().perms) { const b = $("#uPerms"); if (b) b.innerHTML = ""; return; }
  try { S.pm = await rd("admin_perms"); } catch (e) { const b = $("#uPerms"); if (b) b.innerHTML = ""; return; }  // у Bus таблицы нет
  drawUserPerms();
}
/** Записать личное право (val: да / нет / null — как у роли); redraw — перерисовать экран, here — он ещё открыт. */
async function pmUserSet(uid, key, val, redraw, here = () => true) {
  const pm = S.pm, id = String(uid), cur = () => pm.users[id] || {}, prev = key in cur() ? cur()[key] : null;
  const put = v => { const o = { ...cur() }; if (v === null) delete o[key]; else o[key] = v; if (Object.keys(o).length) pm.users[id] = o; else delete pm.users[id]; };
  put(val); redraw(); S.pmPend++;
  try {
    const r = await api("admin_perms_save", { user_id: Number(id), key, value: val });
    if (--S.pmPend === 0) { S.pm = r; rdPut("admin_perms", {}, r); }
    toast("Сохранено");
  } catch (e) { S.pmPend--; put(prev); toast(e.message); }
  if (here()) redraw();
}
function drawUserPerms() {
  const box = $("#uPerms"), u = S.pmUser, pm = S.pm;
  if (!box || !u || !pm) return;
  if (cards()) {
    const d = pmDiff(u);
    box.innerHTML = `<div class="card pm-ppl"><button class="pm-p" data-act="pmPerson" data-id="${u.id}"><span class="grow"><b>Права</b><small class="${d.length ? "pm-d" : ""}">${d.length ? h(pmDiffText(d)) : "как у роли · нажми, чтобы изменить только ему"}</small></span><span class="acc-c" aria-hidden="true"></span></button></div>`;
    return;
  }
  const base = pm.table[u.role] || {}, ov = pm.users[String(u.id)] || {}, n = Object.keys(ov).length;
  const row = k => { const st = k.key in ov ? (ov[k.key] ? "1" : "0") : "";
    return `<div class="pm-u"><div class="grow"><div class="t">${h(pmT(k))}</div><div class="muted small">у роли: ${base[k.key] ? "да" : "нет"}</div></div>
      <div class="seg pm-seg">${[["", "Как у роли"], ["1", "Да"], ["0", "Нет"]].map(([v, t]) => `<button data-act="uPerm" data-id="${u.id}" data-k="${k.key}" data-v="${v}" class="${st === v ? "on" : ""}">${t}</button>`).join("")}</div></div>`; };
  box.innerHTML = `<div class="card"><h2>🔑 Права: как у роли${n ? ` · исключения: ${n}` : ""}</h2>
    <div class="muted small" style="margin-bottom:6px">${u.role ? `Роль «${h(u.role)}».` : "Роль не назначена."} «Да» и «Нет» — только для этого человека, поверх роли. Меняется сразу.</div>
    ${pm.groups.map(g => { const ks = pm.keys.filter(k => k.group === g.key); return ks.length ? `<div class="mgroup">${h(g.title)}</div>${ks.map(row).join("")}` : ""; }).join("")}</div>`;
}
ACT.uPerm = ds => pmUserSet(ds.id, ds.k, ds.v === "" ? null : ds.v === "1", drawUserPerms);
function tsCard(p, u) {
  if (!p.can_hours && !p.timesheet) return "";
  let body;
  if (p.timesheet) body = `<div class="muted small">Бот пишет сюда часы и сам добавляет лист каждого месяца.</div>
    <button class="btn ghost" data-act="link" data-url="${h(p.timesheet.url)}">Открыть табель</button>`;
  else if (u.tips_name) body = `<div class="muted small">Табеля пока нет. Заведу по образцу табеля Романа и перенесу уже записанные смены.</div>
    <button class="btn ghost" data-act="aTs" data-id="${u.id}">Завести табель</button>`;
  else body = `<div class="muted small">Табель заведётся сам, когда выберешь имя в таблице чаевых.</div>`;
  return `<div class="card"><h2>📒 Личный табель</h2>${body}</div>`;
}
ACT.link = ds => { if (tg) tg.openLink(ds.url); else window.open(ds.url); };
ACT.aTs = async (ds, el) => {
  el.disabled = true; el.textContent = "Завожу… (до 20 секунд)";
  try {
    const r = await api("admin_timesheet", { id: Number(ds.id) });
    toast(r.created ? `Табель заведён${r.filled ? `, перенёс смен: ${r.filled}` : ""}` : "Табель уже есть");
    el.outerHTML = `<button class="btn ghost" data-act="link" data-url="${h(r.url)}">Открыть табель</button>`;
  } catch (e) { toast(e.message); el.disabled = false; el.textContent = "Завести табель"; }
};
ACT.aPassReset = async (ds, el) => {
  if (!(await confirmBox("Сбросить пароль? Пароль удалится, а все входы человека в браузере закроются. Человеку придёт сообщение в Telegram."))) return;
  el.disabled = true;
  try {
    const r = await api("admin_pass_reset", { id: Number(ds.id) });
    toast(`Пароль сброшен${r.closed ? `, закрыто входов: ${r.closed}` : ""}`);
    renderAdminUser(Number(ds.id));
  } catch (e) { toast(e.message); el.disabled = false; }
};
ACT.aSaveEmail = async (ds, el) => {
  const email = $("#uEmail").value.trim();
  if (email && !MAIL_RE.test(email.toLowerCase())) { toast("Проверьте адрес почты"); return; }
  el.disabled = true;
  try {
    const r = await api("admin_user_email", { id: Number(ds.id), email });
    toast(r.email ? "Почта сохранена (не подтверждена до первого входа)" : "Почта отвязана");
    renderAdminUser(Number(ds.id));
  } catch (e) { toast(e.message); el.disabled = false; }
};
ACT.aSaveUser = async (ds, el) => {
  el.disabled = true;
  const id = Number(ds.id), body = { id, role: $("#uRole").value, schedule_name: $("#uSched").value, tips_name: $("#uTips").value };
  if ($("#uRate")) body.rate = $("#uRate").value.trim();
  try {
    const r = await api("admin_user_update", body);
    if (r.timesheet && r.timesheet.created) toast("Сохранил и завёл личный табель");
    else if (r.timesheet && r.timesheet.form) {  // общий сервер: файл на Диске владельца создаёт форма от его имени
      toast("Сохранил. Личный табель создаёт форма");
      if (confirm("Личный табель создаётся на Диске владельца. Открыть форму? (заходи тем же аккаунтом Google, которым создавали бар)")) ACT.link({ url: r.timesheet.form });
    }
    else if (r.timesheet && r.timesheet.error) toast("Сохранил, но табель не завёлся: " + r.timesheet.error);
    const u = S.adm && S.adm.users.find(x => x.id === id);
    if (u) { Object.assign(u, { role: body.role, schedule_name: body.schedule_name, tips_name: body.tips_name, new: false }); LS.set("adm", S.adm); }
    if (id === S.me.id) { S.me = await api("me"); LS.set("me", S.me); }
    if (!r.timesheet) toast("Сохранил");
    back();
  } catch (e) { toast(e.message); el.disabled = false; }
};
ACT.aNm = async (ds, el) => {
  const v = $("#aNm").value; if (!v) return;
  el.disabled = true;
  const wk = $("#aNmWeek") ? $("#aNmWeek").value : "";
  try {
    const r = await api("admin_netmonet", { amount: v, monday: wk });
    toast(`Нетмонет ${r.amount} → «${r.tab}» (неделя с ${human(r.monday)})`); $("#aNm").value = "";
    const o = $("#aNmWeek") && $("#aNmWeek").selectedOptions[0];
    if (o) o.textContent = o.textContent.replace(/( · \d+ неделя)( · .*)?$/, `$1 · ${r.amount}`);
  } catch (e) { toast(e.message); }
  el.disabled = false;
};
ACT.aRefresh = async (ds, el) => { el.disabled = true; try { await api("admin_refresh"); rdDrop("tk", "admin_tk", "allergens", "menu", "admin_menu", "admin_barmenu", "admin_kitchen", "stock", "orders", "admin_stock"); S.tk = null; S.tkAdm = undefined; S.al = null; toast("Обновил"); } catch (e) { toast(e.message); } el.disabled = false; };
ACT.aAllergen = async (ds, el) => { el.disabled = true; try { const r = await api("admin_allergen_fill"); S.al = null; rdDrop("allergens", "menu"); toast(r.added ? `Добавил позиций: ${r.added}` : "Новых позиций нет"); if (tg) tg.openLink(r.url); else window.open(r.url); } catch (e) { toast(e.message); } el.disabled = false; };
ACT.aOpen = ds => push(ds.s === "tips" ? () => renderAdminTips() : () => renderAdminSalary(0));
/** Только просмотр: выбор листа здесь не меняет, куда пишется неделя. */
async function renderAdminTips(tab) {
  setHead("К выдаче за неделю"); loading();
  try {
    const t = await rd("admin_tips", tab ? { tab } : {}, { live: true });
    view.innerHTML = `<div class="chips wrap" style="margin-bottom:8px">${t.tabs.map(x => `<button class="chip ${x === t.tab ? "on" : ""}" data-act="aTipsTab" data-t="${h(x)}">${h(x)}${x === t.current ? " · сейчас" : ""}</button>`).join("")}</div>
      <div class="card"><h2>Лист «${h(t.tab)}»</h2><div class="muted small" style="margin:-4px 0 8px">${t.tab === t.current ? "эта неделя" : t.monday ? `неделя с ${h(human(t.monday))}` : "старая неделя"}</div><table class="t"><tr><th>Кто</th><th class="r">Взял</th><th class="r">К выдаче</th></tr>
      ${t.people.map(p => `<tr><td>${h(p.name)}</td><td class="r">${h(p.took || "—")}</td><td class="r"><b>${h(p.pay || "—")}</b></td></tr>`).join("")}</table></div>`;
  } catch (e) { fail(e); }
}
async function renderAdminSalary(off) {
  setHead("Зарплата всех"); loading();
  try {
    const s = await rd("admin_salary", { offset: off }, { live: true });
    const sum = s.rows.reduce((a, r) => a + (r.total || 0), 0);
    view.innerHTML = `<div class="monthnav"><button data-act="aSal" data-o="${off - 1}">‹</button><b>${h(s.title)}</b><button data-act="aSal" data-o="${off + 1}" ${off >= 0 ? "disabled" : ""}>›</button></div>
      ${s.live ? `<div class="muted small" style="margin-bottom:6px"><span class="tag warn">идёт месяц</span> по «ТабельБот», итог — после закрытия месяца</div>` : ""}
      <div class="card">${s.tab ? `<table class="t"><tr><th>Кто</th><th class="r">Часы</th><th class="r">Итого</th></tr>
      ${s.rows.map(r => `<tr><td>${h(r.name)}</td><td class="r">${hrs(r.hours)}</td><td class="r"><b>${money(r.total)}</b></td></tr>`).join("")}
      <tr><td><b>Всего</b></td><td></td><td class="r"><b>${money(sum)}</b></td></tr></table>` : empty("🗓", "Листа за этот месяц нет")}</div>`;
  } catch (e) { fail(e); }
}
ACT.aSal = ds => replaceTop(() => renderAdminSalary(Number(ds.o)));
ACT.aTipsTab = ds => replaceTop(() => renderAdminTips(ds.t));

// ---------- справочник соусов: ссылки в составе и окно снизу ----------
const GL_NOT = "[^0-9a-zа-я]";
function glossTerms() {
  const g = (S.menu && S.menu.kitchen && S.menu.kitchen.glossary) || [];
  if (S._glTerms && S._glFor === g) return S._glTerms;
  const terms = [];
  g.forEach((e, i) => [e.name].concat(e.aliases || []).forEach(t => {
    const words = t.toLowerCase().replace(/ё/g, "е").replace(/[^0-9a-zа-я]+/g, " ").trim().split(" ").filter(Boolean);
    if (words.join(" ").length >= 3) terms.push({ i, len: words.join(" ").length, re: new RegExp(`(^|${GL_NOT})(${words.join(`${GL_NOT}+`)})(?=$|${GL_NOT})`, "g") });
  }));
  terms.sort((a, b) => b.len - a.len);
  S._glTerms = terms; S._glFor = g;
  return terms;
}
/** Текст → HTML, где названия из справочника — ссылки. Своё имя (у самого соуса) не подсвечиваем. */
function linkify(text, selfName) {
  const g = (S.menu && S.menu.kitchen && S.menu.kitchen.glossary) || [];
  const src = String(text || ""), low = src.toLowerCase().replace(/ё/g, "е");
  const taken = [];
  for (const t of glossTerms()) {
    if (selfName && g[t.i].name === selfName) continue;
    t.re.lastIndex = 0;
    let m;
    while ((m = t.re.exec(low))) {
      const s = m.index + m[1].length, e = s + m[2].length;
      if (!taken.some(x => s < x.e && e > x.s)) taken.push({ s, e, i: t.i });
      if (t.re.lastIndex === m.index) t.re.lastIndex++;
    }
  }
  taken.sort((a, b) => a.s - b.s);
  let out = "", pos = 0;
  for (const x of taken) {
    out += h(src.slice(pos, x.s)) + `<a class="gl" data-gi="${x.i}">${h(src.slice(x.s, x.e))}</a>`;
    pos = x.e;
  }
  return out + h(src.slice(pos));
}
function openGloss(i) {
  const e = S.menu.kitchen.glossary[i];
  if (!e) return;
  let sh = $("#sheet");
  if (!sh) {
    sh = document.createElement("div");
    sh.id = "sheet";
    document.body.appendChild(sh);
    sh.addEventListener("click", ev => {
      const a = ev.target.closest("[data-gi]");
      if (a) { haptic(); openGloss(Number(a.dataset.gi)); return; }
      const ed = ev.target.closest("[data-gle]");
      if (ed) { haptic(); glEdit(ed.dataset.gle); return; }
      if (ev.target === sh || ev.target.closest(".sheet-x")) closeGloss();
    });
  }
  const tags = (e.allergens || []).map(a => `<span class="tag bad">${h(S.menu.titles[a])}</span>`)
    .concat((e.allergens_other || []).map(a => `<span class="tag">${h(a)}</span>`)).join(" ");
  sh.innerHTML = `<div class="sheet-card" role="dialog" aria-label="${h(e.name)}"><div class="row between"><h3>${h(e.name)}</h3>
    <button class="sheet-x" aria-label="Закрыть">✕</button></div>
    ${e.description ? `<div style="margin-top:6px">${h(e.description)}</div>` : ""}
    ${e.composition ? `<div style="margin-top:6px">${e.description ? "<b>Состав:</b> " : ""}${linkify(e.composition, e.name)}</div>`
      : (e.description ? "" : '<div class="muted" style="margin-top:6px">Состав не заполнен</div>')}
    ${tags ? `<div class="tags" style="margin-top:10px">${tags}</div>` : ""}
    ${glossOn() && menuEd() ? `<button class="btn ghost sm" style="margin-top:12px" data-gle="${h(e.name)}">Изменить сноску</button>` : ""}</div>`;
  requestAnimationFrame(() => sh.classList.add("on"));
}
function closeGloss() { const sh = $("#sheet"); if (sh) sh.classList.remove("on"); }
view.addEventListener("click", ev => { const a = ev.target.closest("[data-gi]"); if (a) { haptic(); openGloss(Number(a.dataset.gi)); } });

// ---------- фото меню: маленькие превью, прямые ссылки с кэшем на сутки ----------
/** Ссылка Google Диска → прямая ссылка на картинку нужной ширины в WebP (кэшируется телефоном, без переадресаций). */
function photoSrc(url, w) {
  const m = /[?&]id=([\w-]+)/.exec(url || "") || /\/d\/([\w-]+)/.exec(url || "");
  return m ? `https://lh3.googleusercontent.com/d/${m[1]}=w${w}-rw` : url;
}
const preloaded = new Set();
/** Превью меню грузим заранее в фоне — к моменту открытия «Кухни» они уже в кэше. */
function preloadPhotos(menu) {
  const list = [...((menu && menu.kitchen && menu.kitchen.items) || []), ...((menu && menu.bar) || [])].filter(i => i.photo).map(i => photoSrc(i.photo, 240));
  list.forEach(src => { if (preloaded.has(src)) return; preloaded.add(src); const im = new Image(); im.decoding = "async"; im.src = src; });
}

// ================= БАР: чекины и счётчики =================
function countersHtml(p) {
  const titles = p.counter_titles || cfg().counters;
  if (!titles.length) return "";
  return `<div class="counters">${titles.map(t => `<div><div class="cnum num">${((p.counters || {})[t.key] || 0).toLocaleString("ru-RU")}</div>
    <div class="muted small">${t.icon} ${h(t.title)}</div></div>`).join("")}</div>`;
}
ACT.openBar = () => push(renderBar);
/** Рабочий день по Москве, как на сервере: до 6 утра — ещё вчерашний. */
function workDayNow() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(Date.now() - 6 * 3600 * 1000));
}
const onBar = () => S.stack.length ? S.stack[S.stack.length - 1] === renderBar : S.tab === "bar";
/** Сохранённые отметки за прошлый день не показываем — только счётчики, список ждёт свежий ответ. */
function barCached() {
  const p = LS.get("bar");
  if (!p || !p.counters) return null;
  if (p.day === workDayNow()) return p;
  return { ...p, here: [], anon: 0, total: "…", me: null, closed: false, stale: true };
}
function renderBar() {
  setHead(cfg().checkin_title, human(workDayNow()));
  const p = barCached();
  if (p) drawBar(p); else loading();
  loadBar(false);
  clearInterval(S.barTimer);  // пока экран открыт — обновляем сами, раз в 30 секунд
  S.barTimer = setInterval(() => { if (!onBar()) clearInterval(S.barTimer); else if (!document.hidden) loadBar(true); }, 30000);
}
async function loadBar(quiet) {
  if (S.barLoading) return;
  S.barLoading = true;
  if (onBar()) $("#sub").textContent = human(workDayNow()) + " · обновляю…";
  try {
    const p = await api("presence");
    const same = JSON.stringify(p) === JSON.stringify(LS.get("bar"));
    LS.set("bar", p);
    if (onBar() && !$("#nameIn") && (!same || (S.bar && S.bar.stale))) drawBar(p);  // не стираем поле имени, пока его правят
  } catch (e) {
    if (onBar() && !barCached()) fail(e); else if (onBar() && !quiet) toast("Не обновилось: " + e.message);
  } finally {
    S.barLoading = false;
    if (onBar()) $("#sub").textContent = human(workDayNow());
  }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.me && onBar()) loadBar(true); });
function drawBar(p) {
  S.bar = p;
  const fr = mod("friends"), me = p.me, bb = (fr && p.busbro) || { bros: [], incoming: [], outgoing: [] };
  let html = countersHtml(p) ? `<div class="card hero">${countersHtml(p)}</div>` : "";
  if (p.stale) {  // в телефоне только вчерашние отметки — ждём сегодняшние
    view.innerHTML = html + `<div class="card"><div class="loader"></div><div class="muted small" style="text-align:center">Загружаю сегодняшние отметки…</div></div>`;
    return;
  }
  if (p.closed) {  // с 01:00 до 6 утра: Bus закрыт, отметки сняты сервером
    html += `<div class="card"><b>🌙 ${h(cfg().bar_name)} закрыт</b><div class="muted small" style="margin-top:4px">Бар работает до ${h(p.closes_at || "01:00")} — все отметки сняты. Отметиться можно будет завтра.</div></div>`;
  } else if (me && me.in) {
    html += `<div class="card"><div class="row between"><div><b>Ты в баре</b> с ${h(me.time)}${me.anon ? ' <span class="tag">невидимка</span>' : ""}</div></div>
      <div class="btns" style="margin-top:8px"><button class="btn ghost" data-act="checkin" data-anon="${me.anon ? 0 : 1}">${me.anon ? "Показать меня" : "Стать невидимкой"}</button>
      <button class="btn danger" data-act="checkout">Я ушёл</button></div></div>`;
  } else {
    html += `<div class="card"><button class="btn" data-act="checkin" data-anon="0">📍 Я в баре</button>
      <button class="btn ghost" data-act="checkin" data-anon="1">👻 Отметиться невидимкой</button>
      <div class="muted small" style="margin-top:6px">Невидимку видно только в общем числе гостей. Отметки сбрасываются к утру.</div></div>`;
  }
  if (bb.incoming.length) {
    html += `<div class="card"><h2>Зовут в ${h(cfg().friends_title)}</h2><div class="list">${bb.incoming.map(x => `<div class="item"><div class="ava">${h(initials(x.name))}</div>
      <div class="grow t">${h(x.name)}</div>
      <button class="btn sm" data-act="broAnswer" data-h="${h(x.h)}" data-y="1">Принять</button>
      <button class="btn sm ghost" data-act="broAnswer" data-h="${h(x.h)}" data-y="0">Не сейчас</button></div>`).join("")}</div></div>`;
  }
  // BusBro: справа у человека — что с ним можно сделать. Сервер без BusBro не присылает key — тогда как раньше.
  const others = p.here.filter(x => x.key), canInvite = !!(me && me.in && !me.anon);
  const broAction = x => {
    if (!fr || !x.key) return "";
    if (x.bro === "active") return `<span class="tag ok">🤝 ${h(cfg().friends_title)}</span>`;
    if (x.bro === "out") return '<span class="tag">ждём ответа</span>';
    if (x.bro === "in") return `<button class="btn sm" data-act="broAccept" data-h="${h(x.h)}" data-n="${h(x.name)}">Принять</button>`;
    return canInvite ? `<button class="btn sm ghost" data-act="broInvite" data-k="${h(x.key)}" data-n="${h(x.name)}">＋ ${h(cfg().friends_title)}</button>` : "";
  };
  html += `<div class="card"><h2>Сейчас в баре · ${p.total}</h2>`;
  if (fr && p.busbro && others.some(x => !x.bro)) {
    const fn = h(cfg().friends_title);
    const hint = !(me && me.in) ? `Отметься «Я в баре», чтобы звать людей в ${fn}.`
      : me.anon ? `Невидимка не зовёт в ${fn} — нажми «Показать меня».`
      : `«＋ ${fn}» — позвать в друзья по бару: когда один из вас придёт в ${h(cfg().bar_name)}, бот напишет второму.`;
    html += `<div class="muted small" style="margin:-4px 0 8px">${hint}</div>`;
  }
  if (!p.here.length && !p.anon) html += `<div class="muted small">Пока никто не отметился</div>`;
  else html += `<div class="list">${p.here.map(x => `<div class="item${x.me ? " meitem" : ""}"><div class="ava">${h(initials(x.name))}</div>
      <div class="grow"><div class="t ell">${h(x.name)}${x.me ? ' <span class="muted small">· это ты</span>' : ""}</div><div class="s num">с ${h(x.time)}</div></div>${broAction(x)}</div>`).join("")}
      ${p.anon ? `<div class="item muted">👻 и ещё ${p.anon} инкогнито</div>` : ""}</div>`;
  html += `</div>`;
  if (fr && p.busbro) html += busbroCard(bb);
  if (S.me.is_guest) html += nameCard();  // гостю «Профиля» нет — имя меняется здесь
  view.innerHTML = html;
}
/** «Мои BusBro»: друзья по бару, уведомления о них и отправленные приглашения. */
function busbroCard(bb) {
  const fn = h(cfg().friends_title), bn = h(cfg().bar_name);
  let html = `<div class="card"><h2>Мои ${fn}${bb.bros.length ? " · " + bb.bros.length : ""}</h2>`;
  if (!bb.bros.length && !bb.outgoing.length) {
    return html + `<div class="muted small">Пока никого. Нажми «＋ ${fn}» у человека в «Сейчас в баре». Когда кто-то из вас отмечается в ${bn} (не невидимкой), бот пишет второму. Ник и профиль Telegram никто не видит.</div></div>`;
  } else {
    html += `<div class="list">${bb.bros.map(x => `<div class="item"><div class="ava">${h(initials(x.name))}</div>
      <div class="grow t">${h(x.name)}${x.mute ? ' <span class="tag">без уведомлений</span>' : ""}</div>
      <button class="btn sm ghost" data-act="broMute" data-h="${h(x.h)}" data-m="${x.mute ? 0 : 1}" aria-label="${x.mute ? "Включить уведомления" : "Выключить уведомления"}">${x.mute ? "🔕" : "🔔"}</button>
      <button class="btn sm ghost" data-act="broRemove" data-h="${h(x.h)}" data-n="${h(x.name)}" aria-label="Убрать из ${fn}">✕</button></div>`).join("")}
      ${bb.outgoing.map(x => `<div class="item"><div class="ava">${h(initials(x.name))}</div>
      <div class="grow"><div class="t">${h(x.name)}</div><div class="s">ждём ответа</div></div>
      <button class="btn sm ghost" data-act="broRemove" data-h="${h(x.h)}" data-n="${h(x.name)}" data-out="1">Отозвать</button></div>`).join("")}</div>`;
  }
  html += `<div class="muted small" style="margin-top:8px">Бот пишет ${fn}, когда ты отмечаешься не невидимкой, — каждому не чаще раза за вечер. Ник и профиль Telegram никто не видит.</div></div>`;
  return html;
}
async function barAction(action, params, el, done) {
  if (el) el.disabled = true;
  try { const p = await api(action, params); LS.set("bar", p); haptic("medium"); drawBar(p); if (done) toast(done); }
  catch (e) { toast(e.message); if (el) el.disabled = false; }
}
ACT.checkin = (ds, el) => barAction("checkin", { anon: ds.anon === "1" }, el);
ACT.broInvite = async (ds, el) => {
  if (await confirmBox(`Позвать ${ds.n} в ${cfg().friends_title}? Когда кто-то из вас отметится в ${cfg().bar_name}, бот напишет второму. Ник и профиль Telegram никто не увидит.`)) {
    barAction("busbro_invite", { key: ds.k }, el, "Позвал — бот передаст приглашение");
  }
};
ACT.broAccept = (ds, el) => barAction("busbro_answer", { h: ds.h, yes: true }, el, `Теперь вы с ${ds.n} — ${cfg().friends_title} 🤝`);
ACT.broAnswer = (ds, el) => barAction("busbro_answer", { h: ds.h, yes: ds.y === "1" }, el, ds.y === "1" ? `Теперь вы — ${cfg().friends_title} 🤝` : "");
ACT.broMute = (ds, el) => barAction("busbro_mute", { h: ds.h, mute: ds.m === "1" }, el, ds.m === "1" ? "Уведомления выключены" : "Уведомления включены");
ACT.broRemove = async (ds, el) => {
  const q = ds.out ? `Отозвать приглашение для ${ds.n}? Позвать снова можно будет через месяц после первого приглашения.`
    : `Убрать ${ds.n} из ${cfg().friends_title}? Уведомлений друг о друге больше не будет. Бот никому не напишет.`;
  if (await confirmBox(q)) barAction("busbro_remove", { h: ds.h }, el);
};
ACT.checkout = async (ds, el) => { if (await confirmBox("Отметить, что ты ушёл?")) barAction("checkout", {}, el); };

function renderAdminCounters() {
  setHead("Счётчики");
  const p = S.bar || LS.get("bar") || (S.dash && S.dash.bar) || { counters: {} };
  const cn = p.counters || {};
  const row = c => `<label class="l">${c.icon} ${h(c.title)}</label><div class="row">
    <input class="f num" id="cnt_${c.key}" type="number" inputmode="numeric" min="0" value="${cn[c.key] || 0}">
    <button class="btn sm ghost" data-act="cntAdd" data-k="${c.key}" data-n="1">+1</button>
    <button class="btn sm ghost" data-act="cntAdd" data-k="${c.key}" data-n="5">+5</button></div>`;
  view.innerHTML = `<div class="card">${cfg().counters.map(row).join("")}
    <button class="btn" data-act="cntSave">Сохранить</button>
    <div class="muted small" style="margin-top:6px">Цифры видят все, у кого есть доступ: на главной и во вкладке «${h(cfg().checkin_title)}».</div></div>`;
}
async function saveCounters(body, el) {
  if (el) el.disabled = true;
  try {
    const c = await api("admin_counters", body);
    cfg().counters.forEach(({ key: k }) => { const i = $("#cnt_" + k); if (i) i.value = c[k]; });
    const b = LS.get("bar"); if (b) { b.counters = c; LS.set("bar", b); S.bar = b; }
    toast("Счётчики обновлены");
  } catch (e) { toast(e.message); }
  if (el) el.disabled = false;
}
ACT.cntAdd = (ds, el) => saveCounters({ add: { [ds.k]: Number(ds.n) } }, el);
ACT.cntSave = (ds, el) => saveCounters({ set: Object.fromEntries(cfg().counters.map(({ key: k }) => [k, $("#cnt_" + k).value])) }, el);

// ---------- тесты для сотрудников ----------
function renderQuiz() {
  setHead("Тесты", "меню, аллергены, стандарты");
  fresh("quiz", "quiz_home", {}, d => { S.qh = d; if (S.stack[S.stack.length - 1] === renderQuiz) drawQuizHome(d); });
}
function drawQuizHome(d) {
  let html = `<div class="mtiles">${d.topics.map(t => `<button class="mtile${t.key === d.default_topic ? " qdef" : ""}" data-act="qStart" data-t="${t.key}" ${t.available ? "" : "disabled"}>
    <b>${h(t.title)}</b><small>${t.available ? h(t.sub) : t.key === "own" ? "в листе «Тесты» пока пусто" : "меню не открылось"}</small></button>`).join("")}</div>
    <div class="muted small" style="margin:6px 4px 12px">10 вопросов, после каждого ответа — разбор. Вопросы про аллергены — только по проверенным позициям.</div>`;
  if (d.can_results) html += `<button class="btn ghost" data-act="qResults">📊 Результаты команды</button>`;
  html += `<div class="card" style="margin-top:12px"><h2>Мои попытки</h2>${d.mine.length ? `<div class="list">${d.mine.map(r => `
    <div class="item"><div class="grow"><div class="t">${h(r.title)}</div><div class="s">${h(r.at)}</div></div>
    <div class="right"><b class="num">${r.right}/${r.total}</b> <span class="tag ${qTag(r.pct)}">${r.pct}%</span></div></div>`).join("")}</div>`
    : `<div class="muted small">Ещё не проходил</div>`}</div>`;
  view.innerHTML = html;
}
const qTag = p => p >= 80 ? "ok" : p >= 50 ? "warn" : "bad";
async function quizStart(topic, el, replace) {
  el.disabled = true;
  try {
    const q = await api("quiz_start", { topic });
    S.quiz = { ...q, topic, i: 0, answers: [], picked: null };
    (replace ? replaceTop : push)(drawQuizQ);
  } catch (e) { toast(e.message); el.disabled = false; }
}
ACT.qStart = (ds, el) => quizStart(ds.t, el, false);
ACT.qAgain = (ds, el) => quizStart(S.quiz.topic, el, true);
function drawQuizQ() {
  const z = S.quiz, q = z.questions[z.i], done = z.picked !== null;
  setHead(z.title, `вопрос ${z.i + 1} из ${z.questions.length}`);
  view.innerHTML = `<div class="qprog"><i style="width:${(z.i + (done ? 1 : 0)) / z.questions.length * 100}%"></i></div>
    <div class="card"><div class="qtext">${h(q.q)}</div></div>
    <div class="qopts">${q.options.map((o, i) => {
      const cls = !done ? "" : i === q.right ? "right" : i === z.picked ? "wrong" : "dim";
      return `<button class="qopt ${cls}" data-act="qPick" data-i="${i}" ${done ? "disabled" : ""}>${h(o)}</button>`;
    }).join("")}</div>
    ${done ? `${q.explain ? `<div class="card small">${z.picked === q.right ? "✅" : "❌"} ${h(q.explain)}</div>` : ""}
      <button class="btn" data-act="qNext">${z.i + 1 < z.questions.length ? "Дальше" : "Закончить"}</button>` : ""}`;
}
ACT.qPick = ds => {
  const z = S.quiz, q = z.questions[z.i];
  if (z.picked !== null) return;
  z.picked = Number(ds.i); z.answers[z.i] = z.picked;
  try { tg && tg.HapticFeedback.notificationOccurred(z.picked === q.right ? "success" : "error"); } catch (e) {}
  drawQuizQ();
};
ACT.qNext = async (ds, el) => {
  const z = S.quiz;
  if (z.i + 1 < z.questions.length) { z.i++; z.picked = null; window.scrollTo(0, 0); drawQuizQ(); return; }
  el.disabled = true;
  try { z.result = await api("quiz_finish", { id: z.id, answers: z.answers }); LS.set("quiz", null); replaceTop(drawQuizResult); }
  catch (e) { toast(e.message); el.disabled = false; }
};
function drawQuizResult() {
  const z = S.quiz, r = z.result;
  const miss = z.questions.map((q, i) => ({ q, a: z.answers[i] })).filter(x => x.a !== x.q.right);
  setHead(z.title, "итог");
  view.innerHTML = `<div class="card" style="text-align:center"><div class="big num">${r.right} из ${r.total}</div>
    <span class="tag ${qTag(r.pct)}">${r.pct}%</span><div class="muted small" style="margin-top:6px">${r.pct === 100 ? "Без единой ошибки 🎉" : r.pct >= 80 ? "Хорошо, осталось чуть-чуть" : "Стоит повторить"}</div></div>
    ${miss.length ? `<div class="card"><h2>Ошибки</h2><div class="list">${miss.map(x => `<div class="item"><div class="grow">
      <div class="t">${h(x.q.q.split("\n")[0])}</div>${x.q.q.includes("\n") ? `<div class="s">${h(x.q.q.split("\n").slice(1).join(" "))}</div>` : ""}
      <div class="s">Верно: <b>${h(x.q.options[x.q.right])}</b>${x.a !== undefined && x.a !== null ? ` · твой ответ: ${h(x.q.options[x.a])}` : ""}</div>
      ${x.q.explain ? `<div class="s">${h(x.q.explain)}</div>` : ""}</div></div>`).join("")}</div></div>` : ""}
    <div class="btns"><button class="btn ghost" data-act="qBack">К тестам</button><button class="btn" data-act="qAgain">Ещё раз</button></div>`;
}
ACT.qBack = () => back();
ACT.qResults = () => push(renderQuizResults);
function renderQuizResults() {
  setHead("Результаты команды", "тесты");
  fresh("quizres", "quiz_results", {}, d => {
    if (S.stack[S.stack.length - 1] !== renderQuizResults) return;
    if (!d.people.length) { view.innerHTML = `<div class="card">${empty("🎓", "Пока никто не проходил")}</div>`; return; }
    view.innerHTML = `<div class="card" style="padding:0"><div class="list" style="margin:0">${d.people.map(p => `<div class="item"><div class="grow">
      <div class="t">${h(p.name)} <span class="muted small">${h(p.role)}</span></div>
      <div class="s">${p.tests.map(t => `${h(t.title)} <span class="tag ${qTag(t.pct)}">${t.pct}%</span>`).join(" ")}</div>
      <div class="s">последний раз ${h(p.last.at)} · попыток ${p.attempts}</div></div></div>`).join("")}</div></div>
      ${d.misses.length ? `<div class="card"><h2>Чаще всего ошибаются</h2><div class="list">${d.misses.map(m => `<div class="item"><div class="grow"><div class="s">${h(m.q)}</div></div>
        <div class="right num">${m.n}×</div></div>`).join("")}</div></div>` : ""}
      <div class="muted small" style="text-align:center">Все попытки — в листе «Тесты · результаты» таблицы приложения</div>`;
  });
}

// ================= ВИНИЛ =================
// Каталог пластинок бара: обложки, поиск, полки, «Что поставить?», избранное; сотрудникам — «Бар» (подсказки под смену),
// админу — скрытая полка. Пластинки приходят с сервера (api("vinyl")), при ошибке берём запасной vinyl/vinyl.json.
const VN_SHELF_COLORS = ["#e8a24a", "#e0664f", "#b48ce0", "#4fc1c9", "#ef7fa8", "#9ccf6a", "#d8c27a", "#7f9be8"];
// Цветные полки: цвет берём из названия («Красная — Рок»), иначе по номеру полки.
const VN_NAMED_COLORS = [[/красн/i, "#e0574a"], [/оранж/i, "#ee8a3c"], [/ж[её]лт/i, "#e3c043"], [/зел[её]н/i, "#62b86a"], [/син|голуб/i, "#5b8de0"], [/фиолет/i, "#a070dc"]];
const V = { records: [], raw: [], hidden: [], byKey: new Map(), covers: null, pre: null, shelves: [], shelfColor: {}, shelfShort: {}, sig: "",
            shelf: 0, q: "", decade: "", tempo: "", sort: "shelf", sec: "cat", mood: null,
            favs: [], staff: false, admin: false, owner: false, lost: [], lostRaw: [], tok: 0, timer: null };
const vnKey = r => `${r.artist}|${r.album}`;
const vnCol = no => V.shelfColor[no] || (no > 0 ? VN_SHELF_COLORS[(no - 1) % VN_SHELF_COLORS.length] : "#6b5f55");
const vnShort = r => V.shelfShort[r.shelfNo] || `Полка ${r.shelfNo}`;
const onVinyl = () => S.tab === "vinyl" && !S.stack.length;
function vnPlural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

// ---------- данные ----------
function vnParseBpm(s) {
  const m = String(s || "").match(/(\d+)\D+(\d+)/);
  if (m) return [Number(m[1]), Number(m[2])];
  const one = String(s || "").match(/\d+/);
  return one ? [Number(one[0]), Number(one[0])] : null;
}
function vnPrep(list) {
  const names = {};
  list.forEach(r => { if (r.shelf && !names[r.shelfNo]) names[r.shelfNo] = r.shelf; });
  V.shelfColor = {}; V.shelfShort = {};
  Object.entries(names).forEach(([no, name]) => {
    const hit = VN_NAMED_COLORS.find(([rx]) => rx.test(name));
    if (hit) { V.shelfColor[no] = hit[1]; V.shelfShort[no] = name.split(/\s+[—-]\s+/)[0]; }
  });
  return list.filter(r => r.artist || r.album).map((r, i) => {
    const bpm = vnParseBpm(r.bpm), shelfName = r.shelf || names[r.shelfNo] || "Без полки";
    return { ...r, id: i, shelf: shelfName, bpmMin: bpm && bpm[0], bpmMax: bpm && bpm[1],
      tags: String(r.genre || "").split("/").map(t => t.trim()).filter(Boolean),
      hay: `${r.artist} ${r.album} ${r.genre} ${r.year || ""} ${shelfName}`.toLowerCase().replace(/ё/g, "е"),
      unsure: /уточнить|\?/.test(`${r.artist}${r.album}`), hidden: !!r.hidden };
  });
}
/** Принять данные каталога (с сервера или из кэша телефона). */
function vnSet(d) {
  V.raw = d.records || []; V.hidden = (d.hidden || []).map(r => ({ ...r, hidden: true }));
  V.staff = !!d.staff; V.admin = !!d.admin; V.owner = !!d.owner;
  V.lostRaw = (d.lost || []).map(r => ({ ...r, lost: true }));  // «Нужно найти» — сервер отдаёт только владельцу
  const all = vnPrep(V.raw.concat(V.hidden, V.lostRaw));
  V.records = all.filter(r => !r.lost); V.lost = all.filter(r => r.lost);
  V.byKey = new Map(all.map(r => [vnKey(r), r]));
  const map = new Map();
  V.records.forEach(r => { if (!map.has(r.shelfNo)) map.set(r.shelfNo, { no: r.shelfNo, name: r.shelf, count: 0 }); map.get(r.shelfNo).count++; });
  V.shelves = [...map.values()].sort((a, b) => a.no - b.no);
  if (V.shelf && !map.has(V.shelf)) V.shelf = 0;
  V.sig = JSON.stringify([V.raw, V.hidden, V.lostRaw, V.staff, V.admin, V.owner]);
}
// весь каталог (и скрытая полка — её сервер отдаёт только тем, кого пустил владелец) — в кэш телефона: вкладка открывается сразу целиком
const vnStore = d => LS.set("vinyl", { records: d.records, hidden: d.hidden || [], lost: d.lost || [], staff: d.staff, admin: d.admin, owner: d.owner });
/** Заранее подгрузить каталог в кэш телефона — вкладка откроется сразу. */
async function vnPrefetch() { try { vnStore(await api("vinyl")); } catch (e) {} }
async function vnFallback() {
  const r = await fetch("vinyl/vinyl.json");
  return { records: await r.json(), hidden: [], lost: [], staff: false, admin: false, owner: false };
}
/** Обложки и избранное — один раз за запуск. */
function vnPreload() {
  if (!V.pre) V.pre = Promise.all([
    fetch("vinyl/covers.json").then(r => r.json()).catch(() => ({})).then(c => { V.covers = c || {}; }),
    vnLoadFavs(),
  ]);
  return V.pre;
}

// ---------- избранное ----------
// Хранится в облаке Telegram (видно на всех устройствах) и дублируется на телефоне.
const VN_CLOUD = tg && tg.CloudStorage && tg.isVersionAtLeast && tg.isVersionAtLeast("6.9") ? tg.CloudStorage : null;
function vnFavId(r) {
  let x = 5381;
  const s = vnKey(r);
  for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) >>> 0;
  return x.toString(36);
}
const vnIsFav = r => V.favs.includes(vnFavId(r));
function vnLoadFavs() {
  V.favs = LS.get("vfavs") || [];
  if (!VN_CLOUD) return Promise.resolve();
  return new Promise(resolve => {
    try {
      VN_CLOUD.getItem("favs", (err, val) => {
        if (!err && val) { V.favs = [...new Set([...V.favs, ...val.split(",").filter(Boolean)])]; LS.set("vfavs", V.favs); }
        resolve();
      });
    } catch (e) { resolve(); }
  });
}
function vnToggleFav(r) {
  const id = vnFavId(r), on = !V.favs.includes(id);
  V.favs = on ? [id, ...V.favs] : V.favs.filter(x => x !== id);
  LS.set("vfavs", V.favs);
  if (VN_CLOUD) { try { VN_CLOUD.setItem("favs", V.favs.join(",").slice(0, 4000)); } catch (e) {} }
  haptic(on ? "medium" : "light");
  return on;
}

// ---------- обложки ----------
const vnLive = LS.get("vlive") || {};
const vnPending = new Map();
const vnCoverUrl = r => (V.covers || {})[vnKey(r)] || vnLive[vnKey(r)] || "";
/** Обложки новых пластинок ищем в iTunes и запоминаем на телефоне. */
async function vnLookup(r) {
  const k = vnKey(r);
  if (k in (V.covers || {}) || k in vnLive || r.unsure) return "";
  if (vnPending.has(k)) return vnPending.get(k);
  const p = (async () => {
    try {
      const term = encodeURIComponent(`${r.artist} ${r.album.replace(/\(.*?\)/g, "")}`);
      const d = await (await fetch(`https://itunes.apple.com/search?term=${term}&entity=album&limit=5`)).json();
      const a = r.artist.toLowerCase();
      const hit = (d.results || []).find(x => (x.artistName || "").toLowerCase().includes(a.split(" ")[0]));
      const url = hit ? hit.artworkUrl100.replace("100x100bb", "600x600bb") : "";
      vnLive[k] = url; LS.set("vlive", vnLive);
      return url;
    } catch (e) { return ""; }
  })();
  vnPending.set(k, p);
  return p;
}
function vnCover(r, year) {
  const url = vnCoverUrl(r);
  return `<div class="vn-cover${vnIsFav(r) ? " fav" : ""}" style="--c:${vnCol(r.shelfNo)}" data-key="${h(vnKey(r))}"><i class="vn-heart"></i>
    <div class="vn-ph"><b>${h(r.artist || "?")}</b><span>${h(r.album || "")}</span></div>${url ? `<img src="${h(url)}" alt="" loading="lazy" decoding="async">` : ""}
    ${year && r.year ? `<span class="vn-year">${h(r.year)}</span>` : ""}</div>`;
}
function vnWire(root) {
  root.querySelectorAll(".vn-cover img").forEach(img => {
    if (img.complete && img.naturalWidth) img.classList.add("loaded");
    img.addEventListener("load", () => img.classList.add("loaded"), { once: true });
    img.addEventListener("error", () => img.remove(), { once: true });
  });
  const missing = [...root.querySelectorAll(".vn-cover:not(:has(img))")];
  if (!missing.length || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver(entries => entries.forEach(async en => {
    if (!en.isIntersecting) return;
    io.unobserve(en.target);
    const r = V.byKey.get(en.target.dataset.key);
    if (!r) return;
    const url = await vnLookup(r);
    if (url && !en.target.querySelector("img")) {
      const img = new Image();
      img.alt = "";
      img.onload = () => img.classList.add("loaded");
      img.src = url;
      en.target.insertBefore(img, en.target.querySelector(".vn-year"));
    }
  }), { rootMargin: "200px" });
  missing.forEach(el => io.observe(el));
}

// ---------- экран ----------
async function renderVinyl() {
  setHead("Винил", "");
  const tok = ++V.tok, cached = LS.get("vinyl");
  if (!V.records.length && cached) vnSet(cached);
  if (V.records.length) {
    vnDraw();
    if (!V.covers) vnPreload().then(() => { if (tok === V.tok && onVinyl()) vnBody(); });  // обложки доехали — перерисовать
  } else { loading(); await vnPreload(); if (tok !== V.tok) return; }
  const sig = V.sig;
  let d, ok = true;
  try { d = await api("vinyl"); }
  catch (e) {
    if (tok !== V.tok) return;
    if (V.records.length) { toast("Не обновилось: " + e.message); return; }
    try { d = await vnFallback(); ok = false; } catch (e2) { return fail(e); }
    toast("Каталог не обновился, показываю запасной");
  }
  if (ok) vnStore(d);
  vnSet(d);
  if (tok === V.tok && onVinyl() && (V.sig !== sig || !$("#vnBody"))) vnDraw();
}
/** Рамка экрана: переключатель разделов и тело выбранного раздела. */
function vnDraw() {
  if (V.sec === "bar" && !V.staff) V.sec = "cat";
  if (V.sec === "favs") V.sec = "cat";
  const secs = [["cat", "Каталог"], ["pick", "Подбор"]].concat(V.staff ? [["bar", "Бар"]] : []);
  setHead("Винил", `${V.records.length} ${vnPlural(V.records.length, "пластинка", "пластинки", "пластинок")} на ${V.shelves.length} ${vnPlural(V.shelves.length, "полке", "полках", "полках")}`);
  vnHeadFav();
  view.innerHTML = `<div class="seg vn-seg">${secs.map(([k, t]) => `<button data-act="vnSec" data-s="${k}" class="${V.sec === k ? "on" : ""}">${t}</button>`).join("")}</div><div id="vnBody"></div>`;
  vnBody();
}
const VN_HEART = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.4A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.7c0 5.8-7.5 10.4-7.5 10.4z"/></svg>`;
/** Кнопка «Избранное» в шапке винила: сердце и число сохранённых. */
function vnHeadFav() {
  const a = $("#headAct"), n = V.favs.length;
  if (!a) return;
  a.innerHTML = `<button class="vn-favbtn${n ? " on" : ""}" data-act="vnFavs" aria-label="Избранное${n ? ": " + n : ""}">${VN_HEART}${n ? `<b>${n}</b>` : ""}</button>`;
}
ACT.vnFavs = () => push(vnFavsScreen);
function vnFavsScreen() {
  const n = V.favs.length;
  setHead("Избранное", n ? "Сохраняется в твоём Telegram" : "");
  view.innerHTML = `<div id="vnBody"></div>`;
  vnFavs($("#vnBody"));
}
function vnBody() {
  const box = $("#vnBody");
  if (!box) return;
  if (V.sec === "cat") vnCatalog(box);
  else if (V.sec === "pick") vnPick(box);
  else { vnBarDraw(box); vnBarTimer(); }
}
ACT.vnToCat = () => { V.sec = "cat"; go("vinyl"); };
ACT.vnSec = ds => {
  V.sec = ds.s;
  document.querySelectorAll(".vn-seg button").forEach(b => b.classList.toggle("on", b.dataset.s === V.sec));
  vnBody();
};

// ---------- каталог ----------
function vnCatalog(box) {
  const decades = [...new Set(V.records.filter(r => r.year).map(r => Math.floor(r.year / 10) * 10))].sort();
  const opt = (v, t, cur) => `<option value="${h(v)}" ${String(cur) === String(v) ? "selected" : ""}>${h(t)}</option>`;
  const nf = [V.decade, V.tempo, V.sort !== "shelf" ? 1 : ""].filter(Boolean).length;
  box.innerHTML = `<div class="vn-searchrow"><input class="search" id="vnq" type="search" placeholder="Исполнитель, альбом, жанр" autocomplete="off" enterkeyhint="search" value="${h(V.q)}">
    <button class="vn-fbtn${V.fOpen || nf ? " on" : ""}" data-act="vnFilt" aria-label="Фильтры" aria-expanded="${!!V.fOpen}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>${nf ? `<b>${nf}</b>` : ""}</button></div>
    <div class="chips" id="vnShelves"><button class="chip ${V.shelf ? "" : "on"}" data-act="vnShelf" data-n="0">Все <span class="num muted">${V.records.length}</span></button>${V.shelves.map(s =>
      `<button class="chip ${V.shelf === s.no ? "on" : ""}" data-act="vnShelf" data-n="${s.no}"><i class="vn-dot" style="background:${vnCol(s.no)}"></i>${h(s.name)} <span class="num muted">${s.count}</span></button>`).join("")}</div>
    <div class="vn-filters"${V.fOpen ? "" : " hidden"}>
      <select class="f" id="vnDecade" aria-label="Десятилетие">${opt("", "Все годы", V.decade)}${decades.map(d => opt(d, d + "-е", V.decade)).join("")}</select>
      <select class="f" id="vnTempo" aria-label="Темп">${opt("", "Любой темп", V.tempo)}${opt("slow", "Медленно · до 95", V.tempo)}${opt("mid", "Средне · 95–120", V.tempo)}${opt("fast", "Быстро · 120+", V.tempo)}</select>
      <select class="f" id="vnSort" aria-label="Сортировка">${opt("shelf", "По полкам", V.sort)}${opt("year", "По году", V.sort)}${opt("artist", "А–Я", V.sort)}</select></div>
    ${V.owner ? vnLostBar() : ""}<div id="vnGrid"></div>`;
  let t;
  $("#vnq").addEventListener("input", e => { clearTimeout(t); t = setTimeout(() => { V.q = e.target.value; vnGrid(); }, 120); });
  $("#vnq").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); });
  $("#vnDecade").addEventListener("change", e => { V.decade = e.target.value; vnGrid(); });
  $("#vnTempo").addEventListener("change", e => { V.tempo = e.target.value; vnGrid(); });
  $("#vnSort").addEventListener("change", e => { V.sort = e.target.value; vnGrid(); });
  vnGrid();
}
ACT.vnFilt = () => { V.fOpen = !V.fOpen; vnBody(); };
ACT.vnShelf = (ds, el) => {
  V.shelf = Number(ds.n);
  document.querySelectorAll("#vnShelves .chip").forEach(c => c.classList.toggle("on", c === el));
  el.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  vnGrid();
};
function vnTempoOk(r, t) {
  if (!t) return true;
  if (r.bpmMin == null) return false;
  const m = (r.bpmMin + r.bpmMax) / 2;
  return t === "slow" ? m < 95 : t === "mid" ? m >= 95 && m <= 120 : m > 120;
}
function vnFiltered() {
  const words = norm(V.q).split(/\s+/).filter(Boolean);
  let list = V.records.filter(r => (!V.shelf || r.shelfNo === V.shelf)
    && (!V.decade || (r.year && Math.floor(r.year / 10) * 10 === Number(V.decade)))
    && vnTempoOk(r, V.tempo) && words.every(w => r.hay.includes(w)));
  const byArtist = (a, b) => a.artist.replace(/^the\s+/i, "").localeCompare(b.artist.replace(/^the\s+/i, ""), "ru");
  if (V.sort === "year") list = list.slice().sort((a, b) => (a.year || 9999) - (b.year || 9999) || byArtist(a, b));
  else if (V.sort === "artist") list = list.slice().sort(byArtist);
  return list;
}
function vnRec(r, year = true) {
  return `<button class="vn-rec" data-act="vnOpen" data-id="${r.id}">${vnCover(r, year)}<div class="t">${h(r.album)}</div><div class="a">${h(r.artist)}</div></button>`;
}
function vnGrid() {
  const list = vnFiltered(), box = $("#vnGrid");
  if (!box) return;
  if (!list.length) { box.innerHTML = empty("🔎", "Ничего не нашлось. Попробуй убрать фильтры."); return; }
  const grouped = V.sort === "shelf" && !V.shelf;
  let html = grouped ? "" : `<div class="vn-grid">`, last = null;
  list.forEach(r => {
    if (grouped && r.shelfNo !== last) {
      if (last !== null) html += "</div>";
      last = r.shelfNo;
      html += `<div class="vn-shelf" style="--c:${vnCol(r.shelfNo)}">${h(r.shelf)}</div><div class="vn-grid">`;
    }
    html += vnRec(r);
  });
  box.innerHTML = html + "</div>";
  vnWire(box);
}

// ---------- карточка пластинки ----------
ACT.vnOpen = ds => { const r = V.records.concat(V.lost).find(x => x.id === Number(ds.id)); if (r) push(() => vnDetail(r)); };
function vnSimilar(r) {
  const mine = new Set(r.tags.map(t => t.toLowerCase()));
  return V.records.filter(x => x.id !== r.id).map(x => {
    let s = x.tags.reduce((n, t) => n + (mine.has(t.toLowerCase()) ? 2 : 0), 0);
    if (x.shelfNo === r.shelfNo) s += 0.5;
    if (x.artist === r.artist) s += 1;
    if (r.bpmMin != null && x.bpmMin != null && Math.abs((x.bpmMin + x.bpmMax) - (r.bpmMin + r.bpmMax)) < 30) s += 0.5;
    return [x, s];
  }).filter(([, s]) => s >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([x]) => x);
}
function vnFavBtn(r) {
  const on = vnIsFav(r);
  return `<button class="btn ghost vn-favbig${on ? " on" : ""}" data-act="vnFav" data-id="${r.id}">${VN_HEART}${on ? "В избранном" : "В избранное"}</button>`;
}
function vnDetail(r) {
  setHead(r.album, r.artist);
  const sim = vnSimilar(r);
  view.innerHTML = `<div class="card"><div class="vn-big">${vnCover(r)}</div>
    <div class="kpis"><div><small>Год</small><b>${h(r.year || "—")}</b></div><div><small>BPM</small><b>${h(r.bpm || "—")}</b></div>
      <div><small>Полка</small><b>${r.shelfNo ? h(vnShort(r)) : "—"}</b></div></div>
    <div class="vn-tags"><span class="tag vn-shelftag"><i class="vn-dot" style="background:${vnCol(r.shelfNo)}"></i>${h(r.shelf)}</span>
      ${r.tags.map(t => `<button class="chip" data-act="vnTag" data-t="${h(t)}">${h(t)}</button>`).join("")}</div>
    <div id="vnFavBox">${vnFavBtn(r)}</div>${V.owner ? vnLostBtn(r) : ""}</div>
    <div id="vnTracks"></div>
    ${sim.length ? `<div class="card"><h2>Похожее на полках</h2><div class="vn-row">${sim.map(x => vnRec(x, false)).join("")}</div></div>` : ""}`;
  vnWire(view);
  vnTracksDraw(r);
}
// ---------- «Нужно найти» (только владелец) ----------
// Пластинки, которых нет на полке после ревизии. У остальных их нет в каталоге; статус — колонка «Статус» в таблице винила.
function vnLostBar() {
  const n = V.lost.length;
  return `<button class="card vn-lostbar tapcard" data-act="vnLost"><span><b>Нужно найти</b><small>${n ? `${n} ${vnPlural(n, "пластинка", "пластинки", "пластинок")} не на месте · видишь только ты` : "Всё на месте · видишь только ты"}</small></span><span class="vn-lostn${n ? " on" : ""}">${n}</span></button>`;
}
function vnLostBtn(r) {
  return r.lost
    ? `<button class="btn vn-lostset" data-act="vnLostSet" data-id="${r.id}" data-v="0">Нашлась — вернуть в каталог</button>`
    : `<button class="btn ghost vn-lostset" data-act="vnLostSet" data-id="${r.id}" data-v="1">Нет на полке — в «Нужно найти»</button>`;
}
ACT.vnLost = () => push(vnLostScreen);
function vnLostScreen() {
  const n = V.lost.length;
  setHead("Нужно найти", n ? `${n} ${vnPlural(n, "пластинка", "пластинки", "пластинок")} · видишь только ты` : "Видишь только ты");
  if (!n) { view.innerHTML = empty("✓", "Все пластинки на месте. Пропавшую можно отметить в её карточке."); return; }
  view.innerHTML = `<div class="muted small" style="margin:0 4px 10px">Этих пластинок нет в каталоге у гостей и сотрудников. Нашлась — нажми «Нашлась», и она вернётся на полку.</div>
    <div class="vn-lostlist">${V.lost.map(r => `<div class="card vn-lostrow" style="--c:${vnCol(r.shelfNo)}">
      <button class="vn-lostopen" data-act="vnOpen" data-id="${r.id}">${vnCover(r, false)}<span class="tx"><b>${h(r.album)}</b><span>${h(r.artist)}</span><small><i class="vn-dot" style="background:${vnCol(r.shelfNo)}"></i>${h(r.shelf)}${r.n ? " · №" + h(r.n) : ""}</small></span></button>
      <button class="btn sm" data-act="vnLostSet" data-id="${r.id}" data-v="0">Нашлась</button></div>`).join("")}</div>`;
  vnWire(view);
}
ACT.vnLostSet = async (ds, el) => {
  const r = V.records.concat(V.lost).find(x => x.id === Number(ds.id));
  if (!r || el.disabled) return;
  const lost = ds.v === "1", inDetail = !el.closest(".vn-lostrow");
  el.disabled = true;
  try {
    const d = await api("admin_vinyl_lost", { artist: r.artist, album: r.album, lost });
    vnStore(d); vnSet(d);
    toast(lost ? "Убрал в «Нужно найти»" : "Вернул в каталог");
    if (inDetail) back(); else { const f = S.stack[S.stack.length - 1]; f ? f() : go(S.tab); }
  } catch (e) { el.disabled = false; toast("Не получилось: " + e.message); }
};
/** Треклисты из iTunes (tools/vinyl_tracks.py → vinyl/tracks.json). Издание может отличаться от нашей пластинки. */
let vnTracksP = null;
function vnTracksLoad() {
  if (!vnTracksP) vnTracksP = fetch("vinyl/tracks.json?v=" + APP_VER).then(r => (r.ok ? r.json() : {})).catch(() => ({}));
  return vnTracksP;
}
const vnDur = sec => (sec ? `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}` : "");
async function vnTracksDraw(r) {
  const all = await vnTracksLoad(), t = all[vnKey(r)], box = $("#vnTracks");
  if (!box || !t || !t.tracks || !t.tracks.length) return;
  const SHOW = 6, many = t.tracks.length > SHOW + 2;
  const row = ([name, sec], i) => `<li${many && i >= SHOW ? " hidden" : ""}><span class="n">${i + 1}</span><span class="t">${h(name)}</span><span class="d">${vnDur(sec)}</span></li>`;
  const total = t.tracks.reduce((a, x) => a + (x[1] || 0), 0);
  box.innerHTML = `<div class="card"><h2>Композиции <span class="muted small" style="text-transform:none;letter-spacing:0;font-weight:400">· ${t.tracks.length}${total ? ", " + Math.round(total / 60) + " мин" : ""}</span></h2>
    <ol class="vn-tracks">${t.tracks.map(row).join("")}</ol>
    ${many ? `<button class="btn ghost sm" data-act="vnAllTracks" style="width:100%;margin-top:6px">Показать все ${t.tracks.length}</button>` : ""}
    <div class="muted small" style="margin-top:8px">По данным iTunes — на нашем издании порядок и состав могут отличаться.</div></div>`;
}
ACT.vnAllTracks = (ds, el) => { el.closest(".card").querySelectorAll(".vn-tracks li[hidden]").forEach(li => li.hidden = false); el.remove(); };
ACT.vnFav = ds => {
  const r = V.records.find(x => x.id === Number(ds.id));
  if (!r) return;
  const on = vnToggleFav(r);
  $("#vnFavBox").innerHTML = vnFavBtn(r);
  toast(on ? "Добавил в избранное" : "Убрал из избранного");
};
/** Жанр на карточке — быстрый поиск по нему в каталоге. */
ACT.vnTag = ds => { V.q = ds.t; V.shelf = 0; V.decade = ""; V.tempo = ""; V.sec = "cat"; go("vinyl"); };

// ---------- что поставить ----------
const vnHas = (r, re) => re.test(`${r.genre} ${r.album} ${r.shelf}`);
const vnMid = r => (r.bpmMin != null ? (r.bpmMin + r.bpmMax) / 2 : null);
const VN_MOODS = [
  { id: "calm", e: "☕", name: "Тихий фон", hint: "Разговоры, день, мягко", why: "спокойно и не мешает разговору",
    test: r => vnMid(r) != null && vnMid(r) <= 105 && !vnHas(r, /metal|punk|hard rock|grunge|metalcore/i) && vnHas(r, /ambient|jazz|soul|city pop|folk|chanson|downtempo|lo-fi|acoustic|singer|bolero|minimal|new age|neo-soul|smooth/i) },
  { id: "dinner", e: "🍷", name: "Под ужин", hint: "Тепло, бархатно, со вкусом", why: "тёплый звук под бокал",
    test: r => vnMid(r) != null && vnMid(r) <= 118 && vnHas(r, /jazz|soul|chanson|city pop|bolero|latin|flamenco|smooth|r&b|art pop|soft rock|aor/i) && !vnHas(r, /hip-hop|rap|metal/i) },
  { id: "drive", e: "🔥", name: "Раскачать зал", hint: "Гитары, драйв, громко", why: "драйв и гитары",
    test: r => vnMid(r) != null && vnMid(r) >= 112 && vnHas(r, /rock|punk|garage|britpop|mod|blues rock|ska/i) && !vnHas(r, /soft rock/i) },
  { id: "dance", e: "🪩", name: "Танцпол", hint: "Диско, фанк, хаус", why: "ровный танцевальный грув",
    test: r => vnMid(r) != null && vnMid(r) >= 105 && vnHas(r, /disco|funk|house|dance|eurodisco|eurobeat|synth-pop|techno|garage|italo|balearic|electropop/i) },
  { id: "retro", e: "📻", name: "Ностальгия", hint: "Мелодия, Балкантон, эстрада", why: "тот самый винил из детства",
    test: r => vnHas(r, /мелодия|сов\.|balkanton|эстрад|schlager|бард|chanson|scandinavian|чешск/i) || (r.year && r.year < 1972 && !vnHas(r, /metal|hard rock/i)) },
  { id: "odd", e: "🌀", name: "Удиви меня", hint: "Странное и редкое", why: "нечасто такое услышишь",
    test: r => vnHas(r, /experimental|avant|idm|minimalism|percussive|electroacoustic|city pop|japanese|afrobeat|shoegaze|contemporary|film score/i) },
  { id: "hiphop", e: "🎤", name: "Хип-хоп вечер", hint: "Бит, рэп, нео-соул", why: "качает головой весь зал",
    test: r => vnHas(r, /hip-hop|rap|trip-hop|хип-хоп/i) },
  { id: "any", e: "🎲", name: "Наугад", hint: "Пусть решит судьба", why: "просто повезло", test: () => true },
];
function vnShuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function vnPick(box) {
  box.innerHTML = `<div class="muted small" style="margin:0 4px 8px">Выбери настроение, а мы подберём три пластинки с полок.</div>
    <div class="mtiles">${VN_MOODS.map(m => `<button class="mtile${V.mood === m.id ? " qdef" : ""}" data-act="vnMood" data-m="${m.id}"><span class="mtile-ic" aria-hidden="true">${m.e}</span><b>${m.name}</b><small>${m.hint}</small></button>`).join("")}</div>
    <div id="vnPickRes"></div>`;
  vnPickRes();
}
function vnPickRes() {
  const box = $("#vnPickRes");
  if (!box || !V.mood) return;
  const m = VN_MOODS.find(x => x.id === V.mood);
  const pool = vnShuffle(V.records.filter(r => !r.unsure && !r.hidden && m.test(r))), out = [], artists = new Set();
  for (const r of pool) {
    if (artists.has(r.artist)) continue;
    artists.add(r.artist); out.push(r);
    if (out.length === 3) break;
  }
  box.innerHTML = `<div class="row between" style="margin:18px 4px 8px"><b style="font-size:17px">${m.e} ${m.name}</b><button class="btn sm ghost" data-act="vnReroll">Ещё варианты ↻</button></div>
    <div class="card" style="padding:0">${out.length ? `<div class="list" style="margin:0">${out.map(r => `<div class="item tap vn-pick" data-act="vnOpen" data-id="${r.id}">${vnCover(r)}
      <div class="grow"><div class="t">${h(r.album)}</div><div class="s">${h(r.artist)}${r.year ? " · " + h(r.year) : ""}</div>
      <div class="s" style="color:var(--accent)">${r.bpm ? h(r.bpm) + " BPM · " : ""}${m.why}</div><div class="s">📦 ${h(r.shelf)}</div></div></div>`).join("")}</div>`
      : empty("🤷", "Под это настроение пока ничего нет")}</div>
    <div class="muted small" style="text-align:center">Подходит ${pool.length} из ${V.records.length} пластинок</div>`;
  vnWire(box);
}
ACT.vnMood = ds => {
  V.mood = ds.m;
  document.querySelectorAll("#vnBody .mtile").forEach(b => b.classList.toggle("qdef", b.dataset.m === V.mood));
  vnPickRes();
  const res = $("#vnPickRes"); if (res) res.scrollIntoView({ behavior: "smooth", block: "start" });
};
ACT.vnReroll = () => vnPickRes();

// ---------- избранное ----------
function vnFavs(box) {
  const byId = new Map(V.records.map(r => [vnFavId(r), r]));
  const list = V.favs.map(id => byId.get(id)).filter(Boolean);
  box.innerHTML = list.length
    ? `<div class="muted small" style="margin:0 4px 8px">${list.length} ${vnPlural(list.length, "пластинка", "пластинки", "пластинок")}</div><div class="vn-grid">${list.map(r => vnRec(r)).join("")}</div>`
    : `<div class="card">${empty(`<span class="vn-favbtn" style="display:inline-flex;background:none">${VN_HEART}</span>`, "Нажми «В избранное» в карточке пластинки, и она появится здесь. Можно показать список бармену или вернуться к ней в следующий раз.")}
      <button class="btn ghost" data-act="vnToCat">Открыть каталог</button></div>`;
  vnWire(box);
}

// ---------- бар: что поставить сейчас (только сотрудникам) ----------
// Время смены: всё до 6 утра считается продолжением вчерашнего вечера.
const VN_SLOTS = [
  { id: "day", from: 6, to: 16, icon: "☀️", name: "День",
    tip: "Фон для разговоров и обеда. Негромко и мягко, без резкого вокала.",
    bpm: [70, 105],
    like: /jazz|soul|city pop|bossa|folk|acoustic|smooth|ambient|downtempo|lo-fi|chanson|bolero|latin|singer|neo-soul|soft rock|aor|flamenco|new age|dream pop/i,
    avoid: /metal|punk|hard rock|grunge|techno|metalcore|industrial|rap|big room|eurodisco/i },
  { id: "after", from: 16, to: 19, icon: "🌇", name: "После работы",
    tip: "Люди приходят выдохнуть. Тёплый грув, средний темп.",
    bpm: [85, 115],
    like: /soul|funk|city pop|neo-soul|r&b|soft rock|aor|indie|jazz|art pop|dream pop|psychedelic pop|britpop|folk rock|bossa|balearic/i,
    avoid: /metal|punk|techno|metalcore|industrial|big room|ambient|experimental/i },
  { id: "evening", from: 19, to: 22, icon: "🍷", name: "Вечер",
    tip: "Зал заполняется. Узнаваемые альбомы, классика рока и соула, грув.",
    bpm: [95, 125],
    like: /funk|soul|disco|rock|synth-pop|new wave|art rock|britpop|r&b|city pop|psychedelic|glam|mod|blues/i,
    avoid: /ambient|experimental|metalcore|minimal|new age|бард|electroacoustic/i },
  { id: "peak", from: 22, to: 25, icon: "🔥", name: "Пик",
    tip: "Самое людное время. Энергия и ритм, можно громче.",
    bpm: [110, 140],
    like: /disco|funk|house|dance|rock|britpop|garage|punk|hip-hop|eurodisco|italo|electro|synth-pop|big beat|mod|glam|eurobeat|ska/i,
    avoid: /ambient|chanson|folk|бард|experimental|new age|minimalism|soft rock|bolero|smooth/i },
  { id: "late", from: 25, to: 27, icon: "🌙", name: "Глубокая ночь",
    tip: "Остались свои. Электроника, хип-хоп, гипнотичный грув.",
    bpm: [95, 130],
    like: /house|techno|electronic|idm|minimal|trip-hop|hip-hop|deep|balearic|psychedelic|garage|neo-soul|alternative|industrial|rap/i,
    avoid: /chanson|эстрад|schlager|bolero|folk|soft rock|aor/i },
  { id: "close", from: 27, to: 30, icon: "🕯", name: "Закрытие",
    tip: "Сбавляем обороты. Медленно и тихо, подводим к закрытию.",
    bpm: [60, 100],
    like: /ambient|downtempo|jazz|soul|lo-fi|chill|acoustic|minimalism|new age|dream pop|neo-soul|trip-hop|singer|electroacoustic/i,
    avoid: /punk|metal|disco|house|eurodisco|techno|big room|hard rock|dance/i },
];
const VN_CROWD = { quiet: { label: "Тихо", shift: -12 }, normal: { label: "Нормально", shift: 0 }, packed: { label: "Битком", shift: 10 } };
const VN_DAYS = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const VN_PLAYED_TTL = 10 * 3600 * 1000;
const VB = { slot: null, crowd: LS.get("vcrowd") || "normal", manual: false };

function vnShiftClock(d = new Date()) {
  let hr = d.getHours() + d.getMinutes() / 60;
  const day = new Date(d);
  if (hr < 6) { hr += 24; day.setDate(day.getDate() - 1); }
  return { h: hr, day };
}
function vnCurrentSlot() { const { h: hr } = vnShiftClock(); return VN_SLOTS.find(s => hr >= s.from && hr < s.to) || VN_SLOTS[0]; }
function vnPlayed() {
  const now = Date.now(), m = LS.get("vplayed") || {};
  Object.keys(m).forEach(k => { if (now - m[k] > VN_PLAYED_TTL) delete m[k]; });
  return m;
}
function vnSeeded(str) { // стабильный «случай» на час: список не скачет при каждом открытии
  let x = 2166136261;
  for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); }
  return ((x >>> 0) % 1000) / 1000;
}
function vnSlotRange(slot) {
  const { day } = vnShiftClock();
  const weekend = slot.from >= 19 && (day.getDay() === 5 || day.getDay() === 6);
  const s = VN_CROWD[VB.crowd].shift + (weekend ? 5 : 0);
  return [slot.bpm[0] + s, slot.bpm[1] + s, weekend];
}
function vnScore(r, slot, lo, hi) {
  const text = `${r.genre} ${r.album}`;
  const likes = (text.match(new RegExp(slot.like.source, "gi")) || []).length;
  let s = Math.min(likes, 3) * 2;
  if (slot.avoid.test(text)) s -= 6;
  const m = vnMid(r);
  if (m != null) {
    if (m >= lo && m <= hi) s += 3;
    else s -= Math.min((m < lo ? lo - m : m - hi) / 8, 4);
  }
  return s;
}
function vnRecommend(slot) {
  const [lo, hi] = vnSlotRange(slot), played = vnPlayed();
  const hourSeed = `${new Date().toDateString()}|${new Date().getHours()}|${slot.id}|${VB.crowd}`;
  const scored = V.records.filter(r => !r.unsure && !r.hidden)
    .map(r => ({ r, s: vnScore(r, slot, lo, hi) + vnSeeded(hourSeed + vnKey(r)) * 1.5, played: !!played[vnKey(r)] }))
    .filter(x => x.s > 2);
  scored.sort((a, b) => b.s - a.s);
  const out = [], artists = new Set();
  for (const x of scored) {
    if (x.played || artists.has(x.r.artist)) continue;
    artists.add(x.r.artist); out.push(x.r);
    if (out.length === 10) break;
  }
  return { list: out, lo, hi, playedCount: Object.keys(played).length };
}
const vnFmtH = x => `${String(x % 24).padStart(2, "0")}:00`;
function vnBarDraw(box) {
  if (!V.staff) return;
  box = box || $("#vnBody");
  if (!box) return;
  if (!VB.manual) VB.slot = vnCurrentSlot().id;
  const slot = VN_SLOTS.find(s => s.id === VB.slot), now = new Date(), { day } = vnShiftClock(now);
  const { list, lo, hi, playedCount } = vnRecommend(slot), weekend = vnSlotRange(slot)[2];
  const nowSlot = vnCurrentSlot(), nextSlot = VN_SLOTS[(VN_SLOTS.indexOf(nowSlot) + 1) % VN_SLOTS.length];
  box.innerHTML = `<div class="card soft"><div class="muted small">${now.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })} · ${VN_DAYS[day.getDay()]}${weekend ? " · выходной вечер" : ""}</div>
      <div style="font-size:22px;font-weight:700;margin:4px 0 6px">${slot.icon} ${slot.name}${VB.manual ? ' <span class="tag">выбрано вручную</span>' : ""}</div>
      <div>${slot.tip}</div>
      <div class="muted small" style="margin-top:6px">Темп <b style="color:var(--text)">${lo}–${hi} BPM</b>${!VB.manual ? ` · с ${vnFmtH(nextSlot.from)} «${nextSlot.name}»` : ""}</div></div>
    <div class="chips" id="vnSlots">${VN_SLOTS.map(s => `<button class="chip ${s.id === slot.id ? "on" : ""}" data-act="vnSlot" data-s="${s.id}">${s.icon} ${s.name}${s.id === nowSlot.id ? " · сейчас" : ""}</button>`).join("")}</div>
    <div class="row" style="margin-bottom:10px"><span class="muted small">В зале:</span><div class="seg grow" style="margin:0">${Object.entries(VN_CROWD).map(([k, v]) =>
      `<button class="${k === VB.crowd ? "on" : ""}" data-act="vnCrowd" data-c="${k}">${v.label}</button>`).join("")}</div></div>
    ${list.length ? `<div class="card" style="padding:0"><div class="list" style="margin:0">${list.map((r, i) => `<div class="item">
      <div class="item tap grow vn-pick" style="padding:0;border:0" data-act="vnOpen" data-id="${r.id}"><span class="muted small" style="width:16px;text-align:center">${i + 1}</span>${vnCover(r)}
        <div class="grow"><div class="t ell">${h(r.album)}</div><div class="s ell">${h(r.artist)}</div>
        <div class="s"><span class="tag" style="color:${vnCol(r.shelfNo)}">${h(vnShort(r))}</span> ${h(r.bpm || "—")}</div></div></div>
      <button class="btn sm ghost vn-play" data-act="vnPlay" data-k="${h(vnKey(r))}" aria-label="Отметить: ставлю">▶</button></div>`).join("")}</div></div>`
      : `<div class="card">${empty("🎶", "Под это время ничего не подобралось. Попробуй другую загруженность.")}</div>`}
    <div class="muted small" style="text-align:center;margin-top:10px">${playedCount
      ? `Уже играли за смену: ${playedCount}, они скрыты из подсказок. <span class="link" data-act="vnReset">Сбросить</span>`
      : "Нажми ▶, когда ставишь пластинку: до конца смены она пропадёт из подсказок."}</div>`;
  vnWire(box);
  const sel = $("#vnSlots .on"); if (sel) sel.scrollIntoView({ inline: "center", block: "nearest" });
}
ACT.vnSlot = ds => { VB.slot = ds.s; VB.manual = ds.s !== vnCurrentSlot().id; vnBarDraw(); };
ACT.vnCrowd = ds => { VB.crowd = ds.c; LS.set("vcrowd", VB.crowd); vnBarDraw(); };
ACT.vnReset = () => { LS.set("vplayed", {}); vnBarDraw(); };
ACT.vnPlay = ds => {
  const m = vnPlayed();
  m[ds.k] = Date.now();
  LS.set("vplayed", m);
  haptic("medium");
  const r = V.byKey.get(ds.k);
  toast(r ? `Играет: ${r.artist} — ${r.album}` : "Отмечено");
  vnBarDraw();
};
/** Пока открыт раздел «Бар», подсказки пересчитываются раз в минуту (время смены идёт). */
function vnBarTimer() {
  if (V.timer) return;
  V.timer = setInterval(() => { if (onVinyl() && V.sec === "bar" && !VB.manual && !document.hidden) vnBarDraw(); }, 60000);
}

// ---------- вход с компьютера (в браузере) ----------
/**
 * Без Telegram подписи нет — человек входит через бота: сайт берёт код входа (web_login_start), показывает число
 * и ссылку на бота; в боте человек нажимает это же число; сайт опрашивает web_login_poll и получает ключ входа.
 * Ключ лежит в этом браузере (WEB_KEY) 30 дней; выйти — «Ещё» → «Компьютер».
 */
function webForget() { WEBS = null; try { localStorage.removeItem(WEB_KEY); } catch (e) {} LS.clear(); }  // выход: и кэш экранов этого человека
function webDevice() {
  const ua = navigator.userAgent;
  const b = /YaBrowser/.test(ua) ? "Яндекс Браузер" : /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox"
    : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "браузер";
  const os = /Windows/.test(ua) ? "Windows" : /iPhone|iPad/.test(ua) ? "iPhone" : /Mac OS X/.test(ua) ? "macOS" : /Android/.test(ua) ? "Android" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${b} · ${os}` : b;
}
function renderLogin(note) {
  S.webOut = true;
  clearInterval(S.webPoll);
  $("#tabs").style.display = "none";
  const name = cfg().bar_name;
  setHead(name || "Бар", "приложение в браузере");
  document.title = name || "Бар";
  view.innerHTML = `<div class="card weblogin">
      <div class="wl-ic">💻</div><h3>Вход в приложение</h3>
      ${note ? `<div class="muted small" style="margin-bottom:8px">${h(note)}</div>` : ""}
      ${!SRV && !(window.BAR_CONFIG || {}).API_URL ? `<p class="muted">Приложение не знает, какой это бар. Откройте ссылку своего бара (из письма-приглашения или от бота) и, если нужно, добавьте её на главный экран заново.</p>` : `
      <p class="muted">Вход — через бота бара в Telegram или по почте. Права везде одни и те же.</p>
      <button class="btn" data-act="webStart">Войти через Telegram</button>`}
      <div id="wlMail">${SRV ? MAIL_BTN : ""}</div></div>`;
  if (!SRV && (window.BAR_CONFIG || {}).API_URL) loginMailBtn();
}
const MAIL_BTN = '<button class="btn ghost" data-act="mailLogin" style="margin-top:8px">Войти по почте</button>';
/** Кнопка «Войти по почте» на странице Bus: у Bus вход по почте включается на сервере (login_info — открытое действие, без входа). */
async function loginMailBtn() {
  if (S.loginInfo === undefined) {
    try { S.loginInfo = !!(await api("login_info")).login; } catch (e) { S.loginInfo = false; }  // старый сервер или нет связи — без кнопки
  }
  const b = $("#wlMail");
  if (b && S.loginInfo && S.webOut) b.innerHTML = MAIL_BTN;
}
// ---------- вход по почте (привязанной к Telegram-аккаунту) ----------
const PASS_HINT_KEY = "bar:passhint";
const MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;
/** Кнопка «ещё раз через N с»: тикает раз в секунду, пока кнопка на экране. */
function mailResendTimer(btnSel, sec) {
  clearInterval(S.mailTimer);
  let left = sec;
  const tick = () => {
    const b = $(btnSel);
    if (!b) { clearInterval(S.mailTimer); return; }
    b.disabled = left > 0;
    b.textContent = left > 0 ? `Отправить ещё раз через ${left} с` : "Отправить код ещё раз";
    left--;
  };
  tick(); S.mailTimer = setInterval(tick, 1000);
}
/** Вход по почте: сначала почта + пароль; «нет пароля или забыли» — код на почту (mailCodeForm). */
ACT.mailLogin = () => {
  clearInterval(S.webPoll); clearInterval(S.mailTimer);
  view.innerHTML = `<div class="card weblogin">
      <div class="wl-ic">✉️</div><h3>Вход по почте</h3>
      <p class="muted">Почта, привязанная к вашему профилю (в приложении или владельцем), и пароль. Права те же, что в Telegram.</p>
      <input class="f" id="plEmail" type="email" inputmode="email" autocomplete="username" autocapitalize="off" placeholder="name@example.com" maxlength="120" value="${h(S.mailEmail || "")}">
      <div style="margin-top:8px">${pwField("plPass", "current-password", "Пароль")}</div>
      <button class="btn" data-act="passLoginGo" style="margin-top:10px">Войти</button>
      <button class="btn link" data-act="mailCodeForm" style="margin-top:6px">Нет пароля или забыли? Получить код на почту</button>
      <button class="btn ghost" data-act="webCancel">Назад</button></div>`;
  const go = e => { if (e.key === "Enter") ACT.passLoginGo({}, $("[data-act=passLoginGo]")); };
  $("#plEmail").addEventListener("keydown", e => { if (e.key === "Enter") $("#plPass").focus(); });
  $("#plPass").addEventListener("keydown", go);
  (S.mailEmail ? $("#plPass") : $("#plEmail")).focus();
};
ACT.passLoginGo = async (ds, el) => {
  const email = $("#plEmail").value.trim().toLowerCase(), password = $("#plPass").value;
  if (!MAIL_RE.test(email)) { toast("Проверьте адрес почты"); return; }
  if (!password) { toast("Введите пароль"); return; }
  if (el.disabled) return;
  el.disabled = true; el.textContent = "Проверяю…";
  S.mailEmail = email;
  try {
    const r = await api("pass_login", { email, password, device: webDevice() });
    try { localStorage.setItem(WEB_KEY, JSON.stringify({ session: r.session, uid: r.uid })); } catch (e) {}
    el.textContent = "Открываю…";
    location.reload();
  } catch (e) { toast(e.message); el.disabled = false; el.textContent = "Войти"; $("#plPass").select(); }
};
ACT.mailCodeForm = () => {
  clearInterval(S.webPoll);
  const keep = ($("#plEmail") && $("#plEmail").value.trim().toLowerCase()) || S.mailEmail || "";
  view.innerHTML = `<div class="card weblogin">
      <div class="wl-ic">✉️</div><h3>Вход по коду из письма</h3>
      <p class="muted">Введите почту, которую вы привязали в профиле (или которую указал владелец). Мы пришлём на неё код. Права те же, что в Telegram.</p>
      <input class="f" id="mlEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="off" placeholder="name@example.com" maxlength="120" value="${h(keep)}">
      <button class="btn" data-act="mailLoginSend" style="margin-top:10px">Получить код</button>
      <button class="btn ghost" data-act="mailLogin">Войти по паролю</button></div>`;
  $("#mlEmail").addEventListener("keydown", e => { if (e.key === "Enter") ACT.mailLoginSend({}, e.target.closest(".card").querySelector("[data-act=mailLoginSend]")); });
  $("#mlEmail").focus();
};
ACT.mailLoginSend = async (ds, el) => {
  const email = (S.mailEmail && ds.again ? S.mailEmail : $("#mlEmail").value).trim().toLowerCase();
  if (!MAIL_RE.test(email)) { toast("Проверьте адрес почты"); return; }
  el.disabled = true;
  try { await api("email_login_start", { email, device: webDevice() }); }
  catch (e) { toast(e.message); el.disabled = false; return; }
  S.mailEmail = email;
  view.innerHTML = `<div class="card weblogin">
      <div class="wl-ic">✉️</div><h3>Введите код</h3>
      <p class="muted">Если почта <b>${h(email)}</b> привязана к сотруднику, на неё отправлен код. Он действует 10 минут. Проверьте и папку «Спам».</p>
      <input class="f wl-code num" id="mlCode" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" maxlength="6" placeholder="······" style="text-align:center;font-size:28px;letter-spacing:.3em">
      <button class="btn" data-act="mailLoginGo" style="margin-top:10px">Войти</button>
      <button class="btn ghost" id="mlResend" data-act="mailLoginSend" data-again="1" disabled>Отправить код ещё раз</button>
      <button class="btn ghost" data-act="mailCodeForm">Другая почта</button></div>`;
  mailResendTimer("#mlResend", 60);
  const inp = $("#mlCode");
  inp.addEventListener("input", () => { inp.value = inp.value.replace(/\D/g, "").slice(0, 6); if (inp.value.length === 6) ACT.mailLoginGo({}, $("[data-act=mailLoginGo]")); });
  inp.addEventListener("keydown", e => { if (e.key === "Enter") ACT.mailLoginGo({}, $("[data-act=mailLoginGo]")); });
  inp.focus();
};
ACT.mailLoginGo = async (ds, el) => {
  const code = $("#mlCode").value.replace(/\D/g, "");
  if (code.length !== 6) { toast("Код — 6 цифр"); return; }
  if (el.disabled) return;
  el.disabled = true;
  try {
    const r = await api("email_login_confirm", { email: S.mailEmail, code, device: webDevice() });
    try { localStorage.setItem(WEB_KEY, JSON.stringify({ session: r.session, uid: r.uid })); sessionStorage.setItem(PASS_HINT_KEY, "1"); } catch (e) {}
    clearInterval(S.mailTimer);
    el.textContent = "Открываю…";
    location.reload();
  } catch (e) { toast(e.message); el.disabled = false; $("#mlCode").select(); }
};
ACT.webStart = async (ds, el) => {
  el.disabled = true; el.textContent = "Готовлю вход…";
  let st;
  try { st = await api("web_login_start", { device: webDevice() }); }
  catch (e) { el.disabled = false; el.textContent = "Войти через Telegram"; toast(e.message); return; }
  if (!st.bot) { toast("Сервер не знает имя бота — попробуйте позже"); el.disabled = false; el.textContent = "Войти через Telegram"; return; }
  const link = `https://t.me/${encodeURIComponent(st.bot)}?start=web_${st.code}`;
  view.innerHTML = `<div class="card weblogin">
      <div class="muted small">Число на экране</div><div class="wl-pin num">${h(st.pin)}</div>
      <ol class="wl-steps">
        <li><a class="btn" href="${h(link)}" target="_blank" rel="noopener">Открыть бота @${h(st.bot)}</a></li>
        <li>В боте нажмите число <b>${h(st.pin)}</b>. Или просто отправьте боту <b>${h(st.pin)}</b> сообщением — так можно и с телефона.</li>
        <li>Эта страница откроет приложение сама.</li>
      </ol>
      <div class="muted small" id="wlState">Жду подтверждения в боте…</div>
      <div class="muted small" style="margin-top:10px">Число действует 10 минут.</div>
      <button class="btn ghost" data-act="webCancel">Отмена</button></div>`;
  const until = Date.now() + (st.ttl || 600) * 1000;
  clearInterval(S.webPoll);
  S.webPoll = setInterval(async () => {
    if (Date.now() > until) { clearInterval(S.webPoll); renderLogin("Время на подтверждение вышло — начните заново."); return; }
    let r;
    try { r = await api("web_login_poll", { code: st.code }); } catch (e) { return; }  // нет связи — спросим ещё раз
    if (r.status === "wait") return;
    clearInterval(S.webPoll);
    if (r.status === "ok") {
      try { localStorage.setItem(WEB_KEY, JSON.stringify({ session: r.session, uid: r.uid })); } catch (e) {}
      $("#wlState").textContent = "Вход подтверждён, открываю…";
      location.reload();
    } else renderLogin(r.status === "denied" ? "Вход отклонён в боте." : "Вход устарел — начните заново.");
  }, 2500);
};
ACT.webCancel = () => renderLogin();

// ---------- приглашение по почте: регистрация без Telegram ----------
const INV_CODE = (() => { const c = new URLSearchParams(location.search).get("inv") || ""; return /^\w{16,64}$/.test(c) ? c : ""; })();
const homeUrl = () => location.pathname + SRV_Q;
async function renderInvitePage() {
  S.webOut = true;
  $("#tabs").style.display = "none";
  setHead("Приглашение", "");
  view.innerHTML = `<div class="card weblogin"><div class="loader"></div></div>`;
  let d;
  try { d = await api("notg_invite_info", { code: INV_CODE }); }
  catch (e) {
    view.innerHTML = `<div class="card weblogin"><div class="wl-ic">😕</div><h3>Приглашение не подошло</h3><p class="muted">${h(e.message)}</p>
      <a class="btn ghost" href="${h(homeUrl())}">Войти в приложение</a></div>`;
    return;
  }
  S.inv = d; document.title = d.bar;
  setHead(d.bar, "приглашение");
  view.innerHTML = `<div class="card weblogin"><div class="wl-ic">👋</div><h3>Приглашение в ${h(d.bar)} · ${h(d.role)}</h3>
    <label class="l" style="text-align:left">Ваше имя</label><input class="f" id="rgName" maxlength="80" autocomplete="name" value="${h(d.name)}">
    <label class="l" style="text-align:left">Почта</label><input class="f" id="rgEmail" readonly disabled value="${h(d.email)}">
    <button class="btn" data-act="rgSend" style="margin-top:12px">Получить код</button>
    <div class="muted small" style="margin-top:8px">Код придёт на эту почту. Telegram не нужен.</div></div>`;
}
ACT.rgSend = async (ds, el) => {
  const nameEl = $("#rgName");
  if (nameEl) { S.rgName = nameEl.value.replace(/\s+/g, " ").trim(); if (!S.rgName) { toast("Впишите имя"); return; } }
  if (el.disabled) return;
  el.disabled = true;
  try { await api("notg_register_start", { code: INV_CODE }); }
  catch (e) { toast(e.message); el.disabled = false; return; }
  const d = S.inv;
  view.innerHTML = `<div class="card weblogin"><div class="wl-ic">✉️</div><h3>Код и пароль</h3>
    <p class="muted">Код отправлен на <b>${h(d.email)}</b>, действует 10 минут. Проверьте и папку «Спам».</p>
    <input class="f wl-code num" id="rgCode" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" maxlength="6" placeholder="······" style="text-align:center;font-size:28px;letter-spacing:.3em">
    <div style="margin-top:10px">${pwField("rgPw", "new-password", "Придумайте пароль (от 4 символов)")}</div>
    <div style="margin-top:8px">${pwField("rgPw2", "new-password", "Пароль ещё раз")}</div>
    <button class="btn" data-act="rgGo" style="margin-top:12px">Создать вход</button>
    <button class="btn ghost" id="rgResend" data-act="rgSend" disabled>Отправить код ещё раз</button></div>`;
  mailResendTimer("#rgResend", 60);
  $("#rgPw2").addEventListener("keydown", e => { if (e.key === "Enter") ACT.rgGo({}, $("[data-act=rgGo]")); });
  $("#rgCode").focus();
};
ACT.rgGo = async (ds, el) => {
  const code = $("#rgCode").value.replace(/\D/g, ""), a = $("#rgPw").value, b = $("#rgPw2").value;
  if (code.length !== 6) { toast("Код — 6 цифр"); return; }
  if (a.length < 4) { toast("Пароль короче 4 символов"); return; }
  if (a !== b) { toast("Пароли не совпадают"); return; }
  if (el.disabled) return;
  el.disabled = true; el.textContent = "Создаю…";
  try {
    const r = await api("notg_register_confirm", { code: INV_CODE, mail_code: code, password: a, name: S.rgName || "", device: webDevice() });
    try { localStorage.setItem(WEB_KEY, JSON.stringify({ session: r.session, uid: r.uid })); } catch (e) {}
    clearInterval(S.mailTimer);
    el.textContent = "Открываю…";
    location.replace(homeUrl());
  } catch (e) { toast(e.message); el.disabled = false; el.textContent = "Создать вход"; }
};

/** «Ещё» → «Компьютер»: как открыть в браузере, где уже вошли, выйти. */
async function renderWeb() {
  setHead("Компьютер", "приложение в браузере");
  const url = location.origin + location.pathname + SRV_Q;
  view.innerHTML = `${WEB ? `<div class="card"><div class="t">✅ Вы вошли на этом компьютере</div>
      <button class="btn ghost" data-act="webOut">Выйти на этом компьютере</button></div>` : ""}
    <div class="card"><h2>Как открыть на компьютере</h2>
      <div class="small">Откройте этот адрес в браузере и нажмите «Войти через Telegram» — подтвердите вход в боте. Ещё ссылку присылает команда <code>/web</code> в боте.</div>
      <div class="row" style="margin-top:8px"><input class="f" readonly value="${h(url)}" id="webUrl"><button class="btn sm" data-act="webCopy">Копировать</button></div></div>
    <div class="card"><h2>Где вы вошли</h2><div id="webList"><div class="loader"></div></div></div>`;
  try {
    const r = await api("web_sessions");
    $("#webList").innerHTML = r.list.length ? `<div class="list">${r.list.map(x => `<div class="item"><div class="grow"><div class="t">💻 ${h(x.device)}</div><div class="s">с ${h(human(x.since))}</div></div></div>`).join("")}</div>
      <button class="btn danger" data-act="webOutAll">Выйти на всех компьютерах</button>` : '<div class="muted small">Пока нигде.</div>';
  } catch (e) { if ($("#webList")) $("#webList").innerHTML = `<div class="muted small">${h(e.message)}</div>`; }
}
ACT.webCopy = () => { const i = $("#webUrl"); i.select(); try { navigator.clipboard.writeText(i.value); } catch (e) { document.execCommand("copy"); } toast("Скопировано"); };
ACT.webOut = async () => {
  try { await api("web_logout"); } catch (e) {}
  webForget(); location.reload();
};
ACT.webOutAll = async (ds, el) => {
  if (!confirm("Выйти на всех компьютерах? Войти снова можно через бота.")) return;
  el.disabled = true;
  try { const r = await api("web_logout_all"); toast(`Закрыто входов: ${r.closed}`); } catch (e) { toast(e.message); el.disabled = false; return; }
  if (WEB) { webForget(); location.reload(); } else renderWeb();
};

// ---------- старт ----------
// ---------- Новый вид (бета-раздел newlook) ----------
// Нейтральные цвета, шрифт Onest, линейные иконки во вкладках, нижнее меню «жидкое стекло». Дизайн — прототип «Барной книги».
// Акцент в светлой теме приглушённый (яркий оранжевый на белом режет глаз), в тёмной — яркий.
const NL_IC = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  schedule: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  menu: '<path d="M7 3v8a2 2 0 0 0 4 0V3M9 13v8M17 21V3c-2.2 1.2-3.5 4-3.5 7.5V13H17"/>',
  vinyl: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 5.5a6.5 6.5 0 0 1 6.5 6.5"/>',
  more: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  admin: '<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
  bar: '<path d="M7 3h10l-1.5 7a3.5 3.5 0 0 1-7 0zM12 13.5V21M8.5 21h7"/>',
};
const nlIc = k => `<svg class="nl-ic" viewBox="0 0 24 24" aria-hidden="true">${NL_IC[k] || NL_IC.more}</svg>`;
const newLook = () => !!S.me && modOn("newlook");
/** Цвета заведения на выбор (как в прототипе); пусто в настройках — оранжевый. */
const NL_ACCS = [["#2468c4", "Синий, как раньше"], ["#a8234a", "Вино"], ["#17806a", "Бутылочное стекло"], ["#4c5bd4", "Индиго"], ["#e8b130", "Шампанское"], ["#3a3a40", "Графит"]];
let NL_TONE = "calm";  // «Спокойный» / «Яркий» — свой у каждого, хранится на этом телефоне
try { NL_TONE = localStorage.getItem("bar:tone") || "calm"; } catch (e) {}
const nlRgb = hex => hex.replace("#", "").match(/../g).map(x => parseInt(x, 16) / 255);
function nlLum(hex) { const c = nlRgb(hex).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
/** Приглушить цвет: ограничить насыщенность и яркость (светлая тема) или поднять яркость (тёмная). */
function nlCalm(hex, dark) {
  let [r, g, b] = nlRgb(hex);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let hh = 0, l = (mx + mn) / 2, sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  if (d) hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  sat = Math.min(sat, dark ? .62 : .55); l = dark ? Math.min(Math.max(l, .55), .66) : Math.min(Math.max(l, .36), .5);
  const C = (1 - Math.abs(2 * l - 1)) * sat, X = C * (1 - Math.abs((hh % 2 + 2) % 2 - 1)), m = l - C / 2;
  const [a, bb, c] = hh < 1 ? [C, X, 0] : hh < 2 ? [X, C, 0] : hh < 3 ? [0, C, X] : hh < 4 ? [0, X, C] : hh < 5 ? [X, 0, C] : [C, 0, X];
  return "#" + [a, bb, c].map(v => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join("");
}
/** Акцент на экране: в светлой теме «спокойный» приглушает, в тёмной слишком тёмный цвет поднимаем, чтобы был виден. */
function nlAccent(base, dark) {
  const hex = /^#[0-9a-f]{6}$/i.test(base || "") ? base.toLowerCase() : "#2468c4";
  if (hex === "#2468c4") return dark ? "#4c8dff" : hex;  // прежний синий приложения — как есть, без приглушения
  return dark ? (nlLum(hex) < .12 ? nlCalm(hex, true) : hex) : NL_TONE === "bright" ? hex : nlCalm(hex, false);
}
function nlPaint(base) {
  const r = document.documentElement, dark = r.dataset.scheme === "dark", acc = nlAccent(base, dark);
  const ink = nlLum(acc) > .35 ? "#1a0d08" : "#ffffff";
  r.style.setProperty("--accent", acc); r.style.setProperty("--accent-text", ink);
  r.style.setProperty("--link", `color-mix(in srgb, ${acc} ${dark ? 88 : 82}%, var(--text))`);
}
function nlApply() {
  const r = document.documentElement;
  if (!newLook()) { delete r.dataset.look; delete r.dataset.scheme; delete r.dataset.tone; ["--accent", "--accent-text", "--link"].forEach(k => r.style.removeProperty(k)); return; }
  const dark = r.dataset.theme ? r.dataset.theme === "dark" : tg ? tg.colorScheme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  r.dataset.look = "new"; r.dataset.scheme = dark ? "dark" : "light"; r.dataset.tone = NL_TONE;
  nlPaint(cfg().accent);
  if (!$("#nlFont")) document.head.insertAdjacentHTML("beforeend", '<link id="nlFont" rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700&display=swap">');
  try { if (tg) { const bg = dark ? "#0f0f12" : "#f2f2f4"; if (tg.setHeaderColor) tg.setHeaderColor(bg); if (tg.setBackgroundColor) tg.setBackgroundColor(bg); if (tg.setBottomBarColor) tg.setBottomBarColor(dark ? "#1b1b20" : "#ffffff"); } }
  catch (e) { /* старый Telegram */ }
}
if (tg && tg.onEvent) tg.onEvent("themeChanged", () => { if (newLook() && !document.documentElement.dataset.theme) nlApply(); });
/** Линза под выбранной вкладкой (только в новом виде). */
function nlLens(tab) {
  const tb = $("#tabs"), lens = tb && tb.querySelector(".nl-lens"); if (!lens) return;
  const bs = [...tb.querySelectorAll("button[data-tab]")], i = Math.max(0, bs.findIndex(b => b.dataset.tab === tab));
  if (String(i) === lens.style.getPropertyValue("--i")) return;
  lens.style.setProperty("--i", i); lens.classList.remove("jelly"); void lens.offsetWidth; lens.classList.add("jelly");
}
/** Новый вид: линзу меню можно вести пальцем — она едет за ним, под пальцем подсвечивается вкладка, отпустил — открылась. */
(function nlLensDrag() {
  const tb = $("#tabs"); let d = null;
  const btns = () => [...tb.querySelectorAll("button[data-tab]")];
  const at = x => { const bs = btns(); let k = 0; bs.forEach((b, j) => { const r = b.getBoundingClientRect(); if (x >= r.left) k = j; }); return k; };
  tb.addEventListener("pointerdown", e => {
    const lens = tb.querySelector(".nl-lens");
    if (!lens || !newLook() || WEB || e.button > 0) return;
    d = { x0: e.clientX, id: e.pointerId, lens, on: false, k: -1 };
  });
  tb.addEventListener("pointermove", e => {
    if (!d || e.pointerId !== d.id) return;
    if (!d.on) {
      if (Math.abs(e.clientX - d.x0) < 8) return;
      d.on = true; try { tb.setPointerCapture(d.id); } catch (_) {}
      d.lens.classList.remove("jelly"); d.lens.classList.add("drag");
      if (tg && tg.disableVerticalSwipes) tg.disableVerticalSwipes();
    }
    const tr = tb.getBoundingClientRect(), w = d.lens.offsetWidth;
    const left = Math.max(6, Math.min(tr.width - 6 - w, e.clientX - tr.left - w / 2));
    d.lens.style.left = left + "px";
    const k = at(e.clientX);
    if (k !== d.k) { d.k = k; btns().forEach((b, j) => b.classList.toggle("nl-hov", j === k)); haptic(); }
  });
  const end = e => {
    if (!d || e.pointerId !== d.id) return;
    const was = d; d = null;
    if (!was.on) return;
    if (tg && tg.enableVerticalSwipes) tg.enableVerticalSwipes();
    btns().forEach(b => b.classList.remove("nl-hov"));
    was.lens.classList.remove("drag"); was.lens.style.left = "";
    tb.dataset.dragged = "1"; setTimeout(() => delete tb.dataset.dragged, 50);
    const b = btns()[was.k];
    if (e.type === "pointercancel" || !b) { nlLens(S.tab); return; }
    was.lens.style.setProperty("--i", was.k);
    go(b.dataset.tab);
  };
  tb.addEventListener("pointerup", end); tb.addEventListener("pointercancel", end);
})();
/** Плитки в новом виде: линейная иконка вместо эмодзи (как в прототипе). Нет пары — эмодзи остаётся. */
const NL_TILE = {
  shield: '<path d="M12 3 4.5 6v5.5c0 4.5 3.2 8.3 7.5 9.5 4.3-1.2 7.5-5 7.5-9.5V6z"/>',
  wheat: '<path d="M12 21V9M12 13c-3 0-5-2-5-5 3 0 5 2 5 5zM12 13c3 0 5-2 5-5-3 0-5 2-5 5zM12 9c-2.2 0-3.5-1.6-3.5-4 2.2 0 3.5 1.6 3.5 4zM12 9c2.2 0 3.5-1.6 3.5-4-2.2 0-3.5 1.6-3.5 4z"/>',
  glass: '<path d="M6 3h12l-1.2 7.5a4.9 4.9 0 0 1-9.6 0zM12 15.5V21M8 21h8M6.6 7h10.8"/>',
  alert: '<path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4M12 17h.01"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  inbox: '<path d="M3 13h5l1.5 3h5l1.5-3h5"/><path d="M5.5 5h13L21 13v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6z"/>',
  menu: '<path d="M7 3v8a2 2 0 0 0 4 0V3M9 13v8M17 21V3c-2.2 1.2-3.5 4-3.5 7.5V13H17"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  card: '<rect x="5" y="3.5" width="14" height="17.5" rx="2"/><path d="M9 8.5h6M9 12.5h6M9 16.5h3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  cap: '<path d="M12 4 2 9l10 5 10-5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>',
  flask: '<path d="M9 3h6M10 3v6l-5.4 9.4A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.4-2.6L14 9V3M7.5 15h9"/>',
  wallet: '<path d="M19 7V5.5A1.5 1.5 0 0 0 17.5 4H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6"/><circle cx="16.5" cy="14" r="1.2"/>',
  jar: '<path d="M8 3h8M7.5 6h9M8 6c-2 1.5-3 3.5-3 6v6a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-6c0-2.5-1-4.5-3-6"/><path d="M9.5 13.5c1.5-1 3.5-1 5 0"/>',
  cocktail: '<path d="M4 4h16l-8 9zM12 13v8M8 21h8M15 4l3-2"/>',
  chat: '<path d="M21 3 3 10.5l6.5 2.5L12 20z"/><path d="m9.5 13 5-4.5"/>',
  laptop: '<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>',
  chef: '<path d="M7 14v6h10v-6M7 14a4 4 0 1 1 1.5-7.7 4 4 0 0 1 7 0A4 4 0 1 1 17 14z"/><path d="M7 17h10"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
  tumbler: '<path d="M5 5h14l-1.5 14a2 2 0 0 1-2 1.8h-7a2 2 0 0 1-2-1.8z"/><path d="M5.6 11h12.8"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  cart: '<circle cx="9" cy="20" r="1.3"/><circle cx="18" cy="20" r="1.3"/><path d="M2.5 3.5h2.7l2.4 12h11.6l2-8.5H6.2"/>',
  doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  receipt: '<path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M15 8l2 2"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  pencil: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 5.6A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.8M6.4 6.9C3.9 8.6 2.5 12 2.5 12s3.5 6.5 9.5 6.5a9 9 0 0 0 4.3-1.1M9.9 9.9a2.8 2.8 0 0 0 4.2 4.2"/>',
  cup: '<path d="M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 2.5v2.5M11 2.5v2.5M14 2.5v2.5"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4"/>',
  belloff: '<path d="M3 3l18 18M8.5 5.3A6 6 0 0 1 18 11v4M6 11v5l-1.5 2H17M10 21h4"/>',
  palette: '<path d="M12 3a9 9 0 0 0 0 18c1.2 0 1.8-.8 1.8-1.8 0-1.3-1-1.6-1-2.7 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.4 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  chart: '<path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  hand: '<path d="M7 11V6.5a1.5 1.5 0 0 1 3 0V11M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V12M16 9.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5.2-3L4.5 14a1.5 1.5 0 0 1 2.5-1.6L7 12.5"/>',
  wine: '<path d="M8 3h8v5a4 4 0 0 1-8 0zM12 12v8M8.5 20h7M8 6.5h8"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
};
const NL_EMO = { "🔐": "shield", "🥜": "wheat", "🍻": "glass", "🚧": "alert", "🧭": "compass", "🎪": "star", "📥": "inbox", "🍽": "menu", "🍽️": "menu",
  "🗓": "calendar", "🗓️": "calendar", "📅": "calendar", "👥": "users", "📦": "box", "📋": "card", "🕒": "clock", "🙋": "user", "🎓": "cap", "🧪": "flask",
  "💵": "wallet", "💰": "wallet", "🫙": "jar", "🍸": "cocktail", "💻": "laptop", "🧑‍🍳": "chef", "🚫": "ban", "🥃": "tumbler", "🛠": "sliders", "🛠️": "sliders", "⚙️": "gear", "⚙": "gear",
  "✓": "check", "✅": "check", "✔": "check", "✕": "x", "❌": "x", "✉️": "mail", "✉": "mail", "😕": "info", "🤷": "info", "🔍": "search", "🔎": "search",
  "🛒": "cart", "📄": "doc", "📒": "card", "🧾": "receipt", "🔑": "key", "🌙": "moon", "☀️": "sun", "☀": "sun", "🌴": "sun", "✎": "pencil", "✏️": "pencil",
  "🔒": "lock", "👁": "eye", "👁️": "eye", "🙈": "eyeoff", "☕": "cup", "🔔": "bell", "🔕": "belloff", "🎨": "palette", "🔄": "refresh", "🔁": "refresh",
  "📍": "pin", "📊": "chart", "🎶": "music", "🎵": "music", "📻": "music", "📱": "phone", "🏠": "home", "👆": "hand", "🍷": "wine", "🍹": "cocktail",
  "⚠️": "alert", "⚠": "alert", "🤝": "users", "⏱": "clock", "⏱️": "clock" };
/** Эмодзи в начале строки списка, кнопки, заголовка и в пустом экране → иконка того же размера, что текст. */
const NL_INLINE = ".empty .e, .nl-msec-h h2, .item .t, .item .s, .btn, .card h2, .card h3, .mgroup, .tag, .chip, .s.link, .muted, .small";
const NL_LEAD = /^\s*([\u2190-\u2BFF\u2300-\u23FF\u2700-\u27BF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDC00-\uDFFF])(\uFE0F|\u200D(\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDC00-\uDFFF]))*\s?/;
function nlInline(root) {
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), hits = [];
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const p = n.parentElement;
    if (!p || p.closest("textarea, select, option, .nl-keep, [contenteditable]") || !p.closest(NL_INLINE)) continue;
    if (n.previousSibling) continue;  // только самое начало элемента: эмодзи посреди фразы не трогаем
    const m = n.nodeValue.match(NL_LEAD);
    if (m && NL_EMO[m[0].trim()]) hits.push([n, m]);
  }
  hits.forEach(([n, m]) => {
    const k = NL_EMO[m[0].trim()], big = n.parentElement.matches(".empty .e");
    const svg = document.createElement("span");
    svg.className = big ? "nl-big" : "nl-in";
    svg.innerHTML = `<svg class="nl-ic" viewBox="0 0 24 24" aria-hidden="true">${NL_TILE[k]}</svg>`;
    n.parentNode.insertBefore(svg, n);
    n.nodeValue = n.nodeValue.slice(m[0].length);
  });
}
function nlTiles(root) {
  if (!document.documentElement.dataset.look) return;
  root.querySelectorAll(".mtile-ic, .ticon, .qa-ic").forEach(el => {
    if (el.firstElementChild) return;
    const k = NL_EMO[el.textContent.trim()];
    if (k) { el.innerHTML = `<svg class="nl-ic" viewBox="0 0 24 24" aria-hidden="true">${NL_TILE[k]}</svg>`; el.classList.add("nl-sq"); }
  });
}
new MutationObserver(() => { if (!document.documentElement.dataset.look) return; nlTiles(view); nlInline(view); }).observe(view, { childList: true, subtree: true, characterData: true });
const TABS = {
  home: ["🏠", "Главная"], schedule: ["📅", "График"], menu: ["🍽", "Меню"], vinyl: ["🎵", "Винил"], more: ["☰", "Ещё"], admin: ["🔐", "Админ"], bar: ["🍻", "Грязнульки"],
};
/** Посетитель — гостевой вход без одобрения владельца (только меню и винил); ВИП-гость — одобренный гость. */
const isVisitor = () => !!(S.me && S.me.is_visitor);
const isVip = () => !!(S.me && S.me.is_guest && !S.me.is_visitor);  // is_guest без флагов — кэш от старой версии, это ВИП
/** Что владелец оставил гостю (S.me.guest_perms). Нет поля — кэш от старой версии: как раньше (всё, кроме «Грязнулек» посетителю). */
const guestOn = k => { const g = S.me && S.me.guest_perms; return g ? g[k] !== false && (k !== "g_bar" || !isVisitor()) : k !== "g_bar" || !isVisitor(); };
/** Какие части меню открыты гостю: { bar, kitchen }. */
const guestMenuParts = () => ({ bar: guestOn("g_menu_bar"), kitchen: guestOn("g_menu_kitchen") });
const TAB_MOD = { schedule: "schedule", menu: "menu", vinyl: "vinyl", bar: "checkin" };
const tabsOn = list => list.filter(t => !TAB_MOD[t] || mod(TAB_MOD[t]));
/** Вкладки гостя по правам, которые дал владелец: бар — «Грязнульки», меню — если открыта хоть одна часть, винил. */
function guestTabs(list) {
  const mp = guestMenuParts();
  return list.filter(t => t === "bar" ? guestOn("g_bar") : t === "menu" ? mp.bar || mp.kitchen : t === "vinyl" ? guestOn("g_vinyl") : true);
}
function setTabs(list) {
  nlApply();
  const nl = newLook();
  const bn = cfg().bar_name || "Бар";
  const brand = !WEB ? "" : nl ? `<div class="brand nl-brand"><span class="nl-bsq">${h(([...bn.replace(/[^\p{L}\p{N}]/gu, "")][0] || "Б").toUpperCase())}</span><b>${h(bn)}</b></div>` : `<div class="brand">${h(bn)}</div>`;
  const meBox = WEB && nl && S.me ? `<div class="nl-meb"><span class="nl-av">${h(initialsOf(S.me.name || S.me.tg_name || ""))}</span><span><b>${h(S.me.name || S.me.tg_name || "")}</b><small>${h(S.me.is_owner ? "владелец" : S.me.role || "")}</small></span></div>` : "";
  $("#tabs").innerHTML = brand + (nl ? `<span class="nl-lens" style="--n:${list.length};--i:0" aria-hidden="true"></span>` : "")
    + list.map(t => `<button data-tab="${t}"><span class="ic">${nl ? nlIc(t) : TABS[t][0]}</span><span>${h(t === "bar" ? cfg().checkin_title : TABS[t][1])}</span></button>`).join("") + meBox;
  $("#tabs").style.display = "";
}
function startUI() {
  // кнопка в сообщении бота открывает приложение с ?tab=bar (уведомления BusBro), QR винила — со startapp=vinyl
  const start = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || new URLSearchParams(location.search).get("tab") || "";
  S.menuMode = "bar";
  document.title = cfg().bar_name;
  const guestStart = list => {  // выключенная вкладка из ссылки → первая доступная
    if (!list.length) { $("#tabs").style.display = "none"; setHead(cfg().bar_name); view.innerHTML = empty("🔒", "Разделы выключены в настройках заведения"); return; }
    go(list.includes(start) ? start : list[0]);
  };
  if (isVisitor()) {  // посетитель: только «Меню» и «Винил»
    const list = tabsOn(guestTabs(["menu", "vinyl"]));
    setTabs(list);
    S.menuMode = guestMenuParts().kitchen ? "kitchen" : "bar";
    guestStart(list);
    return;
  }
  if (isVip()) {  // гость: чекин (кто здесь, счётчики), «Меню» и «Винил»
    const list = tabsOn(guestTabs(["bar", "menu", "vinyl"]));
    setTabs(list);
    S.menuMode = guestMenuParts().kitchen ? "kitchen" : "bar";
    guestStart(list);
    return;
  }
  const list = tabsOn(["home", "schedule", "menu", "vinyl", "more"]);
  if (wide() && S.me.is_owner) list.push("admin");  // на компьютере админка — отдельным пунктом слева
  setTabs(list);
  if (start === "bar" && mod("checkin")) { go("home"); push(renderBar); return; }
  go(list.includes(start) ? start : "home");
}

/**
 * Заранее подгружаем в кэш то, что человеку доступно и часто нужно, чтобы экраны открывались мгновенно.
 * Когда главная нарисована и сеть свободна: по очереди (не больше двух запросов разом), не чаще раза в 5 минут (метка «pf_at»),
 * только то, к чему у человека есть доступ (модули, права, заведение/Bus) — чтобы не ловить отказы.
 */
const PF_EVERY = 5 * 60 * 1000;
function prefetch() {
  if (S.tab !== "vinyl" && mod("vinyl")) setTimeout(() => vnPrefetch(), 800);  // вкладку винила открыли сразу — она сама подгрузит
  if (S.me.is_guest) return;
  const go = () => (window.requestIdleCallback ? requestIdleCallback(prefetchRun, { timeout: 4000 }) : prefetchRun());
  setTimeout(go, 1500);
}
function prefetchJobs() {
  const me = S.me, jobs = [], bar = me.can_bar;
  const add = (key, action, params, on) => { if (on) jobs.push({ key, action, params: params || {} }); };
  add("sch0", "schedule", { offset: 0 }, mod("schedule"));
  add("menu", "menu", {}, mod("menu"));
  add("r:tk", "tk", {}, bar && mod("tk"));
  add("r:stock", "stock", {}, bar && mod("stock"));
  add("r:admin_tk", "admin_tk", {}, venue() && canEd("edit_tk") && mod("tk"));
  if (payOn() && me.tips_name) add("r:my_month0", "my_month", { offset: 0 }, me.can_hours);
  else add("myh0", "my_hours", { offset: 0 }, me.can_hours && mod("hours"));
  add("wm0", "waiter_month", { offset: 0 }, me.can_waiter && mod("waiters"));
  add("r:allergens", "allergens", {}, mod("menu") && !alOn());
  add("adm", "admin_overview", {}, me.is_owner);
  return jobs;
}
async function prefetchRun() {
  if (document.hidden || Date.now() - (LS.get("pf_at") || 0) < PF_EVERY) return;
  LS.set("pf_at", Date.now());
  const q = prefetchJobs();
  const worker = async () => {
    for (let j; (j = q.shift());) {
      if (RD.fly[j.key] || Date.now() - (RD.t[j.key] || 0) < 60000) continue;  // только что грузили сами
      try {
        const d = await api(j.action, j.params);
        if (j.key.startsWith("r:")) RD.mem[j.key] = d;
        LS.set(j.key, d); RD.t[j.key] = Date.now();
        if (j.key === "menu") preloadPhotos(d);
      } catch (e) { /* нет доступа или связи — молча, это только про запас */ }
    }
  };
  await Promise.all([worker(), worker()]);
}

(async function init() {
  if (WEB) {  // в браузере: кнопка «Назад» своя, без входа — экран входа
    $("#top").insertAdjacentHTML("afterbegin", '<button id="webBack" class="webback" hidden aria-label="Назад">‹ Назад</button>');
    $("#webBack").addEventListener("click", back);
    document.addEventListener("keydown", e => { if (e.key === "Escape" && S.stack.length && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) back(); });
    if (INV_CODE) { renderInvitePage(); return; }  // ссылка из письма: регистрация без Telegram
    if (!WEBS) { renderLogin(); return; }
  }
  const cachedMe = LS.get("me");
  if (cachedMe) { S.me = cachedMe; S.booting = true; startUI(); }
  let boot;
  try {
    try { boot = await api("boot"); }
    catch (e) {  // скрипт ещё старой версии — по-старому, двумя запросами
      if (!/неизвестное действие/.test(e.message)) throw e;
      const me = await api("me");
      boot = { me, dashboard: me.is_guest ? null : await api("dashboard") };
    }
  } catch (e) {
    S.booting = false;
    if (S.webOut) return;  // в браузере вход закончился — уже экран входа
    if (cachedMe && e.status !== 403 && e.status !== 401) { toast("Не обновилось: " + e.message); if (S.tab === "home" && !S.stack.length) renderHome(); return; }
    $("#tabs").style.display = "none";
    setHead("Бар");
    view.innerHTML = e.status === 403 ? empty("🔒", h(e.message) + (/одобрен/.test(e.message) ? "<br>Напиши боту /start — владелец получит заявку." : ""))
      : empty("📱", h(e.message) + (tg && tg.initData ? "" : WEB ? "" : "<br><br>Открой приложение кнопкой в боте."));
    return;
  }
  S.booting = false;
  const roleChanged = !cachedMe || !!cachedMe.is_guest !== !!boot.me.is_guest || !!cachedMe.is_visitor !== !!boot.me.is_visitor || !!cachedMe.is_vip !== !!boot.me.is_vip || (cachedMe.guest_kind || "") !== (boot.me.guest_kind || "")
    || JSON.stringify(cachedMe.cfg || null) !== JSON.stringify(boot.me.cfg || null);
  S.me = boot.me;
  LS.set("me", boot.me);
  if (boot.dashboard) LS.set("dash", boot.dashboard);
  if (boot.menu) LS.set("menu", boot.menu);
  if (boot.presence) LS.set("bar", boot.presence);
  if (boot.presence && !S.me.is_guest && onBar() && !roleChanged) drawBar(boot.presence);
  if (roleChanged) startUI();
  else if (S.tab === "home" && !S.stack.length && boot.dashboard) drawHome(boot.dashboard);
  else if (S.me.is_guest && !S.stack.length) {  // гостю — обновить тот экран, на котором он сейчас
    if (S.tab === "bar" && boot.presence) drawBar(boot.presence);
    else if (S.tab === "menu" && boot.menu) { S.menu = boot.menu; drawMenuScreen(); }
  }
  prefetch();
  if (WEB) passHint();
})();
