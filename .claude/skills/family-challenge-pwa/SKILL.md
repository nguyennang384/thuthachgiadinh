---
name: family-challenge-pwa
description: Chuẩn thiết kế + kỹ thuật cho PWA "Thử Thách Gia Đình" (ông bà ra đề, con cháu giải, 3 trang vuốt ngang, ghi âm giọng gốc, chạy được trong Zalo WebView). Dùng khi dựng, sửa hoặc review app gia đình đa thế hệ cho người 60+.
---

# Family Challenge PWA

Áp dụng cùng `senior-friendly-ui`, `web-app-architect`, `mobile-dev-standards`. Chỗ nào skill này khác các skill kia thì skill này thắng (ghi rõ lý do ở mục 6).

## 1. Thị giác & thính giác 60+ (WCAG AAA)

| Token | Giá trị | Dùng cho | Tương phản |
|---|---|---|---|
| `--bg` | `#FAF6F0` kem ấm | nền app | |
| `--ink` | `#1E1B18` nâu than | chữ chính | ≈ 16:1 trên `--bg` |
| `--ink-soft` | `#4A433C` | chữ phụ | ≈ 9:1 |
| `--accent` | `#C84B31` cam đất | NỀN nút/badge, chữ trắng ≥ 24px đậm | trắng/cam ≈ 4.66:1 → chỉ đạt AAA **chữ lớn** |
| `--accent-ink` | `#8E3320` | CHỮ cam trên nền kem | ≈ 7.4:1 |
| `--green` | `#2D6A4F` xanh lá trầm | nền nút chính, chữ trắng ≥ 24px đậm | trắng/xanh ≈ 6.4:1 → AAA chữ lớn |
| `--green-ink` | `#1F4D39` | chữ xanh trên nền kem | ≈ 9:1 |

- **Không bao giờ** đặt chữ thường (< 24px) màu `#C84B31` hay `#2D6A4F` lên nền kem: chỉ đạt ~4.3:1. Dùng bản `-ink`.
- Chữ nội dung **≥ 24px**, chữ phụ tối thiểu **20px** (không có ngoại lệ, kể cả giờ/ngày, chú thích). Câu thử thách **26px** đậm.
- Nút cao **≥ 64px**, khoảng cách giữa 2 vùng chạm **≥ 16px**, nút luôn có icon + chữ.
- Focus ring 4px. Tôn trọng `prefers-reduced-motion` (tắt pháo giấy, giữ cột sóng âm vì đó là thông tin).

## 2. Tâm lý học lão khoa: "4 Không" + "Người Trao Giá Trị"

| Không | Thay bằng |
|---|---|
| Không thương hại ("bác yếu rồi", "để cháu làm hộ") | Ông bà là **người ra đề / người cố vấn** |
| Không y tế ("trí nhớ", "suy giảm", "luyện não") | "chuyện xưa", "mẹo", "đố vui" |
| Không giáo huấn ("bài học", "khuyên", "dạy") | "kể", "mách", "chỉ giúp" |
| Không báo lỗi đỏ, không "sai/thất bại", không đếm ngược | Câu điềm tĩnh, màu trung tính, luôn có lối khác |

- **Không chấm đúng/sai**: trả lời kiểu gì (giọng, ảnh, chữ) cũng mở khóa đáp án. Không điểm số.
- **Zero Streak-Punishment**: không đếm chuỗi ngày, không "bạn đã bỏ lỡ". Chỉ đếm cộng dồn tích cực ("Cả nhà có 5 kỷ niệm").
- **Giọng gốc là linh hồn**: luôn lưu và phát lại bản ghi âm thật; TTS chỉ là phụ. Không có chữ (máy không nghe ra) thì vẫn gửi được câu đố bằng giọng.
- Xưng hô theo vai vế thật (Ông/Bà/Bố/Mẹ/Con/Cháu), giữ nguyên đại từ khi AI rút gọn câu.

## 3. Kháng lỗi trình duyệt nhúng (Zalo/Facebook WebView)

- Phát hiện: `/Zalo/i`, `/FBAN|FBAV|FB_IAB|Instagram|Messenger/i`, Android `; wv)`.
- Gọi `getUserMedia` có **2 mốc**:
  - `1.5s` chưa xong → **chỉ HIỆN** lối thay thế (ô gõ, gợi ý, hướng dẫn mở trình duyệt). **Không hủy** lời xin quyền: người già đọc hộp thoại chậm, hủy ở 1.5s là cắt mất người đang định bấm "Cho phép".
  - `30s` → coi là không được; nếu stream về muộn thì `stop()` ngay tracks để tắt đèn mic.
- Lỗi mic → câu đời thường ("Micro chưa sẵn sàng, mình gõ hoặc chụp ảnh nhé"), không lộ `NotAllowedError`.
- Android: thử `intent://…#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=…;end`; **Zalo hay chặn intent** → sau 2.5s trang vẫn hiện thì bật hướng dẫn tay. iOS: không có cách tự mở → hình minh họa "bấm ··· góc trên → Mở bằng trình duyệt" + nút sao chép link.
- `SpeechRecognition` thường **không có** trong WebView và hay **tranh mic** với `MediaRecorder` trên Android: luôn ghi âm bằng MediaRecorder làm nguồn chính, nhận diện chữ chỉ là lớp phụ; lỗi thì im lặng chuyển ô gõ (hoặc để Gemini nghe file).

## 4. Kiến trúc chuẩn

- Vanilla ES modules, không bước build → đẩy thẳng GitHub Pages; mọi đường dẫn tương đối `./`.
- `localStorage` (bọc try/catch): thành viên, thử thách, cài đặt, nháp. `IndexedDB` store `blobs`: audio + ảnh (ảnh nén ≤ 1280px JPEG 0.8). IDB lỗi (Safari riêng tư) → Map trong RAM.
- **Object URL**: 1 trình phát `Audio` duy nhất, thu hồi URL khi dừng/hết/đổi bài; ảnh tạo URL theo "phạm vi" và thu hồi cả phạm vi khi vẽ lại danh sách.
- AI 2 lớp: Gemini `gemini-2.5-flash` (JSON schema, gửi cả audio nếu chưa có chữ, timeout 20s, key ở header `x-goog-api-key`) → lỗi/không key thì **Local Heuristic Parser** (tách theo từ đánh dấu đáp án "đáp án là / bật mí / câu trả lời", từ để hỏi "gì/nào/sao/bao nhiêu/ai/đâu/không/chưa/nhỉ", cắt ≤ 20 chữ). Không bao giờ để UI chờ AI vô hạn.
- **Bẫy đã gặp:** không `Object.assign` thêm thuộc tính `code` vào `DOMException` (chỉ đọc → ném TypeError trong handler → promise treo, nút mic "chết"). Luôn bọc thành `Error` mới.
- **Chống chạm đúp (tay run):** sau thao tác làm đổi giao diện lớn (gửi đề, mở khóa, đổi vai) nuốt mọi cú chạm trong 700ms; nút Dừng ghi âm bỏ qua nếu mới ghi < 0.8s.
- Thông báo nổi (toast) đặt `pointer-events: none`, không bao giờ che và chặn nút.
- Key nhập trong app chỉ dùng cho bản thử cá nhân; bản phát hành gọi qua proxy giữ key (Cloudflare Worker / Supabase Edge Function).

## 5. Bố cục 3 trang vuốt ngang

- Pager: `scroll-snap-type: x mandatory`, `scroll-snap-stop: always`, `overscroll-behavior-x: contain`, đệm biên 16px. Mỗi trang tự cuộn dọc (`overflow-y: auto`), **không đặt thanh cuộn ngang nào bên trong trang** (tránh tranh cử chỉ).
- Đồng bộ trang ↔ thanh 3 nút đáy bằng `IntersectionObserver` (ngưỡng 0.6); khi xoay máy/resize thì cuộn lại đúng trang.
- **Khóa vuốt ngang khi đang ghi âm** (tay run vuốt nhầm sẽ rời trang đang thu).
- Thanh đầu đổi màu + chữ "Đang ghi âm" khi mic mở: người già nhìn ở đâu cũng biết máy đang nghe.
- Nút Back Android: rời trang giữa thì về trang giữa (Ra đề), không thoát app.
- Smart Landing: chưa thiết lập → trang 1; có nhiệm vụ mở → trang 3; còn lại → trang 2.

## 6. Chỗ khác với `senior-friendly-ui`

- `senior-friendly-ui` cấm vuốt chuyển trang. Ở đây vuốt được giữ **chỉ là lối phụ**; lối chính luôn là 3 nút cố định ở đáy, nên người không quen vuốt vẫn dùng trọn app.
- Khoảng cách nút 16px (không phải 20px) vì thanh đáy cần 3 nút trên màn 360px.

## 7. Checklist QA (chạy `node tests/mobile-check.mjs`)

- [ ] 360×800 và 390×844: không cuộn ngang trang, không chữ < 20px, nút ≥ 64px, khoảng cách ≥ 16px.
- [ ] 0 lỗi console, 0 lỗi tải tài nguyên.
- [ ] Vòng lặp: Ông ra đề có giấu đáp án → đổi vai Cháu → badge tăng → Cháu trả lời (giọng/ảnh/chữ) → đáp án mở → có trong Sổ Kỷ Niệm → badge giảm.
- [ ] Mic bị từ chối / không có: không hiện lỗi kỹ thuật, có lối gõ + gợi ý.
- [ ] Tải lại trang: dữ liệu, audio, ảnh còn nguyên; Smart Landing đúng.
- [ ] Không còn object URL treo sau khi phát nhiều lần (đếm qua `window.__ttgdUrlCount`).
