// ===============================================================
//  إعدادات منصة مستر عواد صيام — عدّل هذا الملف فقط
// ===============================================================

// 1) إعدادات Firebase: انسخها من Firebase Console ← Project settings ← Your apps ← Web app
//    طالما الحقول فارغة، تعمل المنصة "بوضع تجريبي" ببيانات محفوظة في المتصفح فقط.
export const firebaseConfig = {
  apiKey: "AIzaSyALa2ukb2_Y_00u_fMzM13UY60PA2zuzhc",
  authDomain: "awaadsyam-d085a.firebaseapp.com",
  projectId: "awaadsyam-d085a",
  storageBucket: "awaadsyam-d085a.firebasestorage.app",
  messagingSenderId: "152476245116",
  appId: "1:152476245116:web:5c1a7085dcee5f14ed7df9",
};

// 2) بريد حساب المعلم (ومساعديه). أي حساب بهذا البريد يدخل على لوحة المعلم.
//    يجب كتابة نفس البريد في ملف firestore.rules أيضًا.
export const TEACHER_EMAILS = ["awaadsayam@gmail.com"];

// 3) رقم واتساب الاشتراك (بالصيغة الدولية بدون + أو أصفار، مثال: 201XXXXXXXXX). اتركه فارغًا لإخفاء الزر.
export const WHATSAPP = "";

// 4) الباقات وأسعارها الشهرية. اترك السعر فارغًا ليظهر "يُحدد قريبًا".
export const CURRENCY = "جنيه";
export const PLANS = {
  1: { key: "basic", name: "الأساسية", price: "", features: ["فيديوهات الشرح المسجّلة", "اختبارات الدروس بتصحيح فوري", "لوحة متابعة الطالب", "حساب ولي الأمر"] },
  2: { key: "gold",  name: "الذهبية",  price: "", popular: true, features: ["كل مميزات الأساسية", "حصص البث المباشر", "المذكرات الرقمية", "تسجيلات اللايف"] },
  3: { key: "vip",   name: "VIP",      price: "", features: ["كل مميزات الذهبية", "مذكرة مطبوعة", "متابعة شخصية من المستر", "أولوية الرد على الأسئلة"] },
};

// 5) المراحل الدراسية التي تظهر عند تسجيل الطالب
export const GRADES = ["الأول الإعدادي", "الثاني الإعدادي", "الثالث الإعدادي", "الأول بكالوريا", "الثاني بكالوريا", "الثالث بكالوريا"];

// 6) Cloudinary لتخزين الفيديوهات وعرضها من داخل المنصة (خطة مجانية بدون كارت)
//    cloudName و uploadPreset من لوحة Cloudinary. طالما فارغين، الفيديوهات تتحفظ على هذا الجهاز فقط (تجريبي).
//    logoId: معرّف صورة اللوجو المرفوعة على Cloudinary، وتُطبع على كل فيديو.
export const CLOUDINARY = { cloudName: "jynyhrjg", uploadPreset: "awaadsyam_upload", folder: "awaadsyam/lessons", logoId: "logo-awaadsyam" };

// 7) مفتاح reCAPTCHA v3 (عام) لحماية المساعد الذكي عبر Firebase App Check
export const RECAPTCHA_SITE_KEY = "6LeP90UuAAAAAIh2bbYEzYlA59Ch7xrV5vvx27dU"; // Fraud Defense (reCAPTCHA Enterprise)

// 8) خوادم TURN اختيارية للبث المباشر (لتحسين الاتصال على بعض شبكات الموبايل). مثال:
//    [{ urls: "turn:global.relay.metered.ca:80", username: "...", credential: "..." }]
export const TURN_SERVERS = [];
