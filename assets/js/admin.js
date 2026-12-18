// لوحة السوبر أدمن: طلبات الاشتراك، الماليات، إعدادات الموقع، فريق العمل والصلاحيات
import { db } from "./db.js";
import { $, $$, esc, toast, modal, fmtDate, planName } from "./ui.js";
import { getSettings, saveSettings, priceFor, money, PERMS, ROLES, PERKS, SOCIALS } from "./settings.js";
import { confetti } from "./fx.js";

const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const ym = (iso) => iso?.slice(0, 7);
const csv = (rows, name) => {
  const s = "﻿" + rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([s], { type: "text/csv;charset=utf-8" })); a.download = name; a.click();
};

export async function initAdmin(ctx) {
  const { S, perms, owner, user, staff } = ctx;
  let ST = await getSettings(true);
  const cur = () => ST.currency;

  // ===================================================== تفعيل اشتراك مع تسجيل الدفعة
  // يُستدعى من لوحة الطلاب ومن طلبات الدفع
  ctx.activate = async ({ studentId, plan, months, until, extend, amount, method, note, requestId }) => {
    const old = S.subscriptions.find((x) => x.id === studentId);
    let exp;
    if (until) exp = new Date(until + "T23:59:00");
    else { exp = extend && old && new Date(old.expiresAt) > new Date() ? new Date(old.expiresAt) : new Date(); exp.setMonth(exp.getMonth() + Number(months)); }
    await db.set("subscriptions", { plan: Number(plan), expiresAt: exp.toISOString(), updatedAt: new Date().toISOString() }, studentId);
    if (Number(amount) > 0 && (perms.finance || perms.subs)) {
      const p = S.profiles.find((x) => x.id === studentId);
      await db.set("payments", { studentId, studentName: p?.name || "", amount: Number(amount), method: method || "", plan: Number(plan), months: Number(months) || 0, date: new Date().toISOString(), note: note || "", by: user.email, requestId: requestId || "" });
    }
    S.subscriptions = await db.list("subscriptions").catch(() => S.subscriptions);
    if (perms.finance) S.payments = await db.list("payments").catch(() => S.payments || []);
  };
  ctx.settings = () => ST;

  // ===================================================== طلبات الاشتراك
  function renderRequests() {
    const box = $("#reqList"); if (!box) return;
    const filter = $("#reqFilter").value;
    const rq = (S.payRequests || []).filter((r) => filter === "all" || r.status === filter).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const pend = (S.payRequests || []).filter((r) => r.status === "pending").length;
    const b = document.querySelector("[data-tab=requests]"); if (b) b.dataset.badge = pend || "";
    box.innerHTML = rq.length ? rq.map((r) => `<div class="req ${r.status}">
      <div class="req-main"><div class="req-ic"><i class="fa-solid ${r.status === "pending" ? "fa-hourglass-half" : r.status === "approved" ? "fa-circle-check" : "fa-circle-xmark"}"></i></div>
        <div><h4>${esc(r.studentName)} <small class="muted ltr-inline">${esc(r.phone || "")}</small></h4>
        <p>باقة <b>${esc(planName(r.plan))}</b> • ${r.months} ${r.months > 1 ? "شهور" : "شهر"} • <b class="gold">${money(r.amount, cur())}</b> • ${esc(r.method || "")}</p>
        <small class="muted">${fmtDate(r.createdAt, true)}${r.note ? " • " + esc(r.note) : ""}${r.handledBy ? " • بواسطة " + esc(r.handledBy) : ""}</small></div></div>
      <div class="req-act">${r.receiptUrl ? `<button class="btn sm light" data-receipt="${r.id}"><i class="fa-solid fa-receipt"></i> الإيصال</button>` : `<span class="pill">بدون إيصال</span>`}
        ${r.status === "pending" ? `<button class="btn sm shine" data-approve="${r.id}"><i class="fa-solid fa-check"></i> تفعيل</button><button class="btn sm danger" data-reject="${r.id}"><i class="fa-solid fa-xmark"></i></button>`
          : `<span class="pill ${r.status === "approved" ? "ok" : "no"}">${r.status === "approved" ? "تم التفعيل" : "مرفوض"}</span>`}</div></div>`).join("")
      : `<div class="empty"><i class="fa-solid fa-inbox fa-2x gold"></i><p>لا توجد طلبات ${filter === "pending" ? "معلّقة" : ""}</p></div>`;
  }
  if ($("#reqList")) {
    $("#reqFilter").onchange = renderRequests;
    document.addEventListener("click", async (e) => {
      const rc = e.target.closest("[data-receipt]");
      if (rc) { const r = S.payRequests.find((x) => x.id === rc.dataset.receipt); modal(`<h3>إيصال ${esc(r.studentName)}</h3><img src="${esc(r.receiptUrl)}" style="width:100%;border-radius:14px" alt="إيصال">`, { wide: true }); return; }
      const ap = e.target.closest("[data-approve]");
      if (ap) {
        const r = S.payRequests.find((x) => x.id === ap.dataset.approve);
        if (!confirm(`تفعيل باقة ${planName(r.plan)} لمدة ${r.months} شهر لـ ${r.studentName} وتسجيل ${money(r.amount, cur())} كإيراد؟`)) return;
        ap.disabled = true;
        try {
          await ctx.activate({ studentId: r.studentId, plan: r.plan, months: r.months, extend: true, amount: r.amount, method: r.method, note: "طلب اشتراك من المنصة", requestId: r.id });
          await db.update("payRequests", r.id, { status: "approved", handledBy: user.email, handledAt: new Date().toISOString() });
          Object.assign(r, { status: "approved", handledBy: user.email });
          renderRequests(); ctx.refresh(); renderFinance(); confetti(80); toast("تم تفعيل الاشتراك وتسجيل الدفعة ✓");
        } catch (err) { ap.disabled = false; toast(err.message, "err"); }
        return;
      }
      const rj = e.target.closest("[data-reject]");
      if (rj) {
        const r = S.payRequests.find((x) => x.id === rj.dataset.reject);
        const why = prompt("سبب الرفض (اختياري، هيظهر للطالب):", ""); if (why === null) return;
        await db.update("payRequests", r.id, { status: "rejected", rejectReason: why, handledBy: user.email, handledAt: new Date().toISOString() });
        Object.assign(r, { status: "rejected", handledBy: user.email }); renderRequests(); toast("تم رفض الطلب");
      }
    });
    renderRequests();
  }

  // ===================================================== الماليات
  function renderFinance() {
    const box = $("#finBox"); if (!box) return;
    const P = S.payments || [], E = S.expenses || [], now = new Date(), thisM = now.toISOString().slice(0, 7);
    const sum = (a) => a.reduce((t, x) => t + (Number(x.amount) || 0), 0);
    const incM = sum(P.filter((x) => ym(x.date) === thisM)), expM = sum(E.filter((x) => ym(x.date) === thisM));
    const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1); return { k: d.toISOString().slice(0, 7), label: MONTHS_AR[d.getMonth()] }; });
    const series = months.map((m) => ({ ...m, inc: sum(P.filter((x) => ym(x.date) === m.k)), exp: sum(E.filter((x) => ym(x.date) === m.k)) }));
    const max = Math.max(1, ...series.map((s) => Math.max(s.inc, s.exp)));
    const by = (arr, f) => Object.entries(arr.reduce((m, x) => ((m[f(x)] = (m[f(x)] || 0) + Number(x.amount || 0)), m), {})).sort((a, b) => b[1] - a[1]);
    const pend = (S.payRequests || []).filter((r) => r.status === "pending");
    const active = (S.subscriptions || []).filter((s) => new Date(s.expiresAt) > now);
    const mrr = active.reduce((t, s) => t + (Number(ST.plans?.[s.plan]?.price) || 0), 0);

    box.innerHTML = `
      <div class="stats">
        <div class="stat dark"><b>${money(incM)}</b><span>إيرادات ${MONTHS_AR[now.getMonth()]} (${esc(cur())})</span></div>
        <div class="stat"><b>${money(expM)}</b><span>مصروفات الشهر</span></div>
        <div class="stat"><b>${money(incM - expM)}</b><span>صافي ربح الشهر</span></div>
        <div class="stat"><b>${money(sum(P))}</b><span>إجمالي الإيرادات</span></div>
        <div class="stat"><b>${money(mrr)}</b><span>الدخل الشهري المتوقع من الاشتراكات السارية</span></div>
        <div class="stat"><b>${pend.length}</b><span>طلبات دفع معلّقة (${money(sum(pend), cur())})</span></div>
      </div>
      <div class="fin-grid">
        <div class="card"><h3><i class="fa-solid fa-chart-column gold"></i> آخر 6 شهور</h3>
          <div class="chart">${series.map((s) => `<div class="col"><div class="bars"><i class="inc" style="--h:${(s.inc / max) * 100}%" title="إيراد ${s.inc}"></i><i class="exp" style="--h:${(s.exp / max) * 100}%" title="مصروف ${s.exp}"></i></div><small>${s.label}</small></div>`).join("")}</div>
          <div class="legend"><span><i class="inc"></i> إيرادات</span><span><i class="exp"></i> مصروفات</span></div></div>
        <div class="card"><h3><i class="fa-solid fa-layer-group gold"></i> الإيرادات حسب الباقة</h3>
          ${by(P, (x) => planName(x.plan)).map(([k, v]) => `<div class="split-row"><span>${esc(k)}</span><b>${money(v, cur())}</b></div><div class="bar"><i style="width:${(v / Math.max(1, sum(P))) * 100}%"></i></div>`).join("") || '<p class="muted">لا يوجد</p>'}
          <h3 style="margin-top:1.2rem"><i class="fa-solid fa-wallet gold"></i> حسب طريقة الدفع</h3>
          ${by(P, (x) => x.method || "غير محدد").map(([k, v]) => `<div class="split-row"><span>${esc(k)}</span><b>${money(v, cur())}</b></div>`).join("") || '<p class="muted">لا يوجد</p>'}</div>
      </div>
      <div class="section-title"><h2>الإيرادات</h2><div class="row-btns"><button class="btn sm shine" id="addPay"><i class="fa-solid fa-plus"></i> دفعة يدوية</button><button class="btn sm light" id="csvPay"><i class="fa-solid fa-file-csv"></i> تصدير Excel</button></div></div>
      <div class="table-wrap"><table><tr><th>التاريخ</th><th>الطالب</th><th>الباقة</th><th>المبلغ</th><th>الطريقة</th><th>ملاحظة</th><th></th></tr>
        ${[...P].sort((a, b) => b.date.localeCompare(a.date)).map((x) => `<tr><td>${fmtDate(x.date)}</td><td>${esc(x.studentName)}</td><td>${x.plan ? esc(planName(x.plan)) + (x.months ? ` • ${x.months} ش` : "") : "—"}</td><td><b class="gold">${money(x.amount)}</b></td><td>${esc(x.method || "")}</td><td>${esc(x.note || "")}</td><td><button class="btn sm danger" data-delfin="payments:${x.id}"><i class="fa-solid fa-trash"></i></button></td></tr>`).join("") || `<tr><td colspan="7" class="muted" style="text-align:center">لا توجد إيرادات</td></tr>`}</table></div>
      <div class="section-title"><h2>المصروفات</h2><div class="row-btns"><button class="btn sm shine" id="addExp"><i class="fa-solid fa-plus"></i> مصروف جديد</button><button class="btn sm light" id="csvExp"><i class="fa-solid fa-file-csv"></i> تصدير Excel</button></div></div>
      <div class="table-wrap"><table><tr><th>التاريخ</th><th>البند</th><th>التصنيف</th><th>المبلغ</th><th>ملاحظة</th><th></th></tr>
        ${[...E].sort((a, b) => b.date.localeCompare(a.date)).map((x) => `<tr><td>${fmtDate(x.date)}</td><td>${esc(x.title)}</td><td><span class="pill">${esc(x.category || "")}</span></td><td><b>${money(x.amount)}</b></td><td>${esc(x.note || "")}</td><td><button class="btn sm danger" data-delfin="expenses:${x.id}"><i class="fa-solid fa-trash"></i></button></td></tr>`).join("") || `<tr><td colspan="6" class="muted" style="text-align:center">لا توجد مصروفات</td></tr>`}</table></div>`;

    $("#csvPay").onclick = () => csv([["التاريخ", "الطالب", "الباقة", "الشهور", "المبلغ", "الطريقة", "ملاحظة"], ...P.map((x) => [x.date.slice(0, 10), x.studentName, planName(x.plan), x.months, x.amount, x.method, x.note])], "الإيرادات.csv");
    $("#csvExp").onclick = () => csv([["التاريخ", "البند", "التصنيف", "المبلغ", "ملاحظة"], ...E.map((x) => [x.date.slice(0, 10), x.title, x.category, x.amount, x.note])], "المصروفات.csv");
    $("#addExp").onclick = () => {
      const m = modal(`<h3>مصروف جديد</h3><form><div class="field"><label>البند</label><input name="title" required placeholder="مثال: إعلانات، اشتراك Zoom، طباعة مذكرات"></div>
        <div class="row"><div class="field"><label>المبلغ (${esc(cur())})</label><input type="number" name="amount" min="0" step="0.01" required></div>
        <div class="field"><label>التصنيف</label><input name="category" list="expCats" value="تشغيل"><datalist id="expCats"><option>تسويق</option><option>اشتراكات وبرامج</option><option>طباعة</option><option>رواتب</option><option>تشغيل</option></datalist></div>
        <div class="field"><label>التاريخ</label><input type="date" name="date" value="${new Date().toISOString().slice(0, 10)}"></div></div>
        <div class="field"><label>ملاحظة</label><input name="note"></div><button class="btn shine block">حفظ</button></form>`);
      $("form", m.el).onsubmit = async (e) => { e.preventDefault(); const f = e.target;
        try { await db.set("expenses", { title: f.title.value.trim(), amount: Number(f.amount.value), category: f.category.value.trim(), date: new Date(f.date.value + "T12:00:00").toISOString(), note: f.note.value.trim(), by: user.email });
          S.expenses = await db.list("expenses"); renderFinance(); m.close(); toast("تم الحفظ"); } catch (err) { toast(err.message, "err"); } };
    };
    $("#addPay").onclick = () => {
      const students = S.profiles.filter((p) => p.role === "student");
      const m = modal(`<h3>تسجيل دفعة يدوية</h3><form><div class="field"><label>الطالب</label><select name="sid"><option value="">— بدون طالب —</option>${students.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select></div>
        <div class="row"><div class="field"><label>المبلغ (${esc(cur())})</label><input type="number" name="amount" min="0" step="0.01" required></div>
        <div class="field"><label>طريقة الدفع</label><input name="method" list="payMs" value="نقدي"><datalist id="payMs">${(ST.payment.methods || []).map((x) => `<option>${esc(x.label)}</option>`).join("")}<option>نقدي</option></datalist></div>
        <div class="field"><label>التاريخ</label><input type="date" name="date" value="${new Date().toISOString().slice(0, 10)}"></div></div>
        <div class="field"><label>ملاحظة</label><input name="note" placeholder="مثال: حصة خاصة، مذكرة مطبوعة"></div><button class="btn shine block">حفظ</button></form>`);
      $("form", m.el).onsubmit = async (e) => { e.preventDefault(); const f = e.target, p = students.find((x) => x.id === f.sid.value);
        try { await db.set("payments", { studentId: p?.id || "", studentName: p?.name || "—", amount: Number(f.amount.value), method: f.method.value.trim(), plan: 0, months: 0, date: new Date(f.date.value + "T12:00:00").toISOString(), note: f.note.value.trim(), by: user.email });
          S.payments = await db.list("payments"); renderFinance(); m.close(); toast("تم الحفظ"); } catch (err) { toast(err.message, "err"); } };
    };
  }
  if ($("#finBox")) {
    document.addEventListener("click", async (e) => {
      const d = e.target.closest("[data-delfin]"); if (!d) return;
      const [c, id] = d.dataset.delfin.split(":"); if (!confirm("حذف هذا السجل نهائيًا؟")) return;
      try { await db.remove(c, id); S[c] = await db.list(c); renderFinance(); toast("تم الحذف"); } catch (err) { toast(err.message, "err"); }
    });
    renderFinance();
  }

  // ===================================================== الإعدادات
  function renderSettings() {
    const box = $("#setBox"); if (!box) return;
    const planCard = (k, p = ST.plans[k] || {}) => `<div class="card plan-edit" data-plan="${k}">
      <div class="plan-edit-head"><span class="lvl">المستوى ${k}</span><button type="button" class="btn sm danger del-plan" title="حذف الباقة"><i class="fa-solid fa-trash"></i></button></div>
      <div class="row"><div class="field"><label>اسم الباقة</label><input data-f="name" value="${esc(p.name || "")}"></div>
      <div class="field"><label>السعر الشهري (${esc(ST.currency)})</label><input type="number" min="0" data-f="price" value="${esc(p.price ?? "")}" placeholder="فارغ = يُحدد قريبًا"></div></div>
      <div class="field"><label>المميزات (كل ميزة في سطر)</label><textarea data-f="features" rows="4">${esc((p.features || []).join("\n"))}</textarea></div>
      <label>مميزات الباقة داخل المنصة</label><div class="perm-chips">${Object.entries(PERKS).map(([pk, pv]) => `<label class="chipbox ${p.perks?.[pk] ? "on" : ""}"><input type="checkbox" data-perk="${pk}" ${p.perks?.[pk] ? "checked" : ""}> ${pv}</label>`).join("")}</div>
      <label class="st-opt" style="margin-top:.6rem"><input type="radio" name="popular" ${p.popular ? "checked" : ""} value="${k}"> <span>تمييزها كـ «الأكثر طلبًا»</span></label></div>`;
    box.innerHTML = `
      <div class="card"><h3><i class="fa-solid fa-sliders gold"></i> عام</h3><div class="row">
        <div class="field"><label>العملة</label><input id="sCur" value="${esc(ST.currency)}"></div>
        <div class="field"><label>رقم واتساب (دولي بدون + مثال 201XXXXXXXXX)</label><input id="sWa" class="ltr" value="${esc(ST.whatsapp || "")}"></div></div></div>
      <div class="card"><h3><i class="fa-solid fa-share-nodes gold"></i> روابط السوشيال ميديا</h3><p class="muted" style="margin-top:-.3rem">بتظهر كأيقونات في آخر الصفحة الرئيسية. سيب الخانة فاضية لو مش عايز الأيقونة تظهر.</p>
        <div class="row">${SOCIALS.map(([k, name, icon, ph]) => `<div class="field"><label><i class="fa-brands ${icon}"></i> ${name}</label><input class="ltr" data-soc="${k}" placeholder="${ph}" value="${esc(ST.social?.[k] || "")}"></div>`).join("")}</div></div>
      <div class="section-title"><h2>الباقات والأسعار ومميزاتها</h2><button class="btn sm light" id="addPlan"><i class="fa-solid fa-plus"></i> باقة جديدة</button></div>
      <p class="muted">الباقات مترتبة بالمستوى: أي محتوى «متاح من باقة» معيّنة بيظهر لها وللباقات الأعلى منها.</p>
      <div class="grid" id="planGrid">${Object.keys(ST.plans).sort((a, b) => a - b).map((k) => planCard(k)).join("")}</div>
      <div class="grid" style="margin-top:1.2rem">
        <div class="card"><h3><i class="fa-solid fa-layer-group gold"></i> الصفوف الدراسية</h3><p class="muted">عدّل أسماء الصفوف أو ضيف صف جديد. المعلم بيختار منها الفئة المستهدفة لكل شرح أو لايف أو واجب.</p>
          <div id="gradeList">${ST.grades.map(gradeRow).join("")}</div><button type="button" class="btn sm light" id="addGrade"><i class="fa-solid fa-plus"></i> صف جديد</button></div>
        <div class="card"><h3><i class="fa-solid fa-tags gold"></i> تصنيفات المحتوى</h3><p class="muted">زي: قواعد، مفردات، قراءة… (تصنيف في كل سطر)</p>
          <textarea id="catList" rows="7">${esc(ST.categories.join("\n"))}</textarea></div>
      </div>
      <div class="card" style="margin-top:1.2rem"><h3><i class="fa-solid fa-tags gold"></i> خصم الاشتراك لعدة شهور (%)</h3><div class="row">
        ${[1, 3, 6, 12].map((m) => `<div class="field"><label>${m === 1 ? "شهر" : m === 12 ? "سنة" : m + " شهور"}</label><input type="number" min="0" max="90" data-dur="${m}" value="${ST.durations[m] ?? 0}"></div>`).join("")}</div>
        <p class="muted" id="durPreview"></p></div>
      <div class="section-title"><h2>بيانات الدفع</h2><button class="btn sm light" id="addMethod"><i class="fa-solid fa-plus"></i> طريقة دفع</button></div>
      <div class="card"><div class="field"><label>تعليمات الدفع للطالب</label><textarea id="sInstr" rows="2">${esc(ST.payment.instructions || "")}</textarea></div>
        <div id="methods">${(ST.payment.methods || []).map(methodRow).join("")}</div></div>
      <div class="section-title"><h2>🤖 المساعد الذكي</h2></div>
      <div class="card"><label class="st-opt"><input type="checkbox" id="aiOn" ${ST.ai?.enabled === false ? "" : "checked"}> <span>تفعيل المساعد الذكي Mr. Awad AI للطلاب</span></label>
        <div class="row" style="margin-top:.8rem"><div class="field"><label>عدد الأسئلة المسموح لكل طالب في اليوم</label><input type="number" id="aiLimit" min="1" max="500" value="${ST.ai?.dailyLimit ?? 40}"></div></div>
        <div class="field"><label>تعليمات إضافية للمساعد (أسلوبك في الشرح، أشياء يركّز عليها أو يتجنبها)</label><textarea id="aiExtra" rows="3" placeholder="مثال: استخدم أمثلة من منهج الصف الثالث بكالوريا، وذكّر الطلاب بحصة المراجعة يوم الخميس">${esc(ST.ai?.extra || "")}</textarea></div></div>
      <button class="btn shine xl block" id="saveSet" style="margin-top:1.4rem"><i class="fa-solid fa-floppy-disk"></i> حفظ كل الإعدادات</button>`;
    const prev = () => { const p = Number(box.querySelector('[data-plan="2"] [data-f=price]').value) || 0; $("#durPreview").textContent = p ? "مثال الباقة الذهبية: " + [1, 3, 6, 12].map((m) => `${m} ش = ${money(Math.round(p * m * (1 - (Number(box.querySelector(`[data-dur="${m}"]`).value) || 0) / 100)), ST.currency)}`).join(" • ") : ""; };
    box.addEventListener("input", prev); prev();
    $("#addMethod").onclick = () => $("#methods").insertAdjacentHTML("beforeend", methodRow({}));
    $("#addPlan").onclick = () => { const n = Math.max(0, ...$$(".plan-edit", box).map((c) => +c.dataset.plan)) + 1; $("#planGrid").insertAdjacentHTML("beforeend", planCard(n, { name: "باقة جديدة", features: [], perks: {} })); };
    $("#addGrade").onclick = () => $("#gradeList").insertAdjacentHTML("beforeend", gradeRow({ id: "g" + Date.now().toString(36), name: "" }));
    box.addEventListener("click", (e) => {
      const dp = e.target.closest(".del-plan"); if (dp) { if ($$(".plan-edit", box).length <= 1) return toast("لازم باقة واحدة على الأقل", "err"); if (confirm("حذف الباقة؟ الطلاب المشتركين فيها هيفضلوا بنفس المستوى لحد انتهاء اشتراكهم.")) dp.closest(".plan-edit").remove(); }
      const dg = e.target.closest(".del-grade"); if (dg && confirm("حذف الصف ده؟")) dg.closest(".grade-row").remove();
    });
    box.addEventListener("change", (e) => { if (e.target.matches("[data-perk]")) e.target.parentElement.classList.toggle("on", e.target.checked); });
    box.addEventListener("click", (e) => { const d = e.target.closest(".del-method"); if (d) d.closest(".method").remove(); });
    $("#saveSet").onclick = async (e) => {
      const plans = {};
      $$(".plan-edit", box).forEach((c) => { const k = c.dataset.plan, old = ST.plans[k] || {};
        plans[k] = { ...old, name: $("[data-f=name]", c).value.trim() || old.name || "باقة", price: $("[data-f=price]", c).value === "" ? "" : Number($("[data-f=price]", c).value),
          features: $("[data-f=features]", c).value.split("\n").map((x) => x.trim()).filter(Boolean), popular: $("input[name=popular]", c).checked,
          perks: Object.fromEntries($$("[data-perk]", c).map((i) => [i.dataset.perk, i.checked])) }; });
      const grades = $$(".grade-row", box).map((r) => ({ id: r.dataset.id, name: $("input", r).value.trim() })).filter((g) => g.name);
      const categories = $("#catList").value.split("\n").map((x) => x.trim()).filter(Boolean);
      const durations = Object.fromEntries($$("[data-dur]", box).map((i) => [i.dataset.dur, Number(i.value) || 0]));
      const methods = $$(".method", box).map((r) => ({ label: $("[data-m=label]", r).value.trim(), details: $("[data-m=details]", r).value.trim() })).filter((x) => x.label);
      e.target.disabled = true;
      const social = Object.fromEntries($$("[data-soc]", box).map((i) => [i.dataset.soc, i.value.trim()]));
      try { ST = await saveSettings({ social, currency: $("#sCur").value.trim() || "جنيه", whatsapp: $("#sWa").value.replace(/\D/g, ""), plans, grades, categories, durations, payment: { instructions: $("#sInstr").value.trim(), methods },
          ai: { enabled: $("#aiOn").checked, dailyLimit: Number($("#aiLimit").value) || 40, extra: $("#aiExtra").value.trim() } });
        toast("تم حفظ الإعدادات، وظهرت على الموقع ✓"); confetti(60); renderFinance(); } catch (err) { toast(err.message, "err"); } finally { e.target.disabled = false; }
    };
  }
  function gradeRow(g) { return `<div class="grade-row" data-id="${esc(g.id)}"><input value="${esc(g.name)}" placeholder="اسم الصف"><button type="button" class="btn sm danger del-grade"><i class="fa-solid fa-trash"></i></button></div>`; }
  function methodRow(m) {
    return `<div class="method"><div class="row"><div class="field"><label>طريقة الدفع</label><input data-m="label" value="${esc(m.label || "")}" placeholder="مثال: فودافون كاش / إنستاباي / تحويل بنكي"></div>
      <div class="field"><label>البيانات (اسم المستفيد، الآيبان، الرقم...)</label><textarea data-m="details" rows="2">${esc(m.details || "")}</textarea></div></div>
      <button type="button" class="btn sm danger del-method"><i class="fa-solid fa-trash"></i> حذف</button></div>`;
  }
  renderSettings();

  // ===================================================== فريق العمل والصلاحيات
  async function renderStaff() {
    const box = $("#staffBox"); if (!box) return;
    S.staff = await db.list("staff").catch(() => []);
    box.innerHTML = `
      <div class="staff-card owner"><div class="av"><i class="fa-solid fa-crown"></i></div><div><h4>${owner ? esc(user.email) : "صاحب المنصة"}</h4><small>السوبر أدمن • كل الصلاحيات (ثابت)</small></div></div>
      ${S.staff.map((m) => `<div class="staff-card"><div class="av">${esc((m.name || m.email)[0])}</div>
        <div style="flex:1"><h4>${esc(m.name || "")} <small class="muted ltr-inline">${esc(m.email)}</small></h4>
        <div class="perm-chips">${Object.entries(PERMS).map(([k, v]) => `<label class="chipbox ${m.perms?.[k] ? "on" : ""}"><input type="checkbox" data-perm="${k}" data-email="${esc(m.id)}" ${m.perms?.[k] ? "checked" : ""}> ${v}</label>`).join("")}</div></div>
        <div class="staff-act"><span class="pill gold">${esc(ROLES[m.role]?.name || "مخصص")}</span><button class="btn sm danger" data-delstaff="${esc(m.id)}"><i class="fa-solid fa-user-minus"></i></button></div></div>`).join("")}
      <form class="card" id="addStaff" style="margin-top:1.2rem"><h3><i class="fa-solid fa-user-plus gold"></i> إضافة عضو للفريق</h3>
        <div class="row"><div class="field"><label>الاسم</label><input name="name" required></div><div class="field"><label>البريد الإلكتروني</label><input name="email" type="email" class="ltr" required></div>
        <div class="field"><label>الدور</label><select name="role">${Object.entries(ROLES).map(([k, r]) => `<option value="${k}">${r.name}</option>`).join("")}</select></div></div>
        <p class="muted" id="rolePerms"></p>
        <p class="muted"><i class="fa-solid fa-circle-info"></i> بعد الإضافة، يسجّل العضو من صفحة «حساب جديد» بنفس البريد، وهيدخل على لوحة التحكم بصلاحياته بس.</p>
        <button class="btn shine">إضافة</button></form>`;
    const f = $("#addStaff"), showRole = () => ($("#rolePerms").textContent = "الصلاحيات: " + ROLES[f.role.value].perms.map((p) => PERMS[p]).join("، "));
    f.role.onchange = showRole; showRole();
    f.onsubmit = async (e) => { e.preventDefault(); const email = f.email.value.trim().toLowerCase();
      if (owner && email === user.email.toLowerCase()) return toast("ده حساب السوبر أدمن بالفعل", "err");
      try { await db.set("staff", { email, name: f.name.value.trim(), role: f.role.value, perms: Object.fromEntries(ROLES[f.role.value].perms.map((p) => [p, true])), createdAt: new Date().toISOString(), by: user.email }, email);
        toast("تمت الإضافة ✓"); renderStaff(); } catch (err) { toast(err.message, "err"); } };
  }
  if ($("#staffBox")) {
    document.addEventListener("change", async (e) => {
      const c = e.target.closest("[data-perm]"); if (!c) return;
      const m = S.staff.find((x) => x.id === c.dataset.email), perms2 = { ...(m.perms || {}), [c.dataset.perm]: c.checked };
      try { await db.update("staff", m.id, { perms: perms2, role: "custom" }); m.perms = perms2; m.role = "custom"; c.parentElement.classList.toggle("on", c.checked); toast("تم تحديث الصلاحية"); }
      catch (err) { c.checked = !c.checked; toast(err.message, "err"); }
    });
    document.addEventListener("click", async (e) => {
      const d = e.target.closest("[data-delstaff]"); if (!d) return;
      if (!confirm("إزالة هذا العضو من فريق العمل؟ مش هيقدر يدخل لوحة التحكم تاني.")) return;
      await db.remove("staff", d.dataset.delstaff); renderStaff(); toast("تمت الإزالة");
    });
    renderStaff();
  }
  return { renderRequests, renderFinance };
}
