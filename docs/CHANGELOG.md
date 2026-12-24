# LỊCH SỬ PHIÊN BẢN — CHANGELOG
**Dự án:** Đinh Xuân Tộc Phả  
**Quy ước đánh số:** `MAJOR.MINOR.PATCH`  

---

## `v5.1.0` — 24/12/2026 *(Bản nâng cấp Đồng nhất GAS 4 cấp RBAC, Trang Hồ sơ, Studio Trang chủ & Chuyển chủ sở hữu `thaidx86@gmail.com`)*

### 1. Phân quyền 4 cấp đồng nhất hoàn toàn với Bản GAS cũ
- Nâng cấp mô hình phân quyền lên **4 cấp chuẩn**: **Khách (`guest`) → Người dùng xác thực (`verified_member`) → Quản lý (`manager`) → Quản trị viên (`admin`)**.
- Bổ sung collection `/managers/{uid}` trong `firestore.rules`, `firebase-blueprint.json` và `src/lib/genealogyService.ts` (đã kiểm định 0 lỗi ESLint và deploy lên Firestore).
- **Quản lý (`manager`)** được biên tập toàn diện dữ liệu gia phả và hỗ trợ Admin phê duyệt tài khoản xác thực (`verificationRequests`) + đề xuất chỉnh sửa (`editRequests`), trong khi chỉ **Admin** được quyền cấp/thu hồi vai trò Quản lý và Admin.
- Bổ sung quyền sở hữu khởi tạo kép cho tài khoản cá nhân **`thaidx86@gmail.com`** song song `doi3.anmcatphcm@gmail.com`.

### 2. Thanh tiêu đề mới: Đăng nhập rõ ràng & Bộ 3 nút truy cập nhanh
- Đặt nút **Đăng nhập** (hoặc thẻ Thông tin tài khoản kèm cấp quyền, hồ sơ đã xác thực, nút mở nhanh Hồ sơ cá nhân & Đăng xuất) nổi bật ngay góc phải thanh tiêu đề (`src/components/AppShell.tsx`).
- Thêm bộ 3 nút truy cập nhanh **`Dòng thời gian` · `Lịch năm` · `Mộ phần`** ngay cạnh nút **Cỡ chữ (`A+`)** trên thanh tiêu đề.
- Gỡ bỏ hoàn toàn nút và giao diện **"Chuyển về Bản cũ (v4)"** (`ClassicAppShell.tsx` đã xóa) — chỉ tồn tại Bản mới v5.1 và đường dẫn dự phòng trực tiếp về **Bản cũ (GAS)**.

### 3. Trang Hồ sơ giao diện tường Facebook (`Hồ sơ`)
- Bổ sung mục điều hướng chính **Hồ sơ** (`src/components/ProfileView.tsx`) thiết kế theo tường cá nhân: Ảnh bìa di sản, Ảnh đại diện tròn nổi viền trắng, huy hiệu Mừng thọ 5 hạng, nút thao tác nhanh (`Cây gia phả`, `Xưng hô`, `Gửi Zalo`, `In Lý lịch`) và 5 tab tường hồ sơ (`Giới thiệu`, `Gia đình`, `Dòng thời gian`, `Ảnh & Tư liệu`, `Quản lý hồ sơ / Xác thực & Chỉnh sửa`).
- Cho phép Người dùng đã xác thực tự quản lý hồ sơ chính chủ (sửa tiểu sử, ảnh bìa/ảnh đại diện, thông tin liên hệ PII, tự đăng ảnh/tài liệu, hoặc yêu cầu ẩn/xóa hồ sơ cá nhân theo đúng quyền).

### 4. Studio Tùy chỉnh Trang chủ phong phú
- Nâng cấp `src/components/SearchHomeView.tsx` với 4 nhóm tùy chỉnh trực quan:
  1. **Sự kiện & Google Doodle:** Chọn nhanh mẫu Tết Nguyên Đán, Đại lễ Giỗ Tổ, Lễ Mừng Thọ, Họp họ Thường niên (kèm 4 bức họa di sản tạo riêng trong `/public/images/`) hoặc dán ảnh sự kiện riêng.
  2. **Ảnh nền & Dải ảnh nổi bật:** Chọn mẫu nền giấy cổ / hoa sen thủy mặc / nhà thờ tổ, chỉnh thanh trượt độ mờ (0–45%), quản lý dải tối đa 6 ảnh nổi bật.
  3. **Banner chữ thông báo & Bố cục:** Viết thông báo nổi bật theo 4 tông màu (`emerald`, `amber`, `crimson`, `stone`), chuyển đổi linh hoạt giữa bố cục Tối giản kiểu Google và Bảng tổng quan.
  4. **Ẩn / Hiện chức năng:** Cho phép ẩn/hiện từng chuyên mục trên thanh điều hướng & lối tắt; Quản lý/Admin có thể lưu làm cấu hình mặc định cho toàn dòng họ lên Firestore (`CauHinh / TuyChinhTrangChu_JSON`).

### 5. Mừng thọ 5 hạng truyền thống & Thống kê đầy đủ chuẩn GAS
- Nâng cấp phân hạng mừng thọ trong `src/utils/alerts.ts`, `src/utils/rbacTools.ts`, `src/components/StatsView.tsx` và `src/components/ProfileView.tsx` đủ 5 cấp: **Bách tuế (100+)**, **Thượng thượng thọ (90–99)**, **Đại thọ (80–89)**, **Thượng thọ (70–79)**, **Thọ (60–69)**.
- Bổ sung biểu đồ **Phân bố nhóm tuổi (Tháp tuổi)**, **Bảng cơ cấu chi tiết theo từng Đời**, **Phân bố Giới tính** và giữ nguyên **Thống kê Chi phụ hệ (Bất biến #14)** + **Thẻ kế thừa 2 trục**.

### 6. Quản trị tài khoản chuẩn GAS (Gmail + SĐT) & Thư viện Ảnh phân quyền 4 cấp
- Nâng cấp `src/components/AdminAccountsPanel.tsx` hỗ trợ quản trị, tìm kiếm và sửa tài khoản theo cả **Gmail** và **Số điện thoại**, kèm công tắc cấp/thu hồi nhanh quyền Quản lý & Admin và bộ nhập cột `SoDienThoai` từ sheet `PhanQuyen`.
- Nâng cấp `src/components/MediaGalleryModal.tsx` phân quyền hiển thị theo 3 phạm vi (`Công khai — Khách xem được`, `Nội bộ dòng họ — Thành viên xác thực`, `Riêng tư — Chính chủ & Quản trị`) kèm bộ lọc trực quan và quyền tự đăng ảnh hồ sơ chính chủ.

### 7. Kiểm thử & Hồ sơ bàn giao chuyển chủ sở hữu
- Bổ sung bộ kiểm thử `src/utils/v51Upgrade.test.ts`, nâng tổng số kiểm thử tự động lên **71/71 PASS**.
- Viết mới tài liệu hướng dẫn chuyển quyền sở hữu toàn diện sang `thaidx86@gmail.com` tại `/docs/MIGRATION_TO_THAIDX86.md` và cập nhật toàn bộ hồ sơ `/docs/`.

---

## `v5.0.0-RC1` — 23/12/2026
- Cầu nối dự phòng trực tiếp về Bản cũ GAS (`LegacyGasUrl`), bảng `/roleBindings`, tìm kiếm theo Gmail bảo mật, hoàn thiện Cây 5 đời chế độ Rút gọn tròn, loại bỏ "Tôi là ai", 65/65 kiểm thử tự động.

## `v4.3.0-audit` — Kiểm toán & Khắc phục Lỗi Nghiêm trọng
- Khắc phục triệt để các lỗi toàn vẹn dữ liệu (`CRIT-01`, `CRIT-03`, `HIGH-02`, `HIGH-06`, `MED-02`), chống ghi đè đồng thời (`VersionConflictError`) và biên soạn `/docs/GAS_PWA_HOTFIX_PATCHES.md`.

## `v4.2.0` — Nền tảng Kế thừa (Google Apps Script + Google Sheets)
- Phiên bản gốc đang vận hành thực tế trên Google Apps Script với 11 bảng Schema v4.2 (`ThanhVien`, `HonNhan`, `The`, `GanThe`, `Album`, `KhoAnh`, `SuKien`, `LichSu`, `CauHinh`, `NhatKy`, `PhanQuyen`).
