// Kiểm thử Family 2.0. Chạy: node tests/mobile-check.mjs   (cần playwright: npm i -D playwright)
// Tự dựng server tĩnh, Chromium với micro giả. Ảnh chụp lưu ở tests/shots/.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import http from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SHOTS = process.env.SHOTS || join(ROOT, "tests", "shots");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json", ".json": "application/json" };
const server = http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const f = normalize(join(ROOT, p));
    if (!f.startsWith(ROOT)) throw new Error("bad");
    res.writeHead(200, { "Content-Type": TYPES[extname(f)] || "application/octet-stream" });
    res.end(await readFile(f));
  } catch { res.writeHead(404); res.end("not found"); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = `http://localhost:${server.address().port}/`;
await mkdir(SHOTS, { recursive: true });

const results = [];
const ok = (name, pass, detail = "") => { results.push({ name, pass }); console.log(`${pass ? "✅" : "❌"} ${name}${detail ? " — " + detail : ""}`); };
const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });

async function newCtx(vp = { width: 375, height: 812 }, init) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: true, isMobile: vp.width < 700, permissions: ["microphone"] });
  if (init) await ctx.addInitScript(init);
  return ctx;
}
async function newPage(ctx) {
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", e => errors.push(String(e)));
  page.on("requestfailed", r => errors.push("requestfailed " + r.url()));
  return { page, errors };
}
const wait = (p, ms = 350) => p.waitForTimeout(ms);
const gap = p => p.waitForTimeout(800); // app nuốt chạm 700ms sau đổi vai (chống chạm đúp)
const T = (page, fn, arg) => page.evaluate(fn, arg);
const nav = async (p, r) => { await p.evaluate(r => { const [n, q] = r.split("?"); window.__ttgd.go(n, Object.fromEntries(new URLSearchParams(q || ""))); }, r); await p.waitForTimeout(150); };
const state = page => T(page, () => window.__ttgd.S.state);

async function pick(page, id, pin) {
  await page.click("#btnWho"); await wait(page, 200);
  await page.click(`[data-pick="${id}"]`);
  if (pin) { await page.waitForSelector("#pinIn"); await page.fill("#pinIn", pin); await page.click("[data-pinform] button[type=submit]"); }
  await gap(page);
}

// Quét giao diện: chữ ≥ 12px, vùng chạm ≥ 44px, không cuộn ngang, thanh đáy không che nội dung cuối
async function audit(page, label) {
  const r = await page.evaluate(() => {
    const vis = el => { const s = getComputedStyle(el); const b = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && b.width > 0 && b.height > 0 && !el.closest("[hidden]"); };
    const small = [], shortBtn = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (!n.textContent.trim()) continue;
      const el = n.parentElement;
      if (!el || !vis(el) || el.closest("svg, .dot-count, noscript")) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 11.9) small.push(`${fs}px "${n.textContent.trim().slice(0, 24)}"`);
    }
    document.querySelectorAll("button, input:not([type=file]):not([type=checkbox]), select, textarea, summary").forEach(b => {
      if (!vis(b)) return;
      const bb = b.getBoundingClientRect();
      if (bb.height < 43.5 || (b.matches("button") && bb.width < 43.5)) shortBtn.push(`${Math.round(bb.width)}x${Math.round(bb.height)} "${(b.textContent || b.id || "").trim().slice(0, 24)}"`);
    });
    const tab = document.getElementById("tabbar");
    const view = document.getElementById("main");
    window.scrollTo(0, document.documentElement.scrollHeight);
    const lastEls = [...view.querySelectorAll(".view > *, #quizCompose > *, #quizAnswers > *")].filter(vis);
    const last = lastEls[lastEls.length - 1];
    const covered = last && !tab.hidden ? last.getBoundingClientRect().bottom > tab.getBoundingClientRect().top + 1 : false;
    window.scrollTo(0, 0);
    return { small: [...new Set(small)], shortBtn: [...new Set(shortBtn)], docOverflow: document.documentElement.scrollWidth - window.innerWidth, covered };
  });
  const pass = !r.small.length && !r.shortBtn.length && r.docOverflow <= 0 && !r.covered;
  ok(`[${label}] chữ ≥12px, chạm ≥44px, không cuộn ngang, thanh đáy không che`, pass,
    pass ? "" : `chữ nhỏ: ${r.small.slice(0, 3).join("; ")} | nút nhỏ: ${r.shortBtn.slice(0, 3).join("; ")} | tràn ${r.docOverflow}px | che: ${r.covered}`);
}

/* ============ 1. Chuyển đổi dữ liệu V1 → Family 2.0 (không mất gì) ============ */
const V1 = {
  version: 1, familyCode: "KMN-4679", meId: "m_ong", seenMicTip: true,
  settings: { geminiKey: "", ttsRate: 0.8 },
  members: [
    { id: "m_ong", name: "Tư", role: "Ông" }, { id: "m_me", name: "Hạnh", role: "Mẹ" }, { id: "m_chau", name: "Bin", role: "Cháu" },
  ],
  challenges: [
    { id: "c1", fromId: "m_ong", toId: "m_chau", question: "Ông đố cháu con gì càng to càng nhỏ?", hiddenAnswer: "Con cua.", transcript: "", audioId: null, createdAt: Date.now() - 864e5, status: "open" },
    { id: "c2", fromId: "m_me", toId: "all", question: "Mẹ đố cả nhà nói tiếp: Một cây làm chẳng nên non…", hiddenAnswer: "Ba cây chụm lại nên hòn núi cao.", transcript: "", audioId: null, createdAt: Date.now() - 2 * 864e5, status: "done", solvedBy: "m_chau", solvedAt: Date.now() - 864e5, answerText: "Ba cây chụm lại" },
  ],
};
{
  const raw = JSON.stringify(V1);
  const ctx = await newCtx({ width: 390, height: 844 });
  await ctx.addInitScript(r => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("ttgd:v1", r); sessionStorage.setItem("seeded", "1"); } }, raw);
  const { page, errors } = await newPage(ctx);
  await page.goto(BASE); await wait(page, 600);
  const s = await state(page);
  const bak = await T(page, () => localStorage.getItem("ttgd:v1:backup"));
  ok("[V1] giữ nguyên mã gia đình", s.familyCode === "KMN-4679");
  ok("[V1] giữ nguyên thành viên (id, tên, vai)", JSON.stringify(s.members.map(m => [m.id, m.name, m.role])) === JSON.stringify(V1.members.map(m => [m.id, m.name, m.role])));
  ok("[V1] giữ nguyên câu đố + trạng thái", s.challenges.length === 2 && s.challenges[0].question === V1.challenges[0].question && s.challenges[1].status === "done");
  ok("[V1] giữ key ttgd:v1 + version 1 (bản V1 vẫn đọc được), thêm schema 2", s.version === 1 && s.schema === 2);
  ok("[V1] tự sao lưu bản gốc nguyên văn vào ttgd:v1:backup", bak === raw);
  ok("[V1] phân quyền tự suy ra: Mẹ = quản trị, Cháu = trẻ em, Ông = người lớn", s.members.find(m => m.id === "m_me").perm === "parent" && s.members.find(m => m.id === "m_chau").perm === "child" && s.members.find(m => m.id === "m_ong").perm === "member");
  ok("[V1] Ông mặc định Chữ lớn", await T(page, () => document.documentElement.classList.contains("big")));
  ok("[V1] giữ cài đặt cũ (tốc độ đọc 0.8)", s.settings.ttsRate === 0.8);
  await nav(page, "memories"); await wait(page);
  ok("[V1] câu đố đã giải hiện trong Sổ Kỷ Niệm", /Một cây làm chẳng nên non/.test(await page.textContent("#view")));
  await page.reload(); await wait(page);
  const s2 = await state(page);
  ok("[V1] tải lại nhiều lần không đổi dữ liệu, bản sao lưu không bị ghi đè", s2.familyCode === "KMN-4679" && s2.members.length === 3 && (await T(page, () => localStorage.getItem("ttgd:v1:backup"))) === raw);
  await audit(page, "V1 chữ lớn 390 kỷ niệm");
  await page.screenshot({ path: join(SHOTS, "v1-migrated-big.png") });
  ok("[V1] 0 lỗi console", errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}

/* ============ 2. Luồng đầy đủ trên gia đình mới ============ */
const ctxA = await newCtx({ width: 375, height: 812 });
const { page, errors } = await newPage(ctxA);
await page.goto(BASE); await wait(page);
ok("[mới] lần đầu hiện màn chào", await page.isVisible("[data-w=create]"));
await audit(page, "375 màn chào");
await page.screenshot({ path: join(SHOTS, "01-chao.png") });
await page.click("[data-w=create]");
await page.fill("#wFam", "Gia đình nhà Bin");
await page.click("#fWelcome button[type=submit]");
ok("[mới] bỏ trống tên thì báo lỗi, không tạo", /nhập tên/.test(await page.textContent("#wErr")));
await page.fill("#wName", "Hạnh"); await page.selectOption("#wRole", "Mẹ");
await page.click("#fWelcome button[type=submit]"); await wait(page, 500);
let s = await state(page);
ok("[mới] tạo gia đình, người tạo là quản trị", s.members.length === 1 && s.members[0].perm === "parent" && s.family.name === "Gia đình nhà Bin");

// Thêm con
await nav(page, "family"); await wait(page);
await page.click("[data-act=mb-new]");
await page.fill("#mbN", "Bin"); await page.selectOption("#mbR", "Con"); await page.fill("#mbY", String(new Date().getFullYear() - 8));
ok("[gia đình] chọn vai Con tự gợi ý quyền Trẻ em", (await page.inputValue("#mbP")) === "child");
await page.click("[data-mb] button[type=submit]"); await wait(page);
s = await state(page);
const bin = s.members.find(m => m.name === "Bin");
ok("[gia đình] thêm thành viên trẻ em", !!bin && bin.perm === "child");
const hanh = s.members.find(m => m.name === "Hạnh");
await page.screenshot({ path: join(SHOTS, "02-giadinh.png"), fullPage: true });

// Đặt PIN
await nav(page, "admin"); await wait(page);
await page.click("[data-act=pin-set]");
await page.fill("#pinIn", "2468"); await page.click("[data-pinform] button[type=submit]");
await page.waitForSelector("#pinIn"); await page.fill("#pinIn", "2468"); await page.click("[data-pinform] button[type=submit]");
await wait(page, 500);
ok("[bảo mật] đặt PIN (lưu dạng băm, không lưu số thật)", !!(await state(page)).pinHash && !JSON.stringify(await state(page)).includes('"2468"'));

// Giao nhiệm vụ
await nav(page, "create"); await wait(page);
await audit(page, "375 ra đề");
await page.click("#fTask button[type=submit]");
ok("[ra đề] thiếu tên/người nhận thì báo lỗi", ((await page.textContent("#fErr")) || "").length > 5);
await page.fill("#fTitle", "Đọc sách 20 phút");
await page.fill("#fDesc", "Đọc rồi kể lại cho mẹ");
await page.click('[data-act=f-cat][data-v=reading]');
await page.click(`[data-act=f-as][data-v="${bin.id}"]`);
await page.click('[data-act=f-due][data-v=tomorrow]');
ok("[ra đề] mức Dễ mặc định 10 điểm", (await page.inputValue("#fPoints")) === "10");
await page.click("#fTask button[type=submit]");
await page.waitForSelector("[data-go]");
ok("[ra đề] có bước xem lại trước khi giao", /Xem lại trước khi giao/.test(await page.textContent("#sheetRoot")));
await page.screenshot({ path: join(SHOTS, "03-xemlai.png") });
await page.dblclick("[data-go]"); await wait(page, 600);
s = await state(page);
ok("[ra đề] bấm đúp chỉ tạo 1 nhiệm vụ", s.tasks.length === 1 && s.assignments.length === 1, `${s.tasks.length} nhiệm vụ`);
const aid = s.assignments[0].id;

// Trẻ em: không cần PIN khi chuyển xuống vai trẻ
await pick(page, bin.id);
ok("[vai trẻ] chuyển sang vai trẻ không cần PIN", (await T(page, () => window.__ttgd.S.state.meId)) === bin.id);
await nav(page, "home"); await wait(page);
await audit(page, "375 trang chủ trẻ");
await page.screenshot({ path: join(SHOTS, "04-trangchu-tre.png"), fullPage: true });
ok("[vai trẻ] không thấy mục Quản lý", !(await page.isVisible('.sc[data-nav="admin"]')));
await nav(page, "admin"); await wait(page);
ok("[vai trẻ] vào thẳng #/admin bị chặn", /Khu vực dành cho bố mẹ/.test(await page.textContent("#view")));
await nav(page, "create"); await wait(page);
ok("[vai trẻ] không có form giao nhiệm vụ có điểm (chỉ Đố vui)", !(await page.isVisible("#fTask")) && await page.isVisible("#btnMic"));
const childCreate = await T(page, h => window.__ttgd.D.createTask({ title: "Tự thưởng", category: "study", difficulty: "hard", points: 50, assignees: [h] }, window.__ttgd.S.state.meId), hanh.id);
ok("[vai trẻ] gọi thẳng hàm tạo nhiệm vụ cũng bị từ chối", childCreate.ok === false);
const childBonus = await T(page, id => window.__ttgd.D.bonus(id, 50, "tự thưởng", id), bin.id);
ok("[vai trẻ] không tự cộng điểm được", childBonus.ok === false);

await nav(page, "tasks"); await wait(page);
await audit(page, "375 nhiệm vụ trẻ");
await page.click(`[data-act=t-accept][data-id="${aid}"]`); await wait(page);
ok("[vòng đời] Mới → Đã nhận", (await state(page)).assignments[0].status === "accepted");
await page.click(`[data-act=t-start][data-id="${aid}"]`); await wait(page);
ok("[vòng đời] Đã nhận → Đang làm", (await state(page)).assignments[0].status === "doing");
await page.click(`[data-act=t-submit][data-id="${aid}"]`);
await page.fill("#subNote", "Con đọc xong Dế Mèn rồi ạ");
const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("[data-photo-add]")]);
await fc.setFiles(join(ROOT, "icons", "og.png"));
await page.waitForSelector("#proofBox img"); await wait(page, 400);
await page.click("[data-go]"); await wait(page, 500);
s = await state(page);
ok("[vòng đời] báo hoàn thành kèm ảnh minh chứng → Chờ xác nhận", s.assignments[0].status === "pending" && !!s.assignments[0].proofPhotoId);
ok("[phân quyền] trẻ không thấy nút Xác nhận nhiệm vụ của mình", !(await page.isVisible(`[data-act=t-approve][data-id="${aid}"]`)));
const selfApprove = await T(page, id => window.__ttgd.D.transition(id, "approve", window.__ttgd.S.state.meId), aid);
ok("[phân quyền] trẻ gọi thẳng hàm tự xác nhận → bị từ chối", selfApprove.ok === false && (await state(page)).ledger.length === 0);

// Lên vai bố mẹ cần PIN
await page.click("#btnWho"); await wait(page, 200);
await page.click(`[data-pick="${hanh.id}"]`);
await page.waitForSelector("#pinIn"); await page.fill("#pinIn", "1111"); await page.click("[data-pinform] button[type=submit]"); await wait(page, 500);
ok("[bảo mật] PIN sai: vẫn ở vai trẻ", (await T(page, () => window.__ttgd.S.state.meId)) === bin.id);
await pick(page, hanh.id, "2468");
ok("[bảo mật] PIN đúng: chuyển sang bố mẹ", (await T(page, () => window.__ttgd.S.state.meId)) === hanh.id);

await nav(page, "tasks"); await wait(page);
const imgOk = await page.evaluate(() => new Promise(r => setTimeout(() => { const i = document.querySelector(".proof[data-photo]"); r(!!i && i.naturalWidth > 0); }, 500)));
ok("[vòng đời] bố mẹ thấy ảnh minh chứng", imgOk);
await page.screenshot({ path: join(SHOTS, "05-cho-xac-nhan.png"), fullPage: true });
await page.dblclick(`[data-act=t-approve][data-id="${aid}"]`); await wait(page, 600);
s = await state(page);
ok("[điểm] xác nhận → Hoàn thành, +10 điểm, bấm đúp không cộng 2 lần", s.assignments[0].status === "done" && s.ledger.length === 1 && s.ledger[0].amount === 10);
const again = await T(page, id => window.__ttgd.D.transition(id, "approve", window.__ttgd.S.state.meId), aid);
ok("[điểm] gửi lại thao tác xác nhận → bị chặn", again.ok === false && (await state(page)).ledger.length === 1);
ok("[điểm] giao dịch có mã riêng + khóa chống trùng", /^tx_/.test(s.ledger[0].id) && s.ledger[0].idemKey === "task:" + aid);
ok("[kỷ niệm] tự lưu 'thử thách đầu tiên' kèm ảnh", s.memories.some(m => m.auto && m.category === "milestone" && m.photoIds.length === 1));
await page.reload(); await wait(page, 500);
s = await state(page);
const bal = await T(page, id => window.__ttgd.D.balance(id), bin.id);
ok("[điểm] tải lại trang: vẫn 1 giao dịch, số dư 10", s.ledger.length === 1 && bal.available === 10);

// Hai tab cùng xác nhận một nhiệm vụ → chỉ cộng 1 lần
await T(page, ([b, h]) => { const D = window.__ttgd.D; const r = D.createTask({ title: "Gấp quần áo", category: "chores", difficulty: "easy", points: 8, assignees: [b] }, h); D.transition(r.assignments[0].id, "submit", b); return r.assignments[0].id; }, [bin.id, hanh.id]);
const aid2 = (await state(page)).assignments[1].id;
const { page: page2 } = await newPage(ctxA);
await page2.goto(BASE + "#/tasks"); await wait(page2, 500);
await T(page2, id => window.__ttgd.D.transition(id, "approve", window.__ttgd.S.state.meId), aid2);
await T(page, id => window.__ttgd.D.transition(id, "approve", window.__ttgd.S.state.meId), aid2);
s = await state(page);
ok("[điểm] 2 tab cùng xác nhận 1 nhiệm vụ → chỉ 1 giao dịch", s.ledger.filter(t => t.refId === aid2).length === 1);
await page2.close();

// Làm lại (không trừ điểm)
const aid3 = await T(page, ([b, h]) => { const D = window.__ttgd.D; const r = D.createTask({ title: "Lau bàn học", category: "chores", difficulty: "medium", points: 15, assignees: [b] }, h); D.transition(r.assignments[0].id, "submit", b); return r.assignments[0].id; }, [bin.id, hanh.id]);
await nav(page, "tasks"); await wait(page);
await page.click(`[data-act=t-reject][data-id="${aid3}"]`); await page.click("[data-go]"); await wait(page);
s = await state(page);
ok("[vòng đời] Làm lại → về Đang làm, không trừ điểm", s.assignments.find(a => a.id === aid3).status === "doing" && (await T(page, id => window.__ttgd.D.balance(id), bin.id)).available === 18);
// Quá hạn + hủy
const aid4 = await T(page, ([b, h]) => { const D = window.__ttgd.D; const r = D.createTask({ title: "Tưới cây", category: "help", difficulty: "easy", points: 5, assignees: [b], dueAt: Date.now() - 3600e3 }, h); return r.assignments[0].id; }, [bin.id, hanh.id]);
await nav(page, "tasks"); await page.click('[data-act=tstatus][data-v=overdue]'); await wait(page);
ok("[vòng đời] trễ hạn hiện trạng thái Quá hạn + lọc được", /Tưới cây/.test(await page.textContent("#view")) && /Quá hạn/.test(await page.textContent("#view")));
await page.click("details.more summary"); await page.click(`[data-act=t-cancel]`); await page.click('[data-c="1"]'); await wait(page);
ok("[vòng đời] hủy nhiệm vụ (có xác nhận) → Đã hủy", (await state(page)).assignments.find(a => a.id === aid4).status === "cancelled");
await page.click('[data-act=tstatus][data-v=pending]'); await wait(page);
ok("[nhiệm vụ] không có mục → hiện Empty State có hướng dẫn", await page.isVisible(".empty"));

// Cửa hàng phần thưởng
await nav(page, "rewards"); await wait(page);
ok("[thưởng] có 5 phần thưởng mẫu theo đề bài", (await page.locator(".reward").count()) === 5);
await page.click("[data-act=rw-new]");
await page.fill("#rwT", "Ăn kem"); await page.fill("#rwC", "15");
await page.click("[data-rw] button[type=submit]"); await wait(page);
const kem = (await state(page)).rewards.find(r => r.title === "Ăn kem");
ok("[thưởng] bố mẹ tạo phần thưởng mới", !!kem && kem.cost === 15);
await audit(page, "375 phần thưởng bố mẹ");
await pick(page, bin.id);
await nav(page, "rewards"); await wait(page);
await page.click(`[data-act=rd-request][data-id="${kem.id}"]`); await page.click('[data-c="1"]'); await wait(page);
let b2 = await T(page, id => window.__ttgd.D.balance(id), bin.id);
ok("[thưởng] trẻ gửi yêu cầu → điểm được giữ chỗ (18 → còn 3 có thể đổi)", b2.available === 3 && b2.reserved === 15);
const again2 = await T(page, id => window.__ttgd.D.requestRedeem(id, window.__ttgd.S.state.meId), kem.id);
ok("[thưởng] không đủ điểm thì không gửi thêm được", again2.ok === false);
await page.screenshot({ path: join(SHOTS, "06-phanthuong-tre.png"), fullPage: true });
const selfReview = await T(page, () => { const r = window.__ttgd.S.state.redemptions[0]; return window.__ttgd.D.reviewRedeem(r.id, "approve", window.__ttgd.S.state.meId); });
ok("[thưởng] trẻ không tự duyệt được", selfReview.ok === false);
await pick(page, hanh.id, "2468");
await nav(page, "rewards"); await wait(page);
await page.click("[data-act=rd-approve]"); await wait(page, 500);
await page.click("[data-act=rd-deliver]"); await wait(page, 500);
s = await state(page); b2 = await T(page, id => window.__ttgd.D.balance(id), bin.id);
ok("[thưởng] duyệt → trừ 15 đúng 1 lần, trao → Đã trao, có lịch sử", s.redemptions[0].status === "delivered" && s.ledger.filter(t => t.type === "spend").length === 1 && b2.available === 3 && b2.spent === 15 && s.redemptions[0].history.length === 3);

// Huy hiệu + cấp độ
await T(page, ([b, h]) => { const D = window.__ttgd.D; for (let i = 0; i < 3; i++) { const r = D.createTask({ title: "Thử thách khó " + i, category: "sport", difficulty: "hard", points: 30, assignees: [b] }, h); D.transition(r.assignments[0].id, "submit", b); D.transition(r.assignments[0].id, "approve", h); } }, [bin.id, hanh.id]);
s = await state(page);
ok("[huy hiệu] 3 nhiệm vụ khó → 'Chiến binh vượt thử thách', đúng 1 lần", s.achievements.filter(a => a.memberId === bin.id && a.badgeId === "warrior").length === 1);
const lv = await T(page, id => window.__ttgd.D.levelOf(window.__ttgd.D.balance(id).earned), bin.id);
ok("[cấp độ] 108 điểm tích lũy → Cấp 2 'Chăm chỉ', có % tới cấp 3", lv.level === 2 && lv.name === "Chăm chỉ" && lv.pct > 0 && lv.pct < 100, JSON.stringify({ l: lv.level, pct: lv.pct }));
const bonus = await T(page, ([b]) => window.__ttgd.D.bonus(b, 5, "Tự giác dọn phòng", window.__ttgd.S.state.meId, "k1"), [bin.id]);
const bonusDup = await T(page, ([b]) => window.__ttgd.D.bonus(b, 5, "Tự giác dọn phòng", window.__ttgd.S.state.meId, "k1"), [bin.id]);
ok("[điểm] thưởng thêm có lý do, gửi lại cùng khóa không cộng trùng", bonus.ok && bonusDup.ok && (await state(page)).ledger.filter(t => t.type === "bonus").length === 1);
await nav(page, "stats"); await wait(page);
await audit(page, "375 thành tích");
ok("[thống kê] có biểu đồ tuần/tháng + 9 huy hiệu", (await page.locator(".bars").count()) === 2 && (await page.locator(".medal").count()) === 9);
await page.screenshot({ path: join(SHOTS, "07-thanhtich.png"), fullPage: true });
await pick(page, bin.id);
await nav(page, "home"); await wait(page, 700);
ok("[huy hiệu] trẻ mở app thấy màn chúc mừng huy hiệu mới (1 lần)", await page.isVisible(".celebrate"));
await page.screenshot({ path: join(SHOTS, "08-chucmung.png") });
await page.click(".celebrate button"); await page.reload(); await wait(page, 700);
ok("[huy hiệu] tải lại không chúc mừng lặp", !(await page.isVisible(".celebrate")));

// Sổ kỷ niệm
await nav(page, "memories"); await wait(page);
await page.click("[data-act=mem-new]");
await page.fill("#meT", "Cả nhà cùng đọc sách"); await page.fill("#meX", "Tối thứ Bảy, mỗi người một cuốn.");
await page.selectOption("#meC", "reading");
const [fc2] = await Promise.all([page.waitForEvent("filechooser"), page.click("[data-add-ph]")]);
await fc2.setFiles(join(ROOT, "icons", "icon-512.png"));
await page.waitForSelector("#memPh img"); await wait(page, 300);
await page.click("[data-mem] button[type=submit]"); await wait(page, 500);
ok("[kỷ niệm] thêm kỷ niệm có ảnh, hiện trên dòng thời gian", /Cả nhà cùng đọc sách/.test(await page.textContent("#view")));
await page.click('[data-act=mcat][data-v=reading]'); await wait(page);
ok("[kỷ niệm] lọc theo loại", (await page.locator(".mem").count()) === 1);
await page.fill("#mQ", "không có gì"); await wait(page, 600);
ok("[kỷ niệm] tìm không thấy → Empty State", await page.isVisible(".empty"));
await page.click("[data-act=mclear]"); await wait(page);
await audit(page, "375 kỷ niệm");
await page.screenshot({ path: join(SHOTS, "09-kyniem.png"), fullPage: true });

// Trợ lý AI
await pick(page, hanh.id, "2468");
await nav(page, "ai"); await wait(page);
await page.click('[data-act=ai-goal][data-v=learn]'); await page.click("[data-act=ai-go]"); await wait(page, 400);
const aiN = await page.locator("[data-act=ai-use]").count();
const aiTitles = await page.$$eval(".task h3", els => els.map(e => e.textContent));
ok("[AI] gợi ý theo tuổi 8 + mục tiêu học tập (thư viện, không gọi mạng)", aiN >= 2, aiTitles.join(" / "));
await page.click("[data-act=ai-use] >> nth=0"); await wait(page);
ok("[AI] 'Sửa & giao' đổ vào form để bố mẹ sửa trước khi giao", (await page.inputValue("#fTitle")) === aiTitles[0]);
await page.screenshot({ path: join(SHOTS, "10-ai-form.png"), fullPage: true });

// Đố vui bằng giọng (V1) vẫn chạy
await nav(page, "create?mode=quiz"); await wait(page);
await page.click("#btnMic"); await page.waitForSelector("#btnMic.recording", { timeout: 5000 });
ok("[đố vui V1] đang ghi: thanh đầu báo Đang ghi âm", !(await page.isHidden("#recBanner")));
await page.waitForTimeout(2000); await page.click("#btnMic");
await page.waitForSelector("#qEdit", { timeout: 20000 });
await page.fill("#transcript", "Mẹ đố con nhé, con gì càng to càng nhỏ? Đáp án là con cua nhé");
await page.click("#btnExtract");
await page.waitForFunction(() => /càng to càng nhỏ/i.test(document.getElementById("qEdit")?.value || ""));
ok("[đố vui V1] tách câu hỏi, giấu đáp án", !/cua/i.test(await page.inputValue("#qEdit")) && /Đáp án bí mật/.test(await page.textContent(".lockbox")));
await page.click(`[data-to="${bin.id}"]`); await page.click("#btnSend"); await page.waitForSelector("#sentCard");
await gap(page);
await audit(page, "375 đố vui");
await pick(page, bin.id);
await nav(page, "tasks?seg=quiz"); await wait(page);
await page.click("[data-answer-type]"); await page.fill("[data-anstext]", "Con cua ạ"); await page.click("[data-answer-send]");
await page.waitForSelector(".qtask.solved"); await gap(page);
ok("[đố vui V1] trả lời → mở khóa đáp án", /con cua/i.test(await page.textContent(".qtask.solved .reveal")));
await nav(page, "memories"); await wait(page);
ok("[đố vui V1] cặp hỏi–đáp vào Sổ Kỷ Niệm", /càng to càng nhỏ/.test(await page.textContent("#view")));

// Sao lưu: xuất ra JSON hợp lệ
await pick(page, hanh.id, "2468");
await nav(page, "admin"); await wait(page);
const [dl] = await Promise.all([page.waitForEvent("download"), page.click("[data-act=backup]")]);
const bk = JSON.parse(await readFile(await dl.path(), "utf8"));
ok("[sao lưu] tải bản sao lưu gồm dữ liệu + ảnh", bk.state.members.length === 2 && Object.keys(bk.media).length >= 2);
ok("[toàn luồng] 0 lỗi console", errors.length === 0, errors.slice(0, 3).join(" | "));

/* ============ 3. Responsive: 5 cỡ màn hình × mọi màn hình (gia đình mẫu) ============ */
const sizes = [{ width: 360, height: 780 }, { width: 375, height: 812 }, { width: 390, height: 844 }, { width: 430, height: 932 }, { width: 768, height: 1024 }];
for (const vp of sizes) {
  const ctx = await newCtx(vp);
  const { page: p, errors: errs } = await newPage(ctx);
  await p.goto(BASE); await wait(p);
  await p.click("[data-w=demo]"); await wait(p, 300);
  await p.click('[data-pick="m_me"]'); await gap(p);
  for (const r of ["home", "tasks", "create", "rewards", "memories", "family", "stats", "admin", "ai"]) {
    await p.goto(BASE + "#/" + r); await wait(p, 250);
    await audit(p, `${vp.width} bố mẹ ${r}`);
    if (vp.width === 360 || vp.width === 768) await p.screenshot({ path: join(SHOTS, `${vp.width}-me-${r}.png`), fullPage: true });
  }
  await pick(p, "m_chau");
  for (const r of ["home", "tasks", "rewards", "stats"]) {
    await p.goto(BASE + "#/" + r); await wait(p, 250);
    await audit(p, `${vp.width} trẻ ${r}`);
    if (vp.width === 360) await p.screenshot({ path: join(SHOTS, `${vp.width}-tre-${r}.png`), fullPage: true });
  }
  ok(`[${vp.width}] 0 lỗi console`, errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

/* ============ 4. Zalo WebView: hướng dẫn mở trình duyệt vẫn còn ============ */
{
  const ua = "Mozilla/5.0 (Linux; Android 13; SM-A536E Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Zalo android/12100";
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, userAgent: ua, isMobile: true, hasTouch: true });
  const { page: p, errors: errs } = await newPage(ctx);
  await p.goto(BASE); await wait(p); await p.click("[data-w=demo]"); await wait(p, 300); await p.click('[data-pick="m_ong"]'); await gap(p);
  await nav(p, "create?mode=quiz"); await wait(p);
  ok("[Zalo] hiện hướng dẫn mở Chrome + hình minh họa", (await p.locator(".wv-guide svg").count()) === 1 && (await p.locator("#btnChrome").count()) === 1);
  ok("[Zalo] 0 lỗi console", errs.length === 0, errs.join(" | "));
  await ctx.close();
}

await browser.close();
server.close();
const fail = results.filter(r => !r.pass);
console.log(`\n${results.length - fail.length}/${results.length} mục đạt.`);
process.exit(fail.length ? 1 : 0);
