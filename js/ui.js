// Tiện ích giao diện dùng chung: toast, bottom sheet, hộp xác nhận, nhập PIN, chúc mừng, định dạng thời gian.
import { ENV } from "./env.js";

export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let toastTimer = 0;
export function toast(msg, kind = "", ms = 2800) {
  const t = $("toast");
  t.textContent = msg; t.className = "toast" + (kind ? " " + kind : ""); t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

export function timeAgo(ts) {
  const d = Math.max(0, Date.now() - ts), m = Math.round(d / 60000);
  if (m < 1) return "vừa xong";
  if (m < 60) return `${m} phút trước`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} giờ trước`;
  const dd = Math.round(h / 24);
  if (dd < 7) return `${dd} ngày trước`;
  return new Date(ts).toLocaleDateString("vi-VN");
}
export const fmtDate = ts => new Date(ts).toLocaleDateString("vi-VN", { day: "numeric", month: "numeric", year: "numeric" });
export const fmtDateTime = ts => new Date(ts).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "numeric" });
export function dueText(dueAt) {
  if (!dueAt) return "";
  const diff = dueAt - Date.now(), h = Math.round(Math.abs(diff) / 36e5);
  if (diff < 0) return h < 24 ? `quá hạn ${Math.max(1, h)} giờ` : `quá hạn ${Math.round(h / 24)} ngày`;
  if (h < 1) return "hạn trong 1 giờ";
  if (h < 24) return `còn ${h} giờ`;
  return `hạn ${fmtDate(dueAt)}`;
}
// <input type=datetime-local> ⇄ timestamp (giờ địa phương)
export function toLocalInput(ts) {
  if (!ts) return "";
  const d = new Date(ts); const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export function fromLocalInput(v) { if (!v) return null; const t = new Date(v).getTime(); return Number.isFinite(t) ? t : null; }
export function toDateInput(ts) { const d = new Date(ts || Date.now()); const p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }

/* ---------- Bottom sheet ---------- */
let sheetClose = null;
export function openSheet(title, html, { onClick, onInput, onClose, wide } = {}) {
  closeSheet(true);
  const root = $("sheetRoot");
  root.innerHTML = `<div class="sheet-back" data-sheet-back><div class="sheet${wide ? " wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="grab" aria-hidden="true"></div>
    <div class="sh"><h2>${esc(title)}</h2><button class="iconbtn" type="button" data-sheet-x aria-label="Đóng">✕</button></div>
    <div class="sheet-body">${html}</div></div></div>`;
  const back = root.firstElementChild;
  const body = back.querySelector(".sheet-body");
  back.addEventListener("click", e => {
    if (e.target === back || e.target.closest("[data-sheet-x]")) { closeSheet(); return; }
    if (onClick) onClick(e, body);
  });
  if (onInput) back.addEventListener("input", e => onInput(e, body));
  const prevFocus = document.activeElement;
  sheetClose = () => { onClose && onClose(); try { prevFocus && prevFocus.focus({ preventScroll: true }); } catch { /* bỏ qua */ } };
  document.body.style.overflow = "hidden";
  const first = body.querySelector("input, select, textarea, button");
  setTimeout(() => { (first || back.querySelector("[data-sheet-x]")).focus({ preventScroll: true }); }, 30);
  return body;
}
export function closeSheet(silent) {
  const root = $("sheetRoot");
  if (!root.firstElementChild) return;
  root.innerHTML = "";
  document.body.style.overflow = "";
  const f = sheetClose; sheetClose = null;
  if (!silent && f) f();
}
export const sheetOpen = () => !!$("sheetRoot").firstElementChild;
document.addEventListener("keydown", e => { if (e.key === "Escape" && sheetOpen()) closeSheet(); });

export function confirmBox(text, { ok = "Đồng ý", cancel = "Thôi", danger = false, title = "Xác nhận" } = {}) {
  return new Promise(resolve => {
    let done = false;
    const fin = v => { if (done) return; done = true; closeSheet(true); resolve(v); };
    openSheet(title, `<p class="muted" style="margin-bottom:14px">${esc(text)}</p>
      <div class="btns"><button class="btn secondary" type="button" data-c="0">${esc(cancel)}</button>
      <button class="btn ${danger ? "danger solid" : "primary"}" type="button" data-c="1">${esc(ok)}</button></div>`, {
      onClick: e => { const b = e.target.closest("[data-c]"); if (b) fin(b.dataset.c === "1"); },
      onClose: () => { if (!done) { done = true; resolve(false); } },
    });
  });
}

export function askPin(title, hint) {
  return new Promise(resolve => {
    let done = false;
    const body = openSheet(title, `<form class="stack" data-pinform>
      <p class="muted">${esc(hint || "Nhập mã PIN 4 số của bố mẹ.")}</p>
      <input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" class="pin" id="pinIn" aria-label="Mã PIN">
      <p class="err" id="pinErr" aria-live="polite"></p>
      <button class="btn primary block" type="submit">Mở khóa</button></form>`, {
      onClose: () => { if (!done) { done = true; resolve(null); } },
    });
    body.querySelector("[data-pinform]").addEventListener("submit", e => {
      e.preventDefault();
      const v = body.querySelector("#pinIn").value.trim();
      if (!/^\d{4,6}$/.test(v)) { body.querySelector("#pinErr").textContent = "PIN gồm 4–6 chữ số."; return; }
      done = true; closeSheet(true); resolve(v);
    });
  });
}

/* ---------- Chúc mừng nhẹ nhàng (1 lần, tự tắt, tôn trọng giảm chuyển động) ---------- */
export function celebrate(emoji, title, text) {
  const wrap = document.createElement("div");
  wrap.className = "celebrate";
  wrap.innerHTML = `<div class="box" role="alertdialog" aria-label="${esc(title)}"><div class="big" aria-hidden="true">${emoji}</div><h2>${esc(title)}</h2>${text ? `<p class="muted">${esc(text)}</p>` : ""}<button class="btn primary" type="button">Tuyệt quá!</button></div>`;
  const close = () => wrap.remove();
  wrap.addEventListener("click", e => { if (e.target === wrap || e.target.closest("button")) close(); });
  document.body.appendChild(wrap);
  setTimeout(() => wrap.querySelector("button")?.focus({ preventScroll: true }), 30);
  if (!ENV.reducedMotion) {
    const box = document.createElement("div");
    box.className = "confetti";
    const colors = ["#4E7A47", "#E3B343", "#6B7535", "#A9452F", "#9CC08F"];
    for (let i = 0; i < 22; i++) {
      const p = document.createElement("i");
      p.style.left = Math.random() * 100 + "%"; p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 0.35) + "s";
      box.appendChild(p);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 1900);
  }
  setTimeout(close, 6000);
}

// Chặn gửi lặp: cùng một nút chỉ chạy 1 lần cho đến khi xong
const busy = new WeakSet();
export async function once(btn, fn) {
  if (btn && busy.has(btn)) return;
  if (btn) { busy.add(btn); btn.disabled = true; }
  try { return await fn(); } finally { if (btn) { busy.delete(btn); btn.disabled = false; } }
}

// Băm PIN (SHA-256 + muối). Đây chỉ là khóa chống trẻ nghịch trên cùng máy, KHÔNG phải bảo mật thật.
export async function hashPin(pin, salt) {
  const data = new TextEncoder().encode(salt + ":" + pin);
  if (globalThis.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, "0")).join("");
  }
  let h = 2166136261; data.forEach(b => { h ^= b; h = Math.imul(h, 16777619); });
  return "fnv" + (h >>> 0).toString(16);
}
