# BÀN GIAO KỸ THUẬT CHO AI TIẾP THEO — SO SÁNH `dinh-xuan-toc-pha-tam` VS `GIAPHADINHXUAN`

**Ngày lập:** 24/12/2026  
**Dự án:** Đinh Xuân Tộc Phả (`v5.4` — cấu hình Firebase `thai-f992a` / `(default)`)  
**Bản nguồn hiện tại (workspace):** `https://github.com/BaoDoiBaoDom/dinh-xuan-toc-pha-tam` (nhánh `main`, commit `65aa7ec`)  
**Bản gốc đối chiếu:** `https://github.com/BaoDoiBaoDom/GIAPHADINHXUAN` (nhánh `main`, commit `999af27`)

---

## 1. Trạng thái hiện tại
- Mã nguồn `BaoDoiBaoDom/dinh-xuan-toc-pha-tam` đã được kéo vào workspace AI Studio hiện tại (không sao chép `.git` để tránh ghi đè ngược lên repo gốc).
- **Khác biệt hạ tầng so với bản `GIAPHADINHXUAN`:** Không đổi. Cả hai bản đều dùng chung:
  - `firebase-applet-config.json`: `projectId: "thai-f992a"`, `firestoreDatabaseId: "(default)"`
  - `package.json`, `vite.config.ts`, `server.ts`, `firestore.rules`, `firebase-blueprint.json`, `index.html`, `metadata.json`: **giống hệt 100%**.
- **Lưu ý quan trọng:** `public/assets/aistudio/` (khoảng 8 MB ảnh/dump tài liệu cũ không được code tham chiếu) **không** được sao chép vào workspace này nhưng vẫn còn nguyên trên GitHub.
- Không sửa `firestore.rules`, schema Firestore hay quyền Admin kép (`doi3.anmcatphcm@gmail.com` và `thaidx86@gmail.com`).

---

## 2. Tổng hợp toàn bộ file thay đổi so với `BaoDoiBaoDom/GIAPHADINHXUAN`

Tổng cộng có **11 file khác biệt** (**4 file thêm mới**, **7 file chỉnh sửa**). Mọi file khác (kể cả `server.ts`, `vite.config.ts`, `firestore.rules`, `package.json`) giống hệt bản gốc.

### 2.1. File thêm mới (4 file — 1.509 dòng)
| File | Số dòng | Vai trò |
| :--- | ---: | :--- |
| `src/utils/smartSearch.ts` | 1.166 | Bộ máy tìm kiếm tiếng Việt thông minh: bỏ dấu, viết tắt, khớp mờ (bounded Levenshtein), hiểu truy vấn tự nhiên (`đời 5`, khoảng năm, `còn sống`, `dâu rể`, `thượng thọ`, `con ông...`, `vợ...`), chỉ mục quan hệ gia đình, đánh điểm & lý do khớp, tách đoạn highlight, chip gợi ý nhanh, lưu/xóa lịch sử tìm kiếm (chặn lưu PII nhạy cảm như SĐT/email/CCCD). |
| `src/utils/smartSearch.test.ts` | 239 | 5 bài unit test cho `smartSearch.ts` (trích xuất truy vấn tự nhiên, highlight giữ dấu tiếng Việt, chặn PII khỏi lịch sử tìm kiếm...). |
| `src/components/HighlightedText.tsx` | 38 | Component hiển thị văn bản tiếng Việt có dấu với `<mark>` tô sáng amber cho các token khớp không dấu. |
| `docs/HANDOVER_THAIF992A.md` | 66 | Tài liệu bàn giao riêng cho quá trình chuyển sang Firebase `thai-f992a` (`thaidx86@gmail.com`) và lỗi nạp bundle JSON v4.2 cần chẩn đoán tiếp. |

### 2.2. File chỉnh sửa (7 file)
| File | Dòng thêm / xóa | Tóm tắt thay đổi |
| :--- | :---: | :--- |
| `src/utils/lineage.ts` | `+306 / -109` | (1) Chuyển `matchMemberSmartSearch` (và `evaluateDirectoryFilters`) sang ủy quyền cho `smartSearch.ts` (`buildFamilyRelationIndex`, `parseSmartSearchQuery`, `evaluateMemberSmartMatch`). (2) Thêm nhóm hàm & kiểu cho **Chuỗi tổ tiên Nội / Ngoại**: `AncestorBadgeTone`, `AncestorTitleBadge`, `AncestorChainNode`, `AncestorChainResult`, `getAncestorTitleBadge`, `buildPatrilinealChainNodes`, `buildMaternalChainNodes`. |
| `src/utils/phase5Tools.ts` | `+31 / -35` | Cập nhật `CommandPaletteItem` thêm `matchReason?: string`, `highlightTerms?: string[]`; nâng cấp `searchCommandPalette` nhận thêm tùy chọn `{ marriages?: Marriage[]; privatePiiMap?: Record<string, MemberPrivatePii> }` và dùng `smartSearch.ts`. |
| `src/components/SearchHomeView.tsx` | `+273 / -51` | Tích hợp `HighlightedText`, bảng lịch sử tìm kiếm & chip gợi ý nhanh khi focus ô tìm kiếm trống, dải hiển thị tiêu chí lọc thông minh đã phân tích, sắp xếp kết quả theo `score`, hiển thị `matchReason` và dòng tóm tắt cha/mẹ (`formatParentSummaryLine`). |
| `src/components/HomeDirectoryView.tsx` | `+209 / -25` | Nhận prop mới `marriages?: Marriage[]`; tích hợp gợi ý tìm kiếm thông minh, chip nhanh, lịch sử tìm kiếm, `HighlightedText`, `matchReason` và `formatParentSummaryLine`. |
| `src/components/CommandPaletteModal.tsx` | `+53 / -8` | Truyền `{ marriages, privatePiiMap }` vào `searchCommandPalette`, lưu lịch sử tìm kiếm khi chọn kết quả, cập nhật placeholder tìm kiếm mới. |
| `src/components/ProfileView.tsx` | `+689 / -363` | Thêm mục **Chuỗi tổ tiên** 2 cột (`Bên nội · Tuyến Phụ hệ` và `Bên ngoại · Qua Mẹ`), nút chuyển góc nhìn xưng hô (`profile` vs `me` qua `analyzeKinshipV6`), công tắc tab mobile Nội/Ngoại, hàm render dot/badge theo `AncestorBadgeTone`; tinh gọn header hồ sơ, metadata, tags và định dạng `tabular-nums`. |
| `src/App.tsx` | `+3 / -0` | Truyền `marriages={marriages}` vào `HomeDirectoryView` và truyền `marriages={marriages}`, `privatePiiMap={canManage ? privatePiiMap : undefined}` vào `CommandPaletteModal`. |

---

## 3. Chi tiết các tính năng mới cần bảo toàn khi chuyển giao
1. **Tìm kiếm thông minh đa nơi (`SearchHomeView`, `HomeDirectoryView`, `CommandPaletteModal`):**
   - Hỗ trợ tìm theo tên, tên khác, chữ viết tắt, sai chính tả nhẹ (`boundedLevenshtein`), mã hồ sơ, năm sinh/mất/giỗ, quê quán, nghề nghiệp, cha/mẹ/vợ chồng/con (qua `buildFamilyRelationIndex`), thẻ tag, và PII được phép xem (`privatePiiMap` chỉ truyền xuống khi `canManage` ở `App.tsx`).
   - Hỗ trợ truy vấn cấu trúc tự nhiên tiếng Việt và hiển thị **chip tiêu chí đang hiểu** + **lý do khớp** (`matchReason`).
   - Tô sáng từ khóa giữ nguyên dấu tiếng Việt qua `HighlightedText`.
   - Lưu lịch sử tìm kiếm cục bộ nhưng tự chặn chuỗi nhạy cảm (SĐT, email, CCCD) qua `isSensitiveSearchQuery`.
2. **Chuỗi tổ tiên Nội / Ngoại trên Trang Hồ sơ (`ProfileView` + `lineage.ts`):**
   - Hiển thị song song trên desktop và chuyển tab trên mobile: `Bên nội · Phụ hệ` (`buildPatrilinealChainNodes`) và `Bên ngoại · Qua Mẹ` (`buildMaternalChainNodes`).
   - Cho phép chuyển góc nhìn xưng hô giữa hồ sơ đang xem (`profile`) và tài khoản đang liên kết (`me`) khi người dùng đã gắn `myMemberId` khác hồ sơ hiện tại.

---

## 4. Kết quả kiểm thử đã xác minh thực tế (tại workspace hiện tại)
- `compile_applet` (`vite build`): **PASS** (0 lỗi).
- `lint_applet` (`tsc --noEmit`): **PASS** (0 lỗi). *(Lưu ý: `docs/HANDOVER_THAIF992A.md` còn ghi 7 cảnh báo TS cũ từ trước — thực tế chạy `tsc --noEmit` tại workspace này hiện báo 0 lỗi.)*
- `npx tsx --test src/utils/smartSearch.test.ts`: **5/5 PASS**.
- `npx tsx --test src/utils/*.test.ts`: **93/94 PASS — 1 FAIL** (xem mục 5 bên dưới).
- **Chưa kiểm thử trong lượt bàn giao này:** kiểm thử giao diện trực tiếp bằng trình duyệt (Desktop/Mobile), đăng nhập Google OAuth thật trên `thai-f992a`, và nạp dữ liệu JSON v4.2 thật lên Firestore.

---

## 5. Lỗi còn tồn tại & rủi ro cần xử lý ngay

### 5.1. 1 test hồi quy bị FAIL sau khi nâng cấp Smart Search (ưu tiên kiểm tra)
- **Vị trí:** `src/utils/acceptanceQA.test.ts:48:1` (`QA-01 & QA-02: Add new member, edit member, and verify downstream lineage/stats/search consistency`)
- **Assertion lỗi:** dòng `97` — `assert.equal(filtered.finalMembers.length, 1)` thực tế nhận được **`2`** (`AssertionError: 2 !== 1`).
- **Ngữ cảnh:** test thêm `DX-06-QA01` làm con của `DX-05-001`, đổi tên thành `'Đinh Xuân Kiểm Thử Đã Sửa'`, rồi lọc `evaluateDirectoryFilters` với `search: 'kiem thu da sua'`.
- **Nguyên nhân cần kiểm tra:** Smart Search mới có thể đang kéo thêm hồ sơ liên quan (ví dụ cha `DX-05-001` qua chỉ mục quan hệ gia đình) hoặc khớp mờ (`boundedLevenshtein`) khiến số lượng kết quả là `2` thay vì `1`. AI tiếp theo cần kiểm tra trước khi merge về `BaoDoiBaoDom/GIAPHADINHXUAN`.

### 5.2. Công việc dữ liệu Firebase chưa hoàn tất (từ `docs/HANDOVER_THAIF992A.md`)
- Trên `thai-f992a` (`(default)`), tài liệu `HANDOVER_THAIF992A.md` ghi mới nạp được `members` (376 bản ghi); các bảng `marriages`, `tags`, `tagAssignments`, `albums`, `media`, `events`, `chronicles` vẫn bằng `0` do lỗi `PERMISSION_DENIED` khi nạp bundle v4.2.
- Cần dùng tệp sao lưu JSON v4.2 thật để tái hiện lỗi, đọc chính xác `[Bảng ...]` trong thông báo lỗi, và đối chiếu payload với `firestore.rules` (đặc biệt `privatePii`, `marriages`, `updatedBy`, `isValidId`, `isValidMediaUrl`).

### 5.3. Rủi ro đồng bộ GitHub giữa hai repo
- **Không** đẩy trực tiếp hai AI Studio khác nhau vào chung nhánh `main` của `BaoDoiBaoDom/GIAPHADINHXUAN`.
- Khi đưa các tính năng mới từ `dinh-xuan-toc-pha-tam` sang `BaoDoiBaoDom/GIAPHADINHXUAN`:
  1. Tạo nhánh riêng trên `GIAPHADINHXUAN` (ví dụ `feat/smart-search-ancestor-chain`).
  2. Chép đúng **10 file code/test** (+ `docs/HANDOVER_THAIF992A.md` nếu cần), giữ nguyên `firebase-applet-config.json`, `firestore.rules`, `package.json`, `server.ts`.
  3. Xử lý lỗi `QA-01 & QA-02` ở `acceptanceQA.test.ts` (xem mục 5.1) để đạt **94/94 PASS**.
  4. Kiểm thử thủ công trên trình duyệt (đặc biệt SearchHomeView, HomeDirectoryView, CommandPaletteModal, ProfileView desktop/mobile) rồi mới mở Pull Request gộp vào `main`.

---

## 6. Quyết định kỹ thuật & phạm vi không được tự ý thay đổi
- `privatePiiMap` chỉ được truyền vào `CommandPaletteModal` khi `canManage` là `true` (`src/App.tsx`). Không được mở quyền đọc/tìm PII cho khách hoặc tài khoản chưa xác thực.
- `isSensitiveSearchQuery` chặn lưu SĐT/email/CCCD vào lịch sử tìm kiếm — giữ nguyên nguyên tắc này.
- Các hàm công khai mới của `src/utils/smartSearch.ts` (`parseSmartSearchQuery`, `evaluateMemberSmartMatch`, `buildFamilyRelationIndex`, `splitHighlightSegments`, `buildSmartQuickChips`, `formatParentSummaryLine`, `isSensitiveSearchQuery`, `getRecentSearches`, `saveRecentSearch`, `removeRecentSearch`, `clearRecentSearches`) và `src/utils/lineage.ts` (`buildPatrilinealChainNodes`, `buildMaternalChainNodes`, `getAncestorTitleBadge`) đang được các component sử dụng trực tiếp — không đổi tên tùy tiện.
- Đề xuất phân loại thay đổi khi gộp vào `GIAPHADINHXUAN`: **MINOR** (tính năng mới tương thích ngược schema dữ liệu, cần sửa 1 lỗi test hồi quy trước khi phát hành).

---

## 7. Danh sách file AI tiếp theo cần đọc đầu tiên
1. `docs/AI_HANDOVER_DIFF_VS_GIAPHADINHXUAN.md` (tài liệu này)
2. `docs/HANDOVER_THAIF992A.md`
3. `src/utils/acceptanceQA.test.ts` (dòng 48–99) & `src/utils/smartSearch.ts`
4. `src/utils/lineage.ts` (từ dòng 740 và dòng 988 trở đi)
5. `src/components/ProfileView.tsx` (khu vực `originMobileSide` / `chainPerspective`, dòng 2920–3020)
6. `src/components/SearchHomeView.tsx`, `src/components/HomeDirectoryView.tsx`, `src/components/CommandPaletteModal.tsx`, `src/App.tsx`
