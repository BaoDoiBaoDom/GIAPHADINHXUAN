# DATABASE SCHEMA — CẤU TRÚC DỮ LIỆU

## 1. Tổng quan
- **Dự án:** Đinh Xuân Tộc Phả
- **Phiên bản schema:** `4.2` (xác minh từ log `runProductionHealthCheck`: `SchemaVersion=4.2 (target 4.2)`)
- **Ngày cập nhật:** 2026-12-22
- **Nguồn dữ liệu chính:** Google Sheets (14 bảng) + Google Drive (ảnh/backup) + Cloudflare R2 (clip video ngắn)
- **Múi giờ:** `Asia/Ho_Chi_Minh` (xác minh từ log)
- **Quy ước ngày giờ:** Ngày dương `dd/mm/yyyy` (hoặc `mm/yyyy`, `yyyy`), Ngày giỗ Âm lịch `dd/mm` + cờ `NgayMat_NhuanAm` (`TRUE`/`FALSE`), Timestamp `dd/mm/yyyy HH:mm:ss`
- **Quy ước ID:** Mã tự tăng theo tiền tố (`DX0001`, `ID_HonNhan`, `ID_Anh`, `ID_Album`, `ID_The`, `ID_SuKien`, `ID_YeuCau`...)

## 2. Danh sách bảng/sheet (14 bảng cốt lõi + 1 bảng AI mở rộng)
| Tên sheet/bảng | Mục đích | Khóa định danh | Trạng thái xác minh | Dữ liệu nhạy cảm? |
|---|---|---|---|---|
| `ThanhVien` | Hồ sơ thành viên phả hệ (373 hoạt động, 3 trong thùng rác) | `ID` | Đã xác minh qua code & log | Có (SĐT, CCCD, Gmail, Địa chỉ, GhiChuNoiBo) |
| `HonNhan` | Quan hệ hôn nhân (94 bản ghi hoạt động) | `ID_HonNhan` | Đã xác minh qua code & log | Không |
| `KhoAnh` | Ảnh gia đình, cá nhân & Video Hybrid | `ID_Anh` | Đã xác minh (đang thiếu 4 cột Video V4 trên Sheets thật) | Có (ảnh `RIENG_TU`) |
| `Album` | Phân loại album ảnh/video theo hồ sơ | `ID_Album` | Đã xác minh qua code | Không |
| `SuKien` | Sự kiện dòng họ & ngày lễ (Âm/Dương lịch) | `ID_SuKien` | Đã xác minh qua code | Không |
| `The` | Định nghĩa Thẻ Dòng họ & Thẻ khác (2 trục kế thừa) | `ID_The` | Đã xác minh qua code | Không |
| `GanThe` | Liên kết thành viên – thẻ (kèm cờ `LoaiTru`) | `ID` | Đã xác minh qua code | Không |
| `LichSu` | Tư liệu Lịch sử Dòng họ (`LOI_TUA`, `PHAN_1`, `PHAN_2`, `PHAN_3`) | `ID` | Đã xác minh qua code | Không |
| `TaiKhoan` | Tài khoản đăng nhập, vai trò, liên kết `ThanhVien_ID` | `CHƯA XÁC MINH` | Đã xác minh tồn tại qua `AdminOps.gs` | Có (Email, SĐT, quyền) |
| `YeuCau` | Yêu cầu định danh & Đề xuất chỉnh sửa (`CHINH_SUA`) | `ID_YeuCau` | Đã xác minh qua `AdminOps.gs` | Có (Email/SĐT người gửi) |
| `NhatKy` | Nhật ký kiểm toán (Audit Log) phục vụ Rollback | `ID` | Đã xác minh qua `AdminOps.gs` | Có (Email người sửa) |
| `CauHinh` | Cấu hình hệ thống (`GocDongHoDinhXuan`, Hero, `SoNgayLuuThungRac`...) | `CHƯA XÁC MINH` | Đã xác minh qua `getConfigMap_()` | Không |
| 2 bảng còn lại trong 14 bảng (dự kiến Phiên/OTP/Lượt xem/Push) | Quản lý phiên, lượt xem hồ sơ, đăng ký Web Push | `CHƯA XÁC MINH` tên chính xác | Xác minh tổng số = 14 bảng qua log | Có (Token, Endpoint Push) |
| `MauKhuonMat` | Lưu vector đặc trưng khuôn mặt cho Face AI (hiện `0 mẫu`) | `CHƯA XÁC MINH` | Xác minh tồn tại qua log `runPhaseVFullBackendCheck` | Có (dữ liệu sinh trắc học nội bộ) |

## 3. Định nghĩa trường các bảng trọng yếu (đã xác minh từ mã nguồn)
### Bảng: `ThanhVien`
| Tên cột | Kiểu dữ liệu | Bắt buộc | Quy tắc/ý nghĩa |
|---|---|---|---|
| `ID` | String | Có | Khóa chính (VD: `DX0001`), duy nhất |
| `HoTen`, `TenKhac` | String | `HoTen` bắt buộc | Họ tên đầy đủ & Tên khác/Húy/Tự |
| `GioiTinh`, `TrangThai` | String | Có | `Nam`/`Nữ`; `Còn sống`/`Đã mất` |
| `NgaySinh`, `NamSinh` | String | Không | Ngày sinh (`dd/mm/yyyy`) & Năm sinh 4 số |
| `NgayMat_Duong`, `NgayMat_Am`, `NgayMat_NhuanAm` | String | Không | Ngày mất DL, Ngày giỗ ÂL (`dd/mm`), cờ tháng nhuận (`TRUE`/`FALSE`) |
| `Cha_ID`, `Me_ID`, `QuanHeCha`, `QuanHeMe` | String | Không | Liên kết phụ huynh & mã quan hệ (`ruot`, `nuoi`, `ke`, `rieng`) |
| `TinhThanh`, `DiaChiChiTiet`, `QueQuan`, `NoiSinh` | String | Không | Thông tin cư trú & quê quán |
| `NoiAnTang` | String | Không | Tên nghĩa trang + tùy chọn link Google Maps hoặc tọa độ GPS (`lat, lng`) |
| `SoDienThoai`, `CCCD`, `Gmail` | String | Không | Dữ liệu nhạy cảm, lọc theo quyền xem & che CCCD |
| `CongViec`, `QuaTrinhCongTac`, `GhiChu`, `GhiChuNoiBo` | String | Không | `GhiChu` hỗ trợ trích dòng `Nguồn: ...`; `GhiChuNoiBo` chỉ Quản lý+ |
| `Avatar_URL`, `AnhBiaGiaDinh_URL` | String | Không | URL ảnh đại diện & ảnh bìa trên Drive |
| `ToChucGioDongHo`, `DoiGhiDe`, `DongHoGhiDe` | String | Không | Cờ giỗ dòng họ & ghi đè phả hệ (chỉ Quản lý+) |
| `DaXoa`, `NgayXoa`, `NguoiXoa`, `PhienBan`, `NguoiCapNhat`, `NgayCapNhat` | String | Hệ thống | Xóa mềm 30 ngày & kiểm soát xung đột lạc quan (`PhienBan`) |

### Bảng: `HonNhan`
- Các cột xác minh: `ID_HonNhan`, `Chong_ID`, `Vo_ID`, `TrangThaiHonNhan` (6 giá trị chuẩn), `NamKetHon`, `NamLyHon`, `ThuTu`, `GhiChu`.

### Bảng: `KhoAnh`
- Các cột cốt lõi xác minh: `ID_Anh`, `ThanhVien_ID`, `Album_ID`, `URL_Anh`, `LoaiAnh` (`GiaDinh`/`CaNhan`), `TieuDe`, `ChuThich`, `NamChup`, `NguoiTrongAnh` (danh sách ID cách nhau dấu phẩy), `ToaDoGanThe` (JSON mảng `{id, x, y, w?, h?}`), `QuyenXem` (`CONG_KHAI`/`THANH_VIEN`/`RIENG_TU`), `ThuTu`, `HashGoc` (SHA-256), `HashTuongDong` (dHash 64-bit), `DaXoa`, `NguoiTaiLen`, `NgayTaiLen`.
- **4 cột Video V4 (cần chạy `setupVideoV4Schema` để nối vào cuối hàng 1):** `LoaiMedia` (`VIDEO`), `NguonMedia` (`R2`/`YOUTUBE`/`DRIVE_VIDEO`), `Thumb_URL`, `ThoiLuong`.

### Bảng: `The` & `GanThe`
- `The`: `ID_The`, `TenThe`, `Loai` (`DOI`/`DONG_HO`/`KHAC`), `Mau`, `KeThua` (`khong`/`con`/`phu_he`/`hau_due` + hậu tố `_sp` kèm hôn phối), `MoTa`, `ThuTu`, `NguoiTao`.
- `GanThe`: `ID`, `ThanhVien_ID`, `The_ID`, `LoaiTru` (`TRUE`/`FALSE`).

### Bảng: `LichSu`
- `ID`, `Phan` (`LOI_TUA`, `PHAN_1`, `PHAN_2`, `PHAN_3`), `ThuTu`, `TieuDe`, `NoiDung` (giới hạn 48.000 ký tự/ô, hỗ trợ `**đậm**`, `[[ID|Tên]]`, `[[IMG:fileId|caption]]`, bảng Markdown), `CapNhat`.

## 4. Quan hệ dữ liệu & Toàn vẹn
- `ThanhVien.Cha_ID` / `Me_ID` -> `ThanhVien.ID` (chặn vòng lặp tổ tiên; log xác minh: `vòng lặp=0`).
- `HonNhan.Chong_ID` / `Vo_ID` -> `ThanhVien.ID`.
- `KhoAnh.ThanhVien_ID` -> `ThanhVien.ID` (hoặc `GENERAL`); `KhoAnh.Album_ID` -> `Album.ID_Album`.
- **Bất biến phân nhánh #14:** Tổng thành viên mọi nhánh + Chưa nối cây === Tổng hồ sơ hoạt động (`373/373` xác minh qua log).

## 5. Quy tắc dữ liệu & Xóa
- **Xóa mềm (Soft delete):** Hồ sơ `ThanhVien` và `KhoAnh` đánh dấu `DaXoa = TRUE`, giữ trong Thùng rác 30 ngày (`SoNgayLuuThungRac`).
- **Xóa vĩnh viễn (`purgeTrashItem`):** Đếm tham chiếu (Reference Counting) trước khi xóa tệp vật lý trên Drive A/B (`trashDriveFileAnywhere_`) và Cloudflare R2 (`deleteR2VideoObject_`); bảo vệ link YouTube/Drive ngoài; dọn `MauKhuonMat` khi xóa hồ sơ.
- **Định dạng ô:** Ghi chuỗi bằng `setNumberFormat('@')` để tránh Google Sheets tự đổi SĐT, CCCD, ngày `dd/mm` thành số/ngày sai.

## 6. Chỉ mục, Cache & Hiệu suất
- Backend dùng `CacheService` cho các bảng đọc thường xuyên và `invalidateSheetCache_()` / `invalidateAllDataCaches_()` khi ghi.
- Client dùng bộ đệm ngoài Alpine Proxy (`__gpSearchCache`, `__gpTree5Cache`, `__gpTreeV2LayoutCache`, `__gpProfileRenderCache`, `__gpBurialDirWebCache`) và phân trang DOM (`+36` Web / `+40` PWA).

## 7. Sao lưu và phục hồi
- Trigger `backupDatabaseDaily` đã xác minh đang chạy tự động (`backup=true`).
- Trigger `archiveOldAuditLogs` lưu trữ nhật ký theo tháng (`archiveTháng=true`).
- Nhập GEDCOM có tùy chọn tự sao lưu toàn bộ Google Sheet trước khi ghi.