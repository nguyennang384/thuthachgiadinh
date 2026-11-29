import { ENV, tryOpenInChrome } from "./env.js";
import * as S from "./store.js";
import { ROLES, ROLE_EMOJI, ROLE_GEN, ALL, displayName } from "./store.js";
import * as M from "./media.js";
import { extract, countWords } from "./parser.js";
import { PROMPTS } from "./prompts.js";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const st = () => S.state;

/* ======================= Trạng thái giao diện ======================= */
const ui = {
  page: 1,
  tab: "tasks",
  compose: { transcript: "", question: "", answer: "", audioId: null, recipient: ALL, method: "", showAnswer: false, ready: false },
  sent: null,            // { toLabel, suggestId }
  rec: null,             // { kind: 'compose'|'answer', cid, recorder, live, raf, prevText }
  micFallback: "",       // lý do đang hiện lối thay thế
  answerText: new Set(), // các thẻ đang mở ô gõ trả lời
  answerMicNote: new Set(),
  justSolved: [],        // thẻ vừa giải trong phiên này (hiện ở đầu danh sách)
  photoFor: null,
  lastPrompt: -1,
  wvManual: false,
};

/* ======================= Tiện ích ======================= */
let toastTimer = 0;
function toast(msg, ms = 3200) {
  const t = $("toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}
function timeAgo(ts) {
  const d = Math.max(0, Date.now() - ts), m = Math.round(d / 60000);
  if (m < 1) return "vừa xong";
  if (m < 60) return `${m} phút trước`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} giờ trước`;
  const dd = Math.round(h / 24);
  if (dd < 7) return `${dd} ngày trước`;
  return new Date(ts).toLocaleDateString("vi-VN");
}
const fmtTime = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const emoji = m => (m ? ROLE_EMOJI[m.role] || "🙂" : "👨‍👩‍👧‍👦");
const recipientLabel = id => id === ALL ? "Cả nhà" : displayName(S.member(id));
const lowerTerm = r => (["Con", "Cháu"].includes(r) ? r.toLowerCase() : r);

// Cách người nói tự xưng và gọi người nhận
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
    if (ROLE_GEN[r] < myGen) ban = r;                       // gọi người lớn hơn theo vai
    else if (myGen === 0 && r !== "Cháu") ban = "con";       // ông bà gọi bố mẹ là con
    else ban = lowerTerm(r);
  }
  return { toi, ban };
}
function fill(tpl, t) {
  const cap = s => s.charAt(0).toLocaleUpperCase("vi") + s.slice(1);
  return tpl.replace(/\{Toi\}/g, cap(t.toi)).replace(/\{toi\}/g, lowerTerm(t.toi))
    .replace(/\{Ban\}/g, cap(t.ban)).replace(/\{ban\}/g, t.ban);
}

/* ======================= Chống chạm đúp (tay run) ======================= */
// Sau một thao tác làm đổi giao diện lớn (gửi đề, mở khóa, đổi vai), nuốt các cú chạm trong 700ms
// để cú chạm thứ hai không rơi trúng nút mới vừa hiện ra dưới ngón tay.
let tapGuardUntil = 0;
const guardTaps = (ms = 700) => { tapGuardUntil = Date.now() + ms; };
document.addEventListener("click", e => {
  if (Date.now() < tapGuardUntil) { e.stopPropagation(); e.preventDefault(); }
}, true);

/* ======================= Pager & điều hướng ======================= */
const pager = $("pager");
const pages = [$("page0"), $("page1"), $("page2")];
let pushedHistory = false;

function setActive(idx) {
  if (idx === ui.page) return;
  ui.page = idx;
  document.querySelectorAll(".navbtn").forEach(b => {
    if (Number(b.dataset.go) === idx) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  pages.forEach((p, i) => p.setAttribute("aria-hidden", i === idx ? "false" : "true"));
  if (idx === 2) renderP3();
  if (idx !== 1 && !pushedHistory) { try { history.pushState({ sub: 1 }, ""); pushedHistory = true; } catch { /* bỏ qua */ } }
}
function goTo(idx, instant = false) {
  if (ui.rec) return; // đang ghi âm thì không rời trang
  const left = idx * pager.clientWidth;
  pager.scrollTo({ left, behavior: instant || ENV.reducedMotion ? "auto" : "smooth" });
  setActive(idx);
}
function initPager() {
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting && e.intersectionRatio >= 0.6) setActive(Number(e.target.dataset.idx)); });
  }, { root: pager, threshold: [0.6] });
  pages.forEach(p => io.observe(p));
  let rt = 0;
  window.addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => { pager.scrollLeft = ui.page * pager.clientWidth; }, 120);
  });
  window.addEventListener("popstate", () => {
    pushedHistory = false;
    if (ui.rec) { // đang ghi âm: Back = dừng ghi, ở lại trang
      stopRecording();
      try { history.pushState({ sub: 1 }, ""); pushedHistory = true; } catch { /* bỏ qua */ }
      return;
    }
    if (ui.page !== 1) goTo(1, true);
  });
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-go]");
  if (b) { M.buzz(20); goTo(Number(b.dataset.go)); }
});

/* ======================= Thanh đầu, badge ======================= */
function renderTop() {
  const me = S.me();
  $("whoEmoji").textContent = emoji(me);
  $("whoText").textContent = me ? `Bạn đang là: ${displayName(me)}` : "Chạm để chọn bạn là ai";
}
let lastBadge = -1;
function renderBadge() {
  const me = S.me();
  const n = me ? S.openTasksFor(me.id).length : 0;
  const b = $("badge");
  b.hidden = n === 0;
  b.textContent = n > 9 ? "9+" : String(n);
  b.parentElement.setAttribute("aria-label", n ? `Nhiệm vụ, có ${n} thử thách đang chờ` : "Nhiệm vụ");
  if (n > lastBadge && lastBadge >= 0) { b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); }
  lastBadge = n;
}
function renderAll() { renderTop(); renderBadge(); renderP1(); renderP2(); renderP3(); }

/* ======================= TRANG 1: GIA ĐÌNH ======================= */
let p1Draft = { name: "", role: "" };
function renderP1() {
  const s = st(), me = S.me();
  const keyOn = !!s.settings.geminiKey;
  const elders = s.members.filter(m => ROLE_GEN[m.role] === 0);
  const youngs = s.members.filter(m => ROLE_GEN[m.role] === 2);
  const isElder = me && ROLE_GEN[me.role] === 0;
  if (me && !p1Draft.role) p1Draft = { name: me.sample ? "" : me.name, role: me.sample ? "" : me.role };

  $("p1Body").innerHTML = `
    ${!me ? `<div class="soft-note">👋 Chào cả nhà! Bước đầu tiên: cho máy biết <b>bạn là ai</b> ở bên dưới. Hoặc bấm <b>Đóng vai</b> để chơi thử ngay với gia đình mẫu.</div>` : ""}

    <div class="card warm">
      <h2>🏠 Mã gia đình</h2>
      <div class="code-row">
        <input type="text" class="code-input" id="famCode" value="${esc(s.familyCode)}" maxlength="11" autocomplete="off" autocapitalize="characters" aria-label="Mã gia đình">
        <button class="btn secondary" type="button" id="btnGenCode">🎲 Tạo mã mới</button>
      </div>
      <p class="small">Mã này để cả nhà cùng vào một gia đình. Bản thử hiện lưu trên chính máy này.</p>
    </div>

    <div class="card">
      <h2>🙋 Bạn là ai?</h2>
      <label class="field-label" for="myName">Tên của bạn</label>
      <input type="text" id="myName" value="${esc(p1Draft.name)}" placeholder="Ví dụ: Tư, Hạnh, Bin" autocomplete="given-name">
      <div class="field-label" id="roleLbl">Vai vế trong nhà</div>
      <div class="roles" role="group" aria-labelledby="roleLbl">
        ${ROLES.map(r => `<button type="button" class="chip" data-role="${r}" aria-pressed="${p1Draft.role === r}">${ROLE_EMOJI[r]} ${r}</button>`).join("")}
      </div>
      <div style="height:16px"></div>
      <button class="btn primary" type="button" id="btnSaveMe">✅ Lưu thông tin của tôi</button>
      <p class="small" id="saveMeNote" aria-live="polite"></p>
    </div>

    <div class="card warm">
      <h2>🔄 Đổi vai nhanh để chơi thử</h2>
      <p class="small">Một máy, hai vai: ra đề bằng vai Ông Bà, rồi đổi sang vai Con Cháu để giải.</p>
      <div class="switcher">
        <button class="btn ${isElder ? "secondary" : "accent"}" type="button" data-switch="elder" ${elders.length ? "" : "disabled"}>👴 Đóng vai Ông/Bà</button>
        <button class="btn ${me && ROLE_GEN[me.role] === 2 ? "secondary" : "primary"}" type="button" data-switch="young" ${youngs.length ? "" : "disabled"}>🧒 Đóng vai Con/Cháu</button>
      </div>
    </div>

    <div class="card">
      <h2>👨‍👩‍👧‍👦 Cả nhà (${s.members.length} người)</h2>
      <p class="small">Chạm vào một người để dùng máy với tư cách người đó.</p>
      <div class="members">
        ${s.members.map(m => `
          <button type="button" class="member" data-member="${m.id}" aria-current="${me && me.id === m.id}">
            <span class="av" aria-hidden="true">${emoji(m)}</span>
            <span class="nm">${esc(displayName(m))}</span>
            ${me && me.id === m.id ? `<span class="tag">Đây là tôi</span>` : ""}
          </button>`).join("")}
      </div>
    </div>

    <details class="settings" id="settingsBox">
      <summary>⚙️ Cài đặt thêm (dành cho con cháu)</summary>
      <div class="inner">
        <p class="small">Đang đúc rút câu hỏi bằng: <b>${keyOn ? "Gemini AI (cần mạng)" : "Bộ tách câu trên máy (không cần mạng)"}</b></p>
        <label class="field-label" for="geminiKey">Khóa Gemini (không bắt buộc)</label>
        <input type="password" id="geminiKey" value="${esc(s.settings.geminiKey)}" placeholder="Dán khóa bắt đầu bằng AIza…" autocomplete="off" spellcheck="false">
        <p class="small">Có khóa thì máy nhờ Gemini nghe và tóm câu hỏi chuẩn hơn. Khóa chỉ lưu trên máy này. Để trống app vẫn chạy đủ.</p>
        <div class="stack">
          <button class="btn primary" type="button" id="btnSaveKey">💾 Lưu khóa</button>
          ${keyOn ? `<button class="btn secondary" type="button" id="btnClearKey">Bỏ khóa, dùng bộ tách trên máy</button>` : ""}
        </div>
        <div class="field-label" id="rateLbl">Tốc độ đọc to</div>
        <div class="chips" role="group" aria-labelledby="rateLbl">
          <button type="button" class="chip" data-rate="0.8" aria-pressed="${s.settings.ttsRate === 0.8}">🐢 Chậm rãi</button>
          <button type="button" class="chip" data-rate="0.9" aria-pressed="${s.settings.ttsRate === 0.9}">🙂 Vừa (0.9)</button>
          <button type="button" class="chip" data-rate="1" aria-pressed="${s.settings.ttsRate === 1}">🐇 Bình thường</button>
        </div>
        <div style="height:20px"></div>
        <div id="resetZone">
          <button class="btn ghost" type="button" id="btnReset">🧹 Xóa dữ liệu chơi thử</button>
        </div>
      </div>
    </details>`;
}

function becomeMember(id) {
  if (ui.rec) return;
  st().meId = id; S.save();
  guardTaps();
  p1Draft = { name: "", role: "" };
  ui.answerText.clear(); ui.justSolved = [];
  M.buzz(30);
  renderAll();
  toast(`Bây giờ bạn là ${displayName(S.me())}`);
}

$("p1Body").addEventListener("click", e => {
  const t = e.target.closest("button");
  if (!t) return;
  if (t.dataset.role) {
    p1Draft.name = $("myName").value; p1Draft.role = t.dataset.role; M.buzz(20); renderP1(); return;
  }
  if (t.dataset.member) { becomeMember(t.dataset.member); return; }
  if (t.dataset.switch) {
    const want = t.dataset.switch === "elder" ? 0 : 2;
    const pool = st().members.filter(m => ROLE_GEN[m.role] === want);
    if (!pool.length) return;
    const cur = pool.findIndex(m => m.id === st().meId);
    becomeMember(pool[(cur + 1) % pool.length].id);
    return;
  }
  if (t.dataset.rate) { st().settings.ttsRate = Number(t.dataset.rate); S.save(); renderP1(); M.speak("Đọc thử tốc độ này.", st().settings.ttsRate); return; }
  switch (t.id) {
    case "btnGenCode": st().familyCode = S.genFamilyCode(); S.save(); renderP1(); M.buzz(20); toast(`Mã mới: ${st().familyCode}`); break;
    case "btnSaveMe": saveMe(); break;
    case "btnSaveKey": {
      const k = $("geminiKey").value.trim();
      st().settings.geminiKey = k; S.save(); renderP1(); $("settingsBox").open = true;
      toast(k ? "Đã lưu khóa. Lần đúc rút sau sẽ nhờ Gemini." : "Đã để trống. Máy dùng bộ tách câu có sẵn.");
      break;
    }
    case "btnClearKey": st().settings.geminiKey = ""; S.save(); renderP1(); $("settingsBox").open = true; toast("Đã bỏ khóa."); break;
    case "btnReset":
      $("resetZone").innerHTML = `<div class="soft-note">Xóa hết thử thách, giọng nói và ảnh đã lưu trên máy này? Gia đình mẫu sẽ được dựng lại.
        <div class="stack" style="margin-top:14px"><button class="btn accent" type="button" id="btnResetYes">Đồng ý xóa</button>
        <button class="btn secondary" type="button" id="btnResetNo">Thôi, giữ lại</button></div></div>`;
      break;
    case "btnResetNo": renderP1(); $("settingsBox").open = true; break;
    case "btnResetYes":
      M.stopAudio(); M.stopSpeak();
      S.resetAll(); M.clearBlobs();
      resetCompose(); ui.justSolved = []; ui.sent = null; p1Draft = { name: "", role: "" };
      renderAll(); toast("Đã dọn sạch. Gia đình mẫu đã sẵn sàng.");
      break;
  }
});
$("p1Body").addEventListener("input", e => {
  if (e.target.id === "famCode") {
    const v = S.normalizeFamilyCode(e.target.value);
    if (v !== e.target.value) e.target.value = v;
    st().familyCode = v; S.save();
  }
  if (e.target.id === "myName") p1Draft.name = e.target.value;
});

function saveMe() {
  const name = $("myName").value.trim();
  const role = p1Draft.role;
  const note = $("saveMeNote");
  if (!name || !role) {
    note.textContent = !name && !role ? "Bạn viết tên và chọn vai vế giúp nhé." : !name ? "Bạn viết thêm tên nhé." : "Bạn chọn vai vế (Ông, Bà, Bố…) nhé.";
    (!name ? $("myName") : document.querySelector("[data-role]")).focus();
    return;
  }
  const s = st();
  let m = s.members.find(x => !x.sample && x.name.toLowerCase() === name.toLowerCase() && x.role === role);
  if (!m) {
    const meNow = S.me();
    if (meNow && !meNow.sample) { meNow.name = name; meNow.role = role; m = meNow; }
    else { m = { id: S.uid("m"), name, role }; s.members.push(m); }
  }
  s.meId = m.id; S.save();
  M.buzz(40); M.chime("send");
  renderAll();
  toast(`Đã lưu. Chào ${displayName(m)}!`);
  M.speak(`Chào ${displayName(m)}. Mình sang trang Ra đề nhé.`, s.settings.ttsRate);
  setTimeout(() => goTo(S.openTasksFor(m.id).length ? 2 : 1), 900);
}

/* ======================= TRANG 2: RA ĐỀ ======================= */
const WV_SVG = `
<svg viewBox="0 0 320 214" role="img" aria-label="Hình minh họa: bấm dấu ba chấm góc trên bên phải, rồi chọn Mở bằng trình duyệt">
  <rect x="44" y="4" width="232" height="206" rx="22" fill="#fff" stroke="#1E1B18" stroke-width="4"/>
  <path d="M46 26 a20 20 0 0 1 20 -20 h188 a20 20 0 0 1 20 20 v20 h-228 z" fill="#E4D9C8"/>
  <circle cx="244" cy="26" r="17" fill="#C84B31"/>
  <circle cx="236" cy="26" r="3" fill="#fff"/><circle cx="244" cy="26" r="3" fill="#fff"/><circle cx="252" cy="26" r="3" fill="#fff"/>
  <circle cx="298" cy="26" r="16" fill="#8E3320"/>
  <text x="298" y="33" text-anchor="middle" font-size="20" font-weight="800" fill="#fff">1</text>
  <path d="M281 26 H266" stroke="#8E3320" stroke-width="5" stroke-linecap="round"/>
  <rect x="62" y="62" width="196" height="50" rx="12" fill="#FFF8EE" stroke="#2D6A4F" stroke-width="4"/>
  <text x="160" y="94" text-anchor="middle" font-size="18" font-weight="800" fill="#1F4D39">Mở bằng trình duyệt</text>
  <circle cx="22" cy="87" r="16" fill="#1F4D39"/>
  <text x="22" y="94" text-anchor="middle" font-size="20" font-weight="800" fill="#fff">2</text>
  <path d="M39 87 H58" stroke="#1F4D39" stroke-width="5" stroke-linecap="round"/>
  <rect x="62" y="130" width="180" height="12" rx="6" fill="#E4D9C8"/>
  <rect x="62" y="154" width="140" height="12" rx="6" fill="#E4D9C8"/>
  <rect x="62" y="178" width="160" height="12" rx="6" fill="#E4D9C8"/>
</svg>`;

function renderWebviewGuide(force = false) {
  const box = $("p2Webview");
  const show = ENV.isWebView || force;
  if (!show) { box.innerHTML = ""; return; }
  box.innerHTML = `
    <div class="wv-guide">
      <h2>🌐 Mở bằng trình duyệt để nói được</h2>
      <p class="small">Bạn đang mở trong ${esc(ENV.appName)}. Nếu bấm micro chưa thấy gì, làm 2 bước như hình:</p>
      ${WV_SVG}
      <div class="stack">
        ${ENV.os === "android" ? `<button class="btn primary" type="button" id="btnChrome">🌐 Mở bằng Chrome</button>` : ""}
        <button class="btn secondary" type="button" id="btnCopyLink">📋 Sao chép đường link</button>
      </div>
      ${ui.wvManual ? `<p class="small" style="margin-top:12px">Máy chưa tự mở được. Bạn bấm dấu <b>···</b> hoặc <b>⋮</b> góc trên bên phải, chọn <b>Mở bằng trình duyệt</b>.</p>` : ""}
      <p class="small" style="margin-top:12px">Không sao cả: bạn vẫn gõ chữ hoặc bấm <b>Gợi ý câu hỏi</b> ngay tại đây được.</p>
    </div>`;
}
$("p2Webview").addEventListener("click", async e => {
  const t = e.target.closest("button"); if (!t) return;
  if (t.id === "btnChrome") { const ok = await tryOpenInChrome(); if (!ok) { ui.wvManual = true; renderWebviewGuide(true); } }
  if (t.id === "btnCopyLink") {
    try { await navigator.clipboard.writeText(location.href); toast("Đã chép link. Dán vào Chrome hoặc Safari là mở được."); }
    catch { toast("Bạn nhấn giữ thanh địa chỉ để chép link nhé."); }
  }
});

function renderP2() {
  const me = S.me();
  const g = me ? ROLE_GEN[me.role] : 0;
  $("p2Lead").textContent = !me ? "Chọn bạn là ai ở trang Gia đình trước nhé. Hoặc cứ bấm nói thử."
    : g === 2 ? `${displayName(me)} nhờ Ông Bà chỉ giúp một chuyện, hoặc đố Ông Bà một từ mới nhé.`
    : `${displayName(me)} đố con cháu một câu nhé. Lỡ nói cả đáp án cũng không sao, máy sẽ giấu đi.`;
  if ($("transcript").value !== ui.compose.transcript) $("transcript").value = ui.compose.transcript;
  renderMicFallback();
  renderComposeResult();
  renderSent();
}

function renderMicFallback() {
  const box = $("micFallback");
  if (!ui.micFallback) { box.hidden = true; box.innerHTML = ""; return; }
  box.hidden = false;
  box.innerHTML = ui.micFallback === "slow"
    ? `⏳ Nếu máy đang hỏi, bạn bấm <b>Cho phép</b> nhé. Chưa thấy hỏi thì cứ gõ vào ô bên dưới, hoặc bấm <b>💡 Gợi ý câu hỏi</b>.`
    : `🙂 Micro chưa sẵn sàng trên máy này. Bạn gõ câu đố vào ô bên dưới, hoặc bấm <b>💡 Gợi ý câu hỏi</b> là xong.
       ${ENV.isWebView ? "" : `<button class="btn secondary" type="button" id="btnMicHelp">🌐 Xem cách mở bằng trình duyệt</button>`}`;
}
$("micFallback").addEventListener("click", e => { if (e.target.id === "btnMicHelp") { renderWebviewGuide(true); $("p2Webview").scrollIntoView({ behavior: "smooth" }); } });

function renderComposeResult() {
  const c = ui.compose, box = $("composeResult");
  if (!c.ready) { box.innerHTML = ""; return; }
  const me = S.me();
  const others = st().members.filter(m => !me || m.id !== me.id);
  const n = countWords(c.question);
  const methodText = { gemini: "✨ Gemini đã đúc rút giúp.", local: "✨ Máy đã tự đúc rút (không cần mạng).", "local-fallback": c.keyIssue ? "✨ Máy đã tự đúc rút. Khóa Gemini chưa dùng được, nhờ con cháu xem lại." : "✨ Máy đã tự đúc rút (Gemini chưa trả lời kịp).", prompt: "💡 Câu gợi ý, bạn sửa thoải mái.", manual: "" }[c.method] || "";
  box.innerHTML = `
    <div class="card warm">
      <h2>📝 Câu thử thách</h2>
      ${methodText ? `<p class="method">${methodText}</p>` : ""}
      <textarea id="qEdit" class="q-edit" rows="3" aria-label="Câu thử thách">${esc(c.question)}</textarea>
      <div class="counter ${n > 20 ? "over" : ""}" id="qCount">${n}/20 chữ${n > 20 ? " · nên ngắn hơn một chút" : ""}</div>

      <div class="lockbox">
        <span class="lk" aria-hidden="true">🔒</span>
        <div style="flex:1">
          ${c.answer ? "Đáp án bí mật sẽ mở khi người nhận trả lời." : "Chưa có đáp án giấu. Thêm vào nếu bạn muốn."}
          ${c.showAnswer || !c.answer ? `<textarea id="aEdit" rows="2" style="margin-top:10px" placeholder="Đáp án (không bắt buộc)" aria-label="Đáp án bí mật">${esc(c.answer)}</textarea>` : ""}
        </div>
      </div>
      ${c.answer ? `<button class="btn secondary" type="button" id="btnToggleAns">${c.showAnswer ? "🙈 Giấu lại đáp án" : "👁 Xem / sửa đáp án đã giấu"}</button>` : ""}

      ${c.audioId ? `<div class="row2">
        ${playBtn(c.audioId, "▶ Nghe lại giọng mình")}
        <button class="btn secondary" type="button" id="btnDropAudio">🗑 Bỏ bản ghi này</button>
      </div>` : ""}

      <div class="field-label" id="toLbl">Gửi cho ai?</div>
      <div class="chips" role="group" aria-labelledby="toLbl">
        <button type="button" class="chip" data-to="${ALL}" aria-pressed="${c.recipient === ALL}">👨‍👩‍👧‍👦 Cả nhà</button>
        ${others.map(m => `<button type="button" class="chip" data-to="${m.id}" aria-pressed="${c.recipient === m.id}">${emoji(m)} ${esc(displayName(m))}</button>`).join("")}
      </div>
      <div style="height:20px"></div>
      <button class="btn accent huge" type="button" id="btnSend">🚀 ẤN THỬ THÁCH!</button>
      <p class="small" id="sendNote" aria-live="polite"></p>
    </div>`;
}

function renderSent() {
  const box = $("sentPanel");
  if (!ui.sent) { box.innerHTML = ""; return; }
  const target = ui.sent.suggestId ? S.member(ui.sent.suggestId) : null;
  box.innerHTML = `
    <div class="confirm" tabindex="-1" id="sentCard">
      <span class="big">✅ Đã gửi tới ${esc(ui.sent.toLabel)}!</span>
      Khi có người trả lời, đáp án sẽ mở và cặp hỏi – đáp được cất vào Sổ Kỷ Niệm.
      <div class="stack" style="margin-top:16px">
        ${target ? `<button class="btn primary" type="button" data-become="${target.id}">${emoji(target)} Đổi sang vai ${esc(displayName(target))} để thử giải</button>` : ""}
        <button class="btn secondary" type="button" id="btnNewOne">➕ Ra đề khác</button>
      </div>
    </div>`;
}

function resetCompose() {
  ui.compose = { transcript: "", question: "", answer: "", audioId: null, recipient: ALL, method: "", showAnswer: false, ready: false };
  S.clearDraft();
}
function persistDraft() {
  const c = ui.compose;
  if (c.transcript || c.question || c.answer || c.audioId) S.saveDraft(c); else S.clearDraft();
}

$("transcript").addEventListener("input", e => { ui.compose.transcript = e.target.value; persistDraft(); });
$("composeResult").addEventListener("input", e => {
  if (e.target.id === "qEdit") {
    ui.compose.question = e.target.value;
    const n = countWords(e.target.value), q = $("qCount");
    q.textContent = `${n}/20 chữ${n > 20 ? " · nên ngắn hơn một chút" : ""}`;
    q.classList.toggle("over", n > 20);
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
  if (t.dataset.become) { const id = t.dataset.become; ui.sent = null; renderSent(); becomeMember(id); setTimeout(() => goTo(2), 300); }
  if (t.id === "btnNewOne") { ui.sent = null; renderSent(); $("page1").scrollTo({ top: 0, behavior: "smooth" }); }
});
function keepFocus(render, sel) { render(); const el = document.querySelector(sel); if (el) el.focus({ preventScroll: true }); }

// Gợi ý câu hỏi
$("btnSuggest").addEventListener("click", () => {
  if (ui.rec) return;
  const me = S.me();
  const c = ui.compose;
  const myGen = me ? ROLE_GEN[me.role] : 0;
  const rec = c.recipient !== ALL ? S.member(c.recipient) : null;
  let kind;
  if (rec) kind = ROLE_GEN[rec.role] < myGen ? "nho" : "do";
  else kind = myGen === 2 ? "nho" : myGen === 0 ? "do" : (Math.random() < 0.5 ? "do" : "nho");
  const pool = PROMPTS.map((p, i) => ({ ...p, i })).filter(p => p.kind === kind && p.i !== ui.lastPrompt);
  const p = pool[Math.floor(Math.random() * pool.length)];
  ui.lastPrompt = p.i;
  const tm = terms(c.recipient);
  c.question = fill(p.text, tm);
  c.answer = p.answer;
  c.transcript = "";
  c.method = "prompt"; c.ready = true; c.showAnswer = false;
  ui.sent = null;
  M.buzz(20);
  persistDraft();
  renderP2();
  M.speak(c.question, st().settings.ttsRate);
  $("composeResult").scrollIntoView({ behavior: ENV.reducedMotion ? "auto" : "smooth", block: "start" });
});

$("btnExtract").addEventListener("click", () => {
  if (ui.rec) return;
  if (!ui.compose.transcript.trim()) {
    $("micStatus").textContent = "Bạn bấm nút tròn để nói, hoặc gõ vài chữ vào ô nhé.";
    $("transcript").focus();
    return;
  }
  runExtract();
});

async function runExtract() {
  const c = ui.compose;
  const me = S.me();
  const status = $("micStatus");
  status.textContent = "⏳ Đang đúc rút câu hỏi, bạn đợi chút nhé…";
  $("btnExtract").disabled = true;
  const audio = c.audioId ? await M.getBlob(c.audioId) : null;
  const key = st().settings.geminiKey;
  let r;
  if (!c.transcript.trim() && !(key && audio)) {
    r = null;
  } else {
    r = await extract({ key, text: c.transcript, audio, from: me ? displayName(me) : "một người trong nhà", to: recipientLabel(c.recipient) });
  }
  $("btnExtract").disabled = false;
  if (r && r.transcript && !c.transcript) { c.transcript = r.transcript; }
  if (r && r.challenge_question) {
    c.question = r.challenge_question; c.answer = r.hidden_answer || ""; c.method = r.method;
    c.keyIssue = [400, 401, 403].includes(r.status);
    status.textContent = "";
  } else if (audio) {
    // Không ra chữ nhưng có giọng: giọng là linh hồn, vẫn gửi được
    c.question = `🎧 Nghe câu đố bằng giọng của ${me ? displayName(me) : "người ra đề"} nhé!`;
    c.answer = ""; c.method = "manual";
    status.textContent = "Máy chưa nghe ra chữ, nhưng giọng của bạn đã được giữ lại. Gửi luôn được.";
  } else { status.textContent = ""; return; }
  c.ready = true; c.showAnswer = false; ui.sent = null;
  persistDraft();
  renderP2();
  $("composeResult").scrollIntoView({ behavior: ENV.reducedMotion ? "auto" : "smooth", block: "start" });
}

async function sendChallenge() {
  const c = ui.compose, me = S.me();
  const q = (document.getElementById("qEdit")?.value ?? c.question).trim();
  const a = (document.getElementById("aEdit")?.value ?? c.answer).trim();
  if (!me) {
    $("sendNote").textContent = "Bạn cho máy biết bạn là ai ở trang Gia đình trước nhé.";
    setTimeout(() => goTo(0), 1200);
    return;
  }
  if (!q && !c.audioId) { $("sendNote").textContent = "Bạn viết câu thử thách vào ô bên trên nhé."; $("qEdit")?.focus(); return; }
  const ch = {
    id: S.uid("c"), fromId: me.id, toId: c.recipient, question: q || "🎧 Nghe câu đố bằng giọng nói nhé!",
    hiddenAnswer: a, transcript: c.transcript, audioId: c.audioId, createdAt: Date.now(), status: "open",
  };
  st().challenges.push(ch); S.save();
  guardTaps();
  M.buzz([40, 60, 40]); M.chime("send");
  const toLabel = recipientLabel(c.recipient);
  // Gợi ý người để đổi vai thử giải
  let suggestId = c.recipient !== ALL ? c.recipient : null;
  if (!suggestId) {
    const myGen = ROLE_GEN[me.role];
    const other = st().members.find(m => m.id !== me.id && ROLE_GEN[m.role] !== myGen) || st().members.find(m => m.id !== me.id);
    suggestId = other ? other.id : null;
  }
  ui.sent = { toLabel, suggestId };
  resetCompose();
  renderP2(); renderBadge();
  M.speak(`Đã gửi thử thách tới ${toLabel}.`, st().settings.ttsRate);
  const card = $("sentCard"); if (card) { card.focus({ preventScroll: true }); card.scrollIntoView({ behavior: ENV.reducedMotion ? "auto" : "smooth", block: "center" }); }
}

/* ======================= Ghi âm chung (soạn đề + trả lời) ======================= */
function setRecordingUI(on, kind) {
  $("topbar").classList.toggle("recording", on);
  $("recBanner").hidden = !on;
  pager.classList.toggle("locked", on);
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
    if (lv) { const idx = Math.floor((i / bars) * lv.length * 0.7); v = lv[idx] / 255; }
    else v = 0.3 + 0.25 * Math.sin(Date.now() / 160 + i);
    const h = Math.max(10, v * H);
    ctx.fillStyle = "#C84B31";
    const x = i * bw + bw * 0.18, y = (H - h) / 2;
    const w = bw * 0.64, r = Math.min(w / 2, 8);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.fill();
  }
}

const MAX_REC_MS = 3 * 60 * 1000;
async function startRecording(kind, cid) {
  if (ui.rec) return;
  M.stopAudio(); M.stopSpeak();
  M.buzz(50);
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
    if (kind === "compose") {
      $("btnMic").classList.remove("busy");
      $("micStatus").textContent = "";
      ui.micFallback = "fail"; renderMicFallback();
      $("transcript").focus({ preventScroll: true });
    } else {
      ui.answerText.add(cid); ui.answerMicNote.add(cid); renderP3();
    }
    return;
  }
  if (kind === "compose") { $("btnMic").classList.remove("busy"); ui.micFallback = ""; renderMicFallback(); }
  else { ui.answerMicNote.delete(cid); }

  let recorder;
  try { recorder = new M.VoiceRecorder(stream); recorder.start(); }
  catch {
    stream.getTracks().forEach(t => t.stop());
    ui.rec = null;
    if (kind === "compose") { $("micStatus").textContent = ""; ui.micFallback = "fail"; renderMicFallback(); }
    else { ui.answerText.add(cid); ui.answerMicNote.add(cid); renderP3(); }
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
  if (kind === "answer") renderP3();

  const tick = () => {
    if (!ui.rec || ui.rec.recorder !== recorder) return;
    const canvas = kind === "compose" ? $("wave") : document.querySelector(`[data-wave="${cid}"]`);
    if (canvas) drawWave(canvas, recorder);
    const s = statusEl();
    if (s) s.textContent = `● Máy đang nghe… ${fmtTime(recorder.elapsed)}`;
    if (recorder.elapsed > MAX_REC_MS) { stopRecording(); return; }
    ui.rec.raf = requestAnimationFrame(tick);
  };
  tick();
}

async function stopRecording() {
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
    persistDraft();
    runExtract();
  } else {
    if (short) {
      renderP3();
      const s = document.querySelector(`[data-recstatus="${r.cid}"]`);
      if (s) s.textContent = "Đoạn vừa rồi ngắn quá, bạn bấm nói lại nhé.";
      return;
    }
    const id = S.uid("a");
    await M.putBlob(id, blob);
    solve(r.cid, { answerAudioId: id, answerText: (r.liveText || finalText || "").trim() });
  }
}

$("btnMic").addEventListener("click", () => {
  if (ui.rec && ui.rec.kind === "compose") { if (ui.rec.recorder && ui.rec.recorder.elapsed > 800) stopRecording(); return; }
  if (ui.rec) return;
  ui.sent = null; renderSent();
  startRecording("compose");
});

/* ======================= TRANG 3: NHIỆM VỤ & SỔ KỶ NIỆM ======================= */
function hydratePhotos(root, scope) {
  root.querySelectorAll("img[data-photo]").forEach(async img => {
    const b = await M.getBlob(img.dataset.photo);
    if (b && img.isConnected) img.src = M.makeUrl(b, scope);
  });
}

function playBtn(id, label) {
  if (!id) return "";
  return `<button class="btn secondary" type="button" data-play="${id}" data-label="${label}">${M.isPlaying(id) ? "⏸ Dừng" : label}</button>`;
}

function taskCard(c, solvedView) {
  const from = S.member(c.fromId);
  const fromName = displayName(from);
  const recNow = ui.rec && ui.rec.kind === "answer" && ui.rec.cid === c.id;
  const pending = ui.rec && ui.rec.pending && ui.rec.cid === c.id;
  const head = `
    <div class="from"><span class="av" aria-hidden="true">${emoji(from)}</span>
      <span>${esc(fromName)} đố ${esc(c.toId === ALL ? "cả nhà" : displayName(S.member(c.toId)))}</span></div>
    <div class="when">${timeAgo(c.createdAt)}</div>
    <p class="qtext">${esc(c.question)}</p>
    <div class="acts two">
      <button class="btn secondary" type="button" data-speak="${c.id}">🔊 Đọc to</button>
      ${c.audioId ? playBtn(c.audioId, `▶ Giọng ${esc(from ? from.role : "gốc")}`) : ""}
    </div>`;

  if (solvedView) {
    const solver = S.member(c.solvedBy);
    return `
    <article class="card task solved" data-card="${c.id}">
      <p class="cheer">🎉 Tuyệt quá! ${esc(displayName(solver))} đã trả lời ${esc(fromName)}.</p>
      ${head}
      <div class="reveal">🔓 <b>Đáp án của ${esc(fromName)}:</b><br>${c.hiddenAnswer ? esc(c.hiddenAnswer) : (c.audioId ? "Nghe giọng gốc ở nút bên trên nhé." : "Người ra đề không giấu đáp án, cả nhà cùng bàn nhé.")}</div>
      ${answerBlock(c)}
      <div class="stack" style="margin-top:16px">
        ${c.hiddenAnswer ? `<button class="btn secondary" type="button" data-speakans="${c.id}">🔊 Đọc to đáp án</button>` : ""}
        <button class="btn primary" type="button" data-tab-go="book">📖 Xem trong Sổ Kỷ Niệm</button>
      </div>
    </article>`;
  }

  const lock = c.hiddenAnswer ? `<div class="lockbox"><span class="lk" aria-hidden="true">🔒</span><div>Đáp án bí mật sẽ mở khi bạn trả lời.</div></div>` : "";
  let body;
  if (recNow || pending) {
    body = `
      <div class="inline-rec">
        <button class="mic recording" type="button" data-stoprec="${c.id}" ${pending ? "disabled" : ""}>
          <span class="ring r1" aria-hidden="true"></span><span class="ring r2" aria-hidden="true"></span>
          <span class="mic-icon" aria-hidden="true">⏹</span><span class="mic-label">${pending ? "Đợi chút" : "Nói xong"}</span>
        </button>
        <canvas class="wave on" data-wave="${c.id}" width="600" height="120" aria-hidden="true"></canvas>
        <p class="mic-status" data-recstatus="${c.id}" aria-live="polite">${pending ? "⏳ Đang mở micro…" : ""}</p>
        <p class="small" data-livetext="${c.id}"></p>
      </div>`;
  } else {
    const typing = ui.answerText.has(c.id);
    body = `
      <div class="label">Trả lời bằng:</div>
      <div class="stack">
        <button class="btn primary" type="button" data-answer-voice="${c.id}">🎙️ Nói câu trả lời</button>
        <button class="btn accent" type="button" data-answer-photo="${c.id}">📸 Chụp ảnh báo cáo</button>
        <p class="mic-status" data-recstatus="${c.id}" aria-live="polite"></p>
        <div class="soft-note" data-micnote="${c.id}" ${ui.answerMicNote.has(c.id) ? "" : "hidden"}>🙂 Nếu máy đang hỏi, bạn bấm <b>Cho phép</b>. Micro chưa chạy thì chụp ảnh hoặc gõ chữ trả lời nhé.</div>
        ${typing ? `
          <label class="field-label" for="ans_${c.id}">Gõ câu trả lời</label>
          <textarea id="ans_${c.id}" rows="3" data-anstext="${c.id}" placeholder="Viết câu trả lời của bạn…"></textarea>
          <button class="btn primary" type="button" data-answer-send="${c.id}">✅ Gửi câu trả lời</button>`
        : `<button class="btn ghost" type="button" data-answer-type="${c.id}">⌨️ Gõ chữ thay vì nói</button>`}
      </div>`;
  }
  return `<article class="card task" data-card="${c.id}">${head}${lock}${body}</article>`;
}

function answerBlock(c) {
  const solver = S.member(c.solvedBy);
  const parts = [];
  if (c.answerText) parts.push(`<p><b>${esc(displayName(solver))} trả lời:</b> ${esc(c.answerText)}</p>`);
  if (c.answerPhotoId) parts.push(`<img class="answer-photo" data-photo="${c.answerPhotoId}" alt="Ảnh trả bài của ${esc(displayName(solver))}">`);
  if (c.answerAudioId) parts.push(`<div class="stack">${playBtn(c.answerAudioId, `▶ Nghe giọng ${esc(solver ? solver.role : "người đáp")}`)}</div>`);
  return parts.join("");
}

function renderP3() {
  const me = S.me();
  const body = $("p3Body");
  M.revokeScope("p3");
  $("h2").textContent = me ? `🎯 Nhiệm vụ của ${displayName(me)}` : "🎯 Nhiệm vụ";
  const tasks = me ? S.openTasksFor(me.id) : [];
  const book = S.memories();
  $("tabTasks").textContent = `🎯 Cần giải${tasks.length ? ` (${tasks.length})` : ""}`;
  $("tabBook").textContent = `📖 Sổ Kỷ Niệm${book.length ? ` (${book.length})` : ""}`;
  $("tabTasks").setAttribute("aria-selected", ui.tab === "tasks");
  $("tabBook").setAttribute("aria-selected", ui.tab === "book");

  if (ui.tab === "tasks") {
    if (!me) {
      body.innerHTML = `<div class="card empty"><div class="em">🙋</div><p>Cho máy biết bạn là ai để xem thử thách gửi cho bạn nhé.</p><button class="btn primary" type="button" data-go="0">👨‍👩‍👧‍👦 Sang trang Gia đình</button></div>`;
      return;
    }
    const solved = ui.justSolved.map(id => st().challenges.find(c => c.id === id)).filter(Boolean);
    let html = solved.map(c => taskCard(c, true)).join("");
    html += tasks.map(c => taskCard(c, false)).join("");
    if (!tasks.length) {
      html += `<div class="card empty"><div class="em">🌿</div>
        <p>${solved.length ? "Bạn đã giải hết thử thách rồi." : "Hiện chưa có thử thách nào cho bạn."} Lúc nào rảnh, mình đố lại cả nhà một câu nhé.</p>
        <button class="btn primary" type="button" data-go="1">🎙️ Sang trang Ra đề</button></div>`;
    }
    body.innerHTML = html;
  } else {
    if (!book.length) {
      body.innerHTML = `<div class="card empty"><div class="em">📖</div><p>Sổ Kỷ Niệm đang chờ trang đầu tiên. Mỗi lần có người giải đố, cặp hỏi – đáp sẽ được cất vào đây, kèm giọng nói và ảnh.</p></div>`;
      return;
    }
    body.innerHTML = `<div class="tally">💛 Cả nhà đã có ${book.length} kỷ niệm hỏi – đáp.</div>` + book.map(c => {
      const from = S.member(c.fromId), solver = S.member(c.solvedBy);
      return `<article class="card task" data-card="${c.id}">
        <div class="from"><span class="av" aria-hidden="true">${emoji(from)}</span><span>${esc(displayName(from))} hỏi · ${esc(displayName(solver))} đáp</span></div>
        <div class="when">${new Date(c.solvedAt || c.createdAt).toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "numeric", year: "numeric" })}</div>
        <p class="qtext">${esc(c.question)}</p>
        ${c.hiddenAnswer ? `<div class="reveal">🔓 <b>Đáp án của ${esc(displayName(from))}:</b><br>${esc(c.hiddenAnswer)}</div>` : ""}
        ${answerBlock(c)}
        <div class="acts two" style="margin-top:16px">
          ${c.audioId ? playBtn(c.audioId, `▶ Giọng ${esc(from ? from.role : "người hỏi")}`) : `<button class="btn secondary" type="button" data-speak="${c.id}">🔊 Đọc to câu hỏi</button>`}
          ${c.hiddenAnswer ? `<button class="btn secondary" type="button" data-speakans="${c.id}">🔊 Đọc đáp án</button>` : ""}
        </div>
      </article>`;
    }).join("");
  }
  hydratePhotos(body, "p3");
}

document.querySelector(".tabs").addEventListener("click", e => {
  const t = e.target.closest("[data-tab]"); if (!t || ui.rec) return;
  ui.tab = t.dataset.tab; M.buzz(20); renderP3();
});

$("p3Body").addEventListener("click", e => {
  const t = e.target.closest("button"); if (!t) return;
  const d = t.dataset;
  const find = id => st().challenges.find(c => c.id === id);
  if (d.speak) { const c = find(d.speak); if (c) M.speak(c.question, st().settings.ttsRate); return; }
  if (d.speakans) { const c = find(d.speakans); if (c) M.speak(`Đáp án là: ${c.hiddenAnswer}`, st().settings.ttsRate); return; }
  if (d.play) { M.playBlob(d.play); return; }
  if (d.tabGo) { ui.tab = d.tabGo; ui.justSolved = []; renderP3(); $("page2").scrollTo({ top: 0 }); return; }
  if (d.answerVoice) { startRecording("answer", d.answerVoice); renderP3(); return; }
  if (d.stoprec) { if (ui.rec && ui.rec.recorder && ui.rec.recorder.elapsed > 800) stopRecording(); return; }
  if (d.answerPhoto) { if (ui.rec) return; ui.photoFor = d.answerPhoto; $("photoInput").value = ""; $("photoInput").click(); return; }
  if (d.answerType) { ui.answerText.add(d.answerType); renderP3(); const ta = document.getElementById(`ans_${d.answerType}`); if (ta) ta.focus(); return; }
  if (d.answerSend) {
    const ta = document.getElementById(`ans_${d.answerSend}`);
    const txt = ta ? ta.value.trim() : "";
    if (!txt) { if (ta) { ta.placeholder = "Bạn viết vài chữ trả lời nhé…"; ta.focus(); } return; }
    solve(d.answerSend, { answerText: txt });
  }
});

$("photoInput").addEventListener("change", async e => {
  const f = e.target.files && e.target.files[0];
  const cid = ui.photoFor; ui.photoFor = null;
  if (!f || !cid) return;
  toast("⏳ Đang cất ảnh…", 1500);
  const blob = await M.compressImage(f);
  const id = S.uid("p");
  await M.putBlob(id, blob);
  solve(cid, { answerPhotoId: id });
});

function celebrate(el) {
  if (!el || ENV.reducedMotion) return;
  const box = document.createElement("div");
  box.className = "confetti";
  const colors = ["#C84B31", "#2D6A4F", "#E8B04B", "#8E3320", "#6BA587"];
  for (let i = 0; i < 28; i++) {
    const p = document.createElement("i");
    p.style.left = Math.random() * 100 + "%";
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = (Math.random() * 0.4) + "s";
    box.appendChild(p);
  }
  el.appendChild(box);
  setTimeout(() => box.remove(), 2200);
}

function solve(cid, data) {
  const c = st().challenges.find(x => x.id === cid);
  const me = S.me();
  if (!c || !me) return;
  Object.assign(c, data, { status: "done", solvedBy: me.id, solvedAt: Date.now() });
  S.save();
  guardTaps();
  ui.answerText.delete(cid); ui.answerMicNote.delete(cid);
  ui.justSolved = [cid, ...ui.justSolved.filter(x => x !== cid)].slice(0, 3);
  ui.tab = "tasks";
  renderP3(); renderBadge();
  M.buzz([60, 80, 60]); M.chime("unlock");
  const card = document.querySelector(`[data-card="${cid}"]`);
  if (card) { card.scrollIntoView({ behavior: ENV.reducedMotion ? "auto" : "smooth", block: "start" }); celebrate(card); }
  // Phát lời giải gốc: giọng thật của người ra đề là ưu tiên; không có thì đọc to đáp án
  setTimeout(() => {
    if (c.audioId) M.playBlob(c.audioId);
    else if (c.hiddenAnswer) M.speak(`Đáp án của ${displayName(S.member(c.fromId))} là: ${c.hiddenAnswer}`, st().settings.ttsRate);
  }, 900);
}

/* Nút phát: cập nhật nhãn khi đổi bài, không vẽ lại cả trang */
M.onPlayChange(() => {
  document.querySelectorAll("[data-play]").forEach(b => {
    b.textContent = M.isPlaying(b.dataset.play) ? "⏸ Dừng" : (b.dataset.label || "▶ Nghe");
  });
});

/* ======================= Vòng đời trang ======================= */
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    M.stopSpeak(); M.stopAudio();
    if (ui.rec && ui.rec.recorder) stopRecording();
    persistDraft();
  }
});
window.addEventListener("pagehide", persistDraft);

/* ======================= Khởi động + Smart Landing ======================= */
function restoreDraft() {
  const d = S.loadDraft();
  if (!d) return;
  ui.compose = { ...ui.compose, ...d, showAnswer: false };
  delete ui.compose.at;
  if (ui.compose.recipient !== ALL && !S.member(ui.compose.recipient)) ui.compose.recipient = ALL;
}

function landing() {
  const me = S.me();
  if (!me) return 0;
  return S.openTasksFor(me.id).length ? 2 : 1;
}

function boot() {
  restoreDraft();
  renderWebviewGuide();
  renderAll();
  initPager();
  const idx = landing();
  ui.page = -1;
  requestAnimationFrame(() => {
    pager.scrollLeft = idx * pager.clientWidth;
    setActive(idx);
  });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("./sw.js").catch(() => { /* chạy được không cần SW */ });
  }
}
boot();
