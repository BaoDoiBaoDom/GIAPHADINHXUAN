# BÁO CÁO KIỂM THỬ & NGHIỆM THU — TEST CASES
**Dự án:** Đinh Xuân Tộc Phả (`v5.0.0-RC1`)  
**Ngày thực hiện:** 23/12/2026  
**Nguyên tắc tuyệt đối:** Toàn bộ kiểm thử chạy trên dữ liệu mẫu sao chép cục bộ (sandbox), **không ghi, sửa hay xóa bất kỳ bản ghi nào trên Firestore sản xuất hay Google Sheets thật**.

---

## Quy ước phân loại kết quả kiểm thử (Minh bạch tuyệt đối)
- **`[PASS — Tự động]`**: Đã chạy thực thi bằng `node:test` (`npx --yes tsx --test src/utils/*.test.ts`) với **65/65 bài PASS, 0 lỗi**.
- **`[PASS — E2E Sandbox]`**: Đã chạy trên trình duyệt Chromium thật (`playwright-cli`) tại `http://localhost:3000` ở 3 kích thước (`1440×900`, `768×1024`, `390×844`), kiểm tra trực quan 3 ảnh chụp và console (**0 Errors, 0 Warnings**).
- **`[PASS — Kiểm toán mã & Rules]`**: Đã xác minh bằng biên dịch (`npm run build`), kiểm tra kiểu (`tsc --noEmit` — 0 lỗi) và `npx eslint firestore.rules` (exit 0).
- **`[CHƯA KIỂM THỬ THỰC TẾ]`**: Chưa thể chạy trong môi trường sandbox (GAS runtime thật, đăng nhập Google OAuth thật, ghi Firestore production thật) — **KHÔNG đánh dấu PASS**.

---

## 1. Kiểm thử 12 tình huống nghiệp vụ gia phả (Dữ liệu giả lập cô lập)

| Mã TC | Kịch bản kiểm thử nghiệp vụ | Phạm vi kiểm tra | Phương thức | Kết quả |
| :---: | :--- | :--- | :--- | :---: |
| **QA-01** | Thêm mới thành viên (Đời 6, gắn cha Đời 5) | Kiểm định ID, đồ thị, tự động tính `doi = 6`, huyết thống Đinh Xuân, cập nhật bảng thống kê | `acceptanceQA.test.ts` | **[PASS — Tự động]** |
| **QA-02** | Sửa thông tin thành viên & đồng bộ tức thời | Đổi họ tên, tăng `version`, xác minh bộ lọc 2 tầng & tra cứu phản ánh ngay dữ liệu mới | `acceptanceQA.test.ts` | **[PASS — Tự động]** |
| **QA-03** | Thiết lập quan hệ Cha/Mẹ – Con (`ruot`, `nuoi`, `ke`, `rieng`) & Chống vòng lặp | Chấp nhận con nuôi `nuoi`; từ chối tự làm cha/mẹ; từ chối gán Đời 5 làm cha của Cụ Tổ Đời 1 | `acceptanceQA.test.ts`, `auditFixes.test.ts` | **[PASS — Tự động]** |
| **QA-04** | Thiết lập quan hệ Hôn nhân đa phối ngẫu | Chồng có 2 cuộc hôn nhân (`divorced` + `remarried`), đối xứng `spouseIds`, chống trùng cặp vợ–chồng | `acceptanceQA.test.ts`, `auditFixes.test.ts` | **[PASS — Tự động]** |
| **QA-05** | Tra cứu Tổ tiên, Hậu duệ & Xưng hô V6 | Chuỗi tổ tiên Đời 5 → Cụ Tổ Đời 1 (`getAncestorChain`), xưng hô 2 chiều kể cả anh em cùng cha khác mẹ | `acceptanceQA.test.ts`, `kinship.test.ts`, E2E | **[PASS — Tự động & E2E Sandbox]** |
| **QA-06** | Xem Cây gia phả 5 đời (V1) & Toàn họ (V2) + Rút gọn tròn | Dựng cây 5 đời, chuyển đổi nút **Rút gọn tròn** V1/V2, xuất SVG có `<circle>` | `acceptanceQA.test.ts`, `v5Upgrade.test.ts`, E2E | **[PASS — Tự động & E2E Sandbox]** |
| **QA-07** | Chuyển đổi giữa các Chi / Nhánh trên phả đồ & Danh bạ | Đổi gốc cây V2 từ Cụ Tổ Đời 1 sang gốc Chi Hai (`DX-02-002`), đổi hướng Dọc/Ngang | `acceptanceQA.test.ts`, `phase2.test.ts` | **[PASS — Tự động]** |
| **QA-08** | Tìm kiếm, Lọc 2 tầng & Tìm theo Gmail bảo mật | Tìm không dấu tiếng Việt, tìm theo Gmail (Admin/chính chủ thấy, Khách xem bị chặn tuyệt đối) | `v5Upgrade.test.ts`, `phase5.test.ts`, E2E | **[PASS — Tự động & E2E Sandbox]** |
| **QA-09** | Thống kê Bất biến #14 & Xuất dữ liệu (CSV / GEDCOM / JSON v4.2) | Phân hoạch 100% không trùng/thiếu theo chi phụ hệ; CSV có UTF-8 BOM; GEDCOM 5.5.1 chuẩn; Backup ẩn PII mặc định | `acceptanceQA.test.ts`, `phase3.test.ts`, `phase4.test.ts` | **[PASS — Tự động]** |
| **QA-10** | Xử lý dữ liệu không hợp lệ & chống XSS URL | Từ chối Email sai định dạng (`not-an-email`), chặn `javascript:alert(1)` & `http://` ở `LegacyGasUrl`, chặn năm mất < năm sinh | `acceptanceQA.test.ts`, `auditFixes.test.ts` | **[PASS — Tự động]** |
| **QA-11** | Xử lý thành viên khuyết thông tin (không năm sinh, không cha/mẹ, không ngày giỗ) | Không gây crash ở `computeLineageAndTagsMap`, `runGenealogyHealthCheck` (7 điểm), cây phả đồ & bộ lọc | `acceptanceQA.test.ts`, `phase5.test.ts` | **[PASS — Tự động]** |
| **QA-12** | Tình huống phức tạp: Đa hôn, Gộp hồ sơ trùng, Xóa vĩnh viễn & Hoàn tác | Phát hiện trùng (`findDuplicateMemberCandidates`), gộp nguyên tử (`planMemberMerge`), dọn sạch tham chiếu mồ côi (`planMemberPurge`), hoàn tác Nhật ký (`planMemberRollback`) | `acceptanceQA.test.ts`, `phase4.test.ts` | **[PASS — Tự động]** |

---

## 2. Kiểm thử kỹ thuật, Bảo mật, Hiệu năng & Đa màn hình

| Hạng mục kỹ thuật | Chi tiết kiểm tra | Phương thức | Kết quả |
| :--- | :--- | :--- | :---: |
| **Cú pháp & Kiểu TypeScript** | `tsc --noEmit` toàn dự án (0 lỗi, 0 tham chiếu hàm thiếu) | `lint_applet` | **[PASS — Kiểm toán mã]** |
| **Biên dịch sản xuất (Build)** | `npm run build` (Vite production bundle + PWA) | `compile_applet` | **[PASS — Kiểm toán mã]** |
| **Quy tắc bảo mật Firestore** | `npx eslint firestore.rules` (kiểm tra cô lập PII, RBAC 3 cấp, `/roleBindings`, `/auditLogs` bất biến) | `eslint firestore.rules` | **[PASS — Kiểm toán Rules]** |
| **Phân quyền & Tách PII** | Kiểm thử hợp nhất 4 nguồn tài khoản, ẩn email với khách, kiểm tra luật đọc/ghi | `v5Upgrade.test.ts` + Rules lint | **[PASS — Tự động & Rules]** |
| **Hiệu năng tải lớn (500 & 1.000 thành viên)** | Dựng gia phả tổng hợp 500 thành viên (~149ms cho 7 phép đo) và 1.000 thành viên (~32ms Bất biến #14) | `phase5.test.ts` | **[PASS — Tự động]** |
| **Tương thích Desktop `1440×900`** | Trang chủ, Tùy chỉnh trang chủ, Danh bạ, Hồ sơ (không còn "Tôi là ai"), Cây V1/V2 Rút gọn tròn, Xưng hô, Thống kê, Quản trị (Tài khoản & Cầu nối GAS), Chế độ Classic | Playwright E2E + Ảnh chụp | **[PASS — E2E Sandbox]** |
| **Tương thích Tablet `768×1024`** | Kiểm tra tràn ngang (`scrollWidth <= innerWidth`), bố cục sidebar + tìm kiếm | Playwright E2E + Ảnh chụp | **[PASS — E2E Sandbox]** |
| **Tương thích Mobile `390×844`** | Kiểm tra tràn ngang, thanh điều hướng 5 mục dưới đáy, nút chuông & tìm kiếm | Playwright E2E + Ảnh chụp | **[PASS — E2E Sandbox]** |
| **Lỗi Console trình duyệt** | Kiểm tra toàn bộ phiên E2E | `playwright-cli console` | **[PASS — 0 Errors, 0 Warnings]** |
| **Thực thi `google.script.run` & Google Sheets thực tế** | Chạy mã GAS, xuất 10 bảng `PhanQuyen` thực tế, áp dụng bản vá trong `/docs/GAS_PWA_HOTFIX_PATCHES.md` | Môi trường Google Apps Script thật | **[CHƯA KIỂM THỬ THỰC TẾ]** |
| **Đăng nhập Google OAuth thật & Ghi Firestore sản xuất** | Đăng nhập trên `dinhxuantocpha.pages.dev` & `giaphadinhxuan.pages.dev`, kiểm thử 3 tài khoản (Khách / Thành viên xác thực / Admin), kiểm tra ghi đồng thời 2 thiết bị | Môi trường Production thật | **[CHƯA KIỂM THỬ THỰC TẾ]** |
