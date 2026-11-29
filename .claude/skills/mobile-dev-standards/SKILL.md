---
name: mobile-dev-standards
description: Chuẩn phát triển ứng dụng di động (rút từ giáo trình Lập trình ứng dụng di động, PTIT 2019, chuyển sang PWA) — đặc điểm thiết bị, vòng đời trang, nút Quay lại, lưu trữ cục bộ/offline, hiệu năng-pin-mạng, kiểm thử và đóng gói. Dùng khi dựng, review hoặc kiểm thử một web app/PWA chạy trên điện thoại.
---

# Mobile Dev Standards (PWA)

Nguồn: giáo trình *Lập trình ứng dụng cho các thiết bị di động* (Học viện CNBCVT, 2019 — Android/Java).
Sách viết cho Android native; skill này chỉ giữ **nguyên lý** áp dụng được cho PWA và ghi rõ phần không áp dụng.
Mục ghi *(bổ sung)* là chuẩn web hiện hành, sách không đề cập hoặc chỉ nêu tên.

## 1. Đặc điểm thiết bị di động → hệ quả thiết kế (sách mục 1.1.4)

| Đặc điểm (sách) | Hệ quả bắt buộc trong PWA |
|---|---|
| Màn hình nhỏ, nhiều kích cỡ | Mobile-first, kiểm tra ở 375px (iPhone SE) và ~412px (Android); không cuộn ngang; khung nội dung tối đa ~480px trên máy tính bảng/desktop |
| RAM/CPU yếu hơn máy tính | Tách mã theo màn hình (`React.lazy`), bundle trang chủ gọn; tải sẵn khi máy rảnh (`requestIdleCallback`) |
| Mạng hạn chế, băng thông thấp | App shell precache (service worker); mọi tính năng không cần AI phải chạy offline; nén ảnh trước khi gửi; hủy request khi rời trang |
| "Thời gian phục hồi ngắn", app luôn bị gián đoạn | Xử lý theo **vòng đời** (mục 2): lưu ngay khi bị ẩn, khôi phục đúng chỗ khi mở lại |
| Pin giới hạn | Tắt micro/đọc to/wakeLock khi trang ẩn; không polling; không animation vô hạn ngoài màn hình đang xem |
| Nhập liệu đa dạng (chạm, bàn phím ảo, giọng nói) | Luôn có ≥ 2 đường nhập (giọng nói + gõ/chọn nhanh); bàn phím ảo không che nút chính |

## 2. Vòng đời: Activity Android → Page Lifecycle (sách mục 2.1)

Sách: hệ điều hành **tự giải phóng tiến trình nền không báo trước** (thứ tự ưu tiên Active > Visible > Service > Background > Empty). Trên điện thoại, trình duyệt cũng giết tab nền y như vậy.

| Android (sách) | PWA tương đương | Việc phải làm |
|---|---|---|
| `onCreate` | Khởi động app (mount) | Đọc trạng thái đã lưu: màn hình đang dở (`history.state`), bản nháp |
| `onPause` / `onStop` | `visibilitychange` → `hidden` | Ngừng `speechSynthesis`, `abort()` micro, nhả wakeLock, **ghi nháp ngay** (không chờ debounce) |
| `onDestroy` (có thể không bao giờ được gọi) | `pagehide` | Hủy fetch AI đang chạy. **Không dùng `beforeunload`/`unload`** (không chạy trên mobile, phá bfcache) |
| `onRestart` / `onResume` | `pageshow` (`persisted`) / `visible` | Xin lại wakeLock nếu đang xem kết quả; không tự đọc to kết quả đến lúc trang ẩn |
| `onSaveInstanceState` | `localStorage` nháp có hạn (TTL) | Ô nhập dài (tin nhắn nghi lừa đảo, lời nhắn) dùng hook `useDraft` |
| Activity stack + nút Back | `history.pushState` mỗi màn hình + `popstate` | Nút Quay lại của Android về trang chủ, **không thoát app**; nút "Về màn hình chính" gọi `history.back()` |

Quy tắc: gom listener vào một module (`lib/lifecycle.ts`: `onPageHidden`, `onPageLeave`), hook nào giữ tài nguyên thì tự đăng ký và tự hủy.

## 3. Lưu trữ dữ liệu cục bộ (sách mục 2.4)

| Android (sách) | PWA | Dùng khi |
|---|---|---|
| SharedPreferences (key-value, cài đặt cỡ chữ…) | `localStorage` bọc try/catch | Cài đặt, cờ đã xem hướng dẫn, nháp ngắn |
| File bộ nhớ trong | Cache Storage | Tài nguyên app (SW precache), dữ liệu chia sẻ từ Share Target |
| SQLite | IndexedDB | Khi > ~2MB hoặc cần truy vấn/nhiều ảnh. Dưới ngưỡng đó `localStorage` + giới hạn số mục là đủ |
| File bộ nhớ ngoài (thẻ SD, ai cũng đọc được) | Không có | — |
| Content Provider (chia sẻ dữ liệu giữa app) | Web Share / Share Target | Gửi/nhận qua Zalo |

- Sách: dữ liệu trong bộ nhớ trong "bị xóa khi gỡ app". Web còn tệ hơn: trình duyệt có thể **tự xóa** khi máy đầy bộ nhớ, Safari xóa dữ liệu site không dùng 7 ngày (trừ PWA đã cài). → Gọi `navigator.storage.persist()` khi đang chạy dạng đã cài; giới hạn số mục; ảnh lưu bản thu nhỏ; khi đầy thì bỏ mục cũ chứ không báo lỗi.
- Không lưu dữ liệu nhạy cảm (mật khẩu, OTP, số tài khoản) ở dạng thô.

## 4. Giao diện & sự kiện (sách mục 2.3)

- Sách: View/ViewGroup + layout XML, đơn vị `dp`; sự kiện xử lý theo hàng đợi FIFO (`onClick`, `onLongClick`, `onFocusChange`, `onKey`).
- PWA: component + Tailwind; đơn vị CSS px ≈ dp. Chuẩn kích thước cụ thể cho người cao tuổi lấy từ skill **senior-friendly-ui** (chữ ≥ 20px, vùng chạm ≥ 64px, khoảng cách ≥ 20px).
- `onLongClick` → nhấn giữ (pointer events) chỉ dùng khi có lựa chọn thay thế bằng bấm thường (chế độ "bấm để nói").
- Không làm việc nặng trong handler (sách: luồng UI chặn → treo app). Việc nặng (vẽ Canvas, nén ảnh, gọi mạng) chạy async, hiện trạng thái đang xử lý ngay trong 100ms.
- Bàn phím ảo: ô nhập không tự focus khi mở màn hình (sách cảnh báo EditText tự giữ con trỏ làm tràn layout).

## 5. Hiệu năng, pin, mạng, bảo mật

| Hạng mục | Chuẩn | Đo bằng |
|---|---|---|
| Mở app trên máy yếu | FCP ≤ 3s ở CPU chậm 4× | `npm run test:mobile` |
| Mở 1 màn hình | ≤ 1s từ lúc chạm | `npm run test:mobile` |
| Bundle trang chủ *(bổ sung)* | ≤ ~200KB JS (chưa gzip); SDK AI nặng tách chunk lazy | output `vite build` |
| Mạng | Timeout 30s, retry 1 lần, hủy khi rời trang; không cache response AI | code review |
| Pin | Không chạy mic/đọc/wakeLock khi trang ẩn | `npm run test:mobile` (kiểm tra ngừng đọc) |
| Bảo mật *(sách chỉ nêu "kiểm thử bảo mật", không hướng dẫn)* | Không key/token trong URL hay bundle phát hành (đi qua proxy); HTTPS bắt buộc; xin quyền micro/camera ngay lúc cần, có màn hình giải thích trước; tắt micro khi trang ẩn | code review |

## 6. Kiểm thử (sách mục 1.3.5)

Sách chia 2 khâu: **kiểm thử nội bộ** (chức năng, hiệu năng, bảo mật, thói quen người dùng) và **UAT** qua kho ứng dụng. PWA không qua kho duyệt → tự làm cả hai:

1. Tĩnh: `npm run typecheck` → `npm run lint` → `npm run build` (sạch, không cảnh báo).
2. Giao diện di động tự động: `npm run preview` rồi `npm run test:mobile` (`scripts/mobile-ui-check.mjs`, Playwright, Pixel 7 + iPhone SE): cỡ chữ, vùng chạm, cuộn ngang, tốc độ, nút Quay lại, trang ẩn → ngừng đọc, khôi phục nháp + màn hình, offline, lỗi JS. Thoát mã 1 nếu có mục chưa đạt.
3. Thiết bị thật (thói quen người dùng ≈ UAT): 1 Android + 1 iPhone, cài lên màn hình chính; thử chuyển sang Zalo giữa chừng, khóa màn hình, bật chế độ máy bay, xoay ngang; nhờ 1 người lớn tuổi dùng thử không hướng dẫn.

## 7. Đóng gói & phân phối (sách mục 1.3.6, 1.8.4)

| Android (sách) | PWA |
|---|---|
| Build ra `.apk`, cài qua kho | `vite build` ra thư mục tĩnh + `manifest.webmanifest` + service worker; deploy HTTPS (Netlify/Vercel/Cloudflare Pages) |
| `AndroidManifest.xml` khai báo activity, quyền | Web manifest: `name`, `icons` 192/512 maskable, `display: standalone`, `share_target` |
| Kho kiểm duyệt trước khi phát hành | Tự kiểm (mục 6) trước mỗi lần deploy |
| Cập nhật qua kho | SW `registerSW({ immediate: true })`; precache theo hash nên bản mới tự thay |
| Muốn lên Google Play | Bọc PWA bằng Trusted Web Activity (Bubblewrap) — chỉ khi thật cần |

## 8. Không áp dụng cho PWA (bỏ qua khi đọc sách)

- Java, Dalvik/ART, Android Studio, emulator AVD, breakpoint IDE (thay bằng Chrome DevTools + remote debugging `chrome://inspect`).
- Service/Broadcast Receiver chạy nền lâu dài: web không có (chỉ Push/Background Sync hạn chế).
- SMS, gọi điện tự động, Wi-Fi/Bluetooth API, cảm biến thô (sách chương 3): web chỉ có `tel:` link, Web Bluetooth (không có trên iOS), DeviceMotion hạn chế — không dựa vào.
- Fragment, Intent tường minh: thay bằng component + state/route.
- Framework đa nền tảng Xamarin/C# (sách chương 4): PWA vốn là dạng "web-app" đa nền tảng mà sách mô tả ở 4.1.2; điểm yếu sách nêu ("không chạy offline") đã được service worker khắc phục.

## 9. Checklist trước khi báo xong

- [ ] Trang ẩn: không còn tiếng đọc, mic tắt, nháp đã lưu
- [ ] Nút Quay lại Android về trang chủ, không thoát app
- [ ] Bị giết tab → mở lại đúng màn hình, còn chữ đã nhập
- [ ] Mất mạng: app mở được, tính năng offline dùng được, tính năng AI báo rõ cần mạng
- [ ] `npm run test:mobile` đạt 100%
- [ ] Màn hình mới được lazy-load và có trạng thái đang mở
