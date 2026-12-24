# LƯỢC ĐỒ CƠ SỞ DỮ LIỆU — DATABASE SCHEMA
**Dự án:** Đinh Xuân Tộc Phả (`v5.1.0`)  
**Cơ sở dữ liệu:** Cloud Firestore (`ai-studio-340c224a-df35-45e1-b921-f5339579b93d`)  
**Tương thích chuẩn:** Schema v4.2 (Google Sheets GAS) + Mở rộng phân quyền 4 cấp & Bảo mật v5.1  
**Nguồn đối chiếu chính thức:** `/firebase-blueprint.json` & `/firestore.rules`  

---

## 1. Bảng ánh xạ 17 Collection Firestore ↔ Google Sheets (Schema v4.2)

| STT | Đường dẫn Firestore | Sheet GAS tương ứng | Mục đích & Quyền truy cập 4 cấp (`firestore.rules`) |
| :---: | :--- | :--- | :--- |
| 1 | `/members/{memberId}` | `ThanhVien` (phần công khai) | Hồ sơ phả hệ công khai (ID, họ tên, đời, cha/mẹ, hôn phối, năm sinh/mất, mộ phần, tiểu sử, ảnh bìa `coverPhotoUrl`, `isDeleted`, `version`). Khách xem đọc `public`; Quản lý & Admin ghi toàn bộ; Người dùng đã xác thực (`verified_member`) được tự cập nhật hồ sơ chính chủ (`memberId == verifiedMemberId`). |
| 2 | `/members/{memberId}/private/{docId}` (`docId = "pii"`) | `ThanhVien` (cột SĐT, Email, CCCD, Địa chỉ, Ghi chú nội bộ) | **Vùng PII cô lập tuyệt đối.** Khách xem bị chặn đọc; Người dùng xác thực đọc/sửa đúng hồ sơ chính chủ của mình; Quản lý & Admin truy cập phục vụ điều hành dòng họ. |
| 3 | `/marriages/{marriageId}` | `HonNhan` | Quan hệ hôn nhân đa phối ngẫu (`husbandId`, `wifeId`, `status`, `order`, `marriageYear`, `divorceYear`). Quản lý & Admin ghi. |
| 4 | `/tags/{tagId}` | `The` | Danh mục thẻ dòng họ / chi nhánh / nhóm với 9 chế độ kế thừa. |
| 5 | `/tagAssignments/{assignmentId}` | `GanThe` | Gán thẻ trực tiếp hoặc loại trừ kế thừa (`exclude: true`) cho từng thành viên. |
| 6 | `/albums/{albumId}` | `Album` | Bộ sưu tập ảnh, video, tài liệu theo dòng họ hoặc theo hồ sơ thành viên. |
| 7 | `/media/{mediaId}` | `KhoAnh` | Ảnh, Video (YouTube/Drive/R2/MP4) và Tài liệu lưu trữ có trường phân quyền **`visibility`** (`public`: Khách xem được; `members`: Thành viên xác thực trở lên xem được; `private`: chỉ chính chủ + Quản lý/Admin). Thành viên xác thực được đăng ảnh/tài liệu lên hồ sơ của chính mình. |
| 8 | `/events/{eventId}` | `SuKien` | Ngày giỗ tộc, sự kiện dòng họ, sinh nhật, lịch Âm/Dương (`calendarType`, `isLunarLeap`, `repeat`, `remindDaysBefore`, `relatedMemberId`). |
| 9 | `/chronicles/{chapterId}` | `LichSu` | Các chương Sử tộc, Tộc ước, Gia huấn. |
| 10 | `/settings/{settingKey}` | `CauHinh` | Cấu hình key–value hệ thống (chi tiết mục 3 bên dưới). Quản lý & Admin được ghi. |
| 11 | `/editRequests/{requestId}` | *(Mới trên v5)* | Đề xuất bổ sung/sửa hồ sơ do con cháu gửi lên. **Quản lý & Admin** đều có quyền duyệt/từ chối. |
| 12 | `/users/{userId}` | *(Firebase Auth)* | Hồ sơ tài khoản Google đã đăng nhập (`uid`, `email`, `displayName`, `phone`, `linkedMemberId`, `verifiedMemberId`). Chỉ chủ sở hữu, Quản lý & Admin đọc; Quản lý & Admin gán `verifiedMemberId` khi duyệt xác thực. |
| 13 | `/managers/{managerId}` | *(Mới trên v5.1 — Phân quyền 4 cấp)* | Danh sách UID có quyền **Quản lý (Manager)** — hỗ trợ Admin biên tập toàn diện dữ liệu và phê duyệt người dùng, nhưng không được cấp/thu hồi quyền Admin. Chỉ **Admin** được thêm/xóa. |
| 14 | `/admins/{adminId}` | *(Quản trị tối cao)* | Danh sách UID có quyền **Quản trị viên (Admin)**. Kết hợp 2 tài khoản Bootstrap Admin cứng: `doi3.anmcatphcm@gmail.com` và **`thaidx86@gmail.com`**. Chỉ Admin đọc/ghi. |
| 15 | `/auditLogs/{logId}` | `NhatKy` | Nhật ký bất biến (`THEM_MOI`, `CHINH_SUA`, `XOA_MEM`, `KHOI_PHUC`, `XOA_VINH_VIEN`, `GOP_HO_SO`, `ROLLBACK`, `XAC_THUC_THANH_VIEN`). Quản lý & Admin đọc/tạo; **không ai được sửa/xóa.** |
| 16 | `/verificationRequests/{requestId}` | *(Xác thực chính chủ)* | Yêu cầu xác thực danh tính (gắn tài khoản Google với `memberId`). Người gửi tạo/xem yêu cầu của mình; **Quản lý & Admin** đều được phê duyệt/từ chối. |
| 17 | `/roleBindings/{bindingId}` | `PhanQuyen` / `TaiKhoan` | Bảng định danh & phân quyền theo Gmail và **Số điện thoại (`phone`)** (`email`, `phone`, `role`: `admin`/`manager`/`verified_member`/`guest`, `memberId`, `branchScope`, `status`: `active`/`revoked`). Tương thích nhập trực tiếp từ sheet `PhanQuyen` bản GAS cũ. |

---

## 2. Quy ước khóa chính & Quy tắc toàn vẹn dữ liệu
- **Định danh duy nhất (`id`):** Khớp `^[a-zA-Z0-9_-]+$`, độ dài 1–64 ký tự (ví dụ `DX-01-001`, `MR-001`). **Không dùng số thứ tự dòng làm ID.**
- **Kiểm soát phiên bản (`version`):** Số nguyên tăng dần mỗi lần cập nhật `Member`, dùng chống ghi đè đồng thời (`VersionConflictError`).
- **Ràng buộc phả hệ bắt buộc (`validateMemberGraphIntegrity`):** Chặn trùng ID (kể cả trong Thùng rác), chặn tự làm cha/mẹ, kiểm tra giới tính cha/mẹ, chặn vòng lặp tổ tiên ở mọi độ sâu, chênh tuổi cha/mẹ–con ≥ 12 năm, chặn hôn nhân trực hệ và dọn sạch liên kết khi xóa vĩnh viễn.

---

## 3. Các khóa cấu hình chuẩn trong `/settings/{settingKey}` (`CauHinh`)
| Khóa (`key`) | Định dạng | Mục đích |
| :--- | :--- | :--- |
| `TenDongHo` / `TieuDe` | String | Tên hiển thị dòng họ trên tiêu đề và trang chủ |
| `KhauHieu` / `PhuDe` | String | Câu đề từ gia huấn dưới tên dòng họ |
| `TuyChinhTrangChu_JSON` | JSON (`HomeCustomizationConfig`) | Cấu hình Studio Trang chủ v5.1: `layoutMode`, `eventPreset` (`default`/`tet`/`gio_to`/`mung_tho`/`hop_ho`/`custom`), `eventDoodleUrl`, `eventDoodleTitle`, `backgroundImageUrl`, `backgroundOpacity` (0–45), `bannerText`, `bannerSubtext`, `bannerTone` (`emerald`/`amber`/`crimson`/`stone`), `featuredImages` (`{url, caption}[]`), `showFeaturedGallery`, `hiddenFeatures` (`ActiveTab[]`), và các cờ bật/tắt khối thống kê, nhắc giỗ, sử tộc |
| `LegacyGasUrl` | HTTPS URL | Đường dẫn Web App Google Apps Script bản cũ (`https://script.google.com/macros/s/.../exec`) làm dự phòng |
| `ChonChiGoc` / `MaToGoc` | Member ID | Mã cụ Tổ gốc mặc định của cây gia phả |
| `HienThiR2Url` | HTTPS URL | Tiền tố CDN ảnh Cloudflare R2 (nếu sử dụng) |
