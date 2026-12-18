// إعدادات الموقع القابلة للتعديل من لوحة السوبر أدمن (مستند settings/site)
import { db } from "./db.js";
import { PLANS, CURRENCY, WHATSAPP } from "./config.js";

export const PERMS = {
  students: "عرض الطلاب ونتائجهم",
  subs: "تفعيل الاشتراكات وطلبات الدفع",
  content: "الدروس والمذكرات واللايف والاستوديو",
  exams: "الاختبارات والواجبات",
  messages: "الرسائل مع الطلاب وأولياء الأمور",
  finance: "الماليات (إيرادات ومصروفات)",
  settings: "إعدادات الموقع والباقات والدفع",
  staff: "إدارة فريق العمل والصلاحيات",
};
export const ROLES = {
  admin: { name: "مدير", perms: Object.keys(PERMS) },
  teacher: { name: "معلم", perms: ["content", "exams", "students", "messages"] },
  assistant: { name: "مساعد", perms: ["students", "subs", "messages"] },
  accountant: { name: "محاسب", perms: ["finance", "subs", "students"] },
};
export const ALL_PERMS = Object.fromEntries(Object.keys(PERMS).map((k) => [k, true]));

// مميزات يمكن ربطها بكل باقة
export const PERKS = { live: "حصص البث المباشر", notes: "المذكرات", homework: "الواجبات", ai: "المساعد الذكي", messages: "مراسلة المعلم" };
export const DEFAULT_GRADES = [
  { id: "g7", name: "الأول الإعدادي" }, { id: "g8", name: "الثاني الإعدادي" }, { id: "g9", name: "الثالث الإعدادي" },
  { id: "g10", name: "الأول بكالوريا" }, { id: "g11", name: "الثاني بكالوريا" }, { id: "g12", name: "الثالث بكالوريا" },
];
export const DEFAULT_CATEGORIES = ["قواعد Grammar", "مفردات Vocabulary", "قراءة Reading", "كتابة Writing", "استماع Listening", "مراجعة وامتحانات"];
const DEFAULT_PERKS = { 1: { homework: true, messages: true }, 2: { live: true, notes: true, homework: true, ai: true, messages: true }, 3: { live: true, notes: true, homework: true, ai: true, messages: true } };

export const DEFAULTS = {
  grades: DEFAULT_GRADES,
  categories: DEFAULT_CATEGORIES,
  currency: CURRENCY,
  whatsapp: WHATSAPP,
  plans: JSON.parse(JSON.stringify(PLANS)),
  durations: { 1: 0, 3: 10, 6: 15, 12: 20 }, // نسبة الخصم حسب عدد الشهور
  // روابط السوشيال ميديا اللي بتظهر في آخر الصفحة الرئيسية (الفاضي مش بيظهر)
  social: { whatsapp: "201097388179", facebook: "https://www.facebook.com/profile.php?id=100076303531675", youtube: "https://youtube.com/@awaadsyam", instagram: "", tiktok: "" },
  payment: {
    instructions: "حوّل قيمة الاشتراك على إحدى طرق الدفع، وارفع صورة الإيصال، وهيتم تفعيل اشتراكك خلال 24 ساعة.",
    methods: [],
  },
};

let cache = null;
export async function getSettings(force = false) {
  if (cache && !force) return cache;
  let s = null;
  try { s = await db.get("settings", "site"); } catch {}
  cache = { ...DEFAULTS, ...(s || {}) };
  cache.plans = s?.plans && Object.keys(s.plans).length ? s.plans : DEFAULTS.plans;
  Object.entries(cache.plans).forEach(([k, p]) => { if (!p.perks) p.perks = { ...(DEFAULT_PERKS[k] || DEFAULT_PERKS[3]) }; });
  cache.grades = (s?.grades?.length ? s.grades : DEFAULT_GRADES).map((g) => ({ ...g, name: g.name.replace(/^(الأول|الثاني|الثالث) الثانوي$/, "$1 بكالوريا") }));
  cache.categories = s?.categories?.length ? s.categories : DEFAULT_CATEGORIES;
  cache.durations = { ...DEFAULTS.durations, ...(s?.durations || {}) };
  cache.payment = { ...DEFAULTS.payment, ...(s?.payment || {}) };
  cache.social = { ...DEFAULTS.social, ...(s?.social || {}) };
  globalThis.__PLANS = cache.plans;
  return cache;
}
export const SOCIALS = [
  ["whatsapp", "واتساب", "fa-whatsapp", "رقم الواتساب (مثال 01097388179)"],
  ["facebook", "فيسبوك", "fa-facebook-f", "رابط صفحة الفيسبوك"],
  ["youtube", "يوتيوب", "fa-youtube", "رابط قناة اليوتيوب"],
  ["instagram", "إنستجرام", "fa-instagram", "رابط حساب الإنستجرام"],
  ["tiktok", "تيك توك", "fa-tiktok", "رابط حساب التيك توك"],
];
// تحويل رقم الواتساب المصري لصيغة دولية: 010… → 2010…
export const waNumber = (v) => { let d = String(v || "").replace(/[٠-٩]/g, (c) => "٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/\D/g, ""); if (d.startsWith("00")) d = d.slice(2); if (d.startsWith("0")) d = "2" + d; return d; };
export function socialLinks(SET) {
  const s = SET.social || {};
  return SOCIALS.map(([k, name, icon]) => { let v = (s[k] || "").trim(); if (!v) return null;
    const href = k === "whatsapp" ? `https://wa.me/${waNumber(v)}` : /^https?:\/\//.test(v) ? v : "https://" + v;
    return { k, name, icon, href }; }).filter(Boolean);
}
export async function saveSettings(patch) {
  const cur = await getSettings(true);
  const next = { ...cur, ...patch, updatedAt: new Date().toISOString() };
  await db.set("settings", next, "site"); cache = next; globalThis.__PLANS = next.plans; return next;
}

// سعر مدة معيّنة بعد الخصم
export function priceFor(settings, plan, months) {
  const p = Number(settings.plans?.[plan]?.price) || 0, d = Number(settings.durations?.[months]) || 0;
  return Math.round(p * months * (1 - d / 100));
}
export const money = (n, cur) => `${Number(n || 0).toLocaleString("ar-EG")} ${cur || ""}`.trim();

// ---------------------------------------------------------------- الصفوف والباقات
export const gradeName = (S, id) => S.grades.find((g) => g.id === id)?.name || "";
// معرّف صف الطالب (يدعم الحسابات القديمة اللي محفوظ فيها اسم الصف بس)
export function studentGradeId(S, profile) {
  if (!profile) return "";
  if (profile.gradeId) return profile.gradeId;
  const n = (profile.grade || "").replace("المتوسط", "الإعدادي").replace("الثانوي", "بكالوريا");
  return S.grades.find((g) => g.name === n)?.id || "";
}
// هل العنصر موجّه لصف الطالب؟ (بدون صفوف محددة = للجميع)
export const forGrade = (item, gid) => !item.grades?.length || item.grades.includes(gid);
// هل باقة الطالب فيها الميزة دي؟
export const hasPerk = (S, level, perk) => !!level && !!S.plans?.[level]?.perks?.[perk];
export const gradeChips = (S, ids) => (ids?.length ? ids.map((i) => `<span class="pill gchip">${gradeName(S, i)}</span>`).join(" ") : '<span class="pill">كل الصفوف</span>');

// ---------------- الوحدات: كل وحدة فيها فيديوهات شرح + ملزمة PDF + واجب + امتحان
export const sortUnits = (units) => [...units].sort((a, b) => (a.order || 0) - (b.order || 0) || (a.code || "").localeCompare(b.code || "", "en", { numeric: true }));
// العنصر تبع أنهي وحدة؟ (unitId، أو اسم الوحدة القديم المكتوب نصًا)
export const unitIdOf = (units, x) => (x.unitId && units.some((u) => u.id === x.unitId) ? x.unitId : units.find((u) => u.code && u.code === x.unit)?.id || "");
export const unitLabel = (u) => (u ? [u.code, u.title].filter(Boolean).join(" — ") : "");
