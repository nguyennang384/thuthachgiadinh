// Kho dữ liệu: localStorage (bọc try/catch). Audio/ảnh nằm ở IndexedDB (media.js).
//
// TƯƠNG THÍCH V1 (bắt buộc):
// - Giữ nguyên key "ttgd:v1" và "ttgd:draft", giữ `version: 1` → bản V1 vẫn đọc được nếu phải quay lại.
// - Family 2.0 chỉ THÊM trường (schema: 2, tasks, ledger, …). V1 giữ nguyên các trường lạ khi lưu.
// - Lần đầu chuyển đổi: chép nguyên văn dữ liệu cũ sang "ttgd:v1:backup" (không bao giờ ghi đè bản sao này).
//
// GIỚI HẠN: localStorage KHÔNG phải cơ chế bảo mật hay phân quyền. Mọi kiểm tra quyền ở đây chỉ chống
// thao tác nhầm trên cùng một máy. Phân quyền thật + đồng bộ nhiều máy cần backend (xem backend/README.md).

const KEY = "ttgd:v1";
const DRAFT_KEY = "ttgd:draft";
const BACKUP_KEY = "ttgd:v1:backup";
export const SCHEMA = 2;

// Vai vế (quan hệ trong nhà). Giữ 6 vai V1, thêm "Khác".
export const ROLES = ["Bố", "Mẹ", "Con", "Cháu", "Ông", "Bà", "Khác"];
export const ROLE_EMOJI = { "Ông": "👴", "Bà": "👵", "Bố": "👨", "Mẹ": "👩", "Con": "🧒", "Cháu": "👧", "Khác": "🙂" };
// Thế hệ: số càng nhỏ càng lớn tuổi (dùng cho cách xưng hô của Đố vui V1)
export const ROLE_GEN = { "Ông": 0, "Bà": 0, "Bố": 1, "Mẹ": 1, "Khác": 1, "Con": 2, "Cháu": 2 };
// Quyền: parent = quản trị (Bố/Mẹ), child = trẻ em, member = người lớn khác (Ông/Bà/…)
export const PERMS = { parent: "Bố mẹ (quản trị)", member: "Người lớn khác", child: "Trẻ em" };
export const AVATARS = ["🧒", "👧", "👦", "👶", "🧑", "👩", "👨", "👵", "👴", "🐱", "🐶", "🦊", "🐼", "🐯", "🦁", "🐸", "🐵", "🦄", "🐰", "🐻", "🐨", "🐧", "🐢", "🦖"];
export const ALL = "all";

export function uid(prefix = "id") {
  const rnd = (globalThis.crypto && crypto.getRandomValues)
    ? Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(36).padStart(2, "0")).join("").slice(0, 8)
    : Math.random().toString(36).slice(2, 10);
  return prefix + "_" + Date.now().toString(36) + rnd;
}

function safeGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function safeSet(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }
function safeDel(k) { try { localStorage.removeItem(k); } catch { /* bỏ qua */ } }

// Mã gia đình dễ đọc qua điện thoại: bỏ chữ/số dễ nhầm (O/0, I/1, B/8, S/5, G/6, Z/2)
const LETTERS = "ACDEFHKMNPRTUVXY";
const DIGITS = "34679";
export function genFamilyCode() {
  const pick = (set, n) => Array.from({ length: n }, () => set[Math.floor(Math.random() * set.length)]).join("");
  return pick(LETTERS, 3) + "-" + pick(DIGITS, 4);
}
export function normalizeFamilyCode(raw) {
  const s = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
  if (s.length > 3 && /^[A-Z]{3}/.test(s)) return s.slice(0, 3) + "-" + s.slice(3);
  return s;
}

export const DEFAULT_REWARDS = [
  { title: "Chọn món ăn yêu thích", cost: 50, emoji: "🍜" },
  { title: "Chọn phim cả nhà xem", cost: 100, emoji: "🎬" },
  { title: "Chọn trò chơi cùng bố mẹ", cost: 150, emoji: "🎲" },
  { title: "Đi chơi cuối tuần", cost: 200, emoji: "🏞️" },
  { title: "Một món quà đặc biệt", cost: 500, emoji: "🎁" },
];

function defaultPerm(role) { return role === "Bố" || role === "Mẹ" ? "parent" : ROLE_GEN[role] === 2 ? "child" : "member"; }

function emptyCollections(s) {
  for (const k of ["tasks", "assignments", "ledger", "rewards", "redemptions", "achievements", "memories", "activity", "notifications"]) {
    if (!Array.isArray(s[k])) s[k] = [];
  }
}

// Chuyển dữ liệu V1 → Family 2.0. Chỉ THÊM, không xóa/đổi tên trường cũ. Chạy lại nhiều lần vẫn an toàn.
export function migrate(s, now = Date.now()) {
  s.version = 1; // giữ để bản V1 vẫn nhận dữ liệu
  if (!Array.isArray(s.members)) s.members = [];
  if (!Array.isArray(s.challenges)) s.challenges = [];
  s.settings = { geminiKey: "", ttsRate: 0.9, aiMode: "local", aiEndpoint: "", aiConsent: false, ...(s.settings || {}) };
  if (!s.familyCode) s.familyCode = genFamilyCode();
  emptyCollections(s);
  const fresh = !s.schema || s.schema < SCHEMA;

  s.members.forEach(m => {
    if (!ROLES.includes(m.role)) m.role = "Khác";
    if (!m.perm || !PERMS[m.perm]) m.perm = defaultPerm(m.role);
    if (!m.avatar) m.avatar = ROLE_EMOJI[m.role] || "🙂";
    if (typeof m.bigText !== "boolean") m.bigText = ROLE_GEN[m.role] === 0; // Ông/Bà: mặc định chữ lớn
    if (!m.createdAt) m.createdAt = now;
    if (!m.updatedAt) m.updatedAt = m.createdAt;
  });
  // Mỗi gia đình phải có ít nhất 1 người quản trị
  const active = s.members.filter(m => !m.archived);
  if (active.length && !active.some(m => m.perm === "parent")) {
    const promote = active.find(m => m.perm === "member") || active[0];
    promote.perm = "parent";
  }
  if (!s.family || typeof s.family !== "object") {
    s.family = { id: uid("f"), name: "Gia đình mình", motto: "Mỗi ngày cùng nhau tốt hơn một chút.", createdAt: now, updatedAt: now };
  }
  if (fresh && !s.rewards.length) {
    s.rewards = DEFAULT_REWARDS.map(r => ({ id: uid("r"), ...r, active: true, template: true, createdBy: null, createdAt: now, updatedAt: now }));
  }
  // Phòng thủ: bỏ giao dịch điểm trùng khóa chống trùng (nếu có)
  const seen = new Set();
  s.ledger = s.ledger.filter(t => { if (!t || !t.idemKey) return true; if (seen.has(t.idemKey)) return false; seen.add(t.idemKey); return true; });
  if (s.activity.length > 400) s.activity = s.activity.slice(-400);
  if (s.notifications.length > 300) s.notifications = s.notifications.slice(-300);
  if (fresh) { s.migratedFromV1 = s.migratedFromV1 || (s.challenges.length || s.members.length ? now : null); }
  s.schema = SCHEMA;
  return s;
}

function parseRaw(raw) {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    if (s && s.version === 1 && Array.isArray(s.members) && Array.isArray(s.challenges)) return s;
  } catch { /* hỏng */ }
  return null;
}

function load() {
  const raw = safeGet(KEY);
  const s = parseRaw(raw);
  if (s) {
    if (!s.schema || s.schema < SCHEMA) {
      if (!safeGet(BACKUP_KEY)) safeSet(BACKUP_KEY, raw); // bản sao nguyên văn dữ liệu V1
    }
    const m = migrate(s);
    safeSet(KEY, JSON.stringify(m));
    return m;
  }
  if (raw && !s) {
    // Dữ liệu hỏng: KHÔNG ghi đè. Giữ bản gốc để cứu, mở app ở trạng thái trống.
    if (!safeGet(KEY + ":corrupt")) safeSet(KEY + ":corrupt", raw);
  }
  return blankState();
}

function blankState() {
  const s = migrate({ version: 1, familyCode: genFamilyCode(), meId: null, members: [], challenges: [], settings: {}, seenMicTip: false });
  s.onboarding = true; // chưa có gia đình: hiện màn chào
  return s;
}

export let state = load();

export function hasStoredData() { return !!safeGet(KEY); }

export function save() {
  if (state.onboarding) return true; // chưa tạo gia đình thì chưa ghi gì
  state.savedAt = Date.now();
  return safeSet(KEY, JSON.stringify(state));
}

// Ghi có kiểm soát: đọc lại bản mới nhất trên đĩa (tab khác có thể vừa ghi), áp thay đổi, lưu.
// Dùng cho mọi thao tác ảnh hưởng điểm thưởng để không cộng trùng giữa 2 tab.
export function mutate(fn) {
  const latest = parseRaw(safeGet(KEY));
  if (latest && !state.onboarding) state = migrate(latest);
  const result = fn(state);
  if (result && result.ok === false) return result;
  const okSave = save();
  if (!okSave) return { ok: false, error: "Máy hết chỗ lưu. Hãy sao lưu và xóa bớt ảnh cũ." };
  return result === undefined ? { ok: true } : result;
}

export function reloadFromDisk() {
  const latest = parseRaw(safeGet(KEY));
  if (latest) { state = migrate(latest); return true; }
  return false;
}

export function setState(s) { state = s; }

// Tạo gia đình mới (màn chào)
export function createFamily({ familyName, name, role, perm, code }) {
  const now = Date.now();
  const s = migrate({ version: 1, familyCode: code || genFamilyCode(), meId: null, members: [], challenges: [], settings: {}, seenMicTip: false }, now);
  s.family.name = familyName || "Gia đình mình";
  const m = { id: uid("m"), name, role, perm: perm || defaultPerm(role), avatar: ROLE_EMOJI[role] || "🙂", bigText: ROLE_GEN[role] === 0, createdAt: now, updatedAt: now };
  if (m.perm === "child") m.perm = "parent"; // người tạo gia đình luôn là quản trị
  s.members.push(m);
  s.meId = m.id;
  s.activity.push({ id: uid("act"), at: now, by: m.id, kind: "family", text: `${m.role} ${m.name} tạo gia đình "${s.family.name}"` });
  state = s;
  save();
  return s;
}

// Gia đình mẫu để chơi thử (giữ đúng mẫu V1, thêm vài nhiệm vụ mẫu). Mọi bản ghi mẫu có `sample: true`.
export function createDemoFamily() {
  const now = Date.now();
  const H = 3600 * 1000, D = 24 * H;
  const s = migrate({
    version: 1, familyCode: genFamilyCode(), meId: null, seenMicTip: false, settings: {},
    members: [
      { id: "m_ong", name: "Hùng", role: "Ông", sample: true },
      { id: "m_ba", name: "Hoa", role: "Bà", sample: true },
      { id: "m_me", name: "Lan", role: "Mẹ", sample: true },
      { id: "m_bo", name: "Minh", role: "Bố", sample: true },
      { id: "m_chau", name: "Mai", role: "Cháu", sample: true, birthYear: new Date().getFullYear() - 8, avatar: "👧" },
      { id: "m_con", name: "Bin", role: "Con", sample: true, birthYear: new Date().getFullYear() - 11, avatar: "🦖" },
    ],
    challenges: [{
      id: "c_seed", fromId: "m_ba", toId: ALL,
      question: "Bà đố cả nhà nói tiếp câu: Công cha như núi Thái Sơn…",
      hiddenAnswer: "Nghĩa mẹ như nước trong nguồn chảy ra.",
      transcript: "", audioId: null, createdAt: now - 2 * H, status: "open",
    }],
  }, now);
  s.family.name = "Gia đình nhà Mai";
  const mk = (id, title, desc, category, difficulty, points, assignee, status, dueIn, by = "m_me") => {
    const createdAt = now - 2 * D;
    s.tasks.push({ id, title, desc, category, difficulty, points, dueAt: dueIn == null ? null : now + dueIn, createdBy: by, createdAt, updatedAt: createdAt, photoId: null, sample: true });
    s.assignments.push({ id: id + "_a", taskId: id, memberId: assignee, status, createdAt, updatedAt: createdAt, history: [{ at: createdAt, by, from: null, to: "new" }], sample: true });
  };
  mk("t_s1", "Đọc sách 20 phút", "Đọc một truyện con thích rồi kể lại cho mẹ nghe.", "reading", "easy", 10, "m_chau", "new", D);
  mk("t_s2", "Tự chuẩn bị cặp sách", "Xếp sách vở theo thời khóa biểu ngày mai.", "life", "easy", 10, "m_chau", "doing", 6 * H);
  mk("t_s3", "Giúp mẹ dọn bàn ăn", "Dọn bát đũa và lau bàn sau bữa tối.", "help", "medium", 15, "m_con", "pending", null);
  mk("t_s4", "Nhảy dây 100 cái", "Chia thành 4 lượt, nghỉ giữa mỗi lượt.", "sport", "medium", 20, "m_con", "new", 2 * D, "m_bo");
  s.activity.push({ id: uid("act"), at: now - D, by: "m_me", kind: "demo", text: "Gia đình mẫu đã sẵn sàng để chơi thử" });
  s.demo = true;
  state = s;
  save();
  return s;
}

export function resetAll() {
  safeDel(KEY); safeDel(DRAFT_KEY);
  state = blankState();
  return state;
}

// Xóa riêng dữ liệu mẫu, giữ dữ liệu thật
export function removeSampleData() {
  return mutate(s => {
    const sampleMembers = new Set(s.members.filter(m => m.sample).map(m => m.id));
    const realMembers = s.members.filter(m => !m.sample);
    if (!realMembers.length) return { ok: false, error: "Gia đình chưa có thành viên thật. Hãy thêm ít nhất một người trước." };
    s.members = realMembers;
    s.tasks = s.tasks.filter(t => !t.sample && !sampleMembers.has(t.createdBy));
    const taskIds = new Set(s.tasks.map(t => t.id));
    s.assignments = s.assignments.filter(a => taskIds.has(a.taskId) && !sampleMembers.has(a.memberId));
    s.challenges = s.challenges.filter(c => c.id !== "c_seed" && !sampleMembers.has(c.fromId));
    s.ledger = s.ledger.filter(t => !sampleMembers.has(t.memberId));
    s.redemptions = s.redemptions.filter(r => !sampleMembers.has(r.memberId));
    s.achievements = s.achievements.filter(a => !sampleMembers.has(a.memberId));
    s.notifications = s.notifications.filter(n => !sampleMembers.has(n.toId));
    if (sampleMembers.has(s.meId)) s.meId = realMembers[0].id;
    if (!s.members.some(m => m.perm === "parent")) s.members[0].perm = "parent";
    s.demo = false;
    return { ok: true };
  });
}

export function me() { return state.members.find(m => m.id === state.meId && !m.archived) || null; }
export function member(id) { return state.members.find(m => m.id === id) || null; }
export function activeMembers() { return state.members.filter(m => !m.archived); }

export function displayName(m) {
  if (!m) return "Cả nhà";
  const n = (m.name || "").trim();
  if (!n) return m.role;
  if (m.role === "Khác") return n;
  return n.toLowerCase().startsWith(m.role.toLowerCase()) ? n : `${m.role} ${n}`;
}

// ===== Đố vui V1 =====
export function openTasksFor(id) {
  if (!id) return [];
  return state.challenges
    .filter(c => c.status === "open" && c.fromId !== id && (c.toId === id || c.toId === ALL))
    .sort((a, b) => b.createdAt - a.createdAt);
}
export function memories() {
  return state.challenges.filter(c => c.status === "done").sort((a, b) => (b.solvedAt || 0) - (a.solvedAt || 0));
}

export function saveDraft(d) { safeSet(DRAFT_KEY, JSON.stringify({ ...d, at: Date.now() })); }
export function loadDraft() {
  try {
    const d = JSON.parse(safeGet(DRAFT_KEY) || "null");
    if (d && Date.now() - d.at < 3 * 24 * 3600 * 1000) return d; // nháp sống 3 ngày
  } catch { /* bỏ qua */ }
  return null;
}
export function clearDraft() { safeDel(DRAFT_KEY); }

// ===== Sao lưu / khôi phục =====
export function backupInfo() {
  const raw = safeGet(BACKUP_KEY);
  return raw ? { size: raw.length } : null;
}
export function rawBackupV1() { return safeGet(BACKUP_KEY); }

export function validateImport(obj) {
  const s = obj && obj.state ? obj.state : obj;
  if (!s || s.version !== 1 || !Array.isArray(s.members) || !Array.isArray(s.challenges)) return null;
  if (s.members.some(m => !m || typeof m.id !== "string" || typeof m.name !== "string")) return null;
  return s;
}
export function importState(s) {
  const cur = safeGet(KEY);
  if (cur) safeSet(KEY + ":before-restore", cur); // giữ bản hiện tại phòng khi khôi phục nhầm
  state = migrate(JSON.parse(JSON.stringify(s)));
  delete state.onboarding;
  return save();
}
