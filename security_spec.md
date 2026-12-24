# Security Specification — Đinh Xuân Tộc Phả

## 1. Data Invariants
1. Every document across `/members`, `/events`, `/chronicles`, `/editRequests`, `/users`, and `/admins` must enforce strict schema keys (`hasAll` + `hasOnly`), exact field types, and bounded string/array sizes synchronized verbatim with `firebase-blueprint.json`.
2. Public genealogy collections (`/members`, `/events`, `/chronicles`) contain zero personal PII (no phone numbers, personal emails, or residential street addresses) and enforce explicit `visibility == 'public'` checks on `get` and `list` rules so private drafts are never exposed.
3. Only verified Clan Administrators (bootstrapped email `doi3.anmcatphcm@gmail.com` with `email_verified == true`, or listed in `/admins/{uid}`) may create, update, or delete `/members`, `/events`, and `/chronicles`.
4. Private user profiles (`/users/{userId}`) are isolated strictly to `isOwner(userId)` or `isAdmin()`, with `allow list: if false`.
5. Member edit suggestions (`/editRequests/{requestId}`) require `requesterId == request.auth.uid`, enforce `status == 'pending'` at creation, lock terminal states (`approved` / `rejected`) against non-admin mutation, and enforce `exists()` reference integrity against `/members/{memberId}` on create.
6. All timestamps (`createdAt`, `updatedAt`, `grantedAt`) must equal `request.time`, and `createdAt`, `id`, `requesterId`, and `uid` remain immutable after creation.

## 2. The Dirty Dozen Adversarial Payloads (Must All Be Denied)
1. **Shadow Field Injection on Member**: Admin attempts to create `/members/DX-99` with an undeclared field `isSuperAdmin: true`.
2. **Oversized String Poisoning (DoW)**: Admin submits `biography` with 2,500 characters (> 2,000 limit).
3. **Invalid Path Variable ID**: Request targets `/members/invalid..id/..` failing `isValidId()`.
4. **Unverified Admin Email Spoof**: Request claims `email == 'doi3.anmcatphcm@gmail.com'` with `email_verified == false`.
5. **Non-Admin Member Write**: Regular authenticated user attempts to create or update `/members/DX-01-001`.
6. **Private Record Read Leak**: Unauthenticated or non-admin user queries `/members` without `where('visibility', '==', 'public')`.
7. **PII Cross-User Read**: User A attempts `get` on `/users/userB`.
8. **Self-Assigned Admin Escalation**: Non-admin user attempts to create `/admins/{ownUid}`.
9. **Spoofed Requester on EditRequest**: User A submits `/editRequests/REQ-1` with `requesterId: 'userB'`.
10. **Pre-Approved EditRequest State Shortcutting**: User submits `/editRequests/REQ-2` with `status: 'approved'` at creation.
11. **Terminal State Tampering**: Requester attempts to modify an `editRequest` after status changed to `'approved'`.
12. **Client Timestamp Forgery**: Request sends a backdated `createdAt` or `updatedAt` != `request.time`.
