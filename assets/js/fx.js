// مؤثرات بصرية وتفاعلية خفيفة بدون مكتبات خارجية
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ظهور العناصر عند التمرير
export function reveal(root = document) {
  const els = root.querySelectorAll("[data-reveal]");
  if (reduce || !("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("in")); return; }
  const io = new IntersectionObserver((ents) => ents.forEach((en) => {
    if (en.isIntersecting) { en.target.style.transitionDelay = (en.target.dataset.delay || 0) + "ms"; en.target.classList.add("in"); io.unobserve(en.target); }
  }), { threshold: 0.15 });
  els.forEach((e) => io.observe(e));
}

// عدّادات أرقام متحركة
export function counters(root = document) {
  root.querySelectorAll("[data-count]").forEach((el) => {
    const to = parseFloat(el.dataset.count), suf = el.dataset.suffix || "", dur = 1400;
    const run = () => { const t0 = performance.now(); const step = (t) => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = Math.round(to * e) + suf; if (p < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); };
    if (reduce) { el.textContent = to + suf; return; }
    const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { run(); io.disconnect(); } }); io.observe(el);
  });
}

// ميلان ثلاثي الأبعاد للبطاقات مع لمعة تتبع الماوس
export function tilt(sel = "[data-tilt]") {
  if (reduce || matchMedia("(hover: none)").matches) return;
  document.querySelectorAll(sel).forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.transform = `perspective(900px) rotateX(${(0.5 - y) * 8}deg) rotateY(${(x - 0.5) * 10}deg) translateY(-4px)`;
      el.style.setProperty("--mx", x * 100 + "%"); el.style.setProperty("--my", y * 100 + "%");
    });
    el.addEventListener("pointerleave", () => (el.style.transform = ""));
  });
}

// كتابة متتابعة لكلمات
export function typewriter(el, words, { speed = 85, hold = 1500 } = {}) {
  if (!el) return; if (reduce) { el.textContent = words[0]; return; }
  let w = 0, i = 0, del = false;
  const tick = () => {
    const word = words[w]; el.textContent = word.slice(0, i);
    if (!del && i < word.length) { i++; setTimeout(tick, speed); }
    else if (!del) { del = true; setTimeout(tick, hold); }
    else if (i > 0) { i--; setTimeout(tick, speed / 2); }
    else { del = false; w = (w + 1) % words.length; setTimeout(tick, 250); }
  };
  tick();
}

// خلفية جزيئات وحروف إنجليزية عائمة
export function particles(canvas, { letters = true } = {}) {
  if (!canvas || reduce) return;
  const ctx = canvas.getContext("2d"); let W, H, dpr = Math.min(2, devicePixelRatio || 1);
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").concat(["Hello", "Grammar", "Speak", "Read", "Write", "Listen", "A+", "?", "!"]);
  let pts = [], mouse = { x: -999, y: -999 };
  const resize = () => {
    W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(70, W * H / 16000));
    pts = Array.from({ length: n }, (_, k) => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .35, vy: (Math.random() - .5) * .35,
      r: Math.random() * 1.8 + .6, t: letters && k % 4 === 0 ? chars[(Math.random() * chars.length) | 0] : null, s: 12 + Math.random() * 16, a: .12 + Math.random() * .28 }));
  };
  resize(); addEventListener("resize", resize);
  canvas.parentElement.addEventListener("pointermove", (e) => { const r = canvas.getBoundingClientRect(); mouse = { x: e.clientX - r.left, y: e.clientY - r.top }; });
  canvas.parentElement.addEventListener("pointerleave", () => (mouse = { x: -999, y: -999 }));
  let visible = true; new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);
  const draw = () => {
    requestAnimationFrame(draw); if (!visible || document.hidden) return;
    ctx.clearRect(0, 0, W, H);
    for (const p of pts) {
      p.x += p.vx; p.y += p.vy;
      const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
      if (d < 120) { p.x += dx / d * 1.2; p.y += dy / d * 1.2; }
      if (p.x < -40) p.x = W + 40; if (p.x > W + 40) p.x = -40; if (p.y < -40) p.y = H + 40; if (p.y > H + 40) p.y = -40;
      if (p.t) { ctx.font = `800 ${p.s}px Cairo, sans-serif`; ctx.fillStyle = `rgba(212,165,55,${p.a})`; ctx.fillText(p.t, p.x, p.y); }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fillStyle = `rgba(243,227,181,${p.a + .2})`; ctx.fill(); }
    }
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j]; if (a.t || b.t) continue; const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < 110) { ctx.strokeStyle = `rgba(212,165,55,${.18 * (1 - d / 110)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
  };
  draw();
}

// احتفال بالقصاصات الملونة
export function confetti(n = 140) {
  if (reduce) return;
  const c = document.createElement("canvas"); c.className = "confetti"; document.body.append(c);
  const ctx = c.getContext("2d"); c.width = innerWidth; c.height = innerHeight;
  const cols = ["#d4a537", "#f3e3b5", "#1fa67a", "#e5484d", "#2f5bd3", "#ffffff"];
  const ps = Array.from({ length: n }, () => ({ x: innerWidth / 2 + (Math.random() - .5) * 200, y: innerHeight * .35, vx: (Math.random() - .5) * 16, vy: Math.random() * -14 - 4,
    w: 6 + Math.random() * 6, h: 8 + Math.random() * 10, r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: cols[(Math.random() * cols.length) | 0] }));
  let f = 0; const loop = () => {
    ctx.clearRect(0, 0, c.width, c.height);
    ps.forEach((p) => { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore(); });
    if (++f < 200) requestAnimationFrame(loop); else c.remove();
  }; loop();
}

// حلقة تقدّم دائرية SVG
export function ring(pct, { size = 120, stroke = 12, label = "" } = {}) {
  const r = (size - stroke) / 2, C = 2 * Math.PI * r, off = C * (1 - Math.max(0, Math.min(100, pct)) / 100);
  return `<div class="ring" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 ${size} ${size}"><defs><linearGradient id="rg${size}" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#f3e3b5"/><stop offset="1" stop-color="#d4a537"/></linearGradient></defs>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" class="ring-bg"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" stroke="url(#rg${size})" class="ring-fg" stroke-dasharray="${C}" stroke-dashoffset="${C}" style="--off:${off}"/></svg>
    <div class="ring-tx"><b>${Math.round(pct)}%</b>${label ? `<small>${label}</small>` : ""}</div></div>`;
}

// زر مغناطيسي يتبع الماوس قليلًا
export function magnetic(sel = "[data-magnet]") {
  if (reduce || matchMedia("(hover: none)").matches) return;
  document.querySelectorAll(sel).forEach((b) => {
    b.addEventListener("pointermove", (e) => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .18}px, ${(e.clientY - r.top - r.height / 2) * .25}px)`; });
    b.addEventListener("pointerleave", () => (b.style.transform = ""));
  });
}
