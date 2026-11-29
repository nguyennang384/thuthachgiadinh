// Nghiệp vụ Family 2.0: nhiệm vụ, sổ điểm, phần thưởng, huy hiệu, cấp độ, thống kê, kỷ niệm.
// Mọi thao tác ghi đi qua S.mutate() (đọc lại bản mới nhất → kiểm tra → ghi) và trả về { ok, error?, ... }.
// Kiểm tra quyền ở đây chỉ có giá trị trên MỘT máy. Muốn đáng tin cậy phải lặp lại ở backend (RLS / Edge Function).
import * as S from "./store.js";

export const CATEGORIES = [
  { id: "study", name: "Học tập", emoji: "📚" },
  { id: "reading", name: "Đọc sách", emoji: "📖" },
  { id: "sport", name: "Thể thao", emoji: "⚽" },
  { id: "chores", name: "Việc nhà", emoji: "🧹" },
  { id: "life", name: "Kỹ năng sống", emoji: "🧭" },
  { id: "creative", name: "Sáng tạo", emoji: "🎨" },
  { id: "help", name: "Giúp đỡ bố mẹ", emoji: "🤝" },
  { id: "family", name: "Hoạt động gia đình", emoji: "🏡" },
  { id: "emotion", name: "Phát triển cảm xúc", emoji: "💛" },
  { id: "habit", name: "Thói quen tốt", emoji: "🌱" },
];
export const CAT = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

export const DIFFICULTY = {
  easy: { name: "Dễ", min: 5, max: 10, def: 10 },
  medium: { name: "Trung bình", min: 15, max: 20, def: 20 },
  hard: { name: "Khó", min: 25, max: 50, def: 30 },
};
export const POINTS_MIN = 1, POINTS_MAX = 200;

export const STATUS = {
  new: "Mới", accepted: "Đã nhận", doing: "Đang làm", pending: "Chờ xác nhận",
  done: "Hoàn thành", overdue: "Quá hạn", cancelled: "Đã hủy",
};
const OPEN = new Set(["new", "accepted", "doing", "pending"]);

export const LEVELS = [
  { level: 1, name: "Khởi đầu", min: 0 },
  { level: 2, name: "Chăm chỉ", min: 50 },
  { level: 3, name: "Tiến bộ", min: 150 },
  { level: 4, name: "Xuất sắc", min: 350 },
  { level: 5, name: "Siêu sao gia đình", min: 700 },
];

// Huy hiệu: điều kiện tính từ dữ liệu thật (nhiệm vụ đã được xác nhận), không tự cấp ngẫu nhiên.
export const BADGES = [
  { id: "study", name: "Bé chăm học", emoji: "📚", desc: "Chăm chỉ với việc học mỗi ngày.", need: 5, rule: "5 nhiệm vụ Học tập", count: st => st.byCat.study || 0 },
  { id: "reader", name: "Siêu nhân đọc sách", emoji: "📖", desc: "Mỗi cuốn sách là một chuyến phiêu lưu.", need: 5, rule: "5 nhiệm vụ Đọc sách", count: st => st.byCat.reading || 0 },
  { id: "helper", name: "Người giúp đỡ gia đình", emoji: "🤝", desc: "Luôn sẵn lòng giúp bố mẹ và cả nhà.", need: 5, rule: "5 nhiệm vụ Việc nhà hoặc Giúp đỡ bố mẹ", count: st => (st.byCat.chores || 0) + (st.byCat.help || 0) },
  { id: "sport", name: "Nhà vô địch thể thao", emoji: "🏆", desc: "Khỏe mạnh, bền bỉ, không ngại vận động.", need: 5, rule: "5 nhiệm vụ Thể thao", count: st => st.byCat.sport || 0 },
  { id: "selfdisc", name: "Bé tự giác", emoji: "⏰", desc: "Tự làm xong việc trước hạn, không cần nhắc.", need: 5, rule: "5 nhiệm vụ báo xong trước hạn", count: st => st.onTime },
  { id: "active", name: "Thành viên tích cực", emoji: "⭐", desc: "Góp sức đều đặn cho gia đình.", need: 15, rule: "15 nhiệm vụ hoàn thành", count: st => st.done },
  { id: "warrior", name: "Chiến binh vượt thử thách", emoji: "🛡️", desc: "Dám nhận và vượt qua thử thách khó.", need: 3, rule: "3 nhiệm vụ mức Khó", count: st => st.hard },
  { id: "creator", name: "Người sáng tạo", emoji: "🎨", desc: "Nhiều ý tưởng, khéo tay, giàu tưởng tượng.", need: 3, rule: "3 nhiệm vụ Sáng tạo", count: st => st.byCat.creative || 0 },
  { id: "sharer", name: "Người biết sẻ chia", emoji: "💛", desc: "Biết lắng nghe, quan tâm và kết nối mọi người.", need: 3, rule: "3 nhiệm vụ Gia đình/Cảm xúc hoặc câu đố đã giải", count: st => (st.byCat.family || 0) + (st.byCat.emotion || 0) + st.quiz },
];
export const BADGE = Object.fromEntries(BADGES.map(b => [b.id, b]));

export const MEMORY_CATS = [
  { id: "study", name: "Học tập", emoji: "📚" },
  { id: "help", name: "Giúp đỡ", emoji: "🤝" },
  { id: "reading", name: "Đọc sách", emoji: "📖" },
  { id: "milestone", name: "Cột mốc", emoji: "🌟" },
  { id: "trip", name: "Du lịch", emoji: "🧳" },
  { id: "birthday", name: "Sinh nhật", emoji: "🎂" },
  { id: "daily", name: "Thường ngày", emoji: "☀️" },
  { id: "badge", name: "Thành tích", emoji: "🏅" },
  { id: "quiz", name: "Đố vui", emoji: "🎙️" },
];
export const MEMCAT = Object.fromEntries(MEMORY_CATS.map(c => [c.id, c]));

/* ======================= Quyền ======================= */
export const isParent = m => !!m && m.perm === "parent" && !m.archived;
export const isAdult = m => !!m && m.perm !== "child" && !m.archived;
export const isChild = m => !!m && m.perm === "child";

export function can(m, action, ctx = {}) {
  if (!m || m.archived) return false;
  switch (action) {
    case "task.create": return isAdult(m);
    case "task.edit":
    case "task.cancel": return isParent(m) || (isAdult(m) && ctx.task && ctx.task.createdBy === m.id);
    case "task.approve": return isAdult(m) && ctx.assignment && ctx.assignment.memberId !== m.id;
    case "task.work": return ctx.assignment && ctx.assignment.memberId === m.id;
    case "reward.manage":
    case "redeem.review":
    case "points.bonus":
    case "member.manage":
    case "badge.award":
    case "admin":
    case "ai.settings": return isParent(m);
    case "memory.delete": return isParent(m) || (ctx.memory && ctx.memory.createdBy === m.id);
    default: return true;
  }
}

const fail = error => ({ ok: false, error });
const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const cleanMulti = (v, max) => String(v ?? "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);

function log(s, by, kind, text, ref) {
  s.activity.push({ id: S.uid("act"), at: Date.now(), by, kind, text, ref: ref || null });
  if (s.activity.length > 400) s.activity.splice(0, s.activity.length - 400);
}
function notify(s, toId, text, ref) {
  if (!toId) return;
  s.notifications.push({ id: S.uid("n"), toId, text, ref: ref || null, at: Date.now(), read: false });
  if (s.notifications.length > 300) s.notifications.splice(0, s.notifications.length - 300);
}
const nm = (s, id) => S.displayName(s.members.find(m => m.id === id));
const actor = (s, id) => s.members.find(m => m.id === id && !m.archived) || null;

/* ======================= Thành viên ======================= */
export function validateMember(d) {
  const name = clean(d.name, 30);
  if (name.length < 1) return fail("Bạn nhập tên giúp nhé.");
  if (!S.ROLES.includes(d.role)) return fail("Bạn chọn vai trong nhà nhé.");
  if (!S.PERMS[d.perm]) return fail("Bạn chọn quyền cho thành viên nhé.");
  let birthYear = d.birthYear ? Number(d.birthYear) : null;
  const y = new Date().getFullYear();
  if (birthYear && (birthYear < y - 110 || birthYear > y)) return fail("Năm sinh chưa hợp lệ.");
  return { ok: true, value: { name, role: d.role, perm: d.perm, avatar: S.AVATARS.includes(d.avatar) || S.ROLE_EMOJI[d.role] === d.avatar ? d.avatar : (S.ROLE_EMOJI[d.role] || "🙂"), birthYear: birthYear || null, bigText: !!d.bigText } };
}

export function addMember(d, byId) {
  const v = validateMember(d); if (!v.ok) return v;
  return S.mutate(s => {
    const by = actor(s, byId);
    if (!can(by, "member.manage")) return fail("Chỉ bố mẹ mới thêm được thành viên.");
    const now = Date.now();
    const m = { id: S.uid("m"), ...v.value, createdAt: now, updatedAt: now };
    s.members.push(m);
    log(s, byId, "member", `${nm(s, byId)} thêm ${S.displayName(m)} vào gia đình`);
    return { ok: true, member: m };
  });
}

export function updateMember(id, d, byId) {
  const v = validateMember(d); if (!v.ok) return v;
  return S.mutate(s => {
    const by = actor(s, byId), m = s.members.find(x => x.id === id);
    if (!m) return fail("Không tìm thấy thành viên.");
    const self = byId === id;
    if (!can(by, "member.manage") && !self) return fail("Chỉ bố mẹ mới sửa được thông tin người khác.");
    // Trẻ (hoặc người không phải quản trị) không được tự đổi quyền
    if (!isParent(by) && v.value.perm !== m.perm) return fail("Chỉ bố mẹ mới đổi được quyền.");
    if (m.perm === "parent" && v.value.perm !== "parent" && s.members.filter(x => !x.archived && x.perm === "parent").length < 2) {
      return fail("Gia đình cần ít nhất một người quản trị.");
    }
    Object.assign(m, v.value, { updatedAt: Date.now() });
    delete m.sample;
    log(s, byId, "member", `${nm(s, byId)} cập nhật thông tin ${S.displayName(m)}`);
    return { ok: true, member: m };
  });
}

// Gỡ thành viên = ẩn (archived) để giữ nguyên lịch sử điểm và kỷ niệm
export function archiveMember(id, byId) {
  return S.mutate(s => {
    const by = actor(s, byId), m = s.members.find(x => x.id === id);
    if (!can(by, "member.manage")) return fail("Chỉ bố mẹ mới gỡ được thành viên.");
    if (!m || m.archived) return fail("Không tìm thấy thành viên.");
    if (id === byId) return fail("Bạn không thể tự gỡ chính mình.");
    if (m.perm === "parent" && s.members.filter(x => !x.archived && x.perm === "parent").length < 2) return fail("Gia đình cần ít nhất một người quản trị.");
    m.archived = true; m.updatedAt = Date.now();
    s.assignments.forEach(a => { if (a.memberId === id && OPEN.has(a.status)) pushHistory(a, byId, "cancelled", "Thành viên đã rời gia đình"); });
    s.redemptions.forEach(r => { if (r.memberId === id && r.status === "requested") { r.status = "cancelled"; r.updatedAt = Date.now(); } });
    log(s, byId, "member", `${nm(s, byId)} gỡ ${S.displayName(m)} khỏi danh sách`);
    return { ok: true };
  });
}

/* ======================= Nhiệm vụ ======================= */
export function validateTask(d, s) {
  const title = clean(d.title, 80);
  if (title.length < 2) return fail("Tên nhiệm vụ cần ít nhất 2 ký tự.");
  const desc = cleanMulti(d.desc, 500);
  if (!CAT[d.category]) return fail("Bạn chọn chủ đề cho nhiệm vụ nhé.");
  if (!DIFFICULTY[d.difficulty]) return fail("Bạn chọn mức độ khó nhé.");
  const points = Number(d.points);
  if (!Number.isFinite(points) || points < POINTS_MIN || points > POINTS_MAX) return fail(`Điểm thưởng từ ${POINTS_MIN} đến ${POINTS_MAX}.`);
  let dueAt = d.dueAt ? Number(d.dueAt) : null;
  if (dueAt && !Number.isFinite(dueAt)) return fail("Thời hạn chưa hợp lệ.");
  const assignees = Array.isArray(d.assignees) ? [...new Set(d.assignees)] : [];
  const active = new Set(s.members.filter(m => !m.archived).map(m => m.id));
  if (!assignees.length) return fail("Bạn chọn người thực hiện nhé.");
  if (assignees.some(id => !active.has(id))) return fail("Có người thực hiện không còn trong gia đình.");
  return { ok: true, value: { title, desc, category: d.category, difficulty: d.difficulty, points: clampInt(points, POINTS_MIN, POINTS_MAX), dueAt: dueAt || null, assignees, photoId: d.photoId || null } };
}

export function createTask(d, byId) {
  return S.mutate(s => {
    const by = actor(s, byId);
    if (!can(by, "task.create")) return fail("Trẻ em chưa giao được nhiệm vụ có điểm. Con thử phần Đố vui nhé!");
    const v = validateTask(d, s); if (!v.ok) return v;
    // Khóa chống gửi lặp (bấm 2 lần, mạng chậm): cùng khóa → trả lại nhiệm vụ đã tạo
    if (d.submitKey) {
      const dup = s.tasks.find(t => t.submitKey === d.submitKey);
      if (dup) return { ok: true, task: dup, duplicate: true };
    }
    const now = Date.now();
    const assignees = v.value.assignees.filter(id => id !== byId);
    if (!assignees.length) return fail("Bạn không thể tự giao nhiệm vụ có điểm cho chính mình.");
    const task = { id: S.uid("t"), ...v.value, assignees: undefined, createdBy: byId, createdAt: now, updatedAt: now, submitKey: d.submitKey || null, whole: !!d.whole };
    delete task.assignees;
    s.tasks.push(task);
    const list = assignees.map(mid => {
      const a = { id: S.uid("as"), taskId: task.id, memberId: mid, status: "new", createdAt: now, updatedAt: now, history: [{ at: now, by: byId, from: null, to: "new" }] };
      s.assignments.push(a);
      notify(s, mid, `${nm(s, byId)} giao nhiệm vụ mới: ${task.title}`, { type: "assignment", id: a.id });
      return a;
    });
    log(s, byId, "task", `${nm(s, byId)} giao "${task.title}" cho ${d.whole ? "cả nhà" : assignees.map(id => nm(s, id)).join(", ")}`, { type: "task", id: task.id });
    return { ok: true, task, assignments: list };
  });
}

export function updateTask(taskId, d, byId) {
  return S.mutate(s => {
    const by = actor(s, byId), t = s.tasks.find(x => x.id === taskId);
    if (!t) return fail("Không tìm thấy nhiệm vụ.");
    if (!can(by, "task.edit", { task: t })) return fail("Bạn không có quyền sửa nhiệm vụ này.");
    const v = validateTask({ ...t, ...d, assignees: ["_skip"] }, { members: [...s.members, { id: "_skip" }] });
    if (!v.ok) return v;
    const anyDone = s.assignments.some(a => a.taskId === taskId && a.status === "done");
    if (anyDone && (v.value.points !== t.points || v.value.difficulty !== t.difficulty)) return fail("Nhiệm vụ đã có người hoàn thành, không đổi điểm được nữa.");
    Object.assign(t, { title: v.value.title, desc: v.value.desc, category: v.value.category, difficulty: v.value.difficulty, points: v.value.points, dueAt: v.value.dueAt, updatedAt: Date.now() });
    if (d.photoId !== undefined) t.photoId = d.photoId;
    log(s, byId, "task", `${nm(s, byId)} sửa nhiệm vụ "${t.title}"`, { type: "task", id: t.id });
    return { ok: true, task: t };
  });
}

export function cancelTask(taskId, byId) {
  return S.mutate(s => {
    const by = actor(s, byId), t = s.tasks.find(x => x.id === taskId);
    if (!t) return fail("Không tìm thấy nhiệm vụ.");
    if (!can(by, "task.cancel", { task: t })) return fail("Bạn không có quyền hủy nhiệm vụ này.");
    let n = 0;
    s.assignments.forEach(a => { if (a.taskId === taskId && OPEN.has(a.status)) { pushHistory(a, byId, "cancelled"); n++; } });
    t.cancelled = true; t.updatedAt = Date.now();
    log(s, byId, "task", `${nm(s, byId)} hủy nhiệm vụ "${t.title}"`, { type: "task", id: t.id });
    return { ok: true, cancelled: n };
  });
}

function pushHistory(a, by, to, note) {
  const now = Date.now();
  a.history = a.history || [];
  a.history.push({ at: now, by, from: a.status, to, note: note || "" });
  a.status = to; a.updatedAt = now;
}

// Chuyển trạng thái một lượt thực hiện. action: accept | start | submit | approve | reject | cancel
export function transition(assignmentId, action, byId, extra = {}) {
  return S.mutate(s => {
    const a = s.assignments.find(x => x.id === assignmentId);
    if (!a) return fail("Không tìm thấy nhiệm vụ.");
    const t = s.tasks.find(x => x.id === a.taskId);
    const by = actor(s, byId);
    if (!by) return fail("Bạn chọn mình là ai trước nhé.");
    const note = clean(extra.note, 200);
    const mine = a.memberId === byId;
    switch (action) {
      case "accept":
        if (!mine) return fail("Chỉ người được giao mới nhận được nhiệm vụ.");
        if (a.status !== "new") return fail("Nhiệm vụ này đã được nhận rồi.");
        pushHistory(a, byId, "accepted");
        log(s, byId, "task", `${nm(s, byId)} đã nhận "${t.title}"`, { type: "assignment", id: a.id });
        return { ok: true };
      case "start":
        if (!mine) return fail("Chỉ người được giao mới bắt đầu được.");
        if (!["new", "accepted"].includes(a.status)) return fail("Nhiệm vụ đang ở trạng thái khác.");
        pushHistory(a, byId, "doing");
        return { ok: true };
      case "submit": {
        if (!mine) return fail("Chỉ người được giao mới báo hoàn thành được.");
        if (!["new", "accepted", "doing"].includes(a.status)) return fail(a.status === "pending" ? "Đã báo rồi, đang chờ bố mẹ xác nhận." : "Nhiệm vụ đang ở trạng thái khác.");
        pushHistory(a, byId, "pending", note);
        a.submittedAt = Date.now();
        if (extra.proofPhotoId) a.proofPhotoId = extra.proofPhotoId;
        if (note) a.note = note;
        const reviewers = s.members.filter(m => isAdult(m) && m.id !== byId && (m.id === t.createdBy || isParent(m)));
        reviewers.forEach(m => notify(s, m.id, `${nm(s, byId)} báo xong "${t.title}", chờ bạn xác nhận`, { type: "assignment", id: a.id }));
        log(s, byId, "task", `${nm(s, byId)} báo hoàn thành "${t.title}"`, { type: "assignment", id: a.id });
        return { ok: true };
      }
      case "approve": {
        if (!can(by, "task.approve", { assignment: a })) return fail(mine ? "Bạn không thể tự xác nhận nhiệm vụ của chính mình." : "Chỉ người lớn mới xác nhận được.");
        if (a.status === "done") return fail("Nhiệm vụ này đã được xác nhận rồi.");
        if (a.status !== "pending") return fail("Nhiệm vụ chưa được báo hoàn thành.");
        pushHistory(a, byId, "done", note);
        a.doneAt = Date.now(); a.approvedBy = byId;
        const tx = addTx(s, { memberId: a.memberId, amount: t.points, type: "earn", idemKey: "task:" + a.id, refType: "assignment", refId: a.id, note: t.title, by: byId });
        notify(s, a.memberId, `🎉 ${nm(s, byId)} đã xác nhận "${t.title}". +${t.points} điểm!`, { type: "assignment", id: a.id });
        log(s, byId, "points", `${nm(s, a.memberId)} hoàn thành "${t.title}" và nhận ${t.points} điểm`, { type: "assignment", id: a.id });
        const newBadges = checkBadges(s, a.memberId);
        // Kỷ niệm tự động: lần đầu hoàn thành nhiệm vụ
        const doneCount = s.assignments.filter(x => x.memberId === a.memberId && x.status === "done").length;
        if (doneCount === 1) addAutoMemory(s, { memberId: a.memberId, title: `Ngày ${nm(s, a.memberId)} hoàn thành thử thách đầu tiên`, text: `Nhiệm vụ: ${t.title}`, category: "milestone", ref: { type: "assignment", id: a.id }, photoIds: a.proofPhotoId ? [a.proofPhotoId] : [] });
        return { ok: true, tx, newBadges, points: t.points };
      }
      case "reject":
        if (!can(by, "task.approve", { assignment: a })) return fail("Chỉ người lớn mới trả lại được.");
        if (a.status !== "pending") return fail("Nhiệm vụ không ở trạng thái chờ xác nhận.");
        pushHistory(a, byId, "doing", note || "Làm thêm chút nữa nhé");
        a.rejectNote = note || "Làm thêm chút nữa nhé";
        notify(s, a.memberId, `${nm(s, byId)} nhắn: "${a.rejectNote}" (${t.title})`, { type: "assignment", id: a.id });
        return { ok: true };
      case "cancel":
        if (!can(by, "task.cancel", { task: t })) return fail("Bạn không có quyền hủy.");
        if (!OPEN.has(a.status)) return fail("Không hủy được ở trạng thái này.");
        pushHistory(a, byId, "cancelled", note);
        return { ok: true };
      default: return fail("Thao tác không hợp lệ.");
    }
  });
}

export function effectiveStatus(a, t, now = Date.now()) {
  if (t && t.dueAt && ["new", "accepted", "doing"].includes(a.status) && now > t.dueAt) return "overdue";
  return a.status;
}

export function assignmentView(a, s = S.state) {
  const t = s.tasks.find(x => x.id === a.taskId);
  return t ? { a, t, status: effectiveStatus(a, t) } : null;
}

export function listAssignments({ memberId, status, s = S.state } = {}) {
  return s.assignments
    .map(a => assignmentView(a, s)).filter(Boolean)
    .filter(v => !memberId || v.a.memberId === memberId)
    .filter(v => !status || status === "all" || (status === "open" ? OPEN.has(v.a.status) : v.status === status))
    .sort((x, y) => rank(x) - rank(y) || (x.t.dueAt || 9e15) - (y.t.dueAt || 9e15) || y.a.updatedAt - x.a.updatedAt);
}
const ORDER = { pending: 0, overdue: 1, doing: 2, accepted: 3, new: 4, done: 5, cancelled: 6 };
const rank = v => ORDER[v.status] ?? 9;

/* ======================= Sổ điểm ======================= */
// Mỗi giao dịch có id duy nhất + idemKey. Cùng idemKey thì không ghi lần hai (chống cộng trùng khi tải lại/bấm lại).
function addTx(s, { memberId, amount, type, idemKey, refType, refId, note, by }) {
  if (idemKey) {
    const exist = s.ledger.find(x => x.idemKey === idemKey);
    if (exist) return exist;
  }
  const tx = { id: S.uid("tx"), memberId, amount: Math.round(amount), type, idemKey: idemKey || null, refType: refType || null, refId: refId || null, note: clean(note, 120), by, at: Date.now() };
  s.ledger.push(tx);
  return tx;
}

export function balance(memberId, s = S.state) {
  let earned = 0, spent = 0;
  s.ledger.forEach(t => {
    if (t.memberId !== memberId) return;
    if (t.amount > 0) earned += t.amount; else spent += -t.amount;
  });
  const reserved = s.redemptions.filter(r => r.memberId === memberId && r.status === "requested").reduce((n, r) => n + r.cost, 0);
  return { earned, spent, reserved, available: earned - spent - reserved, total: earned - spent };
}

export function familyPoints(s = S.state) {
  return s.ledger.reduce((n, t) => n + (t.amount > 0 ? t.amount : 0), 0);
}

// Thưởng thêm thủ công (chỉ cộng, không có nút trừ điểm trẻ)
export function bonus(memberId, amount, note, byId, submitKey) {
  return S.mutate(s => {
    const by = actor(s, byId);
    if (!can(by, "points.bonus")) return fail("Chỉ bố mẹ mới thưởng điểm được.");
    if (memberId === byId) return fail("Bạn không thể tự thưởng điểm cho mình.");
    const m = actor(s, memberId); if (!m) return fail("Không tìm thấy thành viên.");
    const n = Number(amount);
    if (!Number.isInteger(n) || n < 1 || n > 100) return fail("Điểm thưởng thêm từ 1 đến 100.");
    const reason = clean(note, 80);
    if (reason.length < 2) return fail("Bạn ghi lý do thưởng nhé.");
    const tx = addTx(s, { memberId, amount: n, type: "bonus", idemKey: submitKey ? "bonus:" + submitKey : null, refType: "bonus", note: reason, by: byId });
    notify(s, memberId, `🎁 ${nm(s, byId)} thưởng thêm ${n} điểm: ${reason}`);
    log(s, byId, "points", `${nm(s, byId)} thưởng ${nm(s, memberId)} ${n} điểm (${reason})`);
    checkBadges(s, memberId);
    return { ok: true, tx };
  });
}

export function levelOf(points) {
  let cur = LEVELS[0];
  LEVELS.forEach(l => { if (points >= l.min) cur = l; });
  const next = LEVELS.find(l => l.level === cur.level + 1) || null;
  const pct = next ? Math.min(100, Math.round(((points - cur.min) / (next.min - cur.min)) * 100)) : 100;
  return { ...cur, next, pct, toNext: next ? next.min - points : 0 };
}

/* ======================= Phần thưởng ======================= */
function validateReward(d) {
  const title = clean(d.title, 60);
  if (title.length < 2) return fail("Tên phần thưởng cần ít nhất 2 ký tự.");
  const cost = Number(d.cost);
  if (!Number.isInteger(cost) || cost < 1 || cost > 10000) return fail("Điểm cần đổi từ 1 đến 10.000.");
  return { ok: true, value: { title, cost, emoji: clean(d.emoji, 8) || "🎁" } };
}
export function saveReward(d, byId) {
  const v = validateReward(d); if (!v.ok) return v;
  return S.mutate(s => {
    if (!can(actor(s, byId), "reward.manage")) return fail("Chỉ bố mẹ mới sửa được phần thưởng.");
    const now = Date.now();
    if (d.id) {
      const r = s.rewards.find(x => x.id === d.id); if (!r) return fail("Không tìm thấy phần thưởng.");
      Object.assign(r, v.value, { updatedAt: now }); delete r.template;
      return { ok: true, reward: r };
    }
    const r = { id: S.uid("r"), ...v.value, active: true, createdBy: byId, createdAt: now, updatedAt: now };
    s.rewards.push(r);
    log(s, byId, "reward", `${nm(s, byId)} thêm phần thưởng "${r.title}" (${r.cost} điểm)`);
    return { ok: true, reward: r };
  });
}
export function setRewardActive(id, active, byId) {
  return S.mutate(s => {
    if (!can(actor(s, byId), "reward.manage")) return fail("Chỉ bố mẹ mới sửa được phần thưởng.");
    const r = s.rewards.find(x => x.id === id); if (!r) return fail("Không tìm thấy phần thưởng.");
    r.active = !!active; r.updatedAt = Date.now();
    return { ok: true };
  });
}

export function requestRedeem(rewardId, byId) {
  return S.mutate(s => {
    const by = actor(s, byId); if (!by) return fail("Bạn chọn mình là ai trước nhé.");
    const r = s.rewards.find(x => x.id === rewardId && x.active); if (!r) return fail("Phần thưởng này đang tạm ẩn.");
    const b = balance(byId, s);
    if (b.available < r.cost) return fail(`Bạn cần thêm ${r.cost - b.available} điểm nữa.`);
    const now = Date.now();
    const red = { id: S.uid("rd"), rewardId, memberId: byId, title: r.title, emoji: r.emoji, cost: r.cost, status: "requested", createdAt: now, updatedAt: now, history: [{ at: now, by: byId, to: "requested" }] };
    s.redemptions.push(red);
    s.members.filter(m => isParent(m) && m.id !== byId).forEach(m => notify(s, m.id, `${nm(s, byId)} muốn đổi "${r.title}" (${r.cost} điểm)`, { type: "redemption", id: red.id }));
    log(s, byId, "reward", `${nm(s, byId)} gửi yêu cầu đổi "${r.title}"`);
    return { ok: true, redemption: red };
  });
}

// action: approve | deliver | reject | cancel
export function reviewRedeem(id, action, byId, note) {
  return S.mutate(s => {
    const red = s.redemptions.find(x => x.id === id); if (!red) return fail("Không tìm thấy yêu cầu.");
    const by = actor(s, byId); if (!by) return fail("Bạn chọn mình là ai trước nhé.");
    const now = Date.now();
    const step = (to, n) => { red.history.push({ at: now, by: byId, from: red.status, to, note: clean(n, 120) }); red.status = to; red.updatedAt = now; };
    if (action === "cancel") {
      if (red.memberId !== byId) return fail("Chỉ người gửi mới rút được yêu cầu.");
      if (red.status !== "requested") return fail("Yêu cầu đã được xử lý.");
      step("cancelled"); return { ok: true };
    }
    if (!can(by, "redeem.review")) return fail("Chỉ bố mẹ mới duyệt được đổi thưởng.");
    if (red.memberId === byId) return fail("Bạn không thể tự duyệt yêu cầu của mình.");
    if (action === "approve") {
      if (red.status !== "requested") return fail("Yêu cầu đã được xử lý.");
      const b = balance(red.memberId, s);
      if (b.available + red.cost < red.cost) return fail("Không đủ điểm để đổi.");
      addTx(s, { memberId: red.memberId, amount: -red.cost, type: "spend", idemKey: "redeem:" + red.id, refType: "redemption", refId: red.id, note: red.title, by: byId });
      step("approved", note);
      notify(s, red.memberId, `✅ ${nm(s, byId)} đồng ý đổi "${red.title}"`, { type: "redemption", id: red.id });
      log(s, byId, "reward", `${nm(s, byId)} duyệt "${red.title}" cho ${nm(s, red.memberId)}`);
      return { ok: true };
    }
    if (action === "deliver") {
      if (red.status !== "approved") return fail("Cần duyệt trước khi trao.");
      step("delivered", note);
      notify(s, red.memberId, `🎁 Đã nhận "${red.title}"`, { type: "redemption", id: red.id });
      log(s, byId, "reward", `${nm(s, red.memberId)} đã nhận "${red.title}"`);
      return { ok: true };
    }
    if (action === "reject") {
      if (red.status !== "requested") return fail("Yêu cầu đã được xử lý.");
      step("rejected", note || "Để dịp khác nhé");
      notify(s, red.memberId, `${nm(s, byId)} nhắn về "${red.title}": ${note || "Để dịp khác nhé"}. Điểm vẫn giữ nguyên.`, { type: "redemption", id: red.id });
      return { ok: true };
    }
    return fail("Thao tác không hợp lệ.");
  });
}
export const REDEEM_STATUS = { requested: "Chờ duyệt", approved: "Đã duyệt", delivered: "Đã trao", rejected: "Để dịp khác", cancelled: "Đã rút" };

/* ======================= Huy hiệu & thống kê ======================= */
export function memberStats(memberId, s = S.state, now = Date.now()) {
  const mine = s.assignments.filter(a => a.memberId === memberId);
  const done = mine.filter(a => a.status === "done");
  const byCat = {};
  let hard = 0, onTime = 0;
  done.forEach(a => {
    const t = s.tasks.find(x => x.id === a.taskId); if (!t) return;
    byCat[t.category] = (byCat[t.category] || 0) + 1;
    if (t.difficulty === "hard") hard++;
    if (t.dueAt && (a.submittedAt || a.doneAt) <= t.dueAt) onTime++;
  });
  const quiz = s.challenges.filter(c => c.status === "done" && c.solvedBy === memberId).length;
  const assigned = mine.filter(a => a.status !== "cancelled").length;
  const b = balance(memberId, s);
  const day = 864e5;
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const weekly = Array.from({ length: 7 }, (_, i) => {
    const from = start.getTime() - (6 - i) * day, to = from + day;
    return { label: new Date(from).toLocaleDateString("vi-VN", { weekday: "short" }), count: done.filter(a => a.doneAt >= from && a.doneAt < to).length };
  });
  const monthly = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - (5 - i));
    const from = d.getTime(); const e = new Date(d); e.setMonth(e.getMonth() + 1);
    return { label: "T" + (d.getMonth() + 1), count: done.filter(a => a.doneAt >= from && a.doneAt < e.getTime()).length };
  });
  const thisWeek = done.filter(a => a.doneAt >= now - 7 * day).length;
  const lastWeek = done.filter(a => a.doneAt >= now - 14 * day && a.doneAt < now - 7 * day).length;
  return {
    assigned, done: done.length, rate: assigned ? Math.round((done.length / assigned) * 100) : 0,
    byCat, hard, onTime, quiz, earned: b.earned, balance: b,
    badges: s.achievements.filter(x => x.memberId === memberId).length,
    weekly, monthly, thisWeek, lastWeek,
  };
}

function checkBadges(s, memberId) {
  const st = memberStats(memberId, s);
  const have = new Set(s.achievements.filter(x => x.memberId === memberId).map(x => x.badgeId));
  const earned = [];
  BADGES.forEach(b => {
    if (have.has(b.id) || b.count(st) < b.need) return;
    const ach = { id: S.uid("ach"), memberId, badgeId: b.id, at: Date.now(), auto: true, seen: false };
    s.achievements.push(ach); earned.push(ach);
    notify(s, memberId, `🏅 Bạn nhận huy hiệu "${b.name}"!`, { type: "badge", id: ach.id });
    log(s, memberId, "badge", `${nm(s, memberId)} đạt huy hiệu "${b.name}"`);
    addAutoMemory(s, { memberId, title: `${nm(s, memberId)} đạt huy hiệu ${b.name}`, text: b.desc, category: "badge", ref: { type: "badge", id: ach.id } });
  });
  return earned;
}

export function awardBadge(memberId, badgeId, byId, note) {
  return S.mutate(s => {
    const by = actor(s, byId);
    if (!can(by, "badge.award")) return fail("Chỉ bố mẹ mới trao huy hiệu được.");
    if (!BADGE[badgeId]) return fail("Huy hiệu không hợp lệ.");
    if (!actor(s, memberId)) return fail("Không tìm thấy thành viên.");
    if (s.achievements.some(x => x.memberId === memberId && x.badgeId === badgeId)) return fail("Bạn ấy đã có huy hiệu này rồi.");
    const ach = { id: S.uid("ach"), memberId, badgeId, at: Date.now(), auto: false, by: byId, note: clean(note, 120), seen: false };
    s.achievements.push(ach);
    notify(s, memberId, `🏅 ${nm(s, byId)} trao bạn huy hiệu "${BADGE[badgeId].name}"!`, { type: "badge", id: ach.id });
    log(s, byId, "badge", `${nm(s, byId)} trao huy hiệu "${BADGE[badgeId].name}" cho ${nm(s, memberId)}`);
    addAutoMemory(s, { memberId, title: `${nm(s, memberId)} nhận huy hiệu ${BADGE[badgeId].name}`, text: ach.note || BADGE[badgeId].desc, category: "badge", ref: { type: "badge", id: ach.id } });
    return { ok: true };
  });
}

export function markBadgesSeen(memberId) {
  return S.mutate(s => { s.achievements.forEach(a => { if (a.memberId === memberId) a.seen = true; }); return { ok: true }; });
}

/* ======================= Kỷ niệm ======================= */
function addAutoMemory(s, { memberId, title, text, category, ref, photoIds }) {
  const now = Date.now();
  s.memories.push({ id: S.uid("mem"), title: clean(title, 100), text: clean(text, 300), category, date: now, memberIds: [memberId], photoIds: photoIds || [], createdBy: null, auto: true, ref, createdAt: now, updatedAt: now });
}

export function saveMemory(d, byId) {
  const title = clean(d.title, 100);
  if (title.length < 2) return fail("Bạn đặt tiêu đề cho kỷ niệm nhé.");
  const text = cleanMulti(d.text, 1000);
  if (!MEMCAT[d.category]) return fail("Bạn chọn loại kỷ niệm nhé.");
  const date = Number(d.date) || Date.now();
  return S.mutate(s => {
    const by = actor(s, byId); if (!by) return fail("Bạn chọn mình là ai trước nhé.");
    const ids = new Set(s.members.map(m => m.id));
    const memberIds = (d.memberIds || []).filter(id => ids.has(id));
    const now = Date.now();
    if (d.id) {
      const m = s.memories.find(x => x.id === d.id); if (!m) return fail("Không tìm thấy kỷ niệm.");
      if (!can(by, "memory.delete", { memory: m })) return fail("Bạn không sửa được kỷ niệm này.");
      Object.assign(m, { title, text, category: d.category, date, memberIds, photoIds: d.photoIds || m.photoIds, updatedAt: now });
      return { ok: true, memory: m };
    }
    if (d.submitKey) { const dup = s.memories.find(x => x.submitKey === d.submitKey); if (dup) return { ok: true, memory: dup }; }
    const m = { id: S.uid("mem"), title, text, category: d.category, date, memberIds, photoIds: (d.photoIds || []).slice(0, 6), createdBy: byId, createdAt: now, updatedAt: now, submitKey: d.submitKey || null };
    s.memories.push(m);
    log(s, byId, "memory", `${nm(s, byId)} thêm kỷ niệm "${title}"`);
    return { ok: true, memory: m };
  });
}

export function deleteMemory(id, byId) {
  let photos = [];
  const r = S.mutate(s => {
    const m = s.memories.find(x => x.id === id); if (!m) return fail("Không tìm thấy kỷ niệm.");
    if (!can(actor(s, byId), "memory.delete", { memory: m })) return fail("Chỉ bố mẹ hoặc người tạo mới xóa được.");
    photos = m.photoIds || [];
    s.memories = s.memories.filter(x => x.id !== id);
    return { ok: true };
  });
  return { ...r, photos };
}

// Dòng thời gian = kỷ niệm + câu đố V1 đã giải (không nhân bản dữ liệu)
export function timeline({ memberId, category, month, q } = {}, s = S.state) {
  const items = s.memories.map(m => ({ kind: "memory", id: m.id, date: m.date, title: m.title, text: m.text, category: m.category, memberIds: m.memberIds || [], photoIds: m.photoIds || [], raw: m }));
  s.challenges.filter(c => c.status === "done").forEach(c => items.push({
    kind: "quiz", id: c.id, date: c.solvedAt || c.createdAt, title: c.question, text: c.hiddenAnswer || c.answerText || "",
    category: "quiz", memberIds: [c.fromId, c.solvedBy].filter(Boolean), photoIds: c.answerPhotoId ? [c.answerPhotoId] : [], raw: c,
  }));
  const qq = (q || "").trim().toLowerCase();
  return items
    .filter(i => !memberId || i.memberIds.includes(memberId))
    .filter(i => !category || i.category === category)
    .filter(i => { if (!month) return true; const d = new Date(i.date); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` === month; })
    .filter(i => !qq || (i.title + " " + i.text).toLowerCase().includes(qq))
    .sort((a, b) => b.date - a.date);
}

/* ======================= Thông báo ======================= */
export function unreadFor(memberId, s = S.state) { return s.notifications.filter(n => n.toId === memberId && !n.read); }
export function markRead(memberId) {
  return S.mutate(s => { s.notifications.forEach(n => { if (n.toId === memberId) n.read = true; }); return { ok: true }; });
}

// Việc cần bạn làm ngay (tính từ dữ liệu, không phụ thuộc thông báo)
export function inbox(m, s = S.state) {
  if (!m) return { approvals: [], redeems: [], todo: [] };
  const approvals = isAdult(m) ? listAssignments({ status: "pending", s }).filter(v => v.a.memberId !== m.id && (isParent(m) || v.t.createdBy === m.id)) : [];
  const redeems = isParent(m) ? s.redemptions.filter(r => r.status === "requested" && r.memberId !== m.id) : [];
  const todo = listAssignments({ memberId: m.id, status: "open", s }).filter(v => v.a.status !== "pending");
  return { approvals, redeems, todo };
}
