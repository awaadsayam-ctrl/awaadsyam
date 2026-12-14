// محرّك الأسئلة: العرض، القراءة، التصحيح، والمحرر — مشترك بين الاختبارات والواجبات
import { esc } from "./ui.js";
import { aiGrade } from "./ai.js";

export const QTYPES = {
  mcq: "اختيار من متعدد",
  tf: "صح أو خطأ",
  fill: "أكمل الفراغ",
  correct: "Correct — صحّح الخطأ",
  transform: "Do as shown — أعد الصياغة",
  paragraph: "Paragraph — كتابة فقرة",
};
const DEF_POINTS = { paragraph: 10 };
export const pts = (q) => Number(q.points) || DEF_POINTS[q.type] || 1;
export const totalPoints = (Q) => Q.reduce((t, q) => t + pts(q), 0);

const norm = (s) => String(s ?? "").toLowerCase().replace(/[’`]/g, "'").replace(/[.!?,;:"]+/g, " ").replace(/\s+/g, " ").trim();
const alts = (a) => String(a ?? "").split(/\||\n/).map((x) => x.trim()).filter(Boolean);
const words = (t) => (String(t).trim().match(/[A-Za-z'’-]+/g) || []).length;

// ---------------------------------------------------------------- عرض السؤال للطالب
export function renderQuestion(q, i) {
  const head = `<span class="num">سؤال ${i + 1} • ${QTYPES[q.type] || ""} • ${pts(q)} ${pts(q) > 2 ? "درجات" : "درجة"}</span>`;
  let body = "";
  if (q.type === "mcq") body = `<h4>${esc(q.text)}</h4><div class="opts">${q.options.map((o, j) => `<label class="opt"><input type="radio" name="q${i}" value="${j}"> ${esc(o)}</label>`).join("")}</div>`;
  else if (q.type === "tf") body = `<h4>${esc(q.text)}</h4><div class="opts"><label class="opt"><input type="radio" name="q${i}" value="true"> True</label><label class="opt"><input type="radio" name="q${i}" value="false"> False</label></div>`;
  else if (q.type === "fill") body = `<h4>${esc(q.text)}</h4><input name="q${i}" class="ltr" autocomplete="off" placeholder="Type your answer">`;
  else if (q.type === "correct") body = `<p class="q-ins">Correct the mistake in the sentence:</p><h4>${esc(q.text)}</h4><input name="q${i}" class="ltr" autocomplete="off" placeholder="Write the correct sentence" value="">`;
  else if (q.type === "transform") body = `<p class="q-ins">Do as shown between brackets:</p><h4>${esc(q.text)} <span class="q-br">(${esc(q.instruction || "")})</span></h4><input name="q${i}" class="ltr" autocomplete="off" placeholder="Write your answer">`;
  else if (q.type === "paragraph") body = `<p class="q-ins">Write a paragraph${q.minWords ? ` of about ${q.minWords}${q.maxWords ? "–" + q.maxWords : ""} words` : ""} about:</p><h4>${esc(q.text)}</h4>
    ${q.hints ? `<p class="q-hint ltr">💡 ${esc(q.hints)}</p>` : ""}<textarea name="q${i}" class="ltr para" rows="8" placeholder="Start writing here…"></textarea><small class="wc muted" data-wc="${i}">0 words</small>`;
  return `<div class="q" data-i="${i}">${head}${body}<div class="fb"></div></div>`;
}
export function bindWordCount(root) {
  root.querySelectorAll("textarea.para").forEach((t) => t.addEventListener("input", () => { const el = root.querySelector(`[data-wc="${t.name.slice(1)}"]`); if (el) el.textContent = words(t.value) + " words"; }));
}
export function readAnswers(form, Q) {
  return Q.map((q, i) => {
    if (["mcq", "tf"].includes(q.type)) { const c = form.querySelector(`input[name=q${i}]:checked`); return c ? c.value : null; }
    return form.elements[`q${i}`]?.value ?? "";
  });
}

// ---------------------------------------------------------------- التصحيح
// يعيد [{earned, max, ok, feedback, corrected, ai}] — الأسئلة المفتوحة تتصحح بالذكاء الاصطناعي دفعة واحدة
export async function gradeAll(Q, answers, onAI) {
  const res = Q.map((q, i) => {
    const a = answers[i], max = pts(q);
    if (q.type === "mcq") { const ok = a !== null && Number(a) === Number(q.answer); return { earned: ok ? max : 0, max, ok }; }
    if (q.type === "tf") { const ok = a === String(q.answer); return { earned: ok ? max : 0, max, ok }; }
    if (!String(a || "").trim()) return { earned: 0, max, ok: false, feedback: "لم تتم الإجابة" };
    if (["fill", "correct", "transform"].includes(q.type)) {
      const ok = alts(q.answer).some((x) => norm(x) === norm(a));
      return ok ? { earned: max, max, ok: true } : { earned: 0, max, ok: false, pending: q.type !== "fill" }; // الفراغ: مطابقة فقط
    }
    return { earned: 0, max, ok: null, pending: true }; // paragraph
  });
  const pend = res.map((r, i) => (r.pending ? i : -1)).filter((i) => i >= 0);
  if (pend.length) {
    onAI && onAI(true);
    try {
      const items = pend.map((i) => ({ i, type: Q[i].type, question: Q[i].text, instruction: Q[i].instruction || "", expected: alts(Q[i].answer), rubric: Q[i].rubric || "", minWords: Q[i].minWords || 0, maxWords: Q[i].maxWords || 0, points: pts(Q[i]), answer: answers[i] }));
      const out = await aiGrade(items);
      out.forEach((o) => { const r = res[o.i]; if (!r) return; r.earned = Math.max(0, Math.min(r.max, Math.round((Number(o.earned) || 0) * 2) / 2)); r.ok = r.earned >= r.max * 0.99 ? true : r.earned > 0 ? "partial" : false; r.feedback = o.feedback || ""; r.corrected = o.corrected || ""; r.ai = true; r.pending = false; });
    } catch (e) { console.warn("AI grading", e); pend.forEach((i) => { res[i].feedback = "هيتم تصحيح الإجابة دي من المعلم"; res[i].needsTeacher = true; }); }
    onAI && onAI(false);
  }
  return res;
}

// عرض نتيجة كل سؤال بعد التسليم
export function showReview(root, Q, answers, res) {
  Q.forEach((q, i) => {
    const box = root.querySelector(`.q[data-i="${i}"]`); if (!box) return; const r = res[i];
    box.querySelectorAll("input,textarea").forEach((x) => (x.disabled = true));
    if (["mcq", "tf"].includes(q.type)) box.querySelectorAll(".opt").forEach((o) => { const v = o.querySelector("input").value; const right = q.type === "tf" ? v === String(q.answer) : Number(v) === Number(q.answer); if (right) o.classList.add("right"); else if (o.querySelector("input").checked) o.classList.add("wrong"); });
    const tag = r.ok === true ? "✅ إجابة صحيحة" : r.ok === "partial" ? "🟡 إجابة جزئية" : r.needsTeacher ? "⏳ في انتظار تصحيح المعلم" : "❌ إجابة غير صحيحة";
    const model = !r.ok && ["fill", "correct", "transform"].includes(q.type) && q.answer ? ` — الإجابة النموذجية: <b class="ltr-inline">${esc(alts(q.answer)[0])}</b>` : "";
    box.querySelector(".fb").innerHTML = `<div class="explain"><b>${tag}</b> <span class="pill gold">${r.earned} / ${r.max}</span>${model}
      ${r.ai ? `<div class="ai-fb"><i class="fa-solid fa-robot"></i> ${esc(r.feedback || "")}</div>` : r.feedback ? `<div>${esc(r.feedback)}</div>` : ""}
      ${r.corrected ? `<div class="corrected ltr"><b>Corrected version:</b> ${esc(r.corrected)}</div>` : ""}
      ${q.explain ? `<div>${esc(q.explain)}</div>` : ""}</div>`;
  });
}

// ---------------------------------------------------------------- محرر الأسئلة للمعلم
export function qEditor(q = { type: "mcq", text: "", options: ["", "", "", ""], answer: 0, explain: "" }) {
  const opts = q.type === "mcq" ? [...(q.options || []), "", "", "", ""].slice(0, Math.max(4, q.options?.length || 0)) : ["", "", "", ""];
  const show = (t) => (q.type === t ? "" : "hidden");
  const showAny = (...t) => (t.includes(q.type) ? "" : "hidden");
  const nm = "ans" + Math.random().toString(36).slice(2, 8);
  return `<div class="qedit"><div class="head"><select class="qtype" style="width:auto">${Object.entries(QTYPES).map(([k, v]) => `<option value="${k}" ${q.type === k ? "selected" : ""}>${v}</option>`).join("")}</select>
      <span class="qpts">الدرجة <input type="number" class="qpoints" min="0.5" step="0.5" value="${pts(q)}"></span>
      <button type="button" class="btn sm danger qdel"><i class="fa-solid fa-trash"></i></button></div>
    <div class="field"><input class="qtext ltr" placeholder="Question / sentence / topic" value="${esc(q.text || "")}"></div>
    <div class="t-mcq" ${show("mcq")}>${opts.map((o, j) => `<div class="optrow"><input type="radio" class="qans" name="${nm}" value="${j}" ${q.type === "mcq" && Number(q.answer) === j ? "checked" : ""} title="الإجابة الصحيحة"><input class="qopt ltr" placeholder="Option ${j + 1}" value="${esc(o)}"></div>`).join("")}<small class="muted">اختر الدائرة بجانب الإجابة الصحيحة</small></div>
    <div class="t-tf" ${show("tf")}><select class="qtf"><option value="true" ${q.answer === true ? "selected" : ""}>True (صح)</option><option value="false" ${q.answer === false ? "selected" : ""}>False (خطأ)</option></select></div>
    <div class="t-transform" ${show("transform")}><input class="qinstr ltr" placeholder="Instruction e.g. Make it negative / Use: although" value="${esc(q.instruction || "")}"></div>
    <div class="t-open" ${showAny("fill", "correct", "transform")}><textarea class="qanswer ltr" rows="2" placeholder="Model answer(s) — each accepted answer on a new line">${esc(["fill", "correct", "transform"].includes(q.type) ? alts(q.answer).join("\n") : "")}</textarea>
      <small class="muted">${q.type === "fill" ? "" : "لو إجابة الطالب مختلفة عن النموذجية، الذكاء الاصطناعي بيحكم إذا كانت صحيحة برضه."}</small></div>
    <div class="t-paragraph" ${show("paragraph")}><div class="row"><div class="field"><label>أقل عدد كلمات</label><input type="number" class="qmin" min="0" value="${q.minWords || 80}"></div><div class="field"><label>أقصى عدد كلمات</label><input type="number" class="qmax" min="0" value="${q.maxWords || 120}"></div></div>
      <input class="qhints ltr" placeholder="Hints / guide words (optional)" value="${esc(q.hints || "")}">
      <textarea class="qrubric" rows="2" placeholder="معايير التصحيح للذكاء الاصطناعي (اختياري): مثال: القواعد 4، المفردات 3، الترابط والتنظيم 3">${esc(q.rubric || "")}</textarea></div>
    <div class="field" style="margin:.6rem 0 0"><input class="qexp" placeholder="شرح الإجابة (اختياري)" value="${esc(q.explain || "")}"></div></div>`;
}
export function bindEditor(box) {
  box.addEventListener("change", (e) => {
    if (!e.target.classList.contains("qtype")) return; const qe = e.target.closest(".qedit"), t = e.target.value;
    qe.querySelector(".t-mcq").hidden = t !== "mcq"; qe.querySelector(".t-tf").hidden = t !== "tf"; qe.querySelector(".t-transform").hidden = t !== "transform";
    qe.querySelector(".t-open").hidden = !["fill", "correct", "transform"].includes(t); qe.querySelector(".t-paragraph").hidden = t !== "paragraph";
    qe.querySelector(".qpoints").value = DEF_POINTS[t] || 1;
  });
  box.addEventListener("click", (e) => { if (e.target.closest(".qdel")) e.target.closest(".qedit").remove(); });
}
export function readEditor(box) {
  return [...box.querySelectorAll(".qedit")].map((qe, i) => {
    const g = (s) => qe.querySelector(s), type = g(".qtype").value, text = g(".qtext").value.trim(), explain = g(".qexp").value.trim(), points = Number(g(".qpoints").value) || DEF_POINTS[type] || 1;
    if (!text) throw new Error(`اكتب نص السؤال ${i + 1}`);
    if (type === "mcq") {
      const all = [...qe.querySelectorAll(".qopt")].map((o) => o.value.trim()), options = all.filter(Boolean), c = g(".qans:checked");
      if (options.length < 2) throw new Error(`السؤال ${i + 1}: أدخل اختيارين على الأقل`);
      if (!c || !all[+c.value]) throw new Error(`السؤال ${i + 1}: حدد الإجابة الصحيحة`);
      return { type, text, options, answer: options.indexOf(all[+c.value]), explain, points };
    }
    if (type === "tf") return { type, text, answer: g(".qtf").value === "true", explain, points };
    if (type === "paragraph") return { type, text, minWords: +g(".qmin").value || 0, maxWords: +g(".qmax").value || 0, hints: g(".qhints").value.trim(), rubric: g(".qrubric").value.trim(), explain, points };
    const answer = g(".qanswer").value.split("\n").map((x) => x.trim()).filter(Boolean).join("|");
    if (!answer) throw new Error(`السؤال ${i + 1}: اكتب الإجابة النموذجية`);
    const o = { type, text, answer, explain, points };
    if (type === "transform") { o.instruction = g(".qinstr").value.trim(); if (!o.instruction) throw new Error(`السؤال ${i + 1}: اكتب المطلوب (Do as shown)`); }
    return o;
  });
}
