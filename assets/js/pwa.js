// تثبيت المنصة كتطبيق على الموبايل والكمبيوتر + زرار إظهار كلمة المرور
// ---------------------------------------------------------------- Service Worker
if ("serviceWorker" in navigator && location.protocol === "https:") addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));

// ---------------------------------------------------------------- زرار التثبيت
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: window-controls-overlay)").matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let deferred = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; showButtons(); });
addEventListener("appinstalled", () => { deferred = null; document.querySelectorAll(".pwa-install").forEach((b) => b.remove()); toastMsg("اتثبّت التطبيق ✓ هتلاقيه مع تطبيقاتك"); });

function toastMsg(t) { const d = document.createElement("div"); d.className = "pwa-toast"; d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 4000); }
function iosHelp() {
  const w = document.createElement("div"); w.className = "pwa-sheet";
  w.innerHTML = `<div class="pwa-card"><button class="pwa-x" aria-label="إغلاق">×</button><img src="assets/img/app-192.png" alt=""><h3>ثبّت منصة عواد صيام على الآيفون</h3>
    <ol><li>دوس زرار المشاركة <b>⬆️</b> اللي تحت في Safari</li><li>اختار <b>«إضافة إلى الشاشة الرئيسية»</b></li><li>دوس <b>«إضافة»</b> فوق على اليمين</li></ol>
    <small>لازم تكون فاتح المنصة من Safari.</small></div>`;
  w.onclick = (e) => { if (e.target === w || e.target.closest(".pwa-x")) w.remove(); };
  document.body.append(w);
}
async function install() {
  if (deferred) { deferred.prompt(); const r = await deferred.userChoice; if (r.outcome === "accepted") deferred = null; return; }
  if (isIOS) return iosHelp();
  toastMsg("من قايمة المتصفح (⋮) اختار «تثبيت التطبيق» أو «Install app»");
}
function makeBtn(cls) { const b = document.createElement("button"); b.type = "button"; b.className = "pwa-install " + cls; b.innerHTML = '<span aria-hidden="true">📲</span> ثبّت التطبيق'; b.onclick = install; return b; }
function showButtons() {
  if (isStandalone() || (!deferred && !isIOS)) return;
  // الصفحة الرئيسية: جنب «دخول المنصة»
  const cta = document.querySelector(".site-head .btn, header .btn.shine");
  if (cta && !document.querySelector(".pwa-install.head")) cta.before(makeBtn("head"));
  // صفحات المنصة: في شريط المستخدم
  const bar = document.querySelector(".topbar .user, .topbar .who, .topbar-user");
  if (bar && !bar.querySelector(".pwa-install")) bar.prepend(makeBtn("bar"));
  // صفحة الدخول
  const login = document.querySelector(".auth .form");
  if (login && !login.querySelector(".pwa-install")) login.append(makeBtn("block"));
}
const ready = () => { showButtons(); new MutationObserver(() => { showButtons(); eyes(); }).observe(document.body, { childList: true, subtree: true }); eyes(); };
document.readyState === "loading" ? addEventListener("DOMContentLoaded", ready) : ready();

// ---------------------------------------------------------------- عين إظهار كلمة المرور
function eyes() {
  document.querySelectorAll('input[type="password"]:not([data-eye]), input[data-eye-on]:not([data-eye])').forEach((inp) => {
    inp.dataset.eye = "1";
    const wrap = document.createElement("span"); wrap.className = "pw-wrap"; inp.before(wrap); wrap.append(inp);
    const b = document.createElement("button"); b.type = "button"; b.className = "pw-eye"; b.tabIndex = -1;
    const eye = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    const off = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19c-6.5 0-10-7-10-7a18 18 0 0 1 4.1-5.1M9.9 5.2A9.6 9.6 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2"/><path d="M2 2l20 20"/></svg>';
    const set = (show) => { inp.type = show ? "text" : "password"; inp.dataset.eyeOn = show ? "1" : ""; b.innerHTML = show ? off : eye; b.setAttribute("aria-label", show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"); b.title = b.getAttribute("aria-label"); };
    b.onclick = () => { const pos = inp.selectionStart; set(inp.type === "password"); inp.focus(); try { inp.setSelectionRange(pos, pos); } catch {} };
    set(false); wrap.append(b);
  });
}
