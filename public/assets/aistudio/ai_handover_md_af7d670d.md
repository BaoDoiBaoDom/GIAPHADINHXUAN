# AI HANDOVER — BÀN GIAO DỰ ÁN CHO AI KHÁC

## 1. Trạng thái bàn giao
- **Dự án:** Đinh Xuân Tộc Phả (`GP-DINHXUAN`)
- **Ngày/giờ cập nhật:** 2026-12-22 23:23 (+07)
- **Phiên bản mã nguồn:** `V6.2.0` (Web GAS `6.2.0` • PWA `6.2.0` / `sw.js v68` • Schema `4.2`)
- **Git commit/tag:** Không dùng Git (quản lý trực tiếp trên Google Apps Script Editor + thư mục `giapha-pwa/` đẩy lên Cloudflare Pages)
- **Môi trường đang làm việc:** Apps Script Editor + Cloudflare Pages (Direct Upload)
- **AI bàn giao:** Gemini (`@trolygps`)
- **Trạng thái tổng thể:** **Đang kiểm thử & chốt phát hành `V6.2`** (chưa hoàn tất nghiệm thu cuối).

## 2. Tóm tắt mục tiêu và kiến trúc
- **Mục tiêu:** Ứng dụng Tộc Phả điện tử đồng bộ 100% giữa Web PC, Web Mobile, PWA iPhone/Android và Android APK, tối ưu cho cả người lớn tuổi (Chữ lớn A+, Tương phản cao) lẫn Quản lý dòng họ.
- **Kiến trúc:** Hybrid 2 mặt trận dùng chung 1 Backend Google Apps Script:
  - **Web App:** `HtmlService` (`Index.html` nhúng các `Tab_*.html`, `Modals_*.html`, `Scripts_*.html`) gọi `google.script.run`.
  - **PWA / APK:** Ứng dụng độc lập (`giapha-pwa/`) gọi HTTP POST JSON qua `ApiGateway.gs` (whitelist tĩnh), có Service Worker `sw.js` + IndexedDB SWR cache.
- **Công nghệ:** Google Apps Script V8, Alpine.js `3.14.9`, Tailwind CSS Play CDN, Font Awesome `6.5.2`, SVG Bezier thuần JS (0 thư viện đồ thị ngoài).
- **Nơi lưu dữ liệu:** Google Sheets (14 bảng + `MauKhuonMat`), Google Drive (Hộp thư A & Trạm ảnh Hộp thư B), Cloudflare R2 (clip video ngắn), YouTube/Drive (link video dài).
- **Cách triển khai:**
  - Web GAS: Chạy `runProductionHealthCheck()` -> `Triển khai -> Quản lý các mục triển khai -> Phiên bản mới`.
  - PWA: Nâng `SHELL_CACHE_NAME` trong `giapha-pwa/sw.js` -> kéo thả thư mục `giapha-pwa/` lên Cloudflare Pages.

## 3. Những thông tin đã xác minh (có bằng chứng log / mã nguồn)
| Nội dung | Bằng chứng/file | Ngày xác minh |
|---|---|---|
| Dữ liệu thật: 373 hồ sơ hoạt động, 94 hôn nhân, 0 vòng lặp, 373/373 phân nhánh, 1 ADMIN, 2 QUAN_LY, 3 thùng rác | Log `runProductionHealthCheck` (15:46:32) | 2026-12-22 |
| SchemaVersion `4.2` (14 bảng), múi giờ `Asia/Ho_Chi_Minh`, 6 Trigger tự động đang hoạt động, `ApiGateway` mở 12/12 hàm cốt lõi & chặn bảo trì | Log `runProductionHealthCheck` (15:46:25–36) | 2026-12-22 |
| Thiếu 4 cột Video V4 trên sheet `KhoAnh` (`LoaiMedia`, `NguonMedia`, `Thumb_URL`, `ThoiLuong`) | Log `runPhaseVFullBackendCheck` (21:38:15) | 2026-12-22 |
| Lỗi cú pháp `#14: Unexpected token '<'` (`blocks=14`) do thiếu `</script>` cuối `Scripts_TreeV2.html` | Log `runProductionHealthCheck` (15:46:31) | 2026-12-22 |
| Đã đọc mã nguồn thực tế các tệp cốt lõi: `Index.html`, `Tab_Home.html`, `Tab_Profile.html`, `Tab_Tree.html`, `Tab_Stats.html`, `Modals_Member.html`, `Modals_Phase4.html`, `Modals_V45.html`, `Scripts.html`, `Scripts_Profile.html`, `Scripts_Phase4.html`, `AdminOps.gs`, `ApiGateway.gs`, `giapha-pwa/index.html`, `app.js`, `kinship.js`, `mobileOps.js`, `alertsPwa.js` | Tệp người dùng đính kèm trong phiên | 2026-12-22 |

## 4. Cấu trúc mã nguồn hiện tại
Xem bảng chi tiết trong `docs/PROJECT_ARCHITECTURE.md` (Mục 4). Các tệp mới tạo trong các đợt gần nhất:
- Web/Backend: `BurialOps.gs` (Y2a), `Scripts_X4.html` (X4a/Y2a), `Modals_X4.html` (X4a/Y2a), `Scripts_TreeV2.html` (Z2/Z4), `TreeV2_View.html` (Z2/Z4).
- PWA: `giapha-pwa/js/x4ToolsPwa.js` (X4b/Y2b), `giapha-pwa/js/treeV2Pwa.js` (Z3/Z4).

## 5. Chức năng đã hoàn thành (phân biệt mã nguồn vs kiểm thử)
> **Cảnh báo bàn giao:** Toàn bộ các đợt **W1–W3, X1–X4, Y1–Y3, Z1–Z4** đã được viết đầy đủ mã nguồn cho cả Web và PWA, nhưng **chưa có log xác nhận nghiệm thu cuối cùng cho mốc `V6.2`**. Chỉ coi là `ĐÃ XÁC MINH` các hạng mục có log ở Mục 3.

## 6. Công việc đang thực hiện & Thay đổi chưa triển khai
| Công việc | Tiến độ | File/module liên quan | Bước tiếp theo |
|---|---|---|---|
| Vá lỗi thiếu `</script>` cuối `Scripts_TreeV2.html` | Đã hướng dẫn sửa, chờ người dùng xác nhận | `Scripts_TreeV2.html` | Chạy lại `runProductionHealthCheck()` -> đạt `7/7 PASS` (`blocks=15`) |
| Khởi tạo 4 cột Video V4 trên sheet `KhoAnh` | Đã hướng dẫn, chưa có log xác nhận | `VideoOps.gs` | Chạy `setupVideoV4Schema()` -> `runPhaseVFullBackendCheck()` (`5/5 PASS`) |
| Triển khai & nghiệm thu mốc `V6.2` | Chưa triển khai Production | Web `/exec` & Cloudflare Pages (`sw.js v68`) | Phát hành Web + đẩy PWA -> chạy `window.runGiaPhaUiTest()` (`17/17`) & `window.runGiaPhaPwaTest()` (`10/10`) |

## 7. Lỗi và vấn đề tồn tại
- **BUG-001 (HIGH):** `Scripts_TreeV2.html` thiếu `</script>` (đã hướng dẫn vá, cần chạy lại health check xác nhận).
- **BUG-002 (MEDIUM):** Sheet `KhoAnh` thiếu 4 cột Video V4 (cần chạy `setupVideoV4Schema()`).
- Chi tiết xem `docs/BUG_TRACKER.md`.

## 8. Quyết định kỹ thuật quan trọng
| Quyết định | Lý do | Tác động |
|---|---|---|
| Không đặt `<?!= include(...) ?>` lồng trong tệp HTML con | `HtmlService` chỉ biên dịch scriptlet ở tệp gốc `Index.html` | Mọi tệp view mới như `TreeV2_View.html` phải nhúng trực tiếp từ `Index.html` |
| Không đặt `<template x-for>` bên trong `<svg>` | Tránh lỗi HTML5 parser & giữ `0 template lỗi` cho Alpine.js | Đường cong SVG Bezier vẽ bằng `document.createElementNS` |
| Giữ Cây 5 đời (`v1`) làm mặc định, Cây mới (`v2`) chạy song song | An toàn cho người dùng hiện tại khi thử nghiệm giao diện mới | Dễ dàng chuyển `v2` làm mặc định sau khi người dùng nghiệm thu |
| Mọi bộ đệm tính toán client đặt ngoài Alpine Proxy (`window.__gp*Cache`) | Tránh vòng lặp phản ứng của Alpine.js v3 | Bắt buộc xóa/vô hiệu cache khi thay đổi dữ liệu hoặc `dataRevision` |
| Quy tắc giao tiếp với chủ dự án | Chủ dự án yêu cầu **không tự ý thay đổi giao diện/tính năng ở vị trí khác khi chưa hỏi**, luôn hướng dẫn sửa theo cụm mã nguồn có mốc đầu–cuối rõ ràng, đồng bộ Web PC + Web Mobile + PWA | AI tiếp theo phải tuân thủ nghiêm ngặt quy tắc này |

## 9. Rủi ro và điều chưa xác minh
- Chưa có mã nguồn thực tế của `Code.gs`, `Auth.gs`, `Auth_Phone.gs`, `VideoOps.gs`, `MigrationBackup.gs`, `giapha-pwa/sw.js`, `giapha-pwa/js/apiBridge.js`, `giapha-pwa/js/config.js` trong phiên này — **AI tiếp theo cần yêu cầu người dùng gửi tệp thực tế trước khi sửa bất kỳ tệp nào trong số này**.
- Chưa xác minh phiên bản thực tế đang live trên `/exec` và Cloudflare Pages có khớp 100% với toàn bộ các cụm đã gửi từ Đợt W1 đến Z4 hay không.
- Đang dùng Tailwind Play CDN runtime; cần cẩn trọng với độ ưu tiên CSS (`.pt-safe`/`.pb-safe` phải giữ `!important`).

## 10. Các file AI tiếp theo phải đọc
1. `docs/AI_HANDOVER.md` (file này)
2. `docs/PROJECT_MANIFEST.md`
3. `docs/PROJECT_ARCHITECTURE.md`
4. `docs/DATABASE_SCHEMA.md`
5. `docs/FUNCTION_CATALOG.md`
6. `docs/CHANGELOG.md`
7. `docs/BUG_TRACKER.md`
8. `docs/TEST_CASES.md`
9. Mã nguồn thực tế mới nhất do người dùng cung cấp khi bắt đầu tác vụ.

## 11. Việc cần làm tiếp theo (theo thứ tự ưu tiên)
1. Xác nhận người dùng đã vá `</script>` cuối `Scripts_TreeV2.html` và `runProductionHealthCheck()` đạt **`7/7 PASS`** (`blocks=15, syntaxErrors=0`).
2. Xác nhận người dùng đã chạy `setupVideoV4Schema()` và `runPhaseVFullBackendCheck()` đạt **`5/5 PASS`**.
3. Triển khai Web GAS `V6.2` lên `/exec` & đẩy `giapha-pwa/` (`v68`) lên Cloudflare Pages.
4. Chạy đủ bộ kiểm thử tự động (`17/17` Web, `10/10` PWA) và nghiệm thu thực tế trên PC + iPhone; cập nhật lại `TEST_CASES.md` và `BUG_TRACKER.md`.

## 12. Câu lệnh tiếp tục dự án
> Hãy tiếp nhận dự án theo `AI_HANDOVER.md`. Đọc toàn bộ 8 tệp hồ sơ trong `docs/` và đối chiếu trạng thái thực tế. Trước tiên, hãy tóm tắt trạng thái hiện tại, hỏi tôi kết quả chạy lại `runProductionHealthCheck()` (`7/7 PASS`) và `setupVideoV4Schema()`. Không sửa code cho đến khi đã xác nhận đúng phiên bản đang chạy và phạm vi công việc tiếp theo.

## 13. Xác nhận bàn giao
- [x] Đã tạo đầy đủ 8 tệp hồ sơ dự án.
- [x] Đã ghi rõ phần chưa kiểm thử và thông tin `CHƯA XÁC MINH`.
- [x] Đã loại bỏ toàn bộ secret, token, API key và dữ liệu cá nhân nhạy cảm khỏi hồ sơ.
- [ ] Người dùng xuất/lưu kèm mã nguồn mới nhất từ Apps Script Editor & `giapha-pwa/` vào thư mục bàn giao.
- [ ] Người dùng xác nhận đã chạy `backupDatabaseDaily` trước khi chuyển giao.