# FUNCTION CATALOG — DANH MỤC FILE, HÀM VÀ CHỨC NĂNG

## 1. Quy ước trạng thái
- `EXISTS`: Đã xác minh trực tiếp trong mã nguồn.
- `TESTED`: Đã có bằng chứng chạy kiểm thử thực tế (log/ảnh chụp).
- `PROPOSED`: Đề xuất, chưa triển khai.
- `DEPRECATED`: Không nên dùng mới.
- `REMOVED`: Đã xóa.

## 2. Danh mục hàm Backend trọng yếu (đã xác minh)
| Hàm | File | Mục đích | Quyền cần có | Trạng thái |
|---|---|---|---|---|
| `doPost`, `dispatchApiGatewayRequest_`, `resolveAllowedApiHandler_` | `ApiGateway.gs` | Cổng API JSON cho PWA/APK theo whitelist tĩnh | Theo từng handler | `TESTED` (log `12/12`, chặn bảo trì `true`) |
| `getFamilySharedPhotoLibrary` | `PhotoDedup.gs` | Đọc Thư viện toàn họ (0 MB), lọc bỏ Video, tuân thủ quyền xem | `NGUOI_DUNG+` | `EXISTS` (đã cập nhật W1) |
| `getFamilyHistory`, `saveHistorySection` | `Phase4Ops.gs` | Đọc/Lưu Lịch sử Dòng họ hỗ trợ đủ `LOI_TUA`, `PHAN_1`..`PHAN_3` | Đọc: Công khai / Lưu: `QUAN_LY+` | `EXISTS` (đã vá `PHAN_3` ở X1) |
| `reviewEditProposal` | `AdminOps.gs` | Duyệt/Từ chối đề xuất chỉnh sửa trường cấu trúc (`CHINH_SUA`) | `QUAN_LY+` | `EXISTS` |
| `getTrashItems`, `restoreFromTrash`, `purgeTrashItem` | `AdminOps.gs` | Xem, khôi phục & xóa vĩnh viễn Thùng rác 30 ngày + dọn Drive/R2/Face AI | `ADMIN` | `EXISTS` (đã nâng cấp X3) |
| `getAuditLogs`, `rollbackAuditLog` | `AdminOps.gs` | Xem lịch sử chỉnh sửa & khôi phục thay đổi có kiểm tra xung đột | `QUAN_LY+` (xem của mình: chủ HS) | `EXISTS` |
| `computePatrilinealBranches_` | `AdminOps.gs` | Thống kê phân nhánh gia đình tách Tổ tiên đã mất (bất biến #14) | Nội bộ | `TESTED` (log `373/373`) |
| `standardizeBurialLocations`, `splitBurialField_` | `BurialOps.gs` | Chạy thử (Dry-run) & chuẩn hóa hàng loạt tên Nghĩa trang (giữ tọa độ riêng) | `QUAN_LY+` | `EXISTS` (mới ở Y2a, chưa có log test) |
| `setupVideoV4Schema` | `VideoOps.gs` | Tạo 4 cột Video trên bảng `KhoAnh` | IDE Owner / Admin | `EXISTS` (chưa chạy trên Sheets thật) |
| `runProductionHealthCheck` | `MigrationBackup.gs` | Kiểm tra sức khỏe 7 hạng mục toàn hệ thống | IDE Owner / Admin | `TESTED` (lần cuối `6/7 PASS`) |

## 3. Danh mục giao diện & Mô-đun Frontend (Web + PWA)
| Màn hình / Mô-đun | File Web | File PWA | Trạng thái |
|---|---|---|---|
| Trang chủ, Lọc 2 lớp, Bảng Đời, Slide tin vui | `Tab_Home.html`, `Scripts_Profile.html` | `index.html`, `js/app.js`, `js/alertsPwa.js` | `EXISTS` (phân trang `+36`/`+40`) |
| Hồ sơ chi tiết, Nguồn gốc Nội ⇄ Ngoại, Sao chép Zalo | `Tab_Profile.html`, `Scripts_Profile.html`, `Scripts_X4.html` | `index.html`, `js/app.js`, `js/x4ToolsPwa.js` | `EXISTS` (đã tối ưu Y1, Y3) |
| Cây 5–7 đời (Chế độ chính) | `Tab_Tree.html`, `Scripts.html` | `index.html`, `js/app.js`, `js/kinship.js` | `EXISTS` (đã chuẩn trục Z1) |
| Cây các đời mới (Song song) | `TreeV2_View.html`, `Scripts_TreeV2.html` | `index.html`, `js/treeV2Pwa.js` | `EXISTS` (chờ xác nhận vá `</script>` & test) |
| Xưng hô 7 tầng (27 ca) | `Index.html`, `Scripts.html` | `index.html`, `js/kinship.js` | `EXISTS` |
| Thống kê 3 tầng & Thống kê Thẻ | `Tab_Stats.html`, `Scripts_Stats.html` | `index.html`, `js/app.js`, `js/x4ToolsPwa.js` | `EXISTS` |
| Danh bạ & Chuẩn hóa Mộ phần | `Modals_X4.html`, `Modals_V45.html`, `Scripts_X4.html` | `index.html`, `js/x4ToolsPwa.js` | `EXISTS` |
| Kho ảnh 3 phân khu, Đổi Avatar/Bìa 3 tab, Tải 2 bước, Slideshow gọn | `Tab_Profile.html`, `Modals_Phase4.html`, `Scripts_Phase4.html` | `index.html`, `js/photoPwa.js` | `EXISTS` |
| Cảnh báo 3 tab, `.ics`, Web Push & CRUD Sự kiện | `Drawer_Alerts.html`, `Scripts_Alerts.html` | `index.html`, `js/alertsPwa.js`, `js/x4ToolsPwa.js` | `EXISTS` |

## 4. Trigger tự động (đã xác minh qua log `runProductionHealthCheck`)
| Tên Trigger | Loại | Mục đích | Trạng thái |
|---|---|---|---|
| `sendDailyAlertDigest` | Time-driven | Gửi Email tóm tắt buổi sáng | `TESTED` (đang kích hoạt) |
| `backupDatabaseDaily` | Time-driven | Sao lưu toàn bộ Google Sheets hằng ngày | `TESTED` (đang kích hoạt) |
| `flushProfileViewsHourly` | Time-driven | Ghi lượt xem hồ sơ theo giờ | `TESTED` (đang kích hoạt) |
| `monitorSmsGatewayHealth` | Time-driven | Giám sát sức khỏe Trạm SMS | `TESTED` (đang kích hoạt) |
| `archiveOldAuditLogs` | Time-driven | Lưu trữ Nhật ký cũ theo tháng | `TESTED` (đang kích hoạt) |
| `dispatchScheduledPushNotifications` | Time-driven | Đẩy Web Push nền theo khung giờ | `TESTED` (đang kích hoạt) |

## 5. Chức năng đã loại bỏ / Dọn mã thừa
- `hoverCard` & `mobilePreview` DOM overlay cũ trên Web (`Index.html`) -> `REMOVED` (hợp nhất vào `treeQuickSheet`).
- `dashboardFilter`, `dashboardMembers` & 5 hàm tải ảnh đời V3 trong `Scripts.html` -> `REMOVED`.
- 5 hàm tải ảnh trùng lặp trong `giapha-pwa/js/mobileOps.js` -> `REMOVED` (đã chuyển trọn sang `photoPwa.js`).