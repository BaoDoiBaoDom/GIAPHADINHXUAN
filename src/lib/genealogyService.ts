import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type {
  AdminRegistryRecord,
  Album,
  AuditAction,
  AuditLogEntry,
  AuditTable,
  ChronicleChapter,
  ClanEvent,
  ClanSetting,
  ClanTag,
  DocumentCategory,
  EditRequest,
  EditRequestStatus,
  FullMigrationReport,
  LegacyRoleCode,
  ManagerRegistryRecord,
  Marriage,
  MediaItem,
  MediaType,
  MediaVisibility,
  Member,
  MemberPrivatePii,
  RoleBindingRecord,
  SyncManifest,
  TagAssignment,
  UserAccountRecord,
  VerificationRequest,
  VerificationStatus,
} from '../types/genealogy';
import {
  buildSyntheticPhoneEmail,
  formatVietnamPhoneDisplay,
  getUserAuthPhone,
  isPhoneAuthenticatedUser,
  isUserAuthVerified,
  makeRoleBindingDocId,
  normalizeEmail,
  normalizeVietnamesePhone,
  phonesMatch,
} from '../utils/rbacTools';
import {
  db,
  handleFirestoreError,
  isBootstrapAdminEmail,
  OperationType,
  VersionConflictError,
} from './firebase';
import {
  bumpManifestCollection,
  detectVersionConflict,
  parseSyncManifest,
  SYNC_MANIFEST_SETTING_KEY,
  type SyncCollectionKey,
} from '../utils/syncEngine';
import { clampString, LIMITS, sanitizeId } from '../utils/validation';
import { normalizeMediaLinkInput, sanitizeImageOrMediaUrl } from '../utils/mediaTools';

const FIRESTORE_HTTP_MEDIA_RE = /^(https?:\/\/|r2:\/\/|\/images\/).+/;
const FIRESTORE_DATA_MEDIA_RE =
  /^data:image\/(webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/;

export function sanitizeFirestoreMediaUrl(
  raw: string | undefined,
  mediaType: 'image' | 'video' | 'document' = 'image'
): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  const normalized = normalizeMediaLinkInput(trimmed, mediaType).url.trim();
  const safe = sanitizeImageOrMediaUrl(normalized, {
    allowDataImage: mediaType === 'image',
    allowR2: true,
    allowLocalAsset: true,
  }).trim();
  if (!safe) return '';
  if (
    mediaType === 'image' &&
    FIRESTORE_DATA_MEDIA_RE.test(safe) &&
    safe.length >= 22 &&
    safe.length <= 220000
  ) {
    return safe;
  }
  if (FIRESTORE_HTTP_MEDIA_RE.test(safe) && safe.length <= 500) {
    return safe;
  }
  return '';
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, Math.round(val)));
}

function sanitizePlausibleMarriageYear(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  const rounded = Math.round(val);
  const maxYear = new Date().getFullYear() + 1;
  if (rounded < 1700 || rounded > maxYear) return 0;
  return rounded;
}

const VALID_MEDIA_SOURCES = new Set(['drive', 'drive_video', 'r2', 'youtube', 'url']);
function sanitizeMediaSource(raw: unknown): string {
  const s = String(raw ?? 'url');
  return VALID_MEDIA_SOURCES.has(s) ? s : 'url';
}

async function runImportTableStage<T>(tableLabel: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err ?? '');
    if (raw.includes('[Bảng ')) throw err;
    throw new Error(`[Bảng ${tableLabel}] ${raw}`);
  }
}

function parseMediaVis(raw: unknown): MediaVisibility {
  if (raw === 'private') return 'private';
  if (raw === 'members') return 'members';
  return 'public';
}

function parseLegacyRoleCode(raw: unknown): LegacyRoleCode {
  const s = String(raw ?? 'verified_member');
  if (
    s === 'admin' ||
    s === 'manager' ||
    s === 'editor' ||
    s === 'user' ||
    s === 'verified_member' ||
    s === 'viewer' ||
    s === 'guest'
  ) {
    return s;
  }
  return 'verified_member';
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !isUserAuthVerified(user)) return false;
  if (isBootstrapAdminEmail(user.email)) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    if (snap.exists()) return true;
  } catch {
    // Fall through to check pre-authorized roleBinding
  }
  if (user.email) {
    try {
      const rb = await fetchMyRoleBindingByEmail(user.email);
      if (rb && rb.status === 'active' && rb.role === 'admin') {
        return true;
      }
    } catch {
      // Fall through to phone lookup
    }
  }
  const authPhone = getUserAuthPhone(user);
  if (authPhone) {
    try {
      const rbPhone = await fetchMyRoleBindingByPhone(authPhone);
      if (rbPhone && rbPhone.status === 'active' && rbPhone.role === 'admin') {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

export async function checkIsManager(user: User | null): Promise<boolean> {
  if (!user || !isUserAuthVerified(user)) return false;
  try {
    const snap = await getDoc(doc(db, 'managers', user.uid));
    if (snap.exists()) return true;
  } catch {
    // Fall through to check pre-authorized roleBinding
  }
  if (user.email) {
    try {
      const rb = await fetchMyRoleBindingByEmail(user.email);
      if (rb && rb.status === 'active' && (rb.role === 'manager' || rb.role === 'editor')) {
        return true;
      }
    } catch {
      // Fall through to phone lookup
    }
  }
  const authPhone = getUserAuthPhone(user);
  if (authPhone) {
    try {
      const rbPhone = await fetchMyRoleBindingByPhone(authPhone);
      if (rbPhone && rbPhone.status === 'active' && (rbPhone.role === 'manager' || rbPhone.role === 'editor')) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

const VALID_MARRIAGE_STATUSES = new Set([
  'married',
  'divorced',
  'widowed',
  'remarried',
  'first_wife',
  'concubine',
  'separated',
]);

function sanitizeMarriageStatus(raw: unknown): string {
  const s = String(raw ?? 'married');
  return VALID_MARRIAGE_STATUSES.has(s) ? s : 'married';
}

export async function syncUserProfile(
  user: User,
  defaults?: { phone?: string; linkedMemberId?: string }
): Promise<void> {
  const path = `users/${user.uid}`;
  const isPhoneOnlyUser = isPhoneAuthenticatedUser(user) && !user.emailVerified;
  try {
    const ref = doc(db, 'users', user.uid);
    const existing = await getDoc(ref);
    const normalizedPhone = normalizeVietnamesePhone(defaults?.phone || getUserAuthPhone(user));
    const cleanDisplayName = clampString(
      user.displayName ||
        (normalizedPhone ? formatVietnamPhoneDisplay(normalizedPhone) : '') ||
        user.email ||
        'Thành viên',
      120
    );
    const cleanEmail =
      normalizeEmail(user.email) ||
      (normalizedPhone ? buildSyntheticPhoneEmail(normalizedPhone) : '');

    if (!existing.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: cleanDisplayName,
        email: clampString(cleanEmail, 160),
        phone: clampString(normalizedPhone, 32),
        linkedMemberId: defaults?.linkedMemberId ? sanitizeId(defaults.linkedMemberId) : '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      // Strictly match firestore.rules affectedKeys for owner update: ['displayName', 'phone', 'linkedMemberId', 'updatedAt']
      const existingData = existing.data();
      const patch: Record<string, unknown> = {
        displayName: cleanDisplayName,
        updatedAt: serverTimestamp(),
      };
      if (!existingData?.phone && normalizedPhone) {
        patch.phone = clampString(normalizedPhone, 32);
      }
      if (!existingData?.linkedMemberId && defaults?.linkedMemberId) {
        patch.linkedMemberId = sanitizeId(defaults.linkedMemberId);
      }
      await updateDoc(ref, patch);
    }
  } catch (error) {
    // Existing firestore.rules gates /users writes on email_verified; avoid crashing phone-only logins
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (
      isPhoneOnlyUser &&
      (msg.includes('permission-denied') || msg.includes('missing or insufficient permissions'))
    ) {
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Deterministic cursor-paginated reader for public collections (HIGH-04).
 * Scales smoothly beyond 500 records while keeping each Firestore query bounded.
 */
async function fetchPagedPublicDocs(
  collectionName: string,
  pageSize = 400,
  maxDocs = 4000
): Promise<QueryDocumentSnapshot<DocumentData>[]> {
  const results: QueryDocumentSnapshot<DocumentData>[] = [];
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  try {
    while (results.length < maxDocs) {
      const remaining = Math.min(pageSize, maxDocs - results.length);
      const q: Query<DocumentData> = cursor
        ? query(
            collection(db, collectionName),
            where('visibility', '==', 'public'),
            orderBy(documentId()),
            startAfter(cursor),
            limit(remaining)
          )
        : query(
            collection(db, collectionName),
            where('visibility', '==', 'public'),
            orderBy(documentId()),
            limit(remaining)
          );
      const snap: QuerySnapshot<DocumentData> = await getDocs(q);
      results.push(...snap.docs);
      if (snap.docs.length < remaining) break;
      cursor = snap.docs[snap.docs.length - 1];
    }
    return results;
  } catch {
    // Fallback if composite index on (visibility, __name__) is unavailable
    const snap = await getDocs(
      query(collection(db, collectionName), where('visibility', '==', 'public'), limit(pageSize))
    );
    return snap.docs;
  }
}

async function fetchAllDocIdsPaged(
  collectionName: string,
  pageSize = 400,
  maxDocs = 4000
): Promise<Set<string>> {
  const ids = new Set<string>();
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  while (ids.size < maxDocs) {
    const remaining = Math.min(pageSize, maxDocs - ids.size);
    const q: Query<DocumentData> = cursor
      ? query(collection(db, collectionName), orderBy(documentId()), startAfter(cursor), limit(remaining))
      : query(collection(db, collectionName), orderBy(documentId()), limit(remaining));
    const snap: QuerySnapshot<DocumentData> = await getDocs(q);
    for (const d of snap.docs) ids.add(d.id);
    if (snap.docs.length < remaining) break;
    cursor = snap.docs[snap.docs.length - 1];
  }
  return ids;
}

export async function fetchPublicMembers(): Promise<Member[]> {
  const path = 'members';
  try {
    const docs = await fetchPagedPublicDocs(path, 400, 4000);
    return docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        fullName: String(data.fullName ?? ''),
        otherName: data.otherName ? String(data.otherName) : undefined,
        gender: data.gender === 'female' ? 'female' : 'male',
        generation: Number(data.generation ?? 1),
        generationOverride:
          typeof data.generationOverride === 'number' && data.generationOverride > 0
            ? data.generationOverride
            : undefined,
        surnameOverride: data.surnameOverride ? String(data.surnameOverride) : undefined,
        branch: String(data.branch ?? 'Đinh Xuân'),
        birthOrder: typeof data.birthOrder === 'number' && data.birthOrder > 0 ? data.birthOrder : undefined,
        birthDate: data.birthDate ? String(data.birthDate) : undefined,
        birthYear: typeof data.birthYear === 'number' && data.birthYear > 0 ? data.birthYear : undefined,
        deathDateSolar: data.deathDateSolar ? String(data.deathDateSolar) : undefined,
        deathYear: typeof data.deathYear === 'number' && data.deathYear > 0 ? data.deathYear : undefined,
        lunarMemorialDate: data.lunarMemorialDate ? String(data.lunarMemorialDate) : undefined,
        isLunarLeapDeath: Boolean(data.isLunarLeapDeath),
        isClanMemorial: Boolean(data.isClanMemorial),
        isLiving: Boolean(data.isLiving),
        fatherId: data.fatherId ? String(data.fatherId) : undefined,
        motherId: data.motherId ? String(data.motherId) : undefined,
        fatherRelation: data.fatherRelation || undefined,
        motherRelation: data.motherRelation || undefined,
        spouseIds: Array.isArray(data.spouseIds) ? data.spouseIds.map(String) : [],
        hometown: data.hometown ? String(data.hometown) : undefined,
        birthPlace: data.birthPlace ? String(data.birthPlace) : undefined,
        province: data.province ? String(data.province) : undefined,
        burialPlace: data.burialPlace ? String(data.burialPlace) : undefined,
        occupation: data.occupation ? String(data.occupation) : undefined,
        careerHistory: data.careerHistory ? String(data.careerHistory) : undefined,
        biography: data.biography ? String(data.biography) : undefined,
        photoUrl: data.photoUrl ? String(data.photoUrl) : undefined,
        familyCoverUrl: data.familyCoverUrl ? String(data.familyCoverUrl) : undefined,
        isDeleted: Boolean(data.isDeleted),
        deletedAt: data.deletedAt ? String(data.deletedAt) : undefined,
        deletedBy: data.deletedBy ? String(data.deletedBy) : undefined,
        version: typeof data.version === 'number' ? data.version : 1,
        visibility: (data.visibility === 'private' ? 'private' : 'public') as 'public' | 'private',
        updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchMemberPrivatePii(memberId: string): Promise<MemberPrivatePii | null> {
  const cleanId = sanitizeId(memberId);
  const path = `members/${cleanId}/private/pii`;
  try {
    const snap = await getDoc(doc(db, 'members', cleanId, 'private', 'pii'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      memberId: cleanId,
      phone: data.phone ? String(data.phone) : undefined,
      email: data.email ? String(data.email) : undefined,
      cccd: data.cccd ? String(data.cccd) : undefined,
      detailedAddress: data.detailedAddress ? String(data.detailedAddress) : undefined,
      internalNotes: data.internalNotes ? String(data.internalNotes) : undefined,
      updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
    };
  } catch {
    // Non-admin or no private record returns null cleanly
    return null;
  }
}

export async function saveMemberPrivatePii(
  pii: MemberPrivatePii,
  uid: string,
  options?: { isOwnerSelfEdit?: boolean }
): Promise<void> {
  const cleanId = sanitizeId(pii.memberId);
  if (!cleanId) return;
  const path = `members/${cleanId}/private/pii`;
  try {
    const ref = doc(db, 'members', cleanId, 'private', 'pii');
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      const createPayload: Record<string, unknown> = {
        memberId: cleanId,
        phone: clampString(pii.phone, LIMITS.phoneMax),
        email: clampString(pii.email, LIMITS.emailMax),
        cccd: clampString(pii.cccd, LIMITS.cccdMax),
        detailedAddress: clampString(pii.detailedAddress, LIMITS.addressMax),
        internalNotes: options?.isOwnerSelfEdit
          ? ''
          : clampString(pii.internalNotes, LIMITS.internalNotesMax),
        updatedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, createPayload);
    } else {
      // Strictly omit immutable `memberId` on update, and omit `internalNotes` for owner self-edit per firestore.rules
      const updatePayload: Record<string, unknown> = {
        phone: clampString(pii.phone, LIMITS.phoneMax),
        email: clampString(pii.email, LIMITS.emailMax),
        cccd: clampString(pii.cccd, LIMITS.cccdMax),
        detailedAddress: clampString(pii.detailedAddress, LIMITS.addressMax),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      };
      if (!options?.isOwnerSelfEdit) {
        updatePayload.internalNotes = clampString(pii.internalNotes, LIMITS.internalNotesMax);
      }
      await updateDoc(ref, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function batchSavePrivatePiiToFirestore(
  piiList: MemberPrivatePii[],
  uid: string
): Promise<number> {
  if (piiList.length === 0) return 0;
  const deduped = new Map<string, MemberPrivatePii>();
  for (const p of piiList) {
    const cleanId = sanitizeId(p.memberId);
    if (cleanId) deduped.set(cleanId, { ...p, memberId: cleanId });
  }
  const entries = [...deduped.values()];
  let written = 0;
  for (let i = 0; i < entries.length; i += 15) {
    const chunk = entries.slice(i, i + 15);
    await Promise.all(chunk.map((item) => saveMemberPrivatePii(item, uid)));
    written += chunk.length;
  }
  return written;
}

export async function fetchPublicMarriages(): Promise<Marriage[]> {
  const path = 'marriages';
  try {
    const docs = await fetchPagedPublicDocs(path, 400, 4000);
    return docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        husbandId: String(data.husbandId ?? ''),
        wifeId: String(data.wifeId ?? ''),
        status: data.status ?? 'married',
        marriageYear: typeof data.marriageYear === 'number' && data.marriageYear > 0 ? data.marriageYear : undefined,
        divorceYear: typeof data.divorceYear === 'number' && data.divorceYear > 0 ? data.divorceYear : undefined,
        order: Number(data.order ?? 1),
        note: data.note ? String(data.note) : undefined,
        visibility: (data.visibility === 'private' ? 'private' : 'public') as 'public' | 'private',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicTags(): Promise<ClanTag[]> {
  const path = 'tags';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('visibility', '==', 'public'), limit(100))
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          name: String(data.name ?? ''),
          category: data.category ?? 'KHAC',
          color: String(data.color ?? '#065f46'),
          inheritance: data.inheritance ?? 'khong',
          autoAssign: Boolean(data.autoAssign),
          description: data.description ? String(data.description) : undefined,
          order: Number(data.order ?? 1),
          visibility: (data.visibility === 'private' ? 'private' : 'public') as 'public' | 'private',
        };
      })
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicTagAssignments(): Promise<TagAssignment[]> {
  const path = 'tagAssignments';
  try {
    const docs = await fetchPagedPublicDocs(path, 400, 4000);
    return docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        memberId: String(data.memberId ?? ''),
        tagId: String(data.tagId ?? ''),
        exclude: Boolean(data.exclude),
        visibility: (data.visibility === 'private' ? 'private' : 'public') as 'public' | 'private',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicAlbums(options?: {
  includeMembers?: boolean;
  includeAll?: boolean;
  ownMemberId?: string;
}): Promise<Album[]> {
  const path = 'albums';
  try {
    const byId = new Map<string, Album>();
    const mapAlbum = (d: QueryDocumentSnapshot<DocumentData>): Album => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        memberId: data.memberId ? String(data.memberId) : undefined,
        title: String(data.title ?? ''),
        description: data.description ? String(data.description) : undefined,
        coverMediaId: data.coverMediaId ? String(data.coverMediaId) : undefined,
        visibility: parseMediaVis(data.visibility),
      };
    };
    const q = options?.includeAll
      ? query(collection(db, path), limit(200))
      : options?.includeMembers
        ? query(collection(db, path), where('visibility', 'in', ['public', 'members']), limit(200))
        : query(collection(db, path), where('visibility', '==', 'public'), limit(200));
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      const alb = mapAlbum(d);
      byId.set(alb.id, alb);
    }
    if (!options?.includeAll && options?.includeMembers && options.ownMemberId) {
      try {
        const ownSnap = await getDocs(
          query(
            collection(db, path),
            where('memberId', '==', sanitizeId(options.ownMemberId)),
            limit(100)
          )
        );
        for (const d of ownSnap.docs) {
          const alb = mapAlbum(d);
          byId.set(alb.id, alb);
        }
      } catch {
        // Optional own private album query fallback
      }
    }
    return [...byId.values()];
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function mapMediaDoc(d: QueryDocumentSnapshot<DocumentData>): MediaItem {
  const data = d.data();
  return {
    id: String(data.id ?? d.id),
    memberId: data.memberId ? String(data.memberId) : undefined,
    albumId: data.albumId ? String(data.albumId) : undefined,
    url: String(data.url ?? ''),
    thumbUrl: data.thumbUrl ? String(data.thumbUrl) : undefined,
    title: String(data.title ?? ''),
    caption: data.caption ? String(data.caption) : undefined,
    photoType: data.photoType ? String(data.photoType) : undefined,
    mediaType: (
      data.mediaType === 'video'
        ? 'video'
        : data.mediaType === 'document'
          ? 'document'
          : 'image'
    ) as MediaType,
    docCategory: data.docCategory ? (String(data.docCategory) as DocumentCategory) : undefined,
    fileFormat: data.fileFormat ? String(data.fileFormat) : undefined,
    source: data.source || 'url',
    duration: data.duration ? String(data.duration) : undefined,
    yearTaken: typeof data.yearTaken === 'number' && data.yearTaken > 0 ? data.yearTaken : undefined,
    order: Number(data.order ?? 1),
    taggedMemberIds: Array.isArray(data.taggedMemberIds)
      ? data.taggedMemberIds.map(String)
      : [],
    faceTagsJson: data.faceTagsJson ? String(data.faceTagsJson) : undefined,
    isDeleted: Boolean(data.isDeleted),
    deletedAt: data.deletedAt ? String(data.deletedAt) : undefined,
    deletedBy: data.deletedBy ? String(data.deletedBy) : undefined,
    visibility: parseMediaVis(data.visibility),
  };
}

export async function fetchPublicMedia(options?: {
  includeMembers?: boolean;
  includeAll?: boolean;
  ownMemberId?: string;
}): Promise<MediaItem[]> {
  const path = 'media';
  try {
    const byId = new Map<string, MediaItem>();
    if (options?.includeAll) {
      const snap = await getDocs(query(collection(db, path), limit(800)));
      for (const d of snap.docs) {
        const item = mapMediaDoc(d);
        byId.set(item.id, item);
      }
    } else if (options?.includeMembers) {
      const snap = await getDocs(
        query(collection(db, path), where('visibility', 'in', ['public', 'members']), limit(800))
      );
      for (const d of snap.docs) {
        const item = mapMediaDoc(d);
        byId.set(item.id, item);
      }
      if (options.ownMemberId) {
        try {
          const ownSnap = await getDocs(
            query(
              collection(db, path),
              where('memberId', '==', sanitizeId(options.ownMemberId)),
              limit(200)
            )
          );
          for (const d of ownSnap.docs) {
            const item = mapMediaDoc(d);
            byId.set(item.id, item);
          }
        } catch {
          // Own media query optional fallback
        }
      }
    } else {
      const docs = await fetchPagedPublicDocs(path, 400, 4000);
      for (const d of docs) {
        const item = mapMediaDoc(d);
        byId.set(item.id, item);
      }
    }
    return [...byId.values()].sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicEvents(): Promise<ClanEvent[]> {
  const path = 'events';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        title: String(data.title ?? ''),
        category: data.category ?? 'EVENT',
        calendarType: data.calendarType === 'solar' ? 'solar' : 'lunar',
        lunarDate: data.lunarDate ? String(data.lunarDate) : undefined,
        solarDate: data.solarDate ? String(data.solarDate) : undefined,
        isLunarLeap: Boolean(data.isLunarLeap),
        repeat: data.repeat === 'MotLan' ? 'MotLan' : 'HangNam',
        remindDaysBefore:
          typeof data.remindDaysBefore === 'number' ? data.remindDaysBefore : 7,
        month: Number(data.month ?? 1),
        day: Number(data.day ?? 1),
        location: data.location ? String(data.location) : undefined,
        description: data.description ? String(data.description) : undefined,
        relatedMemberId: data.relatedMemberId ? String(data.relatedMemberId) : undefined,
        visibility: (data.visibility === 'private' ? 'private' : 'public') as 'public' | 'private',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicChronicles(): Promise<ChronicleChapter[]> {
  const path = 'chronicles';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          section: data.section ? String(data.section) : undefined,
          order: Number(data.order ?? 1),
          title: String(data.title ?? ''),
          period: data.period ? String(data.period) : undefined,
          summary: data.summary ? String(data.summary) : undefined,
          content: String(data.content ?? ''),
          updatedLabel: data.updatedLabel ? String(data.updatedLabel) : undefined,
          visibility: (data.visibility === 'private' ? 'private' : 'public') as 'public' | 'private',
        };
      })
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function buildMemberPayload(member: Member, uid: string, isNew: boolean) {
  const id = sanitizeId(member.id);
  const cleanName = clampString(member.fullName, LIMITS.fullNameMax);
  const safeName = cleanName.length >= 2 ? cleanName : `${cleanName || 'TV'} ${id}`.slice(0, LIMITS.fullNameMax);
  const safeBranch = clampString(member.branch, LIMITS.branchMax) || 'Đinh Xuân';
  const payload: Record<string, unknown> = {
    ...(isNew ? { id } : {}),
    fullName: safeName,
    otherName: clampString(member.otherName, LIMITS.otherNameMax),
    gender: member.gender === 'female' ? 'female' : 'male',
    generation: clampInt(member.generation, 1, 30, 1),
    generationOverride: clampInt(member.generationOverride, 0, 30, 0),
    surnameOverride: clampString(member.surnameOverride, LIMITS.surnameMax),
    branch: safeBranch,
    birthOrder: clampInt(member.birthOrder, 0, 50, 0),
    birthDate: clampString(member.birthDate, LIMITS.dateStrMax),
    birthYear: clampInt(member.birthYear, 0, 2100, 0),
    deathDateSolar: !member.isLiving ? clampString(member.deathDateSolar, LIMITS.dateStrMax) : '',
    deathYear: !member.isLiving ? clampInt(member.deathYear, 0, 2100, 0) : 0,
    lunarMemorialDate: clampString(member.lunarMemorialDate, LIMITS.lunarDateMax),
    isLunarLeapDeath: Boolean(member.isLunarLeapDeath),
    isClanMemorial: Boolean(member.isClanMemorial),
    isLiving: Boolean(member.isLiving),
    fatherId: clampString(member.fatherId, LIMITS.idMax),
    motherId: clampString(member.motherId, LIMITS.idMax),
    fatherRelation: member.fatherRelation ?? 'ruot',
    motherRelation: member.motherRelation ?? 'ruot',
    spouseIds: (member.spouseIds ?? [])
      .map((s) => sanitizeId(s))
      .filter(Boolean)
      .slice(0, LIMITS.maxSpouses),
    hometown: clampString(member.hometown, LIMITS.placeMax),
    birthPlace: clampString(member.birthPlace, LIMITS.placeMax),
    province: clampString(member.province, LIMITS.provinceMax),
    burialPlace: clampString(member.burialPlace, LIMITS.burialPlaceMax),
    occupation: clampString(member.occupation, LIMITS.occupationMax),
    careerHistory: clampString(member.careerHistory, LIMITS.careerHistoryMax),
    biography: clampString(member.biography, LIMITS.biographyMax),
    photoUrl: sanitizeFirestoreMediaUrl(member.photoUrl, 'image'),
    familyCoverUrl: sanitizeFirestoreMediaUrl(member.familyCoverUrl, 'image'),
    isDeleted: Boolean(member.isDeleted),
    deletedAt: clampString(member.deletedAt, 40),
    deletedBy: clampString(member.deletedBy, 128),
    version: clampInt(member.version, 1, 10000, 1),
    visibility: member.visibility === 'private' ? 'private' : 'public',
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
  if (isNew) {
    payload.createdAt = serverTimestamp();
  }
  return { id, payload };
}

export async function saveMemberToFirestore(
  member: Member,
  uid: string,
  pii?: MemberPrivatePii,
  options?: {
    expectedVersion?: number;
    forceOverwrite?: boolean;
    restrictToVerifiedClanFields?: boolean;
    isOwnerSelfEdit?: boolean;
  }
): Promise<number> {
  const id = sanitizeId(member.id);
  const path = `members/${id}`;
  try {
    const ref = doc(db, 'members', id);
    const writtenVersion = await runTransaction(db, async (tx) => {
      const existing = await tx.get(ref);
      if (existing.exists()) {
        const remoteVersion = Number(existing.data()?.version ?? 1);
        if (!options?.forceOverwrite && typeof options?.expectedVersion === 'number') {
          const conflict = detectVersionConflict(options.expectedVersion, remoteVersion);
          if (conflict.conflict) {
            throw new VersionConflictError(id, conflict.expected, conflict.actual);
          }
        }
        const nextVersion = Math.min(
          10000,
          Math.max(remoteVersion + 1, Math.round(member.version ?? remoteVersion + 1))
        );
        const { payload } = buildMemberPayload({ ...member, version: nextVersion }, uid, false);
        if (options?.restrictToVerifiedClanFields) {
          delete payload.generationOverride;
          delete payload.surnameOverride;
          delete payload.isDeleted;
          delete payload.deletedAt;
          delete payload.deletedBy;
          delete payload.visibility;
        }
        tx.update(ref, payload);
        return nextVersion;
      } else {
        const initialVersion = Math.min(10000, Math.max(1, Math.round(member.version ?? 1)));
        const { payload } = buildMemberPayload({ ...member, version: initialVersion }, uid, true);
        tx.set(ref, payload);
        return initialVersion;
      }
    });
    if (pii) {
      await saveMemberPrivatePii(
        { ...pii, memberId: id },
        uid,
        options?.isOwnerSelfEdit ? { isOwnerSelfEdit: true } : undefined
      );
    }
    return writtenVersion;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Verified self-service profile update: writes strictly the non-structural personal fields
 * permitted by Firestore Rules for the member's own profile + their isolated private PII.
 */
export async function saveOwnProfileToFirestore(
  member: Member,
  uid: string,
  pii?: MemberPrivatePii,
  options?: { expectedVersion?: number; forceOverwrite?: boolean }
): Promise<number> {
  const id = sanitizeId(member.id);
  const path = `members/${id}`;
  try {
    const ref = doc(db, 'members', id);
    const writtenVersion = await runTransaction(db, async (tx) => {
      const existing = await tx.get(ref);
      const remoteVersion = existing.exists() ? Number(existing.data()?.version ?? 1) : 1;
      if (!options?.forceOverwrite && typeof options?.expectedVersion === 'number') {
        const conflict = detectVersionConflict(options.expectedVersion, remoteVersion);
        if (conflict.conflict) {
          throw new VersionConflictError(id, conflict.expected, conflict.actual);
        }
      }
      const nextVersion = Math.min(
        10000,
        Math.max(remoteVersion + 1, Math.round(member.version ?? remoteVersion + 1))
      );
      tx.update(ref, {
        otherName: clampString(member.otherName, LIMITS.otherNameMax),
        birthDate: clampString(member.birthDate, LIMITS.dateStrMax),
        birthPlace: clampString(member.birthPlace, LIMITS.placeMax),
        hometown: clampString(member.hometown, LIMITS.placeMax),
        province: clampString(member.province, LIMITS.provinceMax),
        occupation: clampString(member.occupation, LIMITS.occupationMax),
        careerHistory: clampString(member.careerHistory, LIMITS.careerHistoryMax),
        biography: clampString(member.biography, LIMITS.biographyMax),
        photoUrl: sanitizeFirestoreMediaUrl(member.photoUrl, 'image'),
        familyCoverUrl: sanitizeFirestoreMediaUrl(member.familyCoverUrl, 'image'),
        version: nextVersion,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
      return nextVersion;
    });
    if (pii) {
      await saveMemberPrivatePii({ ...pii, memberId: id }, uid, { isOwnerSelfEdit: true });
    }
    return writtenVersion;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMemberPrivatePiiFromFirestore(memberId: string): Promise<void> {
  const cleanId = sanitizeId(memberId);
  try {
    await deleteDoc(doc(db, 'members', cleanId, 'private', 'pii'));
  } catch {
    // Ignore if no private PII doc exists for this member
  }
}

export async function deleteMemberFromFirestore(memberId: string): Promise<void> {
  const cleanId = sanitizeId(memberId);
  const path = `members/${cleanId}`;
  try {
    await deleteMemberPrivatePiiFromFirestore(cleanId);
    await deleteDoc(doc(db, 'members', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteDocsByIdsFromFirestore(
  collectionName: string,
  ids: string[]
): Promise<number> {
  if (ids.length === 0) return 0;
  let deleted = 0;
  try {
    for (let i = 0; i < ids.length; i += 180) {
      const chunk = ids.slice(i, i + 180);
      const batch = writeBatch(db);
      for (const rawId of chunk) {
        const cleanId = sanitizeId(rawId);
        batch.delete(doc(db, collectionName, cleanId));
        deleted++;
      }
      await batch.commit();
    }
    return deleted;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, collectionName);
  }
}

export async function pruneStaleDocsFromFirestore(
  collectionName: string,
  keepIds: Set<string>
): Promise<number> {
  const existingIds = await fetchAllDocIdsPaged(collectionName);
  const staleIds = [...existingIds].filter((id) => !keepIds.has(id));
  if (staleIds.length === 0) return 0;
  if (collectionName === 'members') {
    for (const staleMemberId of staleIds) {
      await deleteMemberPrivatePiiFromFirestore(staleMemberId);
    }
  }
  return deleteDocsByIdsFromFirestore(collectionName, staleIds);
}

async function upsertCollectionBatch<T extends { id: string }>(
  collectionName: string,
  items: T[],
  buildPayload: (item: T, isNew: boolean) => Record<string, unknown>
): Promise<number> {
  if (items.length === 0) return 0;

  // Deduplicate by sanitized document ID so the same writeBatch never issues both set() and update() on one doc
  const dedupedById = new Map<string, T>();
  for (const item of items) {
    const cleanId = sanitizeId(item.id);
    if (!cleanId) continue;
    dedupedById.set(cleanId, item);
  }
  const uniqueEntries = [...dedupedById.entries()];
  if (uniqueEntries.length === 0) return 0;

  const existingIds = await fetchAllDocIdsPaged(collectionName);
  let written = 0;

  for (let i = 0; i < uniqueEntries.length; i += 180) {
    const chunk = uniqueEntries.slice(i, i + 180);
    const batch = writeBatch(db);
    for (const [cleanId, item] of chunk) {
      const exists = existingIds.has(cleanId);
      const ref = doc(db, collectionName, cleanId);
      const payload = buildPayload(item, !exists);
      if (exists) {
        batch.update(ref, payload);
      } else {
        batch.set(ref, payload);
        existingIds.add(cleanId);
      }
      written++;
    }
    await batch.commit();
  }
  return written;
}

export async function batchImportMembersToFirestore(
  members: Member[],
  uid: string
): Promise<number> {
  const path = 'members';
  try {
    return await upsertCollectionBatch('members', members, (m, isNew) => {
      return buildMemberPayload(m, uid, isNew).payload;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAlbumToFirestore(album: Album, uid: string): Promise<void> {
  const id = sanitizeId(album.id);
  const path = `albums/${id}`;
  try {
    const ref = doc(db, 'albums', id);
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      ...(existing.exists() ? {} : { id }),
      memberId: clampString(album.memberId, LIMITS.idMax),
      title: clampString(album.title, LIMITS.albumTitleMax),
      description: clampString(album.description, LIMITS.albumDescMax),
      coverMediaId: clampString(album.coverMediaId, LIMITS.idMax),
      visibility: album.visibility ?? 'public',
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMediaItemToFirestore(item: MediaItem, uid: string): Promise<void> {
  const id = sanitizeId(item.id);
  const path = `media/${id}`;
  try {
    const ref = doc(db, 'media', id);
    const existing = await getDoc(ref);
    const mType =
      item.mediaType === 'video' ? 'video' : item.mediaType === 'document' ? 'document' : 'image';
    const cleanUrl = sanitizeFirestoreMediaUrl(item.url, mType);
    if (!cleanUrl) {
      throw new Error(
        'Đường dẫn hoặc dữ liệu ảnh không hợp lệ (hoặc ảnh nén nội bộ vượt giới hạn 215 KB của Firestore).'
      );
    }
    const cleanThumb = sanitizeFirestoreMediaUrl(item.thumbUrl, 'image');
    const payload: Record<string, unknown> = {
      ...(existing.exists() ? {} : { id }),
      memberId: clampString(item.memberId, LIMITS.idMax),
      albumId: clampString(item.albumId, LIMITS.idMax),
      url: cleanUrl,
      thumbUrl: cleanThumb || (mType === 'image' && cleanUrl.length <= 500 ? cleanUrl : ''),
      title: clampString(item.title, LIMITS.mediaTitleMax) || `Tư liệu ${id}`,
      caption: clampString(item.caption, LIMITS.mediaCaptionMax),
      photoType: clampString(item.photoType, 40),
      mediaType: mType,
      docCategory: clampString(item.docCategory, 60),
      fileFormat: clampString(item.fileFormat, 24),
      source: sanitizeMediaSource(item.source),
      duration: clampString(item.duration, 32),
      yearTaken: typeof item.yearTaken === 'number' ? item.yearTaken : 0,
      order: Math.max(0, Math.round(item.order ?? 1)),
      taggedMemberIds: (item.taggedMemberIds ?? []).map(sanitizeId).slice(0, 40),
      faceTagsJson: clampString(item.faceTagsJson, LIMITS.mediaFaceTagsMax),
      isDeleted: Boolean(item.isDeleted),
      deletedAt: clampString(item.deletedAt, 40),
      deletedBy: clampString(item.deletedBy, 128),
      visibility: parseMediaVis(item.visibility),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMarriageToFirestore(marriage: Marriage, uid: string): Promise<void> {
  const id = sanitizeId(marriage.id);
  const path = `marriages/${id}`;
  try {
    const ref = doc(db, 'marriages', id);
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      id,
      husbandId: sanitizeId(marriage.husbandId),
      wifeId: sanitizeId(marriage.wifeId),
      status: marriage.status,
      marriageYear: sanitizePlausibleMarriageYear(marriage.marriageYear),
      divorceYear: sanitizePlausibleMarriageYear(marriage.divorceYear),
      order: Math.max(1, Math.round(marriage.order ?? 1)),
      note: clampString(marriage.note, 400),
      visibility: marriage.visibility ?? 'public',
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveTagAssignmentToFirestore(
  assignment: TagAssignment,
  uid: string
): Promise<void> {
  const id = sanitizeId(assignment.id);
  const path = `tagAssignments/${id}`;
  try {
    const ref = doc(db, 'tagAssignments', id);
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      id,
      memberId: sanitizeId(assignment.memberId),
      tagId: sanitizeId(assignment.tagId),
      exclude: Boolean(assignment.exclude),
      visibility: assignment.visibility ?? 'public',
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function batchImportFullBundleToFirestore(
  bundle: FullMigrationReport,
  uid: string,
  options?: { mode?: 'merge' | 'replace' }
): Promise<{ totalWritten: number }> {
  let totalWritten = 0;

  totalWritten += await runImportTableStage('ThanhVien', () =>
    batchImportMembersToFirestore(bundle.members, uid)
  );

  totalWritten += await runImportTableStage('PII', () =>
    batchSavePrivatePiiToFirestore(bundle.privatePii, uid)
  );

  const validMarriages = bundle.marriages.filter((mr) => {
    const h = sanitizeId(mr.husbandId);
    const w = sanitizeId(mr.wifeId);
    return Boolean(h && w && h !== w);
  });

  totalWritten += await runImportTableStage('HonNhan', () =>
    upsertCollectionBatch('marriages', validMarriages, (mr, isNew) => {
      const p: Record<string, unknown> = {
        ...(isNew ? { id: sanitizeId(mr.id) } : {}),
        husbandId: sanitizeId(mr.husbandId),
        wifeId: sanitizeId(mr.wifeId),
        status: sanitizeMarriageStatus(mr.status),
        marriageYear: sanitizePlausibleMarriageYear(mr.marriageYear),
        divorceYear: sanitizePlausibleMarriageYear(mr.divorceYear),
        order: clampInt(mr.order, 1, 20, 1),
        note: clampString(mr.note, 400),
        visibility: mr.visibility === 'private' ? 'private' : 'public',
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      };
      if (isNew) p.createdAt = serverTimestamp();
      return p;
    })
  );

  totalWritten += await runImportTableStage('The', () =>
    upsertCollectionBatch(
      'tags',
      bundle.tags.filter((t) => clampString(t.name, LIMITS.tagNameMax).length >= 1),
      (t, isNew) => {
        const p: Record<string, unknown> = {
          ...(isNew ? { id: sanitizeId(t.id) } : {}),
          name: clampString(t.name, LIMITS.tagNameMax),
          category: t.category,
          color: clampString(t.color, LIMITS.tagColorMax) || '#065f46',
          inheritance: t.inheritance,
          autoAssign: Boolean(t.autoAssign),
          description: clampString(t.description, LIMITS.tagDescMax),
          order: clampInt(t.order, 0, 200, 1),
          visibility: t.visibility === 'private' ? 'private' : 'public',
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        };
        if (isNew) p.createdAt = serverTimestamp();
        return p;
      }
    )
  );

  totalWritten += await runImportTableStage('GanThe', () =>
    upsertCollectionBatch(
      'tagAssignments',
      bundle.tagAssignments.filter((a) => sanitizeId(a.memberId) && sanitizeId(a.tagId)),
      (a, isNew) => {
        const p: Record<string, unknown> = {
          ...(isNew ? { id: sanitizeId(a.id) } : {}),
          memberId: sanitizeId(a.memberId),
          tagId: sanitizeId(a.tagId),
          exclude: Boolean(a.exclude),
          visibility: a.visibility === 'private' ? 'private' : 'public',
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        };
        if (isNew) p.createdAt = serverTimestamp();
        return p;
      }
    )
  );

  totalWritten += await runImportTableStage('Album', () =>
    upsertCollectionBatch(
      'albums',
      bundle.albums.filter((a) => clampString(a.title, LIMITS.albumTitleMax).length >= 1),
      (a, isNew) => {
        const p: Record<string, unknown> = {
          ...(isNew ? { id: sanitizeId(a.id) } : {}),
          memberId: clampString(a.memberId, LIMITS.idMax),
          title: clampString(a.title, LIMITS.albumTitleMax),
          description: clampString(a.description, LIMITS.albumDescMax),
          coverMediaId: clampString(a.coverMediaId, LIMITS.idMax),
          visibility: parseMediaVis(a.visibility),
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        };
        if (isNew) p.createdAt = serverTimestamp();
        return p;
      }
    )
  );

  const safeMediaItems = bundle.media
    .map((m) => {
      const mType = m.mediaType === 'video' ? 'video' : m.mediaType === 'document' ? 'document' : 'image';
      const cleanUrl = sanitizeFirestoreMediaUrl(m.url, mType);
      return cleanUrl ? { ...m, mediaType: mType as MediaType, url: cleanUrl } : null;
    })
    .filter((m): m is MediaItem => m !== null);

  totalWritten += await runImportTableStage('KhoAnh', () =>
    upsertCollectionBatch('media', safeMediaItems, (m, isNew) => {
      const safeTitle = clampString(m.title, LIMITS.mediaTitleMax) || `Tư liệu ${sanitizeId(m.id)}`;
      const p: Record<string, unknown> = {
        ...(isNew ? { id: sanitizeId(m.id) } : {}),
        memberId: clampString(m.memberId, LIMITS.idMax),
        albumId: clampString(m.albumId, LIMITS.idMax),
        url: m.url,
        thumbUrl: sanitizeFirestoreMediaUrl(m.thumbUrl, 'image'),
        title: safeTitle,
        caption: clampString(m.caption, LIMITS.mediaCaptionMax),
        photoType: clampString(m.photoType, 40),
        mediaType: m.mediaType ?? 'image',
        docCategory: clampString(m.docCategory, 60),
        fileFormat: clampString(m.fileFormat, 24),
        source: sanitizeMediaSource(m.source),
        duration: clampString(m.duration, 32),
        yearTaken: clampInt(m.yearTaken, 0, 2100, 0),
        order: clampInt(m.order, 0, 5000, 1),
        taggedMemberIds: (m.taggedMemberIds ?? []).map(sanitizeId).filter(Boolean).slice(0, 40),
        faceTagsJson: clampString(m.faceTagsJson, LIMITS.mediaFaceTagsMax),
        isDeleted: Boolean(m.isDeleted),
        deletedAt: clampString(m.deletedAt, 40),
        deletedBy: clampString(m.deletedBy, 128),
        visibility: parseMediaVis(m.visibility),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      };
      if (isNew) p.createdAt = serverTimestamp();
      return p;
    })
  );

  totalWritten += await runImportTableStage('SuKien', () =>
    upsertCollectionBatch(
      'events',
      bundle.events.filter((ev) => clampString(ev.title, LIMITS.eventTitleMax).length >= 2),
      (ev, isNew) => {
        const p: Record<string, unknown> = {
          ...(isNew ? { id: sanitizeId(ev.id) } : {}),
          title: clampString(ev.title, LIMITS.eventTitleMax),
          category: ev.category,
          calendarType: ev.calendarType === 'solar' ? 'solar' : 'lunar',
          lunarDate: clampString(ev.lunarDate, LIMITS.lunarDateMax),
          solarDate: clampString(ev.solarDate, LIMITS.lunarDateMax),
          isLunarLeap: Boolean(ev.isLunarLeap),
          repeat: ev.repeat === 'MotLan' ? 'MotLan' : 'HangNam',
          remindDaysBefore: clampInt(ev.remindDaysBefore, 0, 90, 7),
          month: clampInt(ev.month, 1, 12, 1),
          day: clampInt(ev.day, 1, 31, 1),
          location: clampString(ev.location, 160),
          description: clampString(ev.description, LIMITS.eventDescMax),
          relatedMemberId: clampString(ev.relatedMemberId, LIMITS.idMax),
          visibility: ev.visibility === 'private' ? 'private' : 'public',
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        };
        if (isNew) p.createdAt = serverTimestamp();
        return p;
      }
    )
  );

  totalWritten += await runImportTableStage('LichSu', () =>
    upsertCollectionBatch(
      'chronicles',
      bundle.chronicles.filter(
        (ch) =>
          clampString(ch.title, 160).length >= 2 &&
          clampString(ch.content, 6000).length >= 10
      ),
      (ch, isNew) => {
        const p: Record<string, unknown> = {
          ...(isNew ? { id: sanitizeId(ch.id) } : {}),
          section: clampString(ch.section ?? 'LICH_SU', 60),
          order: clampInt(ch.order, 1, 200, 1),
          title: clampString(ch.title, 160),
          period: clampString(ch.period, 80),
          summary: clampString(ch.summary, 400),
          content: clampString(ch.content, 6000),
          updatedLabel: clampString(ch.updatedLabel, 120),
          visibility: ch.visibility === 'private' ? 'private' : 'public',
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        };
        if (isNew) p.createdAt = serverTimestamp();
        return p;
      }
    )
  );

  await runImportTableStage('CauHinh', async () => {
    const dedupedSettings = new Map<string, ClanSetting>();
    for (const s of bundle.settings as ClanSetting[]) {
      const key = sanitizeId(s.key);
      if (key) dedupedSettings.set(key, s);
    }
    for (const [key, s] of dedupedSettings.entries()) {
      const ref = doc(db, 'settings', key);
      const existing = await getDoc(ref);
      const payload: Record<string, unknown> = {
        ...(existing.exists() ? {} : { key }),
        value: clampString(s.value, 4000),
        visibility: s.visibility === 'private' ? 'private' : 'public',
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      };
      if (!existing.exists()) {
        payload.createdAt = serverTimestamp();
        await setDoc(ref, payload);
      } else {
        await updateDoc(ref, payload);
      }
      totalWritten++;
    }
  });

  if (bundle.roleBindings && bundle.roleBindings.length > 0) {
    const validBindings = bundle.roleBindings.filter(
      (rb) => normalizeEmail(rb.email).length >= 3
    );
    if (validBindings.length > 0) {
      await runImportTableStage('PhanQuyen', async () => {
        for (const rb of validBindings) {
          await saveRoleBindingToFirestore(rb, uid);
          totalWritten++;
        }
      });
    }
  }

  // HIGH-06: In replace mode, prune stale Firestore documents not present in the imported bundle
  if (options?.mode === 'replace') {
    await runImportTableStage('DonDep/ThanhVien', () =>
      pruneStaleDocsFromFirestore('members', new Set(bundle.members.map((m) => sanitizeId(m.id))))
    );
    await runImportTableStage('DonDep/HonNhan', () =>
      pruneStaleDocsFromFirestore('marriages', new Set(bundle.marriages.map((m) => sanitizeId(m.id))))
    );
    await runImportTableStage('DonDep/The', () =>
      pruneStaleDocsFromFirestore('tags', new Set(bundle.tags.map((t) => sanitizeId(t.id))))
    );
    await runImportTableStage('DonDep/GanThe', () =>
      pruneStaleDocsFromFirestore(
        'tagAssignments',
        new Set(bundle.tagAssignments.map((a) => sanitizeId(a.id)))
      )
    );
    await runImportTableStage('DonDep/Album', () =>
      pruneStaleDocsFromFirestore('albums', new Set(bundle.albums.map((a) => sanitizeId(a.id))))
    );
    await runImportTableStage('DonDep/KhoAnh', () =>
      pruneStaleDocsFromFirestore('media', new Set(safeMediaItems.map((m) => sanitizeId(m.id))))
    );
    await runImportTableStage('DonDep/SuKien', () =>
      pruneStaleDocsFromFirestore('events', new Set(bundle.events.map((e) => sanitizeId(e.id))))
    );
    await runImportTableStage('DonDep/LichSu', () =>
      pruneStaleDocsFromFirestore(
        'chronicles',
        new Set(bundle.chronicles.map((c) => sanitizeId(c.id)))
      )
    );
  }

  return { totalWritten };
}

export async function saveEventToFirestore(event: ClanEvent, uid: string): Promise<void> {
  const id = sanitizeId(event.id);
  const path = `events/${id}`;
  try {
    const ref = doc(db, 'events', id);
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      id,
      title: clampString(event.title, LIMITS.eventTitleMax),
      category: event.category,
      calendarType: event.calendarType ?? 'lunar',
      lunarDate: clampString(event.lunarDate, LIMITS.lunarDateMax),
      solarDate: clampString(event.solarDate, LIMITS.lunarDateMax),
      isLunarLeap: Boolean(event.isLunarLeap),
      repeat: event.repeat ?? 'HangNam',
      remindDaysBefore: typeof event.remindDaysBefore === 'number' ? event.remindDaysBefore : 7,
      month: Math.min(12, Math.max(1, Math.round(event.month))),
      day: Math.min(31, Math.max(1, Math.round(event.day))),
      location: clampString(event.location, 160),
      description: clampString(event.description, LIMITS.eventDescMax),
      relatedMemberId: clampString(event.relatedMemberId, LIMITS.idMax),
      visibility: event.visibility ?? 'public',
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteEventFromFirestore(eventId: string): Promise<void> {
  const id = sanitizeId(eventId);
  const path = `events/${id}`;
  try {
    await deleteDoc(doc(db, 'events', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitEditRequestToFirestore(
  req: Omit<EditRequest, 'status' | 'createdAt'>
): Promise<void> {
  const id = sanitizeId(req.id);
  const path = `editRequests/${id}`;
  try {
    await setDoc(doc(db, 'editRequests', id), {
      id,
      requesterId: req.requesterId,
      requesterName: clampString(req.requesterName, 120),
      memberId: sanitizeId(req.memberId),
      memberName: clampString(req.memberName, 120),
      note: clampString(req.note, LIMITS.noteMax),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchEditRequests(
  user: User,
  isAdmin: boolean
): Promise<EditRequest[]> {
  const path = 'editRequests';
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(50))
      : query(
          collection(db, path),
          where('requesterId', '==', user.uid),
          limit(50)
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        requesterId: String(data.requesterId ?? ''),
        requesterName: String(data.requesterName ?? ''),
        memberId: String(data.memberId ?? ''),
        memberName: String(data.memberName ?? ''),
        note: String(data.note ?? ''),
        status: (data.status as EditRequestStatus) ?? 'pending',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateEditRequestStatus(
  requestId: string,
  status: 'approved' | 'rejected'
): Promise<void> {
  const path = `editRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'editRequests', requestId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAlbumFromFirestore(albumId: string): Promise<void> {
  const id = sanitizeId(albumId);
  const path = `albums/${id}`;
  try {
    await deleteDoc(doc(db, 'albums', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteMediaItemFromFirestore(mediaId: string): Promise<void> {
  const id = sanitizeId(mediaId);
  const path = `media/${id}`;
  try {
    await deleteDoc(doc(db, 'media', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveChronicleToFirestore(
  chapter: ChronicleChapter,
  uid: string
): Promise<void> {
  const id = sanitizeId(chapter.id);
  const path = `chronicles/${id}`;
  try {
    const ref = doc(db, 'chronicles', id);
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      id,
      section: clampString(chapter.section ?? 'LICH_SU', 60),
      order: Math.min(200, Math.max(1, Math.round(chapter.order))),
      title: clampString(chapter.title, 160),
      period: clampString(chapter.period, 80),
      summary: clampString(chapter.summary, 400),
      content: clampString(chapter.content, 6000),
      updatedLabel: clampString(chapter.updatedLabel, 120),
      visibility: chapter.visibility ?? 'public',
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteChronicleFromFirestore(chapterId: string): Promise<void> {
  const id = sanitizeId(chapterId);
  const path = `chronicles/${id}`;
  try {
    await deleteDoc(doc(db, 'chronicles', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveTagToFirestore(tag: ClanTag, uid: string): Promise<void> {
  const id = sanitizeId(tag.id);
  const path = `tags/${id}`;
  try {
    const ref = doc(db, 'tags', id);
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      id,
      name: clampString(tag.name, LIMITS.tagNameMax),
      category: tag.category,
      color: clampString(tag.color, LIMITS.tagColorMax),
      inheritance: tag.inheritance,
      autoAssign: Boolean(tag.autoAssign),
      description: clampString(tag.description, LIMITS.tagDescMax),
      order: Math.max(0, Math.round(tag.order ?? 1)),
      visibility: tag.visibility ?? 'public',
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTagFromFirestore(tagId: string): Promise<void> {
  const id = sanitizeId(tagId);
  const path = `tags/${id}`;
  try {
    await deleteDoc(doc(db, 'tags', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteTagAssignmentFromFirestore(assignmentId: string): Promise<void> {
  const id = sanitizeId(assignmentId);
  const path = `tagAssignments/${id}`;
  try {
    await deleteDoc(doc(db, 'tagAssignments', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchPublicSettings(): Promise<ClanSetting[]> {
  const path = 'settings';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('visibility', '==', 'public'), limit(60))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        key: String(data.key ?? d.id),
        value: String(data.value ?? ''),
        visibility: (data.visibility === 'private' ? 'private' : 'public') as 'public' | 'private',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveClanSettingToFirestore(
  setting: ClanSetting,
  uid: string
): Promise<void> {
  const key = sanitizeId(setting.key);
  const path = `settings/${key}`;
  try {
    const ref = doc(db, 'settings', key);
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      key,
      value: clampString(setting.value, 4000),
      visibility: setting.visibility ?? 'public',
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMarriageFromFirestore(marriageId: string): Promise<void> {
  const id = sanitizeId(marriageId);
  const path = `marriages/${id}`;
  try {
    await deleteDoc(doc(db, 'marriages', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveAuditLogToFirestore(
  entry: AuditLogEntry,
  uid: string
): Promise<void> {
  const id = sanitizeId(entry.id);
  const path = `auditLogs/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      timestamp: clampString(entry.timestamp, 40),
      actorUid: uid,
      actorEmail: clampString(entry.actorEmail, 160),
      action: entry.action,
      table: entry.table,
      targetId: clampString(entry.targetId, 64),
      targetLabel: clampString(entry.targetLabel, 160),
      oldValueJson: clampString(entry.oldValueJson, 12000),
      newValueJson: clampString(entry.newValueJson, 12000),
      note: clampString(entry.note, 500),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'auditLogs', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAdminAuditLogs(): Promise<AuditLogEntry[]> {
  const path = 'auditLogs';
  try {
    let snap;
    try {
      snap = await getDocs(
        query(collection(db, path), orderBy('timestamp', 'desc'), limit(120))
      );
    } catch {
      snap = await getDocs(query(collection(db, path), limit(120)));
    }
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          timestamp: String(data.timestamp ?? ''),
          actorUid: String(data.actorUid ?? ''),
          actorEmail: String(data.actorEmail ?? ''),
          action: (data.action as AuditAction) ?? 'CHINH_SUA',
          table: (data.table as AuditTable) ?? 'ThanhVien',
          targetId: String(data.targetId ?? ''),
          targetLabel: data.targetLabel ? String(data.targetLabel) : undefined,
          oldValueJson: data.oldValueJson ? String(data.oldValueJson) : undefined,
          newValueJson: data.newValueJson ? String(data.newValueJson) : undefined,
          note: data.note ? String(data.note) : undefined,
        };
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserAccountProfile(
  uid: string
): Promise<{ linkedMemberId?: string; verifiedMemberId?: string; phone?: string }> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return {};
    const data = snap.data();
    return {
      linkedMemberId: data.linkedMemberId ? String(data.linkedMemberId) : undefined,
      verifiedMemberId: data.verifiedMemberId ? String(data.verifiedMemberId) : undefined,
      phone: data.phone ? String(data.phone) : undefined,
    };
  } catch {
    return {};
  }
}

export async function updateOwnUserPhone(user: User, phone: string): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      phone: clampString(phone, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserLinkedMemberId(uid: string): Promise<string | undefined> {
  const profile = await fetchUserAccountProfile(uid);
  return profile.linkedMemberId;
}

export async function saveUserLinkedMemberId(
  user: User,
  memberId: string
): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const existing = await getDoc(ref);
    const cleanMemberId = memberId ? sanitizeId(memberId) : '';
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: clampString(user.displayName || user.email || 'Thành viên', 120),
        email: clampString(user.email || '', 160),
        linkedMemberId: cleanMemberId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: clampString(user.displayName || user.email || 'Thành viên', 120),
        linkedMemberId: cleanMemberId,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchSyncManifestFromFirestore(): Promise<SyncManifest | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', SYNC_MANIFEST_SETTING_KEY));
    if (!snap.exists()) return null;
    const raw = snap.data()?.value;
    return parseSyncManifest(typeof raw === 'string' ? raw : null);
  } catch {
    return null;
  }
}

export async function bumpSyncManifestInFirestore(
  collections: SyncCollectionKey[],
  uid: string
): Promise<SyncManifest | null> {
  if (collections.length === 0) return null;
  try {
    const current = await fetchSyncManifestFromFirestore();
    const next = bumpManifestCollection(current, collections);
    await saveClanSettingToFirestore(
      {
        key: SYNC_MANIFEST_SETTING_KEY,
        value: JSON.stringify(next),
        visibility: 'public',
      },
      uid
    );
    return next;
  } catch {
    return null;
  }
}

export async function submitVerificationRequestToFirestore(
  user: User,
  member: Member,
  note: string
): Promise<VerificationRequest> {
  const id = sanitizeId(`VR-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const path = `verificationRequests/${id}`;
  const cleanNote = clampString(note.trim(), 600);
  try {
    await setDoc(doc(db, 'verificationRequests', id), {
      id,
      uid: user.uid,
      userEmail: clampString(user.email || '', 160),
      userDisplayName: clampString(user.displayName || user.email || 'Thành viên', 120),
      memberId: sanitizeId(member.id),
      memberName: clampString(member.fullName, 120),
      note: cleanNote,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      uid: user.uid,
      userEmail: user.email || undefined,
      userDisplayName: user.displayName || user.email || 'Thành viên',
      memberId: member.id,
      memberName: member.fullName,
      note: cleanNote,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchVerificationRequests(
  user: User,
  isAdmin: boolean
): Promise<VerificationRequest[]> {
  const path = 'verificationRequests';
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(120))
      : query(collection(db, path), where('uid', '==', user.uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const createdAt =
          data.createdAt && typeof data.createdAt.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : undefined;
        const updatedAt =
          data.updatedAt && typeof data.updatedAt.toDate === 'function'
            ? data.updatedAt.toDate().toISOString()
            : undefined;
        return {
          id: String(data.id ?? d.id),
          uid: String(data.uid ?? ''),
          userEmail: data.userEmail ? String(data.userEmail) : undefined,
          userDisplayName: String(data.userDisplayName ?? ''),
          memberId: String(data.memberId ?? ''),
          memberName: String(data.memberName ?? ''),
          note: String(data.note ?? ''),
          status: (data.status as VerificationStatus) ?? 'pending',
          reviewedBy: data.reviewedBy ? String(data.reviewedBy) : undefined,
          reviewNote: data.reviewNote ? String(data.reviewNote) : undefined,
          createdAt,
          updatedAt,
        };
      })
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function reviewVerificationRequestInFirestore(
  request: VerificationRequest,
  decision: 'approved' | 'rejected' | 'revoked',
  adminUser: User,
  reviewNote?: string
): Promise<void> {
  const reqId = sanitizeId(request.id);
  const path = `verificationRequests/${reqId}`;
  try {
    const reqRef = doc(db, 'verificationRequests', reqId);
    const userRef = doc(db, 'users', request.uid);
    const cleanReviewNote = clampString(reviewNote?.trim() || '', 400);

    await updateDoc(reqRef, {
      status: decision,
      reviewedBy: adminUser.uid,
      reviewNote: cleanReviewNote,
      updatedAt: serverTimestamp(),
    });

    if (decision === 'approved' || decision === 'revoked') {
      const targetUserSnap = await getDoc(userRef);
      if (targetUserSnap.exists()) {
        await updateDoc(userRef, {
          verifiedMemberId: decision === 'approved' ? sanitizeId(request.memberId) : '',
          updatedAt: serverTimestamp(),
        });
      }
    }

    const logId = sanitizeId(`NK-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    await saveAuditLogToFirestore(
      {
        id: logId,
        timestamp: new Date().toISOString(),
        actorUid: adminUser.uid,
        actorEmail: adminUser.email || adminUser.uid,
        action: 'XAC_THUC_THANH_VIEN',
        table: 'TaiKhoan',
        targetId: request.memberId,
        targetLabel: `${request.userDisplayName} ↔ ${request.memberName}`,
        note: `${decision === 'approved' ? 'Duyệt xác thực chính chủ' : decision === 'revoked' ? 'Thu hồi xác thực' : 'Từ chối yêu cầu'}${cleanReviewNote ? `: ${cleanReviewNote}` : ''}`,
      },
      adminUser.uid
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// Account Directory, Admin Registry & Legacy Role Bindings (PhanQuyen / TaiKhoan)
// ============================================================================

function toIsoTimestamp(raw: unknown): string | undefined {
  if (!raw) return undefined;
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'object' && raw !== null && 'toDate' in raw && typeof (raw as { toDate: () => Date }).toDate === 'function') {
    return (raw as { toDate: () => Date }).toDate().toISOString();
  }
  return undefined;
}

export async function fetchAllUserAccounts(): Promise<UserAccountRecord[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(400)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid ?? d.id),
        displayName: String(data.displayName ?? data.email ?? d.id),
        email: data.email ? normalizeEmail(String(data.email)) : undefined,
        phone: data.phone ? String(data.phone) : undefined,
        linkedMemberId: data.linkedMemberId ? String(data.linkedMemberId) : undefined,
        verifiedMemberId: data.verifiedMemberId ? String(data.verifiedMemberId) : undefined,
        createdAt: toIsoTimestamp(data.createdAt),
        updatedAt: toIsoTimestamp(data.updatedAt),
      };
    });
  } catch {
    return [];
  }
}

export async function fetchAllAdminRecords(): Promise<AdminRegistryRecord[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid ?? d.id),
        email: normalizeEmail(String(data.email ?? '')),
        grantedAt: toIsoTimestamp(data.grantedAt),
      };
    });
  } catch {
    return [];
  }
}

export async function fetchAllManagerRecords(): Promise<ManagerRegistryRecord[]> {
  const path = 'managers';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid ?? d.id),
        email: normalizeEmail(String(data.email ?? '')),
        grantedBy: data.grantedBy ? String(data.grantedBy) : undefined,
        grantedAt: toIsoTimestamp(data.grantedAt),
      };
    });
  } catch {
    return [];
  }
}

export async function grantManagerRoleToFirestore(
  uid: string,
  email: string,
  adminUid: string
): Promise<void> {
  const cleanUid = uid.trim();
  const cleanEmail = normalizeEmail(email);
  const path = `managers/${cleanUid}`;
  try {
    await setDoc(doc(db, 'managers', cleanUid), {
      uid: cleanUid,
      email: clampString(cleanEmail, 160),
      grantedBy: adminUid,
      grantedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeManagerRoleFromFirestore(uid: string): Promise<void> {
  const cleanUid = uid.trim();
  const path = `managers/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'managers', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAllRoleBindings(): Promise<RoleBindingRecord[]> {
  const path = 'roleBindings';
  try {
    const snap = await getDocs(query(collection(db, path), limit(400)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        email: normalizeEmail(String(data.email ?? '')),
        phone: data.phone ? String(data.phone) : undefined,
        displayName: data.displayName ? String(data.displayName) : undefined,
        role: parseLegacyRoleCode(data.role),
        memberId: data.memberId ? String(data.memberId) : undefined,
        branchScope: data.branchScope ? String(data.branchScope) : undefined,
        status: data.status === 'revoked' ? 'revoked' : 'active',
        note: data.note ? String(data.note) : undefined,
        updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
        createdAt: toIsoTimestamp(data.createdAt),
        updatedAt: toIsoTimestamp(data.updatedAt),
      };
    });
  } catch {
    return [];
  }
}

export async function fetchMyRoleBindingByEmail(email: string): Promise<RoleBindingRecord | null> {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail) return null;
  try {
    const q = query(
      collection(db, 'roleBindings'),
      where('email', '==', cleanEmail),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    const data = d.data();
    return {
      id: String(data.id ?? d.id),
      email: normalizeEmail(String(data.email ?? cleanEmail)),
      phone: data.phone ? String(data.phone) : undefined,
      displayName: data.displayName ? String(data.displayName) : undefined,
      role: parseLegacyRoleCode(data.role),
      memberId: data.memberId ? String(data.memberId) : undefined,
      branchScope: data.branchScope ? String(data.branchScope) : undefined,
      status: data.status === 'revoked' ? 'revoked' : 'active',
      note: data.note ? String(data.note) : undefined,
      updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
      createdAt: toIsoTimestamp(data.createdAt),
      updatedAt: toIsoTimestamp(data.updatedAt),
    };
  } catch {
    return null;
  }
}

export async function fetchMyRoleBindingByPhone(phone: string): Promise<RoleBindingRecord | null> {
  const norm = normalizeVietnamesePhone(phone);
  if (!norm) return null;
  try {
    const q = query(
      collection(db, 'roleBindings'),
      where('phone', '==', norm),
      limit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const d = snap.docs[0];
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        email: normalizeEmail(String(data.email ?? buildSyntheticPhoneEmail(norm))),
        phone: data.phone ? String(data.phone) : norm,
        displayName: data.displayName ? String(data.displayName) : undefined,
        role: parseLegacyRoleCode(data.role),
        memberId: data.memberId ? String(data.memberId) : undefined,
        branchScope: data.branchScope ? String(data.branchScope) : undefined,
        status: data.status === 'revoked' ? 'revoked' : 'active',
        note: data.note ? String(data.note) : undefined,
        updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
        createdAt: toIsoTimestamp(data.createdAt),
        updatedAt: toIsoTimestamp(data.updatedAt),
      };
    }
    const syntheticEmail = buildSyntheticPhoneEmail(norm);
    const docRef = doc(db, 'roleBindings', makeRoleBindingDocId(syntheticEmail));
    const direct = await getDoc(docRef);
    if (!direct.exists()) return null;
    const data = direct.data();
    if (data.phone && !phonesMatch(String(data.phone), norm)) return null;
    return {
      id: String(data.id ?? direct.id),
      email: normalizeEmail(String(data.email ?? syntheticEmail)),
      phone: data.phone ? String(data.phone) : norm,
      displayName: data.displayName ? String(data.displayName) : undefined,
      role: parseLegacyRoleCode(data.role),
      memberId: data.memberId ? String(data.memberId) : undefined,
      branchScope: data.branchScope ? String(data.branchScope) : undefined,
      status: data.status === 'revoked' ? 'revoked' : 'active',
      note: data.note ? String(data.note) : undefined,
      updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
      createdAt: toIsoTimestamp(data.createdAt),
      updatedAt: toIsoTimestamp(data.updatedAt),
    };
  } catch {
    return null;
  }
}

export async function batchImportRoleBindingsToFirestore(
  bindings: RoleBindingRecord[],
  adminUid: string
): Promise<{ imported: number; failed: number }> {
  let imported = 0;
  let failed = 0;
  for (const rb of bindings) {
    try {
      await saveRoleBindingToFirestore(rb, adminUid);
      imported++;
    } catch {
      failed++;
    }
  }
  return { imported, failed };
}

export async function saveRoleBindingToFirestore(
  binding: RoleBindingRecord,
  adminUid: string
): Promise<RoleBindingRecord> {
  const cleanEmail = normalizeEmail(binding.email);
  const id = sanitizeId(binding.id || makeRoleBindingDocId(cleanEmail));
  const path = `roleBindings/${id}`;
  try {
    const ref = doc(db, 'roleBindings', id);
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      ...(existing.exists() ? {} : { id }),
      email: clampString(cleanEmail, 160),
      phone: clampString(binding.phone, 32),
      displayName: clampString(binding.displayName, 120),
      role: binding.role,
      memberId: binding.memberId ? sanitizeId(binding.memberId) : '',
      branchScope: clampString(binding.branchScope, 80),
      status: binding.status === 'revoked' ? 'revoked' : 'active',
      note: clampString(binding.note, 400),
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
    return {
      ...binding,
      id,
      email: cleanEmail,
      phone: binding.phone?.trim() || undefined,
      memberId: binding.memberId ? sanitizeId(binding.memberId) : undefined,
      updatedBy: adminUid,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteRoleBindingFromFirestore(bindingId: string): Promise<void> {
  const id = sanitizeId(bindingId);
  const path = `roleBindings/${id}`;
  try {
    await deleteDoc(doc(db, 'roleBindings', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function grantAdminRoleToFirestore(uid: string, email: string): Promise<void> {
  const cleanUid = uid.trim();
  const cleanEmail = normalizeEmail(email);
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: clampString(cleanEmail, 160),
      grantedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeAdminRoleFromFirestore(uid: string): Promise<void> {
  const cleanUid = uid.trim();
  const path = `admins/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'admins', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminUpdateUserVerifiedMember(
  uid: string,
  memberId: string,
  phone?: string
): Promise<void> {
  const cleanUid = uid.trim();
  const path = `users/${cleanUid}`;
  try {
    const patch: Record<string, unknown> = {
      verifiedMemberId: memberId ? sanitizeId(memberId) : '',
      updatedAt: serverTimestamp(),
    };
    if (phone !== undefined) {
      patch.phone = clampString(phone, 32);
    }
    await updateDoc(doc(db, 'users', cleanUid), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function batchSaveMediaItemsToFirestore(
  items: MediaItem[],
  uid: string
): Promise<number> {
  if (items.length === 0) return 0;
  const safeItems = items
    .map((m) => {
      const mType = m.mediaType === 'video' ? 'video' : m.mediaType === 'document' ? 'document' : 'image';
      const cleanUrl = sanitizeFirestoreMediaUrl(m.url, mType);
      return cleanUrl ? { ...m, mediaType: mType as MediaType, url: cleanUrl } : null;
    })
    .filter((m): m is MediaItem => m !== null);

  return upsertCollectionBatch('media', safeItems, (m, isNew) => {
    const safeTitle = clampString(m.title, LIMITS.mediaTitleMax) || `Tư liệu ${sanitizeId(m.id)}`;
    const p: Record<string, unknown> = {
      ...(isNew ? { id: sanitizeId(m.id) } : {}),
      memberId: clampString(m.memberId, LIMITS.idMax),
      albumId: clampString(m.albumId, LIMITS.idMax),
      url: m.url,
      thumbUrl: sanitizeFirestoreMediaUrl(m.thumbUrl, 'image'),
      title: safeTitle,
      caption: clampString(m.caption, LIMITS.mediaCaptionMax),
      photoType: clampString(m.photoType, 40),
      mediaType: m.mediaType ?? 'image',
      docCategory: clampString(m.docCategory, 60),
      fileFormat: clampString(m.fileFormat, 24),
      source: sanitizeMediaSource(m.source),
      duration: clampString(m.duration, 32),
      yearTaken: clampInt(m.yearTaken, 0, 2100, 0),
      order: clampInt(m.order, 0, 5000, 1),
      taggedMemberIds: (m.taggedMemberIds ?? []).map(sanitizeId).filter(Boolean).slice(0, 40),
      faceTagsJson: clampString(m.faceTagsJson, LIMITS.mediaFaceTagsMax),
      isDeleted: Boolean(m.isDeleted),
      deletedAt: clampString(m.deletedAt, 40),
      deletedBy: clampString(m.deletedBy, 128),
      visibility: parseMediaVis(m.visibility),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (isNew) p.createdAt = serverTimestamp();
    return p;
  });
}




