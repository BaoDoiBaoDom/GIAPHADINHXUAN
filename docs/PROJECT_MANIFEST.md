# HỒ SƠ DỰ ÁN — PROJECT MANIFEST
**Tên ứng dụng:** Đinh Xuân Tộc Phả  
**Phiên bản hiện tại:** `v5.1.0` (Đã hoàn thiện toàn bộ 12 hạng mục nâng cấp v5.1, kiểm thử 71/71 unit tests & trình duyệt Desktop/Mobile — Chờ nghiệm thu đăng nhập OAuth thật)  
**Ngày cập nhật:** 24/12/2026  
**Đơn vị sử dụng:** Ban Liên lạc & con cháu Dòng họ Đinh Xuân  

---

## 1. Mục tiêu dự án
Xây dựng hệ thống Gia phả điện tử hiện đại trên nền tảng Web/PWA và Cloud Firestore, kế thừa 100% mô hình phân quyền 4 cấp, hệ thống thống kê, mừng thọ 5 hạng truyền thống, trang Hồ sơ kiểu tường Facebook và Studio tùy chỉnh Trang chủ từ phiên bản Google Apps Script (GAS) cũ, đồng thời giữ nguyên 2 đường dẫn Cloudflare Pages và cầu nối dự phòng trực tiếp về Bản cũ GAS.

---

## 2. Phân biệt rõ hai phiên bản đang song hành
*(Đã loại bỏ hoàn toàn chế độ giao diện trung gian v4 / ClassicAppShell — chỉ duy trì 2 hệ thống duy nhất)*

| Thuộc tính | Bản cũ dự phòng (Legacy GAS) | Bản mới chính thức (v5.1.0) |
| :--- | :--- | :--- |
| **Nền tảng chạy** | Google Apps Script (GAS Web App) | React 19 + Vite + TypeScript + Tailwind CSS (PWA) |
| **Lưu trữ chính** | Google Sheets (Schema v4.2) + Drive / R2 | Cloud Firestore (`ai-studio-340c224a-df35-45e1-b921-f5339579b93d`) + Cache offline |
| **Phân quyền** | 4 cấp (Khách / Người dùng / Quản lý / Admin) | **Đồng nhất 4 cấp** (`guest` / `verified_member` / `manager` / `admin`) trong `firestore.rules` & UI |
| **Triển khai Web** | URL `https://script.google.com/macros/s/.../exec` | Cloudflare Pages: `https://dinhxuantocpha.pages.dev/` (PWA) & `https://giaphadinhxuan.pages.dev/` (Web) |
| **Cầu nối dự phòng** | Chạy độc lập | Nút **Mở Bản cũ (GAS)** trên thanh điều hướng khi Admin cấu hình `LegacyGasUrl` |
| **Đồng bộ dữ liệu** | Xuất 11 bảng JSON v4.2 (gồm `PhanQuyen` + SĐT) | Nạp trực tiếp qua tab `Nạp v4.2` & xuất bản sao lưu JSON v4.2 qua tab `Sức khỏe & Xuất` |

---

## 3. Thông số hạ tầng & Quyền sở hữu
- **Firebase / Firestore Database ID:** `ai-studio-340c224a-df35-45e1-b921-f5339579b93d`
- **Tài khoản Quản trị khởi tạo (Bootstrap Admins kép):**
  - Tài khoản khởi tạo ban đầu: `doi3.anmcatphcm@gmail.com`
  - **Tài khoản Chủ sở hữu cá nhân mới:** **`thaidx86@gmail.com`** (đã cấp sẵn quyền trong `firestore.rules` & mã nguồn)
- **Đường dẫn triển khai Cloudflare Pages (giữ nguyên 100%):**
  - PWA di động: `https://dinhxuantocpha.pages.dev/`
  - Web máy tính: `https://giaphadinhxuan.pages.dev/`
- **Quy tắc bảo mật Firestore:** `/firestore.rules` (đã kiểm định `npx eslint firestore.rules` đạt 0 lỗi và đã deploy lên Firestore)
- **Tài liệu chuyển quyền sở hữu:** `/docs/MIGRATION_TO_THAIDX86.md`
- **Tài liệu vá lỗi bản GAS cũ đi kèm:** `/docs/GAS_PWA_HOTFIX_PATCHES.md`

---

## 4. Danh mục cấu trúc mã nguồn (Bản v5.1.0)
- **Điểm khởi chạy:** `/src/main.tsx`, `/src/App.tsx`, `/src/index.css`, `/index.html`, `/metadata.json`
- **Tài nguyên hình ảnh di sản (`/public/images/`):**
  - `hero_ancestral_hall_1797943271920.jpg`, `doodle_tet_heritage_1798076551144.jpg`, `doodle_gio_to_1798076551492.jpg`, `doodle_mung_tho_1798076553043.jpg`, `bg_parchment_lotus_1798076555703.jpg`
- **Tầng dữ liệu & Firebase (2 file):**
  - `/src/lib/firebase.ts` — Khởi tạo Firebase Auth + Firestore (Persistence đa tab)
  - `/src/lib/genealogyService.ts` — Truy vấn, đồng bộ Delta Sync, ghi dữ liệu có `Lock/Version`, quản trị RBAC 4 cấp (`/managers`, `/admins`, `/roleBindings`), tự sửa/xóa hồ sơ chính chủ, phân quyền Thư viện ảnh theo phạm vi (`public` / `members` / `private`)
- **Tầng giao diện (`src/components/` — 23 module; đã xóa `ClassicAppShell.tsx`):**
  - Khung ứng dụng & Điều hướng: `AppShell.tsx` (Top Bar có bộ 3 nút nhanh `Dòng thời gian` · `Lịch năm` · `Mộ phần` cạnh nút Cỡ chữ `A+`, nút Đăng nhập & Thông tin tài khoản 4 cấp, mục điều hướng `Hồ sơ`), `PWAControls.tsx`, `ErrorBoundary.tsx`, `AccessibilityModal.tsx`, `AlertsDrawer.tsx`, `CommandPaletteModal.tsx`
  - Trang chủ & Hồ sơ: `SearchHomeView.tsx` (Studio Tùy chỉnh Trang chủ: mẫu Google Doodle sự kiện, ảnh nền + độ mờ, banner chữ, dải ảnh nổi bật, ẩn/hiện chức năng), `ProfileView.tsx` (Trang Hồ sơ tường Facebook với ảnh bìa, ảnh đại diện tròn, 5 tab tường hồ sơ, tự sửa/xóa/xác thực), `HomeDirectoryView.tsx`, `QuickProfileDrawer.tsx`, `MemberAvatar.tsx`
  - Phả đồ & Thống kê: `PedigreeTreeView.tsx` (Cây 5 đời V1 + Cây toàn họ V2 + Rút gọn tròn), `TreePrintStudioModal.tsx` (In khổ lớn SVG/PNG/PDF), `KinshipView.tsx`, `StatsView.tsx` (Mừng thọ 5 hạng truyền thống + Tháp tuổi + Bảng thế hệ + Bất biến #14)
  - Di sản & Sự kiện: `EventsModal.tsx`, `MediaGalleryModal.tsx` (Phân quyền 4 cấp `public` / `members` / `private`), `ChronicleModal.tsx`
  - Quản trị & Đồng bộ: `AdminPortalModal.tsx` (cùng lộ trình chuyển quyền `thaidx86@gmail.com` & cầu nối GAS), `AdminAccountsPanel.tsx` (quản trị 4 cấp theo Gmail & SĐT), `AdminTagsPanel.tsx`, `AdminTrashAuditPanel.tsx`, `AdminHealthBackupPanel.tsx`
- **Tầng nghiệp vụ thuần & Kiểm thử (`src/utils/` — 14 module nghiệp vụ + 12 bộ kiểm thử tự động):**
  - Nghiệp vụ: `genealogy.ts`, `lineage.ts`, `kinship.ts`, `lunar.ts`, `alerts.ts`, `treeV2.ts`, `validation.ts`, `importer.ts`, `syncEngine.ts`, `rbacTools.ts`, `x4Tools.ts`, `phase3Tools.ts`, `phase4Tools.ts`, `phase5Tools.ts`
  - Kiểm thử (`node:test`): **71/71 kiểm thử PASS** (bao gồm bộ mới `v51Upgrade.test.ts`)

---

## 5. Trạng thái nghiệm thu tổng thể
- **Mã nguồn & Kiến trúc Web/PWA v5.1.0:** Đạt 100% kiểm tra biên dịch (`npm run build`), TypeScript (`tsc --noEmit`), bảo mật Rules (`eslint firestore.rules`), **71/71 kiểm thử đơn vị** và kiểm thử trình duyệt thật trên Desktop (`1440×900`) & Mobile (`390×844`) với 0 lỗi console, 0 ảnh lỗi, 0 tràn khung.
- **Trạng thái:** Sẵn sàng kiểm thử đăng nhập Google OAuth thật bằng 4 cấp tài khoản (Khách, Người dùng, Quản lý, Admin `thaidx86@gmail.com`) trước khi công bố rộng rãi.
