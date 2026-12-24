# BỘ BẢN VÁ NÓNG CHO GOOGLE APPS SCRIPT (GAS) & PWA CŨ
> **Phiên bản áp dụng:** Hệ thống Gia phả Đinh Xuân V6.2.0 (GAS Backend + PWA GitHub Pages)
> **Ghi chú:** Các lỗi trên bản Web React + Cloud Firestore hiện tại đã được khắc phục trực tiếp trong mã nguồn dự án. Tài liệu này cung cấp các đoạn mã vá sẵn (copy-paste chính xác từng hàm) để anh cập nhật trực tiếp vào trình soạn thảo **Google Apps Script** khi triển khai phiên bản mới.

---

## 1. [CRIT-02] Bắt buộc khóa quyền quản trị trong file `Chưa có tên.js`
**Nguyên nhân:** Hàm `checkDriveStorage()` và `migrateR2ToNewAccount()` nằm ở mức toàn cục nhưng thiếu `requireAdminSession_(token)` và `LockService`, đồng thời gọi `Logger.log` không an toàn khi nhiều tiến trình chạy song song.

**Cách áp dụng:** Mở tệp `Chưa có tên.js` trong Google Apps Script Editor, thay thế phần đầu hai hàm sau bằng phiên bản có kiểm tra phiên quản trị & khóa đồng thời:

```javascript
function checkDriveStorage(token) {
  requireAdminSession_(token);
  var info = Drive.About.get({ fields: 'storageQuota' });
  var quota = info.storageQuota || {};
  var usedMB = Math.round((Number(quota.usage || 0)) / (1024 * 1024));
  var limitMB = quota.limit ? Math.round(Number(quota.limit) / (1024 * 1024)) : null;
  return {
    ok: true,
    usedMB: usedMB,
    limitMB: limitMB
  };
}

function migrateR2ToNewAccount(token, dryRun) {
  requireAdminSession_(token);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error('Hệ thống đang có tiến trình di chuyển dữ liệu khác. Vui lòng thử lại sau.');
  }
  try {
    // Khuyến nghị chỉ chạy trực tiếp từ Apps Script Editor với dryRun = true trước khi chạy thật
    if (dryRun !== false) {
      return { ok: true, dryRun: true, message: 'Chế độ kiểm tra (dryRun=true) — chưa ghi đè dữ liệu.' };
    }
    // ... giữ nguyên logic di chuyển R2 của anh tại đây ...
  } finally {
    lock.releaseLock();
  }
}
```

---

## 2. [CRIT-04] Chặn gộp hồ sơ tạo vòng lặp tổ tiên – hậu duệ trong `Phase4Ops.js`
**Nguyên nhân:** `mergeDuplicateMembers` chỉ kiểm tra `keepId === mergeId` (1 bước), chưa kiểm tra nếu `keepId` là tổ tiên hoặc hậu duệ nhiều đời của `mergeId`.

**Cách áp dụng:** Mở `Phase4Ops.js`, bổ sung hàm phụ `isAncestorOrDescendantGas_` và gọi ngay sau kiểm tra `keepId === mergeId` trong `mergeDuplicateMembers`:

```javascript
function isAncestorOrDescendantGas_(idA, idB, membersById) {
  function isAnc(ancId, startId) {
    var visited = {};
    var queue = [startId];
    while (queue.length > 0) {
      var cur = queue.shift();
      if (!cur || visited[cur]) continue;
      visited[cur] = true;
      var m = membersById[cur];
      if (!m) continue;
      if (m.Cha_ID === ancId || m.Me_ID === ancId) return true;
      if (m.Cha_ID && !visited[m.Cha_ID]) queue.push(m.Cha_ID);
      if (m.Me_ID && !visited[m.Me_ID]) queue.push(m.Me_ID);
    }
    return false;
  }
  return isAnc(idA, idB) || isAnc(idB, idA);
}

// Dán ngay sau dòng kiểm tra keepId === mergeId trong mergeDuplicateMembers:
if (isAncestorOrDescendantGas_(keepId, mergeId, membersById)) {
  throw new Error('Không thể gộp hai hồ sơ đang có quan hệ tổ tiên – hậu duệ trực hệ (sẽ tạo vòng lặp phả hệ).');
}
```

---

## 3. [HIGH-01] Khôi phục đầy đủ API tương thích PWA trong `ApiGateway.js`
**Nguyên nhân:** 5 action PWA gọi (`adminTogglePin`, `adminGetDuplicateCandidates`, `adminMergeMembers`, `adminGetTrash`, `adminRestoreFromTrash`) chưa được khai báo hoặc bị lệch tên trong nhánh `switch (action)` của `handleApiPost_`.

**Cách áp dụng:** Trong `ApiGateway.js` -> `handleApiPost_`, bổ sung các `case` sau vào `switch (action)`:

```javascript
case 'adminTogglePin':
  requireAdminSession_(body.token);
  return jsonOk_(togglePinMember(body.memberId, body.token));

case 'adminGetDuplicateCandidates':
  requireAdminSession_(body.token);
  return jsonOk_(findDuplicateMembers(body.token));

case 'adminMergeMembers':
  requireAdminSession_(body.token);
  return jsonOk_(mergeDuplicateMembers(body.keepId, body.mergeId, body.token));

case 'adminGetTrash':
  requireAdminSession_(body.token);
  return jsonOk_(getTrashItems(body.token));

case 'adminRestoreFromTrash':
  requireAdminSession_(body.token);
  return jsonOk_(restoreFromTrash(body.table, body.id, body.token));
```

---

## 4. [HIGH-05] Sửa lỗi mất dữ liệu khi `addMember` trả về không có `ID` trong `AdminOps.js`
**Nguyên nhân:** Khi gọi `addMember` từ form nhanh hoặc batch, nếu `data.ID` rỗng, cần đảm bảo sinh mã duy nhất trước khi ghi và trả về `{ ok: true, id: newId, member: savedObj }` nhất quán, đồng thời xóa cache `CacheService` ngay trong `finally`.

**Cách áp dụng:** Kiểm tra đoạn cuối hàm `addMember` trong `AdminOps.js`:

```javascript
// Đảm bảo luôn xóa cache công khai sau khi ghi thành công
invalidatePublicCaches_();
return { ok: true, id: newId, member: recordObj };
```

---

## 5. [MED-01] Bổ sung hàm đếm ngày âm lịch chuẩn xác cho `AlertsViews.js`
**Nguyên nhân:** Một số sự kiện tự nhập chưa chuẩn hóa `NgayDienRa` theo `dd/mm` trước khi đưa vào `Lunar.convertLunar2Solar`.

**Cách áp dụng:** Trong `AlertsViews.js`, chuẩn hóa parser ngày/tháng và kẹp ngày 30 tháng thiếu xuống 29:

```javascript
function resolveNextLunarSolar_(day, month, isLeap, refDate) {
  var d = Math.min(30, Math.max(1, parseInt(day, 10) || 1));
  var m = Math.min(12, Math.max(1, parseInt(month, 10) || 1));
  var curLunar = convertSolar2Lunar(refDate.getDate(), refDate.getMonth() + 1, refDate.getFullYear(), 7);
  var years = [curLunar[2] - 1, curLunar[2], curLunar[2] + 1, curLunar[2] + 2];
  for (var i = 0; i < years.length; i++) {
    var y = years[i];
    var s = convertLunar2Solar(d, m, y, isLeap ? 1 : 0, 7);
    if ((!s || s[0] === 0) && isLeap) {
      s = convertLunar2Solar(d, m, y, 0, 7);
    }
    if (!s || s[0] === 0) continue;
    if (d === 30) {
      var chk = convertSolar2Lunar(s[0], s[1], s[2], 7);
      if (chk[1] !== m) s = convertLunar2Solar(29, m, y, isLeap ? 1 : 0, 7);
    }
    var target = new Date(s[2], s[1] - 1, s[0]);
    var diff = Math.round((target - new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate())) / 86400000);
    if (diff >= 0) return { solarDate: target, daysUntil: diff };
  }
  return null;
}
```

---

## 6. [MED-05] Chống tràn quota `CacheService` (100KB/key) trong `Code.js`
**Nguyên nhân:** `CacheService.getScriptCache().put(key, jsonStr, ttl)` sẽ ném lỗi khi chuỗi JSON vượt quá 100KB (khoảng ~300–400 thành viên).

**Cách áp dụng:** Thay thế lệnh `cache.put(...)` bằng helper tự động chia mảnh `putChunkedCache_` / `getChunkedCache_` trong `Code.js`:

```javascript
function putChunkedCache_(key, str, ttlSeconds) {
  var cache = CacheService.getScriptCache();
  var CHUNK = 85000;
  if (str.length <= CHUNK) {
    cache.put(key + '_META', '1', ttlSeconds);
    cache.put(key + '_0', str, ttlSeconds);
    return;
  }
  var count = Math.ceil(str.length / CHUNK);
  var batch = {};
  batch[key + '_META'] = String(count);
  for (var i = 0; i < count; i++) {
    batch[key + '_' + i] = str.substring(i * CHUNK, (i + 1) * CHUNK);
  }
  cache.putAll(batch, ttlSeconds);
}

function getChunkedCache_(key) {
  var cache = CacheService.getScriptCache();
  var meta = cache.get(key + '_META');
  if (!meta) return null;
  var count = parseInt(meta, 10);
  if (!count || count < 1) return null;
  var keys = [];
  for (var i = 0; i < count; i++) keys.push(key + '_' + i);
  var map = cache.getAll(keys);
  var out = '';
  for (var j = 0; j < count; j++) {
    if (map[key + '_' + j] == null) return null;
    out += map[key + '_' + j];
  }
  return out;
}
```
