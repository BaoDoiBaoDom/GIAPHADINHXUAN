# HỒ SƠ BÀN GIAO DỰ ÁN — `BaoDoiBaoDom/dinh-xuan-toc-pha-tam1`

**Tên ứng dụng:** Đinh Xuân Tộc Phả  
**Phiên bản đề xuất:** `v5.4.1` (cải tiến từ nền `BaoDoiBaoDom/GIAPHADINHXUAN` commit `7cf91db`)  
**Kho mã nguồn bàn giao:** `https://github.com/BaoDoiBaoDom/dinh-xuan-toc-pha-tam1`  
**Ngày bàn giao:** 27/12/2026  
**Chủ sở hữu:** `thaidx86@gmail.com` (bootstrap admin kép song song `doi3.anmcatphcm@gmail.com` — **không tự ý xóa khi chưa có xác nhận**)

---

## 1. Bắt đầu nhanh cho AI Studio mới (Đọc trước khi sửa code)

1. **Nguồn sự thật ưu tiên:** Mã nguồn thực tế trong repo `BaoDoiBaoDom/dinh-xuan-toc-pha-tam1` → file này → `/docs/CHANGELOG.md` → các hồ sơ lịch sử khác trong `/docs/`.
2. **Không được tự ý sửa / xóa:**
   - `/firebase-applet-config.json` (đang trỏ đúng Firebase project **`thai-f992a`**, Firestore database **`(default)`**, `authDomain: thai-f992a.firebaseapp.com` — **không ghi giá trị khóa bí mật vào tài liệu**).
   - Email bootstrap admin (`doi3.anmcatphcm@gmail.com`, `thaidx86@gmail.com`) trong `firestore.rules` và `src/utils/rbacTools.ts`.
   - Không chạy `set_up_firebase` / `ProvisionFirebase` vì Firebase `thai-f992a` đã được cấu hình sẵn.
   - Không tự ý deploy `firestore.rules` lên production nếu người dùng chưa yêu cầu rõ.
3. **Bắt buộc khi chuyển sang AI Studio mới:**
   - Thêm tên miền preview mới của AI Studio (`ais-dev-*.run.app` và `ais-pre-*.run.app`) vào **Firebase Console (`thai-f992a`) → Authentication → Settings → Authorized domains** để đăng nhập Google hoạt động (lỗi `auth/unauthorized-domain` nếu thiếu).
   - Xuất bản (Publish) file `/firestore.rules` mới lên Firebase Console **`thai-f992a`** để tính năng nhắn tin riêng 2 chiều (`recipientUid` / `participantUids`) hoạt động trên thiết bị thật.

---

## 2. Trạng thái kiến trúc & hạ tầng hiện tại

| Thành phần | Giá trị hiện tại (đã xác minh từ mã nguồn) |
| :--- | :--- |
| **Stack** | React 19, Vite 8, TypeScript, Tailwind CSS v4, Express (`server.ts`), Firebase 13, `vite-plugin-pwa` |
| **Lệnh chính** | `npm run dev` (`tsx server.ts`) · `npm run build` (`vite build`) · `npm run lint` (`tsc --noEmit`) · `npx tsx --test src/utils/*.test.ts` |
| **Firebase Project** | `thai-f992a` · Firestore DB: `(default)` (xem `/firebase-applet-config.json`) |
| **Web / PWA Hosting** | Cloudflare Pages: `https://dinhxuantocpha.pages.dev/` & `https://giaphadinhxuan.pages.dev/` |
| **Quy mô mã nguồn** | `src/components/`: 38 file (+ 2 thư mục `chronicle/`, `decorations/`) · `src/lib/`: 3 file (`firebase.ts`, `genealogyService.ts`, `v54Service.ts`) · `src/utils/`: 42 file (module nghiệp vụ + test) · `src/data/`: 3 file seed |
| **Git cục bộ trong AI Studio cũ** | Workspace không còn thư mục `.git`; liên kết GitHub sync cũ tới `dinh-xuan-toc-pha-tam` bị mất nên người dùng chuyển bàn giao sang kho mới `BaoDoiBaoDom/dinh-xuan-toc-pha-tam1`. |

---

## 3. Các hạng mục đã hoàn tất trong đợt bàn giao này (27/12/2026)

### A. Khóa Cổng Quản trị đối với Khách & phân quyền theo vai trò
- **Khách chưa đăng nhập** không còn thấy nút mở Cổng Quản trị ở thanh bên, hộp tài khoản hay menu điện thoại; menu khách chỉ còn nút đăng nhập (SĐT/Google) và cài đặt cỡ chữ/trợ năng.
- **Thành viên thường (`verified_member`)** chỉ thấy mục **Tài khoản & Xác thực hồ sơ**, chỉ được mở form thành viên khi tự chỉnh sửa hồ sơ/người thân theo quyền.
- **Quản lý (`manager`)** thấy `account`, `member`, `tags`, `trash_audit`, `health`; **Admin** thấy đầy đủ 7 tab (thêm `migrate`, `deploy`).
- `AdminAccountsPanel` được khóa sau `canManage`. `handleMemberSubmit` chặn gửi dữ liệu khi chưa đăng nhập/chưa có quyền.

### B. Sửa Hộp thư riêng 2 chiều (`inboxThreads`) & đồng bộ Phòng Giao lưu (`clanMessages`)
- Mở rộng kiểu `InboxThread` với `recipientUid?: string` và `participantUids?: string[]`; mở rộng `ClanMessage` với `syncState?: 'synced' | 'pending' | 'failed'`.
- Cập nhật `/firestore.rules` cho `/inboxThreads/{threadId}`:
  - Cho phép đọc/liệt kê với `isManager() || senderUid == uid || recipientUid == uid || uid in participantUids`.
  - Khi tạo: tài khoản đã xác thực được phép đặt `recipientUid`/`participantUids` (phải chứa chính `uid` nếu có `participantUids`); khách bị chặn đặt các trường này.
  - Khi cập nhật: giữ nguyên (immutable) `recipientUid` và `participantUids`; cho phép người gửi, người nhận hoặc thành viên trong `participantUids` phản hồi khi `status != 'resolved'`.
- Trong `src/lib/v54Service.ts`: gộp 2 listener real-time (`senderUid == uid` và `participantUids array-contains uid`) với sắp xếp phía client để không đòi hỏi tạo composite index mới; bỏ import thừa `isUserAuthVerified`; đánh dấu `syncState: 'synced'` cho dữ liệu từ Cloud.
- Trong `src/App.tsx` và `src/components/CommunityHubView.tsx`:
  - Lưu trạng thái gửi tin trung thực (`Đang gửi...`, `Chưa đồng bộ máy chủ`, `Chờ duyệt`, dấu tích xanh chỉ khi đã đồng bộ và duyệt), giữ lại tin chưa đồng bộ cục bộ khi nhận snapshot mới từ Cloud.
  - Sửa bố cục header **Phòng Giao lưu Dòng họ** trên điện thoại để không bị cắt tiêu đề thành `Phòng G...`.

### C. Luồng xác minh hồ sơ ngay sau đăng nhập & thay ô `<select>` dài bằng ô tìm kiếm
- **Tạo mới `/src/components/IdentityOnboardingModal.tsx`**: tự động mở sau khi đăng nhập nếu tài khoản chưa là quản lý, chưa được gắn `verifiedMemberId` và chưa có yêu cầu xác minh `pending` (lưu trạng thái bỏ qua theo `uid` trong `sessionStorage`). Tái sử dụng `SearchableMemberPicker`.
- Có 2 lựa chọn rõ ràng: **Gửi yêu cầu xác minh hồ sơ** (kèm thông tin đối chiếu tối thiểu 5 ký tự) hoặc **Chưa thấy hồ sơ / Tạm thời chưa định danh**.
- Đã xử lý thông báo thân thiện riêng cho tài khoản SĐT + Mã PIN khi Cloud yêu cầu `email_verified`.
- Thay thế thẻ `<select>` danh sách thành viên trong mục tự xác minh của `AdminPortalModal.tsx` bằng `SearchableMemberPicker`.

### D. Sửa nhãn Ngoại tộc & tối ưu Thêm ảnh / Gắn người trong ảnh
- **`src/components/ProfileView.tsx`**: thêm helper `doiBranchLabel` dùng thống nhất ở cả 3 vị trí (bản in, huy hiệu ảnh bìa, dòng *Đời / Chi nhánh*). Hồ sơ ngoại tộc (`!lineage.isBloodDinhXuan`) khi `branch` trống hoặc đang giữ mặc định `'Đinh Xuân'` sẽ hiển thị gọn `Đời 15 (Ngoại)` (hoặc tên họ ngoại nếu có), **không** hiển thị thừa `· Đinh Xuân`. Lưu ý: giữ nguyên kiểm tra `branch.size() >= 1` trong `firestore.rules`.
- **`src/components/MediaUploadModal.tsx`**: mặc định phạm vi ảnh mới là **`public`** (Công khai), kế thừa phạm vi khi chọn từ Kho thư viện; thay thế lưới 36 nút gắn người bằng danh sách thẻ đã chọn có nút xóa (`×`) + ô tìm kiếm đổ xuống (`searchMembersForPicker`, tối đa 12 kết quả).

### E. Bổ sung bảng Cảm xúc & Sticker kiểu Zalo cho Giao lưu & Hộp thư riêng
- **Tạo mới `/src/utils/emojiStickers.ts`**: 4 nhóm biểu tượng (`Cảm xúc`, `Lễ nghi & Chúc`, `Đời sống`, `Yêu thương`) + **16 sticker dòng họ tiếng Việt** mã hóa bằng token văn bản an toàn `[STICKER:<id>]` (whitelist cố định, không chèn HTML, **100% tương thích `firestore.rules` hiện tại**).
- **Tạo mới `/src/components/EmojiStickerPicker.tsx`**: popover lưới 8 cột cho emoji, lưới 3 cột thẻ cho sticker (chạm là gửi ngay), thanh tab dưới đáy lấy cảm hứng từ Zalo, tự đóng khi click ngoài/Escape/đổi hội thoại.
- Tích hợp vào cả 3 khung soạn tin trong `CommunityHubView.tsx` (Giao lưu, Phản hồi Hộp thư/DM, Tin nhắn đầu DM mới). Tin chỉ có sticker hiển thị dạng thẻ lớn sinh động; tin chỉ có 1–3 emoji phóng to gọn gàng; xem trước danh sách hội thoại & thông báo ghim tự chuyển token thành nhãn dễ đọc.
- **Tạo mới `/src/utils/emojiStickers.test.ts`** kiểm thử round-trip token, chặn token giả và nhận diện tin chỉ có emoji.

---

## 4. Danh sách file tạo mới / chỉnh sửa trong đợt 27/12/2026

**Tạo mới:**
- `/src/components/IdentityOnboardingModal.tsx`
- `/src/components/EmojiStickerPicker.tsx`
- `/src/utils/emojiStickers.ts`
- `/src/utils/emojiStickers.test.ts`
- `/docs/AI_HANDOVER_TAM1.md` (hồ sơ này)

**Chỉnh sửa:**
- `/firestore.rules`
- `/src/types/genealogy.ts`
- `/src/lib/v54Service.ts`
- `/src/App.tsx`
- `/src/components/AppShell.tsx`
- `/src/components/AdminPortalModal.tsx`
- `/src/components/CommunityHubView.tsx`
- `/src/components/ProfileView.tsx`
- `/src/components/MediaUploadModal.tsx`
- `/docs/AI_HANDOVER.md` (thêm ghi chú dẫn tới hồ sơ mới)
- `/docs/CHANGELOG.md` (thêm mục `v5.4.1`)

---

## 5. Kết quả kiểm thử đã chạy & chưa chạy

### Đã xác minh thực tế (27/12/2026, môi trường AI Studio sandbox)
- `compile_applet` (`vite build`): **PASS** (0 lỗi biên dịch).
- `lint_applet` (`tsc --noEmit`): **PASS** (0 lỗi TypeScript).
- `npx tsx --test src/utils/*.test.ts`: **114/114 PASS**, 4 suites, 0 fail (bao gồm 2 bài kiểm thử mới trong `emojiStickers.test.ts`).

### Chưa kiểm thử trực tiếp (Cần kiểm thử sau khi xuất bản `firestore.rules` & thêm Authorized domain)
- **Xuất bản `/firestore.rules` lên `thai-f992a`:** Quy tắc mới **chưa** được deploy lên production.
- **Nhắn tin riêng 2 chiều trên 2 thiết bị thật:** Kiểm tra Admin ↔ Thành viên (và Thành viên ↔ Thành viên) sau khi publish rules.
- **Đăng nhập Google OAuth & SĐT+PIN thực tế:** Đặc biệt luồng tự mở `IdentityOnboardingModal` cho tài khoản Google mới tinh và luồng gắn hồ sơ do Admin duyệt.
- **Tài khoản SĐT + Mã PIN gửi tin/xác minh Cloud:** Hiện `firestore.rules` kiểm tra `email_verified` nên tài khoản synthetic-email (SĐT+PIN) bị hạn chế ghi một số bảng yêu cầu `isVerified()` — cần cân nhắc thiết kế nếu muốn SĐT+PIN có quyền ghi ngang Google Auth.
- **Kiểm tra giao diện trực tiếp trên điện thoại thật** cho bảng Emoji/Sticker (vị trí popover khi bàn phím ảo bật lên).
- **Dữ liệu 11 bảng trên `thai-f992a`:** Cần đối chiếu lại số lượng thực tế các collection (`members`, `marriages`, `tags`, `tagAssignments`, `albums`, `media`, `events`, `chronicles`, `settings`, `roleBindings`) — tham khảo `/docs/HANDOVER_THAIF992A.md`.

---

## 6. Rủi ro còn tồn tại & phương án quay lui

- **Rủi ro #1 (Cao nếu quên publish):** Nếu chưa xuất bản `/firestore.rules` mới lên `thai-f992a`, tin nhắn riêng 2 chiều (`recipientUid` / `participantUids`) sẽ bị Firestore từ chối và chỉ lưu cục bộ (app đã hiển thị thông báo trung thực thay vì báo xanh giả).
- **Rủi ro #2 (Trung bình):** Bảng cảm xúc trên thiết bị màn hình rất nhỏ khi mở bàn phím ảo có thể cần tinh chỉnh `max-h` nếu che mất tiêu đề hội thoại.
- **Rủi ro #3 (Trung bình):** Liên kết AI Studio cũ ↔ `dinh-xuan-toc-pha-tam` đã mất; hãy đảm bảo toàn bộ file đã được đẩy đầy đủ lên `BaoDoiBaoDom/dinh-xuan-toc-pha-tam1` trước khi bỏ workspace cũ.
- **Rollback:** Trên GitHub dùng revert commit tương ứng trên `dinh-xuan-toc-pha-tam1`; trên Cloudflare Pages chọn deployment ổn định trước đó → *Rollback to this deployment*; với dữ liệu Firestore giữ nguyên cơ chế sao lưu JSON v4.2.

---

## 7. Prompt dán nhanh khi mở phiên AI Studio mới

```text
Hãy đọc `/docs/AI_HANDOVER_TAM1.md` và mã nguồn thực tế trong repo `BaoDoiBaoDom/dinh-xuan-toc-pha-tam1` trước khi làm bất cứ việc gì.
Giữ nguyên `/firebase-applet-config.json` (project `thai-f992a`, database `(default)`) và hai bootstrap admin (`thaidx86@gmail.com`, `doi3.anmcatphcm@gmail.com`).
Không chạy ProvisionFirebase, không tự ý deploy `firestore.rules` khi tôi chưa yêu cầu.
Hãy xác nhận đã đọc xong hồ sơ, tóm tắt trạng thái hiện tại và đề xuất bước tiếp theo ưu tiên:
1. Kiểm thử thực tế sau khi tôi xuất bản `firestore.rules` (nhắn tin riêng 2 chiều, xác minh sau đăng nhập, bảng Emoji/Sticker trên mobile).
2. Đối chiếu số lượng dữ liệu 11 bảng trên Firestore `thai-f992a` và hỗ trợ hoàn tất quyền ghi cho tài khoản SĐT+PIN nếu cần.
```
