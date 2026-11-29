// Nhận diện môi trường chạy (tái dùng logic Giai đoạn 1: ngay3-mic-test.html)
const UA = navigator.userAgent || "";
const isZalo = /Zalo/i.test(UA);
const isFB = /FBAN|FBAV|FB_IAB|FBIOS|Instagram|Messenger/i.test(UA);
const os = /Android/i.test(UA) ? "android"
  : (/iPhone|iPad|iPod/i.test(UA) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) ? "ios"
  : "other";

export const ENV = {
  os,
  isZalo,
  isFB,
  isWebView: isZalo || isFB || /; wv\)/.test(UA),
  appName: isZalo ? "Zalo" : isFB ? "Facebook" : "ứng dụng này",
  standalone: (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true,
  secure: window.isSecureContext === true,
  hasGUM: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
  hasRecorder: typeof window.MediaRecorder !== "undefined",
  SR: window.SpeechRecognition || window.webkitSpeechRecognition || null,
  hasTTS: "speechSynthesis" in window,
  reducedMotion: !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches),
};

// Android: thử thoát sang Chrome. Zalo hay chặn intent:// -> trả về false sau 2.5s để hiện hướng dẫn tay.
export function tryOpenInChrome() {
  return new Promise(resolve => {
    const u = new URL(location.href);
    const intent = `intent://${u.host}${u.pathname}${u.search}${u.hash}#Intent;scheme=https;package=com.android.chrome;` +
      `S.browser_fallback_url=${encodeURIComponent(location.href)};end`;
    const before = Date.now();
    try { location.href = intent; } catch { resolve(false); return; }
    setTimeout(() => {
      resolve(!(document.visibilityState === "visible" && Date.now() - before < 4000));
    }, 2500);
  });
}
