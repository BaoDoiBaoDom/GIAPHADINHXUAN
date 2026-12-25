# HANDOVER: Migration to Firebase `thai-f992a` (`thaidx86@gmail.com`)

**Updated:** 2026-12-24  
**Repository:** `https://github.com/BaoDoiBaoDom/GIAPHADINHXUAN`  
**Live Cloudflare Pages URL:** `https://giaphadinhxuan.pages.dev/` (Framework preset: `React (Vite)`, Build command: `npm run build`, Output directory: `dist`, `NODE_VERSION=22`)

---

## 1. Current Infrastructure State

### Old Firebase Project (AI Studio Starter — read-only / backup source)
- **Project ID:** `savvy-element-l3zd3`
- **Firestore Database ID:** `ai-studio-340c224a-df35-45e1-b921-f5339579b93d`
- **Created by:** `doi3.anmcatphcm@gmail.com`
- **Constraint:** AI Studio Starter tier hides **Users and permissions**, so ownership cannot be transferred directly in Firebase Console without upgrading to a standard GCP/billing project.

### New Firebase Project (Owned by `thaidx86@gmail.com`)
- **Project ID:** `thai-f992a`
- **Auth Domain:** `thai-f992a.firebaseapp.com`
- **Firestore Database ID:** `(default)` (already created; `/firestore.rules` already published)
- **Google Authentication:** Enabled
- **Authorized Domains added:** `giaphadinhxuan.pages.dev`, `dinhxuantocpha.pages.dev`, AI Studio preview domains (remember to add the **new** AI Studio account's `ais-dev-*` and `ais-pre-*` preview hostnames to Authorized Domains when switching accounts).

### Current Firestore Counts on `thai-f992a` (verified via Firestore REST API)
- `members`: **376** (imported successfully)
- `marriages`: **0**
- `tags`: **0**
- `tagAssignments`: **0**
- `albums`: **0**
- `media`: **0**
- `events`: **0**
- `chronicles`: **0**

---

## 2. Files Modified Since GitHub Import

1. **`/firebase-applet-config.json`**
   - Switched from `savvy-element-l3zd3` (`ai-studio-340c224a-df35-45e1-b921-f5339579b93d`) to `thai-f992a` (`(default)`).
   - Cleared unused `oAuthClientId`.
2. **`/src/lib/firebase.ts`**
   - Added friendly Vietnamese messages in `formatFriendlyCloudError` for `auth/unauthorized-domain` (including `window.location.hostname`), `auth/popup-blocked`, and `auth/network-request-failed`.
   - Updated `permission-denied` handling to preserve and display `[Bảng ...]` or JSON `path` details from `handleFirestoreError` instead of hiding them.
3. **`/src/App.tsx`**
   - Wrapped `handleSignIn` and `handleSignOut` in `try/catch`, suppressing silent popup cancellations (`auth/popup-closed-by-user`, `auth/cancelled-popup-request`) and routing errors to `reportCloudError`.
4. **`/src/lib/genealogyService.ts`**
   - Added `runImportStep(label, fn)` around every collection step in `batchImportFullBundleToFirestore` (`members`, `privatePii`, `marriages`, `tags`, `tagAssignments`, `albums`, `media`, `events`, `chronicles`, `settings`, `roleBindings`) so any failing table/document path is reported explicitly in the UI error toast.
   - Clamped `marriages` payload fields (`status` allowlist, `marriageYear`/`divorceYear` within `0..2100`, `order` within `1..20`, `visibility` strictly `'public' | 'private'`) to match `firestore.rules`.
5. **Removed `/bun.lock`** (normalized to npm).
6. **Note on `tsc --noEmit`:** There are 7 pre-existing upstream TypeScript warnings (not blocking `vite build`) in:
   - `src/components/PhotoPickerModal.tsx` (lines 114, 445, 457)
   - `src/components/ProfileView.tsx` (lines 1147, 1149)
   - `src/utils/relationshipEngine.ts` (lines 205, 381)

---

## 3. Exact Next Task for the Next AI Agent

1. **Diagnose & complete v4.2 JSON import into `thai-f992a`:**
   - The 376 `members` documents already write cleanly, proving `isAdmin()` / `isManager()` / `isVerified()` pass for `thaidx86@gmail.com`.
   - The import stops with `PERMISSION_DENIED` right after `members` (before `marriages`, `tags`, `tagAssignments`, `albums`, `media`, `events`, `chronicles`).
   - First reproduce using the user's v4.2 JSON backup file: the toast will now show **`[Bảng ...]`** (most likely `privatePii` or `marriages`) with the exact failing document path.
   - Also inspect `saveMemberPrivatePii`, `upsertCollectionBatch`, and `firestore.rules` validation rules (e.g., `isValidMemberPrivatePii`, `isValidMarriage`, `isValidClanTag`, `isValidTagAssignment`, `isValidAlbum`, `isValidMediaItem`, `isValidEvent`, `isValidChronicle`, `isValidId`, `isValidStringList`, `updatedBy == request.auth.uid`, etc.) to make the entire 11-table bundle import succeed cleanly.
2. **Verify all collection counts on `thai-f992a`** match the backup JSON (non-zero for `marriages`, `tags`, `tagAssignments`, `albums`, `media`, `events`, `chronicles`, `settings`, `roleBindings`).
3. **Keep `firebase-applet-config.json` pointing to `thai-f992a` (`(default)`)** and keep `thaidx86@gmail.com` in `src/utils/rbacTools.ts` and `firestore.rules`.
4. *(Optional)* Remove `doi3.anmcatphcm@gmail.com` from `src/utils/rbacTools.ts` and `firestore.rules` once migration is confirmed stable, and fix the 7 pre-existing TS warnings.
