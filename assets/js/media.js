// رفع الفيديوهات وتشغيلها من داخل المنصة
// Cloudinary عند وجود الإعدادات، وIndexedDB (على هذا الجهاز فقط) في الوضع التجريبي
import { CLOUDINARY } from "./config.js";

export const CLOUD = !!(CLOUDINARY.cloudName && CLOUDINARY.uploadPreset);
export const LOGO_SRC = "assets/img/nameplate.png";

// ---------------------------------------------------------------- IndexedDB (تجريبي)
const idb = () => new Promise((res, rej) => { const r = indexedDB.open("awad_videos", 1); r.onupgradeneeded = () => r.result.createObjectStore("v"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function idbPut(key, blob) { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction("v", "readwrite"); t.objectStore("v").put(blob, key); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
async function idbGet(key) { const d = await idb(); return new Promise((res) => { const r = d.transaction("v").objectStore("v").get(key); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); }

// ---------------------------------------------------------------- ضغط قبل الرفع
// يحوّل الفيديو إلى MP4 مضغوط داخل المتصفح (WebCodecs + معالج الجهاز)، بحد أقصى 1080p و30 إطار،
// بجودة عالية تحافظ على وضوح الكتابة. لو الضغط مش مدعوم أو الناتج أكبر، يرجّع الملف الأصلي.
export async function compressVideo(file, onProgress = () => {}) {
  if (!("VideoEncoder" in window) || file.size < 6 * 1048576) return { blob: file, compressed: false };
  try {
    const MB = await import("../vendor/mediabunny.min.mjs");
    const input = new MB.Input({ source: new MB.BlobSource(file), formats: MB.ALL_FORMATS });
    const target = new MB.BufferTarget();
    const output = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: "in-memory" }), target });
    const vcodec = await MB.getFirstEncodableVideoCodec(["avc", "vp9", "av1"]);
    const conv = await MB.Conversion.init({
      input, output, tracks: "primary",
      video: (t) => {
        const h = Math.min(1080, t.displayHeight || 1080), o = { quality: MB.QUALITY_HIGH, frameRate: 30, keyFrameInterval: 4 };
        if (h < t.displayHeight) o.height = h - (h % 2);
        if (vcodec) o.codec = vcodec;
        return o;
      },
      audio: { quality: MB.QUALITY_MEDIUM, numberOfChannels: 2 },
    });
    if (!conv.isValid) return { blob: file, compressed: false };
    conv.onProgress = (p) => onProgress(Math.round(p * 100));
    await conv.execute();
    const out = new Blob([target.buffer], { type: "video/mp4" });
    out.name = (file.name || "lesson").replace(/\.[^.]+$/, "") + ".mp4";
    if (out.size >= file.size * 0.95) return { blob: file, compressed: false };
    return { blob: out, compressed: true, before: file.size, after: out.size };
  } catch (e) { console.warn("compress failed", e); return { blob: file, compressed: false }; }
}

// ---------------------------------------------------------------- رفع
// يعيد { videoId, videoUrl, duration, local }
export async function uploadVideo(blob, onProgress = () => {}) {
  if (!CLOUD) {
    const key = "v_" + Date.now().toString(36);
    for (let p = 0; p <= 100; p += 20) { onProgress(p); await new Promise((r) => setTimeout(r, 80)); }
    await idbPut(key, blob);
    return { videoId: key, videoUrl: "", duration: await probeDuration(blob), local: true };
  }
  const fd = new FormData();
  fd.append("file", blob, blob.name || "lesson.webm");
  fd.append("upload_preset", CLOUDINARY.uploadPreset);
  fd.append("folder", CLOUDINARY.folder || "awaadsyam/lessons");
  const url = `https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/video/upload`;
  const res = await new Promise((resolve, reject) => {
    const x = new XMLHttpRequest(); x.open("POST", url);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    x.onload = () => { try { const j = JSON.parse(x.responseText); x.status < 300 ? resolve(j) : reject(new Error(j.error?.message || "تعذّر رفع الفيديو")); } catch { reject(new Error("تعذّر رفع الفيديو")); } };
    x.onerror = () => reject(new Error("انقطع الاتصال أثناء الرفع"));
    x.send(fd);
  });
  return { videoId: res.public_id, videoUrl: res.secure_url, duration: res.duration || 0, local: false };
}

function probeDuration(blob) {
  return new Promise((res) => {
    const v = document.createElement("video"); v.preload = "metadata"; v.src = URL.createObjectURL(blob);
    v.onloadedmetadata = () => { const d = v.duration; URL.revokeObjectURL(v.src); res(isFinite(d) ? Math.round(d) : 0); };
    v.onerror = () => res(0);
  });
}
export const fmtDur = (s) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}` : "");

// ---------------------------------------------------------------- تشغيل
// رابط تشغيل الفيديو مع طبع لوجو المعلم على الصورة نفسها (Cloudinary overlay)
export async function videoSources(item, k = "video") {
  const vid = item?.[k + "Id"];
  if (!vid) return [];
  if (!CLOUD || vid.startsWith("v_")) { const b = await idbGet(vid); return b ? [URL.createObjectURL(b)] : []; }
  const base = `https://res.cloudinary.com/${CLOUDINARY.cloudName}/video/upload`;
  const id = vid;
  const plain = `${base}/q_auto/${id}.mp4`;
  if (!CLOUDINARY.logoId) return [plain];
  const logo = CLOUDINARY.logoId.replace(/\//g, ":");
  return [`${base}/l_${logo},g_north_east,w_0.22,fl_relative,x_0.02,y_0.03,o_90/q_auto/${id}.mp4`, plain];
}

// مشغّل الفيديو المحمي: لوجو المعلم ثابت + علامة مائية متحركة باسم الطالب
export function playerHTML(mark) {
  return `<div class="viewer vplayer" oncontextmenu="return false">
    <video playsinline controls controlslist="nodownload noplaybackrate noremoteplayback" disablepictureinpicture preload="metadata"></video>
    <img class="vlogo" src="${LOGO_SRC}" alt="">
    <div class="wm">${String(mark || "").replace(/[<>&]/g, "")}</div>
    <div class="vload"><span></span></div></div>`;
}
export async function mountPlayer(root, item, k = "video") {
  const v = root.querySelector("video"), load = root.querySelector(".vload");
  const srcs = await videoSources(item, k);
  if (!srcs.length) { load.innerHTML = "<p>الفيديو غير متاح على هذا الجهاز</p>"; return; }
  // لو اللوجو مطبوع على الفيديو من Cloudinary، نخفي اللوجو الظاهري عشان ما يتكررش
  const burned = CLOUD && CLOUDINARY.logoId && srcs.length > 1, logoEl = root.querySelector(".vlogo");
  let i = 0; v.src = srcs[0];
  v.onerror = () => { if (++i < srcs.length) { v.src = srcs[i]; } else load.innerHTML = "<p>الفيديو بيتجهّز… جرّب كمان دقيقة</p>"; };
  v.onloadeddata = () => { load.remove(); if (burned && i === 0 && logoEl) logoEl.hidden = true; };
}

// ---------------------------------------------------------------- استوديو التسجيل
// يدمج الشاشة/الكاميرا على لوحة رسم ويطبع اللوجو داخل الفيديو نفسه
export class Studio {
  constructor(canvas) { this.c = canvas; this.ctx = canvas.getContext("2d"); this.logo = new Image(); this.logo.src = LOGO_SRC; this.mode = "screen+cam"; this.camPos = "bl"; }
  async open(mode, { mic = true } = {}) {
    this.close(); this.mode = mode;
    if (mode !== "cam") this.screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30, width: { ideal: 1920 } }, audio: true });
    if (mode !== "screen") this.cam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    if (mic) this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    this.sv = this.screen && this._vid(this.screen); this.cv = this.cam && this._vid(this.cam);
    this.screen?.getVideoTracks()[0].addEventListener("ended", () => this.onScreenEnd && this.onScreenEnd());
    this._loop();
  }
  _vid(stream) { const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.srcObject = stream; v.play(); return v; }
  _loop() {
    const { c, ctx } = this, W = (c.width = 1280), H = (c.height = 720);
    const draw = () => {
      this.raf = requestAnimationFrame(draw);
      ctx.fillStyle = "#0b1430"; ctx.fillRect(0, 0, W, H);
      const fit = (v, x, y, w, h, cover) => { const vw = v.videoWidth, vh = v.videoHeight; if (!vw) return; const s = cover ? Math.max(w / vw, h / vh) : Math.min(w / vw, h / vh); const dw = vw * s, dh = vh * s; ctx.drawImage(v, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); };
      if (this.sv) fit(this.sv, 0, 0, W, H, false);
      if (this.cv && !this.sv) fit(this.cv, 0, 0, W, H, true);
      if (this.cv && this.sv) { // فقاعة الكاميرا
        const d = 230, m = 28, x = this.camPos.endsWith("r") ? W - d - m : m, y = H - d - m;
        ctx.save(); ctx.beginPath(); ctx.arc(x + d / 2, y + d / 2, d / 2, 0, 7); ctx.closePath(); ctx.clip(); fit(this.cv, x, y, d, d, true); ctx.restore();
        ctx.lineWidth = 6; ctx.strokeStyle = "#d4a537"; ctx.beginPath(); ctx.arc(x + d / 2, y + d / 2, d / 2, 0, 7); ctx.stroke();
      }
      if (this.logo.complete && this.logo.naturalWidth) { const lw = 230, lh = lw * this.logo.naturalHeight / this.logo.naturalWidth; ctx.globalAlpha = 0.92; ctx.drawImage(this.logo, W - lw - 22, 20, lw, lh); ctx.globalAlpha = 1; }
      if (this.rec?.state === "recording") { ctx.fillStyle = "#e5484d"; ctx.beginPath(); ctx.arc(34, 34, 9, 0, 7); ctx.fill(); }
    };
    draw();
  }
  // تيار الفيديو النهائي (اللوحة + الصوت المدمج) — يُستخدم للتسجيل وللبث المباشر
  stream() {
    if (this.out) return this.out;
    const out = this.c.captureStream(30);
    const audios = [this.mic, this.screen].filter((s) => s && s.getAudioTracks().length);
    if (audios.length) {
      this.ac = new AudioContext(); const dest = this.ac.createMediaStreamDestination();
      audios.forEach((s) => this.ac.createMediaStreamSource(s).connect(dest));
      dest.stream.getAudioTracks().forEach((t) => out.addTrack(t));
    }
    return (this.out = out);
  }
  start() {
    const out = this.stream();
    const type = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    this.chunks = []; this.rec = new MediaRecorder(out, { mimeType: type, videoBitsPerSecond: 2_500_000 });
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start(1000); this.t0 = Date.now(); this.paused = 0;
  }
  pause() { if (this.rec?.state === "recording") { this.rec.pause(); this.pt = Date.now(); } }
  resume() { if (this.rec?.state === "paused") { this.rec.resume(); this.paused += Date.now() - this.pt; } }
  elapsed() { if (!this.rec) return 0; const now = this.rec.state === "paused" ? this.pt : Date.now(); return Math.floor((now - this.t0 - this.paused) / 1000); }
  stop() {
    return new Promise((res) => {
      if (!this.rec || this.rec.state === "inactive") return res(null);
      this.rec.onstop = () => { const b = new Blob(this.chunks, { type: this.rec.mimeType.split(";")[0] }); b.name = "lesson." + (b.type.includes("mp4") ? "mp4" : "webm"); res(b); };
      this.rec.stop();
    });
  }
  close() {
    cancelAnimationFrame(this.raf); [this.screen, this.cam, this.mic].forEach((s) => s?.getTracks().forEach((t) => t.stop()));
    this.out?.getTracks().forEach((t) => t.stop()); this.out = null;
    this.screen = this.cam = this.mic = this.sv = this.cv = null; this.ac?.close(); this.ac = null; this.rec = null;
  }
}

// ---------------------------------------------------------------- رفع صورة (إيصال الدفع)
export async function uploadImage(file) {
  // تصغير الصورة قبل الرفع
  const img = await createImageBitmap(file); const s = Math.min(1, 1400 / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  if (!CLOUD) return c.toDataURL("image/jpeg", 0.6);
  const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.82));
  const fd = new FormData(); fd.append("file", blob, "receipt.jpg"); fd.append("upload_preset", CLOUDINARY.uploadPreset); fd.append("folder", "awaadsyam/receipts");
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/image/upload`, { method: "POST", body: fd });
  const j = await res.json(); if (!res.ok) throw new Error(j.error?.message || "تعذّر رفع الصورة");
  return j.secure_url;
}

// ---------------------------------------------------------------- الملزمة PDF
// بنحوّل كل صفحة لصورة جوه المتصفح ونرفعها، فالطالب يقرأ الملزمة في المنصة من غير ملف PDF يتنزّل
export async function pdfToPages(file, onProgress = () => {}) {
  const pdfjs = await import("../vendor/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdf.worker.min.mjs", import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const n = CLOUD ? doc.numPages : Math.min(doc.numPages, 6); // الوضع التجريبي: أول 6 صفحات بس
  const W = CLOUD ? 1500 : 800, Q = CLOUD ? 0.85 : 0.6, pages = [];
  for (let i = 1; i <= n; i++) {
    const page = await doc.getPage(i), v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: W / v1.width });
    const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;
    if (!CLOUD) pages.push(c.toDataURL("image/jpeg", Q));
    else {
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", Q));
      const fd = new FormData(); fd.append("file", blob, `p${i}.jpg`); fd.append("upload_preset", CLOUDINARY.uploadPreset); fd.append("folder", "awaadsyam/notes");
      const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/image/upload`, { method: "POST", body: fd });
      const j = await res.json(); if (!res.ok) throw new Error(j.error?.message || "تعذّر رفع صفحات الملزمة");
      pages.push(j.secure_url);
    }
    onProgress(Math.round(i / n * 100), i, n);
  }
  return { pages, total: doc.numPages };
}
export function pagesViewerHTML(pages, mark) {
  mark = String(mark).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  return `<div class="pages-view" oncontextmenu="return false">${pages.map((src, i) => `<div class="pg"><img src="${src}" alt="صفحة ${i + 1}" draggable="false" loading="lazy"><span class="pg-wm">${mark}</span><small class="pg-n">${i + 1} / ${pages.length}</small></div>`).join("")}</div>`;
}
