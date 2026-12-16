// طبقة البيانات: Firebase عند وجود الإعدادات، ووضع تجريبي (localStorage) عند غيابها
import { firebaseConfig, TEACHER_EMAILS, RECAPTCHA_SITE_KEY } from "./config.js";

export const FB_VER = "12.19.0";
export const DEMO = !firebaseConfig.apiKey || !firebaseConfig.projectId;
const teacherEmails = TEACHER_EMAILS.map((e) => e.trim().toLowerCase()).concat(DEMO ? ["teacher@demo.com"] : []);
export const isTeacherEmail = (email) => !!email && teacherEmails.includes(email.toLowerCase());

// ---------------------------------------------------------------- Firebase
let fb = null;
async function firebase() {
  if (fb) return fb;
  const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
  const [appM, authM, fsM] = await Promise.all([
    import(base + "firebase-app.js"),
    import(base + "firebase-auth.js"),
    import(base + "firebase-firestore.js"),
  ]);
  const app = appM.initializeApp(firebaseConfig);
  if (RECAPTCHA_SITE_KEY) {
    try { const ac = await import(base + "firebase-app-check.js"); ac.initializeAppCheck(app, { provider: new ac.ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true }); }
    catch (e) { console.warn("App Check", e); }
  }
  const auth = authM.getAuth(app);
  const store = fsM.getFirestore(app);
  const ready = new Promise((res) => { const off = authM.onAuthStateChanged(auth, (u) => { off(); res(u); }); });
  fb = { authM, fsM, auth, store, ready, app };
  return fb;
}
export { firebase as getFirebase };
const fbUser = (u) => (u ? { id: u.uid, email: u.email, name: u.displayName || "" } : null);
const fbErr = (e) => {
  const m = {
    "auth/invalid-credential": "البريد أو كلمة المرور غير صحيحة",
    "auth/wrong-password": "البريد أو كلمة المرور غير صحيحة",
    "auth/user-not-found": "لا يوجد حساب بهذا البريد",
    "auth/email-already-in-use": "هذا البريد مسجّل بالفعل",
    "auth/weak-password": "كلمة المرور يجب ألا تقل عن 6 أحرف",
    "auth/invalid-email": "صيغة البريد غير صحيحة",
    "auth/too-many-requests": "محاولات كثيرة، حاول بعد قليل",
    "permission-denied": "ليس لديك صلاحية لهذه العملية",
  };
  return new Error(m[e.code] || e.message);
};

// ---------------------------------------------------------------- Demo
const KEY = "awad_demo_v7";
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
function seed() {
  const now = Date.now(), day = 864e5;
  const iso = (d) => new Date(now + d).toISOString();
  const users = [
    { id: "t1", email: "teacher@demo.com", password: "123456", name: "مستر عواد صيام" },
    { id: "s1", email: "student@demo.com", password: "123456", name: "أحمد محمد" },
    { id: "p1", email: "parent@demo.com", password: "123456", name: "محمد علي" },
    { id: "a1", email: "assistant@demo.com", password: "123456", name: "سعيد المساعد" },
  ];
  const mAgo = (m, d = 5) => { const x = new Date(); x.setMonth(x.getMonth() - m); x.setDate(d); return x.toISOString(); };
  const lessons = [
    ["Unit 1", 1, "Present Simple vs Present Continuous", 1],
    ["Unit 1", 2, "Vocabulary: Daily Routines", 1],
    ["Unit 1", 3, "Reading Skills: Skimming & Scanning", 2],
    ["Unit 2", 1, "Present Perfect", 1],
    ["Unit 2", 2, "Present Perfect vs Past Simple", 2],
    ["Unit 2", 3, "Writing: An Informal Email", 3],
  ].map(([unit, order, title, minPlan], i) => ({ id: "l" + (i + 1), unit, order, title, minPlan, duration: "15 دقيقة", description: "شرح مبسّط مع أمثلة وتدريبات.", videoUrl: "https://www.youtube.com/watch?v=ysz5S6PUM-U" }));
  const questions = [
    { type: "mcq", text: "She ___ to school every day.", options: ["go", "goes", "going", "gone"], answer: 1, explain: "مع he/she/it نضيف s للفعل في المضارع البسيط." },
    { type: "mcq", text: "Look! It ___ now.", options: ["rains", "rain", "is raining", "rained"], answer: 2, explain: "Look و now تدلان على المضارع المستمر." },
    { type: "tf", text: "\"I am knowing the answer\" is correct.", answer: false, explain: "الفعل know لا يأتي في صيغة الاستمرار." },
    { type: "fill", text: "They ___ (play) football at the moment.", answer: "are playing", explain: "at the moment = مضارع مستمر." },
  ];
  return {
    users,
    session: null,
    profiles: [
      { id: "s1", name: "أحمد محمد", phone: "01000000001", role: "student", grade: "الأول بكالوريا", gradeId: "g10", parentId: "p1", createdAt: iso(-20 * day) },
      { id: "p1", name: "محمد علي", phone: "01000000002", role: "parent", createdAt: iso(-20 * day) },
    ],
    subscriptions: [{ id: "s1", plan: 2, expiresAt: iso(25 * day), updatedAt: iso(-5 * day) }],
    lessons,
    units: [
      { id: "u1", code: "Unit 1", title: "Hello Again!", order: 1, grades: [], description: "Present simple & continuous + writing a paragraph", createdAt: iso(-30 * day) },
      { id: "u2", code: "Unit 2", title: "Healthy Life", order: 2, grades: [], createdAt: iso(-20 * day) },
    ],
    exams: [
      { id: "e1", title: "امتحان Unit 1", unit: "Unit 1", unitId: "u1", maxAttempts: 2, showAnswers: true, minPlan: 1, durationMin: 10, questions: JSON.stringify(questions) },
      { id: "e2", title: "امتحان شامل تجريبي", unit: "شامل", minPlan: 2, durationMin: 20, questions: JSON.stringify(questions.slice(0, 3)) },
    ],
    notes: [
      { id: "n1", title: "ملزمة Unit 1", unit: "Unit 1", unitId: "u1", minPlan: 2, fileUrl: "" },
      { id: "n2", title: "ملزمة Unit 2", unit: "Unit 2", unitId: "u2", minPlan: 2, fileUrl: "" },
    ],
    live: [
      { id: "v1", title: "حصة المراجعة الليلية", startsAt: iso(2 * day), link: "https://meet.google.com/", recordingUrl: "", minPlan: 2 },
      { id: "v2", title: "حل أسئلة Unit 1", startsAt: iso(-3 * day), link: "", recordingUrl: "https://www.youtube.com/watch?v=ysz5S6PUM-U", minPlan: 2 },
    ],
    progress: [
      { id: "s1_l1", studentId: "s1", parentId: "p1", lessonId: "l1", watchedAt: iso(-4 * day) },
      { id: "s1_l2", studentId: "s1", parentId: "p1", lessonId: "l2", watchedAt: iso(-2 * day) },
    ],
    settings: [{ id: "site", currency: "جنيه", whatsapp: "201000000000",
      plans: { 1: { key: "basic", name: "الأساسية", price: 250, features: ["فيديوهات الشرح المسجّلة", "اختبارات الدروس بتصحيح فوري", "لوحة متابعة الطالب", "حساب ولي الأمر"] },
               2: { key: "gold", name: "الذهبية", price: 350, popular: true, features: ["كل مميزات الأساسية", "حصص البث المباشر", "المذكرات الرقمية", "تسجيلات اللايف"] },
               3: { key: "vip", name: "VIP", price: 500, features: ["كل مميزات الذهبية", "مذكرة مطبوعة", "متابعة شخصية من المستر", "أولوية الرد على الأسئلة"] } },
      durations: { 1: 0, 3: 10, 6: 15, 12: 20 },
      payment: { instructions: "حوّل قيمة الاشتراك على إحدى طرق الدفع، وارفع صورة الإيصال، وهيتم تفعيل اشتراكك خلال 24 ساعة.",
        methods: [{ label: "فودافون كاش", details: "010xxxxxxxx\nباسم: عواد صيام" }, { label: "إنستاباي InstaPay", details: "awaadsyam@instapay" }] } }],
    staff: [{ id: "assistant@demo.com", email: "assistant@demo.com", name: "سعيد المساعد", role: "assistant", perms: { students: true, subs: true }, createdAt: iso(-10 * day) }],
    payments: [
      { id: "pay1", studentId: "s1", studentName: "أحمد محمد", amount: 350, method: "فودافون كاش", plan: 2, months: 1, date: mAgo(2), note: "" },
      { id: "pay2", studentId: "s1", studentName: "أحمد محمد", amount: 350, method: "فودافون كاش", plan: 2, months: 1, date: mAgo(1), note: "" },
      { id: "pay3", studentId: "s1", studentName: "أحمد محمد", amount: 350, method: "إنستاباي InstaPay", plan: 2, months: 1, date: iso(-5 * day), note: "" },
      { id: "pay4", studentId: "x", studentName: "طالب سابق", amount: 500, method: "نقدي", plan: 3, months: 1, date: mAgo(3), note: "" },
    ],
    expenses: [
      { id: "ex1", title: "اشتراك Zoom", category: "اشتراكات وبرامج", amount: 300, date: mAgo(1, 2), note: "" },
      { id: "ex2", title: "إعلانات إنستجرام", category: "تسويق", amount: 1000, date: iso(-3 * day), note: "" },
    ],
    payRequests: [{ id: "rq1", studentId: "s1", studentName: "أحمد محمد", phone: "01000000001", parentId: "p1", plan: 3, months: 3, amount: 1350, method: "فودافون كاش", receiptUrl: "", note: "ترقية لباقة VIP", status: "pending", createdAt: iso(-0.2 * day) }],
    homework: [{ id: "h1", title: "واجب Unit 1: Writing & Grammar", unit: "Unit 1", minPlan: 1, category: "كتابة Writing", grades: ["g10", "g11"], dueAt: iso(3 * day), instructions: "حل الأسئلة واكتب الفقرة بعناية.", createdAt: iso(-1 * day),
      questions: JSON.stringify([
        { type: "correct", text: "She don't like coffee.", answer: "She doesn't like coffee.", points: 2 },
        { type: "transform", text: "He plays football.", instruction: "Make it negative", answer: "He doesn't play football.|He does not play football.", points: 2 },
        { type: "mcq", text: "I ___ my homework already.", options: ["have finished", "finish", "finishing"], answer: 0, points: 1 },
        { type: "paragraph", text: "My favourite hobby", minWords: 60, maxWords: 100, hints: "what – when – why – how you feel", rubric: "Grammar 4, Vocabulary 3, Organisation 3", points: 10 },
      ]) }],
    homeworkSubs: [],
    conversations: [{ id: "s1", userId: "s1", userName: "أحمد محمد", role: "student", phone: "01000000001", grade: "الأول بكالوريا", lastText: "تمام يا أحمد، راجع الدرس وقولّي", lastAt: iso(-0.1 * day), lastFrom: "teacher", readUserAt: iso(-0.5 * day), readTeacherAt: iso(-0.1 * day) }],
    "conversations/s1/msgs": [
      { id: "m1", from: "user", name: "أحمد محمد", text: "مستر، مش فاهم الفرق بين Present Perfect و Past Simple", at: iso(-0.2 * day) },
      { id: "m2", from: "teacher", name: "مستر عواد صيام", text: "تمام يا أحمد، راجع الدرس وقولّي", at: iso(-0.1 * day) },
    ],
    results: [{ id: "r1", studentId: "s1", parentId: "p1", examId: "e1", examTitle: "اختبار الوحدة الأولى", score: 3, total: 4, answers: "[]", createdAt: iso(-1 * day) }],
  };
}
const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d) return d; } catch {} const d = seed(); save(d); return d; };
const RT = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("awad_rt") : null;
const rtListeners = new Set();
const fire = () => rtListeners.forEach((f) => { try { f(); } catch {} });
if (RT) RT.onmessage = fire;
const save = (d) => { localStorage.setItem(KEY, JSON.stringify(d)); RT?.postMessage(1); setTimeout(fire, 0); };
const delay = (v) => new Promise((r) => setTimeout(() => r(v), 60));
const pub = (u) => ({ id: u.id, email: u.email, name: u.name });

// ---------------------------------------------------------------- API
export const db = {
  async me() {
    if (DEMO) { const d = load(); const sid = sessionStorage.getItem("awad_demo_sess") || d.session; const u = d.users.find((x) => x.id === sid); return delay(u ? pub(u) : null); }
    const f = await firebase(); await f.ready; return fbUser(f.auth.currentUser);
  },
  async login(email, password) {
    email = email.trim().toLowerCase();
    if (DEMO) {
      const d = load(); const u = d.users.find((x) => x.email === email && x.password === password);
      if (!u) throw new Error("البريد أو كلمة المرور غير صحيحة");
      d.session = u.id; save(d); sessionStorage.setItem("awad_demo_sess", u.id); return pub(u);
    }
    const f = await firebase();
    try { const c = await f.authM.signInWithEmailAndPassword(f.auth, email, password); return fbUser(c.user); } catch (e) { throw fbErr(e); }
  },
  async register(name, email, password) {
    email = email.trim().toLowerCase();
    if (DEMO) {
      const d = load();
      if (d.users.some((x) => x.email === email)) throw new Error("هذا البريد مسجّل بالفعل");
      if (password.length < 6) throw new Error("كلمة المرور يجب ألا تقل عن 6 أحرف");
      const u = { id: uid(), email, password, name }; d.users.push(u); d.session = u.id; save(d); sessionStorage.setItem("awad_demo_sess", u.id); return pub(u);
    }
    const f = await firebase();
    try {
      const c = await f.authM.createUserWithEmailAndPassword(f.auth, email, password);
      await f.authM.updateProfile(c.user, { displayName: name });
      return { ...fbUser(c.user), name };
    } catch (e) { throw fbErr(e); }
  },
  async resetPassword(email) {
    if (DEMO) throw new Error("استعادة كلمة المرور تعمل بعد ربط Firebase");
    const f = await firebase();
    try { await f.authM.sendPasswordResetEmail(f.auth, email.trim()); } catch (e) { throw fbErr(e); }
  },
  async logout() {
    if (DEMO) { const d = load(); d.session = null; save(d); sessionStorage.removeItem("awad_demo_sess"); return; }
    const f = await firebase(); await f.authM.signOut(f.auth);
  },

  // where: { field: value } — مساواة فقط
  async list(col, where = {}) {
    if (DEMO) { const d = load(); return delay((d[col] || []).filter((x) => Object.entries(where).every(([k, v]) => x[k] === v))); }
    const f = await firebase(); const { collection, query, where: w, getDocs } = f.fsM;
    try {
      const q = query(collection(f.store, col), ...Object.entries(where).map(([k, v]) => w(k, "==", v)));
      const snap = await getDocs(q); return snap.docs.map((s) => ({ id: s.id, ...s.data() }));
    } catch (e) { throw fbErr(e); }
  },
  async get(col, id) {
    if (DEMO) { const d = load(); return delay((d[col] || []).find((x) => x.id === id) || null); }
    const f = await firebase(); const { doc, getDoc } = f.fsM;
    try { const s = await getDoc(doc(f.store, col, id)); return s.exists() ? { id: s.id, ...s.data() } : null; }
    catch (e) { if (e.code === "permission-denied") return null; throw fbErr(e); }
  },
  // id اختياري؛ إن وُجد يُكتب المستند بهذا المعرّف (استبدال كامل)
  async set(col, data, id) {
    const clean = Object.fromEntries(Object.entries(data).filter(([k, v]) => k !== "id" && v !== undefined));
    if (DEMO) {
      const d = load(); d[col] = d[col] || []; id = id || uid();
      const i = d[col].findIndex((x) => x.id === id); const doc = { id, ...clean };
      if (i >= 0) d[col][i] = doc; else d[col].push(doc); save(d); return delay(doc);
    }
    const f = await firebase(); const { doc, setDoc, addDoc, collection } = f.fsM;
    try {
      if (id) { await setDoc(doc(f.store, col, id), clean); return { id, ...clean }; }
      const r = await addDoc(collection(f.store, col), clean); return { id: r.id, ...clean };
    } catch (e) { throw fbErr(e); }
  },
  async update(col, id, data) {
    if (DEMO) { const d = load(); const x = (d[col] || []).find((y) => y.id === id); if (x) Object.assign(x, data); save(d); return delay(x); }
    const f = await firebase(); const { doc, updateDoc } = f.fsM;
    try { await updateDoc(doc(f.store, col, id), data); } catch (e) { throw fbErr(e); }
  },
  async remove(col, id) {
    if (DEMO) { const d = load(); d[col] = (d[col] || []).filter((x) => x.id !== id); save(d); return delay(); }
    const f = await firebase(); const { doc, deleteDoc } = f.fsM;
    try { await deleteDoc(doc(f.store, col, id)); } catch (e) { throw fbErr(e); }
  },
  // دمج حقول في مستند (ينشئه لو مش موجود)
  async merge(col, id, data) {
    if (DEMO) { const d = load(); d[col] = d[col] || []; const x = d[col].find((y) => y.id === id); if (x) Object.assign(x, data); else d[col].push({ id, ...data }); save(d); return; }
    const f = await firebase(); const { doc, setDoc } = f.fsM;
    try { await setDoc(doc(f.store, col, id), data, { merge: true }); } catch (e) { throw fbErr(e); }
  },
  // متابعة لحظية لمجموعة (مساواة فقط)؛ يعيد دالة الإلغاء
  async watch(col, where, cb) {
    if (DEMO) {
      let last = ""; const run = () => { const d = load(); const rows = (d[col] || []).filter((x) => Object.entries(where).every(([k, v]) => x[k] === v)); const j = JSON.stringify(rows); if (j !== last) { last = j; cb(rows); } };
      rtListeners.add(run); run(); return () => rtListeners.delete(run);
    }
    const f = await firebase(); const { collection, query, where: w, onSnapshot } = f.fsM;
    const q = query(collection(f.store, col), ...Object.entries(where).map(([k, v]) => w(k, "==", v)));
    return onSnapshot(q, (snap) => cb(snap.docs.map((s) => ({ id: s.id, ...s.data() }))), (e) => console.warn("watch", col, e));
  },
  async watchDoc(col, id, cb) {
    if (DEMO) {
      let last = ""; const run = () => { const x = (load()[col] || []).find((y) => y.id === id) || null; const j = JSON.stringify(x); if (j !== last) { last = j; cb(x); } };
      rtListeners.add(run); run(); return () => rtListeners.delete(run);
    }
    const f = await firebase(); const { doc, onSnapshot } = f.fsM;
    return onSnapshot(doc(f.store, col, id), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), (e) => console.warn("watchDoc", col, e));
  },
  resetDemo() { localStorage.removeItem(KEY); },
};
