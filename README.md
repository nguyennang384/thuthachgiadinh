# Thử Thách Gia Đình (PWA)

Ông bà ra đề bằng giọng nói, con cháu giải bằng giọng nói, ảnh hoặc chữ. Giải xong thì đáp án giấu kín được mở, cặp hỏi – đáp cùng giọng thật được cất vào **Sổ Kỷ Niệm**.

Không cần cài đặt, không cần bước build. Chép thư mục này lên GitHub Pages là chạy.

## 1. Đưa lên GitHub Pages (5 phút)

1. Tạo repo mới trên GitHub, ví dụ `thuthachgiadinh` (Public).
2. Tải **toàn bộ** thư mục này lên repo (giữ nguyên `index.html` ở gốc, kể cả file `.nojekyll`).
3. Vào **Settings → Pages → Build and deployment**: Source chọn `Deploy from a branch`, Branch chọn `main` / `/ (root)` → Save.
4. Đợi 1–2 phút, link sẽ là `https://<tên-github>.github.io/thuthachgiadinh/`.

> Micro chỉ chạy trên `https://` (GitHub Pages có sẵn) hoặc `localhost`. Mở bằng `file://` sẽ không ghi âm được.

## 2. Mở trên điện thoại

- **Android:** mở link bằng **Chrome** → bấm ⋮ → *Thêm vào màn hình chính*.
- **iPhone:** mở link bằng **Safari** → nút Chia sẻ → *Thêm vào MH chính*.
- Gửi link qua **Zalo**: Zalo mở bằng trình duyệt riêng, micro có thể không chạy. App tự nhận ra và hiện hình hướng dẫn "bấm ··· → Mở bằng trình duyệt". Trong lúc đó vẫn gõ chữ / chọn gợi ý / chụp ảnh được.

**Chơi thử ngay trên 1 máy:** Trang 1 → *Đóng vai Ông/Bà* → Trang 2 nói một câu đố (lỡ nói cả đáp án cũng được) → *ẤN THỬ THÁCH* → bấm *Đổi sang vai Cháu Mai* → Trang 3 trả lời → đáp án mở khóa → xem *Sổ Kỷ Niệm*.

## 3. Bật AI thật (Gemini) – không bắt buộc

Không có khóa, app dùng **bộ tách câu chạy trên máy** (không cần mạng). Muốn tách câu chuẩn hơn, và để Gemini **nghe luôn file ghi âm** khi máy không nhận ra chữ (hay gặp trong Zalo):

1. Vào <https://aistudio.google.com/apikey> → *Create API key*.
2. Trong app: Trang 1 → *⚙️ Cài đặt thêm* → dán khóa → *Lưu khóa*.
3. Dòng "Đang đúc rút câu hỏi bằng" sẽ đổi thành *Gemini AI*.

⚠️ Khóa lưu ngay trên điện thoại và gọi thẳng từ trình duyệt: **chỉ dùng cho bản thử của gia đình mình**, đừng nhập vào máy người khác. Bản phát hành phải gọi qua máy chủ trung gian (Cloudflare Worker / Supabase Edge Function) để giấu khóa. Lỗi hoặc hết hạn mức thì app tự quay về bộ tách câu trên máy, không hiện lỗi cho ông bà.

## 4. Giới hạn của bản V1 (đọc trước khi thử với gia đình thật)

| Giới hạn | Hệ quả | Hướng V2 |
|---|---|---|
| Dữ liệu chỉ nằm **trên 1 máy** (localStorage + IndexedDB) | Mã gia đình chưa đồng bộ giữa 2 điện thoại. Vòng lặp 2 chiều hiện chỉ chơi được bằng nút Đổi vai trên cùng máy | Supabase: bảng `families`, `members`, `challenges` + Storage cho audio/ảnh, Realtime để badge nhảy trên máy người nhận |
| Không có thông báo đẩy | Người nhận phải tự mở app mới thấy badge | Web Push (Android, iOS 16.4+ khi đã thêm vào MH chính) hoặc nhắn link qua Zalo |
| Nhận diện chữ (Web Speech) không có trong Zalo và hay tranh micro trên Android | Có giọng nhưng không ra chữ | Đã xử lý: vẫn gửi được câu đố bằng giọng; có khóa Gemini thì Gemini nghe file |
| iPhone Safari (tab thường): vuốt từ mép trái là lùi trang | Đệm 16px chỉ giảm, không chặn được | Thêm vào MH chính (chế độ standalone không có cử chỉ này) |
| Xóa dữ liệu trình duyệt = mất Sổ Kỷ Niệm | Mất giọng nói đã lưu | Đồng bộ lên Supabase, hoặc nút xuất sổ |

## 5. Cấu trúc

```
index.html            khung 3 trang + thanh 3 nút
css/app.css           chuẩn 60+ (chữ ≥ 20px, nút ≥ 64px, AAA)
js/app.js             giao diện, pager, Smart Landing, luồng ra đề / giải đố
js/store.js           dữ liệu (localStorage), gia đình mẫu 4 người
js/media.js           ghi âm, nhận diện giọng, đọc to, IndexedDB, object URL
js/parser.js          Gemini + bộ tách câu hỏi/đáp án trên máy
js/prompts.js         30 câu hỏi mồi theo vai vế
js/env.js             nhận diện Zalo/Facebook WebView, mở bằng Chrome
sw.js, manifest.webmanifest, icons/   PWA
tests/mobile-check.mjs  kiểm thử 360×800 và 390×844
.claude/skills/       family-challenge-pwa + 3 skill chuẩn cũ
```

## 6. Kiểm thử

```bash
npm i -D playwright && npx playwright install chromium   # lần đầu
node tests/mobile-check.mjs
```

Kiểm 90 mục: cỡ chữ, cỡ nút, khoảng cách nút, cuộn ngang, Smart Landing, vòng lặp Ông ra đề → Cháu giải (giọng + ảnh) → mở khóa → Sổ Kỷ Niệm, rò object URL, đồng bộ vuốt ↔ thanh đáy, tải lại còn dữ liệu, mic bị từ chối, mic treo 1.5s, giao diện trong Zalo, chạm đúp. Ảnh chụp màn hình nằm ở `tests/shots/`.
