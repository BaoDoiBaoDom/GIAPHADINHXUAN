# CHANGELOG — LỊCH SỬ THAY ĐỔI

Mọi thay đổi được ghi theo định dạng `YYYY-MM-DD`. Trạng thái triển khai và kiểm thử phản ánh đúng bằng chứng thực tế.

## [6.2.0] - 2026-12-22 (Giai đoạn Z: Nâng cấp Cây 5 đời & Cây các đời mới song song)
### Added
- **Cây các đời mới chạy song song** trên Web (`Scripts_TreeV2.html`, `TreeV2_View.html`) và PWA (`giapha-pwa/js/treeV2Pwa.js`, `giapha-pwa/index.html`):
  - Bố cục Tidy Tree 2 hướng (**Dọc** & **Ngang**), vẽ mạch nối **SVG Bezier** bằng `createElementNS`.
  - Gốc mặc định truy ngược 2 đời trên tính từ hồ sơ đang xem, trải xuống 4–5 đời.
  - Kéo thả 2 chiều (Pan), thu phóng 35%–150% (Zoom / Pinch 2 ngón / Fit), nút `+1 đời`, tìm & tô sáng tuyến huyết thống, lưu tùy chọn theo thiết bị (`localStorage`).
- Bộ tự kiểm thử `runTreePhaseZ1SelfTest`, `runTreeV2WebSelfTest` (Web 17 mục) và `runTreePhaseZ1PwaSelfTest`, `runTreeV2PwaSelfTest` (PWA 10 mục).

### Fixed
- **Đợt Z1:** Chuẩn hóa trục đối xứng Đời 0 (`.tree-row-0-grid`), ẩn Đời -3 khi không có dữ liệu, gọn 1 cột Đời -1 khi chế độ Khách chỉ có 1 phụ huynh, nới ngưỡng `checkTreeOverflow` cho PC rộng, đồng bộ thu gọn 3+3 anh/em & 5 con ở chế độ Đầy đủ PWA, dọn overlay chết `hoverCard`/`mobilePreview`.
- Sửa lỗi nhúng lồng `<?!= include('TreeV2_View'); ?>` bằng cách chuyển ra tệp gốc `Index.html`.

### Tests & Deployment Status
- **Tests performed:** `runProductionHealthCheck` báo `6/7 PASS` (lỗi thiếu `</script>` cuối `Scripts_TreeV2.html`, đã hướng dẫn sửa).
- **Tests not performed:** Chưa có log xác nhận `7/7 PASS` sau khi sửa `Scripts_TreeV2.html`; chưa chạy `window.runGiaPhaUiTest()` (`17/17`) và `window.runGiaPhaPwaTest()` (`10/10`) trên bản `V6.2`.
- **Deployment status:** Chưa xác nhận triển khai Production (`v68` PWA / `/exec` Web).

---

## [6.1.0] - 2026-12 (Giai đoạn Y: Cây 5 đời, Nguồn gốc, Chuẩn hóa Mộ phần & Vá 5 lỗi logic)
### Added
- **Đợt Y2 (`BurialOps.gs`, `Scripts_X4.html`, `Modals_X4.html`, `x4ToolsPwa.js`):** Chế độ *Gom theo Nghĩa trang*, công cụ *Chuẩn hóa & Gộp trùng tên Nghĩa trang* có Dry-run (giữ nguyên link Maps/GPS riêng, tùy chọn gắn Maps chung), gợi ý `<datalist>` khi nhập `NoiAnTang`.
- **Đợt Y1:** Tự căn giữa người Trung tâm trên Cây 5 đời (`centerTreeViewport`), đổi tại chỗ *Bên Nội ⇄ Bên Ngoại* & thu gọn thông minh chuỗi Nguồn gốc (>= 6 đời) trên điện thoại.

### Fixed
- **Đợt Y1:** Vá lỗi cắt thẻ bên trái trên Cây 5 đời (`w-max min-w-full`).
- **Đợt Y3:** Chặn đẩy Video vào hàng đợi Proxy ảnh Web (`Scripts_Phase4.html`); ưu tiên đọc `proxyImageCache` ở `getAvatarUrl`/`getPhotoThumbUrl` PWA (`app.js`); hiển thị `NoiAnTang` độc lập trên Hồ sơ PWA; đồng bộ nhãn `Chưa xếp Album` & `Gỡ video chụp chung` trong Modal Video; nâng `runInAppSelfTest` Web.

### Deployment status
- Đã hoàn thành mã nguồn; `CHƯA XÁC MINH` bằng chứng log chạy từng bài test Y2–Y3 trên môi trường thật.

---

## [6.0.0] - 2026-12 (Giai đoạn X: Đồng bộ, Hiệu năng, Dọn mã & 4 Tiện ích mở rộng)
### Added
- **Đợt X4 (`Scripts_X4.html`, `Modals_X4.html`, `x4ToolsPwa.js`):** Sao chép tóm tắt hồ sơ gửi Zalo, Danh bạ Mộ phần & Chỉ đường Maps (Tab 5 + Modal Lịch Giỗ), Thống kê theo Thẻ Tab 5 PWA, CRUD Sự kiện dòng họ trên PWA (Quản lý/Admin).

### Changed & Optimized
- **Đợt X2:** Bộ đệm kết xuất 9 phép tính trên Tab Hồ sơ Web (`Scripts_Profile.html`); phân trang DOM `+36` trên Trang chủ Web (`Tab_Home.html`); gỡ `preloadAllDriveImages()` sang proxy gom lô 60ms theo nhu cầu (`Scripts.html`).
- **Đợt X3:** Dọn mã chết đời V3 trong `Scripts.html` và 5 hàm ảnh trùng trong `mobileOps.js`; nối dọn Cloudflare R2, thumbnail Drive & `MauKhuonMat` khi xóa vĩnh viễn trong `AdminOps.gs`.

### Fixed
- **Đợt X1:** Vá thiếu `'PHAN_3'` trong `Phase4Ops.gs`; vá trùng `:class` Modal 4E (`Modals_Phase4.html`); thống nhất click Avatar = phóng to ảnh; vá reset trạng thái Slideshow trong `Scripts_Video.html` & `videoPwa.js`.

---

## [5.9.3] - 2026-12 (Giai đoạn W: Tối ưu Kho ảnh & Video + Safe-Area iOS)
### Added & Fixed
- **Vá iPhone Safe-Area (`V5.9.1`):** Thêm `!important` cho `.pt-safe`/`.pb-safe` và `.pt-safe-bar`/`.pb-safe-bar` để Tailwind CDN không ghi đè, giữ thanh công cụ Slideshow/Video/Lightbox luôn nằm dưới Dynamic Island.
- **Đợt W1–W3:** Tinh gọn Slideshow (gom nút chỉnh sửa vào menu `⋮`, thu gọn danh sách >= 4 người gắn thẻ), tách hộp thoại Đổi Avatar/Ảnh bìa 3 tab chuyên biệt, thiết kế Tải ảnh 2 bước gọn gàng, khóa quyền `NGUOI_DUNG+` & lọc sạch Video khỏi `getFamilySharedPhotoLibrary`, chuẩn hóa 3 tên gọi (`Chưa xếp Album`, `Ảnh chụp chung`, `Thư viện toàn họ (0 MB)`).