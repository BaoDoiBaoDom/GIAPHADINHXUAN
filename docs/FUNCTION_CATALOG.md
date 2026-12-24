# DANH MỤC CHỨC NĂNG & ĐỐI CHIẾU BẢN CŨ — FUNCTION CATALOG
**Dự án:** Đinh Xuân Tộc Phả (`v5.0.0-RC1`)  
**Ngày cập nhật:** 23/12/2026  

---

## 1. Bảng đối chiếu chức năng: Bản cũ (Google Apps Script) vs. Bản mới (Web/PWA v5.0)

| Nhóm nghiệp vụ | Chức năng cụ thể | Trạng thái | Ghi chú đối chiếu chi tiết |
| :--- | :--- | :--- | :--- |
| **Trang chủ & Tra cứu** | Tìm kiếm thông minh theo Họ tên, Tên tự, Chi, Năm sinh, Ngày giỗ, Mộ phần | **Nâng cấp** | Giao diện trang chủ gọn nhẹ kiểu Google (`SearchHomeView.tsx`), tốc độ lọc tức thời trên client, hỗ trợ không dấu tiếng Việt & bảng lệnh nhanh `Ctrl+K`. |
| **Trang chủ & Tra cứu** | Tìm kiếm thành viên theo địa chỉ Gmail | **Nâng cấp (Khôi phục đồng bộ)** | Đã tích hợp tìm theo Gmail ở cả thanh tìm trang chủ, Danh bạ và `Ctrl+K` (`buildAuthorizedMemberEmailMap`), chỉ hiển thị/khớp cho Admin hoặc đúng chủ tài khoản, ẩn tuyệt đối với Khách xem. |
| **Trang chủ & Tra cứu** | Tùy chỉnh giao diện Trang chủ nâng cao | **Giữ nguyên & Nâng cấp** | Khôi phục đầy đủ qua nút `Tùy chỉnh trang chủ` (`TuyChinhTrangChu_JSON`): đổi bố cục Tối giản / Bảng tổng quan Cổ điển, ẩn/hiện thẻ thống kê, băng tin giỗ, trích dẫn sử tộc, sửa tiêu đề & câu đề từ. |
| **Định danh nhanh** | Tính năng **"Tôi là ai"** | **Đã loại bỏ theo yêu cầu** | Đã gỡ bỏ hoàn toàn khỏi giao diện Trang chủ, Danh bạ, Hồ sơ và Ngăn kéo; thay thế bằng hệ thống xác thực tài khoản 3 cấp gắn `verifiedMemberId` và tìm xưng hô trực tiếp. |
| **Quản lý Thành viên** | Danh bạ 2 tầng (Toàn họ / Chính tộc / Dâu-Rể / Còn sống / Chưa nối cây + Bảng theo Đời) | **Giữ nguyên & Nâng cấp** | Giữ nguyên quy tắc lọc 2 tầng (`evaluateDirectoryFilters`), bổ sung ngăn kéo xem nhanh (`QuickProfileDrawer`) giảm số lần chuyển trang. |
| **Quản lý Thành viên** | Thêm / Sửa / Xóa mềm (Thùng rác 30 ngày) / Khôi phục / Xóa vĩnh viễn | **Nâng cấp** | Bổ sung chặn vòng lặp đồ thị, chặn trùng ID cả thùng rác, xóa vĩnh viễn dọn sạch liên kết mồ côi (`planMemberPurge`), kiểm soát xung đột `version`. |
| **Quan hệ Hôn nhân** | Đa phối ngẫu (`first_wife`, `concubine`, `remarried`, `divorced`, `widowed`, `separated`) | **Giữ nguyên & Nâng cấp** | Chuẩn hóa chống trùng cặp vợ–chồng (`HIGH-02`), đồng bộ 2 chiều mảng `spouseIds` và bảng `HonNhan`. |
| **Phả đồ & Cây gia phả** | Cây 5 đời (V1) & Cây toàn họ đa đời (V2) | **Nâng cấp** | Hoàn thiện nút **Rút gọn tròn** (`compact`) giống bản cũ cho cả V1 (nhảy lên bậc Cha, nút tròn có viền & tooltip) và V2 (hình tròn/huy hiệu trên canvas & SVG xuất bản). |
| **In ấn Phả đồ** | In & Xuất sơ đồ phả hệ khổ lớn | **Bổ sung mới** | `TreePrintStudioModal.tsx` hỗ trợ xuất Vector SVG chuẩn in ấn khổ lớn (`renderTreeV2LayoutToArchivalSvg`), PNG độ phân giải cao và PDF. |
| **Xưng hô & Huyết thống** | Tra cứu xưng hô V6 & đường huyết thống | **Giữ nguyên & Nâng cấp** | Hỗ trợ trực hệ, bàng hệ, dâu/rể, anh em cùng cha khác mẹ (`analyzeKinshipV6`), có bảo vệ chống vòng lặp đồ thị. |
| **Thống kê & Báo cáo** | Thống kê theo Đời, Chi phụ hệ (Bất biến #14), 2 trục Thẻ, Xuất CSV / GEDCOM / JSON | **Nâng cấp** | Kiểm chứng toán học Bất biến #14 (tổng các chi + cụ tổ + chưa nối cây = 100% thành viên); xuất CSV UTF-8 BOM mở trực tiếp trên Excel không lỗi phông; xuất GEDCOM 5.5.1. |
| **Di sản & Sinh hoạt** | Lịch giỗ Âm lịch, Mừng thọ, Mộ phần & Chuẩn hóa nghĩa trang (X4 / Y2b) | **Giữ nguyên & Nâng cấp** | Chuông thông báo trượt (`AlertsDrawer`), chia sẻ tóm tắt Zalo, tách GPS/Google Maps an toàn khi chuẩn hóa mộ phần. |
| **Kho Tư liệu & Ảnh** | Album, Ảnh, Video (YouTube/Drive/R2), Gắn thẻ khuôn mặt (Face-tag) & Tài liệu PDF/Hồ sơ | **Nâng cấp** | Mở rộng thêm loại `document` (sắc phong, gia phả cũ, bằng khen) gắn trực tiếp theo từng hồ sơ thành viên. |
| **Sử tộc & Dòng thời gian** | Sử tộc (Chronicle) & Dòng thời gian dòng họ | **Nâng cấp** | Bổ sung bộ tổng hợp dòng thời gian (`buildClanTimeline`) và trình đọc Sử tộc định dạng sạch. |
| **Phân quyền & Tài khoản** | Phân quyền tài khoản theo Gmail (tương thích `PhanQuyen` cũ) + RBAC 3 cấp | **Nâng cấp** | Hợp nhất 4 nguồn (`users`, `admins`, `roleBindings`, Bootstrap Admin) trong tab `Tài khoản` (`AdminAccountsPanel.tsx`), hỗ trợ lọc theo Gmail, cấp/thu hồi quyền, nhập trực tiếp từ sheet `PhanQuyen` bản GAS. |
| **An toàn & Dự phòng** | Chuyển về Bản cũ phòng rủi ro | **Bổ sung mới** | 2 lớp bảo vệ: (1) Nút **Mở Bản cũ (GAS)** trỏ thẳng URL Web App GAS (`LegacyGasUrl`); (2) Nút **Chuyển về Bản cũ (v4)** mở giao diện cổ điển dùng chung dữ liệu Firestore. |
| **Hiệu năng & Ngoại tuyến** | PWA cài đặt trên điện thoại & Đồng bộ tăng trưởng (Delta Sync) | **Bổ sung mới** | Tải tức thì từ bộ đệm cục bộ, chỉ kéo bản ghi thay đổi theo `updatedAt`; chịu tải tốt 500–1.000 thành viên dưới 200ms. |
| **Tích hợp Google Sheets trực tiếp** | Ghi trực tiếp vào Google Sheets qua `google.script.run` | **Thay đổi kiến trúc** | Bản v5.0 dùng Cloud Firestore thay vì gọi `google.script.run` (tránh giới hạn tốc độ & khóa ô Sheets). Đồng bộ với Sheets thực hiện qua cầu nối JSON Schema v4.2 (`Nạp v4.2` / `Sức khỏe & Xuất`). |

---

## 2. Danh mục các hàm nghiệp vụ cốt lõi (Core Functions)

| Tệp nguồn | Hàm / Thành phần chính | Đầu vào → Đầu ra |
| :--- | :--- | :--- |
| `src/utils/lineage.ts` | `computeLineageAndTagsMap`, `evaluateDirectoryFilters`, `computeClanStatsSummary` | Danh sách thành viên + hôn nhân + thẻ → Bản đồ đời/huyết thống, kết quả lọc 2 tầng, thống kê tổng quan |
| `src/utils/genealogy.ts` | `buildTree5`, `getChildren`, `getSpouses`, `getSiblings`, `getMemberMarriages`, `computeClanStats` | Mã thành viên + mảng dữ liệu → Cấu trúc cây 5 đời, danh sách con/vợ chồng/anh chị em |
| `src/utils/treeV2.ts` | `computeTreeV2Layout`, `getAncestorChain`, `expandOneMoreLevelMap` | Tùy chọn hướng, chế độ `compact` tròn, lọc phụ hệ → Tọa độ nút & đường nối Bezier |
| `src/utils/kinship.ts` | `analyzeKinshipV6` | `idA`, `idB`, `members`, `marriages` → Đường nối huyết thống/hôn phối & cách xưng hô 2 chiều |
| `src/utils/validation.ts` | `validateMemberInput`, `validateMemberGraphIntegrity`, `validatePrivatePiiInput`, `sanitizeExternalUrl` | Dữ liệu form + đồ thị hiện có → Kết quả kiểm định hợp lệ / danh sách lỗi chi tiết |
| `src/utils/rbacTools.ts` | `buildUnifiedAccountDirectory`, `buildAuthorizedMemberEmailMap`, `parseHomeCustomization`, `sanitizeLegacyGasUrl` | Dữ liệu tài khoản/cấu hình → Danh bạ phân quyền hợp nhất, bản đồ Gmail bảo mật, cấu hình trang chủ, URL GAS chuẩn HTTPS |
| `src/utils/phase3Tools.ts` | `runGenealogyHealthCheck`, `buildBackupJsonV42`, `parseFaceTagPins`, `detectVideoSource` | Toàn bộ kho phả hệ → Báo cáo sức khỏe 7 điểm, bản sao lưu JSON v4.2 ẩn PII |
| `src/utils/phase4Tools.ts` | `findDuplicateMemberCandidates`, `planMemberMerge`, `planMemberPurge`, `planMemberRollback`, `computePatrilinealBranches`, `exportMembersToCsv`, `exportGenealogyToGedcom` | Kho dữ liệu hiện tại → Kế hoạch gộp/xóa/hoàn tác nguyên tử, thống kê chi phụ hệ Bất biến #14, chuỗi CSV/GEDCOM |
| `src/utils/phase5Tools.ts` | `buildClanTimeline`, `searchGlobalCommandPalette`, `renderTreeV2LayoutToArchivalSvg` | Dữ liệu phả hệ / truy vấn / bố cục cây V2 → Dòng thời gian, kết quả tìm `Ctrl+K`, mã SVG in ấn |
| `src/utils/importer.ts` | `parseSchemaV42Bundle`, `APPS_SCRIPT_V42_EXPORT_SNIPPET` | Chuỗi JSON v4.2 từ GAS (kể cả `PhanQuyen`) → Bộ thực thể đã làm sạch sẵn sàng nạp Firestore |
| `src/lib/genealogyService.ts` | `fetchAllGenealogyData`, `fetchDeltaGenealogyData`, `saveMemberWithLock`, `saveRoleBinding`, `importSchemaV42Bundle` | Thao tác CRUD có kiểm soát `version`, tách ghi PII, ghi nhận `auditLogs` |
