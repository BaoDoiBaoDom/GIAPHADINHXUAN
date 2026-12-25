# TỔNG KẾT & BÀN GIAO KỸ THUẬT CHO AI TIẾP THEO — ĐINH XUÂN TỘC PHẢ

**Ngày cập nhật:** 24/12/2026  
**Dự án:** Đinh Xuân Tộc Phả (`v5.4` — cấu hình Firebase `thai-f992a` / `(default)`)  
**Nền nguồn kéo về:** `https://github.com/BaoDoiBaoDom/dinh-xuan-toc-pha-tam` (commit `65aa7ec`)  
**Đối chiếu gốc:** `https://github.com/BaoDoiBaoDom/GIAPHADINHXUAN` (commit `999af27`)  
**Link đang chạy thực tế (đã xác minh HTTP 200 & `manifest.webmanifest`):**
- PWA di động (Android/iOS): `https://dinhxuantocpha.pages.dev/` (đang dùng cùng bản build & Firebase `thai-f992a`)
- Web máy tính: `https://giaphadinhxuan.pages.dev/`

---

## 1. Trạng thái hiện tại
- Mã nguồn trên workspace này chứa toàn bộ tính năng từ `dinh-xuan-toc-pha-tam` (commit `65aa7ec`) **cộng thêm** các bản vá ổn định Firebase, nâng cấp toàn diện màn hình Phân quyền 4 cấp, hoàn tác state an toàn khi lưu/xóa RBAC lỗi, hỗ trợ nhập JSON `PhanQuyen`/`TaiKhoan` độc lập và khôi phục **94/94** unit test PASS.
- Thư mục `.git` **không** được sao chép vào workspace này để tránh đẩy ghi đè nhầm ngược lên repo gốc trên GitHub.
- Không thay đổi schema Firestore, không sửa `firestore.rules`, không tự tạo dữ liệu tài khoản giả. Hai Admin gốc vẫn được giữ nguyên: `thaidx86@gmail.com` và `doi3.anmcatphcm@gmail.com`.

---

## 2. Toàn bộ file đã tạo / chỉnh sửa trong phiên này

### 2.1. Tính năng mới kế thừa từ `dinh-xuan-toc-pha-tam` so với `GIAPHADINHXUAN`
- **Thêm mới (4 file):** `src/utils/smartSearch.ts`, `src/utils/smartSearch.test.ts`, `src/components/HighlightedText.tsx`, `docs/HANDOVER_THAIF992A.md`.
- **Cập nhật (7 file):** `src/utils/lineage.ts`, `src/utils/phase5Tools.ts`, `src/components/SearchHomeView.tsx`, `src/components/HomeDirectoryView.tsx`, `src/components/CommandPaletteModal.tsx`, `src/components/ProfileView.tsx`, `src/App.tsx`.
- *(Chi tiết diff từng file xem tại `docs/AI_HANDOVER_DIFF_VS_GIAPHADINHXUAN.md`.)*

### 2.2. Các lỗi đã sửa bổ sung trực tiếp trên workspace này (6 file)
| File | Thay đổi chính |
| :--- | :--- |
| `src/lib/firebase.ts` | Bỏ hàm đọc thử `/test/connection` (vốn bị `firestore.rules` mặc định chặn và gây báo lỗi giả `Please check your Firebase configuration.`), thay bằng kiểm tra trường cấu hình bắt buộc (`projectId`, `apiKey`, `authDomain`), xóa import thừa `doc`/`getDocFromServer`, thêm `experimentalAutoDetectLongPolling: true`. |
| `src/components/AdminAccountsPanel.tsx` | Viết lại UI/UX theo chuẩn modal an toàn: (1) Nút **Sửa** và **+ Cấp quyền mới** mở hộp thoại nổi (hỗ trợ `ESC`); (2) Ô **tìm kiếm hồ sơ gia phả** không dấu (tên, mã `DX-04-001`, đời, chi, năm sinh, SĐT) thay cho `<select>` dài, tự điền tên/chi/SĐT nếu đang trống và có nút **Bỏ gắn**; (3) **Cảnh báo gắn trùng `memberId`** khi hồ sơ đã gắn cho tài khoản hoạt động khác; (4) Khóa ô Gmail khi sửa để tránh ghi đè tài khoản khác và khóa hạ quyền/thu hồi đối với 2 Admin gốc; (5) Hộp thoại xác nhận trước khi **Xóa / Gỡ Quản lý / Hạ Admin** (không dùng `window.confirm`) và bổ sung đầy đủ `try/catch`; (6) Bộ lọc nhanh **Chưa gắn hồ sơ / Thiếu SĐT / Đã thu hồi**, nút xóa từ khóa tìm kiếm, cố định tiêu đề bảng khi cuộn. |
| `src/App.tsx` | Sửa `handleSaveRoleBinding` và `handleDeleteRoleBinding`: chỉ cập nhật React state (`roleBindings`, `userAccounts`) **sau khi** ghi/xóa Firestore thành công — tránh hiển thị quyền sai lệch khi thao tác bị từ chối hoặc mất mạng. |
| `src/utils/importer.ts` | Cập nhật `parseSchemaV42Bundle` chấp nhận file JSON chỉ chứa mảng `PhanQuyen`, `TaiKhoan` hoặc `NguoiDung` ở cấp ngoài cùng (kể cả không có `ThanhVien` hay vỏ `sheets`). |
| `src/lib/genealogyService.ts` | Bổ sung hàm tiện ích `batchImportRoleBindingsToFirestore(bindings, adminUid)` để có thể nạp riêng bảng `PhanQuyen` độc lập mà không bị kẹt bởi các bảng khác. *(Giữ nguyên `batchImportFullBundleToFirestore` để tương thích ngược.)* |
| `src/utils/acceptanceQA.test.ts` | Cập nhật assertion `QA-01 & QA-02` (dòng 97): xác minh hồ sơ vừa sửa `DX-06-QA01` luôn đứng **đầu tiên** (`filtered.finalMembers[0].id === edited.id`), đồng thời chỉ cho phép kết quả phụ là cha ruột trực tiếp (`DX-05-001`) theo đúng thiết kế quan hệ gia đình của `smartSearch.ts`, không chấp nhận kết quả không liên quan. |

### 2.3. Tài liệu bàn giao mới
- `docs/AI_HANDOVER_DIFF_VS_GIAPHADINHXUAN.md` (báo cáo diff ban đầu giữa 2 repo GitHub).
- `docs/AI_HANDOVER_FINAL.md` (tài liệu tổng kết này).

---

## 3. Kết quả kiểm thử đã xác minh thực tế
- `compile_applet` (`vite build`): **PASS** (0 lỗi).
- `lint_applet` (`tsc --noEmit`): **PASS** (0 lỗi).
- `npx tsx --test src/utils/*.test.ts`: **94/94 PASS — 0 FAIL** (`tests 94, suites 4, pass 94, fail 0`).
- Kiểm tra máy chủ trực tiếp bên ngoài: `https://dinhxuantocpha.pages.dev/` và `https://giaphadinhxuan.pages.dev/` đều trả về `HTTP 200`, `manifest.webmanifest` hợp lệ (`application/manifest+json`), cùng bundle `/assets/index-fVg5Lwws.js` và cùng trỏ về `thai-f992a`.
- `restart_dev_server`: **Khởi động lại thành công**.

### Chưa kiểm thử trong môi trường này (cần kiểm tra thực tế)
- Đăng nhập Google OAuth thật bằng tài khoản `thaidx86@gmail.com` trên tên miền preview `ais-dev-mhhgg7o3ouayxn6vm5wwzk-976666675189.asia-southeast1.run.app` (cần xác nhận tên miền nằm đúng trong **Authorized domains** của dự án **`thai-f992a`**).
- Kiểm thử thao tác bấm trực tiếp modal Cấp quyền & tìm kiếm hồ sơ trên trình duyệt Desktop/Mobile.
- Kiểm thử trên điện thoại Android thật với `dinhxuantocpha.pages.dev`.
- Nạp tệp JSON sao lưu v4.2 thật từ bản GAS lên Firestore `thai-f992a`.

---

## 4. Việc chưa hoàn tất & hướng dẫn cho AI tiếp theo
1. **Nạp đầy đủ dữ liệu GAS (gồm `PhanQuyen`, `TaiKhoan`, `privatePii`, `HonNhan`, `The`, `GanThe`, `Album`, `KhoAnh`, `SuKien`, `LichSu`) lên Firestore `thai-f992a`:**
   - Theo `docs/HANDOVER_THAIF992A.md`, đợt nạp trước mới ghi được 376 bản ghi `members` và dừng `PERMISSION_DENIED` ở bảng kế tiếp. Vì `batchImportFullBundleToFirestore` chạy `PhanQuyen` ở bước **cuối cùng**, tài khoản Gmail/SĐT/xác minh hồ sơ chưa từng được ghi lên `thai-f992a`.
   - Yêu cầu người dùng chạy `exportGiaPhaV42ToDrive` trong bản GAS cũ → nạp JSON ở tab **Quản trị → `Nạp v4.2`** bằng tài khoản Admin `thaidx86@gmail.com` → nếu lỗi, đọc đúng dòng `[Bảng ...]` và đường dẫn `path` để đối chiếu payload với `firestore.rules`.
   - Có thể gắn thêm UI gọi `batchImportRoleBindingsToFirestore` ở tab `Tài khoản` hoặc `Nạp v4.2` nếu người dùng muốn nút "Nạp riêng bảng PhanQuyen" tách hẳn khỏi các bảng khác.
2. **Xác nhận đăng nhập Google OAuth trên AI Studio preview:**
   - Link kiểm tra: `https://console.firebase.google.com/project/thai-f992a/authentication/settings`
   - Đảm bảo có đủ: `dinhxuantocpha.pages.dev`, `giaphadinhxuan.pages.dev`, và hostname preview của AI Studio (`ais-dev-...`, `ais-pre-...`) không kèm `https://` hay `/`.
3. **Đưa code sang `BaoDoiBaoDom/GIAPHADINHXUAN` (nếu muốn phát hành lên Cloudflare Pages):**
   - Tạo **nhánh riêng** (ví dụ `feat/smart-search-rbac-modal`) rồi mới tạo Pull Request gộp vào `main` — không để hai AI Studio khác nhau cùng push trực tiếp lên `main`.
   - **Không** ghi đè `firebase-applet-config.json`, `firestore.rules` hay xóa quyền Admin gốc khi chưa được người dùng xác nhận.

---

## 5. Rủi ro, bảo mật & phương án quay lui (Rollback)
- **Bảo mật:** Không đưa danh sách Gmail/SĐT/CCCD thật hay tệp export JSON v4.2 lên chat/Git công khai. `privatePiiMap` chỉ được cấp cho `canManage`/`isAdmin`; `isSensitiveSearchQuery` tiếp tục chặn lưu PII vào lịch sử tìm kiếm.
- **Đề xuất version:** `MINOR` (tương thích ngược schema dữ liệu hiện có).
- **Rollback:** Repo gốc `BaoDoiBaoDom/GIAPHADINHXUAN` (commit `999af27`) và `BaoDoiBaoDom/dinh-xuan-toc-pha-tam` (commit `65aa7ec`) vẫn nguyên vẹn trên GitHub; 2 link Cloudflare Pages có thể quay lui tức thì qua mục **Deployments → Rollback**.

---

## 6. Danh sách file AI tiếp theo cần đọc đầu tiên
1. `docs/AI_HANDOVER_FINAL.md` (tài liệu này)
2. `docs/HANDOVER_THAIF992A.md`
3. `src/components/AdminAccountsPanel.tsx`
4. `src/App.tsx` (khu vực `handleSaveRoleBinding` / `handleDeleteRoleBinding`, dòng 1003–1210)
5. `src/lib/genealogyService.ts` (`batchImportFullBundleToFirestore` dòng 1061 & `batchImportRoleBindingsToFirestore` dòng 2114)
6. `src/utils/importer.ts` (dòng 700–740 & 1110–1240)
7. `src/lib/firebase.ts`
