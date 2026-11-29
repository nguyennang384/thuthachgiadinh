// Thử Thách Gia Đình – Family 2.0: router + các màn hình.
// Nghiệp vụ nằm ở domain.js, dữ liệu ở store.js, Đố vui bằng giọng (V1) ở quiz.js.
import { ENV } from "./env.js";
import * as S from "./store.js";
import { displayName, ALL } from "./store.js";
import * as D from "./domain.js";
import { CATEGORIES, CAT, DIFFICULTY, STATUS, BADGES, BADGE, MEMORY_CATS, MEMCAT } from "./domain.js";
import * as AI from "./ai.js";
import * as M from "./media.js";
import * as Q from "./quiz.js";
import { $, esc, toast, timeAgo, fmtDate, fmtDateTime, dueText, toLocalInput, fromLocalInput, toDateInput, openSheet, closeSheet, confirmBox, askPin, celebrate, once, hashPin } from "./ui.js";

const st = () => S.state;
const me = () => S.me();
const ROUTES = ["home", "tasks", "create", "rewards", "memories", "family", "stats", "admin", "ai"];
const TAB_OF = { home: "home", tasks: "tasks", create: "create", rewards: "rewards", memories: "memories" };
const TITLES = { home: "Trang chủ", tasks: "Nhiệm vụ", create: "Ra đề", rewards: "Phần thưởng", memories: "Sổ Kỷ Niệm", family: "Gia đình", stats: "Thành tích", admin: "Quản lý", ai: "Trợ lý AI" };

const ui = {
  route: "home", params: {},
  taskSeg: "tasks", taskStatus: "open", taskMember: "",
  createSeg: "task", form: null,
  memFilter: { memberId: "", category: "", month: "", q: "" },
  statsMember: "",
  aiOpts: { memberId: "", age: null, goal: "", category: "", difficulty: "" }, aiItems: [], aiSource: "", aiLoading: false,
  welcome: "start",
};

/* ======================= Tiện ích hiển thị ======================= */
const avatar = (m, size = "") => `<span class="av ${size} ${m && D.isChild(m) ? "kid" : m && D.isParent(m) ? "parent" : ""}" aria-hidden="true">${esc(m ? m.avatar || S.ROLE_EMOJI[m.role] : "👨‍👩‍👧‍👦")}</span>`;
const pts = n => `<span class="pts">⭐ ${n}</span>`;
const pill = s => `<span class="pill ${s}">${STATUS[s] || s}</span>`;
const ageOf = m => (m && m.birthYear ? AI.ageFromBirthYear(m.birthYear) : null);
const memberOpts = (sel, list = S.activeMembers(), all = "Cả nhà") => `<option value="">${all}</option>` + list.map(m => `<option value="${m.id}" ${sel === m.id ? "selected" : ""}>${esc(displayName(m))}</option>`).join("");
function fail(r) { if (r && r.ok === false) { toast(r.error || "Chưa làm được, bạn thử lại nhé.", "error", 3600); return true; } return false; }

/* ======================= Router ======================= */
function parseHash() {
  const h = location.hash.replace(/^#\/?/, "");
  const [name, qs] = h.split("?");
  const params = Object.fromEntries(new URLSearchParams(qs || ""));
  return { name: ROUTES.includes(name) ? name : "home", params };
}
export function go(name, params = {}) {
  const qs = new URLSearchParams(params).toString();
  const h = "#/" + name + (qs ? "?" + qs : "");
  if (location.hash === h) render(); else location.hash = h;
}
let lastHash = location.hash;
window.addEventListener("hashchange", () => {
  if (Q.isRecording()) { history.replaceState(null, "", lastHash || "#/home"); toast("Đang ghi âm. Bấm dừng trước khi chuyển trang nhé."); return; }
  lastHash = location.hash;
  closeSheet(true);
  render(true);
});

document.addEventListener("click", e => {
  const n = e.target.closest("[data-nav]");
  if (!n) return;
  e.preventDefault();
  const p = {};
  if (n.dataset.mode) p.mode = n.dataset.mode;
  if (n.dataset.seg) p.seg = n.dataset.seg;
  if (n.dataset.id) p.id = n.dataset.id;
  closeSheet(true);
  M.buzz(15);
  go(n.dataset.nav, p);
});

/* ======================= Khung app ======================= */
function applyBigText() {
  const m = me();
  document.documentElement.classList.toggle("big", !!(m && m.bigText));
}

function renderChrome() {
  const m = me();
  const onboarding = !!st().onboarding;
  $("topbar").hidden = onboarding; $("tabbar").hidden = onboarding;
  if (onboarding) return;
  $("whoAv").textContent = m ? m.avatar || S.ROLE_EMOJI[m.role] : "🙋";
  $("whoAv").className = "av " + (m && D.isChild(m) ? "kid" : m && D.isParent(m) ? "parent" : "");
  $("whoText").textContent = m ? displayName(m) : "Bạn là ai?";
  $("whoSub").textContent = m ? `${S.PERMS[m.perm]} · đổi` : "Chạm để chọn";
  const unread = m ? D.unreadFor(m.id).length : 0;
  $("bellCount").hidden = !unread; $("bellCount").textContent = unread > 9 ? "9+" : String(unread);
  $("btnBell").setAttribute("aria-label", unread ? `Thông báo, ${unread} mới` : "Thông báo");
  // Huy hiệu số trên tab Nhiệm vụ: việc của tôi + việc chờ tôi duyệt + câu đố chờ giải
  let n = 0;
  if (m) { const ib = D.inbox(m); n = ib.todo.length + ib.approvals.length + Q.openCount(m.id); }
  const b = $("badge"); b.hidden = !n; b.textContent = n > 9 ? "9+" : String(n);
  document.querySelectorAll("[data-nav]").forEach(t => {
    if (!t.classList.contains("tab")) return;
    if (TAB_OF[ui.route] === t.dataset.nav) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current");
  });
  const plus = document.querySelector('.tab[data-nav="create"] span:last-child');
  if (plus) plus.textContent = m && D.isChild(m) ? "Đố vui" : "Ra đề";
}

function render(scrollTop = false) {
  const { name, params } = parseHash();
  ui.route = name; ui.params = params;
  applyBigText();
  renderChrome();
  M.revokeScope("view");
  $("quizCompose").hidden = true; $("quizAnswers").hidden = true;
  const v = $("view");
  if (st().onboarding) { v.innerHTML = viewWelcome(); if (scrollTop) window.scrollTo(0, 0); return; }
  const fn = VIEWS[name] || VIEWS.home;
  v.innerHTML = `<div class="view">${fn()}</div>`;
  if (name === "create" && ui.createSeg === "quiz") { $("quizCompose").hidden = false; Q.renderCompose(); }
  if (name === "tasks" && ui.taskSeg === "quiz") { $("quizAnswers").hidden = false; Q.renderAnswers(); }
  Q.hydratePhotos(v, "view");
  document.title = `${TITLES[name] || ""} · Thử Thách Gia Đình`;
  if (scrollTop) window.scrollTo(0, 0);
  if (name === "home") maybeCelebrateBadges();
}
const refresh = () => render(false);

/* ======================= Màn chào (chưa có gia đình) ======================= */
function viewWelcome() {
  if (ui.welcome === "create" || ui.welcome === "join") {
    const join = ui.welcome === "join";
    return `<div class="welcome">
      <div class="logo" aria-hidden="true">${join ? "🔑" : "🏡"}</div>
      <h1>${join ? "Tham gia bằng mã" : "Tạo gia đình mới"}</h1>
      ${join ? `<div class="soft-note">Bản hiện tại lưu dữ liệu <b>trên từng máy</b>. Nhập mã giúp máy này dùng chung mã với cả nhà, nhưng nhiệm vụ và điểm <b>chưa tự đồng bộ</b> giữa các máy (cần bản có máy chủ).</div>` : ""}
      <form class="card stack" id="fWelcome" novalidate>
        ${join ? `<div class="field"><label for="wCode">Mã gia đình</label><input type="text" id="wCode" class="code" placeholder="ABC-3467" maxlength="11" autocomplete="off" autocapitalize="characters" required></div>` : `
        <div class="field"><label for="wFam">Tên gia đình</label><input type="text" id="wFam" placeholder="Ví dụ: Gia đình nhà Bin" maxlength="40"></div>`}
        <div class="field"><label for="wName">Tên của bạn</label><input type="text" id="wName" placeholder="Ví dụ: Lan" maxlength="30" autocomplete="given-name" required></div>
        <div class="field"><label for="wRole">Bạn là</label><select id="wRole">${["Mẹ", "Bố", "Ông", "Bà", "Khác"].map(r => `<option>${r}</option>`).join("")}</select></div>
        <p class="cap">Người tạo gia đình là quản trị (Bố/Mẹ). Có thể thêm con và người thân ở bước sau.</p>
        <p class="err" id="wErr" aria-live="polite"></p>
        <button class="btn primary block" type="submit">${join ? "Vào gia đình" : "Tạo gia đình"}</button>
        <button class="btn ghost block" type="button" data-w="start">← Quay lại</button>
      </form></div>`;
  }
  return `<div class="welcome">
    <div class="logo" aria-hidden="true">👨‍👩‍👧‍👦</div>
    <h1>Thử Thách Gia Đình</h1>
    <p class="slogan">Mỗi ngày một thử thách,<br>mỗi ngày một tiến bộ,<br>mỗi ngày gia đình thêm gắn kết.</p>
    <div class="stack">
      <button class="btn primary block" type="button" data-w="create">🏡 Tạo gia đình mới</button>
      <button class="btn secondary block" type="button" data-w="join">🔑 Tôi có mã gia đình</button>
      <button class="btn ghost block" type="button" data-w="demo">👀 Xem thử với gia đình mẫu</button>
    </div>
    <p class="cap" style="text-align:center">Dữ liệu chỉ lưu trên máy này. Không cần tài khoản, không tải ảnh của con lên đâu cả.</p>
  </div>`;
}
$("view").addEventListener("click", e => {
  if (!st().onboarding) return;
  const b = e.target.closest("[data-w]"); if (!b) return;
  const w = b.dataset.w;
  if (w === "demo") { S.createDemoFamily(); ui.welcome = "start"; afterDataChange(); pickMemberSheet(true); return; }
  ui.welcome = w; render(true);
  setTimeout(() => document.querySelector("#fWelcome input")?.focus(), 30);
});
$("view").addEventListener("submit", e => {
  if (e.target.id !== "fWelcome") return;
  e.preventDefault();
  const name = $("wName").value.trim(), role = $("wRole").value;
  const err = $("wErr");
  if (!name) { err.textContent = "Bạn nhập tên giúp nhé."; $("wName").focus(); return; }
  let code = null;
  if (ui.welcome === "join") {
    code = S.normalizeFamilyCode($("wCode").value);
    if (!/^[A-Z]{3}-[0-9]{4}$/.test(code)) { err.textContent = "Mã có dạng ABC-3467 (3 chữ, 4 số)."; $("wCode").focus(); return; }
  }
  S.createFamily({ familyName: ui.welcome === "join" ? "Gia đình mình" : $("wFam").value.trim().slice(0, 40), name: name.slice(0, 30), role, code });
  ui.welcome = "start";
  afterDataChange();
  toast(`Chào ${displayName(me())}! Thêm con và người thân trong mục Gia đình nhé.`, "success", 4000);
  go("home");
});

/* ======================= Trang chủ ======================= */
function viewHome() {
  const m = me();
  if (!m) return noMember();
  return D.isChild(m) ? homeKid(m) : homeAdult(m);
}
function noMember() {
  return `<div class="card empty"><div class="em">🙋</div><h2>Bạn là ai trong nhà?</h2><p>Chọn tên của bạn để xem nhiệm vụ, điểm và phần thưởng.</p>
    <button class="btn primary" type="button" data-act="pick-member">Chọn thành viên</button></div>`;
}
function homeAdult(m) {
  const s = st(), members = S.activeMembers();
  const all = s.assignments.filter(a => a.status !== "cancelled");
  const doing = all.filter(a => ["new", "accepted", "doing", "pending"].includes(a.status)).length;
  const done = all.filter(a => a.status === "done").length;
  const ib = D.inbox(m);
  const kids = members.filter(D.isChild);
  const daily = AI.dailyChallenge(kids.length ? ageOf(kids[0]) : null);
  const lastAch = [...s.achievements].sort((a, b) => b.at - a.at)[0];
  return `
    <section class="hero">
      <div class="row between"><div style="min-width:0"><p class="cap">Xin chào, ${esc(displayName(m))}</p><h1>${esc(s.family.name)}</h1></div>
        <button class="btn secondary sm" type="button" data-nav="family" style="flex:0 0 auto;white-space:nowrap">👨‍👩‍👧 ${members.length}</button></div>
      <div class="avs">${members.slice(0, 7).map(x => avatar(x, "")).join("")}</div>
      <p class="motto">“${esc(s.family.motto || "Mỗi ngày cùng nhau tốt hơn một chút.")}”</p>
    </section>
    <div class="kpis">
      <div class="kpi"><b>${all.length}</b><span>Tổng nhiệm vụ</span></div>
      <div class="kpi"><b>${doing}</b><span>Đang thực hiện</span></div>
      <div class="kpi"><b>${done}</b><span>Đã hoàn thành</span></div>
      <div class="kpi gold"><b>${D.familyPoints()}</b><span>Điểm cả nhà</span></div>
    </div>
    ${!s.pinHash && D.isParent(m) ? `<div class="soft-note row between"><span>🔐 Đặt PIN để con không tự chuyển sang tài khoản bố mẹ.</span><button class="btn secondary sm" type="button" data-act="pin-set">Đặt PIN</button></div>` : ""}
    ${ib.approvals.length || ib.redeems.length ? `
    <div class="section-title"><h2>Việc cần bạn</h2><button class="link" data-nav="tasks" data-seg="tasks">Xem tất cả</button></div>
    <div class="card stack">
      ${ib.approvals.slice(0, 3).map(v => taskCard(v, m, { compact: true })).join('<div class="hr"></div>')}
      ${ib.redeems.length ? `<button class="li" type="button" data-nav="rewards"><span style="font-size:1.25rem">🎁</span><span class="main-t"><b>${ib.redeems.length} yêu cầu đổi thưởng chờ duyệt</b><span>Chạm để xem</span></span><span aria-hidden="true">›</span></button>` : ""}
    </div>` : ""}
    <div class="section-title"><h2>Thử thách hôm nay</h2><button class="link" data-nav="ai">Thêm gợi ý</button></div>
    ${daily ? `<div class="card gold task"><div class="top"><span class="ic">${CAT[daily.category].emoji}</span><div class="tt"><h3>${esc(daily.title)}</h3><p class="desc">${esc(daily.desc)}</p></div>${pts(daily.points)}</div>
      ${D.can(m, "task.create") ? `<button class="btn primary block" type="button" data-act="use-suggest" data-lib="${daily.id}">Sửa & giao thử thách này</button>` : ""}</div>` : ""}
    ${lastAch ? `<div class="section-title"><h2>Thành tích nổi bật</h2><button class="link" data-nav="stats">Xem bảng</button></div>
      <div class="card row">${avatar(S.member(lastAch.memberId), "lg")}<div style="min-width:0;flex:1"><b>${esc(displayName(S.member(lastAch.memberId)))}</b><p class="muted">${BADGE[lastAch.badgeId].emoji} Đạt huy hiệu “${esc(BADGE[lastAch.badgeId].name)}”</p><p class="cap">${timeAgo(lastAch.at)}</p></div></div>` : ""}
    ${shortcuts(m)}
    <div class="section-title"><h2>Hoạt động gần đây</h2></div>
    ${activityList(5)}`;
}
function homeKid(m) {
  const b = D.balance(m.id), lv = D.levelOf(b.earned);
  const mine = D.listAssignments({ memberId: m.id, status: "open" });
  const daily = AI.dailyChallenge(ageOf(m));
  const quizN = Q.openCount(m.id);
  const myBadges = st().achievements.filter(a => a.memberId === m.id);
  return `
    <section class="kidhero">
      <div class="row">${avatar(m, "xl")}<div style="min-width:0;flex:1"><p class="cap">Chào ${esc(m.name)}!</p><h1 class="ell">Cấp ${lv.level}: ${esc(lv.name)}</h1></div></div>
      <div class="level-row"><span>${lv.next ? `Còn ${lv.toNext} điểm lên “${esc(lv.next.name)}”` : "Bạn đã ở cấp cao nhất!"}</span><span>${lv.pct}%</span></div>
      <div class="progress gold" role="progressbar" aria-valuenow="${lv.pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${lv.pct}%"></i></div>
      <div class="row between"><div class="points-big"><b>${b.available}</b><span class="muted">điểm có thể đổi</span></div><button class="btn gold sm" type="button" data-nav="rewards">🎁 Đổi quà</button></div>
    </section>
    <div class="section-title"><h2>Nhiệm vụ của ${esc(m.name)}</h2><button class="link" data-nav="tasks">Tất cả</button></div>
    ${mine.length ? `<div class="stack">${mine.slice(0, 3).map(v => `<div class="card">${taskCard(v, m, { kid: true })}</div>`).join("")}</div>`
      : `<div class="card empty"><div class="em">🌿</div><p>Chưa có nhiệm vụ mới. Con thử đố vui cả nhà một câu nhé!</p><button class="btn primary" type="button" data-nav="create" data-mode="quiz">🎙️ Đố vui</button></div>`}
    ${quizN ? `<button class="card row" type="button" data-nav="tasks" data-seg="quiz" style="text-align:left;width:100%"><span style="font-size:1.5rem">🎙️</span><span style="flex:1"><b>${quizN} câu đố đang chờ ${esc(m.name)}</b><br><span class="cap">Giải xong là mở khóa đáp án</span></span><span aria-hidden="true">›</span></button>` : ""}
    ${daily ? `<div class="section-title"><h2>Thử thách hôm nay</h2></div>
      <div class="card gold task"><div class="top"><span class="ic">${CAT[daily.category].emoji}</span><div class="tt"><h3>${esc(daily.title)}</h3><p class="desc">${esc(daily.desc)}</p></div>${pts(daily.points)}</div>
      <button class="btn secondary block" type="button" data-act="kid-wish" data-lib="${daily.id}">🙋 Rủ bố mẹ giao thử thách này</button></div>` : ""}
    <div class="section-title"><h2>Huy hiệu của con</h2><button class="link" data-nav="stats">Xem hết</button></div>
    <div class="card">${myBadges.length ? `<div class="medals">${myBadges.slice(-5).map(a => medal(BADGE[a.badgeId], a)).join("")}</div>` : `<p class="muted">Hoàn thành nhiệm vụ để nhận huy hiệu đầu tiên nhé! 🏅</p>`}</div>
    ${shortcuts(m)}`;
}
function shortcuts(m) {
  const items = [["family", "👨‍👩‍👧", "Gia đình"], ["stats", "🏅", "Thành tích"], ["ai", "✨", "Trợ lý AI"], ["memories", "📖", "Kỷ niệm"]];
  if (D.isParent(m)) items.push(["admin", "🛠️", "Quản lý"]);
  return `<div class="shortcuts">${items.map(([r, i, t]) => `<button class="sc" type="button" data-nav="${r}"><i aria-hidden="true">${i}</i>${t}</button>`).join("")}</div>`;
}
function activityList(n) {
  const list = [...st().activity].sort((a, b) => b.at - a.at).slice(0, n);
  if (!list.length) return `<div class="card"><p class="muted">Chưa có hoạt động nào. Giao nhiệm vụ đầu tiên để bắt đầu nhé.</p></div>`;
  return `<div class="card list">${list.map(a => `<div class="li">${avatar(S.member(a.by), "sm")}<div class="main-t"><b style="white-space:normal">${esc(a.text)}</b><span>${timeAgo(a.at)}</span></div></div>`).join("")}</div>`;
}

let celebratedOnce = new Set();
function maybeCelebrateBadges() {
  const m = me(); if (!m) return;
  const fresh = st().achievements.filter(a => a.memberId === m.id && !a.seen && !celebratedOnce.has(a.id));
  if (!fresh.length) return;
  fresh.forEach(a => celebratedOnce.add(a.id));
  const b = BADGE[fresh[fresh.length - 1].badgeId];
  setTimeout(() => {
    celebrate(b.emoji, `Huy hiệu mới: ${b.name}`, fresh.length > 1 ? `Và ${fresh.length - 1} huy hiệu khác nữa!` : b.desc);
    D.markBadgesSeen(m.id);
  }, 250);
}

/* ======================= Thẻ nhiệm vụ (dùng chung) ======================= */
function taskCard(v, m, { compact = false, kid = false } = {}) {
  const { a, t, status } = v;
  const who = S.member(a.memberId), by = S.member(t.createdBy);
  const mine = m && a.memberId === m.id;
  const canApprove = m && D.can(m, "task.approve", { assignment: a }) && (D.isParent(m) || t.createdBy === m.id);
  const acts = [];
  if (mine) {
    if (a.status === "new") acts.push(`<button class="btn secondary" type="button" data-act="t-accept" data-id="${a.id}">👍 Nhận</button>`, `<button class="btn soft" type="button" data-act="t-start" data-id="${a.id}">▶ Bắt đầu</button>`);
    if (a.status === "accepted") acts.push(`<button class="btn soft" type="button" data-act="t-start" data-id="${a.id}">▶ Bắt đầu làm</button>`);
    if (["new", "accepted", "doing"].includes(a.status)) acts.push(`<button class="btn primary" type="button" data-act="t-submit" data-id="${a.id}">✅ Báo hoàn thành</button>`);
  }
  if (a.status === "pending" && canApprove) acts.push(`<button class="btn secondary" type="button" data-act="t-reject" data-id="${a.id}">↩ Làm lại</button>`, `<button class="btn primary" type="button" data-act="t-approve" data-id="${a.id}">✓ Xác nhận +${t.points}</button>`);
  const waiting = a.status === "pending" && mine ? `<p class="cap">⏳ Đang chờ ${esc(displayName(by))} xác nhận.</p>` : "";
  const canManage = m && D.can(m, "task.edit", { task: t }) && !["done", "cancelled"].includes(a.status);
  const hist = (a.history || []).slice(-6).map(h => `<span>${fmtDateTime(h.at)} · ${esc(displayName(S.member(h.by)))}: ${STATUS[h.to] || h.to}${h.note ? ` — “${esc(h.note)}”` : ""}</span>`).join("");
  return `<div class="task ${kid ? "kid" : ""}" data-assign="${a.id}">
    <div class="top"><span class="ic" aria-hidden="true">${CAT[t.category]?.emoji || "🎯"}</span>
      <div class="tt"><h3>${esc(t.title)}</h3>
        <div class="meta"><span>${avatar(who, "sm").replace('class="av sm', 'style="display:inline-grid;vertical-align:middle;margin-right:4px" class="av sm')}${esc(displayName(who))}</span>${t.dueAt ? `<span>🕒 ${dueText(t.dueAt)}</span>` : ""}${!compact ? `<span>Giao bởi ${esc(displayName(by))}</span>` : ""}</div></div>
      <div style="display:grid;justify-items:end;gap:4px">${pill(status)}${pts(t.points)}</div></div>
    ${t.desc && !compact ? `<p class="desc">${esc(t.desc)}</p>` : ""}
    ${t.photoId && !compact ? `<img class="proof" data-photo="${t.photoId}" alt="Ảnh minh họa nhiệm vụ">` : ""}
    ${a.rejectNote && a.status === "doing" ? `<p class="note">💬 ${esc(a.rejectNote)}</p>` : ""}
    ${a.proofPhotoId && (a.status === "pending" || !compact) ? `<img class="proof" data-photo="${a.proofPhotoId}" alt="Ảnh minh chứng của ${esc(displayName(who))}">` : ""}
    ${a.note && a.status === "pending" ? `<p class="note">📝 ${esc(a.note)}</p>` : ""}
    ${waiting}
    ${acts.length ? `<div class="btns">${acts.join("")}</div>` : ""}
    ${!compact ? `<details class="more"><summary>Lịch sử cập nhật${canManage ? " · Sửa / Hủy" : ""}</summary>
      <div class="stack tight" style="margin-top:6px"><div class="history">${hist || "<span>Chưa có</span>"}</div>
      ${canManage ? `<div class="btns"><button class="btn secondary sm" type="button" data-act="t-edit" data-id="${t.id}">✏️ Sửa nhiệm vụ</button><button class="btn danger sm" type="button" data-act="t-cancel" data-id="${t.id}">Hủy nhiệm vụ</button></div>` : ""}</div></details>` : ""}
  </div>`;
}

/* ======================= Nhiệm vụ ======================= */
function viewTasks() {
  const m = me(); if (!m) return noMember();
  if (ui.params.seg) { ui.taskSeg = ui.params.seg === "quiz" ? "quiz" : "tasks"; }
  const quizN = Q.openCount(m.id);
  const seg = `<div class="seg" role="tablist"><button role="tab" type="button" data-act="tseg" data-v="tasks" aria-selected="${ui.taskSeg === "tasks"}">🎯 Nhiệm vụ</button>
    <button role="tab" type="button" data-act="tseg" data-v="quiz" aria-selected="${ui.taskSeg === "quiz"}">🎙️ Câu đố${quizN ? ` (${quizN})` : ""}</button></div>`;
  const head = `<div class="vhead"><div><h1>Nhiệm vụ</h1><p class="sub">${D.isChild(m) ? "Làm xong rồi báo bố mẹ nhé" : "Giao, theo dõi và xác nhận"}</p></div>
    ${D.can(m, "task.create") ? `<button class="btn primary sm" type="button" data-nav="create">＋ Giao</button>` : ""}</div>`;
  if (ui.taskSeg === "quiz") return head + seg;
  const memberId = D.isChild(m) ? m.id : ui.taskMember;
  const status = ui.taskStatus;
  const list = D.listAssignments({ memberId, status });
  const counts = s => D.listAssignments({ memberId, status: s }).length;
  const statuses = [["open", "Đang mở"], ["pending", "Chờ xác nhận"], ["overdue", "Quá hạn"], ["done", "Hoàn thành"], ["cancelled", "Đã hủy"], ["all", "Tất cả"]];
  const filters = `<div class="filters" role="group" aria-label="Lọc theo trạng thái">${statuses.map(([k, l]) => `<button class="chip" type="button" data-act="tstatus" data-v="${k}" aria-pressed="${status === k}">${l}${k !== "all" ? ` · ${counts(k)}` : ""}</button>`).join("")}</div>`;
  const memberFilter = D.isChild(m) ? "" : `<div class="field"><label for="tMember">Thành viên</label><select id="tMember" data-act="tmember">${memberOpts(ui.taskMember, S.activeMembers(), "Tất cả thành viên")}</select></div>`;
  const empty = `<div class="card empty"><div class="em">${status === "done" ? "🏅" : "🌱"}</div>
    <h3>${status === "open" ? "Chưa có nhiệm vụ nào đang mở" : "Không có nhiệm vụ ở mục này"}</h3>
    <p>${D.can(m, "task.create") ? "Giao một nhiệm vụ nhỏ cho con, hoặc nhờ Trợ lý AI gợi ý theo độ tuổi." : "Khi bố mẹ giao nhiệm vụ, con sẽ thấy ở đây."}</p>
    ${D.can(m, "task.create") ? `<div class="btns"><button class="btn primary" type="button" data-nav="create">＋ Giao nhiệm vụ</button><button class="btn secondary" type="button" data-nav="ai">✨ Gợi ý AI</button></div>` : `<button class="btn secondary" type="button" data-nav="create" data-mode="quiz">🎙️ Đố vui cả nhà</button>`}</div>`;
  return head + seg + memberFilter + filters + (list.length ? `<div class="stack">${list.map(v => `<article class="card">${taskCard(v, m, { kid: D.isChild(m) })}</article>`).join("")}</div>` : empty);
}

async function pickProofPhoto() {
  return new Promise(resolve => {
    const inp = $("pickPhoto");
    inp.value = "";
    const onChange = async () => {
      inp.removeEventListener("change", onChange);
      const f = inp.files && inp.files[0];
      if (!f) { resolve(null); return; }
      if (!/^image\//.test(f.type)) { toast("Chỉ chọn được ảnh.", "error"); resolve(null); return; }
      toast("⏳ Đang nén ảnh…", "", 1200);
      const blob = await M.compressImage(f, 1280, 0.78);
      const id = S.uid("p");
      await M.putBlob(id, blob);
      resolve(id);
    };
    inp.addEventListener("change", onChange);
    inp.click();
  });
}

function submitSheet(aid) {
  const v = D.assignmentView(st().assignments.find(a => a.id === aid)); if (!v) return;
  let photoId = null;
  const draw = body => {
    body.querySelector("#proofBox").innerHTML = photoId ? `<div class="thumbs"><div class="th"><img data-photo="${photoId}" alt="Ảnh minh chứng"><button type="button" data-x aria-label="Bỏ ảnh">✕</button></div></div>` : "";
    Q.hydratePhotos(body, "sheet");
  };
  const body = openSheet("Báo hoàn thành", `<div class="stack">
    <p class="muted">${esc(v.t.title)} · ${pts(v.t.points)}</p>
    <div class="field"><label for="subNote">Con muốn nhắn gì? (không bắt buộc)</label><textarea id="subNote" rows="2" maxlength="200" placeholder="Ví dụ: Con đọc xong truyện Dế Mèn rồi ạ"></textarea></div>
    <div id="proofBox"></div>
    <button class="btn secondary" type="button" data-photo-add>📸 Thêm ảnh minh chứng</button>
    <p class="cap">Ảnh chỉ lưu trên máy này.</p>
    <button class="btn primary block" type="button" data-go>✅ Gửi cho bố mẹ</button></div>`, {
    onClick: async (e, b) => {
      if (e.target.closest("[data-photo-add]")) { const id = await pickProofPhoto(); if (id) { photoId = id; draw(b); } return; }
      if (e.target.closest("[data-x]")) { if (photoId) M.delBlob(photoId); photoId = null; draw(b); return; }
      const g = e.target.closest("[data-go]");
      if (g) await once(g, async () => {
        const r = D.transition(aid, "submit", me().id, { note: b.querySelector("#subNote").value, proofPhotoId: photoId });
        if (fail(r)) return;
        closeSheet(true); M.chime("send"); M.buzz(40);
        toast("Đã báo bố mẹ. Chờ xác nhận nhé!", "success");
        afterDataChange();
      });
    },
    onClose: () => M.revokeScope("sheet"),
  });
  draw(body);
}

function rejectSheet(aid) {
  openSheet("Nhờ làm thêm chút nữa", `<div class="stack"><p class="muted">Không trừ điểm. Con sẽ thấy lời nhắn của bạn.</p>
    <div class="field"><label for="rjNote">Lời nhắn nhẹ nhàng</label><textarea id="rjNote" rows="2" maxlength="200">Con làm thêm chút nữa nhé, gần xong rồi!</textarea></div>
    <button class="btn primary block" type="button" data-go>Gửi lời nhắn</button></div>`, {
    onClick: (e, b) => {
      if (!e.target.closest("[data-go]")) return;
      const r = D.transition(aid, "reject", me().id, { note: b.querySelector("#rjNote").value });
      if (fail(r)) return;
      closeSheet(true); toast("Đã gửi lời nhắn."); afterDataChange();
    },
  });
}

/* ======================= Ra đề (giao nhiệm vụ + đố vui) ======================= */
function blankForm() {
  return { id: null, title: "", desc: "", category: "study", difficulty: "easy", points: DIFFICULTY.easy.def, dueAt: null, assignees: [], whole: false, photoId: null, submitKey: S.uid("sk") };
}
function viewCreate() {
  const m = me(); if (!m) return noMember();
  if (ui.params.mode === "quiz") ui.createSeg = "quiz";
  else if (ui.params.mode === "task") ui.createSeg = "task";
  if (ui.params.edit) {
    const t = st().tasks.find(x => x.id === ui.params.edit);
    if (t && (!ui.form || ui.form.id !== t.id)) ui.form = { id: t.id, title: t.title, desc: t.desc, category: t.category, difficulty: t.difficulty, points: t.points, dueAt: t.dueAt, assignees: st().assignments.filter(a => a.taskId === t.id).map(a => a.memberId), photoId: t.photoId, submitKey: null };
    ui.createSeg = "task";
  }
  const canTask = D.can(m, "task.create");
  if (!canTask) ui.createSeg = "quiz";
  const seg = `<div class="seg" role="tablist">
    ${canTask ? `<button role="tab" type="button" data-act="cseg" data-v="task" aria-selected="${ui.createSeg === "task"}">🎯 Giao nhiệm vụ</button>` : ""}
    <button role="tab" type="button" data-act="cseg" data-v="quiz" aria-selected="${ui.createSeg === "quiz"}">🎙️ Đố vui bằng giọng</button></div>`;
  const head = `<div class="vhead"><div><h1>${ui.form && ui.form.id ? "Sửa nhiệm vụ" : "Ra đề"}</h1><p class="sub">${canTask ? "Giao nhiệm vụ có điểm, hoặc đố vui cả nhà" : "Đố vui không tính điểm, chỉ để cả nhà cùng vui"}</p></div>
    ${canTask ? `<button class="btn secondary sm" type="button" data-nav="ai">✨ Gợi ý AI</button>` : ""}</div>`;
  if (ui.createSeg === "quiz") return head + seg;
  if (!ui.form) ui.form = blankForm();
  const f = ui.form;
  const editing = !!f.id;
  const anyDone = editing && st().assignments.some(a => a.taskId === f.id && a.status === "done");
  const others = S.activeMembers().filter(x => x.id !== m.id);
  const kids = others.filter(D.isChild);
  return head + (editing ? "" : seg) + `
  <form class="stack" id="fTask" novalidate>
    <div class="card stack">
      <div class="field"><label for="fTitle">Tên nhiệm vụ</label><input type="text" id="fTitle" data-f="title" maxlength="80" value="${esc(f.title)}" placeholder="Ví dụ: Đọc sách 20 phút" required></div>
      <div class="field"><label for="fDesc">Mô tả</label><textarea id="fDesc" data-f="desc" rows="2" maxlength="500" placeholder="Làm thế nào là xong? Viết thật ngắn để con dễ hiểu.">${esc(f.desc)}</textarea></div>
      <div class="field"><span class="label" id="catLbl">Chủ đề</span>
        <div class="chips" role="group" aria-labelledby="catLbl">${CATEGORIES.map(c => `<button type="button" class="chip" data-act="f-cat" data-v="${c.id}" aria-pressed="${f.category === c.id}">${c.emoji} ${c.name}</button>`).join("")}</div></div>
    </div>
    <div class="card stack">
      <div class="field"><span class="label">Mức độ khó</span>
        <div class="seg" role="group">${Object.entries(DIFFICULTY).map(([k, d]) => `<button type="button" data-act="f-diff" data-v="${k}" aria-selected="${f.difficulty === k}" ${anyDone ? "disabled" : ""}>${d.name} · ${d.min}–${d.max}</button>`).join("")}</div></div>
      <div class="grid2">
        <div class="field"><label for="fPoints">Điểm thưởng</label><input type="number" id="fPoints" data-f="points" min="1" max="200" inputmode="numeric" value="${f.points}" ${anyDone ? "disabled" : ""}></div>
        <div class="field"><label for="fDue">Thời hạn</label><input type="datetime-local" id="fDue" data-f="dueAt" value="${toLocalInput(f.dueAt)}"></div>
      </div>
      <div class="chips">${[["tonight", "Tối nay"], ["tomorrow", "Ngày mai"], ["weekend", "Cuối tuần"], ["none", "Không hạn"]].map(([k, l]) => `<button type="button" class="chip" data-act="f-due" data-v="${k}">${l}</button>`).join("")}</div>
      ${anyDone ? `<p class="cap">Đã có người hoàn thành nên không đổi điểm được nữa.</p>` : ""}
    </div>
    ${editing ? "" : `<div class="card stack">
      <div class="field"><span class="label" id="asLbl">Người thực hiện</span>
        <div class="chips" role="group" aria-labelledby="asLbl">
          <button type="button" class="chip" data-act="f-all" aria-pressed="${f.whole}">👨‍👩‍👧‍👦 Cả nhà</button>
          ${others.map(x => `<button type="button" class="chip" data-act="f-as" data-v="${x.id}" aria-pressed="${f.assignees.includes(x.id)}">${esc(x.avatar)} ${esc(displayName(x))}</button>`).join("")}
        </div></div>
      ${!others.length ? `<p class="soft-note">Gia đình chưa có ai khác. <button class="btn secondary sm" type="button" data-nav="family">Thêm thành viên</button></p>` : !kids.length ? `<p class="cap">Mẹo: thêm con trong mục Gia đình để giao nhiệm vụ cho con.</p>` : ""}
      <p class="cap">Người giao: ${esc(displayName(m))}</p>
    </div>`}
    <div class="card stack">
      <span class="label">Hình minh họa (không bắt buộc)</span>
      ${f.photoId ? `<div class="thumbs"><div class="th"><img data-photo="${f.photoId}" alt="Ảnh minh họa"><button type="button" data-act="f-photo-x" aria-label="Bỏ ảnh">✕</button></div></div>` : `<button class="btn secondary" type="button" data-act="f-photo">🖼️ Chọn ảnh</button>`}
    </div>
    <p class="err" id="fErr" aria-live="polite"></p>
    <button class="btn primary block" type="submit">${editing ? "💾 Lưu thay đổi" : "Xem lại & giao nhiệm vụ"}</button>
    ${editing ? `<button class="btn ghost block" type="button" data-act="f-cancel-edit">Thôi, không sửa</button>` : ""}
  </form>`;
}

function dueQuick(k) {
  const d = new Date();
  if (k === "none") return null;
  if (k === "tonight") { d.setHours(20, 0, 0, 0); if (d < new Date()) d.setDate(d.getDate() + 1); }
  if (k === "tomorrow") { d.setDate(d.getDate() + 1); d.setHours(20, 0, 0, 0); }
  if (k === "weekend") { const add = (7 - d.getDay()) % 7 || 7; d.setDate(d.getDate() + add); d.setHours(18, 0, 0, 0); }
  return d.getTime();
}

function formAssignees(m) {
  const f = ui.form;
  return f.whole ? S.activeMembers().filter(x => x.id !== m.id).map(x => x.id) : f.assignees;
}

function previewAndCreate() {
  const m = me(), f = ui.form;
  const data = { ...f, assignees: formAssignees(m) };
  const v = D.validateTask(data, st());
  if (!v.ok) { $("fErr").textContent = v.error; return; }
  if (f.id) {
    const r = D.updateTask(f.id, data, m.id);
    if (fail(r)) { $("fErr").textContent = r.error; return; }
    ui.form = null; toast("Đã lưu thay đổi.", "success"); afterDataChange(); go("tasks"); return;
  }
  const who = data.assignees.map(id => S.member(id));
  openSheet("Xem lại trước khi giao", `<div class="stack">
    <div class="card task"><div class="top"><span class="ic">${CAT[v.value.category].emoji}</span><div class="tt"><h3>${esc(v.value.title)}</h3><p class="desc">${esc(v.value.desc || "Không có mô tả")}</p>
      <div class="meta"><span>${CAT[v.value.category].name}</span><span>${DIFFICULTY[v.value.difficulty].name}</span>${v.value.dueAt ? `<span>🕒 ${fmtDateTime(v.value.dueAt)}</span>` : "<span>Không hạn</span>"}</div></div>${pts(v.value.points)}</div></div>
    <div><p class="label">Giao cho ${f.whole ? "cả nhà" : ""}</p><div class="chips">${who.map(x => `<span class="chip">${esc(x.avatar)} ${esc(displayName(x))}</span>`).join("")}</div></div>
    <div class="btns"><button class="btn secondary" type="button" data-back>✏️ Sửa tiếp</button><button class="btn primary" type="button" data-go>🚀 Giao nhiệm vụ</button></div></div>`, {
    onClick: async (e) => {
      if (e.target.closest("[data-back]")) { closeSheet(true); return; }
      const g = e.target.closest("[data-go]");
      if (!g) return;
      await once(g, async () => {
        const r = D.createTask({ ...data, whole: f.whole }, m.id);
        if (fail(r)) return;
        closeSheet(true);
        ui.form = null;
        M.chime("send"); M.buzz([30, 40, 30]);
        toast(`Đã giao “${r.task.title}” cho ${r.assignments.length} người.`, "success");
        afterDataChange();
        ui.taskStatus = "open"; ui.taskSeg = "tasks";
        go("tasks");
      });
    },
  });
}

/* ======================= Phần thưởng ======================= */
function viewRewards() {
  const m = me(); if (!m) return noMember();
  const s = st(), b = D.balance(m.id);
  const manage = D.can(m, "reward.manage");
  const rewards = s.rewards.filter(r => r.active || manage).sort((a, b2) => a.cost - b2.cost);
  const reqs = s.redemptions.filter(r => r.status === "requested" && r.memberId !== m.id);
  const toDeliver = s.redemptions.filter(r => r.status === "approved" && r.memberId !== m.id);
  const mine = s.redemptions.filter(r => r.memberId === m.id).sort((x, y) => y.updatedAt - x.updatedAt);
  const reqItem = (r, actions) => `<div class="li">${avatar(S.member(r.memberId), "sm")}<div class="main-t"><b>${esc(r.emoji)} ${esc(r.title)}</b><span>${esc(displayName(S.member(r.memberId)))} · ${r.cost} điểm · ${timeAgo(r.updatedAt)}</span></div><div class="btns" style="flex:0 0 auto">${actions}</div></div>`;
  return `
    <div class="vhead"><div><h1>Phần thưởng</h1><p class="sub">Đổi điểm lấy những điều vui cùng gia đình</p></div>${manage ? `<button class="btn primary sm" type="button" data-act="rw-new">＋ Thêm</button>` : ""}</div>
    <div class="card gold"><div class="row between"><div class="points-big"><b>${b.available}</b><span class="muted">điểm có thể đổi</span></div>${avatar(m, "lg")}</div>
      <p class="cap" style="margin-top:6px">Đã nhận ${b.earned} · Đã dùng ${b.spent}${b.reserved ? ` · Đang chờ duyệt ${b.reserved}` : ""}</p></div>
    ${manage && (reqs.length || toDeliver.length) ? `<div class="section-title"><h2>Cần bạn duyệt</h2></div>
      <div class="card list">${reqs.map(r => reqItem(r, `<button class="btn secondary sm" type="button" data-act="rd-reject" data-id="${r.id}">Để dịp khác</button><button class="btn primary sm" type="button" data-act="rd-approve" data-id="${r.id}">Đồng ý</button>`)).join("")}
        ${toDeliver.map(r => reqItem(r, `<button class="btn gold sm" type="button" data-act="rd-deliver" data-id="${r.id}">🎁 Đã trao</button>`)).join("")}</div>` : ""}
    <div class="section-title"><h2>Cửa hàng gia đình</h2></div>
    ${rewards.length ? `<div class="rewards">${rewards.map(r => {
      const short = r.cost - b.available, ok = short <= 0 && r.active;
      const pct = Math.max(0, Math.min(100, Math.round((b.available / r.cost) * 100)));
      return `<div class="card reward" ${!r.active ? 'style="opacity:.55"' : ""}><span class="em" aria-hidden="true">${esc(r.emoji)}</span><h3>${esc(r.title)}</h3>${pts(r.cost)}
        <div class="progress gold" aria-hidden="true"><i style="width:${pct}%"></i></div>
        ${r.active ? `<button class="btn ${ok ? "primary" : "secondary"} sm" type="button" data-act="rd-request" data-id="${r.id}" ${ok ? "" : "disabled"}>${ok ? "Đổi ngay" : `Còn thiếu ${short}`}</button>` : `<span class="cap">Đang ẩn</span>`}
        ${manage ? `<button class="btn ghost sm" type="button" data-act="rw-edit" data-id="${r.id}">✏️ Sửa</button>` : ""}</div>`;
    }).join("")}</div>` : `<div class="card empty"><div class="em">🎁</div><p>Chưa có phần thưởng nào.</p>${manage ? `<button class="btn primary" type="button" data-act="rw-new">＋ Thêm phần thưởng</button>` : ""}</div>`}
    <div class="section-title"><h2>Lịch sử đổi thưởng của ${esc(m.name)}</h2></div>
    ${mine.length ? `<div class="card list">${mine.map(r => `<div class="li"><span style="font-size:1.25rem">${esc(r.emoji)}</span><div class="main-t"><b>${esc(r.title)}</b><span>${r.cost} điểm · ${fmtDate(r.createdAt)}</span></div>
      <span class="pill ${r.status === "requested" ? "pending" : r.status === "delivered" || r.status === "approved" ? "done" : "cancelled"}">${D.REDEEM_STATUS[r.status]}</span>
      ${r.status === "requested" ? `<button class="btn ghost sm" type="button" data-act="rd-cancel" data-id="${r.id}">Rút</button>` : ""}</div>`).join("")}</div>`
      : `<div class="card"><p class="muted">Chưa đổi phần thưởng nào. Tích điểm từ nhiệm vụ nhé!</p></div>`}
    ${manage ? `<div class="section-title"><h2>Toàn bộ lịch sử</h2></div>${redemptionHistory()}` : ""}`;
}
function redemptionHistory() {
  const list = [...st().redemptions].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 20);
  if (!list.length) return `<div class="card"><p class="muted">Chưa có yêu cầu nào.</p></div>`;
  return `<div class="card list">${list.map(r => `<div class="li">${avatar(S.member(r.memberId), "sm")}<div class="main-t"><b>${esc(r.title)}</b><span>${esc(displayName(S.member(r.memberId)))} · ${r.cost} điểm · ${fmtDate(r.updatedAt)}</span></div><span class="cap nowrap">${D.REDEEM_STATUS[r.status]}</span></div>`).join("")}</div>`;
}
function rewardSheet(id) {
  const r = id ? st().rewards.find(x => x.id === id) : null;
  const EMO = ["🎁", "🍜", "🍦", "🎬", "🎲", "🏞️", "📚", "🧸", "⚽", "🎮", "🛝", "🍕", "🎨", "🚲"];
  let emo = r ? r.emoji : "🎁";
  openSheet(r ? "Sửa phần thưởng" : "Thêm phần thưởng", `<form class="stack" data-rw>
    <div class="field"><label for="rwT">Tên phần thưởng</label><input type="text" id="rwT" maxlength="60" value="${esc(r ? r.title : "")}" placeholder="Ví dụ: Đi ăn kem cuối tuần"></div>
    <div class="field"><label for="rwC">Điểm cần đổi</label><input type="number" id="rwC" min="1" max="10000" inputmode="numeric" value="${r ? r.cost : 50}"></div>
    <div class="field"><span class="label">Biểu tượng</span><div class="chips">${EMO.map(e => `<button type="button" class="chip" data-emo="${e}" aria-pressed="${e === emo}">${e}</button>`).join("")}</div></div>
    <p class="err" id="rwErr"></p>
    <button class="btn primary block" type="submit">💾 Lưu</button>
    ${r ? `<button class="btn ${r.active ? "danger" : "secondary"} block" type="button" data-toggle>${r.active ? "Tạm ẩn phần thưởng" : "Hiện lại phần thưởng"}</button>` : ""}</form>`, {
    onClick: (e, b) => {
      const em = e.target.closest("[data-emo]");
      if (em) { emo = em.dataset.emo; b.querySelectorAll("[data-emo]").forEach(x => x.setAttribute("aria-pressed", x.dataset.emo === emo)); return; }
      if (e.target.closest("[data-toggle]")) { if (fail(D.setRewardActive(r.id, !r.active, me().id))) return; closeSheet(true); afterDataChange(); }
    },
  }).querySelector("[data-rw]").addEventListener("submit", e => {
    e.preventDefault();
    const res = D.saveReward({ id: r ? r.id : null, title: $("rwT").value, cost: Number($("rwC").value), emoji: emo }, me().id);
    if (!res.ok) { $("rwErr").textContent = res.error; return; }
    closeSheet(true); toast("Đã lưu phần thưởng.", "success"); afterDataChange();
  });
}

/* ======================= Sổ Kỷ Niệm ======================= */
function viewMemories() {
  const m = me(); if (!m) return noMember();
  const f = ui.memFilter;
  const items = D.timeline(f);
  let lastMonth = "";
  const cards = items.map(i => {
    const d = new Date(i.date);
    const mk = d.toLocaleDateString("vi-VN", { month: "long", year: "numeric" });
    const head = mk !== lastMonth ? `<p class="month-h">${esc(mk)}</p>` : "";
    lastMonth = mk;
    const cat = MEMCAT[i.category] || MEMCAT.daily;
    const people = i.memberIds.map(id => S.member(id)).filter(Boolean);
    const ph = i.photoIds.length ? `<div class="ph">${i.photoIds.slice(0, 4).map(p => `<img data-photo="${p}" alt="Ảnh kỷ niệm" loading="lazy">`).join("")}</div>` : "";
    let extra = "";
    if (i.kind === "quiz") {
      const c = i.raw;
      extra = `${c.hiddenAnswer ? `<div class="reveal">🔓 <b>Đáp án:</b> ${esc(c.hiddenAnswer)}</div>` : ""}${Q.answerBlock({ ...c, answerPhotoId: null })}
        <div class="btns">${c.audioId ? Q.playBtn(c.audioId, `▶ Giọng ${S.member(c.fromId)?.role || "người hỏi"}`) : `<button class="btn secondary sm" type="button" data-act="speak" data-text="${esc(c.question)}">🔊 Đọc to</button>`}</div>`;
    }
    const canDel = i.kind === "memory" && D.can(m, "memory.delete", { memory: i.raw });
    return `${head}<article class="card mem ${i.raw.auto ? "auto" : ""}">${ph}<div class="bd">
      <div class="row between"><span class="cap">${cat.emoji} ${cat.name} · ${fmtDate(i.date)}</span><div class="avs">${people.slice(0, 4).map(p => avatar(p, "sm")).join("")}</div></div>
      <h3>${esc(i.title)}</h3>${i.text && i.kind !== "quiz" ? `<p>${esc(i.text)}</p>` : ""}${extra}
      ${canDel ? `<div class="btns"><button class="btn ghost sm" type="button" data-act="mem-edit" data-id="${i.id}">✏️ Sửa</button><button class="btn danger sm" type="button" data-act="mem-del" data-id="${i.id}">Xóa</button></div>` : ""}
    </div></article>`;
  }).join("");
  const anyFilter = f.memberId || f.category || f.month || f.q;
  return `<div class="vhead"><div><h1>Sổ Kỷ Niệm</h1><p class="sub">${D.timeline().length} khoảnh khắc của cả nhà</p></div><button class="btn primary sm" type="button" data-act="mem-new">＋ Thêm</button></div>
    <div class="card stack">
      <div class="field"><label for="mQ">Tìm kiếm</label><input type="search" id="mQ" data-mf="q" value="${esc(f.q)}" placeholder="Sinh nhật, đọc sách…"></div>
      <div class="grid2"><div class="field"><label for="mMem">Thành viên</label><select id="mMem" data-mf="memberId">${memberOpts(f.memberId, S.state.members, "Tất cả")}</select></div>
        <div class="field"><label for="mMonth">Tháng</label><input type="month" id="mMonth" data-mf="month" value="${esc(f.month)}"></div></div>
      <div class="filters" role="group" aria-label="Loại kỷ niệm"><button type="button" class="chip" data-act="mcat" data-v="" aria-pressed="${!f.category}">Tất cả</button>${MEMORY_CATS.map(c => `<button type="button" class="chip" data-act="mcat" data-v="${c.id}" aria-pressed="${f.category === c.id}">${c.emoji} ${c.name}</button>`).join("")}</div>
      ${anyFilter ? `<button class="btn ghost sm" type="button" data-act="mclear">Bỏ lọc</button>` : ""}
    </div>
    ${items.length ? `<div class="stack">${cards}</div>` : `<div class="card empty"><div class="em">📖</div><h3>${anyFilter ? "Không tìm thấy kỷ niệm phù hợp" : "Trang đầu tiên đang chờ"}</h3>
      <p>Lưu lại ngày con tự giác học bài, chuyến đi chơi, sinh nhật… Ảnh chỉ lưu trên máy này.</p><button class="btn primary" type="button" data-act="mem-new">＋ Thêm kỷ niệm</button></div>`}`;
}
function memorySheet(id) {
  const m = me();
  const ex = id ? st().memories.find(x => x.id === id) : null;
  const d = ex ? { ...ex, photoIds: [...(ex.photoIds || [])] } : { title: "", text: "", category: "daily", date: Date.now(), memberIds: [m.id], photoIds: [], submitKey: S.uid("mk") };
  const draw = body => {
    body.querySelector("#memPh").innerHTML = d.photoIds.map(p => `<div class="th"><img data-photo="${p}" alt="Ảnh"><button type="button" data-rm="${p}" aria-label="Bỏ ảnh">✕</button></div>`).join("");
    body.querySelector("[data-add-ph]").hidden = d.photoIds.length >= 6;
    Q.hydratePhotos(body, "sheet");
  };
  const body = openSheet(ex ? "Sửa kỷ niệm" : "Thêm kỷ niệm", `<form class="stack" data-mem>
    <div class="field"><label for="meT">Tiêu đề</label><input type="text" id="meT" maxlength="100" value="${esc(d.title)}" placeholder="Ví dụ: Ngày con biết giúp mẹ"></div>
    <div class="field"><label for="meX">Lời nhắn</label><textarea id="meX" rows="3" maxlength="1000" placeholder="Điều gì làm khoảnh khắc này đáng nhớ?">${esc(d.text)}</textarea></div>
    <div class="grid2"><div class="field"><label for="meC">Loại</label><select id="meC">${MEMORY_CATS.filter(c => c.id !== "quiz").map(c => `<option value="${c.id}" ${d.category === c.id ? "selected" : ""}>${c.emoji} ${c.name}</option>`).join("")}</select></div>
      <div class="field"><label for="meD">Ngày</label><input type="date" id="meD" value="${toDateInput(d.date)}"></div></div>
    <div class="field"><span class="label">Có ai trong kỷ niệm?</span><div class="chips">${S.activeMembers().map(x => `<button type="button" class="chip" data-mm="${x.id}" aria-pressed="${d.memberIds.includes(x.id)}">${esc(x.avatar)} ${esc(displayName(x))}</button>`).join("")}</div></div>
    <div class="field"><span class="label">Ảnh (tối đa 6, tự nén, chỉ lưu trên máy này)</span><div class="thumbs" id="memPh"></div>
      <button class="btn secondary" type="button" data-add-ph>📷 Thêm ảnh</button></div>
    <p class="err" id="meErr"></p>
    <button class="btn primary block" type="submit">💾 Lưu kỷ niệm</button></form>`, {
    onClick: async (e, b) => {
      const mm = e.target.closest("[data-mm]");
      if (mm) { const i = mm.dataset.mm; d.memberIds = d.memberIds.includes(i) ? d.memberIds.filter(x => x !== i) : [...d.memberIds, i]; mm.setAttribute("aria-pressed", d.memberIds.includes(i)); return; }
      if (e.target.closest("[data-add-ph]")) { const pid = await pickProofPhoto(); if (pid) { d.photoIds.push(pid); draw(b); } return; }
      const rm = e.target.closest("[data-rm]");
      if (rm) { d.photoIds = d.photoIds.filter(x => x !== rm.dataset.rm); if (!ex || !(ex.photoIds || []).includes(rm.dataset.rm)) M.delBlob(rm.dataset.rm); draw(b); }
    },
    onClose: () => M.revokeScope("sheet"),
  });
  draw(body);
  body.querySelector("[data-mem]").addEventListener("submit", e => {
    e.preventDefault();
    const date = $("meD").value ? new Date($("meD").value + "T12:00:00").getTime() : Date.now();
    const r = D.saveMemory({ id: ex ? ex.id : null, title: $("meT").value, text: $("meX").value, category: $("meC").value, date, memberIds: d.memberIds, photoIds: d.photoIds, submitKey: d.submitKey }, m.id);
    if (!r.ok) { $("meErr").textContent = r.error; return; }
    if (ex) (ex.photoIds || []).filter(p => !d.photoIds.includes(p)).forEach(p => M.delBlob(p));
    closeSheet(true); toast("Đã cất vào Sổ Kỷ Niệm 💛", "success"); afterDataChange();
  });
}

/* ======================= Gia đình ======================= */
function viewFamily() {
  const m = me(); if (!m) return noMember();
  const s = st(), parent = D.isParent(m);
  const members = S.activeMembers();
  return `<div class="vhead"><div><h1>Gia đình</h1><p class="sub">${members.length} thành viên</p></div>${parent ? `<button class="btn primary sm" type="button" data-act="mb-new">＋ Thêm</button>` : ""}</div>
    <div class="card stack">
      <div class="row between"><div style="min-width:0"><h2 class="ell">${esc(s.family.name)}</h2><p class="muted">“${esc(s.family.motto || "")}”</p></div>${parent ? `<button class="btn secondary sm" type="button" data-act="fam-edit">✏️ Sửa</button>` : ""}</div>
      <div class="hr"></div>
      <div class="famcode"><div><p class="cap">Mã gia đình</p><p class="code" id="famCode">${esc(s.familyCode)}</p></div>
        <div class="btns"><button class="btn secondary sm" type="button" data-act="code-copy">📋 Sao chép mã</button><button class="btn soft sm" type="button" data-act="invite">✉️ Mời thành viên</button></div></div>
      <p class="cap">Lưu ý: bản hiện tại lưu dữ liệu trên từng máy. Mã gia đình đã sẵn cho bản đồng bộ, nhưng <b>chưa tự đồng bộ</b> nhiệm vụ và điểm giữa các điện thoại.</p>
      ${parent ? `<button class="btn ghost sm" type="button" data-act="code-new">🎲 Tạo mã mới</button>` : ""}
    </div>
    <div class="section-title"><h2>Thành viên</h2></div>
    <div class="card list">${members.map(x => {
      const b = D.balance(x.id), age = ageOf(x);
      return `<button class="li" type="button" data-act="mb-edit" data-id="${x.id}">${avatar(x, "")}<span class="main-t"><b>${esc(displayName(x))}${x.id === m.id ? " (bạn)" : ""}</b><span>${S.PERMS[x.perm]}${age ? ` · ${age} tuổi` : ""}${x.bigText ? " · Chữ lớn" : ""}</span></span>${pts(b.available)}</button>`;
    }).join("")}</div>
    <p class="cap">${parent ? "Chạm vào một người để sửa tên, avatar, quyền. Chỉ bố mẹ đổi được quyền." : "Chạm vào tên bạn để đổi avatar hoặc bật Chữ lớn."}</p>
    <div class="card soft stack"><h3>Phân quyền</h3>
      <div class="list">
        <div class="li"><span>👩</span><div class="main-t"><b>Bố mẹ (quản trị)</b><span style="white-space:normal">Giao, xác nhận nhiệm vụ, duyệt đổi thưởng, quản lý thành viên</span></div></div>
        <div class="li"><span>👵</span><div class="main-t"><b>Người lớn khác</b><span style="white-space:normal">Giao nhiệm vụ và xác nhận nhiệm vụ do mình giao</span></div></div>
        <div class="li"><span>🧒</span><div class="main-t"><b>Trẻ em</b><span style="white-space:normal">Nhận, làm, báo hoàn thành, đổi thưởng. Không tự xác nhận, không sửa điểm</span></div></div>
      </div></div>`;
}
function memberSheet(id) {
  const m = me(), parent = D.isParent(m);
  const x = id ? S.member(id) : null;
  const self = x && x.id === m.id;
  if (x && !parent && !self) { toast("Chỉ bố mẹ mới sửa được thông tin người khác."); return; }
  const d = x ? { ...x } : { name: "", role: "Con", perm: "child", avatar: "🧒", birthYear: "", bigText: false };
  const y = new Date().getFullYear();
  const body = openSheet(x ? `Sửa ${displayName(x)}` : "Thêm thành viên", `<form class="stack" data-mb>
    <div class="field"><label for="mbN">Tên</label><input type="text" id="mbN" maxlength="30" value="${esc(d.name)}" placeholder="Ví dụ: Bin"></div>
    <div class="grid2"><div class="field"><label for="mbR">Vai trong nhà</label><select id="mbR">${S.ROLES.map(r => `<option ${d.role === r ? "selected" : ""}>${r}</option>`).join("")}</select></div>
      <div class="field"><label for="mbY">Năm sinh</label><input type="number" id="mbY" inputmode="numeric" min="${y - 110}" max="${y}" value="${esc(d.birthYear || "")}" placeholder="${y - 8}"></div></div>
    <div class="field"><label for="mbP">Quyền</label><select id="mbP" ${parent ? "" : "disabled"}>${Object.entries(S.PERMS).map(([k, l]) => `<option value="${k}" ${d.perm === k ? "selected" : ""}>${l}</option>`).join("")}</select>
      ${parent ? "" : `<p class="cap">Chỉ bố mẹ đổi được quyền.</p>`}</div>
    <div class="field"><span class="label">Avatar</span><div class="chips">${[...new Set([S.ROLE_EMOJI[d.role], ...S.AVATARS])].map(a => `<button type="button" class="chip" data-av="${a}" aria-pressed="${a === d.avatar}">${a}</button>`).join("")}</div></div>
    <label class="check"><input type="checkbox" id="mbB" ${d.bigText ? "checked" : ""}><span>Chữ lớn cho người này (phù hợp Ông/Bà)</span></label>
    <p class="cap">Năm sinh giúp Trợ lý AI gợi ý theo độ tuổi. Chỉ lưu trên máy này.</p>
    <p class="err" id="mbErr"></p>
    <button class="btn primary block" type="submit">💾 Lưu</button>
    ${x && parent && !self ? `<button class="btn danger block" type="button" data-arch>Gỡ khỏi gia đình</button>` : ""}</form>`, {
    onClick: async (e, b) => {
      const av = e.target.closest("[data-av]");
      if (av) { d.avatar = av.dataset.av; b.querySelectorAll("[data-av]").forEach(z => z.setAttribute("aria-pressed", z.dataset.av === d.avatar)); return; }
      if (e.target.closest("[data-arch]")) {
        closeSheet(true);
        if (!(await confirmBox(`Gỡ ${displayName(x)} khỏi danh sách? Lịch sử điểm và kỷ niệm vẫn được giữ lại.`, { ok: "Gỡ", danger: true }))) return;
        if (fail(D.archiveMember(x.id, m.id))) return;
        toast("Đã gỡ thành viên."); afterDataChange();
      }
    },
  });
  body.querySelector("#mbR").addEventListener("change", e => {
    if (!x && parent) { const r = e.target.value; body.querySelector("#mbP").value = r === "Bố" || r === "Mẹ" ? "parent" : S.ROLE_GEN[r] === 2 ? "child" : "member"; body.querySelector("#mbB").checked = S.ROLE_GEN[r] === 0; }
  });
  body.querySelector("[data-mb]").addEventListener("submit", e => {
    e.preventDefault();
    const data = { name: $("mbN").value, role: $("mbR").value, perm: $("mbP").value, avatar: d.avatar, birthYear: $("mbY").value ? Number($("mbY").value) : null, bigText: $("mbB").checked };
    const r = x ? D.updateMember(x.id, data, m.id) : D.addMember(data, m.id);
    if (!r.ok) { $("mbErr").textContent = r.error; return; }
    closeSheet(true); toast(x ? "Đã lưu." : `Đã thêm ${displayName(r.member)}.`, "success"); afterDataChange();
  });
}
function familySheet() {
  const s = st();
  const body = openSheet("Thông tin gia đình", `<form class="stack" data-fam>
    <div class="field"><label for="fmN">Tên gia đình</label><input type="text" id="fmN" maxlength="40" value="${esc(s.family.name)}"></div>
    <div class="field"><label for="fmM">Thông điệp gia đình</label><input type="text" id="fmM" maxlength="80" value="${esc(s.family.motto || "")}"></div>
    <div class="chips">${["Mỗi ngày cùng nhau tốt hơn một chút.", "Yêu thương là làm cùng nhau.", "Nhà là nơi mọi cố gắng được ghi nhận."].map(t => `<button type="button" class="chip" data-motto="${esc(t)}">${esc(t)}</button>`).join("")}</div>
    <button class="btn primary block" type="submit">💾 Lưu</button></form>`, {
    onClick: (e, b) => { const t = e.target.closest("[data-motto]"); if (t) b.querySelector("#fmM").value = t.dataset.motto; },
  });
  body.querySelector("[data-fam]").addEventListener("submit", e => {
    e.preventDefault();
    const name = $("fmN").value.trim().slice(0, 40), motto = $("fmM").value.trim().slice(0, 80);
    if (!name) return;
    S.mutate(st2 => { if (!D.isParent(st2.members.find(x => x.id === me().id))) return { ok: false, error: "Chỉ bố mẹ mới sửa được." }; st2.family.name = name; st2.family.motto = motto; st2.family.updatedAt = Date.now(); return { ok: true }; });
    closeSheet(true); afterDataChange();
  });
}

/* ======================= Thành tích ======================= */
function medal(b, ach, progress) {
  return `<button type="button" class="medal ${ach ? "" : "locked"}" data-act="badge-info" data-id="${b.id}"><span class="m" aria-hidden="true">${b.emoji}</span><b>${esc(b.name)}</b><span>${ach ? fmtDate(ach.at) : progress != null ? `${Math.min(progress, b.need)}/${b.need}` : ""}</span></button>`;
}
function bars(data) {
  const max = Math.max(1, ...data.map(d => d.count));
  return `<div class="bars">${data.map(d => `<div class="bar"><div class="col ${d.count ? "" : "zero"}" style="height:${Math.round((d.count / max) * 100)}%"><em>${d.count || ""}</em></div><span>${esc(d.label)}</span></div>`).join("")}</div>`;
}
function viewStats() {
  const m = me(); if (!m) return noMember();
  const members = S.activeMembers();
  if (!ui.statsMember || !S.member(ui.statsMember)) ui.statsMember = D.isChild(m) ? m.id : (members.find(D.isChild) || m).id;
  const x = S.member(ui.statsMember);
  const st2 = D.memberStats(x.id), lv = D.levelOf(st2.earned);
  const achs = st().achievements.filter(a => a.memberId === x.id);
  const ledger = st().ledger.filter(t => t.memberId === x.id).sort((a, b) => b.at - a.at).slice(0, 15);
  const fam = members.map(y => ({ y, s: D.memberStats(y.id) })).filter(o => o.s.assigned || o.s.done || o.s.quiz);
  return `<div class="vhead"><div><h1>Thành tích</h1><p class="sub">Ghi nhận sự tiến bộ của từng người</p></div>${D.can(m, "badge.award") ? `<button class="btn secondary sm" type="button" data-act="badge-award">🏅 Trao</button>` : ""}</div>
    <div class="filters" role="group" aria-label="Chọn thành viên">${members.map(y => `<button type="button" class="chip" data-act="smember" data-v="${y.id}" aria-pressed="${y.id === x.id}">${esc(y.avatar)} ${esc(y.name)}</button>`).join("")}</div>
    <div class="card stack">
      <div class="row">${avatar(x, "lg")}<div style="flex:1;min-width:0"><h2 class="ell">${esc(displayName(x))}</h2><p class="muted">Cấp ${lv.level} · ${esc(lv.name)}</p></div>${pts(st2.earned)}</div>
      <div class="level-row"><span>${lv.next ? `Còn ${lv.toNext} điểm lên cấp ${lv.next.level} “${esc(lv.next.name)}”` : "Cấp cao nhất 🌟"}</span><span>${lv.pct}%</span></div>
      <div class="progress" role="progressbar" aria-valuenow="${lv.pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${lv.pct}%"></i></div>
    </div>
    <div class="kpis">
      <div class="kpi"><b>${st2.assigned}</b><span>Được giao</span></div>
      <div class="kpi"><b>${st2.done}</b><span>Hoàn thành</span></div>
      <div class="kpi gold"><b>${st2.balance.available}</b><span>Điểm còn lại</span></div>
      <div class="kpi"><b>${st2.badges}</b><span>Huy hiệu</span></div>
    </div>
    <div class="two-col">
      <div class="card rate"><div class="ring" style="--p:${st2.rate}"><b>${st2.rate}%</b></div><div><h3>Tỷ lệ hoàn thành</h3><p class="cap">${st2.done}/${st2.assigned} nhiệm vụ · ${st2.thisWeek} trong 7 ngày qua${st2.thisWeek > st2.lastWeek ? " · tiến bộ hơn tuần trước 🌱" : ""}</p></div></div>
      <div class="card"><h3>7 ngày qua</h3>${bars(st2.weekly)}</div>
    </div>
    <div class="card"><h3>6 tháng gần đây</h3>${bars(st2.monthly)}</div>
    <div class="section-title"><h2>Huy hiệu</h2><span class="cap">${achs.length}/${BADGES.length}</span></div>
    <div class="medals">${BADGES.map(b => medal(b, achs.find(a => a.badgeId === b.id), b.count(st2))).join("")}</div>
    <div class="section-title"><h2>Điểm sáng tuần này</h2></div>
    <div class="card list">${fam.length ? fam.map(({ y, s: z }) => `<div class="li">${avatar(y, "sm")}<div class="main-t"><b>${esc(displayName(y))}</b><span>${z.thisWeek ? `${z.thisWeek} việc tốt tuần này` : "Đang chuẩn bị cho tuần mới"}${z.thisWeek > z.lastWeek ? " · tiến bộ 🌱" : ""}</span></div>${pts(z.earned)}</div>`).join("") : `<p class="muted">Khi có nhiệm vụ hoàn thành, điểm sáng của từng người sẽ hiện ở đây.</p>`}</div>
    <p class="cap">Mỗi người có nhịp riêng. Bảng này để ghi nhận cố gắng, không để so sánh hơn thua.</p>
    <div class="section-title"><h2>Lịch sử điểm</h2></div>
    <div class="card list">${ledger.length ? ledger.map(t => `<div class="li"><span>${t.amount > 0 ? "➕" : "🎁"}</span><div class="main-t"><b>${esc(t.note || (t.type === "bonus" ? "Thưởng thêm" : "Nhiệm vụ"))}</b><span>${fmtDateTime(t.at)} · ${t.type === "earn" ? "Nhiệm vụ" : t.type === "bonus" ? "Thưởng thêm" : "Đổi thưởng"}</span></div><span class="pts" style="color:${t.amount > 0 ? "var(--primary-ink)" : "var(--ink-2)"}">${t.amount > 0 ? "+" : ""}${t.amount}</span></div>`).join("") : `<p class="muted">Chưa có giao dịch điểm.</p>`}</div>`;
}
function badgeInfo(id) {
  const b = BADGE[id], x = S.member(ui.statsMember) || me();
  const ach = st().achievements.find(a => a.memberId === x.id && a.badgeId === id);
  const c = b.count(D.memberStats(x.id));
  openSheet(b.name, `<div class="stack" style="justify-items:center;text-align:center"><div class="medal ${ach ? "" : "locked"}" style="border:0"><span class="m" style="width:5rem;height:5rem;font-size:2.5rem">${b.emoji}</span></div>
    <p>${esc(b.desc)}</p><p class="cap">Điều kiện: ${esc(b.rule)}</p>
    ${ach ? `<p class="pill done">Đạt ngày ${fmtDate(ach.at)}${ach.auto ? "" : " · bố mẹ trao"}</p>` : `<div style="width:100%"><div class="progress gold"><i style="width:${Math.min(100, Math.round((c / b.need) * 100))}%"></i></div><p class="cap">${Math.min(c, b.need)}/${b.need}</p></div>`}</div>`);
}
function awardSheet() {
  const m = me();
  const body = openSheet("Trao huy hiệu", `<form class="stack" data-aw>
    <div class="field"><label for="awM">Cho ai</label><select id="awM">${S.activeMembers().filter(x => x.id !== m.id).map(x => `<option value="${x.id}" ${x.id === ui.statsMember ? "selected" : ""}>${esc(displayName(x))}</option>`).join("")}</select></div>
    <div class="field"><label for="awB">Huy hiệu</label><select id="awB">${BADGES.map(b => `<option value="${b.id}">${b.emoji} ${esc(b.name)}</option>`).join("")}</select></div>
    <div class="field"><label for="awN">Lời khen</label><input type="text" id="awN" maxlength="120" placeholder="Vì con đã…"></div>
    <p class="err" id="awErr"></p><button class="btn primary block" type="submit">🏅 Trao huy hiệu</button></form>`);
  body.querySelector("[data-aw]").addEventListener("submit", e => {
    e.preventDefault();
    const r = D.awardBadge($("awM").value, $("awB").value, m.id, $("awN").value);
    if (!r.ok) { $("awErr").textContent = r.error; return; }
    closeSheet(true); toast("Đã trao huy hiệu 🏅", "success"); afterDataChange();
  });
}

/* ======================= Quản lý (bố mẹ) ======================= */
function viewAdmin() {
  const m = me(); if (!m) return noMember();
  if (!D.isParent(m)) return `<div class="card empty"><div class="em">🔒</div><h2>Khu vực dành cho bố mẹ</h2><p>Chuyển sang tài khoản bố mẹ để quản lý nhiệm vụ, điểm và phần thưởng.</p><button class="btn primary" type="button" data-act="pick-member">Đổi người dùng</button></div>`;
  const s = st(), ib = D.inbox(m);
  const kids = S.activeMembers().filter(x => x.id !== m.id).sort((a, b) => (D.isChild(b) ? 1 : 0) - (D.isChild(a) ? 1 : 0));
  return `<div class="vhead"><div><h1>Quản lý</h1><p class="sub">Bảng điều khiển của bố mẹ</p></div></div>
    <div class="kpis">
      <button class="kpi" type="button" data-nav="tasks" style="text-align:left"><b>${ib.approvals.length}</b><span>Chờ xác nhận</span></button>
      <button class="kpi" type="button" data-nav="rewards" style="text-align:left"><b>${ib.redeems.length}</b><span>Yêu cầu đổi thưởng</span></button>
      <div class="kpi"><b>${S.activeMembers().length}</b><span>Thành viên</span></div>
      <div class="kpi gold"><b>${D.familyPoints()}</b><span>Điểm đã trao</span></div>
    </div>
    ${ib.approvals.length ? `<div class="section-title"><h2>Xác nhận hoàn thành</h2></div><div class="stack">${ib.approvals.map(v => `<article class="card">${taskCard(v, m, { compact: true })}</article>`).join("")}</div>` : ""}
    <div class="section-title"><h2>Quản lý nhanh</h2></div>
    <div class="card list">
      ${[["create", "🎯", "Tạo nhiệm vụ", "Giao việc mới, chọn điểm và hạn"], ["family", "👨‍👩‍👧", "Thành viên & quyền", "Thêm, sửa, phân quyền, mời"], ["rewards", "🎁", "Phần thưởng", "Tạo, sửa, duyệt và trao thưởng"], ["stats", "🏅", "Huy hiệu & báo cáo", "Thống kê, trao huy hiệu"], ["memories", "📖", "Sổ kỷ niệm", "Thêm, sửa, xóa kỷ niệm"], ["ai", "✨", "Trợ lý AI", "Gợi ý thử thách theo tuổi"]].map(([r, i, t, d]) => `<button class="li" type="button" data-nav="${r}"><span style="font-size:1.25rem">${i}</span><span class="main-t"><b>${t}</b><span>${d}</span></span><span aria-hidden="true">›</span></button>`).join("")}
    </div>
    <div class="section-title"><h2>Thưởng thêm điểm</h2></div>
    <form class="card stack" id="fBonus" novalidate>
      <p class="cap">Chỉ cộng điểm khen thưởng. Ứng dụng không có chức năng trừ điểm của con.</p>
      <div class="grid2"><div class="field"><label for="bnM">Cho ai</label><select id="bnM">${kids.map(x => `<option value="${x.id}">${esc(displayName(x))}</option>`).join("")}</select></div>
        <div class="field"><label for="bnP">Số điểm</label><input type="number" id="bnP" min="1" max="100" value="5" inputmode="numeric"></div></div>
      <div class="field"><label for="bnR">Lý do</label><input type="text" id="bnR" maxlength="80" placeholder="Ví dụ: Tự giác dọn phòng không cần nhắc"></div>
      <p class="err" id="bnErr"></p>
      <button class="btn gold block" type="submit" ${kids.length ? "" : "disabled"}>⭐ Thưởng điểm</button>
    </form>
    <div class="section-title"><h2>Bảo mật trên máy này</h2></div>
    <div class="card stack">
      <p class="muted">${s.pinHash ? "🔐 Đã đặt PIN. Khi đang ở vai trẻ em, muốn chuyển sang vai người lớn phải nhập PIN." : "Chưa có PIN: ai cầm máy cũng chuyển được sang vai bố mẹ."}</p>
      <div class="btns"><button class="btn secondary" type="button" data-act="pin-set">${s.pinHash ? "Đổi PIN" : "Đặt PIN"}</button>${s.pinHash ? `<button class="btn danger" type="button" data-act="pin-clear">Bỏ PIN</button>` : ""}</div>
      <p class="cap">⚠️ PIN và phân quyền ở bản này chỉ chống trẻ bấm nhầm trên <b>cùng một máy</b>. Dữ liệu nằm trong trình duyệt nên người rành kỹ thuật vẫn sửa được. Phân quyền thật, đồng bộ nhiều máy và điểm không thể sửa cần máy chủ (Supabase), xem tài liệu backend/README.md.</p>
    </div>
    <div class="section-title"><h2>Trợ lý AI & giọng nói</h2></div>
    <div class="card stack">
      <div class="field"><label for="aiMode">Nguồn gợi ý thử thách</label><select id="aiMode"><option value="local" ${s.settings.aiMode !== "proxy" ? "selected" : ""}>Thư viện có sẵn (${AI.LIBRARY_SIZE} thử thách, không cần mạng)</option><option value="proxy" ${s.settings.aiMode === "proxy" ? "selected" : ""}>AI qua máy chủ trung gian của gia đình</option></select></div>
      <div class="field" ${s.settings.aiMode === "proxy" ? "" : "hidden"} id="aiProxyBox"><label for="aiUrl">Địa chỉ proxy (https://…)</label><input type="text" id="aiUrl" value="${esc(s.settings.aiEndpoint || "")}" placeholder="https://ai.ten-mien.workers.dev" spellcheck="false" autocomplete="off">
        <label class="check"><input type="checkbox" id="aiConsent" ${s.settings.aiConsent ? "checked" : ""}><span>Tôi đồng ý gửi yêu cầu ẩn danh (chỉ nhóm tuổi, chủ đề, mục tiêu). Không gửi tên, ảnh, giọng nói của con.</span></label></div>
      <div class="field"><label for="gemKey">Khóa Gemini cho Đố vui bằng giọng (tùy chọn, bản thử)</label><input type="password" id="gemKey" value="${esc(s.settings.geminiKey)}" placeholder="AIza…" autocomplete="off" spellcheck="false">
        <p class="cap">Khóa này gọi thẳng từ trình duyệt, chỉ dùng thử trong nhà. Bản phát hành phải để khóa ở máy chủ trung gian. Để trống, app dùng bộ tách câu trên máy.</p></div>
      <div class="field"><span class="label">Tốc độ đọc to</span><div class="chips">${[[0.8, "🐢 Chậm"], [0.9, "🙂 Vừa"], [1, "🐇 Thường"]].map(([r, l]) => `<button type="button" class="chip" data-act="tts" data-v="${r}" aria-pressed="${s.settings.ttsRate === r}">${l}</button>`).join("")}</div></div>
      <button class="btn primary" type="button" data-act="ai-save">💾 Lưu cài đặt</button>
    </div>
    <div class="section-title"><h2>Sao lưu & khôi phục</h2></div>
    <div class="card stack">
      <p class="muted">Xóa dữ liệu trình duyệt là mất toàn bộ. Hãy sao lưu định kỳ (gồm cả ảnh và ghi âm).</p>
      <div class="btns"><button class="btn primary" type="button" data-act="backup">⬇️ Tải bản sao lưu</button><button class="btn secondary" type="button" data-act="restore">⬆️ Khôi phục</button></div>
      ${S.backupInfo() ? `<button class="btn ghost sm" type="button" data-act="backup-v1">Tải bản gốc V1 (tự lưu khi nâng cấp)</button>` : ""}
    </div>
    <div class="section-title"><h2>Lịch sử hoạt động</h2></div>
    ${activityList(30)}
    <div class="section-title"><h2>Dữ liệu</h2></div>
    <div class="card stack">
      ${s.members.some(x => x.sample) ? `<button class="btn secondary" type="button" data-act="rm-sample">🧹 Xóa dữ liệu mẫu, giữ dữ liệu thật</button>` : ""}
      <button class="btn danger" type="button" data-act="reset">Xóa toàn bộ dữ liệu trên máy</button>
    </div>`;
}

async function setPin() {
  const m = me(); if (!D.isParent(m)) return;
  const p1 = await askPin("Đặt PIN người lớn", "Chọn 4–6 chữ số. Dùng khi chuyển từ vai trẻ em sang vai người lớn.");
  if (!p1) return;
  const p2 = await askPin("Nhập lại PIN", "Nhập lại để chắc chắn.");
  if (!p2) return;
  if (p1 !== p2) { toast("Hai lần nhập không khớp, bạn thử lại nhé.", "error"); return; }
  const salt = S.uid("salt");
  const h = await hashPin(p1, salt);
  S.mutate(s => { s.pinSalt = salt; s.pinHash = h; s.activity.push({ id: S.uid("act"), at: Date.now(), by: m.id, kind: "security", text: `${displayName(m)} đặt PIN người lớn` }); return { ok: true }; });
  toast("Đã đặt PIN 🔐", "success"); afterDataChange();
}

async function exportBackup() {
  const s = st();
  const ids = new Set();
  s.challenges.forEach(c => [c.audioId, c.answerAudioId, c.answerPhotoId].forEach(x => x && ids.add(x)));
  s.tasks.forEach(t => t.photoId && ids.add(t.photoId));
  s.assignments.forEach(a => a.proofPhotoId && ids.add(a.proofPhotoId));
  s.memories.forEach(mm => (mm.photoIds || []).forEach(x => ids.add(x)));
  const media = {};
  for (const id of ids) {
    const b = await M.getBlob(id);
    if (b) media[id] = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(b); });
  }
  const data = { app: "thu-thach-gia-dinh", format: 2, exportedAt: new Date().toISOString(), state: s, media };
  download(new Blob([JSON.stringify(data)], { type: "application/json" }), `thu-thach-gia-dinh-${toDateInput(Date.now())}.json`);
  toast(`Đã tạo bản sao lưu (${Object.keys(media).length} ảnh/ghi âm).`, "success");
}
function download(blob, name) {
  const u = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 2000);
}
async function importBackup(file) {
  let obj;
  try { obj = JSON.parse(await file.text()); } catch { toast("Tệp không đúng định dạng sao lưu.", "error"); return; }
  const s = S.validateImport(obj);
  if (!s) { toast("Tệp không phải bản sao lưu của Thử Thách Gia Đình.", "error"); return; }
  const n = Object.keys(obj.media || {}).length;
  if (!(await confirmBox(`Khôi phục sẽ thay toàn bộ dữ liệu trên máy bằng bản sao lưu (${s.members.length} thành viên, ${(s.tasks || []).length} nhiệm vụ, ${n} ảnh/ghi âm). Dữ liệu hiện tại được giữ một bản dự phòng.`, { ok: "Khôi phục", danger: true }))) return;
  for (const [id, url] of Object.entries(obj.media || {})) {
    if (typeof url !== "string" || !/^data:(image|audio)\//.test(url)) continue;
    try { const b = await (await fetch(url)).blob(); await M.putBlob(id, b); } catch { /* bỏ qua ảnh hỏng */ }
  }
  if (!S.importState(s)) { toast("Máy hết chỗ lưu, chưa khôi phục được.", "error"); return; }
  toast("Đã khôi phục dữ liệu.", "success");
  afterDataChange(); go("home");
}

/* ======================= Trợ lý AI ======================= */
function viewAI() {
  const m = me(); if (!m) return noMember();
  const o = ui.aiOpts;
  const kids = S.activeMembers().filter(D.isChild);
  if (!o.memberId && !o.age) { const k = D.isChild(m) ? m : kids[0]; if (k) { o.memberId = k.id; o.age = ageOf(k); } }
  const adult = D.can(m, "task.create");
  const proxy = st().settings.aiMode === "proxy" && st().settings.aiConsent;
  return `<div class="vhead"><div><h1>Trợ lý AI</h1><p class="sub">${adult ? "Gợi ý thử thách phù hợp, bố mẹ xem và sửa trước khi giao" : "Thử thách vui dành cho con"}</p></div></div>
    <div class="card stack">
      ${adult ? `<div class="grid2"><div class="field"><label for="aiKid">Dành cho</label><select id="aiKid" data-ai="memberId"><option value="">Chọn theo tuổi</option>${kids.map(k => `<option value="${k.id}" ${o.memberId === k.id ? "selected" : ""}>${esc(displayName(k))}</option>`).join("")}</select></div>
        <div class="field"><label for="aiAge">Tuổi</label><input type="number" id="aiAge" data-ai="age" min="3" max="18" inputmode="numeric" value="${o.age || ""}" placeholder="8"></div></div>` : ""}
      <div class="field"><span class="label">Mục tiêu</span><div class="chips"><button type="button" class="chip" data-act="ai-goal" data-v="" aria-pressed="${!o.goal}">Bất kỳ</button>${AI.GOALS.map(g => `<button type="button" class="chip" data-act="ai-goal" data-v="${g.id}" aria-pressed="${o.goal === g.id}">${g.name}</button>`).join("")}</div></div>
      <div class="grid2"><div class="field"><label for="aiCat">Chủ đề</label><select id="aiCat" data-ai="category"><option value="">Bất kỳ</option>${CATEGORIES.map(c => `<option value="${c.id}" ${o.category === c.id ? "selected" : ""}>${c.emoji} ${c.name}</option>`).join("")}</select></div>
        <div class="field"><label for="aiDiff">Mức độ</label><select id="aiDiff" data-ai="difficulty"><option value="">Bất kỳ</option>${Object.entries(DIFFICULTY).map(([k, d]) => `<option value="${k}" ${o.difficulty === k ? "selected" : ""}>${d.name}</option>`).join("")}</select></div></div>
      <button class="btn primary block" type="button" data-act="ai-go" ${ui.aiLoading ? "disabled" : ""}>${ui.aiLoading ? `<span class="spin" aria-hidden="true"></span> Đang nghĩ…` : "✨ Gợi ý thử thách"}</button>
      <p class="cap">${proxy ? "Dùng AI qua máy chủ trung gian (chỉ gửi nhóm tuổi, chủ đề, mục tiêu)." : `Dùng thư viện ${AI.LIBRARY_SIZE} thử thách mẫu trên máy. Không gửi dữ liệu của con ra ngoài.`}</p>
    </div>
    ${ui.aiItems.length ? `<div class="section-title"><h2>Gợi ý ${ui.aiSource === "ai" ? "từ AI" : "từ thư viện"}</h2><button class="link" data-act="ai-go">Đổi gợi ý</button></div>
    <div class="stack">${ui.aiItems.map((x, i) => `<div class="card task"><div class="top"><span class="ic">${CAT[x.category].emoji}</span><div class="tt"><h3>${esc(x.title)}</h3><p class="desc">${esc(x.desc)}</p><div class="meta"><span>${CAT[x.category].name}</span><span>${DIFFICULTY[x.difficulty].name}</span></div></div>${pts(x.points)}</div>
      ${adult ? `<button class="btn soft block" type="button" data-act="ai-use" data-i="${i}">✏️ Sửa & giao</button>` : `<button class="btn secondary block" type="button" data-act="kid-wish-i" data-i="${i}">🙋 Rủ bố mẹ giao</button>`}</div>`).join("")}</div>`
      : `<div class="card empty"><div class="em">✨</div><p>Chọn tuổi và mục tiêu, rồi bấm Gợi ý. Ví dụ với trẻ 8 tuổi: đọc sách 20 phút, tự chuẩn bị cặp sách, nhảy dây…</p></div>`}`;
}
async function runAI() {
  const o = ui.aiOpts;
  ui.aiLoading = true; refresh();
  const r = await AI.suggest({ age: o.age ? Number(o.age) : null, goal: o.goal || null, category: o.category || null, difficulty: o.difficulty || null, count: 4, exclude: ui.aiItems.map(x => x.id) }, st().settings);
  ui.aiLoading = false; ui.aiItems = r.items; ui.aiSource = r.source;
  if (r.fallback) toast("AI chưa phản hồi, dùng tạm thư viện có sẵn.");
  if (!r.items.length) toast("Chưa có gợi ý phù hợp, bạn thử bỏ bớt điều kiện nhé.");
  if (ui.route === "ai") refresh();
}
function useSuggestion(x, assigneeId) {
  ui.form = { ...blankForm(), title: x.title, desc: x.desc, category: x.category, difficulty: x.difficulty, points: x.points, assignees: assigneeId ? [assigneeId] : [] };
  ui.createSeg = "task";
  go("create", { mode: "task" });
}
function kidWish(x) {
  const m = me();
  S.mutate(s => {
    s.members.filter(D.isParent).forEach(p => s.notifications.push({ id: S.uid("n"), toId: p.id, text: `🙋 ${displayName(m)} muốn thử thử thách: “${x.title}”`, at: Date.now(), read: false, ref: { type: "wish", lib: x.id } }));
    return { ok: true };
  });
  toast("Đã nhắn bố mẹ rồi! 💌", "success"); afterDataChange();
}

/* ======================= Thành viên đang dùng ======================= */
async function switchTo(id, then) {
  const cur = me(), target = S.member(id);
  if (!target || target.archived) return;
  if (st().pinHash && D.isAdult(target) && (!cur || D.isChild(cur)) && target.id !== (cur && cur.id)) {
    const pin = await askPin(`Chuyển sang ${displayName(target)}`, "Tài khoản người lớn cần mã PIN.");
    if (!pin) return;
    if ((await hashPin(pin, st().pinSalt)) !== st().pinHash) { toast("PIN chưa đúng.", "error"); return; }
  }
  st().meId = id; S.save();
  Q.guardTaps(); Q.ui.answerText.clear(); Q.ui.justSolved = [];
  ui.form = null; ui.statsMember = ""; ui.aiOpts.memberId = ""; ui.aiOpts.age = null; ui.aiItems = [];
  ui.taskStatus = "open";
  M.buzz(30);
  closeSheet(true);
  toast(`Bây giờ bạn là ${displayName(S.me())}`);
  if (then) then(); else render(true);
}
function pickMemberSheet(first = false) {
  const cur = me();
  openSheet(first ? "Bạn là ai trong nhà?" : "Đổi người dùng", `<div class="list">${S.activeMembers().map(x => `<button class="li" type="button" data-pick="${x.id}">${avatar(x, "")}<span class="main-t"><b>${esc(displayName(x))}${cur && cur.id === x.id ? " ✓" : ""}</b><span>${S.PERMS[x.perm]}${st().pinHash && D.isAdult(x) ? " · 🔐" : ""}</span></span></button>`).join("")}</div>
    ${st().demo ? `<p class="cap" style="margin-top:10px">Đây là gia đình mẫu. Thử vai <b>Mẹ Lan</b> để giao/duyệt, vai <b>Cháu Mai</b> để làm nhiệm vụ.</p>` : ""}`, {
    onClick: e => { const b = e.target.closest("[data-pick]"); if (b) switchTo(b.dataset.pick); },
  });
}
function notifSheet() {
  const m = me(); if (!m) return;
  const list = st().notifications.filter(n => n.toId === m.id).sort((a, b) => b.at - a.at).slice(0, 30);
  openSheet("Thông báo", list.length ? `<div class="list">${list.map(n => `<div class="li"><span>${n.read ? "•" : "🟢"}</span><div class="main-t"><b style="white-space:normal;font-weight:${n.read ? 400 : 600}">${esc(n.text)}</b><span>${timeAgo(n.at)}</span></div></div>`).join("")}</div>` : `<div class="empty"><div class="em">🔔</div><p>Chưa có thông báo nào.</p></div>`);
  if (list.some(n => !n.read)) { D.markRead(m.id); renderChrome(); }
}
function menuSheet() {
  const m = me();
  const items = [["home", "🏠", "Trang chủ"], ["family", "👨‍👩‍👧", "Gia đình"], ["create", "＋", "Ra đề"], ["tasks", "🎯", "Nhiệm vụ"], ["stats", "🏅", "Thành tích"], ["rewards", "🎁", "Phần thưởng"], ["memories", "📖", "Sổ kỷ niệm"], ["ai", "✨", "Trợ lý AI"]];
  if (m && D.isParent(m)) items.push(["admin", "🛠️", "Quản lý"]);
  openSheet("Menu", `<div class="menu-grid">${items.map(([r, i, t]) => `<button class="sc" type="button" data-nav="${r}"><i aria-hidden="true">${i}</i>${t}</button>`).join("")}</div>
    <div class="btns" style="margin-top:12px"><button class="btn secondary" type="button" data-menu-switch>👥 Đổi người dùng</button></div>
    <p class="cap" style="margin-top:12px;text-align:center">Mỗi ngày một thử thách, mỗi ngày một tiến bộ, mỗi ngày gia đình thêm gắn kết.</p>`, {
    onClick: e => { if (e.target.closest("[data-menu-switch]")) pickMemberSheet(); },
  });
}
$("btnWho").addEventListener("click", () => { if (!Q.isRecording()) pickMemberSheet(); });
$("btnBell").addEventListener("click", notifSheet);
$("btnMenu").addEventListener("click", menuSheet);

/* ======================= Sự kiện trong màn hình ======================= */
const VIEWS = { home: viewHome, tasks: viewTasks, create: viewCreate, rewards: viewRewards, memories: viewMemories, family: viewFamily, stats: viewStats, admin: viewAdmin, ai: viewAI };

$("view").addEventListener("click", async e => {
  if (st().onboarding) return;
  const b = e.target.closest("[data-act]"); if (!b) return;
  const act = b.dataset.act, id = b.dataset.id, val = b.dataset.v;
  const m = me();
  switch (act) {
    case "pick-member": pickMemberSheet(); return;
    // Nhiệm vụ
    case "tseg": ui.taskSeg = val; go("tasks", val === "quiz" ? { seg: "quiz" } : {}); return;
    case "tstatus": ui.taskStatus = val; refresh(); return;
    case "t-accept": case "t-start": {
      if (fail(D.transition(id, act === "t-accept" ? "accept" : "start", m.id))) return;
      M.buzz(20); toast(act === "t-accept" ? "Đã nhận nhiệm vụ. Cố lên nhé!" : "Bắt đầu nào! 💪"); afterDataChange(); return;
    }
    case "t-submit": submitSheet(id); return;
    case "t-reject": rejectSheet(id); return;
    case "t-approve": await once(b, async () => {
      const r = D.transition(id, "approve", m.id);
      if (fail(r)) return;
      M.chime("unlock"); M.buzz([40, 50, 40]);
      const a = st().assignments.find(x => x.id === id);
      toast(`+${r.points} điểm cho ${displayName(S.member(a.memberId))} 🎉${r.newBadges && r.newBadges.length ? " · có huy hiệu mới!" : ""}`, "success", 3600);
      afterDataChange();
    }); return;
    case "t-edit": ui.form = null; go("create", { edit: id }); return;
    case "t-cancel": {
      const t = st().tasks.find(x => x.id === id);
      if (!(await confirmBox(`Hủy nhiệm vụ “${t.title}”? Điểm đã nhận trước đó vẫn được giữ.`, { ok: "Hủy nhiệm vụ", danger: true }))) return;
      if (fail(D.cancelTask(id, m.id))) return;
      toast("Đã hủy nhiệm vụ."); afterDataChange(); return;
    }
    // Ra đề
    case "cseg": ui.createSeg = val; go("create", { mode: val }); return;
    case "f-cat": ui.form.category = val; refresh(); return;
    case "f-diff": ui.form.difficulty = val; ui.form.points = DIFFICULTY[val].def; refresh(); return;
    case "f-due": ui.form.dueAt = dueQuick(val); refresh(); return;
    case "f-all": ui.form.whole = !ui.form.whole; if (ui.form.whole) ui.form.assignees = []; refresh(); return;
    case "f-as": { const f = ui.form; f.whole = false; f.assignees = f.assignees.includes(val) ? f.assignees.filter(x => x !== val) : [...f.assignees, val]; refresh(); return; }
    case "f-photo": { const pid = await pickProofPhoto(); if (pid) { ui.form.photoId = pid; refresh(); } return; }
    case "f-photo-x": ui.form.photoId = null; refresh(); return;
    case "f-cancel-edit": ui.form = null; go("tasks"); return;
    // Phần thưởng
    case "rw-new": rewardSheet(null); return;
    case "rw-edit": rewardSheet(id); return;
    case "rd-request": {
      const r = st().rewards.find(x => x.id === id);
      if (!(await confirmBox(`Đổi ${r.cost} điểm lấy “${r.title}”? Bố mẹ sẽ duyệt yêu cầu.`, { ok: "Gửi yêu cầu", title: "Đổi phần thưởng" }))) return;
      if (fail(D.requestRedeem(id, m.id))) return;
      M.chime("send"); toast("Đã gửi yêu cầu cho bố mẹ 💌", "success"); afterDataChange(); return;
    }
    case "rd-approve": case "rd-deliver": case "rd-cancel":
      await once(b, async () => { if (fail(D.reviewRedeem(id, act.slice(3), m.id))) return; toast(act === "rd-approve" ? "Đã duyệt. Nhớ trao thưởng nhé!" : act === "rd-deliver" ? "Đã ghi nhận trao thưởng 🎁" : "Đã rút yêu cầu, điểm được giữ nguyên."); afterDataChange(); }); return;
    case "rd-reject": {
      openSheet("Để dịp khác", `<div class="stack"><p class="muted">Điểm của con được giữ nguyên.</p><div class="field"><label for="rdN">Lời nhắn</label><input type="text" id="rdN" maxlength="120" value="Để cuối tuần mình làm nhé!"></div><button class="btn primary block" type="button" data-go>Gửi</button></div>`, {
        onClick: (ev, bd) => { if (!ev.target.closest("[data-go]")) return; if (fail(D.reviewRedeem(id, "reject", m.id, bd.querySelector("#rdN").value))) return; closeSheet(true); afterDataChange(); },
      });
      return;
    }
    // Kỷ niệm
    case "mem-new": memorySheet(null); return;
    case "mem-edit": memorySheet(id); return;
    case "mem-del": {
      if (!(await confirmBox("Xóa kỷ niệm này cùng ảnh của nó? Không hoàn tác được.", { ok: "Xóa", danger: true }))) return;
      const r = D.deleteMemory(id, m.id); if (fail(r)) return;
      (r.photos || []).forEach(p => M.delBlob(p)); toast("Đã xóa."); afterDataChange(); return;
    }
    case "mcat": ui.memFilter.category = val; refresh(); return;
    case "mclear": ui.memFilter = { memberId: "", category: "", month: "", q: "" }; refresh(); return;
    case "speak": M.speak(b.dataset.text, st().settings.ttsRate); return;
    // Gia đình
    case "mb-new": memberSheet(null); return;
    case "mb-edit": memberSheet(id); return;
    case "fam-edit": familySheet(); return;
    case "code-copy": try { await navigator.clipboard.writeText(st().familyCode); toast("Đã chép mã gia đình."); } catch { toast(`Mã gia đình: ${st().familyCode}`); } return;
    case "invite": {
      const text = `Cùng tham gia "${st().family.name}" trên Thử Thách Gia Đình! Mã gia đình: ${st().familyCode}. Mở: ${location.origin}${location.pathname}`;
      if (navigator.share) { try { await navigator.share({ title: "Thử Thách Gia Đình", text }); } catch { /* người dùng hủy */ } }
      else { try { await navigator.clipboard.writeText(text); toast("Đã chép lời mời. Dán vào Zalo để gửi nhé."); } catch { toast(text, "", 6000); } }
      return;
    }
    case "code-new": {
      if (!(await confirmBox("Tạo mã gia đình mới? Mã cũ sẽ không dùng được để mời nữa.", { ok: "Tạo mã mới" }))) return;
      S.mutate(s => { s.familyCode = S.genFamilyCode(); return { ok: true }; }); toast(`Mã mới: ${st().familyCode}`); afterDataChange(); return;
    }
    // Thành tích
    case "smember": ui.statsMember = val; refresh(); return;
    case "badge-info": badgeInfo(id); return;
    case "badge-award": awardSheet(); return;
    // Quản lý
    case "pin-set": setPin(); return;
    case "pin-clear": if (await confirmBox("Bỏ PIN người lớn?", { ok: "Bỏ PIN", danger: true })) { S.mutate(s => { s.pinHash = ""; s.pinSalt = ""; return { ok: true }; }); afterDataChange(); } return;
    case "tts": S.mutate(s => { s.settings.ttsRate = Number(val); return { ok: true }; }); M.speak("Đọc thử tốc độ này.", Number(val)); refresh(); return;
    case "ai-save": {
      const mode = $("aiMode").value, url = ($("aiUrl")?.value || "").trim();
      if (mode === "proxy" && url && !/^https:\/\//i.test(url)) { toast("Địa chỉ proxy phải bắt đầu bằng https://", "error"); return; }
      S.mutate(s => { s.settings.aiMode = mode; s.settings.aiEndpoint = url; s.settings.aiConsent = !!$("aiConsent")?.checked; s.settings.geminiKey = $("gemKey").value.trim(); return { ok: true }; });
      toast("Đã lưu cài đặt.", "success"); refresh(); return;
    }
    case "backup": await once(b, exportBackup); return;
    case "restore": $("pickBackup").value = ""; $("pickBackup").click(); return;
    case "backup-v1": download(new Blob([S.rawBackupV1() || ""], { type: "application/json" }), "thu-thach-gia-dinh-ban-goc-v1.json"); return;
    case "rm-sample": {
      if (!(await confirmBox("Xóa thành viên mẫu và nhiệm vụ mẫu? Dữ liệu bạn tự tạo được giữ nguyên.", { ok: "Xóa dữ liệu mẫu", danger: true }))) return;
      if (fail(S.removeSampleData())) return;
      toast("Đã xóa dữ liệu mẫu.", "success"); afterDataChange(); return;
    }
    case "reset": {
      if (!(await confirmBox("Xóa TOÀN BỘ dữ liệu trên máy: thành viên, nhiệm vụ, điểm, kỷ niệm, ảnh và ghi âm? Nên tải bản sao lưu trước.", { ok: "Tiếp tục", danger: true }))) return;
      if (!(await confirmBox("Chắc chắn xóa hết? Thao tác này không hoàn tác được.", { ok: "Xóa hết", danger: true, title: "Xác nhận lần cuối" }))) return;
      M.stopAudio(); M.stopSpeak(); S.resetAll(); await M.clearBlobs(); Q.resetQuizUI();
      ui.form = null; ui.welcome = "start"; location.hash = "#/home"; render(true); return;
    }
    // AI
    case "ai-goal": ui.aiOpts.goal = val; refresh(); return;
    case "ai-go": runAI(); return;
    case "ai-use": useSuggestion(ui.aiItems[Number(b.dataset.i)], ui.aiOpts.memberId || null); return;
    case "use-suggest": { const x = AI.suggestLocal({ count: 99 }).find(z => z.id === b.dataset.lib) || AI.dailyChallenge(); const kid = S.activeMembers().find(D.isChild); useSuggestion(x, kid ? kid.id : null); return; }
    case "kid-wish": kidWish(AI.suggestLocal({ count: 99 }).find(z => z.id === b.dataset.lib) || AI.dailyChallenge(ageOf(m))); return;
    case "kid-wish-i": kidWish(ui.aiItems[Number(b.dataset.i)]); return;
  }
});

$("view").addEventListener("input", e => {
  const t = e.target;
  if (t.dataset.f && ui.form) {
    const k = t.dataset.f;
    ui.form[k] = k === "points" ? Number(t.value) : k === "dueAt" ? fromLocalInput(t.value) : t.value;
    $("fErr") && ($("fErr").textContent = "");
  }
  if (t.dataset.mf) {
    ui.memFilter[t.dataset.mf] = t.value;
    if (t.dataset.mf === "q") { clearTimeout(t._tm); t._tm = setTimeout(() => { refresh(); const q = $("mQ"); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 350); }
  }
});
$("view").addEventListener("change", e => {
  const t = e.target;
  if (t.id === "tMember") { ui.taskMember = t.value; refresh(); }
  if (t.dataset.mf && t.dataset.mf !== "q") refresh();
  if (t.dataset.ai) {
    const o = ui.aiOpts;
    if (t.dataset.ai === "memberId") { o.memberId = t.value; const k = S.member(t.value); o.age = k ? ageOf(k) : o.age; refresh(); }
    else if (t.dataset.ai === "age") { o.age = t.value ? Math.max(3, Math.min(18, Number(t.value))) : null; o.memberId = ""; }
    else o[t.dataset.ai] = t.value;
  }
  if (t.id === "aiMode") { const box = $("aiProxyBox"); if (box) box.hidden = t.value !== "proxy"; }
});
$("view").addEventListener("submit", e => {
  if (st().onboarding) return;
  if (e.target.id === "fTask") { e.preventDefault(); previewAndCreate(); }
  if (e.target.id === "fBonus") {
    e.preventDefault();
    const r = D.bonus($("bnM").value, Number($("bnP").value), $("bnR").value, me().id, S.uid("bk"));
    if (!r.ok) { $("bnErr").textContent = r.error; return; }
    M.chime("unlock"); toast(`Đã thưởng ${r.tx.amount} điểm ⭐`, "success"); afterDataChange();
  }
});
$("pickBackup").addEventListener("change", e => { const f = e.target.files && e.target.files[0]; if (f) importBackup(f); });

/* ======================= Đồng bộ giữa các tab + khởi động ======================= */
function afterDataChange() { refresh(); }
window.addEventListener("storage", e => {
  if (e.key !== "ttgd:v1") return;
  if (S.reloadFromDisk() && !Q.isRecording()) refresh();
});

function boot() {
  Q.initQuiz({ onChange: () => renderChrome(), go, become: (id, then) => switchTo(id, then) });
  if (!location.hash) {
    // Smart landing: trẻ có câu đố chờ → Nhiệm vụ; còn lại → Trang chủ
    const m = me();
    history.replaceState(null, "", m && Q.openCount(m.id) && !D.listAssignments({ memberId: m.id, status: "open" }).length ? "#/tasks?seg=quiz" : "#/home");
  }
  lastHash = location.hash;
  render(true);
  if (!st().onboarding && !me()) setTimeout(() => pickMemberSheet(true), 200);
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("./sw.js").catch(() => { /* chạy được không cần SW */ });
  }
  window.__ttgd = { S, D, go, version: "2.0.0" }; // phục vụ kiểm thử tự động
}
boot();
