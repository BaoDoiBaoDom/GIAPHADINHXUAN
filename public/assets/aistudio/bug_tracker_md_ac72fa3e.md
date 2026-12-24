# BUG TRACKER — THEO DÕI LỖI

## 1. Danh sách lỗi
| Bug ID | Ngày | Mức độ | Mô tả | Module/file | Trạng thái | Ghi chú |
|---|---|---|---|---|---|---|
| BUG-001 | 2026-12-22 | HIGH | Thiếu thẻ đóng `</script>` cuối `Scripts_TreeV2.html` khiến `runProductionHealthCheck` báo `blocks=14, syntaxErrors=1 (#14: Unexpected token '<')` | `Scripts_TreeV2.html` | FIXED (chưa xác nhận lại log) | Đã gửi đoạn kết chuẩn, chờ chạy lại `runProductionHealthCheck` |
| BUG-002 | 2026-12 | MEDIUM | Sheet `KhoAnh` thiếu 4 cột Video V4 (`LoaiMedia`, `NguonMedia`, `Thumb_URL`, `ThoiLuong`) khiến `runPhaseVFullBackendCheck` báo `4/5 PASS` | Google Sheets `KhoAnh` / `VideoOps.gs` | CONFIRMED | Chưa xác nhận đã chạy `setupVideoV4Schema` |
| BUG-003 | 2026-12 | HIGH | Thanh công cụ Slideshow/Video bị Dynamic Island iPhone che khuất do Tailwind CDN ghi đè `.pt-safe` | `giapha-pwa/index.html`, `Index.html`, `Modals_Phase4.html`, `Modals_Video.html` | FIXED (chờ xác nhận cuối) | Đã vá bằng `!important` + `.pt-safe-bar` |
| BUG-004 | 2026-12 | MEDIUM | Cây 5 đời chế độ Đầy đủ bị tràn cắt thẻ bên trái, không kéo xem hết được | `Tab_Tree.html`, `giapha-pwa/index.html` | FIXED (chờ xác nhận) | Đã đổi sang `w-max min-w-full` + `.tree-row-0-grid` + `centerTreeViewport` |
| BUG-005 | 2026-12 | MEDIUM | Lỗi hiển thị chuỗi `<?!= include('TreeV2_View'); ?>` thô trên Web khi đặt lồng trong `Tab_Tree.html` | `Tab_Tree.html`, `Index.html`, `TreeV2_View.html` | FIXED (chờ xác nhận) | Đã chuyển `include` ra tệp gốc `Index.html` |
| BUG-006 | 2026-12 | LOW | `Phase4Ops.gs` thiếu `'PHAN_3'` khi lưu Lịch sử Dòng họ | `Phase4Ops.gs` | FIXED (chờ xác nhận) | Đã bổ sung `normalizeHistoryPartCode_` ở Đợt X1 |

## 2. Chi tiết lỗi đang mở / cần xác minh
### BUG-001 — Lỗi cú pháp `#14: Unexpected token '<'` khi biên dịch HTML
- **Môi trường:** Apps Script Editor (`runProductionHealthCheck`)
- **Phiên bản:** `V6.2`
- **Mức độ:** HIGH (chặn phát hành Web App `V6.2`)
- **Log (đã loại bỏ bí mật):** `[WARN] 3. Biên dịch HTML & Cú pháp JavaScript giao diện | blocks=14, syntaxErrors=1, strayScriptlet=false, tempPerfLog=false (#14: Unexpected token '<')`
- **Nguyên nhân gốc:** Thiếu dòng đóng `</script>` ở cuối `Scripts_TreeV2.html` làm dính liền sang thẻ `<script>` mở của `Scripts.html`.
- **Phương án sửa:** Bổ sung đủ `}; }; </script>` ở cuối `Scripts_TreeV2.html`, lưu và chạy lại `runProductionHealthCheck` xác nhận `blocks=15, syntaxErrors=0` (`7/7 PASS`).

### BUG-002 — Thiếu 4 cột Video V4 trên bảng `KhoAnh`
- **Môi trường:** Google Sheets thực tế (`runPhaseVFullBackendCheck`)
- **Mức độ:** MEDIUM
- **Log:** `[FAIL] 5. Schema thực tế KhoAnh (+5 cột) & bảng MauKhuonMat | Thiếu cột KhoAnh: LoaiMedia, NguonMedia, Thumb_URL, ThoiLuong | MauKhuonMat=0 mẫu`
- **Nguyên nhân gốc:** Chưa chạy hàm khởi tạo `setupVideoV4Schema` trong `VideoOps.gs`.
- **Phương án sửa:** Chạy `setupVideoV4Schema()` 1 lần trong Apps Script Editor, sau đó chạy lại `runPhaseVFullBackendCheck()` xác nhận `5/5 PASS`.

## 3. Vấn đề kỹ thuật đã biết / Rủi ro dài hạn
| Vấn đề | Rủi ro | Workaround hiện tại | Kế hoạch |
|---|---|---|---|
| Tailwind Play CDN biên dịch CSS lúc chạy | Tốn 150–400ms CPU trên điện thoại yếu; có thể ghi đè utility nội tuyến | Dùng `!important` cho các lớp Safe-Area | Cân nhắc build CSS tĩnh cho PWA ở giai đoạn sau |
| Chuẩn hóa Mộ phần hàng loạt không có nút Rollback 1 chạm | Đổi tên nhầm nhiều hồ sơ cùng lúc | Bắt buộc xem bảng Dry-run + ghi `AuditLog` + có `backupDatabaseDaily` | Giữ quy trình xác nhận 2 bước |