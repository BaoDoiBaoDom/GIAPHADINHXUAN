# BÁO CÁO NGHIỆM THU, BÀN GIAO & HƯỚNG DẪN TRIỂN KHAI — AI HANDOVER
**Dự án:** Đinh Xuân Tộc Phả (`v5.1.0`)  
**Ngày bàn giao:** 24/12/2026  
**Chủ sở hữu mục tiêu:** **`thaidx86@gmail.com`** (song song `doi3.anmcatphcm@gmail.com` trong giai đoạn chuyển tiếp)

---

## 1. Kết luận Nghiệm thu (Acceptance Verdict)
**Trạng thái:** **HOÀN THIỆN MÃ NGUỒN & KIỂM THỬ CỤC BỘ 100% — Sẵn sàng nghiệm thu đăng nhập OAuth thực tế trên 2 đường dẫn Cloudflare Pages.**

### Phân biệt rõ phạm vi đã kiểm chứng & phạm vi cần kiểm thử thực tế:
1. **Đã chạy kiểm thử thực tế đạt 100% (Local / Sandbox):**
   - **71/71** bài kiểm thử đơn vị (`node:test`) PASS: 4 cấp RBAC + Admin kép `thaidx86@gmail.com`, nhập `PhanQuyen` có SĐT, phân hạng Mừng thọ 5 cấp, Studio Trang chủ & lọc URL chống XSS, ma trận quyền Thư viện ảnh 3 phạm vi, tìm Gmail bảo mật, Cây 5 đời rút gọn tròn, Bất biến #14, tải 1.000 hồ sơ < 200ms.
   - **0 lỗi** biên dịch (`npm run build`), **0 lỗi** TypeScript (`tsc --noEmit`), **0 lỗi** bảo mật Firestore Rules (`npx eslint firestore.rules`) — `firestore.rules` đã deploy lên cơ sở dữ liệu `ai-studio-340c224a-df35-45e1-b921-f5339579b93d`.
   - **Kiểm thử trình duyệt thực tế (Playwright Chromium)** trên Desktop (`1440×900`) & Mobile (`390×844`): 0 lỗi console, 0 ảnh lỗi, 0 tràn khung ngang; đã kiểm tra trực quan Trang chủ, Studio Doodle Tết + ảnh nền Hoa sen, Trang Hồ sơ tường Facebook, Thống kê 5 hạng Mừng thọ và bộ 3 nút nhanh trên thanh tiêu đề.
2. **Chưa thể kiểm thử tự động trong sandbox (Cần anh kiểm tra trực tiếp sau khi deploy):**
   - Phiên đăng nhập **Google OAuth thật** bằng 4 tài khoản đại diện (Khách, Người dùng xác thực, Quản lý, Admin `thaidx86@gmail.com`).
   - Đọc/ghi trực tiếp từ 2 đường dẫn Cloudflare Pages (`dinhxuantocpha.pages.dev` & `giaphadinhxuan.pages.dev`) và chạy đoạn xuất dữ liệu trên Google Apps Script thật của Bản cũ.

---

## 2. Quy trình 5 bước triển khai & chuyển quyền sở hữu sang `thaidx86@gmail.com`

*(Xem hướng dẫn chi tiết từng nút bấm tại `/docs/MIGRATION_TO_THAIDX86.md`)*

1. **Sao lưu Bản cũ GAS:** Tạo bản sao Google Sheets gốc trước khi đồng bộ; giữ nguyên Web App GAS chạy song song làm dự phòng.
2. **Rà soát `firestore.rules` & Cấp quyền Owner Firebase cho `thaidx86@gmail.com`:**
   - Rà soát lại `firestore.rules` trong Firebase Console trước khi phổ biến rộng rãi.
   - Thêm `thaidx86@gmail.com` làm **Owner** trong Firebase Console → Project settings → Users and permissions.
3. **Đẩy mã nguồn & Cập nhật 2 link Cloudflare Pages:**
   - Đẩy `v5.1.0` lên GitHub (chuyển quyền kho sang `thaidx86@gmail.com`) để cập nhật tự động `https://dinhxuantocpha.pages.dev/` và `https://giaphadinhxuan.pages.dev/` (`npm run build` → `dist`).
4. **Gắn cầu nối Bản cũ GAS & Nạp dữ liệu chuẩn v4.2:**
   - Đăng nhập bằng `thaidx86@gmail.com` → mở **Tài khoản & Dữ liệu → `2 link PWA & Bản GAS`** → dán link Web App GAS (`https://script.google.com/macros/s/.../exec`) để hiện nút **Mở Bản cũ (GAS)** trên thanh điều hướng.
   - Dùng tab **`Nạp v4.2`** nạp dữ liệu thật (bao gồm sheet `PhanQuyen` có Gmail & SĐT) bằng chế độ **Gộp an toàn**.
5. **Nghiệm thu thực tế bằng 4 cấp tài khoản:**
   - **Khách:** Xem được phả hệ, danh bạ, lịch giỗ, ảnh `Công khai`; bị chặn xem PII và ảnh nội bộ/riêng tư.
   - **Người dùng xác thực:** Vào mục **Hồ sơ**, tự chỉnh sửa thông tin chính chủ, đăng ảnh hồ sơ, tùy chỉnh giao diện Trang chủ trên thiết bị.
   - **Quản lý:** Biên tập thành viên, duyệt yêu cầu xác thực & đề xuất chỉnh sửa, lưu cấu hình Trang chủ chung, nhưng không thấy nút cấp/thu hồi Admin.
   - **Admin (`thaidx86@gmail.com`):** Toàn quyền quản trị, cấp/thu hồi quyền Quản lý & Admin, quản trị theo Gmail & SĐT, xem nhật ký và hoàn tác.

---

## 3. Phương án quay lui (Rollback Plan)
- **Dự phòng tức thì cho con cháu:** Bấm nút **Mở Bản cũ (GAS)** trên thanh điều hướng để sử dụng ngay hệ thống Google Apps Script cũ không bị gián đoạn.
- **Quay lui bản Web/PWA:** Trong Cloudflare Pages → **Deployments** → chọn bản phát hành ổn định trước đó → **Rollback to this deployment**.
- **Phục hồi dữ liệu Firestore:** Dùng chức năng **Hoàn tác (Rollback)** trong tab `Rác & Nhật ký` hoặc nạp lại tệp sao lưu JSON v4.2.
