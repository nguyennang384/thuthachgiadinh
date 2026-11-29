// Ghi âm, nhận diện giọng, đọc to, lưu Blob (IndexedDB), quản lý object URL, âm báo, nén ảnh.
import { ENV } from "./env.js";

/* ---------------- IndexedDB (fallback RAM nếu bị chặn) ---------------- */
const mem = new Map();
let dbPromise = null;
function db() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise(resolve => {
    try {
      const req = indexedDB.open("ttgd", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("blobs");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbPromise;
}
function tx(mode, fn) {
  return db().then(d => new Promise(resolve => {
    if (!d) { resolve(fn(null)); return; }
    try {
      const t = d.transaction("blobs", mode);
      const st = t.objectStore("blobs");
      const r = fn(st);
      t.oncomplete = () => resolve(r && "result" in r ? r.result : undefined);
      t.onerror = () => resolve(undefined);
      t.onabort = () => resolve(undefined);
    } catch { resolve(fn(null)); }
  }));
}
export async function putBlob(id, blob) {
  mem.set(id, blob);
  await tx("readwrite", st => st && st.put(blob, id));
  return id;
}
export async function getBlob(id) {
  if (!id) return null;
  if (mem.has(id)) return mem.get(id);
  const b = await tx("readonly", st => st && st.get(id));
  if (b) mem.set(id, b);
  return b || null;
}
export async function delBlob(id) {
  if (!id) return;
  mem.delete(id);
  await tx("readwrite", st => st && st.delete(id));
}
export async function clearBlobs() {
  mem.clear();
  await tx("readwrite", st => st && st.clear());
}

/* ---------------- Object URL theo phạm vi (chống rò bộ nhớ) ---------------- */
const scopes = new Map();
export function makeUrl(blob, scope) {
  const u = URL.createObjectURL(blob);
  if (!scopes.has(scope)) scopes.set(scope, new Set());
  scopes.get(scope).add(u);
  return u;
}
export function revokeScope(scope) {
  const set = scopes.get(scope);
  if (!set) return;
  set.forEach(u => URL.revokeObjectURL(u));
  set.clear();
}
export function urlCount() { let n = 0; scopes.forEach(s => { n += s.size; }); return n; }
window.__ttgdUrlCount = urlCount;

/* ---------------- Trình phát duy nhất ---------------- */
const player = new Audio();
player.preload = "auto";
let playingId = null;
const playListeners = new Set();
export function onPlayChange(fn) { playListeners.add(fn); }
function emitPlay() { playListeners.forEach(fn => fn(playingId)); }
function endPlay() { revokeScope("player"); playingId = null; emitPlay(); }
player.addEventListener("ended", endPlay);
player.addEventListener("error", () => { if (playingId) endPlay(); });

export function isPlaying(id) { return playingId === id; }
export function stopAudio() {
  if (!playingId) return;
  try { player.pause(); } catch { /* bỏ qua */ }
  player.removeAttribute("src");
  endPlay();
}
export async function playBlob(id) {
  stopSpeak();
  if (playingId === id) { stopAudio(); return false; }
  stopAudio();
  const blob = await getBlob(id);
  if (!blob) return false;
  player.src = makeUrl(blob, "player");
  playingId = id; emitPlay();
  try { await player.play(); return true; } catch { endPlay(); return false; }
}

/* ---------------- Đọc to (SpeechSynthesis vi-VN) ---------------- */
let viVoice = null;
function pickVoice() {
  if (!ENV.hasTTS) return;
  const vs = speechSynthesis.getVoices();
  viVoice = vs.find(v => /^vi/i.test(v.lang)) || null;
}
if (ENV.hasTTS) { pickVoice(); try { speechSynthesis.addEventListener("voiceschanged", pickVoice); } catch { /* cũ */ } }

export function speak(text, rate = 0.9) {
  if (!ENV.hasTTS || !text) return false;
  stopAudio();
  speechSynthesis.cancel();
  // Chia câu để tránh lỗi Chrome cắt giọng sau ~15s
  const parts = (String(text).match(/[^.!?…:]+[.!?…:]*/g) || []).map(s => s.trim()).filter(Boolean);
  parts.forEach(p => {
    const u = new SpeechSynthesisUtterance(p);
    u.lang = "vi-VN"; u.rate = rate; u.pitch = 1;
    if (viVoice) u.voice = viVoice;
    speechSynthesis.speak(u);
  });
  return true;
}
export function stopSpeak() { if (ENV.hasTTS) { try { speechSynthesis.cancel(); } catch { /* bỏ qua */ } } }

/* ---------------- Âm báo + rung ---------------- */
let actx = null;
function audioCtx() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!actx) { try { actx = new AC(); } catch { return null; } }
  if (actx.state === "suspended") actx.resume().catch(() => {});
  return actx;
}
export function chime(kind = "send") {
  const c = audioCtx();
  if (!c) return;
  const notes = kind === "unlock" ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
  notes.forEach((f, i) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = "sine"; o.frequency.value = f;
    const t = c.currentTime + i * 0.13;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(c.destination);
    o.start(t); o.stop(t + 0.4);
  });
}
export function buzz(ms = 40) { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* iOS không có */ } }

/* ---------------- Ghi âm ---------------- */
function pickMime() {
  if (!ENV.hasRecorder || !MediaRecorder.isTypeSupported) return "";
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac", "audio/ogg;codecs=opus"]
    .find(t => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } }) || "";
}

// Mở mic: 1.5s chưa xong -> onSlow() (chỉ HIỆN lối khác, KHÔNG hủy lời xin quyền); 30s -> coi như không được.
export function openMic({ softMs = 1500, hardMs = 30000, onSlow } = {}) {
  if (!ENV.hasGUM || !ENV.secure || !ENV.hasRecorder) {
    return Promise.reject(Object.assign(new Error("unsupported"), { code: "unsupported" }));
  }
  let done = false, timedOut = false;
  const gum = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  gum.then(s => { if (timedOut) s.getTracks().forEach(t => t.stop()); }, () => {});
  const soft = setTimeout(() => { if (!done && onSlow) onSlow(); }, softMs);
  return new Promise((resolve, reject) => {
    const hard = setTimeout(() => {
      if (done) return;
      done = true; timedOut = true; clearTimeout(soft);
      reject(Object.assign(new Error("timeout"), { code: "timeout" }));
    }, hardMs);
    gum.then(s => {
      if (done) return;
      done = true; clearTimeout(soft); clearTimeout(hard); resolve(s);
    }, e => {
      if (done) return;
      done = true; clearTimeout(soft); clearTimeout(hard);
      // Không gán vào DOMException (thuộc tính "code" chỉ đọc -> ném TypeError, promise treo)
      const err = new Error("mic"); err.code = (e && e.name) || "denied";
      reject(err);
    });
  });
}

export class VoiceRecorder {
  constructor(stream) {
    this.stream = stream;
    this.mime = pickMime();
    this.chunks = [];
    this.startedAt = 0;
    this.rec = new MediaRecorder(stream, this.mime ? { mimeType: this.mime } : undefined);
    this.rec.ondataavailable = e => { if (e.data && e.data.size) this.chunks.push(e.data); };
    this.analyser = null; this.buf = null;
    const c = audioCtx();
    if (c) {
      try {
        this.src = c.createMediaStreamSource(stream);
        this.analyser = c.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.6;
        this.src.connect(this.analyser);
        this.buf = new Uint8Array(this.analyser.frequencyBinCount);
      } catch { this.analyser = null; }
    }
  }
  start() { this.startedAt = Date.now(); this.rec.start(1000); }
  get elapsed() { return this.startedAt ? Date.now() - this.startedAt : 0; }
  levels() {
    if (!this.analyser) return null;
    this.analyser.getByteFrequencyData(this.buf);
    return this.buf;
  }
  stop() {
    return new Promise(resolve => {
      const finish = () => {
        this.release();
        const type = (this.rec.mimeType || this.mime || "audio/webm").split(";")[0];
        const blob = this.chunks.length ? new Blob(this.chunks, { type }) : null;
        resolve({ blob, ms: this.elapsed });
      };
      if (this.rec.state === "inactive") { finish(); return; }
      this.rec.onstop = finish;
      try { this.rec.stop(); } catch { finish(); }
    });
  }
  release() {
    try { this.src && this.src.disconnect(); } catch { /* bỏ qua */ }
    this.stream.getTracks().forEach(t => t.stop());
  }
}

/* ---------------- Nhận diện giọng nói (lớp phụ, lỗi thì im lặng) ---------------- */
export class LiveTranscriber {
  constructor(onText) {
    this.onText = onText; this.active = false; this.final = ""; this.failed = false; this.restarts = 0;
    if (!ENV.SR) { this.failed = true; return; }
    try {
      const r = new ENV.SR();
      r.lang = "vi-VN"; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
      r.onresult = e => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const t = e.results[i][0].transcript;
          if (e.results[i].isFinal) this.final += (this.final ? " " : "") + t.trim();
          else interim += t;
        }
        this.onText((this.final + " " + interim).trim());
      };
      r.onerror = e => {
        if (["not-allowed", "service-not-allowed", "audio-capture", "network", "language-not-supported"].includes(e.error)) this.failed = true;
      };
      r.onend = () => {
        if (this.active && !this.failed && this.restarts < 20) {
          this.restarts++;
          try { r.start(); } catch { this.failed = true; }
        }
      };
      this.r = r;
    } catch { this.failed = true; }
  }
  start() { if (!this.r || this.failed) return; this.active = true; try { this.r.start(); } catch { this.failed = true; } }
  stop() { this.active = false; if (this.r) { try { this.r.stop(); } catch { /* bỏ qua */ } } return this.final; }
}

/* ---------------- Nén ảnh ---------------- */
export async function compressImage(file, maxSide = 1280, quality = 0.8) {
  try {
    const bmp = await new Promise((resolve, reject) => {
      const img = new Image();
      const u = URL.createObjectURL(file);
      img.onload = () => { URL.revokeObjectURL(u); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(u); reject(new Error("img")); };
      img.src = u;
    });
    const scale = Math.min(1, maxSide / Math.max(bmp.naturalWidth, bmp.naturalHeight));
    const w = Math.round(bmp.naturalWidth * scale), h = Math.round(bmp.naturalHeight * scale);
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.getContext("2d").drawImage(bmp, 0, 0, w, h);
    const out = await new Promise(res => cv.toBlob(res, "image/jpeg", quality));
    return out || file;
  } catch { return file; }
}
