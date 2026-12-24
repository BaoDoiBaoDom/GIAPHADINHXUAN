# KIẾN TRÚC HỆ THỐNG — PROJECT ARCHITECTURE
**Dự án:** Đinh Xuân Tộc Phả (`v5.0.0-RC1`)  
**Ngày cập nhật:** 23/12/2026  

---

## 1. Sơ đồ kiến trúc tổng thể

```text
+---------------------------------------------------------------------------+
|                         NGƯỜI DÙNG DÒNG HỌ ĐINH XUÂN                      |
|      [ Máy tính / Web ]      [ Máy tính bảng ]      [ Điện thoại PWA ]    |
+------------------------------------+--------------------------------------+
                                     |
         +---------------------------+---------------------------+
         | (Bản mới v5.0 — Cloudflare Pages)                     | (Dự phòng 1 chạm)
         v                                                       v
+--------------------------------------------+    +------------------------------+
|  SPA React 19 + Vite + TypeScript + PWA    |    | Bản cũ Google Apps Script    |
|  - AppShell (v5.0 Hiện đại Á Đông)         |    | (script.google.com/.../exec) |
|  - ClassicAppShell (Cổ điển dự phòng)      |    | - Code.js / ApiGateway.js    |
|  - Service Worker + Cache Offline          |    | - Google Sheets (Schema 4.2) |
+---------------------+----------------------+    +--------------+---------------+
                      |                                          |
          Firebase Web SDK (Auth + Firestore)         Cầu nối JSON v4.2 (10 bảng)
          Delta Sync + Optimistic Locking             (Tab Nạp v4.2 / Sao lưu)
                      |                                          |
                      v                                          |
+--------------------------------------------+                   |
|           CLOUD FIRESTORE DATABASE         |<------------------+
|  DB: ai-studio-340c224a-df35-45e1-b921...  |
|  - 15 bảng công khai / hệ thống (Schema4.2)|
|  - Vùng PII tách biệt:                     |
|      /members/{id}/private/pii             |
|  - Security Rules 3 cấp (firestore.rules)  |
+--------------------------------------------+
```

---

## 2. Kiến trúc phân tầng mã nguồn

### 2.1. Tầng trình bày (Presentation Layer — `src/components/`)
- **Thiết kế 2 vỏ giao diện dùng chung 1 nguồn trạng thái:**
  - `AppShell.tsx`: Giao diện v5.0 Tối giản Á Đông (nền giấy sắc phong ấm `#FBFBF9`, xanh ngọc lục bảo `#064E3B`), thanh bên trái gọn trên máy tính, thanh điều hướng 5 mục dưới đáy trên di động, chuông thông báo trượt (`AlertsDrawer`), bảng lệnh nhanh `Ctrl+K` (`CommandPaletteModal`).
  - `ClassicAppShell.tsx`: Vỏ giao diện cổ điển dùng chung 100% state và dữ liệu Firestore, kèm biểu ngữ an toàn dẫn nhanh về v5.0 hoặc mở thẳng URL Google Apps Script (`LegacyGasUrl`).
- **Trang chủ linh hoạt (`SearchHomeView.tsx`):**
  - Mặc định gọn nhẹ như trang tìm kiếm Google (tìm theo Họ tên, Gmail định danh, Ngày giỗ, Chi nhánh, Mộ phần).
  - Hỗ trợ `Tùy chỉnh trang chủ` (`TuyChinhTrangChu_JSON` trong `CauHinh`): chuyển đổi giữa **Tối giản Google** và **Bảng tổng quan Cổ điển**, bật/tắt 4 thẻ thống kê, băng tin nhắc giỗ, trích dẫn sử tộc, câu đề từ và danh hiệu dòng họ.

### 2.2. Tầng nghiệp vụ thuần (Pure Domain Engine — `src/utils/`)
Tách hoàn toàn khỏi React và Firebase để kiểm thử tự động bằng `node:test` (không cần trình duyệt, không đụng dữ liệu thật):
- `lineage.ts`: Thuật toán tính Đời tự động (`computeLineageAndTagsMap`), phân tách Chính tộc / Dâu / Rể, kế thừa Thẻ 9 chế độ, lọc Danh bạ 2 tầng.
- `genealogy.ts` & `treeV2.ts`: Dựng Cây 5 đời (V1) và Cây phả đồ toàn họ đa đời (V2) hỗ trợ hướng dọc/ngang, lọc phụ hệ, chế độ **Rút gọn tròn** (`compact`), và xuất SVG khổ lớn (`phase5Tools.ts`).
- `kinship.ts`: Động cơ tính xưng hô V6 (huyết thống trực hệ, bàng hệ, dâu/rể, anh em cùng cha khác mẹ, chống vòng lặp).
- `lunar.ts` & `alerts.ts`: Chuyển đổi Âm – Dương lịch Việt Nam (1900–2100), nhắc giỗ 30 ngày, mừng thọ tròn tuổi 70/75/80/85/90/95/100.
- `validation.ts`: Kiểm định đầu vào & tính toàn vẹn đồ thị phả hệ (`validateMemberGraphIntegrity` — chặn trùng ID kể cả thùng rác, chặn tự làm cha/mẹ, chặn vòng lặp tổ tiên–hậu duệ, chặn sai giới tính cha/mẹ, chặn chênh lệch năm sinh < 12 tuổi, chặn kết hôn trực hệ, kiểm tra định dạng Email/URL).
- `phase4Tools.ts`: Thùng rác 30 ngày, Xóa vĩnh viễn dọn liên kết mồ côi (`planMemberPurge`), Gộp hồ sơ trùng nguyên tử (`planMemberMerge`), Hoàn tác từ Nhật ký (`planMemberRollback`), Bất biến #14 phân hoạch 100% theo chi phụ hệ (`computePatrilinealBranches`), Xuất CSV UTF-8 BOM & GEDCOM 5.5.1.
- `rbacTools.ts`: Hợp nhất danh bạ tài khoản 4 nguồn (`users`, `admins`, `roleBindings`, Bootstrap Admin), cấp quyền tìm theo Gmail bảo mật (ẩn tuyệt đối với Khách xem), kiểm định URL GAS chỉ chấp nhận `https://`.
- `syncEngine.ts`: Đồng bộ tăng trưởng (Delta Sync) theo mốc `updatedAt` kết hợp cache trình duyệt giúp tải nhanh khi dữ liệu đạt 500–1.000+ thành viên.

### 2.3. Tầng truy cập dữ liệu & Bảo mật (`src/lib/` + `firestore.rules`)
- **Phân quyền 3 cấp thực thi tại Firestore Security Rules (Backend-enforced):**
  1. **Khách xem (Guest / Viewer):** Đọc dữ liệu phả hệ công khai (`visibility == 'public'`); **bị chặn 100%** khi đọc `/members/{id}/private/pii`, `/auditLogs`, `/users`, `/roleBindings`, `/admins`.
  2. **Thành viên xác thực (Verified Member):** Đăng nhập Google và có `verifiedMemberId` do Admin phê duyệt; được đọc PII hồ sơ liên kết và gửi đề xuất chỉnh sửa (`editRequests`).
  3. **Quản trị viên (Admin):** Có mặt trong `/admins/{uid}` hoặc khớp Bootstrap Admin (`doi3.anmcatphcm@gmail.com` đã xác thực email); toàn quyền CRUD, duyệt xác thực, gộp hồ sơ, hoàn tác nhật ký và cấu hình hệ thống.
- **Chống xung đột ghi đồng thời (Optimistic Concurrency):** Kiểm tra trường `version` trước khi ghi đè hồ sơ; nếu có người khác vừa cập nhật sẽ báo `VersionConflictError` để tránh mất dữ liệu.

---

## 3. Luồng đồng bộ giữa Bản cũ (GAS) và Bản mới (Firestore)
> **Lưu ý kỹ thuật trung thực:** Bản cũ GAS lưu trực tiếp trên Google Sheets, trong khi Bản mới v5.0 lưu trên Cloud Firestore. Hai kho dữ liệu này **không tự động ghi chéo thời gian thực** nếu chưa chạy tác vụ đồng bộ cầu nối.
- **Chiều GAS → v5.0:** Admin mở tab `Nạp v4.2`, sao chép `APPS_SCRIPT_V42_EXPORT_SNIPPET`, chạy 1 lần trong Google Apps Script để xuất đầy đủ 10 bảng (gồm cả `PhanQuyen`), rồi dán/nạp vào v5.0 (chế độ `Gộp an toàn` hoặc `Thay thế sạch`).
- **Chiều v5.0 → Sao lưu / Đối chiếu GAS:** Admin mở tab `Sức khỏe & Xuất`, xuất bản JSON chuẩn Schema v4.2 (hoặc CSV UTF-8 BOM / GEDCOM 5.5.1).
- **Chuyển nhanh khi có sự cố:** Admin dán URL Web App GAS (`https://script.google.com/macros/s/.../exec`) vào tab `2 link PWA` → trường `LegacyGasUrl` → toàn bộ người dùng thấy ngay nút **Mở Bản cũ (GAS)** để chuyển sang bản đang chạy ổn định bất kỳ lúc nào.
