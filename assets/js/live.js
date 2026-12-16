// البث المباشر من داخل المنصة (WebRTC: المعلم يبث مباشرة لأجهزة الطلاب، وFirebase للتوصيل والشات فقط)
import { db } from "./db.js";
import { TURN_SERVERS } from "./config.js";

export const ICE = { iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }, ...(TURN_SERVERS || [])] };
const rid = () => Math.random().toString(36).slice(2, 10);

// انتظار تجميع مسارات الاتصال (بدون تبادل تدريجي لتبسيط الإشارة)
function iceDone(pc, ms = 2500) {
  return new Promise((res) => {
    if (pc.iceGatheringState === "complete") return res();
    const t = setTimeout(res, ms);
    pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); res(); } });
  });
}

// ===================================================== المعلم (المذيع)
export class Broadcaster {
  constructor(liveId, stream, { onViewers, isBlocked } = {}) {
    this.id = liveId; this.stream = stream; this.pcs = new Map(); this.onViewers = onViewers || (() => {}); this.isBlocked = isBlocked || (() => false);
    this.peersCol = `live/${liveId}/peers`;
  }
  async start(session) {
    this.session = session;
    this.unsub = await db.watch(this.peersCol, { session }, (rows) => { this.rows = rows; rows.forEach((r) => this._handle(r)); this._report(); });
  }
  async _handle(r) {
    const cur = this.pcs.get(r.id);
    if (this.isBlocked(r.id)) { if (cur) { cur.pc.close(); this.pcs.delete(r.id); } return; }
    if (!r.offer || r.left) { if (cur && r.left) { cur.pc.close(); this.pcs.delete(r.id); } return; }
    if (cur && cur.nonce === r.nonce) return; // متعامل معاه
    if (cur) cur.pc.close();
    const pc = new RTCPeerConnection(ICE); const entry = { pc, nonce: r.nonce, name: r.name }; this.pcs.set(r.id, entry);
    this.stream.getTracks().forEach((t) => pc.addTrack(t, this.stream));
    pc.onconnectionstatechange = () => { if (["failed", "closed"].includes(pc.connectionState)) { if (this.pcs.get(r.id) === entry) this.pcs.delete(r.id); } this._report(); };
    try {
      await pc.setRemoteDescription({ type: "offer", sdp: r.offer });
      // جودة مناسبة لعدد كبير من الطلاب
      pc.getSenders().forEach((s) => { if (s.track?.kind === "video") { const p = s.getParameters(); p.encodings = [{ ...(p.encodings?.[0] || {}), maxBitrate: 900_000, maxFramerate: 24 }]; s.setParameters(p).catch(() => {}); } });
      await pc.setLocalDescription(await pc.createAnswer()); await iceDone(pc);
      await db.merge(this.peersCol, r.id, { answer: pc.localDescription.sdp, answerNonce: r.nonce });
    } catch (e) { console.warn("peer", e); }
  }
  _report() {
    const list = [...this.pcs.entries()].map(([uid, e]) => ({ uid, name: e.name, state: e.pc.connectionState, hand: this.rows?.find((x) => x.id === uid)?.hand }));
    this.onViewers(list);
  }
  kick(uid) { const e = this.pcs.get(uid); if (e) { e.pc.close(); this.pcs.delete(uid); } this._report(); }
  stop() { this.unsub?.(); this.pcs.forEach((e) => e.pc.close()); this.pcs.clear(); }
}

// ===================================================== الطالب (المشاهد)
export class Viewer {
  constructor(liveId, user, name, { onStream, onState } = {}) {
    this.id = liveId; this.uid = user.id; this.name = name; this.onStream = onStream; this.onState = onState || (() => {});
    this.peersCol = `live/${liveId}/peers`;
  }
  async connect(session) {
    this.close(true); this.session = session; this.nonce = rid(); this.onState("connecting");
    const pc = (this.pc = new RTCPeerConnection(ICE));
    pc.addTransceiver("video", { direction: "recvonly" }); pc.addTransceiver("audio", { direction: "recvonly" });
    pc.ontrack = (e) => this.onStream(e.streams[0] || new MediaStream([e.track]));
    pc.onconnectionstatechange = () => {
      this.onState(pc.connectionState);
      if (pc.connectionState === "failed" && this.pc === pc) setTimeout(() => this.session && this.connect(this.session), 3000);
    };
    await pc.setLocalDescription(await pc.createOffer()); await iceDone(pc);
    const nonce = this.nonce;
    await db.set(this.peersCol, { name: this.name, session, nonce, offer: pc.localDescription.sdp, answer: "", answerNonce: "", hand: false, left: false, at: new Date().toISOString() }, this.uid);
    this.unsub = await db.watchDoc(this.peersCol, this.uid, async (d) => {
      if (!d || this.pc !== pc || d.answerNonce !== nonce || pc.currentRemoteDescription) return;
      try { await pc.setRemoteDescription({ type: "answer", sdp: d.answer }); } catch (e) { console.warn(e); }
    });
  }
  async hand(v) { await db.merge(this.peersCol, this.uid, { hand: v }); }
  close(silent) { this.unsub?.(); this.unsub = null; this.pc?.close(); this.pc = null; if (!silent) db.merge(this.peersCol, this.uid, { left: true }).catch(() => {}); }
}

// ===================================================== الشات المباشر
export async function watchChat(liveId, session, cb) { return db.watch(`live/${liveId}/chat`, { session }, (rows) => cb(rows.sort((a, b) => a.at.localeCompare(b.at)).slice(-150))); }
export function sendChat(liveId, session, user, name, text, role = "student") {
  return db.set(`live/${liveId}/chat`, { session, uid: user.id, name, text: text.slice(0, 400), role, at: new Date().toISOString() });
}
