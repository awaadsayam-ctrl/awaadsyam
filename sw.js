// Service Worker لتطبيق منصة عواد صيام: يخلي المنصة تتثبت كتطبيق وتفتح بسرعة
// بيخزن ملفات الموقع نفسه بس (الصفحات والتصميم والأكواد)، ومش بيلمس بيانات Firebase أو الفيديوهات
const CACHE = "awaad-v1";
const SHELL = ["/", "/index.html", "/login.html", "/student.html", "/parent.html", "/teacher.html", "/exam.html", "/live.html", "/offline.html",
  "/assets/css/style.css", "/assets/img/app-192.png", "/assets/img/nameplate.png", "/assets/img/favicon-32.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return; // Firebase وCloudinary والخطوط من النت على طول
  // أولوية للنسخة الجديدة من النت، ولو مفيش نت نستخدم المحفوظ
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok && res.type === "basic") { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(async () => (await caches.match(req, { ignoreSearch: req.mode === "navigate" })) || (req.mode === "navigate" ? caches.match("/offline.html") : Response.error()))
  );
});
