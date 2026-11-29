---
name: family-challenge-pwa
description: Chuẩn thiết kế + kỹ thuật cho PWA "Thử Thách Gia Đình" Family 2.0 (bố mẹ giao nhiệm vụ, trẻ làm và nhận điểm, cửa hàng thưởng, huy hiệu, Sổ Kỷ Niệm, Trợ lý AI, kèm Đố vui bằng giọng đa thế hệ). Dùng khi dựng, sửa hoặc review app này.
---

# Family Challenge PWA – Family 2.0

Áp dụng cùng `mobile-dev-standards`. `senior-friendly-ui` **chỉ** áp dụng cho chế độ Chữ lớn (Ông/Bà), xem mục 6.

## 0. Đổi hướng so với V1 (đọc trước)

V1 thiết kế cho người 60+ (chữ ≥24px, nút ≥64px). Family 2.0 hướng tới **bố mẹ + trẻ em** nên chữ 14–16px. Người cao tuổi **không bị bỏ**: mỗi thành viên có cờ `bigText` (mặc định bật với Ông/Bà) → `html.big` phóng toàn bộ giao diện ~119% vì mọi kích thước viết bằng `rem`.

## 1. Design system

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--bg` | `#F7F4EC` kem nhạt | nền app |
| `--surface` | `#FFFFFF` | thẻ |
| `--ink` / `--ink-2` / `--ink-3` | `#1F2A1F` / `#4A564A` / `#5F6A5E` | chữ chính / phụ / chú thích (≥4.5:1) |
| `--primary` | `#4E7A47` xanh lá dịu | nút chính (chữ trắng ~5:1) |
| `--olive` | `#6B7535` | nhấn phụ |
| `--gold` / `--gold-ink` | `#E3B343` / `#7A5A0E` | điểm thưởng, phần thưởng |
| `--danger` | `#A9452F` | xóa, quá hạn, đang ghi âm |

- Chữ: tiêu đề trang 24px, khu vực 19px, thẻ 16px, nội dung 15px, chú thích 13px, nút 15px. Không dưới 12px.
- Bo góc 12–16px, bóng 1 lớp rất nhẹ, không gradient tùy tiện.
- Vùng chạm ≥44px (`--tap`), kể cả nút nhỏ, chip, summary. Nút xóa ảnh trên thumbnail: vùng chạm 44px trong suốt, hình tròn 26px.
- Input font 16px (iOS không tự phóng to).
- Thanh đầu 56px + safe-area-top; thanh đáy 5 tab 60px + safe-area-bottom; `main` đệm đáy đủ để thanh đáy không che nội dung cuối.

## 2. Cấu trúc

- Router hash `#/home|tasks|create|rewards|memories|family|stats|admin|ai`. Thanh đáy: Trang chủ · Nhiệm vụ · ＋Ra đề · Thưởng · Kỷ niệm. Còn lại qua menu ☰ và lối tắt trên Trang chủ.
- Trải nghiệm trẻ: cấp độ + thanh tiến trình + điểm có thể đổi + nhiệm vụ của con + huy hiệu. Người lớn: KPI, Việc cần bạn, Thử thách hôm nay, hoạt động gần đây.
- Đố vui V1 giữ nguyên id DOM (`#btnMic`, `#transcript`, `#composeResult`, `#p3Body`…) trong khối tĩnh `#quizCompose` / `#quizAnswers`, chỉ hiện khi đúng tab.

## 3. Dữ liệu (bắt buộc tương thích)

- **Không đổi key**: `ttgd:v1` (giữ `version: 1`), `ttgd:draft`, IndexedDB `ttgd/blobs`. Family 2.0 thêm `schema: 2` và các mảng mới. Không xóa/đổi tên trường V1 (`challenges`, `familyCode`, `members[].role`…).
- `migrate()` chạy lại nhiều lần vẫn an toàn; lần đầu chép nguyên văn sang `ttgd:v1:backup` và không bao giờ ghi đè. Dữ liệu hỏng → giữ ở `ttgd:v1:corrupt`, không ghi đè.
- Gỡ thành viên = `archived: true` (giữ lịch sử điểm). Bản ghi mẫu có `sample: true`, có nút xóa riêng.
- Mọi thao tác nghiệp vụ đi qua `domain.js` → `S.mutate(fn)`: đọc lại bản mới nhất trên đĩa → kiểm tra quyền + dữ liệu → ghi. Hàm trả `{ ok, error }`, không ném lỗi ra UI.

## 4. Điểm thưởng (không được phá)

- Không lưu tổng điểm. Số dư = cộng sổ `ledger`. Mỗi giao dịch: `id` duy nhất + `idemKey` (`task:<assignmentId>`, `redeem:<redemptionId>`, `bonus:<submitKey>`). Trùng khóa → trả giao dịch cũ.
- Chỉ cộng khi người lớn **khác người làm** xác nhận nhiệm vụ đang `pending`. Không có hàm/nút trừ điểm trẻ; chỉ trừ khi trẻ đổi thưởng và bố mẹ duyệt. Yêu cầu đổi đang chờ thì giữ chỗ điểm (`reserved`).
- Nút gây ghi dữ liệu bọc `once()` (khóa nút đến khi xong) + `submitKey` chống bấm đúp.

## 5. Phân quyền

| Quyền | parent | member (Ông/Bà/khác) | child |
|---|---|---|---|
| Giao nhiệm vụ có điểm | ✓ | ✓ | ✗ (chỉ Đố vui) |
| Xác nhận | mọi nhiệm vụ trừ của mình | nhiệm vụ do mình giao | ✗ |
| Thưởng thêm, phần thưởng, duyệt đổi, thành viên, huy hiệu tay, Quản lý | ✓ | ✗ | ✗ |

- PIN người lớn (SHA-256 + muối) khi chuyển từ vai trẻ/không ai sang vai người lớn. **Luôn nói rõ**: đây chỉ chống bấm nhầm trên một máy; phân quyền thật cần Supabase RLS (`backend/supabase-schema.sql`).

## 6. Chế độ Chữ lớn & Đố vui đa thế hệ (kế thừa V1)

- Giữ "4 Không" với người cao tuổi: không thương hại, không y tế, không giáo huấn, không báo lỗi đỏ ở luồng Đố vui. Đố vui **không tính điểm**.
- Giọng gốc là linh hồn: luôn lưu bản ghi âm; nhận diện chữ chỉ là lớp phụ.
- Mic 2 mốc (1.5s hiện lối khác, 30s bỏ), không gán `code` vào `DOMException`, chặn chạm đúp 700ms sau thao tác lớn, khóa chuyển trang khi đang ghi âm.
- Zalo/Facebook WebView: hướng dẫn mở trình duyệt + intent Chrome trên Android.

## 7. Gamification lành mạnh

- Cấp độ theo điểm **tích lũy** (đổi quà không làm tụt cấp): 0/50/150/350/700.
- 9 huy hiệu, điều kiện tính từ nhiệm vụ đã xác nhận; cấp 1 lần (`memberId + badgeId`). Chúc mừng 1 lần (`seen`), tự tắt, tắt pháo giấy khi `prefers-reduced-motion`.
- Bảng "Điểm sáng tuần này": không số thứ hạng, so với chính mình tuần trước. "Làm lại" thay vì "sai", không trừ điểm.

## 8. AI

- `ai.js` độc lập: thư viện 50 thử thách (tuổi × chủ đề × mức khó) luôn chạy. AI thật chỉ qua proxy https do gia đình tự dựng (`backend/ai-proxy-worker.js`), chỉ gửi nhóm tuổi/chủ đề/mục tiêu/mức khó, cần bố mẹ tích đồng ý. Không API key trong frontend. Kết quả luôn qua form để bố mẹ sửa trước khi giao.

## 9. QA (`node tests/mobile-check.mjs`, 149 mục)

- [ ] 360/375/390/430/768px × mọi màn, vai bố mẹ và vai trẻ: chữ ≥12px, chạm ≥44px, không cuộn ngang, thanh đáy không che.
- [ ] Dữ liệu V1 giả lập: giữ mã gia đình, thành viên, câu đố, cài đặt; có `ttgd:v1:backup`.
- [ ] Trẻ không tự xác nhận / tự cộng điểm (cả gọi hàm trực tiếp). Bấm đúp, tải lại, 2 tab không cộng trùng.
- [ ] Đố vui V1: ghi âm giả → tách câu, giấu đáp án → giải → vào Sổ Kỷ Niệm.
- [ ] 0 lỗi console.
- Trong test, đổi trang bằng `window.__ttgd.go()` (đặt cùng hash bằng `page.goto` không kích hoạt render lại).
