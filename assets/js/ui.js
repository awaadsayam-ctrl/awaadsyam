import { db, DEMO, isTeacherEmail } from "./db.js";
import { PLANS } from "./config.js";
import { ALL_PERMS } from "./settings.js";

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function toast(msg, type = "ok") {
  let box = $("#toasts");
  if (!box) { box = document.createElement("div"); box.id = "toasts"; document.body.append(box); }
  const t = document.createElement("div"); t.className = "toast " + type; t.textContent = msg; box.append(t);
  setTimeout(() => t.classList.add("out"), 3200); setTimeout(() => t.remove(), 3700);
}

export const fmtDate = (iso, time = false) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString("ar-EG", { weekday: time ? "long" : undefined, day: "numeric", month: "long", year: time ? undefined : "numeric" }) +
    (time ? " • " + d.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" }) : "");
};

// مستوى الباقة الفعّال (0 = لا يوجد اشتراك ساري)
export const planLevel = (sub) => (sub && sub.plan && new Date(sub.expiresAt) > new Date() ? Number(sub.plan) : 0);
export const planName = (lvl) => (globalThis.__PLANS?.[lvl]?.name || PLANS[lvl]?.name || "بدون اشتراك");
export const daysLeft = (sub) => (sub ? Math.max(0, Math.ceil((new Date(sub.expiresAt) - new Date()) / 864e5)) : 0);

// ---------------------------------------------------------------- الهيدر
const TAB_ICONS = { home: "fa-house", lessons: "fa-layer-group", units: "fa-layer-group", homework: "fa-book-open-reader", messages: "fa-comments", exams: "fa-clipboard-check", notes: "fa-file-pdf", live: "fa-tower-broadcast", subscribe: "fa-credit-card", account: "fa-user",
  kids: "fa-children", code: "fa-key", overview: "fa-gauge-high", requests: "fa-inbox", students: "fa-user-graduate", studio: "fa-video", results: "fa-square-poll-vertical",
  finance: "fa-sack-dollar", settings: "fa-gear", staff: "fa-user-shield" };
export function header(user, role, links = [], roleLabel = "") {
  const h = document.createElement("header"); h.className = "topbar";
  h.innerHTML = `
    <a href="index.html" class="brand"><img src="assets/img/badge-192.png" alt=""><span>عواد صيام</span></a>
    <nav>${links.map(([t, id]) => `<button data-tab="${id}"><i class="fa-solid ${TAB_ICONS[id] || "fa-circle"}"></i><span>${t.replace(/^[^\p{L}\p{N}]+/u, "")}</span></button>`).join("")}</nav>
    <div class="who"><span>${esc(user.name || user.email)}</span><small>${roleLabel || { student: "طالب", parent: "ولي أمر", teacher: "المعلم" }[role]}</small>
    <button class="btn ghost sm" id="logout">خروج</button></div>`;
  document.body.prepend(h);
  if (DEMO) {
    const b = document.createElement("div"); b.className = "demo-bar";
    b.innerHTML = `وضع تجريبي: البيانات محفوظة في هذا المتصفح فقط. <button id="resetDemo">إعادة البيانات التجريبية</button>`;
    h.after(b);
    $("#resetDemo").onclick = () => { db.resetDemo(); location.href = "login.html"; };
  }
  $("#logout").onclick = async () => { await db.logout(); location.href = "login.html"; };
  return h;
}

export function tabs(onShow) {
  const btns = $$(".topbar nav button");
  const show = (id) => {
    btns.forEach((b) => b.classList.toggle("on", b.dataset.tab === id));
    $$("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== id));
    history.replaceState(null, "", "#" + id); onShow && onShow(id); window.scrollTo(0, 0);
  };
  btns.forEach((b) => (b.onclick = () => show(b.dataset.tab)));
  const first = location.hash.slice(1);
  show(btns.some((b) => b.dataset.tab === first) ? first : btns[0]?.dataset.tab);
  return show;
}

// يتحقق من تسجيل الدخول والدور ويعيد { user, profile, role }
export async function guard(expected) {
  const user = await db.me();
  if (!user) { location.href = "login.html"; throw new Error("redirect"); }
  if (isTeacherEmail(user.email)) {
    if (expected !== "teacher") { location.href = "teacher.html"; throw new Error("redirect"); }
    return { user, role: "teacher", profile: null, owner: true, perms: ALL_PERMS, staff: { name: user.name || "المستر", role: "owner" } };
  }
  const staff = await db.get("staff", (user.email || "").toLowerCase()).catch(() => null);
  if (staff) {
    if (expected !== "teacher") { location.href = "teacher.html"; throw new Error("redirect"); }
    return { user, role: "teacher", profile: null, owner: false, perms: staff.perms || {}, staff };
  }
  if (expected === "teacher") { location.href = "login.html"; throw new Error("redirect"); }
  const profile = await db.get("profiles", user.id);
  if (!profile) { location.href = "login.html#complete"; throw new Error("redirect"); }
  if (profile.role !== expected) { location.href = profile.role + ".html"; throw new Error("redirect"); }
  return { user, profile, role: profile.role };
}

// ---------------------------------------------------------------- نافذة منبثقة
export function modal(html, { wide = false, onClose } = {}) {
  const m = document.createElement("div"); m.className = "modal";
  m.innerHTML = `<div class="sheet ${wide ? "wide" : ""}"><button class="x" aria-label="إغلاق">×</button>${html}</div>`;
  document.body.append(m); document.body.style.overflow = "hidden";
  const close = () => { m.remove(); document.body.style.overflow = ""; onClose && onClose(); };
  m.addEventListener("click", (e) => { if (e.target === m || e.target.classList.contains("x")) close(); });
  return { el: m, close };
}

// ---------------------------------------------------------------- عارض محمي بعلامة مائية
export function embedUrl(url) {
  if (!url) return "";
  let m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|live\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
  if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0&modestbranding=1&iv_load_policy=3`;
  m = url.match(/vimeo\.com\/(\d+)/); if (m) return `https://player.vimeo.com/video/${m[1]}`;
  m = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/); if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
  return url;
}
export function protectedViewer(url, mark, { pdf = false } = {}) {
  const src = embedUrl(url);
  const isFile = /\.(mp4|webm)(\?|$)/i.test(src);
  const inner = !src ? `<div class="empty-view">لم يُرفع الملف بعد</div>`
    : isFile ? `<video src="${esc(src)}" controls controlslist="nodownload noplaybackrate" disablepictureinpicture></video>`
    : `<iframe src="${esc(src)}" allow="autoplay; encrypted-media; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  return `<div class="viewer ${pdf ? "pdf" : ""}" oncontextmenu="return false">${inner}<div class="wm">${esc(mark)}</div></div>`;
}
export function animateWatermark(root) {
  const wm = $(".wm", root); if (!wm) return () => {};
  const move = () => { wm.style.top = 8 + Math.random() * 75 + "%"; wm.style.left = 5 + Math.random() * 60 + "%"; };
  move(); const t = setInterval(move, 3500); return () => clearInterval(t);
}

export function lockedBadge(min) { return `<span class="lock">🔒 باقة ${esc(planName(min))}</span>`; }
export const groupBy = (arr, key) => arr.reduce((m, x) => ((m[x[key] || "أخرى"] ||= []).push(x), m), {});

// منع الكليك يمين والنسخ داخل المنصة
export function hardenPage() {
  document.addEventListener("contextmenu", (e) => { if (!e.target.closest("input,textarea")) e.preventDefault(); });
  document.addEventListener("copy", (e) => { if (!e.target.closest?.("input,textarea")) e.preventDefault(); });
}
