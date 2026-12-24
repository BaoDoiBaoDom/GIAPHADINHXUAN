# THEO DÕI LỖI & HẠN CHẾ — BUG TRACKER
**Dự án:** Đinh Xuân Tộc Phả (`v5.0.0-RC1`)  
**Ngày cập nhật:** 23/12/2026  

---

## 1. Lỗi đã khắc phục & kiểm chứng trên Bản mới (Web/PWA v5.0)

| Mã lỗi | Mức độ | Mô tả vấn đề | Nguyên nhân & Cách khắc phục | Trạng thái kiểm chứng |
| :--- | :---: | :--- | :--- | :--- |
| **CRIT-01** | Nghiêm trọng | Nguy cơ tạo vòng lặp cha–con (tổ tiên là con của hậu duệ) khi sửa hoặc gộp hồ sơ | Bổ sung duyệt đồ thị tổ tiên `isAncestorOf()` trong `validateMemberGraphIntegrity()` và kiểm tra trước khi chạy `planMemberMerge()` | **ĐÃ SỬA & PASS** (`auditFixes.test.ts`, `acceptanceQA.test.ts`) |
| **CRIT-03** | Nghiêm trọng | Xóa vĩnh viễn thành viên để lại `fatherId`/`motherId`/`spouseIds` mồ côi | Triển khai `planMemberPurge()` dọn sạch đồng bộ toàn bộ tham chiếu liên quan trong 1 kế hoạch nguyên tử | **ĐÃ SỬA & PASS** (`auditFixes.test.ts`, `acceptanceQA.test.ts`) |
| **CRIT-05** | Nghiêm trọng | Trùng ID với hồ sơ trong Thùng rác hoặc gán sai giới tính Cha/Mẹ, năm sinh bất hợp lý (< 12 tuổi) | Siết chặt kiểm định trong `validateMemberGraphIntegrity()` và `validateMemberInput()` | **ĐÃ SỬA & PASS** (`auditFixes.test.ts`, `acceptanceQA.test.ts`) |
| **HIGH-02** | Cao | Trùng bản ghi hôn nhân hoặc mất đối xứng giữa `HonNhan` và `spouseIds` | Chuẩn hóa khóa cặp vợ–chồng và đồng bộ 2 chiều trong `genealogyService.ts` & `phase4Tools.ts` | **ĐÃ SỬA & PASS** (`auditFixes.test.ts`, `acceptanceQA.test.ts`) |
| **HIGH-06** | Cao | Nhập dữ liệu chế độ `replace` không xóa bản ghi cũ còn sót trên Firestore | Bổ sung bước đối soát và xóa sạch tài liệu thừa ngoài gói nhập trong `importSchemaV42Bundle()` | **ĐÃ SỬA & PASS** (`auditFixes.test.ts`) |
| **MED-02** | Trung bình | Cập nhật sự kiện bị tạo bản ghi trùng thay vì ghi đè theo `id` | Sửa luồng lưu sự kiện dùng đúng khóa `event.id` (upsert) | **ĐÃ SỬA & PASS** (`auditFixes.test.ts`) |
| **QA-VAL-01** | Trung bình | *(Phát hiện trong đợt QA 23/12/2026)* `validateMemberInput()` chưa chặn tự làm cha/mẹ nếu gọi độc lập, và `validatePrivatePiiInput()` chưa kiểm định cú pháp Email | Bổ sung kiểm tra `fatherId/motherId === id` trong `validateMemberInput()` và biểu thức kiểm tra Email trong `validatePrivatePiiInput()` (`src/utils/validation.ts`) | **ĐÃ SỬA & PASS** (`acceptanceQA.test.ts`) |
| **UX-SYNC-01** | Cao | Thiếu bộ quản trị tài khoản định danh Gmail, chưa tìm theo Gmail, Cây 5 đời rút gọn chưa về hình tròn, còn mục "Tôi là ai", thiếu tùy chỉnh trang chủ | Hoàn thiện `AdminAccountsPanel`, `roleBindings`, tìm Gmail bảo mật, chế độ `Rút gọn tròn` V1/V2, gỡ sạch "Tôi là ai", thêm `Tùy chỉnh trang chủ` và cầu nối `LegacyGasUrl` | **ĐÃ SỬA & PASS** (`v5Upgrade.test.ts`, Playwright E2E) |

---

## 2. Lỗi của Bản cũ (Google Apps Script) — Đã có bản vá, CHƯA triển khai trực tiếp trên GAS
> **Lưu ý minh bạch:** Môi trường AI Studio không có quyền truy cập trực tiếp vào dự án Google Apps Script thực tế của dòng họ. Các bản vá sau đã được biên soạn đầy đủ trong `/docs/GAS_PWA_HOTFIX_PATCHES.md` nhưng **CHƯA chạy kiểm thử thực tế trên GAS runtime**.

| Mã lỗi | Mức độ | Tệp GAS liên quan | Trạng thái |
| :--- | :---: | :--- | :--- |
| **CRIT-02** | Nghiêm trọng | `AdminOps.js` / `Phase4Ops.js` (thiếu `LockService` khi ghi đồng thời Google Sheets) | **CÓ BẢN VÁ — CHƯA CHẠY THỰC TẾ TRÊN GAS** |
| **CRIT-04** | Nghiêm trọng | `ApiGateway.js` (xác thực quyền Admin phía máy chủ khi triển khai Web App) | **CÓ BẢN VÁ — CHƯA CHẠY THỰC TẾ TRÊN GAS** |
| **HIGH-01** | Cao | `AdminOps.js` (vòng lặp gọi `getRange().setValue()` từng ô gây chậm & quá thời gian thực thi) | **CÓ BẢN VÁ — CHƯA CHẠY THỰC TẾ TRÊN GAS** |
| **HIGH-05** | Cao | `Code.js` / `ApiGateway.js` (rò rỉ PII nếu không lọc trước khi trả JSON cho khách) | **CÓ BẢN VÁ — CHƯA CHẠY THỰC TẾ TRÊN GAS** |
| **MED-01** | Trung bình | `AlertsViews.js` (xử lý tháng nhuận Âm lịch & ngày trống) | **CÓ BẢN VÁ — CHƯA CHẠY THỰC TẾ TRÊN GAS** |
| **MED-05** | Trung bình | `Phase4Ops.js` (chuẩn hóa đường dẫn Google Maps/GPS mộ phần) | **CÓ BẢN VÁ — CHƯA CHẠY THỰC TẾ TRÊN GAS** |

---

## 3. Hạn chế kỹ thuật còn tồn tại (Known Limitations — Cần lưu ý khi vận hành)
1. **Hai kho dữ liệu độc lập (Google Sheets vs. Firestore):** Khi vừa dùng Bản cũ GAS vừa dùng Bản mới v5.0, thay đổi ghi ở bên này **chưa tự động đồng bộ hai chiều tức thời** sang bên kia. Giải pháp hiện tại: chốt một kho chính (khuyến nghị chuyển dần sang Firestore làm nguồn chính) và dùng tab `Nạp v4.2` / `Sức khỏe & Xuất` để đối chiếu sao lưu.
2. **Tải tệp ảnh/PDF trực tiếp:** Ứng dụng lưu liên kết ảnh/tài liệu (Google Drive, Cloudflare R2, URL HTTPS) và chưa tích hợp Firebase Storage upload nhị phân trực tiếp nhằm giữ chi phí vận hành bằng 0.
3. **Danh mục chưa kiểm thử trên môi trường thật (Production):** Luồng đăng nhập Google OAuth popup trên 2 tên miền Cloudflare Pages, ghi/đọc Firestore thật dưới tải đồng thời nhiều thiết bị, và triển khai các bản vá GAS. Cần người dùng kiểm thử theo danh sách kiểm tra tại `/docs/AI_HANDOVER.md`.
