import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type {
  ClanFundTransaction,
  ClanMessage,
  ClanMessageStatus,
  InboxReplyItem,
  InboxThread,
  InboxThreadStatus,
  ScholarshipAward,
} from '../types/genealogy';
import { db, handleFirestoreError, OperationType } from './firebase';
import { clampString, sanitizeId } from '../utils/validation';
import { sanitizeMessageText, type UserPresenceRecord } from '../utils/v54Tools';
import { isUserAuthVerified } from '../utils/rbacTools';

function toIsoString(ts: unknown): string {
  if (!ts) return new Date().toISOString();
  if (typeof ts === 'string') return ts;
  if (typeof (ts as { toDate?: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export class V54RulesPendingError extends Error {
  public readonly path: string;
  constructor(path: string) {
    super(`Firestore Rules v5.4 chưa được xuất bản cho đường dẫn ${path}.`);
    this.name = 'V54RulesPendingError';
    this.path = path;
  }
}

export function isPermissionDeniedError(error: unknown): boolean {
  const errObj = error as { code?: string; message?: string } | null;
  const code = typeof errObj?.code === 'string' ? errObj.code.toLowerCase() : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error ?? '').toLowerCase();
  return (
    code.includes('permission-denied') ||
    msg.includes('permission-denied') ||
    msg.includes('missing or insufficient permissions')
  );
}

function handleV54Error(error: unknown, op: OperationType, path: string): never {
  if (isPermissionDeniedError(error)) {
    throw new V54RulesPendingError(path);
  }
  handleFirestoreError(error, op, path);
}

/* ============================================================================
 * 1. CLAN MESSAGES (Public Chat & Moderated Guestbook)
 * ============================================================================ */

function mapClanMessage(id: string, data: Record<string, unknown>): ClanMessage {
  const status = data.status === 'pending' || data.status === 'hidden' ? data.status : 'approved';
  return {
    id,
    senderType: data.senderType === 'guest' ? 'guest' : 'member',
    senderUid: typeof data.senderUid === 'string' ? data.senderUid : '',
    senderMemberId: typeof data.senderMemberId === 'string' ? data.senderMemberId : undefined,
    senderName: String(data.senderName ?? 'Thành viên'),
    senderGeneration: typeof data.senderGeneration === 'number' ? data.senderGeneration : undefined,
    senderBranch: typeof data.senderBranch === 'string' ? data.senderBranch : undefined,
    content: String(data.content ?? ''),
    status,
    isPinned: Boolean(data.isPinned),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

export function subscribeClanMessages(
  canManage: boolean,
  onData: (messages: ClanMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = canManage
    ? query(collection(db, 'clanMessages'), orderBy('createdAt', 'desc'), limit(120))
    : query(
        collection(db, 'clanMessages'),
        where('status', '==', 'approved'),
        orderBy('createdAt', 'desc'),
        limit(100)
      );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapClanMessage(d.id, d.data()));
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function postClanMessageToFirestore(params: {
  id: string;
  user: User | null;
  senderName: string;
  senderMemberId?: string;
  senderGeneration?: number;
  senderBranch?: string;
  content: string;
  isPinned?: boolean;
  canManage?: boolean;
  guestAutoApprove?: boolean;
}): Promise<ClanMessage> {
  const cleanId = sanitizeId(params.id);
  const path = `clanMessages/${cleanId}`;
  const isVerifiedMember = Boolean(params.user && params.user.emailVerified);
  const rawName = clampString(params.senderName, 80);
  const cleanName = rawName.length >= 2 ? rawName : 'Khách thăm';
  const rawContent = sanitizeMessageText(params.content, 500);
  const cleanContent = rawContent.length >= 1 ? rawContent : 'Xin chào';
  const status: ClanMessageStatus =
    isVerifiedMember || params.guestAutoApprove ? 'approved' : 'pending';
  const isPinned = Boolean(params.isPinned && params.canManage && isVerifiedMember);

  const payload: Record<string, unknown> = {
    id: cleanId,
    senderType: isVerifiedMember ? 'member' : 'guest',
    senderUid: isVerifiedMember ? params.user!.uid : '',
    senderName: cleanName,
    content: cleanContent,
    status,
    isPinned,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.senderMemberId) payload.senderMemberId = sanitizeId(params.senderMemberId);
  if (typeof params.senderGeneration === 'number' && params.senderGeneration > 0) {
    payload.senderGeneration = Math.min(30, Math.max(1, Math.round(params.senderGeneration)));
  }
  if (params.senderBranch) payload.senderBranch = clampString(params.senderBranch, 80);

  try {
    await setDoc(doc(db, 'clanMessages', cleanId), payload);
    const nowIso = new Date().toISOString();
    return {
      id: cleanId,
      senderType: isVerifiedMember ? 'member' : 'guest',
      senderUid: isVerifiedMember ? params.user!.uid : '',
      senderMemberId: params.senderMemberId,
      senderName: cleanName,
      senderGeneration: params.senderGeneration,
      senderBranch: params.senderBranch,
      content: cleanContent,
      status,
      isPinned,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleV54Error(error, OperationType.CREATE, path);
  }
}

export async function moderateClanMessageInFirestore(
  messageId: string,
  patch: { status?: ClanMessageStatus; isPinned?: boolean }
): Promise<void> {
  const cleanId = sanitizeId(messageId);
  const path = `clanMessages/${cleanId}`;
  try {
    const updatePayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.status) updatePayload.status = patch.status;
    if (typeof patch.isPinned === 'boolean') updatePayload.isPinned = patch.isPinned;
    await updateDoc(doc(db, 'clanMessages', cleanId), updatePayload);
  } catch (error) {
    handleV54Error(error, OperationType.UPDATE, path);
  }
}

export async function deleteClanMessageFromFirestore(messageId: string): Promise<void> {
  const cleanId = sanitizeId(messageId);
  const path = `clanMessages/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'clanMessages', cleanId));
  } catch (error) {
    handleV54Error(error, OperationType.DELETE, path);
  }
}

/* ============================================================================
 * 2. PRIVATE INBOX THREADS (Guest Write-Only Dropbox + Member 2-Way Thread)
 * ============================================================================ */

function mapInboxThread(id: string, data: Record<string, unknown>): InboxThread {
  const rawReplies = Array.isArray(data.replies) ? data.replies : [];
  const replies: InboxReplyItem[] = rawReplies
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
    .map((r) => ({
      senderName: String(r.senderName ?? 'Ban Quản trị'),
      senderRole:
        r.senderRole === 'admin' || r.senderRole === 'manager' ? r.senderRole : 'member',
      text: String(r.text ?? ''),
      createdAtIso: String(r.createdAtIso ?? new Date().toISOString()),
    }));

  const status: InboxThreadStatus =
    data.status === 'in_progress' || data.status === 'resolved' ? data.status : 'new';

  return {
    id,
    senderType: data.senderType === 'guest' ? 'guest' : 'member',
    senderUid: typeof data.senderUid === 'string' ? data.senderUid : '',
    senderName: String(data.senderName ?? 'Khách'),
    contactInfo: typeof data.contactInfo === 'string' ? data.contactInfo : undefined,
    subject: String(data.subject ?? 'Lời nhắn tới Ban Quản trị'),
    message: String(data.message ?? ''),
    status,
    replies,
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

export function subscribeInboxThreads(
  user: User | null,
  canManage: boolean,
  onData: (threads: InboxThread[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!user) {
    onData([]);
    return () => {};
  }
  const q = canManage
    ? query(collection(db, 'inboxThreads'), orderBy('updatedAt', 'desc'), limit(80))
    : query(
        collection(db, 'inboxThreads'),
        where('senderUid', '==', user.uid),
        orderBy('updatedAt', 'desc'),
        limit(40)
      );

  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapInboxThread(d.id, d.data())));
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

const GUEST_TICKET_PATTERN = /^GT_[A-Za-z0-9]{18,40}$/;
const TICKET_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export function isGuestTicketId(id?: string | null): boolean {
  return Boolean(id && GUEST_TICKET_PATTERN.test(id.trim()));
}

export function generateGuestTicketId(): string {
  const len = 24;
  const bytes = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < len; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < len; i++) {
    suffix += TICKET_ALPHABET[bytes[i] % TICKET_ALPHABET.length];
  }
  return `GT_${suffix}`;
}

export async function fetchGuestInboxThreadByCode(ticketCode: string): Promise<InboxThread | null> {
  const cleanCode = ticketCode.trim();
  if (!isGuestTicketId(cleanCode)) return null;
  const path = `inboxThreads/${cleanCode}`;
  try {
    const snap = await getDoc(doc(db, 'inboxThreads', cleanCode));
    if (!snap.exists()) return null;
    return mapInboxThread(snap.id, snap.data());
  } catch (error) {
    handleV54Error(error, OperationType.GET, path);
  }
}

export function subscribeGuestInboxThreads(
  ticketIds: string[],
  onData: (threads: InboxThread[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const validIds = Array.from(new Set(ticketIds.map((id) => id.trim()).filter(isGuestTicketId))).slice(0, 5);
  if (validIds.length === 0) {
    onData([]);
    return () => {};
  }

  const threadMap = new Map<string, InboxThread>();
  const emit = () => {
    const sorted = Array.from(threadMap.values()).sort((a, b) =>
      (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
    );
    onData(sorted);
  };

  const unsubs = validIds.map((ticketId) =>
    onSnapshot(
      doc(db, 'inboxThreads', ticketId),
      (snap) => {
        if (snap.exists()) {
          threadMap.set(ticketId, mapInboxThread(snap.id, snap.data()));
        } else {
          threadMap.delete(ticketId);
        }
        emit();
      },
      (error) => {
        if (onError) onError(error);
      }
    )
  );

  return () => {
    for (const u of unsubs) u();
  };
}

export async function createInboxThreadInFirestore(params: {
  id: string;
  user: User | null;
  senderName: string;
  contactInfo?: string;
  subject: string;
  message: string;
}): Promise<InboxThread> {
  const cleanId = sanitizeId(params.id);
  const path = `inboxThreads/${cleanId}`;
  const isVerifiedMember = isUserAuthVerified(params.user);
  const rawName = clampString(params.senderName, 80);
  const cleanName = rawName.length >= 2 ? rawName : 'Khách thăm';
  const cleanContact = clampString(params.contactInfo, 160);
  const rawSubject = sanitizeMessageText(params.subject, 120);
  const cleanSubject = rawSubject.length >= 2 ? rawSubject : 'Lời nhắn tới Ban Quản trị';
  const rawMsg = sanitizeMessageText(params.message, 1000);
  const cleanMessage = rawMsg.length >= 4 ? rawMsg : `${rawMsg || 'Lời nhắn'} (gửi BQT)`;

  const payload: Record<string, unknown> = {
    id: cleanId,
    senderType: isVerifiedMember ? 'member' : 'guest',
    senderUid: isVerifiedMember ? params.user!.uid : '',
    senderName: cleanName,
    subject: cleanSubject,
    message: cleanMessage,
    status: 'new',
    replies: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanContact) payload.contactInfo = cleanContact;

  try {
    await setDoc(doc(db, 'inboxThreads', cleanId), payload);
    const nowIso = new Date().toISOString();
    return {
      id: cleanId,
      senderType: isVerifiedMember ? 'member' : 'guest',
      senderUid: isVerifiedMember ? params.user!.uid : '',
      senderName: cleanName,
      contactInfo: cleanContact || undefined,
      subject: cleanSubject,
      message: cleanMessage,
      status: 'new',
      replies: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleV54Error(error, OperationType.CREATE, path);
  }
}

export async function updateInboxThreadInFirestore(
  threadId: string,
  patch: {
    status?: InboxThreadStatus;
    replies?: InboxReplyItem[];
  }
): Promise<void> {
  const cleanId = sanitizeId(threadId);
  const path = `inboxThreads/${cleanId}`;
  try {
    const updatePayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.status) updatePayload.status = patch.status;
    if (patch.replies) {
      updatePayload.replies = patch.replies.slice(-25).map((r) => ({
        senderName: clampString(r.senderName, 80) || 'Thành viên',
        senderRole: r.senderRole,
        text: sanitizeMessageText(r.text, 500),
        createdAtIso: r.createdAtIso || new Date().toISOString(),
      }));
    }
    await updateDoc(doc(db, 'inboxThreads', cleanId), updatePayload);
  } catch (error) {
    handleV54Error(error, OperationType.UPDATE, path);
  }
}

export async function deleteInboxThreadFromFirestore(threadId: string): Promise<void> {
  const cleanId = sanitizeId(threadId);
  const path = `inboxThreads/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'inboxThreads', cleanId));
  } catch (error) {
    handleV54Error(error, OperationType.DELETE, path);
  }
}

/* ============================================================================
 * 3. CLAN FUNDS & SCHOLARSHIP HONORS BOARD
 * ============================================================================ */

export async function fetchPublicFundTransactions(): Promise<ClanFundTransaction[]> {
  const path = 'fundTransactions';
  try {
    const q = query(
      collection(db, 'fundTransactions'),
      where('visibility', '==', 'public'),
      limit(400)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          type: data.type === 'expense' ? 'expense' : 'income',
          category:
            data.category === 'khuyen_hoc' ||
            data.category === 'tu_bo' ||
            data.category === 'gio_to' ||
            data.category === 'khac'
              ? data.category
              : 'cong_duc',
          amount: Math.max(0, Number(data.amount) || 0),
          date: String(data.date ?? ''),
          title: String(data.title ?? ''),
          contributorName: typeof data.contributorName === 'string' ? data.contributorName : undefined,
          memberId: typeof data.memberId === 'string' ? data.memberId : undefined,
          note: typeof data.note === 'string' ? data.note : undefined,
          visibility: data.visibility === 'private' ? 'private' : 'public',
          updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
        } as ClanFundTransaction;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleV54Error(error, OperationType.LIST, path);
  }
}

export async function saveFundTransactionToFirestore(
  tx: ClanFundTransaction,
  uid: string
): Promise<void> {
  const cleanId = sanitizeId(tx.id);
  const path = `fundTransactions/${cleanId}`;
  try {
    const ref = doc(db, 'fundTransactions', cleanId);
    const existing = await getDoc(ref);
    const rawTitle = clampString(tx.title, 160);
    const payload: Record<string, unknown> = {
      id: cleanId,
      type: tx.type,
      category: tx.category,
      amount: Math.min(100_000_000_000, Math.max(0, Math.round(tx.amount || 0))),
      date: clampString(tx.date, 20) || new Date().toISOString().slice(0, 10),
      title: rawTitle.length >= 2 ? rawTitle : 'Khoản thu/chi dòng họ',
      visibility: tx.visibility === 'private' ? 'private' : 'public',
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (tx.contributorName?.trim()) payload.contributorName = clampString(tx.contributorName, 120);
    if (tx.memberId?.trim()) payload.memberId = sanitizeId(tx.memberId);
    if (tx.note?.trim()) payload.note = clampString(tx.note, 500);

    if (!existing.exists()) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...payload, createdAt: existing.data().createdAt ?? serverTimestamp() });
    }
  } catch (error) {
    handleV54Error(error, OperationType.WRITE, path);
  }
}

export async function deleteFundTransactionFromFirestore(txId: string): Promise<void> {
  const cleanId = sanitizeId(txId);
  const path = `fundTransactions/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'fundTransactions', cleanId));
  } catch (error) {
    handleV54Error(error, OperationType.DELETE, path);
  }
}

export async function fetchPublicScholarshipAwards(): Promise<ScholarshipAward[]> {
  const path = 'scholarshipAwards';
  try {
    const q = query(
      collection(db, 'scholarshipAwards'),
      where('visibility', '==', 'public'),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const level =
          data.level === 'quoc_gia' ||
          data.level === 'cap_tinh' ||
          data.level === 'dai_hoc' ||
          data.level === 'cap_huyen' ||
          data.level === 'hoc_sinh_gioi'
            ? data.level
            : 'khac';
        return {
          id: d.id,
          memberId: typeof data.memberId === 'string' ? data.memberId : undefined,
          studentName: String(data.studentName ?? ''),
          year: Number(data.year) || new Date().getFullYear(),
          level,
          achievement: String(data.achievement ?? ''),
          rewardAmount: Math.max(0, Number(data.rewardAmount) || 0),
          school: typeof data.school === 'string' ? data.school : undefined,
          note: typeof data.note === 'string' ? data.note : undefined,
          visibility: data.visibility === 'private' ? 'private' : 'public',
          updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
        } as ScholarshipAward;
      })
      .sort((a, b) => b.year - a.year || b.rewardAmount - a.rewardAmount);
  } catch (error) {
    handleV54Error(error, OperationType.LIST, path);
  }
}

export async function saveScholarshipAwardToFirestore(
  award: ScholarshipAward,
  uid: string
): Promise<void> {
  const cleanId = sanitizeId(award.id);
  const path = `scholarshipAwards/${cleanId}`;
  try {
    const ref = doc(db, 'scholarshipAwards', cleanId);
    const existing = await getDoc(ref);
    const rawStudent = clampString(award.studentName, 120);
    const rawAchievement = clampString(award.achievement, 240);
    const payload: Record<string, unknown> = {
      id: cleanId,
      studentName: rawStudent.length >= 2 ? rawStudent : 'Con cháu dòng họ',
      year: Math.min(2100, Math.max(1950, Math.round(award.year || new Date().getFullYear()))),
      level: award.level,
      achievement: rawAchievement.length >= 2 ? rawAchievement : 'Thành tích học tập xuất sắc',
      rewardAmount: Math.min(1_000_000_000, Math.max(0, Math.round(award.rewardAmount || 0))),
      visibility: award.visibility === 'private' ? 'private' : 'public',
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (award.memberId?.trim()) payload.memberId = sanitizeId(award.memberId);
    if (award.school?.trim()) payload.school = clampString(award.school, 160);
    if (award.note?.trim()) payload.note = clampString(award.note, 400);

    if (!existing.exists()) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...payload, createdAt: existing.data().createdAt ?? serverTimestamp() });
    }
  } catch (error) {
    handleV54Error(error, OperationType.WRITE, path);
  }
}

export async function deleteScholarshipAwardFromFirestore(awardId: string): Promise<void> {
  const cleanId = sanitizeId(awardId);
  const path = `scholarshipAwards/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'scholarshipAwards', cleanId));
  } catch (error) {
    handleV54Error(error, OperationType.DELETE, path);
  }
}

/* ============================================================================
 * 5. USER PRESENCE (/presence/{uid}) — Real-time Online / Recently Offline
 * ============================================================================ */

const knownPresenceDocs = new Set<string>();

export async function upsertUserPresenceToFirestore(
  uid: string,
  status: 'online' | 'offline',
  memberId?: string
): Promise<void> {
  const cleanUid = uid.trim();
  if (!cleanUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) return;
  const cleanMemberId = memberId ? sanitizeId(memberId) : '';
  const ref = doc(db, 'presence', cleanUid);

  try {
    if (knownPresenceDocs.has(cleanUid)) {
      try {
        await updateDoc(ref, {
          memberId: cleanMemberId,
          status,
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return;
      } catch {
        knownPresenceDocs.delete(cleanUid);
      }
    }

    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: cleanUid,
        memberId: cleanMemberId,
        status,
        visibility: 'public',
        lastSeenAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        memberId: cleanMemberId,
        status,
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    knownPresenceDocs.add(cleanUid);
  } catch {
    // Non-critical heartbeat — never interrupt user actions or flood errors
  }
}

export function subscribeUserPresence(
  onData: (records: UserPresenceRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'presence'),
    where('visibility', '==', 'public'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const records: UserPresenceRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: typeof data.uid === 'string' ? data.uid : d.id,
          memberId: typeof data.memberId === 'string' && data.memberId ? data.memberId : undefined,
          status: data.status === 'online' ? 'online' : 'offline',
          lastSeenAt: toIsoString(data.lastSeenAt ?? data.updatedAt),
        };
      });
      onData(records);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

