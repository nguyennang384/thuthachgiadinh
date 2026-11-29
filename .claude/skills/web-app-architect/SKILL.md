---
name: web-app-architect
description: Chuẩn kiến trúc web app/PWA hiện đại (React + Vite + TypeScript + Tailwind hoặc Next.js App Router), tích hợp AI API có streaming + fallback Mock Data, Web Speech API tiếng Việt. Dùng khi dựng mới, mở rộng hoặc review một web app/PWA.
---

# Web App Architect

Áp dụng mỗi khi tạo hoặc sửa một web app trong dự án. Mục tiêu: chạy được ngay, offline được, không vỡ khi thiếu API key, code dễ đọc.

> **Chuẩn di động đi kèm:** vòng đời trang, nút Quay lại, lưu nháp, hiệu năng/pin, kiểm thử di động và đóng gói nằm ở [`../mobile-dev-standards/SKILL.md`](../mobile-dev-standards/SKILL.md) (skill `mobile-dev-standards`). Mọi app chạy trên điện thoại phải đạt cả hai skill. Giao diện cho người cao tuổi xem thêm `senior-friendly-ui`.

## 1. Chọn stack

| Nhu cầu | Stack mặc định |
|---|---|
| SPA/PWA chạy hoàn toàn phía client, deploy tĩnh | **React 18 + Vite + TypeScript (strict) + Tailwind CSS** |
| Cần SSR/SEO, route API giấu key phía server | **Next.js App Router + TypeScript + Tailwind** |

- TypeScript `strict: true`, không dùng `any` (dùng `unknown` + thu hẹp kiểu).
- Router: state đơn giản (enum màn hình) cho app ≤ 6 màn hình; `react-router` khi cần URL sâu.
- Không thêm thư viện state toàn cục trừ khi có ≥ 3 màn hình chia sẻ cùng state phức tạp.

## 2. Cấu trúc thư mục (Vite)

```
src/
  main.tsx            # mount + đăng ký service worker
  App.tsx             # khung, điều hướng
  components/         # UI tái sử dụng, không gọi API trực tiếp
  features/<tên>/     # mỗi tính năng 1 thư mục: màn hình + logic riêng
  lib/ai/             # client AI: types, providers, mock, prompts
  lib/speech.ts       # SpeechRecognition + SpeechSynthesis
  lib/storage.ts      # localStorage có try/catch
  lib/lifecycle.ts    # visibilitychange/pagehide (≈ onPause/onStop/onDestroy)
  hooks/              # hook dùng chung
public/
  manifest.webmanifest, icons/, offline.html
```

Quy tắc: component ≤ ~200 dòng; tách khi vượt. Logic gọi mạng nằm trong `lib/`, không nằm trong JSX.

## 3. Chuẩn PWA

- `manifest.webmanifest`: `name`, `short_name`, `start_url: "/"`, `display: "standalone"`, `theme_color`, `background_color`, icon 192 + 512 (có `purpose: "any maskable"`), `lang`.
- Service worker (ưu tiên `vite-plugin-pwa` với Workbox):
  - Precache app shell (JS/CSS/HTML/icon).
  - `navigateFallback` về `index.html`; khi offline hoàn toàn, có trang/khối thông báo offline thân thiện.
  - Không cache response AI (luôn network-only).
- Mobile: `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`, tôn trọng `env(safe-area-inset-*)`, không cuộn ngang, layout mobile-first.
- Hiển thị trạng thái online/offline (`navigator.onLine` + sự kiện `online`/`offline`).

## 4. Tích hợp AI API

- Một interface chung, nhiều provider:
  ```ts
  interface AIProvider {
    name: string;
    generate(req: AIRequest, onChunk?: (text: string) => void, signal?: AbortSignal): Promise<string>;
  }
  ```
- Provider: `gemini`, `openai`, `claude`, `mock`. Chọn qua biến môi trường (`VITE_AI_PROVIDER`) hoặc cài đặt trong app.
- **Fallback Mock bắt buộc**: không có key → tự dùng `mock`, không ném lỗi ra UI. Mock phải trả kết quả hợp lý theo ngữ cảnh (từ khóa), giả lập streaming (đẩy từng đoạn chữ cách 20–40ms).
- **Streaming**: dùng SSE/`ReadableStream` của provider; UI hiển thị dần. Luôn hỗ trợ `AbortController` (nút Dừng, unmount).
- **Lỗi mạng**: timeout 30s; retry 1 lần với backoff cho lỗi 5xx/mạng; 401/403 → báo "chưa cấu hình đúng khóa" và chuyển Mock; lỗi khác → thông điệp đời thường, không lộ stack trace.
- **Ảnh**: nén ảnh phía client (canvas, cạnh dài ≤ 1600px, JPEG 0.85) trước khi gửi; gửi base64 theo định dạng của provider.
- **Bảo mật key**: key gọi thẳng từ trình duyệt chỉ chấp nhận cho bản demo cá nhân. Bản phát hành phải đi qua proxy/serverless (Next.js route, Cloudflare Worker) giữ key phía server. Ghi rõ điều này trong README.
- Prompt hệ thống đặt trong `lib/ai/prompts.ts`, có yêu cầu định dạng đầu ra (JSON khi cần parse, ví dụ mức rủi ro).

## 5. Web Speech API tiếng Việt

- `SpeechSynthesis`: `lang = "vi-VN"`, chọn voice có `lang` bắt đầu `vi` nếu có; `rate` 0.9, `pitch` 1. Gọi `speechSynthesis.cancel()` trước khi đọc mới. Chia văn bản dài theo câu để tránh bị cắt (bug Chrome ~15s).
- `SpeechRecognition` (`window.SpeechRecognition || window.webkitSpeechRecognition`): `lang = "vi-VN"`, `interimResults = true`, `continuous = false`. Hiển thị chữ tạm thời ngay khi nói.
- Feature-detect: không hỗ trợ → ẩn mic, hiện ô gõ chữ thay thế, kèm 1 câu giải thích dễ hiểu.
- Xử lý lỗi `not-allowed` (chưa cho phép micro) bằng hướng dẫn bật quyền.
- Khai báo type riêng trong `src/types/speech.d.ts` (không dùng `any`).

## 6. Code sạch & kiểm tra trước khi báo cáo

- ESLint (typescript-eslint + react-hooks) + Prettier mặc định.
- Trước khi báo "xong", **bắt buộc chạy và fix sạch**:
  1. `npx tsc --noEmit` (hoặc `npm run typecheck`)
  2. `npm run lint`
  3. `npm run build`
  4. `npm run test:mobile` (sau `npm run preview`) — xem `mobile-dev-standards` mục 6
- Không để `console.log` debug, không để code chết, không `// @ts-ignore`.
- Chuỗi hiển thị cho người dùng tập trung, dễ sửa; tên biến/hàm bằng tiếng Anh.
- Mọi truy cập `localStorage` bọc `try/catch`.

## 7. API trình duyệt nâng cao (PWA cho người dùng phổ thông)

| API | Dùng cho | Hỗ trợ thực tế | Fallback bắt buộc |
|---|---|---|---|
| Web Share Target (`share_target` trong manifest, POST multipart) | Nhận ảnh/chữ từ nút Chia sẻ của Zalo | Chỉ Android Chrome/Edge **khi PWA đã cài**. iOS không hỗ trợ | Nút "Dán tin nhắn vừa copy" + chọn ảnh |
| `navigator.share({ files })` | Gửi ảnh/chữ sang Zalo | Android Chrome, iOS Safari 15+. Desktop hạn chế | `share({text})` → sao chép / tải ảnh về |
| `navigator.wakeLock` | Giữ sáng màn hình khi xem kết quả | Chrome/Android, iOS Safari 16.4+ | Bỏ qua im lặng |
| `navigator.vibrate` | Rung khi chạm | Android. **iOS không có** | Bỏ qua im lặng (vẫn có hiệu ứng lún) |
| `navigator.clipboard.readText` | Nút Dán 1 chạm | Cần cử chỉ người dùng; iOS/Chrome có thể hỏi quyền; Firefox không hỗ trợ | Đặt con trỏ vào ô + hướng dẫn "nhấn giữ, chọn Dán" |
| `SpeechRecognition` | Micro | Chrome/Edge, Safari. Firefox không | Nút chọn nhanh + ô gõ |

### Share Target
- Dùng `vite-plugin-pwa` chế độ `injectManifest` với service worker riêng (`src-sw/sw.ts`, tsconfig `lib: WebWorker`).
- SW bắt `POST .../share-target`, lưu `text`/ảnh vào Cache Storage, `Response.redirect('./?shared=1', 303)`. App đọc cache, xóa cache, xóa query, mở thẳng màn hình xử lý và chạy ngay.

### Canvas xuất ảnh
- Chờ `document.fonts.load` trước khi vẽ; ngắt dòng bằng `measureText`; tự co cỡ chữ đến khi vừa khung.
- Xuất `canvas.toBlob('image/png')` → `File` để share; giữ `toDataURL` để xem trước.

### Onboarding qua URL
- Link cài đặt dạng `?user=&child=&phone=`: đọc lúc khởi động, kiểm tra hợp lệ, lưu `localStorage`, rồi `history.replaceState` xóa query.
- Query param lộ trong lịch sử trình duyệt, ảnh chụp màn hình và tin nhắn chuyển tiếp: chỉ chứa dữ liệu người dùng tự nguyện chia sẻ, cảnh báo rõ trên UI. Không bao giờ đưa token/khóa vào URL.

### Lưu trữ offline
- Dữ liệu người dùng (tủ thuốc, sổ tay) lưu `localStorage` có giới hạn số mục; ảnh lưu dạng thu nhỏ (~320px JPEG); khi đầy bộ nhớ thì bỏ bớt mục cũ thay vì lỗi.
