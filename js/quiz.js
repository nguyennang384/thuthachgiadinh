// ĐỐ VUI BẰNG GIỌNG — toàn bộ luồng V1 (ra đề bằng giọng, giấu đáp án, giải bằng giọng/ảnh/chữ, mở khóa).
// Chuyển nguyên từ app.js V1, chỉ đổi phần điều hướng (pager → router) và giao diện gọn hơn.
// KHÔNG đổi id DOM / cấu trúc `state.challenges` để không làm hỏng dữ liệu và kiểm thử cũ.
import { ENV, tryOpenInChrome } from "./env.js";
import * as S from "./store.js";
import { ROLE_GEN, ALL, displayName } from "./store.js";
import * as M from "./media.js";
import { extract, countWords } from "./parser.js";
import { PROMPTS } from "./prompts.js";
import { $, esc, toast, timeAgo } from "./ui.js";

const st = () => S.state;
let hooks = { onChange: () => {}, go: () => {}, become: () => {} };

export const ui = {
  compose: { transcript: "", question: "", answer: "", audioId: null, recipient: ALL, method: "", showAnswer: false, ready: false },
  sent: null, rec: null, micFallback: "", answerText: new Set(), answerMicNote: new Set(), justSolved: [], photoFor: null, lastPrompt: -1, wvManual: false,
};
export const isRecording = () => !!ui.rec;

const fmtTime = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const emoji = m => (m ? m.avatar || S.ROLE_EMOJI[m.role] || "🙂" : "👨‍👩‍👧‍👦");
const lowerTerm = r => r.toLowerCase();
function recipientLabel(id) { return id === ALL ? "cả nhà" : displayName(S.member(id)); }

function terms(recipientId) {
  const me = S.me();
  const toi = me ? me.role : "Mình";
  let ban;
  if (recipientId === ALL || !S.member(recipientId)) {
    const g = me ? ROLE_GEN[me.role] : 1;
    ban = g === 0 ? "các con các cháu" : g === 2 ? "Ông Bà" : "cả nhà";
  } else {
    const r = S.member(recipientId).role;
    const myGen = me ? ROLE_GEN[me.role] : 1;
    if (ROLE_GEN[r] < myGen) ban = r;
    else if (myGen === 0 && r !== "Cháu") ban = "con";
    else ban = lowerTerm(r);
  }
  return { toi: toi === "Khác" ? "Mình" : toi, ban: ban === "khác" ? "bạn" : ban };
}
function fill(tpl, t) {
  const cap = s => s.charAt(0).toLocaleUpperCase("vi") + s.slice(1);
  return tpl.replace(/\{Toi\}/g, cap(t.toi)).replace(/\{toi\}/g, lowerTerm(t.toi)).replace(/\{Ban\}/g, cap(t.ban)).replace(/\{ban\}/g, t.ban);
}

/* ---------- Chống chạm đúp (tay run) — giữ từ V1 ---------- */
let tapGuardUntil = 0;
export const guardTaps = (ms = 700) => { tapGuardUntil = Date.now() + ms; };
document.addEventListener("click", e => { if (Date.now() < tapGuardUntil) { e.stopPropagation(); e.preventDefault(); } }, true);

/* ---------- Hướng dẫn mở trình duyệt (Zalo/Facebook) ---------- */
const WV_SVG = `
<svg viewBox="0 0 320 214" role="img" aria-label="Hình minh họa: bấm dấu ba chấm góc trên bên phải, rồi chọn Mở bằng trình duyệt">
  <rect x="44" y="4" width="232" height="206" rx="22" fill="#fff" stroke="#1F2A1F" stroke-width="4"/>
  <path d="M46 26 a20 20 0 0 1 20 -20 h188 a20 20 0 0 1 20 20 v20 h-228 z" fill="#E6E1D4"/>
  <circle cx="244" cy="26" r="17" fill="#A9452F"/>
  <circle cx="236" cy="26" r="3" fill="#fff"/><circle cx="244" cy="26" r="3" fill="#fff"/><circle cx="252" cy="26" r="3" fill="#fff"/>
  <circle cx="298" cy="26" r="16" fill="#A9452F"/><text x="298" y="33" text-anchor="middle" font-size="20" font-weight="800" fill="#fff">1</text>
  <path d="M281 26 H266" stroke="#A9452F" stroke-width="5" stroke-linecap="round"/>
  <rect x="62" y="62" width="196" height="50" rx="12" fill="#FBF9F4" stroke="#4E7A47" stroke-width="4"/>
  <text x="160" y="94" text-anchor="middle" font-size="18" font-weight="800" fill="#355831">Mở bằng trình duyệt</text>
  <circle cx="22" cy="87" r="16" fill="#355831"/><text x="22" y="94" text-anchor="middle" font-size="20" font-weight="800" fill="#fff">2</text>
  <path d="M39 87 H58" stroke="#355831" stroke-width="5" stroke-linecap="round"/>
  <rect x="62" y="130" width="180" height="12" rx="6" fill="#E6E1D4"/><rect x="62" y="154" width="140" height="12" rx="6" fill="#E6E1D4"/><rect x="62" y="178" width="160" height="12" rx="6" fill="#E6E1D4"/>
</svg>`;

export function renderWebviewGuide(force = false) {
  const box = $("p2Webview");
  if (!(ENV.isWebView || force)) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="wv-guide">
      <h3>🌐 Mở bằng trình duyệt để nói được</h3>
      <p class="cap">Bạn đang mở trong ${esc(ENV.appName)}. Nếu bấm micro chưa thấy gì, làm 2 bước như hình:</p>
      ${WV_SVG}
      <div class="btns">
        ${ENV.os === "android" ? `<button class="btn primary" type="button" id="btnChrome">🌐 Mở bằng Chrome</button>` : ""}
        <button class="btn secondary" type="button" id="btnCopyLink">📋 Sao chép link</button>
      </div>
      ${ui.wvManual ? `<p class="cap">Máy chưa tự mở được. Bấm <b>···</b> hoặc <b>⋮</b> góc trên bên phải, chọn <b>Mở bằng trình duyệt</b>.</p>` : ""}
      <p class="cap">Không sao cả: bạn vẫn gõ chữ hoặc bấm <b>Gợi ý câu hỏi</b> ngay tại đây được.</p>
    </div>`;
}

/* ---------- Ra đề ---------- */
export function renderCompose() {
  const me = S.me();
  const g = me ? ROLE_GEN[me.role] : 0;
  $("p2Lead").textContent = !me ? "Chọn bạn là ai trước nhé. Hoặc cứ bấm nói thử."
    : g === 2 ? `${displayName(me)} nhờ Ông Bà chỉ giúp một chuyện, hoặc đố cả nhà một câu nhé. Đố vui không tính điểm.`
    : `${displayName(me)} đố cả nhà một câu nhé. Lỡ nói cả đáp án cũng không sao, máy sẽ giấu đi.`;
  if ($("transcript").value !== ui.compose.transcript) $("transcript").value = ui.compose.transcript;
  renderMicFallback(); renderComposeResult(); renderSent();
}

function renderMicFallback() {
  const box = $("micFallback");
  if (!ui.micFallback) { box.hidden = true; box.innerHTML = ""; return; }
  box.hidden = false;
  box.innerHTML = ui.micFallback === "slow"
    ? `⏳ Nếu máy đang hỏi, bạn bấm <b>Cho phép</b> nhé. Chưa thấy hỏi thì cứ gõ vào ô bên dưới, hoặc bấm <b>💡 Gợi ý câu hỏi</b>.`
    : `🙂 Micro chưa sẵn sàng trên máy này. Bạn gõ câu đố vào ô bên dưới, hoặc bấm <b>💡 Gợi ý câu hỏi</b> là xong.
       ${ENV.isWebView ? "" : `<button class="btn secondary sm" type="button" id="btnMicHelp">🌐 Xem cách mở bằng trình duyệt</button>`}`;
}

export function playBtn(id, label, cls = "btn secondary sm") {
  if (!id) return "";
  return `<button class="${cls}" type="button" data-play="${id}" data-label="${esc(label)}">${M.isPlaying(id) ? "⏸ Dừng" : esc(label)}</button>`;
}

function renderComposeResult() {
  const c = ui.compose, box = $("composeResult");
  if (!c.ready) { box.innerHTML = ""; return; }
  const me = S.me();
  const others = S.activeMembers().filter(m => !me || m.id !== me.id);
  const n = countWords(c.question);
  const methodText = { gemini: "✨ Gemini đã đúc rút giúp.", local: "✨ Máy đã tự đúc rút (không cần mạng).", "local-fallback": c.keyIssue ? "✨ Máy đã tự đúc rút. Khóa Gemini chưa dùng được." : "✨ Máy đã tự đúc rút (Gemini chưa trả lời kịp).", prompt: "💡 Câu gợi ý, bạn sửa thoải mái.", manual: "" }[c.method] || "";
  box.innerHTML = `
    <div class="card stack">
      <div class="card-head" style="margin:0"><h3>📝 Câu đố</h3></div>
      ${methodText ? `<p class="method">${methodText}</p>` : ""}
      <textarea id="qEdit" class="q-edit" rows="2" aria-label="Câu thử thách">${esc(c.question)}</textarea>
      <div class="counter ${n > 20 ? "over" : ""}" id="qCount">${n}/20 chữ${n > 20 ? " · nên ngắn hơn" : ""}</div>
      <div class="lockbox"><span class="lk" aria-hidden="true">🔒</span><div style="flex:1;min-width:0">
        ${c.answer ? "Đáp án bí mật sẽ mở khi người nhận trả lời." : "Chưa có đáp án giấu. Thêm vào nếu bạn muốn."}
        ${c.showAnswer || !c.answer ? `<textarea id="aEdit" rows="2" style="margin-top:8px" placeholder="Đáp án (không bắt buộc)" aria-label="Đáp án bí mật">${esc(c.answer)}</textarea>` : ""}
      </div></div>
      ${c.answer ? `<button class="btn ghost sm" type="button" id="btnToggleAns">${c.showAnswer ? "🙈 Giấu lại đáp án" : "👁 Xem / sửa đáp án đã giấu"}</button>` : ""}
      ${c.audioId ? `<div class="btns">${playBtn(c.audioId, "▶ Nghe lại giọng mình")}<button class="btn danger sm" type="button" id="btnDropAudio">🗑 Bỏ bản ghi</button></div>` : ""}
      <div class="label" id="toLbl">Gửi cho ai?</div>
      <div class="chips" role="group" aria-labelledby="toLbl">
        <button type="button" class="chip" data-to="${ALL}" aria-pressed="${c.recipient === ALL}">👨‍👩‍👧‍👦 Cả nhà</button>
        ${others.map(m => `<button type="button" class="chip" data-to="${m.id}" aria-pressed="${c.recipient === m.id}">${emoji(m)} ${esc(displayName(m))}</button>`).join("")}
      </div>
      <button class="btn primary block" type="button" id="btnSend">🚀 Gửi câu đố</button>
      <p class="err" id="sendNote" aria-live="polite"></p>
    </div>`;
}

function renderSent() {
  const box = $("sentPanel");
  if (!ui.sent) { box.innerHTML = ""; return; }
  const target = ui.sent.suggestId ? S.member(ui.sent.suggestId) : null;
  box.innerHTML = `<div class="confirm" tabindex="-1" id="sentCard">
      <span class="big">✅ Đã gửi tới ${esc(ui.sent.toLabel)}!</span>
      <span class="muted">Khi có người trả lời, đáp án sẽ mở và cặp hỏi – đáp được cất vào Sổ Kỷ Niệm.</span>
      <div class="btns">
        ${target ? `<button class="btn primary" type="button" data-become="${target.id}">${emoji(target)} Đổi sang ${esc(displayName(target))} để thử giải</button>` : ""}
        <button class="btn secondary" type="button" id="btnNewOne">➕ Ra đề khác</button>
      </div></div>`;
}

function resetCompose() {
  ui.compose = { transcript: "", question: "", answer: "", audioId: null, recipient: ALL, method: "", showAnswer: false, ready: false };
  S.clearDraft();
}
export function persistDraft() {
  const c = ui.compose;
  if (c.transcript || c.question || c.answer || c.audioId) S.saveDraft(c); else S.clearDraft();
}
function keepFocus(render, sel) { render(); const el = document.querySelector(sel); if (el) el.focus({ preventScroll: true }); }

async function runExtract() {
  const c = ui.compose, me = S.me(), status = $("micStatus");
  status.textContent = "⏳ Đang đúc rút câu hỏi…";
  $("btnExtract").disabled = true;
  const audio = c.audioId ? await M.getBlob(c.audioId) : null;
  const key = st().settings.geminiKey;
  let r = null;
  if (c.transcript.trim() || (key && audio)) {
    r = await extract({ key, text: c.transcript, audio, from: me ? displayName(me) : "một người trong nhà", to: recipientLabel(c.recipient) });
  }
  $("btnExtract").disabled = false;
  if (r && r.transcript && !c.transcript) c.transcript = r.transcript;
  if (r && r.challenge_question) {
    c.question = r.challenge_question; c.answer = r.hidden_answer || ""; c.method = r.method;
    c.keyIssue = [400, 401, 403].includes(r.status);
    status.textContent = "";
  } else if (audio) {
    c.question = `🎧 Nghe câu đố bằng giọng của ${me ? displayName(me) : "người ra đề"} nhé!`;
    c.answer = ""; c.method = "manual";
    status.textContent = "Máy chưa nghe ra chữ, nhưng giọng của bạn đã được giữ lại. Gửi luôn được.";
  } else { status.textContent = ""; return; }
  c.ready = true; c.showAnswer = false; ui.sent = null;
  persistDraft(); renderCompose();
  $("composeResult").scrollIntoView({ behavior: ENV.reducedMotion ? "auto" : "smooth", block: "start" });
}

function sendChallenge() {
  const c = ui.compose, me = S.me();
  const q = (document.getElementById("qEdit")?.value ?? c.question).trim();
  const a = (document.getElementById("aEdit")?.value ?? c.answer).trim();
  if (!me) { $("sendNote").textContent = "Bạn chọn mình là ai trước nhé (nút trên cùng bên trái)."; return; }
  if (!q && !c.audioId) { $("sendNote").textContent = "Bạn viết câu đố vào ô bên trên nhé."; $("qEdit")?.focus(); return; }
  const ch = {
    id: S.uid("c"), fromId: me.id, toId: c.recipient, question: (q || "🎧 Nghe câu đố bằng giọng nói nhé!").slice(0, 300),
    hiddenAnswer: a.slice(0, 500), transcript: c.transcript, audioId: c.audioId, createdAt: Date.now(), status: "open",
  };
  st().challenges.push(ch);
  st().activity.push({ id: S.uid("act"), at: Date.now(), by: me.id, kind: "quiz", text: `${displayName(me)} gửi câu đố cho ${recipientLabel(c.recipient)}` });
  if (!S.save()) { toast("Máy hết chỗ lưu. Hãy sao lưu và xóa bớt ảnh cũ.", "error"); return; }
  guardTaps();
  M.buzz([40, 60, 40]); M.chime("send");
  const toLabel = recipientLabel(c.recipient);
  let suggestId = c.recipient !== ALL ? c.recipient : null;
  if (!suggestId) {
    const myGen = ROLE_GEN[me.role];
    const other = S.activeMembers().find(m => m.id !== me.id && ROLE_GEN[m.role] !== myGen) || S.activeMembers().find(m => m.id !== me.id);
    suggestId = other ? other.id : null;
  }
  ui.sent = { toLabel, suggestId };
  resetCompose();
  renderCompose(); hooks.onChange();
  M.speak(`Đã gửi thử thách tới ${toLabel}.`, st().settings.ttsRate);
  const card = $("sentCard"); if (card) { card.focus({ preventScroll: true }); card.scrollIntoView({ behavior: ENV.reducedMotion ? "auto" : "smooth", block: "center" }); }
}

/* ---------- Ghi âm chung (soạn đề + trả lời) ---------- */
function setRecordingUI(on, kind) {
  $("topbar").classList.toggle("recording", on);
  $("recBanner").hidden = !on;
  document.body.classList.toggle("is-recording", on);
  if (kind === "compose") {
    const b = $("btnMic");
    b.classList.toggle("recording", on);
    $("micLabel").textContent = on ? "Bấm để dừng" : "Bấm để nói";
    b.setAttribute("aria-pressed", on ? "true" : "false");
    $("wave").classList.toggle("on", on);
  }
}

function drawWave(canvas, rec) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height, bars = 24;
  const lv = rec.levels();
  ctx.clearRect(0, 0, W, H);
  const bw = W / bars;
  for (let i = 0; i < bars; i++) {
    let v;
    if (lv) { const idx = Math.floor((i / bars) * lv.length * 0.7); v = lv[idx] / 255; } else v = 0.3 + 0.25 * Math.sin(Date.now() / 160 + i);
    const h = Math.max(8, v * H), x = i * bw + bw * 0.2, y = (H - h) / 2, w = bw * 0.6;
    ctx.fillStyle = "#A9452F";
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(w / 2, 6)); ctx.fill(); } else ctx.fillRect(x, y, w, h);
  }
}

const MAX_REC_MS = 3 * 60 * 1000;
async function startRecording(kind, cid) {
  if (ui.rec) return;
  M.stopAudio(); M.stopSpeak(); M.buzz(50);
  const statusEl = () => kind === "compose" ? $("micStatus") : document.querySelector(`[data-recstatus="${cid}"]`);
  if (kind === "compose") { $("btnMic").classList.add("busy"); $("micStatus").textContent = "⏳ Đang mở micro… Máy hỏi thì bạn bấm Cho phép nhé."; ui.micFallback = ""; renderMicFallback(); }
  ui.rec = { kind, cid, pending: true };
  let stream;
  try {
    stream = await M.openMic({
      onSlow: () => {
        if (kind === "compose") { ui.micFallback = "slow"; renderMicFallback(); }
        else { ui.answerMicNote.add(cid); const n = document.querySelector(`[data-micnote="${cid}"]`); if (n) n.hidden = false; }
      },
    });
  } catch {
    ui.rec = null;
    if (kind === "compose") { $("btnMic").classList.remove("busy"); $("micStatus").textContent = ""; ui.micFallback = "fail"; renderMicFallback(); $("transcript").focus({ preventScroll: true }); }
    else { ui.answerText.add(cid); ui.answerMicNote.add(cid); renderAnswers(); }
    return;
  }
  if (kind === "compose") { $("btnMic").classList.remove("busy"); ui.micFallback = ""; renderMicFallback(); } else ui.answerMicNote.delete(cid);
  let recorder;
  try { recorder = new M.VoiceRecorder(stream); recorder.start(); }
  catch {
    stream.getTracks().forEach(t => t.stop());
    ui.rec = null;
    if (kind === "compose") { $("micStatus").textContent = ""; ui.micFallback = "fail"; renderMicFallback(); }
    else { ui.answerText.add(cid); ui.answerMicNote.add(cid); renderAnswers(); }
    return;
  }
  const prevText = kind === "compose" ? ui.compose.transcript : "";
  const live = new M.LiveTranscriber(text => {
    if (kind === "compose") { ui.compose.transcript = text; $("transcript").value = text; }
    else { ui.rec && (ui.rec.liveText = text); const el = document.querySelector(`[data-livetext="${cid}"]`); if (el) el.textContent = text; }
  });
  live.start();
  ui.rec = { kind, cid, recorder, live, prevText, raf: 0, liveText: "" };
  setRecordingUI(true, kind);
  if (kind === "answer") renderAnswers();
  const tick = () => {
    if (!ui.rec || ui.rec.recorder !== recorder) return;
    const canvas = kind === "compose" ? $("wave") : document.querySelector(`[data-wave="${cid}"]`);
    if (canvas) drawWave(canvas, recorder);
    const s = statusEl(); if (s) s.textContent = `● Máy đang nghe… ${fmtTime(recorder.elapsed)}`;
    if (recorder.elapsed > MAX_REC_MS) { stopRecording(); return; }
    ui.rec.raf = requestAnimationFrame(tick);
  };
  tick();
}

export async function stopRecording() {
  const r = ui.rec;
  if (!r || !r.recorder) return;
  cancelAnimationFrame(r.raf);
  const finalText = r.live.stop();
  const { blob, ms } = await r.recorder.stop();
  ui.rec = null;
  setRecordingUI(false, r.kind);
  M.buzz(40);
  const short = !blob || ms < 1200 || blob.size < 1500;
  if (r.kind === "compose") {
    $("micStatus").textContent = "";
    if (short) { $("micStatus").textContent = "Đoạn vừa rồi ngắn quá, bạn bấm nói lại nhé."; return; }
    if (ui.compose.audioId) M.delBlob(ui.compose.audioId);
    const id = S.uid("a");
    await M.putBlob(id, blob);
    ui.compose.audioId = id;
    if (!ui.compose.transcript.trim() && r.prevText) ui.compose.transcript = r.prevText;
    else if (finalText && finalText.length > ui.compose.transcript.length) ui.compose.transcript = finalText;
    $("transcript").value = ui.compose.transcript;
    persistDraft(); runExtract();
  } else {
    if (short) { renderAnswers(); const s = document.querySelector(`[data-recstatus="${r.cid}"]`); if (s) s.textContent = "Đoạn vừa rồi ngắn quá, bạn bấm nói lại nhé."; return; }
    const id = S.uid("a");
    await M.putBlob(id, blob);
    solve(r.cid, { answerAudioId: id, answerText: (r.liveText || finalText || "").trim() });
  }
}

/* ---------- Câu đố cần giải ---------- */
export function hydratePhotos(root, scope) {
  root.querySelectorAll("img[data-photo]").forEach(async img => {
    const b = await M.getBlob(img.dataset.photo);
    if (b && img.isConnected) img.src = M.makeUrl(b, scope);
  });
}

export function answerBlock(c) {
  const solver = S.member(c.solvedBy);
  const parts = [];
  if (c.answerText) parts.push(`<p><b>${esc(displayName(solver))} trả lời:</b> ${esc(c.answerText)}</p>`);
  if (c.answerPhotoId) parts.push(`<img class="answer-photo" data-photo="${c.answerPhotoId}" alt="Ảnh trả bài của ${esc(displayName(solver))}">`);
  if (c.answerAudioId) parts.push(`<div class="btns">${playBtn(c.answerAudioId, `▶ Nghe giọng ${solver ? solver.role : "người đáp"}`)}</div>`);
  return parts.join("");
}

function taskCard(c, solvedView) {
  const from = S.member(c.fromId), fromName = displayName(from);
  const recNow = ui.rec && ui.rec.kind === "answer" && ui.rec.cid === c.id;
  const pending = ui.rec && ui.rec.pending && ui.rec.cid === c.id;
  const head = `
    <div class="row between"><div class="from"><span class="av sm" aria-hidden="true">${emoji(from)}</span>
      <span class="ell">${esc(fromName)} đố ${esc(c.toId === ALL ? "cả nhà" : displayName(S.member(c.toId)))}</span></div>
      <span class="cap nowrap">${timeAgo(c.createdAt)}</span></div>
    <p class="qtext">${esc(c.question)}</p>
    <div class="btns"><button class="btn secondary sm" type="button" data-speak="${c.id}">🔊 Đọc to</button>
      ${c.audioId ? playBtn(c.audioId, `▶ Giọng ${from ? from.role : "gốc"}`) : ""}</div>`;
  if (solvedView) {
    return `<article class="card qtask solved stack" data-card="${c.id}">
      <p class="cheer">🎉 Tuyệt quá! ${esc(displayName(S.member(c.solvedBy)))} đã trả lời ${esc(fromName)}.</p>
      ${head}
      <div class="reveal">🔓 <b>Đáp án của ${esc(fromName)}:</b><br>${c.hiddenAnswer ? esc(c.hiddenAnswer) : (c.audioId ? "Nghe giọng gốc ở nút bên trên nhé." : "Người ra đề không giấu đáp án, cả nhà cùng bàn nhé.")}</div>
      ${answerBlock(c)}
      <div class="btns">${c.hiddenAnswer ? `<button class="btn secondary sm" type="button" data-speakans="${c.id}">🔊 Đọc to đáp án</button>` : ""}
        <button class="btn soft sm" type="button" data-nav="memories">📖 Xem trong Sổ Kỷ Niệm</button></div>
    </article>`;
  }
  const lock = c.hiddenAnswer ? `<div class="lockbox"><span class="lk" aria-hidden="true">🔒</span><div>Đáp án bí mật sẽ mở khi bạn trả lời.</div></div>` : "";
  let body;
  if (recNow || pending) {
    body = `<div class="inline-rec">
        <button class="mic recording" type="button" data-stoprec="${c.id}" ${pending ? "disabled" : ""}>
          <span class="ring r1" aria-hidden="true"></span><span class="ring r2" aria-hidden="true"></span>
          <span class="mic-icon" aria-hidden="true">⏹</span><span class="mic-label">${pending ? "Đợi chút" : "Nói xong"}</span>
        </button>
        <canvas class="wave on" data-wave="${c.id}" width="600" height="120" aria-hidden="true"></canvas>
        <p class="mic-status" data-recstatus="${c.id}" aria-live="polite">${pending ? "⏳ Đang mở micro…" : ""}</p>
        <p class="cap" data-livetext="${c.id}"></p></div>`;
  } else {
    const typing = ui.answerText.has(c.id);
    body = `<div class="label">Trả lời bằng:</div>
      <div class="btns">
        <button class="btn primary" type="button" data-answer-voice="${c.id}">🎙️ Nói</button>
        <button class="btn secondary" type="button" data-answer-photo="${c.id}">📸 Chụp ảnh</button>
        ${typing ? "" : `<button class="btn secondary" type="button" data-answer-type="${c.id}">⌨️ Gõ chữ</button>`}
      </div>
      <p class="mic-status" data-recstatus="${c.id}" aria-live="polite"></p>
      <div class="soft-note" data-micnote="${c.id}" ${ui.answerMicNote.has(c.id) ? "" : "hidden"}>🙂 Nếu máy đang hỏi, bạn bấm <b>Cho phép</b>. Micro chưa chạy thì chụp ảnh hoặc gõ chữ trả lời nhé.</div>
      ${typing ? `<div class="field"><label for="ans_${c.id}">Gõ câu trả lời</label>
        <textarea id="ans_${c.id}" rows="2" data-anstext="${c.id}" placeholder="Viết câu trả lời của bạn…"></textarea></div>
        <button class="btn primary block" type="button" data-answer-send="${c.id}">✅ Gửi câu trả lời</button>` : ""}`;
  }
  return `<article class="card qtask stack" data-card="${c.id}">${head}${lock}${body}</article>`;
}

export function renderAnswers() {
  const me = S.me();
  const body = $("p3Body");
  M.revokeScope("p3");
  if (!me) { body.innerHTML = `<div class="card empty"><div class="em">🙋</div><p>Chọn bạn là ai để xem câu đố gửi cho bạn nhé.</p></div>`; return; }
  const tasks = S.openTasksFor(me.id);
  const solved = ui.justSolved.map(id => st().challenges.find(c => c.id === id)).filter(Boolean);
  let html = solved.map(c => taskCard(c, true)).join("") + tasks.map(c => taskCard(c, false)).join("");
  if (!tasks.length) {
    html += `<div class="card empty"><div class="em">🌿</div>
      <p>${solved.length ? "Bạn đã giải hết câu đố rồi." : "Chưa có câu đố nào cho bạn."} Lúc rảnh, mình đố lại cả nhà một câu nhé.</p>
      <button class="btn primary" type="button" data-nav="create" data-mode="quiz">🎙️ Ra câu đố</button></div>`;
  }
  body.innerHTML = `<div class="stack">${html}</div>`;
  hydratePhotos(body, "p3");
}
export const openCount = id => S.openTasksFor(id).length;

function solve(cid, data) {
  const c = st().challenges.find(x => x.id === cid);
  const me = S.me();
  if (!c || !me) return;
  Object.assign(c, data, { status: "done", solvedBy: me.id, solvedAt: Date.now() });
  st().activity.push({ id: S.uid("act"), at: Date.now(), by: me.id, kind: "quiz", text: `${displayName(me)} giải câu đố của ${displayName(S.member(c.fromId))}` });
  S.save();
  guardTaps();
  ui.answerText.delete(cid); ui.answerMicNote.delete(cid);
  ui.justSolved = [cid, ...ui.justSolved.filter(x => x !== cid)].slice(0, 3);
  renderAnswers(); hooks.onChange();
  M.buzz([60, 80, 60]); M.chime("unlock");
  const card = document.querySelector(`[data-card="${cid}"]`);
  if (card) card.scrollIntoView({ behavior: ENV.reducedMotion ? "auto" : "smooth", block: "start" });
  setTimeout(() => {
    if (c.audioId) M.playBlob(c.audioId);
    else if (c.hiddenAnswer) M.speak(`Đáp án của ${displayName(S.member(c.fromId))} là: ${c.hiddenAnswer}`, st().settings.ttsRate);
  }, 900);
}

/* ---------- Gắn sự kiện (1 lần) ---------- */
export function initQuiz(h) {
  hooks = { ...hooks, ...h };
  const d = S.loadDraft();
  if (d) {
    ui.compose = { ...ui.compose, ...d, showAnswer: false }; delete ui.compose.at;
    if (ui.compose.recipient !== ALL && !S.member(ui.compose.recipient)) ui.compose.recipient = ALL;
  }
  renderWebviewGuide();

  $("p2Webview").addEventListener("click", async e => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.id === "btnChrome") { const ok = await tryOpenInChrome(); if (!ok) { ui.wvManual = true; renderWebviewGuide(true); } }
    if (t.id === "btnCopyLink") {
      try { await navigator.clipboard.writeText(location.href); toast("Đã chép link. Dán vào Chrome hoặc Safari là mở được."); }
      catch { toast("Bạn nhấn giữ thanh địa chỉ để chép link nhé."); }
    }
  });
  $("micFallback").addEventListener("click", e => { if (e.target.id === "btnMicHelp") { renderWebviewGuide(true); $("p2Webview").scrollIntoView({ behavior: "smooth" }); } });
  $("transcript").addEventListener("input", e => { ui.compose.transcript = e.target.value; persistDraft(); });
  $("composeResult").addEventListener("input", e => {
    if (e.target.id === "qEdit") {
      ui.compose.question = e.target.value;
      const n = countWords(e.target.value), q = $("qCount");
      q.textContent = `${n}/20 chữ${n > 20 ? " · nên ngắn hơn" : ""}`; q.classList.toggle("over", n > 20);
    }
    if (e.target.id === "aEdit") ui.compose.answer = e.target.value;
    persistDraft();
  });
  $("composeResult").addEventListener("click", e => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.to) { ui.compose.recipient = t.dataset.to; M.buzz(20); keepFocus(renderComposeResult, `[data-to="${t.dataset.to}"]`); persistDraft(); return; }
    if (t.dataset.play) { M.playBlob(t.dataset.play); return; }
    if (t.id === "btnToggleAns") { ui.compose.showAnswer = !ui.compose.showAnswer; renderComposeResult(); return; }
    if (t.id === "btnDropAudio") { M.stopAudio(); M.delBlob(ui.compose.audioId); ui.compose.audioId = null; persistDraft(); renderComposeResult(); return; }
    if (t.id === "btnSend") sendChallenge();
  });
  $("sentPanel").addEventListener("click", e => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.become) { const id = t.dataset.become; ui.sent = null; renderSent(); hooks.become(id, () => hooks.go("tasks", { seg: "quiz" })); }
    if (t.id === "btnNewOne") { ui.sent = null; renderSent(); window.scrollTo({ top: 0, behavior: "smooth" }); }
  });
  $("btnSuggest").addEventListener("click", () => {
    if (ui.rec) return;
    const me = S.me(), c = ui.compose;
    const myGen = me ? ROLE_GEN[me.role] : 0;
    const rec = c.recipient !== ALL ? S.member(c.recipient) : null;
    let kind;
    if (rec) kind = ROLE_GEN[rec.role] < myGen ? "nho" : "do";
    else kind = myGen === 2 ? "nho" : myGen === 0 ? "do" : (Math.random() < 0.5 ? "do" : "nho");
    const pool = PROMPTS.map((p, i) => ({ ...p, i })).filter(p => p.kind === kind && p.i !== ui.lastPrompt);
    const p = pool[Math.floor(Math.random() * pool.length)];
    ui.lastPrompt = p.i;
    c.question = fill(p.text, terms(c.recipient)); c.answer = p.answer; c.transcript = "";
    c.method = "prompt"; c.ready = true; c.showAnswer = false; ui.sent = null;
    M.buzz(20); persistDraft(); renderCompose();
    M.speak(c.question, st().settings.ttsRate);
    $("composeResult").scrollIntoView({ behavior: ENV.reducedMotion ? "auto" : "smooth", block: "start" });
  });
  $("btnExtract").addEventListener("click", () => {
    if (ui.rec) return;
    if (!ui.compose.transcript.trim()) { $("micStatus").textContent = "Bạn bấm nút tròn để nói, hoặc gõ vài chữ vào ô nhé."; $("transcript").focus(); return; }
    runExtract();
  });
  $("btnMic").addEventListener("click", () => {
    if (ui.rec && ui.rec.kind === "compose") { if (ui.rec.recorder && ui.rec.recorder.elapsed > 800) stopRecording(); return; }
    if (ui.rec) return;
    ui.sent = null; renderSent();
    startRecording("compose");
  });

  $("p3Body").addEventListener("click", e => {
    const t = e.target.closest("button"); if (!t) return;
    const dd = t.dataset;
    const find = id => st().challenges.find(c => c.id === id);
    if (dd.speak) { const c = find(dd.speak); if (c) M.speak(c.question, st().settings.ttsRate); return; }
    if (dd.speakans) { const c = find(dd.speakans); if (c) M.speak(`Đáp án là: ${c.hiddenAnswer}`, st().settings.ttsRate); return; }
    if (dd.play) { M.playBlob(dd.play); return; }
    if (dd.answerVoice) { startRecording("answer", dd.answerVoice); renderAnswers(); return; }
    if (dd.stoprec) { if (ui.rec && ui.rec.recorder && ui.rec.recorder.elapsed > 800) stopRecording(); return; }
    if (dd.answerPhoto) { if (ui.rec) return; ui.photoFor = dd.answerPhoto; $("photoInput").value = ""; $("photoInput").click(); return; }
    if (dd.answerType) { ui.answerText.add(dd.answerType); renderAnswers(); const ta = document.getElementById(`ans_${dd.answerType}`); if (ta) ta.focus(); return; }
    if (dd.answerSend) {
      const ta = document.getElementById(`ans_${dd.answerSend}`);
      const txt = ta ? ta.value.trim().slice(0, 500) : "";
      if (!txt) { if (ta) { ta.placeholder = "Bạn viết vài chữ trả lời nhé…"; ta.focus(); } return; }
      solve(dd.answerSend, { answerText: txt });
    }
  });
  $("photoInput").addEventListener("change", async e => {
    const f = e.target.files && e.target.files[0];
    const cid = ui.photoFor; ui.photoFor = null;
    if (!f || !cid) return;
    toast("⏳ Đang cất ảnh…", "", 1500);
    const blob = await M.compressImage(f);
    const id = S.uid("p");
    await M.putBlob(id, blob);
    solve(cid, { answerPhotoId: id });
  });

  M.onPlayChange(() => {
    document.querySelectorAll("[data-play]").forEach(b => { b.textContent = M.isPlaying(b.dataset.play) ? "⏸ Dừng" : (b.dataset.label || "▶ Nghe"); });
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") { M.stopSpeak(); M.stopAudio(); if (ui.rec && ui.rec.recorder) stopRecording(); persistDraft(); }
  });
  window.addEventListener("pagehide", persistDraft);
}

export function resetQuizUI() { resetCompose(); ui.justSolved = []; ui.sent = null; ui.answerText.clear(); }
