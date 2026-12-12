// إعدادات الموقع القابلة للتعديل من لوحة السوبر أدمن (مستند settings/site)
import { db } from "./db.js";
import { PLANS, CURRENCY, WHATSAPP } from "./config.js";

export const PERMS = {
  students: "عرض الطلاب ونتائجهم",
  subs: "تفعيل الاشتراكات وطلبات الدفع",
  content: "الدروس والمذكرات واللايف والاستوديو",
  exams: "الاختبارات",
  finance: "الماليات (إيرادات ومصروفات)",
  settings: "إعدادات الموقع والباقات والدفع",
  staff: "إدارة فريق العمل والصلاحيات",
};
export const ROLES = {
  admin: { name: "مدير", perms: Object.keys(PERMS) },
  teacher: { name: "معلم", perms: ["content", "exams", "students"] },
  assistant: { name: "مساعد", perms: ["students", "subs"] },
  accountant: { name: "محاسب", perms: ["finance", "subs", "students"] },
};
export const ALL_PERMS = Object.fromEntries(Object.keys(PERMS).map((k) => [k, true]));

export const DEFAULTS = {
  currency: CURRENCY,
  whatsapp: WHATSAPP,
  plans: JSON.parse(JSON.stringify(PLANS)),
  durations: { 1: 0, 3: 10, 6: 15, 12: 20 }, // نسبة الخصم حسب عدد الشهور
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
  cache.plans = { ...DEFAULTS.plans, ...(s?.plans || {}) };
  cache.durations = { ...DEFAULTS.durations, ...(s?.durations || {}) };
  cache.payment = { ...DEFAULTS.payment, ...(s?.payment || {}) };
  globalThis.__PLANS = cache.plans;
  return cache;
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
