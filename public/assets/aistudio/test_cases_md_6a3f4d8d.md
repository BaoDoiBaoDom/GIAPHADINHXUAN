# TEST CASES — KỊCH BẢN KIỂM THỬ

## 1. Thông tin kiểm thử
- **Dự án:** Đinh Xuân Tộc Phả
- **Phiên bản mục tiêu:** `V6.2.0` (Web GAS & PWA `v68`)
- **Ngày cập nhật:** 2026-12-22
- **Nguyên tắc:** Tuyệt đối không đánh dấu `PASS` nếu chưa có bằng chứng chạy thực tế.

## 2. Kịch bản kiểm thử Backend (Apps Script Editor)
| Test ID | Hàm / Module | Kết quả mong đợi | Trạng thái | Bằng chứng gần nhất |
|---|---|---|---|---|
| TC-BE-01 | `runProductionHealthCheck()` (`MigrationBackup.gs`) | `7/7 PASS`, `blocks=15`, `syntaxErrors=0`, `strayScriptlet=false`, `vòng lặp=0`, `373/373` | **FAIL** (6/7) | Log 15:46:36 báo lỗi #14 thiếu `</script>` ở `Scripts_TreeV2.html` |
| TC-BE-02 | `setupVideoV4Schema()` + `runPhaseVFullBackendCheck()` | `5/5 PASS`, đủ 4 cột Video trên `KhoAnh` | **FAIL** (4/5) | Log 21:38:15 báo thiếu 4 cột Video; chưa có log sau khi chạy `setupVideoV4Schema` |
| TC-BE-03 | `verifyPhotoW1ReadOnly()` (`PhotoDedup.gs`) | `2/2 PASS` (lọc Video & chặn Khách gọi Thư viện toàn họ) | `NOT RUN` | Chưa có log từ người dùng |
| TC-BE-04 | `verifyPhaseX1BackendReadOnly()` (`Phase4Ops.gs`) | `PASS` (giữ nguyên `PHAN_3`) | `NOT RUN` | Chưa có log từ người dùng |
| TC-BE-05 | `verifyPhaseX3TrashCleanupReadOnly()` (`AdminOps.gs`) | `2/2 PASS` (dọn R2/Drive/Face AI, bảo vệ link ngoài) | `NOT RUN` | Chưa có log từ người dùng |
| TC-BE-06 | `verifyBurialY2ReadOnly()` (`BurialOps.gs`) | `3/3 PASS` (tách địa danh/Maps, kiểm định pin, ApiGateway) | `NOT RUN` | Chưa có log từ người dùng |

## 3. Kịch bản kiểm thử tự động Frontend (Web & PWA)
| Test ID | Lệnh kiểm thử | Kết quả mong đợi | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| TC-WEB-01 | `window.runGiaPhaUiTest()` (Console `userHtmlFrame`) | `17/17 PASS`, `0 template bất thường` | `NOT RUN` | Chưa chạy trên bản `V6.2` |
| TC-WEB-02 | Nút *Tự kiểm thử hệ thống* (`runInAppSelfTest()`) | `17/17` UI + Server checks `PASS` | `NOT RUN` | Chưa chạy trên bản `V6.2` |
| TC-PWA-01 | `window.runGiaPhaPwaTest()` (Console `top` hoặc Modal Tài khoản) | `10/10 PASS`, `Template lỗi=0`, `Z1: 2/2`, `Cây mới Z3-Z4: 4/4` | `NOT RUN` | Chưa chạy trên bản `v68` |

## 4. Kịch bản kiểm thử thủ công trọng yếu (Nghiệm thu `V6.2`)
| Test ID | Hạng mục | Các bước kiểm tra | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| TC-UI-01 | Safe-Area iPhone (Slideshow/Video/Lightbox) | Mở ảnh có >15 người gắn thẻ trên iPhone PWA | Thanh trên 4 nút (`▶`, `Gắn`, `⋮`, `× Đóng`) nằm dưới đồng hồ; danh sách tên thu gọn 1 dòng | `NOT RUN` (bản W1+) |
| TC-UI-02 | Đổi Avatar / Ảnh bìa 3 tab & Tải ảnh 2 bước | Bấm camera Avatar/Bìa; bấm `+ Ảnh` (Web & PWA) | Mở đúng 3 tab (không lẫn Video); Tải ảnh chỉ hiện cấu hình sau khi chọn tệp | `NOT RUN` |
| TC-UI-03 | Cây 5 đời chống tràn trái & chuẩn trục | Mở hồ sơ có 4 anh/chị/em ở chế độ Đầy đủ | Tự căn giữa Trung tâm, kéo hết trái không cắt chữ, trục dọc thẳng tâm | `NOT RUN` |
| TC-UI-04 | Cây các đời mới (Song song) | Chuyển sang `Cây các đời [Mới]` trên PC & iPhone | Mở từ 2 đời trên, kéo 1 ngón / chụm 2 ngón mượt, đổi Dọc/Ngang, `+1 đời`, tô sáng tìm kiếm, tải lại trang giữ đúng tùy chọn | `NOT RUN` |
| TC-UI-05 | Cột Nguồn gốc (Nội ⇄ Ngoại & Thu gọn mobile) | Xem hồ sơ Đời 14 trên iPhone & PC; bấm `Bên ngoại` | Mobile tự gập còn Đời 1 + nút xem thêm + 3 đời cuối (PC hiện đủ); bấm `Bên ngoại` thay thế tại chỗ | `NOT RUN` |
| TC-UI-06 | Danh bạ & Chuẩn hóa Mộ phần (Quản lý+) | Mở Tab 5 -> Danh bạ Mộ phần -> Gom Nghĩa trang -> Chuẩn hóa -> Dry-run | Bảng Dry-run hiện đúng Trước/Sau, giữ nguyên link Maps riêng từng mộ | `NOT RUN` |
| TC-UI-07 | Bảo mật phân quyền | Thử chế độ Khách xem Hồ sơ, Thư viện toàn họ, Chuẩn hóa Mộ phần, CRUD Sự kiện | Ẩn SĐT/CCCD/Gmail người sống; ẩn toàn bộ nút Quản trị/Sửa | `NOT RUN` |