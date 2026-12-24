# HƯỚNG DẪN CHUYỂN QUYỀN SỞ HỮU & PHÁT TRIỂN LÂU DÀI SANG `thaidx86@gmail.com`

**Dự án:** Đinh Xuân Tộc Phả (`v5.1.0`)  
**Tài khoản khởi tạo trước đây:** `doi3.anmcatphcm@gmail.com`  
**Tài khoản Chủ sở hữu cá nhân mới:** **`thaidx86@gmail.com`**  
**Trạng thái mã nguồn & Firestore Rules:** **ĐÃ CẤU HÌNH SẴN QUYỀN ADMIN KÉP** cho cả `doi3.anmcatphcm@gmail.com` và `thaidx86@gmail.com` trong `src/utils/rbacTools.ts`, `src/lib/firebase.ts` và `firestore.rules` (đã triển khai lên Firestore `ai-studio-340c224a-df35-45e1-b921-f5339579b93d`).

---

## TỔNG QUAN 4 LỚP CẦN CHUYỂN GIAO (KHÔNG LÀM GIÁN ĐOẠN 2 LINK PWA)

| Lớp hạ tầng | Tài nguyên đang chạy | Hành động chuyển sang `thaidx86@gmail.com` | Gián đoạn? |
| :--- | :--- | :--- | :---: |
| **1. Quyền Admin trong ứng dụng & Firestore Rules** | `firestore.rules` + `rbacTools.ts` | **ĐÃ XONG SẴN.** Đăng nhập `thaidx86@gmail.com` có ngay quyền Admin tối cao. | 0 giây |
| **2. Quyền Chủ sở hữu Firebase / Google Cloud** | Dự án Firebase chứa DB `ai-studio-340c224a-df35-45e1-b921-f5339579b93d` | Thêm `thaidx86@gmail.com` làm **Owner (Chủ sở hữu)** tại Firebase Console. | 0 giây |
| **3. Kho mã nguồn GitHub & 2 link Cloudflare Pages** | `https://dinhxuantocpha.pages.dev/` & `https://giaphadinhxuan.pages.dev/` | Chuyển quyền repo GitHub (hoặc Fork) và kết nối sang tài khoản Cloudflare của `thaidx86@gmail.com`. | 0 giây |
| **4. Môi trường phát triển tiếp trên AI Studio** | Applet hiện tại | Chia sẻ / Remix / Import từ GitHub bằng tài khoản `thaidx86@gmail.com` để tiếp tục nâng cấp. | 0 giây |

---

## BƯỚC 1: CHUYỂN QUYỀN CHỦ SỞ HỮU FIREBASE & GOOGLE CLOUD (5 PHÚT)

Thực hiện trên trình duyệt đang đăng nhập `doi3.anmcatphcm@gmail.com`:

1. Truy cập **Firebase Console** (`https://console.firebase.google.com`) và chọn đúng dự án đang chứa cơ sở dữ liệu `ai-studio-340c224a-df35-45e1-b921-f5339579b93d`.
2. Nhấn biểu tượng bánh răng **Cài đặt dự án (Project settings)** → chọn tab **Người dùng và quyền (Users and permissions)**.
3. Nhấn **Thêm thành viên (Add member)**:
   - Nhập email: `thaidx86@gmail.com`
   - Chọn vai trò: **Chủ sở hữu (Owner)**
   - Nhấn **Thêm thành viên**.
4. Mở hộp thư Gmail `thaidx86@gmail.com` và bấm **Chấp nhận lời mời (Accept invitation)**.
5. Kiểm tra lại bằng cách đăng nhập `thaidx86@gmail.com` vào Firebase Console → xác nhận thấy đầy đủ **Authentication**, **Firestore Database (`ai-studio-340c224a-df35-45e1-b921-f5339579b93d`)** và **Rules**.
6. Vào **Authentication → Settings → Authorized domains**, đảm bảo có đủ 2 tên miền:
   - `dinhxuantocpha.pages.dev`
   - `giaphadinhxuan.pages.dev`
7. *(Tùy chọn sau khi ổn định hoàn toàn)*: Có thể hạ quyền hoặc gỡ `doi3.anmcatphcm@gmail.com` khỏi danh sách thành viên Firebase Console và cập nhật `BOOTSTRAP_ADMIN_EMAILS` trong `src/utils/rbacTools.ts` & `firestore.rules` chỉ giữ lại `thaidx86@gmail.com`.

---

## BƯỚC 2: CHUYỂN MÃ NGUỒN GITHUB SANG `thaidx86@gmail.com`

**Cách A — Chuyển quyền trực tiếp (Khuyên dùng, giữ nguyên lịch sử commit & kết nối Cloudflare):**
1. Từ AI Studio (tài khoản `doi3.anmcatphcm@gmail.com`), nhấn nút **GitHub** để đẩy toàn bộ mã nguồn `v5.1.0` mới nhất lên kho GitHub.
2. Trên GitHub → vào kho lưu trữ dự án → **Settings → General → Danger Zone → Transfer ownership**.
3. Nhập tên tài khoản GitHub gắn với `thaidx86@gmail.com` để chuyển toàn bộ kho mã nguồn.
4. Đăng nhập tài khoản GitHub của `thaidx86@gmail.com` và xác nhận nhận kho mã nguồn.

**Cách B — Nếu dùng 2 tài khoản GitHub độc lập:**
1. Mời tài khoản GitHub của `thaidx86@gmail.com` làm **Collaborator (Admin)** hoặc **Fork / Clone** sang kho mới thuộc `thaidx86@gmail.com`.
2. Đảm bảo file `firebase-applet-config.json` trong kho giữ nguyên `projectId` và `firestoreDatabaseId: "ai-studio-340c224a-df35-45e1-b921-f5339579b93d"` để dùng chung đúng cơ sở dữ liệu thật.

---

## BƯỚC 3: DUY TRÌ 2 LINK CLOUDFLARE PAGES HOẠT ĐỘNG SONG SONG

Hai đường dẫn đang phát hành cho dòng họ:
- **PWA di động:** `https://dinhxuantocpha.pages.dev/`
- **Web máy tính:** `https://giaphadinhxuan.pages.dev/`

Thông số Build chuẩn cho cả 2 dự án Cloudflare Pages:
- **Framework preset:** `Vite`
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Node version:** `20` (hoặc mới hơn)

Nếu muốn quản lý 2 dự án Cloudflare Pages trực tiếp dưới tài khoản `thaidx86@gmail.com`:
1. Mời `thaidx86@gmail.com` vào Cloudflare Account hiện tại với quyền **Super Administrator** (giữ nguyên 100% URL `dinhxuantocpha.pages.dev` và `giaphadinhxuan.pages.dev` mà không cần tạo tên miền mới).
2. Kết nối lại Git repository mới (sau Bước 2) trong mục **Settings → Builds & deployments** của từng dự án Cloudflare Pages.
3. Mỗi lần đẩy code mới lên nhánh `main` của GitHub, cả 2 đường dẫn PWA tự động biên dịch và cập nhật sau ~1–2 phút, dữ liệu Firestore không hề bị thay đổi.

---

## BƯỚC 4: TIẾP TỤC PHÁT TRIỂN NÂNG CẤP TRÊN GOOGLE AI STUDIO BẰNG `thaidx86@gmail.com`

1. Đăng nhập Google AI Studio bằng tài khoản `thaidx86@gmail.com`.
2. Chọn **Import from GitHub** và chọn đúng kho mã nguồn đã chuyển ở Bước 2 (hoặc mở link **Share / Remix** của Applet này từ `doi3.anmcatphcm@gmail.com`).
3. Kiểm tra file `/firebase-applet-config.json` khớp với dự án Firebase đã được cấp quyền Owner ở Bước 1.
4. Khi yêu cầu nâng cấp tính năng mới về sau, luôn nhắc kèm yêu cầu:
   - Giữ nguyên cấu trúc dữ liệu Firestore hiện có (không đổi tên collection/trường tùy tiện).
   - Giữ nguyên tài khoản chủ sở hữu `thaidx86@gmail.com` trong `firestore.rules` và `src/utils/rbacTools.ts`.
   - Luôn chạy kiểm thử tự động (`npx tsx --test src/utils/*.test.ts`) và kiểm tra `npx eslint firestore.rules` trước khi phát hành.

---

## BƯỚC 5: QUY TRÌNH ĐỒNG BỘ DỮ LIỆU AN TOÀN VỚI BẢN CŨ GOOGLE APPS SCRIPT (GAS)

- Bản cũ Google Apps Script (GAS) và Google Sheets **vẫn được giữ nguyên làm hệ thống dự phòng độc lập**.
- Để gắn đường dẫn mở nhanh Bản cũ GAS ngay trên thanh điều hướng:
  1. Đăng nhập bằng `thaidx86@gmail.com` → mở **Tài khoản & Dữ liệu → tab `2 link PWA & Bản GAS`**.
  2. Dán đường dẫn Web App GAS (`https://script.google.com/macros/s/.../exec`) và bấm **Lưu link GAS cũ**.
- Để đồng bộ toàn bộ 11 bảng từ GAS sang Firestore (bao gồm bảng phân quyền `PhanQuyen` có Gmail & Số điện thoại):
  1. Mở tab **`Nạp v4.2`** → sao chép đoạn mã `APPS_SCRIPT_V42_EXPORT_SNIPPET`.
  2. Chạy 1 lần trong Apps Script của Bản cũ để xuất gói JSON chuẩn v4.2.
  3. Nạp gói JSON vào Bản mới bằng chế độ **Gộp an toàn (Merge)** để không ghi đè dữ liệu phát sinh mới.
- Định kỳ mỗi tháng hoặc trước mỗi đợt nâng cấp lớn: vào tab **`Sức khỏe & Xuất`** bấm **Tải bản sao lưu JSON v4.2** lưu vào Google Drive của `thaidx86@gmail.com`.
