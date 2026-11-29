# Backend (tùy chọn) cho Thử Thách Gia Đình

Bản Family 2.0 chạy **không cần backend**: mọi dữ liệu nằm trong trình duyệt của từng máy (localStorage + IndexedDB). Điều đó đủ cho một gia đình dùng chung **một** điện thoại/máy tính bảng, nhưng có 3 giới hạn không thể vá ở frontend:

| Cần gì | Vì sao frontend tĩnh không làm được | Giải pháp |
|---|---|---|
| Phân quyền thật | Ai mở DevTools cũng sửa được localStorage, kể cả quyền và điểm | Supabase Auth + Row Level Security (`supabase-schema.sql`) |
| Đồng bộ nhiều máy (mã gia đình thật sự hoạt động) | GitHub Pages chỉ phục vụ file tĩnh, không có cơ sở dữ liệu chung | Bảng `families`, `members`… + Supabase Realtime |
| Sổ điểm không thể gian lận | Giao dịch ghi từ trình duyệt thì trình duyệt cũng xóa được | Hàm `approve_assignment()` chạy trên máy chủ, sổ điểm chỉ ghi thêm, `idem_key` unique |
| AI thật không lộ API key | Key đặt trong frontend = công khai | `ai-proxy-worker.js` (Cloudflare Worker giữ key) |

## 1. Bật AI qua proxy (5 phút, miễn phí)

```bash
npm i -g wrangler
wrangler login
wrangler deploy backend/ai-proxy-worker.js --name ttgd-ai
wrangler secret put GEMINI_KEY        # dán key từ https://aistudio.google.com/apikey
```

Sửa `ALLOW_ORIGIN` trong worker cho đúng tên miền GitHub Pages của bạn. Trong app: **Quản lý → Trợ lý AI → "AI qua máy chủ trung gian"**, dán địa chỉ `https://ttgd-ai.<tài-khoản>.workers.dev`, tích ô đồng ý gửi yêu cầu ẩn danh. App chỉ gửi nhóm tuổi, chủ đề, mục tiêu, mức khó. Lỗi hoặc quá 12 giây thì app tự quay về thư viện có sẵn.

## 2. Lộ trình lên Supabase (bản đồng bộ)

1. Tạo project Supabase, chạy `supabase-schema.sql` trong SQL Editor.
2. Bật Auth (email OTP hoặc Google). Mỗi người lớn có tài khoản; trẻ nhỏ là `members` không có `user_id`, dùng máy của bố mẹ.
3. Storage bucket `family-media` (private), đường dẫn `{family_id}/...`, policy chỉ thành viên gia đình đọc được. Ảnh của trẻ **không** để public.
4. Viết lớp `js/sync.js` thay `S.mutate()` bằng gọi Supabase; giữ nguyên `domain.js` để kiểm tra phía trình duyệt (phản hồi nhanh), còn máy chủ kiểm tra lần cuối.
5. Nhập dữ liệu cũ: dùng **Quản lý → Tải bản sao lưu** (JSON có cả ảnh) làm nguồn import.

Ước tính: 3–5 ngày công cho bản đồng bộ tối thiểu (auth, families, tasks, điểm, realtime).
