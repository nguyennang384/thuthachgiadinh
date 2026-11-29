---
name: senior-friendly-ui
description: Chuẩn thiết kế giao diện cho người cao tuổi (55+): chữ ≥20px, nút ≥64x64px, tương phản WCAG AAA, nguyên tắc Zero-Clutter, luôn phản hồi bằng âm thanh + chữ to. Dùng khi thiết kế hoặc review UI cho người lớn tuổi.
---

# Senior-Friendly UI

Áp dụng cho mọi màn hình hướng tới người dùng 55+. Mỗi quy tắc là bắt buộc, không phải gợi ý.

## 1. Kích thước & chữ

| Thành phần | Tối thiểu |
|---|---|
| Chữ nội dung | **20px** (khuyến nghị 22px), line-height ≥ 1.5 |
| Tiêu đề màn hình | 30–36px, đậm |
| Nhãn nút | 22px, đậm |
| Vùng chạm nút/ô bấm | **64 × 64px**, khoảng cách giữa 2 vùng chạm **≥ 20px** (chống chạm nhầm khi run tay) |
| Ô nhập liệu | cao ≥ 64px, chữ ≥ 22px |

- Font không chân, hỗ trợ tiếng Việt đầy đủ dấu (Be Vietnam Pro, Inter, hệ thống). Không dùng chữ nghiêng/mảnh (weight < 400).
- Không viết hoa toàn bộ đoạn dài. Mỗi dòng ≤ ~60 ký tự trên tablet/desktop.
- Hỗ trợ phóng to của trình duyệt đến 200% không vỡ layout (dùng `rem`).

## 2. Màu & tương phản (WCAG AAA)

| Token | Giá trị | Dùng cho |
|---|---|---|
| `bg` | `#FAF8F5` (kem ấm) | nền khung app |
| `outer` | `#EAE6DF` (xám ấm) | nền ngoài khung khi xem trên máy tính |
| `ink` | `#111827` | chữ chính (tỉ lệ ≈ 16.8:1) |
| `ink-soft` | `#374151` | chữ phụ (≥ 7:1) |
| `primary` | `#1E3A8A` | nút chính, chữ trắng (≥ 7:1) |
| `danger` | `#991B1B` | cảnh báo nguy hiểm, chữ trắng |
| `warning` | `#92400E` | cần thận trọng, chữ trắng |
| `safe` | `#166534` | an toàn, chữ trắng |

- Mọi cặp chữ/nền đạt **≥ 7:1** (AAA). Kiểm lại khi thêm màu.
- Không truyền tải thông tin chỉ bằng màu: luôn kèm biểu tượng + chữ ("🔴 NGUY HIỂM").
- Viền focus dày ≥ 4px, màu tương phản, luôn nhìn thấy khi dùng bàn phím.

## 3. Nguyên tắc Zero-Clutter

- **Không menu ẩn**: không hamburger, không menu 3 chấm, không vuốt để lộ chức năng. Mọi chức năng chính hiện thẳng trên màn hình chủ dạng ô lớn.
- **Mỗi màn hình 1 việc chính**, tối đa 1 nút chính + 1 nút phụ. Nút "Về trang chủ" lớn, cố định, luôn ở cùng một vị trí.
- **Không thuật ngữ kỹ thuật**: cấm "upload", "API", "prompt", "token", "server", "lỗi 500"… Dùng "Chọn ảnh", "Chụp ảnh", "Đang suy nghĩ…", "Mạng đang yếu, bác thử lại nhé".
- **Không pop-up gây hoang mang**: không modal tự bật, không `alert()`, không thông báo đỏ nhấp nháy, không đếm ngược. Thông báo hiển thị ngay trong trang, giọng điềm tĩnh.
- Không quảng cáo, không animation trang trí; chuyển động ≤ 200ms và tôn trọng `prefers-reduced-motion`.
- Nút có **biểu tượng + chữ** (không dùng nút chỉ có icon).
- Xưng hô ấm áp, tôn trọng: "bác", "ông bà"; câu ngắn, ≤ 15 từ/câu khi có thể.

## 4. Phản hồi sau mỗi thao tác

Mỗi thao tác của người dùng phải nhận **đồng thời**:
1. **Chữ to rõ** xác nhận ngay tại chỗ (ví dụ "✅ Đã sao chép. Bác dán vào Zalo là gửi được.").
2. **Âm thanh**: đọc to câu xác nhận/kết quả bằng giọng tiếng Việt (có nút "🔊 Đọc lại" và "⏹ Dừng đọc"), hoặc tiếng "ting" nhẹ cho thao tác nhỏ.
3. Trạng thái chờ rõ ràng: "⏳ Đang xem giúp bác…" — không chỉ một vòng xoay nhỏ.

- Cho phép tắt giọng đọc ở 1 nút lớn trên màn hình chủ (ghi nhớ lựa chọn).
- Thao tác nguy hiểm/không hoàn tác được phải xác nhận bằng nút lớn ngay trong trang, không dùng hộp thoại hệ thống.

## 5. An toàn nội dung & pháp lý (bắt buộc cho tính năng sàng lọc rủi ro)

Rút ra từ thẩm định hành vi người dùng 55–75 tuổi tại Việt Nam và rà soát rủi ro pháp lý.

### 5.1 Không bao giờ khẳng định "an toàn"
- Công cụ sàng lọc (lừa đảo, giao dịch, đường link) **chỉ có 2 trạng thái**:
  | Trạng thái | Nhãn | Giao diện | Âm thanh |
  |---|---|---|---|
  | Nguy hiểm | `🔴 NGUY HIỂM CAO - DẤU HIỆU LỪA ĐẢO` | nền đỏ nhạt `#FEF2F2`, viền đỏ đậm `#991B1B` ≥4px | tự đọc cảnh báo khẩn cấp |
  | Không chắc | `🟡 CHƯA THỂ XÁC MINH - CẦN CẨN TRỌNG` | nền vàng ấm `#FEF3C7`, viền `#92400E` | đọc nhắc chưa chuyển tiền, chưa bấm link |
- Cấm nhãn/màu xanh "an toàn" cho kết quả sàng lọc: chiêu lừa mới có thể lọt, nhãn xanh tạo cảm giác yên tâm giả. Không parse được kết quả AI → mặc định "CHƯA THỂ XÁC MINH".
- Dưới **mọi** kết quả luôn có khung chốt chữ to: *"Nếu người gửi tự xưng là Công an, Ngân hàng hay Con cháu mượn tiền, bác hãy gọi điện thoại số thường để kiểm tra lại."*

### 5.2 Nội dung y tế
- Khung miễn trừ ghim cố định **phía trên** kết quả, viền đỏ: *"⚠ Kết quả chỉ giúp bác dễ đọc chữ, KHÔNG thay thế chỉ định của bác sĩ."*
- AI không được đoán chữ mờ/liều lượng. Câu bắt buộc khi không chắc: *"Dòng này chữ hơi mờ, bác nhờ con cháu xem lại hoặc hỏi lại nhà thuốc cho chắc nhé"*.
- Luôn có nút xanh lá lớn gửi kết quả cho người thân kiểm tra lại (`navigator.share` kèm ảnh → fallback chia sẻ chữ → fallback sao chép).

## 6. Giảm rào cản thao tác

- **Ít thao tác chụp màn hình**: mọi nơi nhận ảnh tin nhắn phải có ô dán văn bản cỡ lớn (≥ 8 dòng) + nút "📋 Dán tin nhắn vừa copy" 1 chạm. Clipboard bị chặn → đặt con trỏ vào ô và hướng dẫn "nhấn giữ, chọn Dán".
- **Thẻ hướng dẫn trước khi xin quyền** (micro, camera, lần đầu): chữ to, giọng trấn an — *"Khi màn hình hiện bảng hỏi, bác bấm chữ 'Cho phép' (hoặc 'Allow') để cháu nghe và nhìn thấy nhé!"*. Chỉ hiện 1 lần, ghi nhớ đã xem.
- **Dự phòng giọng nói**: dưới mọi nút micro luôn có 3–6 nút chọn nhanh tình huống phổ biến (cho giọng địa phương, nơi ồn ào, máy không hỗ trợ).
- **Không tạo cảm giác bị kiểm tra**: tránh từ "bài học", "luyện tập", "đúng/sai", điểm số. Dùng "Mẹo hay", "Gợi ý". Nội dung dạng **"Bấm là chạy ngay"**: 1 chạm ra kết quả, không có trạng thái thất bại (luôn có câu trả lời dự phòng soạn sẵn khi AI lỗi).

## 7. Góc cài đặt cho con cháu

- Nút "⚙ Dành cho Con cháu cài đặt" ở góc trên màn hình chủ: nhìn phụ (viền, không nền đậm) nhưng vẫn đủ vùng chạm 64px.
- Bên trong: hướng dẫn 3 bước "Thêm vào màn hình chính" cho iPhone (Safari) và Android (Chrome); ô nhập tên + số Zalo người thân; ô tích xác nhận *"Tôi hiểu ứng dụng là công cụ hỗ trợ sàng lọc thông tin cho bố mẹ, không thay thế bác sĩ hay cơ quan chức năng."* — chưa tích thì không lưu được.
- Thông tin người thân dùng để cá nhân hóa nút gửi/gọi (ví dụ mở `https://zalo.me/<số>`), chỉ lưu trên máy.

## 7b. Chống bấm nhầm & chống hoang mang

- **Phản hồi xúc giác**: mọi nút gọi `navigator.vibrate?.(50)` và có hiệu ứng lún `active:scale-95`.
- **Giữ sáng màn hình** khi đang chờ/xem kết quả: `navigator.wakeLock?.request('screen')`, xin lại khi tab hiện lại, nhả khi rời màn hình.
- **2 tốc độ đọc** luôn sẵn: 🐢 Đọc chậm rãi (`rate 0.8`, mặc định) và 🐇 Đọc bình thường (`rate 1.0`), ghi nhớ lựa chọn.
- **Trạng thái chờ** bằng câu chữ ≥ 22px, nói rõ đang làm gì và chờ bao lâu: *"Cháu đang đọc kỹ từng chữ trên ảnh, bác đợi 3 giây nhé..."*. Không dùng vòng xoay nhỏ.
- **Điều hướng**: không dùng vuốt chuyển trang. Mọi màn hình con có thanh **🏠 Về màn hình chính** ghim cố định cạnh dưới (cao ≥ 80px, chừa `safe-area-inset-bottom`); nội dung chừa khoảng trống dưới để không bị che.
- **Micro kiểu Zalo**: mặc định "Bấm giữ để nói, thả tay để gửi" (rung khi bắt đầu/kết thúc, chặn menu nhấn giữ của hệ thống), luôn có nút đổi sang "Bấm 1 lần" cho người mỏi tay.
- **Tủ thuốc & sổ tay offline**: kết quả đơn thuốc và cảnh báo tự lưu trên máy, xem lại được khi mất mạng. Xóa phải xác nhận bằng nút trong trang.

## 7c. Lan tỏa tự nhiên qua Zalo

- Ảnh chia sẻ (thẻ cảnh báo, thiệp chúc) vẽ bằng Canvas khổ 1080×1350, chữ ≥ 34px trên ảnh, tự co chữ để không tràn; luôn có chân trang nhỏ ghi tên app.
- Thẻ cảnh báo: viền đỏ đậm, nền kem, tóm tắt dấu hiệu + cách xử lý + câu chốt gọi số thường. Chỉ tạo cho kết quả NGUY HIỂM.
- Thiệp: 4 câu lục bát, khung chữ nền sáng đặt trên ảnh nền để giữ tương phản.
- Nút gửi: `navigator.share({ files })` → không hỗ trợ thì lưu ảnh về máy và hướng dẫn gửi từ Zalo.
- Link cài đặt riêng con cháu gửi bố mẹ: mở là app tự nhớ tên, chào đúng tên, hiện nút **📞 Gọi khẩn cấp cho Con** ở góc trên. Luôn cảnh báo link chứa số điện thoại, chỉ gửi riêng.

## 9. Ngôn ngữ thiết kế thương mại: "Soft-3D Tactile, ấm áp, đáng tin"

Đơn giản không có nghĩa là sơ sài. Giao diện phải trông như app cao cấp, nhìn là muốn bấm.

### 9.1 Khung app chuẩn điện thoại
- Toàn bộ app nằm trong khung `max-w-[480px] mx-auto min-h-screen shadow-2xl bg-[#FAF8F5]`, đặt trên nền ngoài `#EAE6DF`. Không bao giờ trải nội dung rộng hết màn hình máy tính.
- Thanh cố định (Về màn hình chính) cũng bó trong 480px: `fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px]`.
- Bỏ bố cục nhiều cột theo breakpoint `sm:`; trong khung 480px chỉ dùng 1 cột (lưới 2–3 cột chỉ cho nút ngắn hoặc ảnh xem trước).

### 9.2 Thẻ chức năng Tactile 3D pastel
- Không dùng ô trắng viền trơn. Mỗi chức năng có **1 nền chuyển sắc pastel riêng** và giữ nguyên màu đó ở đầu trang màn hình con:
  | Chức năng | Nền | Vòng icon |
  |---|---|---|
  | Lừa đảo | `from-rose-50 to-red-100/70` | `from-red-600 to-red-800` |
  | Đơn thuốc | `from-emerald-50 to-teal-100/70` | `from-emerald-600 to-teal-800` |
  | Lời nhắn | `from-sky-50 to-blue-100/70` | `from-sky-600 to-blue-800` |
  | Thiệp thơ | `from-pink-50 to-fuchsia-100/70` | `from-pink-600 to-fuchsia-800` |
  | Mẹo hay | `from-amber-50 to-orange-100/70` | `from-amber-600 to-orange-800` |
  | Tủ thuốc | `from-indigo-50 to-purple-100/70` | `from-indigo-600 to-purple-800` |
- Hiệu ứng nổi: cạnh dưới dày 5–7px cùng tông (`shadow-[0_6px_0_<màu-200>,0_12px_24px_-8px_rgba(...)]`), bấm xuống thì `active:translate-y-1` + mất cạnh, kèm `active:scale-95`.
- Nút: primary gradient `from-blue-700 to-indigo-800` chữ trắng; secondary nền trắng + vành `#E3DCD0` + cạnh `#D9D1C3`. Chữ trắng trên gradient chỉ dùng cho chữ lớn đậm (≥ 22px bold, chuẩn AAA chữ lớn 4.5:1).
- Huy hiệu nhỏ trên thẻ: viên thuốc nền trắng 90%, chữ ≥ 20px đậm, màu chữ tông 900. Huy hiệu chỉ mô tả việc app làm, **không hứa hẹn tuyệt đối** (tránh "bảo vệ 100%", "an toàn tuyệt đối").

### 9.3 Icon
- Dùng icon SVG nét dày (Lucide, `strokeWidth 2.5`) đặt trong vòng tròn màu đậm, icon trắng, bóng trong `inset 0 -3px 0 rgba(0,0,0,.2)`. Emoji chỉ dùng phụ trợ trong nội dung, không làm icon chính của chức năng.

### 9.4 "Linh hồn" trợ lý
- Đầu màn hình chính: thẻ chào có avatar SVG "Cháu An Tâm" + lời chào theo buổi + tên người dùng + chấm xanh nhấp nháy "Đang sẵn sàng nghe bác nói".
- Nút micro trung tâm (Hero Voice): rộng hết khung, gradient `from-blue-700 to-indigo-800`, vòng sóng lan tỏa khi chờ, chuyển đỏ + cột sóng âm chuyển động khi đang nghe. Nghe xong tự đưa tới đúng chức năng; không hiểu thì hỏi lại nhẹ nhàng và chỉ xuống các thẻ.
- Trạng thái chờ: 3 chấm nảy + câu chữ ≥ 22px trên nền pastel.

### 9.5 Ảnh chia sẻ
- Thiệp có ≥ 3 mẫu nền vẽ bằng Canvas để chọn và xem trước ngay (ảnh thu nhỏ trong lưới 3 cột, mẫu đang chọn có vành `ring-4`). Đổi mẫu thì vẽ lại ngay, không phải tạo thơ lại.

### 9.6 Dải tin cậy
- Cuối màn hình chính dùng dải viên thuốc gọn (icon khóa + 1 dòng), không dùng khung nét đứt mờ nhạt. Nội dung phải **đúng sự thật** với cách app xử lý dữ liệu (ví dụ khi có gửi nội dung lên dịch vụ AI thì không ghi "không rời khỏi máy").

## 8. Checklist review trước khi bàn giao

- [ ] Không chữ nào < 20px (kiểm bằng DevTools/`grep text-sm|text-xs`).
- [ ] Mọi nút ≥ 64×64px, có chữ + icon.
- [ ] Mọi cặp màu ≥ 7:1.
- [ ] Không có menu ẩn, modal, `alert`.
- [ ] Không thuật ngữ kỹ thuật trong chuỗi hiển thị.
- [ ] Mỗi thao tác có phản hồi chữ + âm thanh.
- [ ] Dùng được trên điện thoại 360px, không cuộn ngang.
- [ ] Công cụ sàng lọc không có nhãn "an toàn"; có câu chốt gọi số thường.
- [ ] Nội dung y tế có khung miễn trừ phía trên + nút gửi người thân.
- [ ] Có thẻ hướng dẫn trước khi xin quyền micro/camera.
- [ ] Dưới micro có nút chọn nhanh; có ô dán + nút Dán.
- [ ] Không có trạng thái "sai/thất bại" với người dùng.
- [ ] Khoảng cách giữa 2 nút ≥ 20px; nút có rung + lún.
- [ ] Màn hình con có thanh Về màn hình chính cố định dưới.
- [ ] Có nút 2 tốc độ đọc; màn hình kết quả giữ sáng.
- [ ] App nằm trong khung 480px; trên máy tính có nền ngoài #EAE6DF.
- [ ] Thẻ chức năng pastel 3D, icon SVG trong vòng tròn; không còn ô trắng viền trơn.
- [ ] Huy hiệu, dải tin cậy không hứa hẹn quá sự thật.
