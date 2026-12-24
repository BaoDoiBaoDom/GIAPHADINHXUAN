# PROJECT ARCHITECTURE — KIẾN TRÚC DỰ ÁN

## 1. Tổng quan
- **Tên dự án:** Đinh Xuân Tộc Phả
- **Phiên bản kiến trúc:** `V6.2`
- **Ngày cập nhật:** 2026-12-22
- **Người/AI cập nhật:** Gemini (`@trolygps`)
- **Trạng thái:** Approved (đang chạy Production cho phần lõi, đang nghiệm thu `V6.2`)

## 2. Sơ đồ tổng thể

```text
[Người dùng Web PC / Web Mobile]                 [Người dùng PWA iPhone/Android & APK]
               |                                                   |
               v                                                   v
 [Apps Script HtmlService: Index.html]            [Cloudflare Pages: giapha-pwa/index.html]
   (Alpine.js 3.14.9 + Tailwind CDN)                (Alpine.js 3.14.9 + SW v68 + IndexedDB SWR)
               |                                                   |
       google.script.run                                  HTTP POST (JSON)
               |                                                   |
               +-----------------------+   +-----------------------+
                                       |   |
                                       v   v
                        [Apps Script Backend (V8) + ApiGateway.gs]
                                       |
         +-----------------------------+-----------------------------+
         |                             |                             |
         v                             v                             v
 [Auth & Phân quyền 5 đời]     [Nghiệp vụ & Kiểm toán]      [Triggers tự động]
 (OTP Email/SĐT, Token)        (Phả hệ, Ảnh/Video, Mộ       (Email sáng, Push,
                                phần, Lịch sử, GEDCOM)       Backup, Archive Log)
         |                             |                             |
         +-----------------------------+-----------------------------+
                                       |
         +-----------------------------+-----------------------------+
         |                             |                             |
         v                             v                             v
  [Google Sheets (14 bảng)]    [Google Drive A & B]       [Dịch vụ ngoài]
  (SchemaVersion 4.2)          (Ảnh, Thumbnail, Backup)   (Cloudflare R2 Video,
                                                           Worker Web Push, SMS GW)
```

## 3. Thành phần
| Thành phần | Công nghệ | Trách nhiệm | Đầu vào/đầu ra |
|---|---|---|---|
| Web Frontend | GAS `HtmlService`, Alpine.js `3.14.9`, Tailwind CDN | Giao diện PC & Mobile đầy đủ nghiệp vụ quản trị (GEDCOM, CSV, Rollback, Thùng rác, Gộp trùng) | Gọi `google.script.run` / nhận JSON |
| PWA / APK Frontend | HTML5, Alpine.js `3.14.9`, Service Worker (`sw.js`), `apiBridge.js` | Ứng dụng di động tải nhanh (SWR cache), cảm ứng mượt, Web Push nền, offline đọc dữ liệu tạm | Gửi `POST` JSON tới `ApiGateway.gs` |
| Backend & API Gateway | Google Apps Script V8 (`*.gs`) | Xác thực token, kiểm tra quyền theo vai trò & phạm vi 5 đời, khóa ghi `LockService`, ghi `NhatKy` | JSON chuẩn `{ success, code, message, ... }` |
| Cơ sở dữ liệu | Google Sheets (14 sheets) | Lưu toàn bộ dữ liệu phả hệ, hôn nhân, ảnh/video, thẻ, tài khoản, nhật ký | Đọc/ghi theo lô (`getDisplayValues` / `setValues`) |
| Lưu trữ Media | Google Drive (Hộp thư A & B) + Cloudflare R2 + YouTube | Lưu ảnh nén (chống trùng SHA-256/dHash), clip video ngắn (R2), link video dài (YouTube/Drive) | URL `lh3.googleusercontent.com`, Base64 proxy, `r2://` signed URL |

## 4. Cấu trúc thư mục/file thực tế
### A. Backend & Web Frontend (Google Apps Script)
| Đường dẫn | Vai trò | Trạng thái | Ghi chú |
|---|---|---|---|
| `Code.gs` | Entry point (`doGet`, `include`), dữ liệu chính, `runSelfTestGiaPha` | `EXISTS` | `CHƯA XÁC MINH` toàn văn trong phiên này |
| `ApiGateway.gs` | Cổng HTTP POST `doPost` ánh xạ tĩnh whitelist cho PWA/APK | `EXISTS` | Đã mở `standardizeBurialLocations`, `saveEvent`, `deleteEvent` |
| `AdminOps.gs` | Duyệt đề xuất, Thùng rác 30 ngày (dọn Drive/R2/Face AI), Nhật ký, Rollback, phân nhánh gia đình | `EXISTS` | Đã cập nhật Đợt X3 |
| `Phase4Ops.gs` | Album, Kho ảnh, Lịch sử Dòng họ (đã vá `PHAN_3`), Gộp hồ sơ, Xuất CSV | `EXISTS` | Đã cập nhật Đợt X1 |
| `PhotoDedup.gs` | Thư viện toàn họ (khóa `NGUOI_DUNG+`, lọc Video), chống trùng, đếm tham chiếu Drive A/B | `EXISTS` | Đã cập nhật Đợt W1 |
| `BurialOps.gs` | Tách địa danh/Maps, chuẩn hóa & gộp trùng tên Nghĩa trang (Dry-run + ghi lô) | `EXISTS` | Tạo mới ở Đợt Y2a |
| `VideoOps.gs` | Schema Video V4 (`setupVideoV4Schema`), Cloudflare R2, YouTube/Drive | `EXISTS` | Cần chạy `setupVideoV4Schema` |
| `MigrationBackup.gs` | `runProductionHealthCheck`, sao lưu hằng ngày, bảo trì | `EXISTS` | Đã chạy log `6/7 PASS` |
| `Index.html` | Khung gốc Web App, CSS mạch nối Cây, nhúng tất cả Tab/Modal/Script | `EXISTS` | Có 15 khối `<script>` nội tuyến |
| `Tab_Home.html`, `Tab_History.html`, `Tab_Profile.html`, `Tab_Tree.html`, `Tab_Stats.html` | 5 Tab chính giao diện Web | `EXISTS` | Đã tối ưu phân trang `+36`, bộ đệm Hồ sơ, Cây Z1–Z2 |
| `TreeV2_View.html` | Giao diện Cây các đời mới chạy song song (nhúng từ `Index.html`) | `EXISTS` | Tạo mới ở Đợt Z2–Z4 |
| `Modals_Member.html`, `Modals_Phase4.html`, `Modals_V45.html`, `Modals_Video.html`, `Modals_X4.html`, `Drawer_Alerts.html`, `Modals_Core.html`, `Modals_Phase1.html`, `Modals_Phase2.html` | Các hộp thoại nghiệp vụ & Ngăn cảnh báo | `EXISTS` | Đã đồng bộ Đổi Avatar/Bìa 3 tab, Tải ảnh 2 bước, Chuẩn hóa Mộ phần |
| `Scripts.html`, `Scripts_Auth.html`, `Scripts_Tags.html`, `Scripts_Profile.html`, `Scripts_Stats.html`, `Scripts_AdminOps.html`, `Scripts_Alerts.html`, `Scripts_Phase4.html`, `Scripts_FaceAi.html`, `Scripts_Video.html`, `Scripts_V45.html`, `Scripts_X4.html`, `Scripts_TreeV2.html` | Các mô-đun logic Alpine.js phía Web | `EXISTS` | `Scripts_TreeV2.html` cần xác nhận đã đóng `</script>` |

### B. PWA & Android APK (`giapha-pwa/`)
| Đường dẫn | Vai trò | Trạng thái | Ghi chú |
|---|---|---|---|
| `giapha-pwa/index.html` | Giao diện đơn trang 5 Tab + toàn bộ Modal PWA | `EXISTS` | Đồng bộ 1:1 Web (Safe-Area iOS, Cây Z1/Z3–Z4, Mộ phần Y2b) |
| `giapha-pwa/sw.js` | Service Worker cache shell & nhận Web Push nền | `EXISTS` | Đích precache `v68` (gồm `x4ToolsPwa.js`, `treeV2Pwa.js`) |
| `giapha-pwa/js/config.js`, `apiBridge.js`, `nativeBridge.js` | Cấu hình `/exec`, cầu nối API + SWR cache, cầu nối Android APK | `EXISTS` | `CHƯA XÁC MINH` toàn văn trong phiên này |
| `giapha-pwa/js/kinship.js` | Lõi Cây 5–7 đời, Chuỗi Các đời, Xưng hô 7 tầng (27 ca), Thống kê | `EXISTS` | Đồng bộ 100% Web |
| `giapha-pwa/js/mobileOps.js` | Quyền 5 đời, CRUD hồ sơ/hôn nhân, Thẻ 2 trục, Duyệt định danh, Cấp mã OTP | `EXISTS` | Đã tinh gọn 5 hàm ảnh thừa ở Đợt X3 |
| `giapha-pwa/js/alertsPwa.js` | Cảnh báo 3 tab, Slide Trang chủ, `.ics`, Web Push VAPID, lịch Zalo | `EXISTS` | Đồng bộ 100% Web |
| `giapha-pwa/js/photoPwa.js`, `faceTagPwa.js`, `videoPwa.js`, `heroPwa.js`, `phase5Pwa.js` | Kho ảnh 3 phân khu, Đổi Avatar/Bìa 3 tab, Face AI, Video Hybrid, Hero 2 lớp, Kiểm thử 10 phân hệ | `EXISTS` | Đã cập nhật đến Đợt Z4 |
| `giapha-pwa/js/x4ToolsPwa.js` | Sao chép Zalo, Danh bạ & Chuẩn hóa Mộ phần, Thống kê Thẻ Tab 5, CRUD Sự kiện | `EXISTS` | Tạo mới ở Đợt X4b, nâng cấp ở Y2b |
| `giapha-pwa/js/treeV2Pwa.js` | Cây các đời mới song song (Tidy Tree Dọc/Ngang, Pinch-to-Zoom, lưu tùy chọn) | `EXISTS` | Tạo mới ở Đợt Z3–Z4 |
| `giapha-pwa/js/app.js` | Lõi Alpine `pwaApp()`, quản lý trạng thái 5 tab, lọc 2 lớp, đọc `proxyImageCache` | `EXISTS` | Đã cập nhật `appVersion: '6.2.0'` |

## 5. Luồng nghiệp vụ tiêu biểu
### Luồng 1: Tải ảnh / Đổi Avatar & Chống trùng 2 lớp
1. Người dùng chọn ảnh từ máy (hoặc chọn từ *Ảnh hồ sơ* / *Thư viện toàn họ 0 MB*).
2. Frontend nén JPEG (800px Avatar / 1600px Gallery), đọc EXIF năm chụp, tính `SHA-256` & `dHash 64-bit`.
3. Gửi lên `uploadImageToDrive`. Backend kiểm tra quyền 5 đời & đối chiếu trùng lặp.
4. Nếu trùng -> trả mã `DUPLICATE_PHOTO`; giao diện mở hộp thoại 1 chạm cho phép *Gắn chụp chung (0 MB)* qua `reuseExistingPhotoForMember` hoặc *Vẫn tải mới*.
5. Lưu Drive (Hộp thư A/B), ghi `KhoAnh`, cập nhật delta trên client.

### Luồng 2: Chuẩn hóa & Gộp trùng tên Nghĩa trang (Đợt Y2)
1. Quản lý mở Danh bạ Mộ phần -> bấm *Chuẩn hóa tên* -> chọn các biến thể trùng + nhập tên chuẩn (tùy chọn gắn link Maps chung).
2. Frontend gọi `standardizeBurialLocations(..., { dryRun: true })` (chỉ đọc) -> hiển thị bảng *Trước / Sau*.
3. Quản lý xác nhận -> gọi `dryRun: false` trong `LockService`, giữ nguyên 100% link Maps/GPS riêng từng mộ, ghi lô 1 lần `setValues()`, lưu `AuditLog` (`CHUAN_HOA_MO_PHAN`).

## 6. Giao tiếp frontend/backend
- **Web App:** `google.script.run` thông qua wrapper `runGasAuth(method, ...args)` (tự kẹp `authToken` ở tham số đầu).
- **PWA / APK:** `fetch(GAS_EXEC_URL, { method: 'POST', body: JSON.stringify({ action, args }) })` đi qua `ApiGateway.gs` -> `resolveAllowedApiHandler_(action)` (whitelist tĩnh, tuyệt đối chặn hàm `_` và hàm bảo trì).
- Mọi hàm ghi đều gọi `authenticate_(token)` + `requireRole_` / kiểm tra phạm vi 5 đời + `checkWriteRateLimit_` + `withScriptLock_`.

## 7. Tích hợp ngoài
| Dịch vụ | Mục đích | Xác thực | Timeout/quota | Phương án khi lỗi |
|---|---|---|---|---|
| Google Drive (Hộp thư B) | Trạm lưu ảnh mở rộng (`PHOTO_VAULT_B`) | Script Property / Web App nội bộ | Theo quota Google Drive | Rơi về Drive Hộp thư A |
| Cloudflare R2 | Lưu clip video ngắn (`r2://...`) | Signed URL từ Worker (`CHƯA XÁC MINH` chi tiết) | Giới hạn số clip & MB/hồ sơ | Dùng tab Link YouTube/Drive |
| Cloudflare Worker (Web Push) | Gửi Web Push VAPID nền | Khóa VAPID trên Script Properties | Theo giới hạn Worker | Dùng Email sáng & xuất lịch `.ics` |
| Trạm SMS Gateway (`SMS_CFG`) | Gửi OTP đăng nhập SĐT | Script Property | Theo nhà cung cấp SMS | Dự phòng C: Quản lý cấp mã 6 số 15 phút |

## 8. Bảo mật và triển khai
- **Cơ chế xác thực:** OTP 6 chữ số (Email / SĐT 10–11 số / Mã hỗ trợ 15 phút) cấp phiên token; hỗ trợ đăng xuất 1 máy hoặc thu hồi mọi thiết bị.
- **Bảo vệ dữ liệu Khách:** `filterMemberForViewer_` xóa trắng SĐT, CCCD, Gmail, địa chỉ chi tiết của người còn sống trước khi trả về client.
- **Bảo vệ CCCD:** Trả về dạng che dấu `*`; chỉ Quản lý hoặc Chủ hồ sơ gọi `revealMemberCccd` mới xem đủ số; client chặn gửi ngược chuỗi chứa `*` khi lưu.
- **Nhật ký & Rollback:** Mọi thao tác ghi đều lưu `NhatKy` (`GiaTriCu`, `GiaTriMoi`); Quản lý có thể khôi phục từng thay đổi trên `ThanhVien` có kiểm tra xung đột phiên bản.

## 9. Quyết định kiến trúc
| ID | Quyết định | Lý do | Hệ quả | Ngày |
|---|---|---|---|---|
| ADR-001 | Bộ đệm kết xuất đặt ngoài Alpine Proxy (`window.__gp*Cache`) | Tránh vòng lặp phản ứng vô hạn (reactive loop) của Alpine.js v3 | Giảm mạnh CPU khi render Hồ sơ, Cây, Trang chủ | 2026 |
| ADR-002 | Tải ảnh proxy Base64 gom lô theo nhu cầu (60ms Web / 70ms PWA) | Gỡ nút cổ chai tải trước 373 ảnh trên Web Mobile | Giảm ~80% lượt gọi GAS khi vừa mở trang | 2026-12 |
| ADR-003 | Cây mới dùng Hybrid HTML Card + SVG Bezier (`createElementNS`) | Không phụ thuộc thư viện ngoài, tương thích 100% GAS iframe & Tailwind | Kiểm soát hoàn toàn Pan/Zoom, A+ Tương phản cao | 2026-12 |

## 10. Điểm cần xác minh
- [ ] Danh sách đầy đủ các file `.gs` và OAuth scopes trong `appsscript.json`.
- [ ] Cấu hình cụ thể của Cloudflare Worker (R2 & Web Push) và Trạm SMS.