// Trạng thái app lưu trong localStorage (bọc try/catch). Audio/ảnh nằm ở IndexedDB (media.js).
const KEY = "ttgd:v1";
const DRAFT_KEY = "ttgd:draft";

export const ROLES = ["Ông", "Bà", "Bố", "Mẹ", "Con", "Cháu"];
export const ROLE_EMOJI = { "Ông": "👴", "Bà": "👵", "Bố": "👨", "Mẹ": "👩", "Con": "🧑", "Cháu": "🧒" };
// Thế hệ: số càng nhỏ càng lớn tuổi
export const ROLE_GEN = { "Ông": 0, "Bà": 0, "Bố": 1, "Mẹ": 1, "Con": 2, "Cháu": 2 };
export const ALL = "all";

export function uid(prefix = "id") {
  return prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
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

function sampleState() {
  const now = Date.now();
  const members = [
    { id: "m_ong", name: "Hùng", role: "Ông", sample: true },
    { id: "m_ba", name: "Hoa", role: "Bà", sample: true },
    { id: "m_me", name: "Lan", role: "Mẹ", sample: true },
    { id: "m_chau", name: "Mai", role: "Cháu", sample: true },
  ];
  const challenges = [{
    id: "c_seed",
    fromId: "m_ba",
    toId: ALL,
    question: "Bà đố cả nhà nói tiếp câu: Công cha như núi Thái Sơn…",
    hiddenAnswer: "Nghĩa mẹ như nước trong nguồn chảy ra.",
    transcript: "",
    audioId: null,
    createdAt: now - 2 * 3600 * 1000,
    status: "open",
  }];
  return {
    version: 1,
    familyCode: genFamilyCode(),
    meId: null,
    members,
    challenges,
    settings: { geminiKey: "", ttsRate: 0.9 },
    seenMicTip: false,
  };
}

export let state = load();

function load() {
  const raw = safeGet(KEY);
  if (raw) {
    try {
      const s = JSON.parse(raw);
      if (s && s.version === 1 && Array.isArray(s.members) && Array.isArray(s.challenges)) {
        s.settings = { geminiKey: "", ttsRate: 0.9, ...(s.settings || {}) };
        return s;
      }
    } catch { /* dữ liệu hỏng: dựng lại mẫu */ }
  }
  return sampleState();
}

export function save() { safeSet(KEY, JSON.stringify(state)); }

export function resetAll() {
  safeDel(KEY); safeDel(DRAFT_KEY);
  state = sampleState();
  save();
  return state;
}

export function me() { return state.members.find(m => m.id === state.meId) || null; }
export function member(id) { return state.members.find(m => m.id === id) || null; }

export function displayName(m) {
  if (!m) return "Cả nhà";
  const n = (m.name || "").trim();
  if (!n) return m.role;
  return n.toLowerCase().startsWith(m.role.toLowerCase()) ? n : `${m.role} ${n}`;
}

// Thử thách đang chờ người hiện tại giải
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
