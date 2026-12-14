// المساعد الذكي «Mr. Awad AI» — Gemini عبر Firebase AI Logic (الخطة المجانية)
import { DEMO, FB_VER, getFirebase, db } from "./db.js";
import { getSettings } from "./settings.js";
import { esc, toast } from "./ui.js";

const MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];

function systemPrompt({ name, grade, lessons, weak, extra }) {
  return `أنت "Mr. Awad AI"، المساعد الذكي لمنصة مستر عواد صيام لتعليم اللغة الإنجليزية.
- بتساعد الطالب ${name || ""}${grade ? ` (${grade})` : ""} يفهم الإنجليزية: القواعد، الكلمات، النطق، القراءة، الكتابة، وحل التمارين.
- اتكلم بالعربي البسيط الودود (لهجة قريبة من الطالب) واكتب الأمثلة والجمل الإنجليزية بالإنجليزية، وحط الترجمة لو مفيدة.
- اشرح خطوة بخطوة بأمثلة قصيرة، واستخدم نقاط وعناوين صغيرة، وخلي الرد مختصر ومركّز (غالبًا أقل من 200 كلمة) إلا لو الطالب طلب تفصيل.
- لو الطالب بعت جملة بالإنجليزية، صححها ووضّح الغلط بلطف.
- لو طلب أسئلة تدريب، اعمل أسئلة اختيار من متعدد ومتديش الإجابات غير لما يحاول أو يطلبها.
- متحلّش واجب أو امتحان بالنيابة عنه بشكل مباشر؛ ساعده يوصل للإجابة.
- شجّعه دايمًا، ولو السؤال بره الإنجليزية والدراسة، رجّعه بلطف للمذاكرة.
- لو مش متأكد من معلومة قول كده، ولو الموضوع محتاج المستر نفسه انصحه يسأله في اللايف.
${lessons?.length ? `- دروس المنصة الحالية: ${lessons.slice(0, 40).join(" | ")}. لو سؤاله مرتبط بدرس منها اقترح عليه يراجعه.` : ""}
${weak?.length ? `- اختبارات الطالب اللي درجته فيها ضعيفة: ${weak.join("، ")}. ركّز على تقويته فيها لو اتكلم عنها.` : ""}
${extra ? `- تعليمات إضافية من المستر: ${extra}` : ""}`;
}

// ---------------------------------------------------------------- الوضع التجريبي
const DEMO_REPLIES = [
  [/present perfect|المضارع التام/i, "**Present Perfect** = have/has + V3 ✅\n\nبنستخدمه لحاجة حصلت في الماضي وأثرها لسه موجود، أو من غير ما نحدد إمتى.\n\n- I **have finished** my homework. (خلّصت الواجب)\n- She **has visited** Egypt twice.\n\nكلمات بتيجي معاه: *already, yet, just, ever, never, since, for*\n\nتحب أعملك 3 أسئلة عليه؟ 💪"],
  [/أسئلة|سؤال|quiz|اختبر/i, "يلا بينا! 🎯\n\n1) She ___ to school every day.\n   a) go  b) goes  c) going\n\n2) They ___ football now.\n   a) play  b) are playing  c) played\n\n3) I have ___ my lunch.\n   a) eat  b) ate  c) eaten\n\nابعتلي إجاباتك وأنا أصححها 😉"],
  [/صحح|correct|غلط/i, "ابعتلي الجملة وأنا أصححها لك وأشرح الغلط ✍️"],
];
function demoReply(q) {
  const hit = DEMO_REPLIES.find(([r]) => r.test(q));
  return hit ? hit[1] : "أنا **Mr. Awad AI** 🤖 (الوضع التجريبي)\n\nبعد ربط المنصة بـ Firebase AI Logic هجاوبك على أي سؤال في الإنجليزية: قواعد، كلمات، تصحيح جمل، وأسئلة تدريب.\n\nجرّب تكتب: *اشرح لي Present Perfect* أو *اعمل لي أسئلة*";
}

// ---------------------------------------------------------------- الاتصال بـ Gemini
let modelCache = null;
async function getModel(sys) {
  if (modelCache) return modelCache;
  const f = await getFirebase();
  const AI = await import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-ai.js`);
  const ai = AI.getAI(f.app, { backend: new AI.GoogleAIBackend() });
  modelCache = MODELS.map((m) => AI.getGenerativeModel(ai, { model: m, systemInstruction: sys, generationConfig: { temperature: 0.6, maxOutputTokens: 1200 } }));
  return modelCache;
}

// ---------------------------------------------------------------- تنسيق بسيط للرد
function md(t) {
  let h = esc(t);
  h = h.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, "$1<i>$2</i>").replace(/`([^`]+)`/g, "<code>$1</code>");
  h = h.replace(/^#{1,3}\s*(.+)$/gm, "<h5>$1</h5>");
  h = h.replace(/^(?:[-•]\s+.+(?:\n|$))+/gm, (b) => `<ul>${b.trim().split("\n").map((l) => `<li>${l.replace(/^[-•]\s+/, "")}</li>`).join("")}</ul>`);
  return h.replace(/\n/g, "<br>").replace(/<\/(ul|h5)><br>/g, "</$1>");
}
const isLatin = (t) => (t.match(/[a-z]/gi) || []).length > (t.match(/[؀-ۿ]/g) || []).length;

// ---------------------------------------------------------------- الواجهة
export async function mountAssistant({ user, profile, lessons = [], results = [] }) {
  const SET = await getSettings();
  const cfg = { enabled: true, dailyLimit: 40, extra: "", ...(SET.ai || {}) };
  if (!cfg.enabled) return;
  const weak = [...new Set(results.filter((r) => r.total && r.score / r.total < 0.6).map((r) => r.examTitle))];
  const sys = systemPrompt({ name: profile?.name, grade: profile?.grade, lessons: lessons.map((l) => l.title), weak, extra: cfg.extra });
  const KEY = "awad_ai_" + user.id, DAY = "awad_ai_day_" + user.id;
  let hist = []; try { hist = JSON.parse(localStorage.getItem(KEY) || "[]").slice(-30); } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(hist.slice(-30))); } catch {} };
  const usage = () => { try { const d = JSON.parse(localStorage.getItem(DAY) || "{}"); return d.day === new Date().toDateString() ? d.n : 0; } catch { return 0; } };
  const bump = () => { try { localStorage.setItem(DAY, JSON.stringify({ day: new Date().toDateString(), n: usage() + 1 })); } catch {} };

  const root = document.createElement("div"); root.className = "ai-root";
  root.innerHTML = `
    <button class="ai-fab" aria-label="المساعد الذكي"><span class="ai-ring"></span><i class="fa-solid fa-robot"></i><span class="ai-tip">اسأل Mr. Awad AI</span></button>
    <div class="ai-panel" hidden>
      <div class="ai-head"><img src="assets/img/badge-192.png" alt=""><div><b>Mr. Awad AI</b><small><span class="dot"></span> مساعدك في الإنجليزية</small></div>
        <button class="ai-ic" data-act="clear" title="محادثة جديدة"><i class="fa-solid fa-rotate-right"></i></button><button class="ai-ic" data-act="close" title="إغلاق"><i class="fa-solid fa-xmark"></i></button></div>
      <div class="ai-msgs"></div>
      <div class="ai-chips">
        <button>اشرح لي Present Perfect</button><button>اعمل لي 5 أسئلة تدريب</button><button>صحّح جملتي</button><button>معنى كلمة وإزاي أنطقها</button><button>نصايح للمذاكرة</button>
      </div>
      <form class="ai-form"><button type="button" class="ai-ic mic" title="تحدّث"><i class="fa-solid fa-microphone"></i></button>
        <textarea rows="1" placeholder="اكتب سؤالك هنا…"></textarea><button class="ai-send" title="إرسال"><i class="fa-solid fa-paper-plane"></i></button></form>
      <div class="ai-foot">${DEMO ? "وضع تجريبي" : `متبقي لك اليوم <b class="left"></b> سؤال`} • الذكاء الاصطناعي ممكن يغلط، راجع المستر لو شاكك</div>
    </div>`;
  document.body.append(root);
  const $ = (s) => root.querySelector(s), panel = $(".ai-panel"), msgs = $(".ai-msgs"), ta = $("textarea");
  const updLeft = () => { const l = $(".left"); if (l) l.textContent = Math.max(0, cfg.dailyLimit - usage()); };

  const bubble = (role, text) => {
    const d = document.createElement("div"); d.className = "ai-msg " + role;
    d.innerHTML = role === "bot" ? `<img src="assets/img/badge-192.png" alt=""><div class="b">${md(text)}</div><button class="ai-say" title="استمع"><i class="fa-solid fa-volume-high"></i></button>` : `<div class="b">${esc(text)}</div>`;
    msgs.append(d); msgs.scrollTop = msgs.scrollHeight; return d;
  };
  const render = () => {
    msgs.innerHTML = "";
    bubble("bot", `أهلًا يا **${(profile?.name || "").split(" ")[0]}** 👋\nأنا **Mr. Awad AI**، مساعدك في الإنجليزية 24 ساعة.\nاسألني عن أي قاعدة، أو ابعتلي جملة أصححها، أو اطلب أسئلة تدريب 🎯`);
    hist.forEach((h) => bubble(h.role === "user" ? "user" : "bot", h.text));
    $(".ai-chips").hidden = hist.length > 0; updLeft();
  };
  render();

  const open = (v) => { panel.hidden = !v; root.classList.toggle("open", v); if (v) { ta.focus(); msgs.scrollTop = msgs.scrollHeight; } };
  $(".ai-fab").onclick = () => open(panel.hidden);
  root.addEventListener("click", (e) => {
    const a = e.target.closest("[data-act]");
    if (a?.dataset.act === "close") open(false);
    if (a?.dataset.act === "clear") { hist = []; save(); render(); }
    const chip = e.target.closest(".ai-chips button"); if (chip) { ta.value = chip.textContent; send(); }
    const say = e.target.closest(".ai-say");
    if (say && "speechSynthesis" in window) {
      speechSynthesis.cancel(); const t = say.parentElement.querySelector(".b").innerText;
      const u = new SpeechSynthesisUtterance(t); u.lang = isLatin(t) ? "en-US" : "ar-SA"; u.rate = 0.95; speechSynthesis.speak(u);
    }
  });
  ta.addEventListener("input", () => { ta.style.height = "auto"; ta.style.height = Math.min(120, ta.scrollHeight) + "px"; });
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
  $(".ai-form").onsubmit = (e) => { e.preventDefault(); send(); };

  // إدخال صوتي
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) $(".mic").hidden = true;
  else $(".mic").onclick = () => {
    const r = new SR(); r.lang = "ar-SA"; r.interimResults = true; $(".mic").classList.add("on");
    r.onresult = (e) => (ta.value = [...e.results].map((x) => x[0].transcript).join(""));
    r.onend = () => $(".mic").classList.remove("on"); r.onerror = () => $(".mic").classList.remove("on"); r.start();
  };

  let busy = false;
  async function send() {
    const q = ta.value.trim(); if (!q || busy) return;
    if (!DEMO && usage() >= cfg.dailyLimit) return toast("خلصت أسئلة النهارده، كمّل بكرة 🌙", "err");
    busy = true; ta.value = ""; ta.style.height = "auto"; $(".ai-chips").hidden = true;
    bubble("user", q);
    const d = bubble("bot", ""); const b = d.querySelector(".b"); b.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
    let out = "";
    try {
      if (DEMO) { out = demoReply(q); for (let i = 0; i <= out.length; i += 6) { b.innerHTML = md(out.slice(0, i)); msgs.scrollTop = msgs.scrollHeight; await new Promise((r) => setTimeout(r, 12)); } }
      else {
        const models = await getModel(sys);
        const history = hist.slice(-12).map((h) => ({ role: h.role === "user" ? "user" : "model", parts: [{ text: h.text }] }));
        let lastErr;
        for (const m of models) {
          try {
            const chat = m.startChat({ history }); const res = await chat.sendMessageStream(q);
            for await (const ch of res.stream) { out += ch.text(); b.innerHTML = md(out); msgs.scrollTop = msgs.scrollHeight; }
            lastErr = null; break;
          } catch (err) { lastErr = err; if (out) break; }
        }
        if (lastErr && !out) throw lastErr;
        bump(); updLeft();
      }
      hist.push({ role: "user", text: q }, { role: "bot", text: out }); save();
    } catch (err) {
      console.warn(err); b.innerHTML = "معلش، حصلت مشكلة في الاتصال 😕 جرّب تاني بعد شوية.";
    } finally { busy = false; }
  }
}

// ================================================================ التصحيح الذكي للأسئلة المفتوحة والمقالي
let gradeModels = null;
async function gradingModels() {
  if (gradeModels) return gradeModels;
  const f = await getFirebase();
  const AI = await import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-ai.js`);
  const ai = AI.getAI(f.app, { backend: new AI.GoogleAIBackend() });
  const sys = `You are a fair, encouraging English teacher grading Arab students' answers on an English-learning platform.
Return ONLY a JSON array. For each item: {"i": <same i>, "earned": <number from 0 to points, halves allowed>, "feedback": "<short feedback in simple Arabic (Egyptian-friendly), 1-3 sentences, mention the main mistakes>", "corrected": "<the corrected English answer/paragraph, or empty string if already correct>"}.
Rules:
- type "correct": the student must rewrite the sentence with the mistake fixed. Full points if the fix is right even if wording differs slightly from the expected answers; 0 if the mistake remains.
- type "transform" (Do as shown): full points only if the instruction is followed and the sentence is grammatical with the same meaning; partial for minor slips (spelling/punctuation).
- type "paragraph": grade on relevance to the topic, grammar, vocabulary, organisation/coherence, and length vs minWords/maxWords. Use the rubric if given. Be realistic for school students; don't give full marks to very short or off-topic text.
- Never give more than "points".`;
  gradeModels = ["gemini-3.5-flash", "gemini-3.5-flash-lite"].map((m) => AI.getGenerativeModel(ai, { model: m, systemInstruction: sys, generationConfig: { temperature: 0.2, responseMimeType: "application/json", maxOutputTokens: 4000 } }));
  return gradeModels;
}
function demoGrade(items) {
  return items.map((it) => {
    const w = (String(it.answer).match(/[A-Za-z'-]+/g) || []).length;
    if (it.type === "paragraph") { const r = Math.min(1, w / Math.max(40, it.minWords || 80)); return { i: it.i, earned: Math.round(it.points * (0.4 + 0.5 * r) * 2) / 2, feedback: `(وضع تجريبي) كتبت ${w} كلمة. بعد ربط المنصة، الذكاء الاصطناعي هيصحح القواعد والمفردات والتنظيم بالتفصيل.`, corrected: "" }; }
    return { i: it.i, earned: 0, feedback: "(وضع تجريبي) إجابتك مختلفة عن الإجابة النموذجية.", corrected: it.expected?.[0] || "" };
  });
}
export async function aiGrade(items) {
  if (!items.length) return [];
  if (DEMO) { await new Promise((r) => setTimeout(r, 700)); return demoGrade(items); }
  const models = await gradingModels();
  const prompt = "Grade these answers:\n" + JSON.stringify(items);
  let lastErr;
  for (const m of models) {
    try {
      const r = await m.generateContent(prompt); const t = r.response.text();
      const arr = JSON.parse(t.slice(t.indexOf("["), t.lastIndexOf("]") + 1));
      if (Array.isArray(arr)) return arr;
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error("AI grading failed");
}
