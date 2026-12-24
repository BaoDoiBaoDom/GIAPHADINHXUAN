# PROJECT MANIFEST — HỒ SƠ TỔNG QUAN DỰ ÁN

## 1. Thông tin cơ bản
- **Tên dự án:** Đinh Xuân Tộc Phả (Gia Phả Đại Gia Đình Đinh Xuân)
- **Mã dự án:** `GP-DINHXUAN`
- **Mục tiêu:** Xây dựng hệ thống quản lý phả hệ, tra cứu xưng hô chuẩn văn hóa Việt Nam (+ chú thích Nghệ An), lưu trữ lịch sử dòng họ, kho ảnh/video chống trùng lặp, nhắc lịch giỗ Âm lịch – sự kiện đa kênh, đồng bộ đa nền tảng (Web PC, Web Mobile, PWA iPhone/Android & Android APK).
- **Đơn vị/chủ sở hữu:** Đại gia đình dòng họ Đinh Xuân (xã Xuân Hòa, huyện Nam Đàn, tỉnh Nghệ An)
- **Người phụ trách:** Root Admin / Chủ sở hữu dự án (`CHƯA XÁC MINH` tên cụ thể để tránh lộ PII)
- **Ngày khởi tạo:** `CHƯA XÁC MINH` (tư liệu lịch sử gốc biên soạn năm 2017)
- **Ngày cập nhật gần nhất:** 2026-12-22
- **Phiên bản mã nguồn hiện tại:** `V6.2.0` (Web GAS `6.2.0` • PWA `6.2.0` / `sw.js v68` • Schema Sheets `4.2`)
- **Trạng thái:** Đang kiểm thử & hoàn thiện phát hành `V6.2` (bản Production ổn định trước đó đang chạy trên `/exec` và Cloudflare Pages; `V6.2` đang chờ xác nhận sửa lỗi thiếu `</script>` tại `Scripts_TreeV2.html` và triển khai).

## 2. Phạm vi
### Trong phạm vi
- [x] Tra cứu thành viên thông minh đa tiêu chí (không dấu, SĐT, Email theo quyền) & hệ thống lọc 2 lớp + bảng thống kê theo Đời.
- [x] Hồ sơ thành viên chi tiết (kiểu Facebook), Dòng thời gian cuộc đời, Mộ phần + Google Maps, Nguồn tư liệu, Cột Nguồn gốc (Nội ⇄ Ngoại tại chỗ, thu gọn trên mobile).
- [x] Cây gia phả 5–7 đời tương tác (chế độ chính) và Cây các đời mới chạy song song (Dọc/Ngang, SVG Bezier, Pan/Zoom, tô sáng huyết thống).
- [x] Thuật toán tra cứu Xưng hô 7 tầng (27 tình huống kiểm thử, đối xứng 2 chiều, chuẩn VN + chú thích Nghệ An).
- [x] Thống kê trực quan 3 tầng (Chính tộc phụ hệ / Dâu-Rể / Tổng hồ sơ), Mừng thọ 4 bậc Mẫu B, Xuất CSV, Xuất/Nhập GEDCOM 5.5.1 (Dry-run), Danh bạ Mộ phần & Chuẩn hóa tên Nghĩa trang.
- [x] Kho ảnh & Video Hybrid (Google Drive Hộp thư A/B + Cloudflare R2 + YouTube/Drive), chống trùng 2 lớp (SHA-256 + dHash), gắn tọa độ khuôn mặt & Face AI chạy trên trình duyệt.
- [x] Trung tâm Cảnh báo thông minh 3 tab, Lịch Giỗ Âm lịch (xử lý tháng thiếu & tháng nhuận), Web Push VAPID, Email sáng, Xuất lịch `.ics`, sao chép Zalo.
- [x] Xác thực OTP (Email & SĐT 10–11 số + Dự phòng mã 6 số do Quản lý cấp), phân quyền phạm vi 5 đời, Nhật ký thay đổi + Rollback, Thùng rác 30 ngày.

### Ngoài phạm vi
- [ ] Thanh toán trực tuyến / quản lý quỹ tài chính dòng họ.
- [ ] Mạng xã hội nhắn tin thời gian thực (chat nội bộ).
- [ ] Lưu trữ video dung lượng lớn trực tiếp trên Google Drive (video dài dùng link YouTube Unlisted).

## 3. Người dùng và vai trò
| Vai trò | Mô tả | Quyền chính |
|---|---|---|
| **ADMIN** (`roleRank >= 3`, gồm `ROOT_ADMIN`) | Quản trị tối cao | Toàn quyền dữ liệu, quản trị tài khoản & Trạm SMS, Thùng rác 30 ngày (khôi phục / xóa vĩnh viễn Drive/R2/Face AI), backfill hash ảnh, xem lượt xem mọi hồ sơ. |
| **QUAN_LY** (`roleRank = 2`) | Ban liên lạc / Quản lý chi nhánh | Sửa/xóa toàn họ, duyệt yêu cầu định danh & đề xuất chỉnh sửa, cấp mã OTP hỗ trợ 6 số, soạn Lịch sử Dòng họ, CRUD Sự kiện dòng họ, tùy chỉnh Hero Trang chủ, Gộp hồ sơ trùng, Gộp ảnh trùng, Chuẩn hóa tên Nghĩa trang, Xuất CSV/GEDCOM, xem Nhật ký & Rollback. |
| **NGUOI_DUNG** (`roleRank = 1`, đã định danh) | Thành viên chính thức | Xem SĐT/ngày sinh/địa chỉ nội bộ, tự sửa/thêm/nối quan hệ trong phạm vi 5 đời & nhánh do mình tạo (sửa trường cấu trúc người khác tạo Đề xuất chờ duyệt), tải ảnh/video, mở Thư viện toàn họ (0 MB), nhận cảnh báo 5 đời & Web Push. |
| **KHACH** (`roleRank = 0`) | Khách chưa đăng nhập hoặc chờ định danh | Xem công khai (ẩn SĐT, CCCD, Gmail, địa chỉ chi tiết người còn sống), xem Cây, Xưng hô, Lịch sử, Lịch Giỗ công khai, Danh bạ Mộ phần; không mở được Thư viện toàn họ và không có nút chỉnh sửa. |

## 4. Nền tảng và công nghệ
- **Google Apps Script project ID:** `CHƯA XÁC MINH`
- **Runtime:** Google Apps Script V8 (`Asia/Ho_Chi_Minh`)
- **Frontend Web:** Apps Script `HtmlService`, Alpine.js `3.14.9` (CDN), Tailwind CSS Play CDN, Font Awesome `6.5.2`
- **Frontend Mobile:** PWA độc lập (`giapha-pwa/`, triển khai trên Cloudflare Pages) & Android APK (`Capacitor`/`nativeBridge.js` — `CHƯA XÁC MINH` cấu hình build APK)
- **Nơi lưu dữ liệu chính:** Google Sheets (14 bảng, SchemaVersion `4.2`)
- **Lưu trữ media:** Google Drive (Hộp thư A + Trạm lưu ảnh Hộp thư B `PHOTO_VAULT_B`), Cloudflare R2 (clip video ngắn), YouTube/Google Drive (liên kết video dài)
- **API bên ngoài:** Trạm SMS OTP (`SMS_CFG`), Cloudflare Worker (Web Push VAPID & R2 signed URL — `CHƯA XÁC MINH` URL cụ thể)
- **Repository / Công cụ đồng bộ:** `CHƯA XÁC MINH` (hiện cập nhật thủ công qua Apps Script Editor và Direct Upload Cloudflare Pages)

## 5. Môi trường
| Môi trường | Script/deployment | Mục đích | Trạng thái |
|---|---|---|---|
| Development / Editor | Apps Script Editor + thư mục cục bộ `giapha-pwa/` | Chỉnh sửa mã nguồn, chạy hàm kiểm thử Backend | Đang sửa `V6.2` |
| Production (Web) | Apps Script Web App `/exec` | Phục vụ Web PC & Web Mobile | Đang chạy bản trước `V6.2` (`CHƯA XÁC MINH` bản chính xác đang live) |
| Production (PWA) | Cloudflare Pages (`giapha-pwa/`) | Phục vụ PWA iPhone/Android & APK | `CHƯA XÁC MINH` đã đẩy `v68` chưa |

> **Lưu ý bảo mật:** Không lưu giá trị secret/token tại đây. Các Script Properties đã xác minh tồn tại qua log `runProductionHealthCheck`: `ROOT_ADMIN`, `IDE_OWNER`, `SMS_CFG`, `PHOTO_VAULT_B` (chỉ xác nhận cờ `true`, không ghi giá trị).

## 6. Module chính
| Module | Mục đích | Trạng thái | Tài liệu |
|---|---|---|---|
| Lõi Phả hệ & Quan hệ | CRUD thành viên, hôn nhân, nối/gỡ 5 quan hệ, kiểm tra vòng lặp | Hoàn thành (đã chạy trên 373 HS) | `FUNCTION_CATALOG.md` |
| Cây 5–7 đời (Chính) | Sơ đồ trực quan quanh trung tâm, 2 chế độ Gọn/Đầy đủ, In A4/A3/A2 | Hoàn thành đến `Z1` | `PROJECT_ARCHITECTURE.md` |
| Cây các đời mới (Song song) | Tidy Tree Dọc/Ngang, SVG Bezier, Pan/Zoom, tô sáng huyết thống | Đang kiểm thử `Z2–Z4` (cần xác nhận vá `</script>`) | `AI_HANDOVER.md` |
| Xưng hô & Lịch sử | 7 tầng xưng hô (27 ca) + Trình đọc/soạn Lịch sử 4 phần | Hoàn thành (đã vá `PHAN_3`) | `TEST_CASES.md` |
| Kho ảnh, Face AI & Video | 3 phân khu, chống trùng SHA-256/dHash, tọa độ, Face AI, Video R2/YT | Đang chờ chạy `setupVideoV4Schema` trên Sheets | `BUG_TRACKER.md` |
| Cảnh báo, Lịch Âm & Push | Nhắc Giỗ/Sinh nhật/Sự kiện/Mừng thọ, `.ics`, Web Push, Zalo | Hoàn thành | `FUNCTION_CATALOG.md` |
| Danh bạ Mộ phần & Chuẩn hóa | Gom nhóm Nghĩa trang, chỉ đường Maps, gộp trùng Dry-run | Hoàn thành mã nguồn `Y2a–Y2b` (chưa có log test runtime) | `CHANGELOG.md` |

## 7. Quyết định và giả định quan trọng
| Mã | Quyết định/giả định | Lý do | Ngày | Trạng thái |
|---|---|---|---|---|
| ADR-001 | Tách PWA độc lập (`giapha-pwa/`) giao tiếp GAS qua `ApiGateway.gs` (`doPost`) | Tránh giới hạn iframe GAS trên iOS/Android, hỗ trợ offline SWR, Web Push & cài màn hình chính | Trước `V5.0` | Đã duyệt |
| ADR-002 | Cây các đời mới chạy song song với Cây 5 đời cũ (`v1` mặc định) | Đảm bảo không gián đoạn người dùng lớn tuổi trong thời gian nâng cấp | 2026-12-22 | Đã duyệt |
| ADR-003 | Vẽ SVG Bezier bằng `createElementNS`, không dùng `<template x-for>` trong `<svg>` | Trình duyệt HTML5 phân tích `<template>` trong `<svg>` khác chuẩn DOM, dễ gây lỗi Alpine | 2026-12-22 | Đã duyệt |
| ADR-004 | Không đặt `<?!= include(...) ?>` lồng trong tệp con HTML của GAS | `HtmlService` chỉ biên dịch scriptlet ở tệp gốc `Index.html` | 2026-12-22 | Đã duyệt |

## 8. Rủi ro và giới hạn
- **Quota GAS:** Giới hạn 6 phút/lượt chạy, `MailApp` 100 email/ngày (log thực tế: `MailApp còn=100`), hạn mức gọi đồng thời.
- **Quy mô dữ liệu:** Hiện tại 373 hồ sơ hoạt động, 94 hôn nhân. Phân trang Trang chủ (`+36` Web / `+40` PWA) và giới hạn 450 nhánh trên Cây mới đảm bảo mượt cho quy mô dưới ~2.000 hồ sơ.
- **Tailwind Play CDN:** Đang biên dịch CSS runtime trên trình duyệt (từng gây ghi đè `.pt-safe` trên iPhone, đã vá bằng `!important`).
- **Rủi ro vận hành:** Cần chạy `setupVideoV4Schema` để hoàn tất 4 cột Video trên `KhoAnh`, và xác nhận lại `runProductionHealthCheck` đạt `7/7 PASS` sau khi vá `Scripts_TreeV2.html`.

## 9. Liên kết tài liệu
- Kiến trúc: `docs/PROJECT_ARCHITECTURE.md`
- Schema: `docs/DATABASE_SCHEMA.md`
- Danh mục chức năng: `docs/FUNCTION_CATALOG.md`
- Lịch sử: `docs/CHANGELOG.md`
- Lỗi: `docs/BUG_TRACKER.md`
- Kiểm thử: `docs/TEST_CASES.md`
- Bàn giao: `docs/AI_HANDOVER.md`

## 10. Tiêu chí hoàn thành dự án (Mốc `V6.2`)
- [ ] `runProductionHealthCheck()` đạt `7/7 PASS` (`blocks=15, syntaxErrors=0`).
- [ ] `setupVideoV4Schema()` đã chạy và `runPhaseVFullBackendCheck()` đạt `5/5 PASS`.
- [ ] `verifyBurialY2ReadOnly()` đạt `3/3 PASS` & `verifyPhaseX3TrashCleanupReadOnly()` đạt `2/2 PASS`.
- [ ] Web `window.runGiaPhaUiTest()` đạt `17/17 PASS` sau khi triển khai phiên bản mới lên `/exec`.
- [ ] PWA `window.runGiaPhaPwaTest()` đạt `10/10 PASS` sau khi đẩy `v68` lên Cloudflare Pages.
- [ ] Người dùng nghiệm thu thực tế trên PC và iPhone.