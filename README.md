# Thử Thách Gia Đình – Family 2.0 (PWA)

> Mỗi ngày một thử thách, mỗi ngày một tiến bộ, mỗi ngày gia đình thêm gắn kết.

Nền tảng gia đình: **giao nhiệm vụ + điểm thưởng + huy hiệu + Sổ Kỷ Niệm + Trợ lý AI**, cộng toàn bộ tính năng **Đố vui bằng giọng** của V1. Vanilla HTML/CSS/JS, không bước build, chạy thẳng trên GitHub Pages.

## 1. Chạy thử trên máy

```bash
npx serve .            # hoặc: python3 -m http.server 8080
# mở http://localhost:8080  (micro chỉ chạy trên https:// hoặc localhost)
```

Chơi thử nhanh: màn chào → **Xem thử với gia đình mẫu** → chọn **Mẹ Lan** (giao/duyệt) → nút tên ở góc trên trái để đổi sang **Cháu Mai** (làm nhiệm vụ, đổi quà).

## 2. Triển khai GitHub Pages

1. Đẩy toàn bộ thư mục lên nhánh `main` (giữ `index.html` ở gốc và file `.nojekyll`).
2. **Settings → Pages → Deploy from a branch → `main` / root → Save.**
3. Sau 1–2 phút: `https://<tên-github>.github.io/thuthachgiadinh/`.
4. Mỗi lần cập nhật, service worker (`sw.js`, `VERSION`) tự lấy bản mới (mạng trước, mất mạng dùng bản đã lưu).

## 3. Hướng dẫn sử dụng

| Ai | Làm gì | Ở đâu |
|---|---|---|
| Bố mẹ | Tạo gia đình, thêm con (năm sinh giúp AI gợi ý theo tuổi), đặt **PIN** | Gia đình · Quản lý |
| Bố mẹ / người lớn | Giao nhiệm vụ: tên, mô tả, chủ đề (10 loại), độ khó → điểm gợi ý, thời hạn, ảnh, giao 1 / nhiều người / cả nhà → **Xem lại & giao** | Ra đề (＋) |
| Trẻ | **Nhận → Bắt đầu → Báo hoàn thành** (kèm lời nhắn, ảnh minh chứng) | Nhiệm vụ |
| Bố mẹ | **Xác nhận** (cộng điểm) hoặc **Làm lại** (nhắn nhẹ, không trừ điểm) | Trang chủ · Nhiệm vụ · Quản lý |
| Trẻ | Đổi điểm lấy phần thưởng → bố mẹ **Đồng ý** → **Đã trao** | Thưởng |
| Cả nhà | Cấp độ 1–5, 9 huy hiệu, biểu đồ tuần/tháng, lịch sử điểm | Thành tích |
| Cả nhà | Kỷ niệm có ảnh, dòng thời gian, lọc theo người / loại / tháng, tìm kiếm | Kỷ niệm |
| Bố mẹ | Gợi ý thử thách theo tuổi + mục tiêu, **sửa trước khi giao** | Trợ lý AI |
| Mọi người | Đố vui bằng giọng (V1): nói câu đố, máy giấu đáp án, giải bằng giọng/ảnh/chữ | Ra đề → Đố vui · Nhiệm vụ → Câu đố |
| Ông/Bà | Bật **Chữ lớn** cho riêng mình (tự bật khi vai là Ông/Bà) | Gia đình → chạm tên |

## 4. Kiến trúc

```
index.html            khung: thanh đầu, #view (router), khối Đố vui V1, thanh 5 tab
css/app.css           design system (rem → chế độ Chữ lớn phóng cả chữ lẫn vùng chạm)
js/app.js             router hash (#/home …) + 10 màn hình
js/domain.js          nghiệp vụ: quyền, nhiệm vụ 7 trạng thái, sổ điểm, thưởng, huy hiệu, cấp độ, thống kê, kỷ niệm
js/store.js           localStorage + chuyển đổi V1 → 2.0 + sao lưu/khôi phục
js/ai.js              Trợ lý AI: thư viện 50 thử thách + proxy tùy chọn (không có API key)
js/quiz.js            Đố vui bằng giọng (chuyển nguyên từ V1)
js/ui.js              toast, bottom sheet, xác nhận, PIN, chúc mừng
js/media.js parser.js prompts.js env.js   giữ nguyên từ V1
backend/              lược đồ Supabase + proxy AI mẫu (chưa bắt buộc)
tests/mobile-check.mjs  149 mục kiểm thử
```

**Dữ liệu (tương thích V1):** vẫn là key `ttgd:v1` với `version: 1`; Family 2.0 chỉ **thêm** trường (`schema: 2`, `family`, `tasks`, `assignments`, `ledger`, `rewards`, `redemptions`, `achievements`, `memories`, `notifications`, `activity`). Lần đầu mở bản mới, dữ liệu V1 được chép nguyên văn sang `ttgd:v1:backup`. Ảnh và ghi âm vẫn ở IndexedDB `ttgd/blobs`.

**Điểm thưởng:** không lưu "tổng điểm". Số dư = tổng sổ giao dịch. Mỗi giao dịch có `id` riêng và `idemKey` (`task:<id>`, `redeem:<id>`, `bonus:<khóa>`); cùng khóa thì không ghi lần hai, kể cả khi tải lại trang, bấm đúp hay mở 2 tab (mọi thao tác điểm đọc lại dữ liệu mới nhất trước khi ghi).

## 5. Bảo mật – đọc kỹ trước khi dùng thật

| Có trong bản này | Giới hạn |
|---|---|
| Quyền Bố mẹ / Người lớn / Trẻ em, trẻ không tự xác nhận, không tự cộng điểm, không có nút trừ điểm | Kiểm tra chạy trong trình duyệt: chống bấm nhầm, **không** chống người cố tình sửa localStorage |
| PIN người lớn (băm SHA-256 + muối) khi chuyển từ vai trẻ sang vai người lớn | Chỉ bảo vệ trên **cùng một máy** |
| Ảnh nén ≤1280px, chỉ lưu trên máy, không tải lên đâu | Xóa dữ liệu trình duyệt là mất → dùng **Quản lý → Tải bản sao lưu** |
| AI mặc định chạy thư viện trên máy; AI thật chỉ qua proxy, chỉ gửi nhóm tuổi/chủ đề/mục tiêu, cần bố mẹ đồng ý | Khóa Gemini cho Đố vui (V1) vẫn gọi thẳng từ trình duyệt: chỉ để thử trong nhà |
| Mã gia đình hiển thị, sao chép, mời qua Zalo | **Chưa đồng bộ** nhiệm vụ/điểm giữa các máy |

Phân quyền thật, đồng bộ nhiều máy và sổ điểm không gian lận được cần backend: xem [`backend/README.md`](backend/README.md).

## 6. Kiểm thử

```bash
npm i -D playwright && npx playwright install chromium   # lần đầu
node tests/mobile-check.mjs
```

149 mục: chuyển đổi dữ liệu V1 (giữ mã gia đình, thành viên, câu đố, cài đặt, tự sao lưu), tạo gia đình, thêm thành viên, PIN đúng/sai, vòng đời 7 trạng thái, trẻ không tự xác nhận (cả qua giao diện lẫn gọi hàm trực tiếp), chống cộng trùng (bấm đúp, gửi lại, tải lại, 2 tab), cửa hàng thưởng (giữ chỗ điểm, duyệt, trao), huy hiệu + cấp độ + chúc mừng 1 lần, kỷ niệm có ảnh + lọc + tìm, AI gợi ý → sửa → giao, Đố vui V1 (ghi âm giả, giấu đáp án, giải, vào sổ), sao lưu JSON, giao diện ở **360 / 375 / 390 / 430 / 768px** cho mọi màn (chữ ≥12px, vùng chạm ≥44px, không cuộn ngang, thanh đáy không che nội dung), Zalo WebView, 0 lỗi console. Ảnh chụp ở `tests/shots/`.

## 7. Vấn đề còn tồn tại

- Chưa đồng bộ nhiều máy, chưa có thông báo đẩy (cần backend + Web Push).
- Biểu đồ dùng CSS thuần, chỉ đếm số nhiệm vụ hoàn thành (chưa có biểu đồ điểm theo thời gian).
- Huy hiệu là danh mục cố định trong mã (`domain.js`); bố mẹ trao tay được nhưng chưa tạo huy hiệu mới.
- Ảnh lớn nhiều có thể chạm giới hạn lưu trữ trình duyệt (thường vài trăm MB); app báo lỗi khi localStorage đầy.
- Chưa kiểm thử trên Safari iOS thật (bộ test dùng Chromium giả lập di động).
