// الماسنجر الداخلي: محادثة بين (طالب أو ولي أمر) وفريق المعلم
// conversations/{uid} = بيانات المحادثة • conversations/{uid}/msgs = الرسائل
import { db } from "./db.js";
import { $, esc, toast, fmtDate } from "./ui.js";

const COL = "conversations";
const timeOf = (iso) => { const d = new Date(iso), t = new Date(); return d.toDateString() === t.toDateString() ? d.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString("ar-EG", { day: "numeric", month: "short" }); };
const linkify = (t) => esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/\n/g, "<br>");

function threadHTML(title, sub) {
  return `<div class="msn-thread"><div class="msn-head"><div class="msn-av"><img src="assets/img/badge-192.png" alt=""></div><div><b>${title}</b><small>${sub}</small></div></div>
    <div class="msn-msgs"><p class="muted center">جاري التحميل…</p></div>
    <form class="msn-form"><textarea rows="1" placeholder="اكتب رسالتك…" maxlength="2000"></textarea><button class="ai-send" title="إرسال"><i class="fa-solid fa-paper-plane"></i></button></form></div>`;
}
function bindThread(root, convId, me, side, meta) {
  const msgs = root.querySelector(".msn-msgs"), form = root.querySelector(".msn-form"), ta = form.querySelector("textarea");
  let unsub = null;
  db.watch(`${COL}/${convId}/msgs`, {}, (rows) => {
    rows.sort((a, b) => a.at.localeCompare(b.at));
    let lastDay = "";
    msgs.innerHTML = rows.length ? rows.map((m) => { const day = new Date(m.at).toDateString(), sep = day !== lastDay ? `<div class="msn-day">${fmtDate(m.at)}</div>` : ""; lastDay = day;
      return `${sep}<div class="msn-msg ${m.from === side ? "mine" : ""}"><div class="b">${m.from !== side && side === "teacher" ? `<small class="who">${esc(m.name)}</small>` : m.from !== side ? `<small class="who">${esc(m.name || "المستر")}</small>` : ""}${linkify(m.text)}<time>${timeOf(m.at)}</time></div></div>`; }).join("")
      : `<div class="msn-empty"><i class="fa-regular fa-comments"></i><p>${side === "user" ? "ابعت سؤالك أو استفسارك للمستر، وهيرد عليك هنا." : "مفيش رسايل لسه — ابدأ المحادثة."}</p></div>`;
    msgs.scrollTop = msgs.scrollHeight;
    db.merge(COL, convId, side === "user" ? { readUserAt: new Date().toISOString() } : { readTeacherAt: new Date().toISOString() }).catch(() => {});
  }).then((u) => (unsub = u));
  ta.addEventListener("input", () => { ta.style.height = "auto"; ta.style.height = Math.min(140, ta.scrollHeight) + "px"; });
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  form.onsubmit = async (e) => {
    e.preventDefault(); const text = ta.value.trim(); if (!text) return; ta.value = ""; ta.style.height = "auto";
    const at = new Date().toISOString();
    try {
      await db.merge(COL, convId, { ...meta, lastText: text.slice(0, 120), lastAt: at, lastFrom: side, [side === "user" ? "readUserAt" : "readTeacherAt"]: at });
      await db.set(`${COL}/${convId}/msgs`, { from: side, name: me, text, at });
    } catch (err) { toast(err.message, "err"); ta.value = text; }
  };
  return () => unsub?.();
}

// ---------------------------------------------------------------- الطالب / ولي الأمر
export async function mountMessenger(box, { user, profile, role }) {
  box.innerHTML = threadHTML("مستر عواد صيام", "بيرد عليك هو أو فريقه في أقرب وقت");
  const meta = { userId: user.id, userName: profile?.name || user.name || "", role, phone: profile?.phone || "", grade: profile?.grade || "" };
  bindThread(box, user.id, profile?.name || user.name || "", "user", meta);
  // تنبيه برسالة جديدة من المعلم
  db.watchDoc(COL, user.id, (c) => {
    const unread = c && c.lastFrom === "teacher" && (!c.readUserAt || c.lastAt > c.readUserAt);
    const tab = document.querySelector("[data-tab=messages]"); if (tab) tab.dataset.badge = unread && !tab.classList.contains("on") ? "1" : "";
  });
}

// ---------------------------------------------------------------- صندوق رسائل المعلم
export async function mountInbox(box, { user, name, people = [] }) {
  box.innerHTML = `<div class="inbox"><div class="inbox-list"><div class="inbox-tools"><input placeholder="بحث…" class="ib-search"><button class="btn sm shine ib-new" title="رسالة جديدة"><i class="fa-solid fa-pen-to-square"></i></button></div><div class="ib-items"></div></div>
    <div class="inbox-thread"><div class="msn-empty big"><i class="fa-regular fa-comments"></i><p>اختار محادثة من القائمة</p></div></div></div>`;
  let convs = [], cur = null, stopThread = null;
  const list = $(".ib-items", box), search = $(".ib-search", box);
  const unreadOf = (c) => c.lastFrom === "user" && (!c.readTeacherAt || c.lastAt > c.readTeacherAt);
  const render = () => {
    const q = search.value.trim();
    const rows = convs.filter((c) => !q || (c.userName || "").includes(q)).sort((a, b) => (b.lastAt || "").localeCompare(a.lastAt || ""));
    list.innerHTML = rows.length ? rows.map((c) => `<button class="ib-item ${c.id === cur ? "on" : ""} ${unreadOf(c) ? "unread" : ""}" data-conv="${c.id}">
      <span class="av">${esc((c.userName || "?")[0])}</span><span class="tx"><b>${esc(c.userName || "")} <small>${c.role === "parent" ? "ولي أمر" : "طالب"}${c.grade ? " • " + esc(c.grade) : ""}</small></b><small>${c.lastFrom === "teacher" ? "أنت: " : ""}${esc(c.lastText || "")}</small></span>
      <span class="tm">${c.lastAt ? timeOf(c.lastAt) : ""}</span></button>`).join("") : `<p class="muted center">لا توجد محادثات بعد</p>`;
    const n = convs.filter(unreadOf).length, tab = document.querySelector("[data-tab=messages]"); if (tab) tab.dataset.badge = n || "";
  };
  const open = (id, meta) => {
    cur = id; stopThread?.(); render();
    const c = convs.find((x) => x.id === id) || meta || {};
    const th = $(".inbox-thread", box); th.innerHTML = threadHTML(esc(c.userName || ""), `${c.role === "parent" ? "ولي أمر" : "طالب"}${c.phone ? " • " + esc(c.phone) : ""}`);
    th.querySelector(".msn-av").innerHTML = `<span class="av">${esc((c.userName || "?")[0])}</span>`;
    box.classList.add("show-thread");
    const back = document.createElement("button"); back.className = "ai-ic ib-back"; back.innerHTML = '<i class="fa-solid fa-arrow-right"></i>'; back.onclick = () => box.classList.remove("show-thread");
    th.querySelector(".msn-head").prepend(back);
    stopThread = bindThread(th, id, name, "teacher", meta && !convs.find((x) => x.id === id) ? meta : {});
  };
  list.onclick = (e) => { const b = e.target.closest("[data-conv]"); if (b) open(b.dataset.conv); };
  search.oninput = render;
  $(".ib-new", box).onclick = () => {
    const opts = people.filter((p) => ["student", "parent"].includes(p.role)).sort((a, b) => a.name.localeCompare(b.name, "ar"));
    const pick = document.createElement("div"); pick.className = "ib-pick";
    pick.innerHTML = `<select><option value="">— اختار طالب أو ولي أمر —</option>${opts.map((p) => `<option value="${p.id}">${esc(p.name)} (${p.role === "parent" ? "ولي أمر" : "طالب"})</option>`).join("")}</select>`;
    list.prepend(pick);
    pick.querySelector("select").onchange = (e) => { const p = opts.find((x) => x.id === e.target.value); if (!p) return; pick.remove();
      open(p.id, { userId: p.id, userName: p.name, role: p.role, phone: p.phone || "", grade: p.grade || "" }); };
  };
  db.watch(COL, {}, (rows) => { convs = rows; render(); });
}
