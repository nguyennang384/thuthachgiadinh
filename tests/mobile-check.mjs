// Kiểm thử giao diện di động + vòng lặp 2 chiều. Chạy: node tests/mobile-check.mjs
// Tự dựng server tĩnh, dùng Chromium của Playwright với micro giả.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // dùng bản cài toàn cục hoặc npm i -D playwright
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
    const data = await readFile(f);
    res.writeHead(200, { "Content-Type": TYPES[extname(f)] || "application/octet-stream" });
    res.end(data);
  } catch { res.writeHead(404); res.end("not found"); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = `http://localhost:${server.address().port}/`;
await mkdir(SHOTS, { recursive: true });

const results = [];
const ok = (name, pass, detail = "") => { results.push({ name, pass, detail }); console.log(`${pass ? "✅" : "❌"} ${name}${detail ? " — " + detail : ""}`); };

const browser = await chromium.launch({
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
});

async function newPage(vp, { ua, init } = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: true, isMobile: true, userAgent: ua, permissions: ["microphone"] });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", e => errors.push(String(e)));
  page.on("requestfailed", r => errors.push("requestfailed " + r.url()));
  return { ctx, page, errors };
}

// Quét giao diện: chữ < 20px, nút < 64px, nút sát nhau < 16px, cuộn ngang
async function audit(page, label) {
  const r = await page.evaluate(() => {
    const vis = el => { const s = getComputedStyle(el); const b = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && b.width > 0 && b.height > 0 && !el.closest("[hidden]"); };
    const activePage = [...document.querySelectorAll(".page")].find(p => { const b = p.getBoundingClientRect(); return Math.abs(b.left) < 5; });
    const scopes = [activePage, document.querySelector(".bottomnav"), document.querySelector(".topbar")].filter(Boolean);
    const small = [], shortBtn = [], close = [];
    scopes.forEach(sc => {
      const walker = document.createTreeWalker(sc, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        if (!n.textContent.trim()) continue;
        const el = n.parentElement;
        if (!el || !vis(el) || el.closest("svg")) continue;
        const fs = parseFloat(getComputedStyle(el).fontSize);
        if (fs < 20) small.push(`${fs}px "${n.textContent.trim().slice(0, 30)}"`);
      }
    });
    // Chỉ xét phần đang thấy trên màn hình (phần cuộn khuất dưới thanh đáy bị cắt, không bấm nhầm được)
    const clip = activePage ? activePage.getBoundingClientRect() : null;
    const inView = el => { if (!clip || !activePage.contains(el)) return true; const b = el.getBoundingClientRect(); return b.top >= clip.top - 1 && b.bottom <= clip.bottom + 1; };
    const btns = scopes.flatMap(sc => [...sc.querySelectorAll("button, input:not([type=file]), textarea, summary")]).filter(vis).filter(inView);
    btns.forEach(b => { const h = b.getBoundingClientRect().height; if (h < 63.5) shortBtn.push(`${Math.round(h)}px "${(b.textContent || b.id || b.placeholder || "").trim().slice(0, 30)}"`); });
    const clickable = btns.filter(b => b.matches("button, summary") && !b.closest(".lockbox"));
    for (let i = 0; i < clickable.length; i++) for (let j = i + 1; j < clickable.length; j++) {
      const a = clickable[i].getBoundingClientRect(), b = clickable[j].getBoundingClientRect();
      if (clickable[i].contains(clickable[j]) || clickable[j].contains(clickable[i])) continue;
      const dx = Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right));
      const dy = Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom));
      const overlapX = dx === 0, overlapY = dy === 0;
      const gap = overlapX && overlapY ? 0 : overlapX ? dy : overlapY ? dx : Math.hypot(dx, dy);
      if (gap < 15.5) close.push(`${Math.round(gap)}px "${clickable[i].textContent.trim().slice(0, 18)}" ↔ "${clickable[j].textContent.trim().slice(0, 18)}"`);
    }
    const hOverflow = activePage ? activePage.scrollWidth - activePage.clientWidth : 0;
    return { small: [...new Set(small)], shortBtn: [...new Set(shortBtn)], close: [...new Set(close)], hOverflow, docOverflow: document.documentElement.scrollWidth - window.innerWidth };
  });
  ok(`[${label}] chữ ≥ 20px`, r.small.length === 0, r.small.slice(0, 5).join("; "));
  ok(`[${label}] nút/ô ≥ 64px`, r.shortBtn.length === 0, r.shortBtn.slice(0, 5).join("; "));
  ok(`[${label}] khoảng cách nút ≥ 16px`, r.close.length === 0, r.close.slice(0, 5).join("; "));
  ok(`[${label}] không cuộn ngang`, r.hOverflow <= 0 && r.docOverflow <= 0, `trang ${r.hOverflow}px, tài liệu ${r.docOverflow}px`);
}

const activeIdx = page => page.evaluate(() => Number(document.querySelector(".navbtn[aria-current=page]")?.dataset.go ?? -1));
const badge = page => page.evaluate(() => { const b = document.getElementById("badge"); return b.hidden ? 0 : Number(b.textContent); });
const settle = page => page.waitForTimeout(700);
// App nuốt cú chạm trong 700ms sau thao tác lớn (chống chạm đúp của người tay run) -> test cũng phải chờ như người thật
const tapGap = page => page.waitForTimeout(800);

for (const vp of [{ width: 360, height: 800 }, { width: 390, height: 844 }]) {
  const tag = `${vp.width}x${vp.height}`;
  const { ctx, page, errors } = await newPage(vp);
  await page.goto(BASE);
  await settle(page);

  // 1. Smart landing lần đầu -> Trang 1
  ok(`[${tag}] lần đầu mở Trang 1 (Gia đình)`, (await activeIdx(page)) === 0);
  await audit(page, `${tag} trang 1`);
  await page.screenshot({ path: join(SHOTS, `${tag}-1-giadinh.png`) });

  // 2. Đổi vai Ông
  await page.click("[data-switch=elder]");
  await tapGap(page);
  await page.click(".navbtn[data-go='1']");
  await settle(page);
  ok(`[${tag}] nút đáy chuyển sang Trang 2`, (await activeIdx(page)) === 1);
  await audit(page, `${tag} trang 2`);
  await page.screenshot({ path: join(SHOTS, `${tag}-2-rade.png`) });

  // 3. Ghi âm bằng micro giả
  await page.click("#btnMic");
  await page.waitForSelector("#btnMic.recording", { timeout: 5000 });
  const locked = await page.evaluate(() => document.getElementById("pager").classList.contains("locked") && !document.getElementById("recBanner").hidden);
  ok(`[${tag}] đang ghi: khóa vuốt + thanh đầu báo "Đang ghi âm"`, locked);
  await page.waitForTimeout(2200);
  await page.screenshot({ path: join(SHOTS, `${tag}-3-dangghi.png`) });
  await page.click("#btnMic");
  await page.waitForSelector("#qEdit", { timeout: 25000 });
  ok(`[${tag}] ghi xong có câu thử thách (giọng được giữ)`, (await page.inputValue("#qEdit")).length > 0);

  // 4. Gõ lời có lỡ nói đáp án -> đúc rút nội bộ
  await page.fill("#transcript", "Ờ ông đố cháu nhé, con gì càng to càng nhỏ? Đáp án là con cua nhé");
  await page.click("#btnExtract");
  await page.waitForFunction(() => /con gì càng to càng nhỏ/i.test(document.getElementById("qEdit")?.value || ""));
  const q = await page.inputValue("#qEdit");
  const lockTxt = await page.textContent(".lockbox");
  ok(`[${tag}] tách câu hỏi ≤ 20 chữ`, q.split(/\s+/).length <= 20 && !/cua/i.test(q), q);
  ok(`[${tag}] đáp án bị giấu (thẻ khóa)`, /Đáp án bí mật/.test(lockTxt));
  await page.click("[data-to=m_chau]");
  await audit(page, `${tag} trang 2 kết quả`);
  await page.screenshot({ path: join(SHOTS, `${tag}-4-ketqua.png`), fullPage: false });
  await page.click("#btnSend");
  await page.waitForSelector("#sentCard");
  await tapGap(page);
  ok(`[${tag}] gửi xong có xác nhận`, /Đã gửi tới Cháu Mai/.test(await page.textContent("#sentCard")));

  // 5. Đổi vai Cháu -> badge
  await page.click("[data-become=m_chau]");
  await page.waitForTimeout(1200);
  ok(`[${tag}] đổi vai Cháu: badge = 2`, (await badge(page)) === 2);
  ok(`[${tag}] tự sang Trang 3`, (await activeIdx(page)) === 2);
  await audit(page, `${tag} trang 3`);
  await page.screenshot({ path: join(SHOTS, `${tag}-5-nhiemvu.png`) });

  // 6. Cháu trả lời bằng giọng
  const card = `[data-card]:has-text("càng to càng nhỏ")`;
  await page.click(`${card} [data-answer-voice]`);
  await page.waitForSelector(`${card} [data-stoprec]:not([disabled])`, { timeout: 5000 });
  await page.waitForTimeout(2000);
  await page.click(`${card} [data-stoprec]`);
  await page.waitForSelector(".task.solved", { timeout: 8000 });
  await tapGap(page);
  const rev = await page.textContent(".task.solved .reveal");
  ok(`[${tag}] trả lời giọng -> mở khóa đáp án`, /con cua/i.test(rev), rev.trim().slice(0, 60));
  ok(`[${tag}] badge giảm còn 1`, (await badge(page)) === 1);
  await page.screenshot({ path: join(SHOTS, `${tag}-6-mokhoa.png`) });

  // 7. Thẻ mẫu của Bà: trả lời bằng ảnh
  const seed = `[data-card=c_seed]`;
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.click(`${seed} [data-answer-photo]`)]);
  await chooser.setFiles(join(ROOT, "icons", "og.png"));
  await page.waitForSelector(`[data-card=c_seed].solved`, { timeout: 8000 });
  await tapGap(page);
  ok(`[${tag}] trả lời bằng ảnh -> mở khóa`, /Nghĩa mẹ/.test(await page.textContent(`[data-card=c_seed] .reveal`)));
  ok(`[${tag}] hết nhiệm vụ: badge ẩn`, (await badge(page)) === 0);

  // 8. Sổ Kỷ Niệm
  await page.click("#tabBook");
  await page.waitForTimeout(500);
  const bookCount = await page.locator("#p3Body article").count();
  const imgOk = await page.evaluate(() => new Promise(res => setTimeout(() => {
    const im = document.querySelector("#p3Body img.answer-photo"); res(!!im && im.naturalWidth > 0);
  }, 600)));
  ok(`[${tag}] Sổ Kỷ Niệm có 2 trang, ảnh hiện`, bookCount === 2 && imgOk, `${bookCount} thẻ, ảnh ${imgOk}`);
  await audit(page, `${tag} sổ kỷ niệm`);
  await page.screenshot({ path: join(SHOTS, `${tag}-7-sokyniem.png`) });

  // 9. Rò rỉ object URL: phát nhiều lần
  const playBtns = page.locator("#p3Body [data-play]");
  const nPlay = await playBtns.count();
  for (let i = 0; i < 6; i++) { await playBtns.nth(i % nPlay).click(); await page.waitForTimeout(150); }
  await page.evaluate(() => document.querySelector("#tabTasks").click());
  await page.evaluate(() => document.querySelector("#tabBook").click());
  await page.waitForTimeout(600);
  const urls = await page.evaluate(() => window.__ttgdUrlCount());
  ok(`[${tag}] object URL không rò (≤ 2 sau 6 lần phát + vẽ lại)`, urls <= 2, `${urls} URL đang mở`);

  // 10. Vuốt ngang đồng bộ thanh đáy
  await page.evaluate(() => { const p = document.getElementById("pager"); p.scrollTo({ left: 0, behavior: "auto" }); });
  await page.waitForTimeout(600);
  ok(`[${tag}] vuốt sang Trang 1 -> nút đáy đồng bộ`, (await activeIdx(page)) === 0);

  // 11. Tải lại: dữ liệu còn, Smart Landing -> Trang 2 (không còn nhiệm vụ)
  await page.reload();
  await settle(page);
  ok(`[${tag}] mở lại: còn dữ liệu, vào thẳng Trang 2`, (await activeIdx(page)) === 1 && /Cháu Mai/.test(await page.textContent("#whoText")));

  // 12. Ông đăng nhập lại: còn audio trong IDB
  await page.click(".navbtn[data-go='2']");
  await page.click("#tabBook");
  await page.waitForTimeout(400);
  const played = await page.evaluate(async () => {
    const b = document.querySelector("#p3Body [data-play]"); b.click();
    await new Promise(r => setTimeout(r, 500));
    return b.textContent.includes("Dừng");
  });
  ok(`[${tag}] sau khi tải lại vẫn phát được giọng`, played);

  ok(`[${tag}] 0 lỗi console`, errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}

// 13. Mic bị từ chối: không lộ lỗi kỹ thuật
{
  const { ctx, page, errors } = await newPage({ width: 360, height: 800 }, {
    init: () => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Permission denied", "NotAllowedError")); },
  });
  await page.goto(BASE); await settle(page);
  await page.click("[data-switch=elder]"); await tapGap(page); await page.click(".navbtn[data-go='1']"); await settle(page);
  await page.click("#btnMic"); await page.waitForTimeout(600);
  const t = await page.textContent("#page1");
  ok("[mic từ chối] hiện lối gõ/gợi ý, không chữ kỹ thuật", !(await page.isHidden("#micFallback")) && !/NotAllowed|Permission|error|lỗi/i.test(t));
  await page.click("#btnSuggest");
  ok("[mic từ chối] Gợi ý câu hỏi vẫn ra đề được", (await page.inputValue("#qEdit")).length > 5, await page.inputValue("#qEdit"));
  await page.screenshot({ path: join(SHOTS, "360-mic-tuchoi.png") });
  await page.dblclick("#btnSend");
  await page.waitForTimeout(900);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem("ttgd:v1")));
  ok("[chạm đúp] bấm đúp ẤN THỬ THÁCH chỉ tạo 1 đề, không đổi vai nhầm",
    st.challenges.length === 2 && st.meId === "m_ong", `${st.challenges.length} đề, đang là ${st.meId}`);
  ok("[mic từ chối] 0 lỗi console", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// 14. Mic treo (đang chờ người bấm Cho phép): 1.5s hiện lối khác, KHÔNG hủy
{
  const { ctx, page, errors } = await newPage({ width: 360, height: 800 }, {
    init: () => { navigator.mediaDevices.getUserMedia = () => new Promise(() => {}); },
  });
  await page.goto(BASE); await settle(page);
  await page.click("[data-switch=elder]"); await tapGap(page); await page.click(".navbtn[data-go='1']"); await settle(page);
  await page.click("#btnMic");
  await page.waitForTimeout(1000);
  const early = await page.isHidden("#micFallback");
  await page.waitForTimeout(900);
  const shown = !(await page.isHidden("#micFallback"));
  ok("[mic treo] trước 1.5s chưa hiện, sau 1.5s hiện hướng dẫn Cho phép", early && shown, await page.textContent("#micFallback"));
  ok("[mic treo] 0 lỗi console", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// 15. Mở trong Zalo: có hình hướng dẫn mở trình duyệt
{
  const ua = "Mozilla/5.0 (Linux; Android 13; SM-A536E Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Zalo android/12100";
  const { ctx, page, errors } = await newPage({ width: 360, height: 800 }, { ua });
  await page.goto(BASE); await settle(page);
  await page.click("[data-switch=young]"); await tapGap(page); await page.click(".navbtn[data-go='1']"); await settle(page);
  ok("[Zalo] hiện hướng dẫn 1 chạm mở Chrome + hình minh họa", (await page.locator(".wv-guide svg").count()) === 1 && (await page.locator("#btnChrome").count()) === 1);
  await audit(page, "Zalo trang 2");
  await page.screenshot({ path: join(SHOTS, "360-zalo.png") });
  ok("[Zalo] 0 lỗi console", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

await browser.close();
server.close();
const fail = results.filter(r => !r.pass);
console.log(`\n${results.length - fail.length}/${results.length} mục đạt.`);
process.exit(fail.length ? 1 : 0);
