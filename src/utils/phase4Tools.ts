import type {
  Album,
  AuditAction,
  AuditLogEntry,
  AuditTable,
  ClanEvent,
  LineageInfo,
  Marriage,
  MediaItem,
  Member,
  TagAssignment,
} from '../types/genealogy';
import { getActiveMembers, normalizeVietnamese } from './genealogy';
import { parseFaceTags, serializeFaceTags } from './phase3Tools';
import { isAncestorOf, sanitizeId } from './validation';

// ============================================================================
// 1. THÙNG RÁC 30 NGÀY (Soft Delete, Days Remaining & Restore/Purge)
// ============================================================================

export interface TrashMemberEntry {
  kind: 'member';
  item: Member;
  deletedAt: string;
  deletedBy: string;
  daysRemaining: number;
  isExpired: boolean;
}

export interface TrashMediaEntry {
  kind: 'media';
  item: MediaItem;
  deletedAt: string;
  deletedBy: string;
  daysRemaining: number;
  isExpired: boolean;
}

export interface TrashSnapshot {
  members: TrashMemberEntry[];
  media: TrashMediaEntry[];
  total: number;
  retentionDays: number;
}

export function getDaysRemainingInTrash(
  deletedAtIso: string | undefined,
  retentionDays = 30,
  nowMs = Date.now()
): { daysRemaining: number; isExpired: boolean } {
  const safeRetention = Math.max(1, Math.min(365, Math.round(retentionDays || 30)));
  if (!deletedAtIso) {
    return { daysRemaining: safeRetention, isExpired: false };
  }
  const parsed = Date.parse(deletedAtIso);
  if (Number.isNaN(parsed)) {
    return { daysRemaining: safeRetention, isExpired: false };
  }
  const elapsedDays = Math.floor((nowMs - parsed) / (1000 * 60 * 60 * 24));
  const remaining = Math.max(0, safeRetention - Math.max(0, elapsedDays));
  return {
    daysRemaining: remaining,
    isExpired: remaining <= 0,
  };
}

export function getTrashEntries(
  members: Member[],
  media: MediaItem[],
  retentionDays = 30,
  nowMs = Date.now()
): TrashSnapshot {
  const trashedMembers: TrashMemberEntry[] = members
    .filter((m) => Boolean(m.isDeleted))
    .map((item) => {
      const { daysRemaining, isExpired } = getDaysRemainingInTrash(
        item.deletedAt,
        retentionDays,
        nowMs
      );
      return {
        kind: 'member' as const,
        item,
        deletedAt: item.deletedAt ?? '',
        deletedBy: item.deletedBy ?? 'Quản trị',
        daysRemaining,
        isExpired,
      };
    })
    .sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));

  const trashedMedia: TrashMediaEntry[] = media
    .filter((m) => Boolean(m.isDeleted))
    .map((item) => {
      const { daysRemaining, isExpired } = getDaysRemainingInTrash(
        item.deletedAt,
        retentionDays,
        nowMs
      );
      return {
        kind: 'media' as const,
        item,
        deletedAt: item.deletedAt ?? '',
        deletedBy: item.deletedBy ?? 'Quản trị',
        daysRemaining,
        isExpired,
      };
    })
    .sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));

  return {
    members: trashedMembers,
    media: trashedMedia,
    total: trashedMembers.length + trashedMedia.length,
    retentionDays,
  };
}

// ============================================================================
// 2. NHẬT KÝ KIỂM TOÁN (NhatKy) & KHÔI PHỤC PHIÊN BẢN (Rollback)
// ============================================================================

const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  THEM_MOI: 'Thêm mới',
  CHINH_SUA: 'Chỉnh sửa',
  XOA_MEM: 'Chuyển thùng rác',
  KHOI_PHUC: 'Khôi phục',
  XOA_VINH_VIEN: 'Xóa vĩnh viễn',
  GOP_HO_SO: 'Gộp hồ sơ trùng',
  CHUAN_HOA_MO_PHAN: 'Chuẩn hóa mộ phần',
  NHAP_DU_LIEU: 'Nhập dữ liệu',
  ROLLBACK: 'Hoàn tác phiên bản',
  XAC_THUC_THANH_VIEN: 'Xác thực thành viên',
};

const MEMBER_FIELD_LABELS: Record<string, string> = {
  fullName: 'Họ và tên',
  otherName: 'Tên khác / Húy',
  gender: 'Giới tính',
  generation: 'Đời thứ',
  generationOverride: 'Đời ghi đè',
  surnameOverride: 'Dòng họ ghi đè',
  branch: 'Chi nhánh',
  birthOrder: 'Thứ tự con',
  birthDate: 'Ngày sinh',
  birthYear: 'Năm sinh',
  deathDateSolar: 'Ngày mất (DL)',
  deathYear: 'Năm mất',
  lunarMemorialDate: 'Ngày giỗ (ÂL)',
  isLunarLeapDeath: 'Tháng nhuận ÂL',
  isClanMemorial: 'Giỗ dòng họ',
  isLiving: 'Còn sống',
  fatherId: 'Mã Cha',
  motherId: 'Mã Mẹ',
  fatherRelation: 'Quan hệ Cha',
  motherRelation: 'Quan hệ Mẹ',
  hometown: 'Quê quán',
  birthPlace: 'Nơi sinh',
  province: 'Tỉnh/Thành',
  burialPlace: 'Nơi an táng',
  occupation: 'Công việc',
  careerHistory: 'Quá trình công tác',
  biography: 'Tiểu sử / Ghi chú',
  photoUrl: 'Ảnh đại diện',
  familyCoverUrl: 'Ảnh bìa gia đình',
  isDeleted: 'Trong thùng rác',
  version: 'Phiên bản',
};

export function formatAuditActionLabel(action: AuditAction): string {
  return AUDIT_ACTION_LABELS[action] ?? action;
}

function safeJsonClamp(value: unknown, maxLen = 11500): string | undefined {
  if (value === undefined || value === null) return undefined;
  try {
    const raw = typeof value === 'string' ? value : JSON.stringify(value);
    return raw.length <= maxLen ? raw : raw.slice(0, maxLen);
  } catch {
    return undefined;
  }
}

export function createAuditEntry(params: {
  actorUid: string;
  actorEmail: string;
  action: AuditAction;
  table: AuditTable;
  targetId: string;
  targetLabel?: string;
  oldValue?: unknown;
  newValue?: unknown;
  note?: string;
  nowIso?: string;
}): AuditLogEntry {
  const ts = params.nowIso ?? new Date().toISOString();
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const id = sanitizeId(`NK_${Date.now().toString(36).toUpperCase()}_${suffix}`);
  return {
    id,
    timestamp: ts,
    actorUid: params.actorUid || 'local',
    actorEmail: (params.actorEmail || 'Quản trị cục bộ').slice(0, 160),
    action: params.action,
    table: params.table,
    targetId: sanitizeId(params.targetId || 'SYSTEM'),
    targetLabel: params.targetLabel?.slice(0, 160),
    oldValueJson: safeJsonClamp(params.oldValue),
    newValueJson: safeJsonClamp(params.newValue),
    note: params.note?.slice(0, 500),
  };
}

export interface AuditFieldDiff {
  field: string;
  label: string;
  before: string;
  after: string;
}

function stringifyVal(val: unknown): string {
  if (val === undefined || val === null || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Có' : 'Không';
  if (Array.isArray(val)) return val.length > 0 ? val.join(', ') : '—';
  return String(val);
}

export function diffMemberSnapshots(
  oldJson?: string,
  newJson?: string
): AuditFieldDiff[] {
  if (!oldJson && !newJson) return [];
  let oldObj: Record<string, unknown> = {};
  let newObj: Record<string, unknown> = {};
  try {
    if (oldJson) oldObj = JSON.parse(oldJson) as Record<string, unknown>;
  } catch {
    return [];
  }
  try {
    if (newJson) newObj = JSON.parse(newJson) as Record<string, unknown>;
  } catch {
    return [];
  }

  const keys = new Set([...Object.keys(oldObj), ...Object.keys(newObj)]);
  const diffs: AuditFieldDiff[] = [];
  for (const key of keys) {
    if (key === 'updatedBy' || key === 'deletedAt' || key === 'deletedBy') continue;
    const before = stringifyVal(oldObj[key]);
    const after = stringifyVal(newObj[key]);
    if (before !== after) {
      diffs.push({
        field: key,
        label: MEMBER_FIELD_LABELS[key] ?? key,
        before,
        after,
      });
    }
  }
  return diffs;
}

export interface RollbackPlan {
  ok: boolean;
  conflict: boolean;
  reason?: string;
  currentVersion?: number;
  expectedVersion?: number;
  restoredMember?: Member;
}

export function planMemberRollback(
  entry: AuditLogEntry,
  currentMembers: Member[],
  options?: { force?: boolean }
): RollbackPlan {
  if (entry.table !== 'ThanhVien') {
    return {
      ok: false,
      conflict: false,
      reason: 'Chỉ hỗ trợ hoàn tác phiên bản cho bảng Hồ sơ thành viên (ThanhVien).',
    };
  }
  if (entry.action === 'GOP_HO_SO' || entry.action === 'XOA_VINH_VIEN') {
    return {
      ok: false,
      conflict: false,
      reason:
        entry.action === 'GOP_HO_SO'
          ? 'Không hỗ trợ hoàn tác đơn lẻ bản ghi Gộp hồ sơ vì thao tác đã chuyển liên kết trên nhiều bảng. Hãy khôi phục từ bản sao lưu JSON v4.2 nếu cần.'
          : 'Hồ sơ đã bị xóa vĩnh viễn và dọn sạch các liên kết phụ thuộc, không thể hoàn tác đơn lẻ.',
    };
  }
  if (!entry.oldValueJson) {
    return {
      ok: false,
      conflict: false,
      reason: 'Bản ghi nhật ký này không có ảnh chụp giá trị cũ để khôi phục.',
    };
  }

  let oldMember: Member;
  try {
    oldMember = JSON.parse(entry.oldValueJson) as Member;
  } catch {
    return {
      ok: false,
      conflict: false,
      reason: 'Dữ liệu ảnh chụp cũ bị lỗi định dạng JSON.',
    };
  }

  if (!oldMember.id || !oldMember.fullName) {
    return {
      ok: false,
      conflict: false,
      reason: 'Ảnh chụp cũ không chứa đủ mã và họ tên thành viên.',
    };
  }

  let newSnapshotVersion: number | undefined;
  if (entry.newValueJson) {
    try {
      const parsedNew = JSON.parse(entry.newValueJson) as Partial<Member>;
      if (typeof parsedNew.version === 'number') {
        newSnapshotVersion = parsedNew.version;
      }
    } catch {
      // ignore
    }
  }

  const current = currentMembers.find((m) => m.id === entry.targetId);
  const currentVersion = current?.version ?? 1;

  if (
    current &&
    newSnapshotVersion !== undefined &&
    currentVersion !== newSnapshotVersion &&
    !options?.force
  ) {
    return {
      ok: false,
      conflict: true,
      currentVersion,
      expectedVersion: newSnapshotVersion,
      reason: `Phát hiện xung đột phiên bản: Hồ sơ hiện đang ở v${currentVersion} (khác bản ghi v${newSnapshotVersion}). Hãy xác nhận ghi đè nếu bạn vẫn muốn hoàn tác.`,
    };
  }

  const existingIds = new Set(currentMembers.filter((m) => !m.isDeleted).map((m) => m.id));
  const safeFatherId =
    oldMember.fatherId && oldMember.fatherId !== entry.targetId && existingIds.has(oldMember.fatherId)
      ? oldMember.fatherId
      : undefined;
  const safeMotherId =
    oldMember.motherId && oldMember.motherId !== entry.targetId && existingIds.has(oldMember.motherId)
      ? oldMember.motherId
      : undefined;
  const safeSpouseIds = (oldMember.spouseIds ?? []).filter(
    (sid) => sid !== entry.targetId && existingIds.has(sid)
  );

  // Prevent restoring a snapshot that creates a multi-hop ancestor/descendant cycle
  if (
    (safeFatherId && isAncestorOf(entry.targetId, safeFatherId, currentMembers)) ||
    (safeMotherId && isAncestorOf(entry.targetId, safeMotherId, currentMembers))
  ) {
    return {
      ok: false,
      conflict: false,
      reason:
        'Không thể hoàn tác phiên bản này vì liên kết Cha/Mẹ cũ sẽ tạo vòng lặp huyết thống với cây gia phả hiện tại.',
    };
  }

  const nextVersion = Math.max(currentVersion, oldMember.version ?? 1) + 1;
  const restoredMember: Member = {
    ...oldMember,
    id: entry.targetId,
    fatherId: safeFatherId,
    motherId: safeMotherId,
    spouseIds: safeSpouseIds,
    isDeleted: false,
    deletedAt: undefined,
    deletedBy: undefined,
    version: nextVersion,
  };

  return {
    ok: true,
    conflict: false,
    currentVersion,
    expectedVersion: newSnapshotVersion,
    restoredMember,
  };
}

// ============================================================================
// 3. QUÉT & GỘP HỒ SƠ TRÙNG (mergeDuplicateMembers)
// ============================================================================

export interface DuplicateCandidate {
  primary: Member;
  duplicate: Member;
  score: number;
  reasons: string[];
}

export function findDuplicateMemberCandidates(members: Member[]): DuplicateCandidate[] {
  const active = getActiveMembers(members);
  const candidates: DuplicateCandidate[] = [];

  for (let i = 0; i < active.length; i++) {
    const a = active[i];
    const normA = normalizeVietnamese(a.fullName);
    const tokensA = normA.split(/\s+/).filter(Boolean);

    for (let j = i + 1; j < active.length; j++) {
      const b = active[j];
      if (a.gender !== b.gender) continue;

      const normB = normalizeVietnamese(b.fullName);
      let score = 0;
      const reasons: string[] = [];

      if (normA === normB) {
        score += 60;
        reasons.push('Trùng khớp hoàn toàn Họ và tên');
      } else {
        const tokensB = normB.split(/\s+/).filter(Boolean);
        const lastA = tokensA[tokensA.length - 1];
        const lastB = tokensB[tokensB.length - 1];
        const firstA = tokensA[0];
        const firstB = tokensB[0];
        if (firstA && firstA === firstB && lastA && lastA === lastB) {
          score += 35;
          reasons.push('Cùng Họ và Tên gọi chính');
        }
      }

      if (score === 0) continue;

      if (a.birthYear && b.birthYear && a.birthYear === b.birthYear) {
        score += 25;
        reasons.push(`Cùng năm sinh (${a.birthYear})`);
      }

      if (
        (a.fatherId && b.fatherId && a.fatherId === b.fatherId) ||
        (a.motherId && b.motherId && a.motherId === b.motherId)
      ) {
        score += 18;
        reasons.push('Cùng cha hoặc mẹ');
      }

      if (a.branch && b.branch && normalizeVietnamese(a.branch) === normalizeVietnamese(b.branch)) {
        score += 8;
        reasons.push(`Cùng chi (${a.branch})`);
      }

      if (score >= 55) {
        // Recommend keeping the profile with richer data (or earlier ID)
        const richness = (m: Member) =>
          (m.birthYear ? 2 : 0) +
          (m.fatherId ? 2 : 0) +
          (m.motherId ? 2 : 0) +
          (m.biography ? 2 : 0) +
          (m.photoUrl ? 1 : 0) +
          (m.burialPlace ? 1 : 0) +
          m.spouseIds.length;
        const [primary, duplicate] = richness(a) >= richness(b) ? [a, b] : [b, a];
        candidates.push({ primary, duplicate, score, reasons });
      }
    }
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, 25);
}

export interface MergePlanInput {
  primaryId: string;
  duplicateId: string;
  members: Member[];
  marriages: Marriage[];
  tagAssignments: TagAssignment[];
  media: MediaItem[];
  events: ClanEvent[];
  albums?: Album[];
  deletedBy?: string;
  nowIso?: string;
}

export interface MergePlanResult {
  ok: boolean;
  error?: string;
  mergedPrimary?: Member;
  softDeletedDuplicate?: Member;
  updatedChildren: Member[];
  updatedMarriages: Marriage[];
  removedMarriageIds: string[];
  updatedTagAssignments: TagAssignment[];
  removedTagAssignmentIds: string[];
  updatedMedia: MediaItem[];
  updatedEvents: ClanEvent[];
  updatedAlbums: Album[];
  summary: {
    filledFields: string[];
    repointedChildren: number;
    repointedMarriages: number;
    repointedTags: number;
    repointedMedia: number;
    repointedEvents: number;
  };
}

export function planMemberMerge(input: MergePlanInput): MergePlanResult {
  const emptySummary = {
    filledFields: [],
    repointedChildren: 0,
    repointedMarriages: 0,
    repointedTags: 0,
    repointedMedia: 0,
    repointedEvents: 0,
  };

  if (input.primaryId === input.duplicateId) {
    return {
      ok: false,
      error: 'Không thể gộp một hồ sơ với chính nó.',
      updatedChildren: [],
      updatedMarriages: [],
      removedMarriageIds: [],
      updatedTagAssignments: [],
      removedTagAssignmentIds: [],
      updatedMedia: [],
      updatedEvents: [],
      updatedAlbums: [],
      summary: emptySummary,
    };
  }

  const primary = input.members.find((m) => m.id === input.primaryId && !m.isDeleted);
  const duplicate = input.members.find((m) => m.id === input.duplicateId && !m.isDeleted);

  if (!primary || !duplicate) {
    return {
      ok: false,
      error: 'Không tìm thấy đủ 2 hồ sơ đang hoạt động để gộp.',
      updatedChildren: [],
      updatedMarriages: [],
      removedMarriageIds: [],
      updatedTagAssignments: [],
      removedTagAssignmentIds: [],
      updatedMedia: [],
      updatedEvents: [],
      updatedAlbums: [],
      summary: emptySummary,
    };
  }

  // CRIT-04: Block merging an ancestor with its own descendant (multi-hop cycle prevention)
  if (
    isAncestorOf(primary.id, duplicate.id, input.members) ||
    isAncestorOf(duplicate.id, primary.id, input.members)
  ) {
    return {
      ok: false,
      error: `Không thể gộp "${primary.fullName}" và "${duplicate.fullName}" vì hai hồ sơ đang nằm trên cùng tuyến tổ tiên – hậu duệ trực hệ (sẽ tạo vòng lặp phả hệ).`,
      updatedChildren: [],
      updatedMarriages: [],
      removedMarriageIds: [],
      updatedTagAssignments: [],
      removedTagAssignmentIds: [],
      updatedMedia: [],
      updatedEvents: [],
      updatedAlbums: [],
      summary: emptySummary,
    };
  }

  const filledFields: string[] = [];
  const mergedPrimary: Member = {
    ...primary,
    spouseIds: [...new Set([...primary.spouseIds, ...duplicate.spouseIds])].filter(
      (sid) => sid !== primary.id && sid !== duplicate.id
    ),
    version: (primary.version ?? 1) + 1,
  };

  const optionalStringFields: Array<keyof Member> = [
    'otherName',
    'birthDate',
    'deathDateSolar',
    'lunarMemorialDate',
    'fatherId',
    'motherId',
    'hometown',
    'birthPlace',
    'province',
    'burialPlace',
    'occupation',
    'careerHistory',
    'biography',
    'photoUrl',
    'familyCoverUrl',
    'surnameOverride',
  ];

  for (const field of optionalStringFields) {
    const pVal = mergedPrimary[field];
    const dVal = duplicate[field];
    if ((!pVal || String(pVal).trim() === '') && dVal && String(dVal).trim() !== '') {
      if ((field === 'fatherId' || field === 'motherId') && dVal === primary.id) continue;
      (mergedPrimary as unknown as Record<string, unknown>)[field] = dVal;
      filledFields.push(MEMBER_FIELD_LABELS[field] ?? String(field));
    }
  }

  if (!mergedPrimary.birthYear && duplicate.birthYear) {
    mergedPrimary.birthYear = duplicate.birthYear;
    filledFields.push('Năm sinh');
  }
  if (!mergedPrimary.deathYear && duplicate.deathYear && !mergedPrimary.isLiving) {
    mergedPrimary.deathYear = duplicate.deathYear;
    filledFields.push('Năm mất');
  }

  // Re-point children
  const updatedChildren: Member[] = [];
  for (const m of input.members) {
    if (m.id === primary.id || m.id === duplicate.id || m.isDeleted) continue;
    let changed = false;
    const next: Member = { ...m };
    if (m.fatherId === duplicate.id) {
      next.fatherId = primary.id;
      changed = true;
    }
    if (m.motherId === duplicate.id) {
      next.motherId = primary.id;
      changed = true;
    }
    if (m.spouseIds.includes(duplicate.id)) {
      next.spouseIds = [
        ...new Set(m.spouseIds.map((sid) => (sid === duplicate.id ? primary.id : sid))),
      ].filter((sid) => sid !== m.id);
      changed = true;
    }
    if (changed) {
      next.version = (m.version ?? 1) + 1;
      updatedChildren.push(next);
    }
  }

  // Re-point & deduplicate marriages
  const updatedMarriages: Marriage[] = [];
  const removedMarriageIds: string[] = [];
  const existingPairKeys = new Set(
    input.marriages
      .filter((mr) => mr.husbandId !== duplicate.id && mr.wifeId !== duplicate.id)
      .map((mr) => [mr.husbandId, mr.wifeId].sort().join('::'))
  );

  for (const mr of input.marriages) {
    if (mr.husbandId !== duplicate.id && mr.wifeId !== duplicate.id) continue;
    const nextHusband = mr.husbandId === duplicate.id ? primary.id : mr.husbandId;
    const nextWife = mr.wifeId === duplicate.id ? primary.id : mr.wifeId;
    const pairKey = [nextHusband, nextWife].sort().join('::');

    if (nextHusband === nextWife || existingPairKeys.has(pairKey)) {
      removedMarriageIds.push(mr.id);
    } else {
      existingPairKeys.add(pairKey);
      updatedMarriages.push({
        ...mr,
        husbandId: nextHusband,
        wifeId: nextWife,
      });
    }
  }

  // Re-point & deduplicate tagAssignments
  const updatedTagAssignments: TagAssignment[] = [];
  const removedTagAssignmentIds: string[] = [];
  const existingTagKeys = new Set(
    input.tagAssignments
      .filter((ta) => ta.memberId !== duplicate.id)
      .map((ta) => `${ta.memberId}::${ta.tagId}`)
  );

  for (const ta of input.tagAssignments) {
    if (ta.memberId !== duplicate.id) continue;
    const key = `${primary.id}::${ta.tagId}`;
    if (existingTagKeys.has(key)) {
      removedTagAssignmentIds.push(ta.id);
    } else {
      existingTagKeys.add(key);
      updatedTagAssignments.push({ ...ta, memberId: primary.id });
    }
  }

  // Re-point media
  const updatedMedia: MediaItem[] = [];
  for (const item of input.media) {
    let changed = false;
    let nextMemberId = item.memberId;
    let nextTagged = item.taggedMemberIds;
    let nextFaceTags = item.faceTagsJson;

    if (item.memberId === duplicate.id) {
      nextMemberId = primary.id;
      changed = true;
    }
    if (item.taggedMemberIds.includes(duplicate.id)) {
      nextTagged = [
        ...new Set(
          item.taggedMemberIds.map((id) => (id === duplicate.id ? primary.id : id))
        ),
      ];
      changed = true;
    }
    if (item.faceTagsJson && item.faceTagsJson.includes(duplicate.id)) {
      const pins = parseFaceTags(item.faceTagsJson).map((pin) =>
        pin.id === duplicate.id
          ? { ...pin, id: primary.id, name: mergedPrimary.fullName }
          : pin
      );
      nextFaceTags = serializeFaceTags(pins);
      changed = true;
    }

    if (changed) {
      updatedMedia.push({
        ...item,
        memberId: nextMemberId,
        taggedMemberIds: nextTagged,
        faceTagsJson: nextFaceTags,
      });
    }
  }

  // Re-point events
  const updatedEvents: ClanEvent[] = input.events
    .filter((ev) => ev.relatedMemberId === duplicate.id)
    .map((ev) => ({ ...ev, relatedMemberId: primary.id }));

  // Re-point albums
  const updatedAlbums: Album[] = (input.albums ?? [])
    .filter((alb) => alb.memberId === duplicate.id)
    .map((alb) => ({ ...alb, memberId: primary.id }));

  const softDeletedDuplicate: Member = {
    ...duplicate,
    isDeleted: true,
    deletedAt: input.nowIso ?? new Date().toISOString(),
    deletedBy: input.deletedBy ?? 'Quản trị (Gộp hồ sơ)',
    version: (duplicate.version ?? 1) + 1,
  };

  return {
    ok: true,
    mergedPrimary,
    softDeletedDuplicate,
    updatedChildren,
    updatedMarriages,
    removedMarriageIds,
    updatedTagAssignments,
    removedTagAssignmentIds,
    updatedMedia,
    updatedEvents,
    updatedAlbums,
    summary: {
      filledFields,
      repointedChildren: updatedChildren.length,
      repointedMarriages: updatedMarriages.length + removedMarriageIds.length,
      repointedTags: updatedTagAssignments.length + removedTagAssignmentIds.length,
      repointedMedia: updatedMedia.length,
      repointedEvents: updatedEvents.length,
    },
  };
}

// ============================================================================
// 3B. XÓA VĨNH VIỄN AN TOÀN & DỌN SẠCH THAM CHIẾU MỒ CÔI (CRIT-03)
// ============================================================================

export interface PurgePlanInput {
  memberId: string;
  members: Member[];
  marriages: Marriage[];
  tagAssignments: TagAssignment[];
  media: MediaItem[];
  events: ClanEvent[];
  albums: Album[];
}

export interface PurgePlanResult {
  updatedMembers: Member[];
  removedMarriageIds: string[];
  removedTagAssignmentIds: string[];
  updatedMedia: MediaItem[];
  updatedEvents: ClanEvent[];
  updatedAlbums: Album[];
  summary: {
    cleanedMembers: number;
    removedMarriages: number;
    removedTagAssignments: number;
    cleanedMedia: number;
    cleanedEvents: number;
    cleanedAlbums: number;
  };
}

export function planMemberPurge(input: PurgePlanInput): PurgePlanResult {
  const targetId = input.memberId;

  const updatedMembers: Member[] = [];
  for (const m of input.members) {
    if (m.id === targetId) continue;
    let changed = false;
    const next: Member = { ...m };
    if (m.fatherId === targetId) {
      next.fatherId = undefined;
      changed = true;
    }
    if (m.motherId === targetId) {
      next.motherId = undefined;
      changed = true;
    }
    if ((m.spouseIds ?? []).includes(targetId)) {
      next.spouseIds = m.spouseIds.filter((sid) => sid !== targetId);
      changed = true;
    }
    if (changed) {
      next.version = (m.version ?? 1) + 1;
      updatedMembers.push(next);
    }
  }

  const removedMarriageIds = input.marriages
    .filter((mr) => mr.husbandId === targetId || mr.wifeId === targetId)
    .map((mr) => mr.id);

  const removedTagAssignmentIds = input.tagAssignments
    .filter((ta) => ta.memberId === targetId)
    .map((ta) => ta.id);

  const updatedMedia: MediaItem[] = [];
  for (const item of input.media) {
    let changed = false;
    let nextMemberId = item.memberId;
    let nextTagged = item.taggedMemberIds;
    let nextFaceTags = item.faceTagsJson;

    if (item.memberId === targetId) {
      nextMemberId = undefined;
      changed = true;
    }
    if (item.taggedMemberIds.includes(targetId)) {
      nextTagged = item.taggedMemberIds.filter((id) => id !== targetId);
      changed = true;
    }
    if (item.faceTagsJson && item.faceTagsJson.includes(targetId)) {
      const pins = parseFaceTags(item.faceTagsJson).filter((pin) => pin.id !== targetId);
      nextFaceTags = serializeFaceTags(pins);
      changed = true;
    }

    if (changed) {
      updatedMedia.push({
        ...item,
        memberId: nextMemberId,
        taggedMemberIds: nextTagged,
        faceTagsJson: nextFaceTags,
      });
    }
  }

  const updatedEvents: ClanEvent[] = input.events
    .filter((ev) => ev.relatedMemberId === targetId)
    .map((ev) => ({ ...ev, relatedMemberId: undefined }));

  const updatedAlbums: Album[] = input.albums
    .filter((alb) => alb.memberId === targetId)
    .map((alb) => ({ ...alb, memberId: undefined }));

  return {
    updatedMembers,
    removedMarriageIds,
    removedTagAssignmentIds,
    updatedMedia,
    updatedEvents,
    updatedAlbums,
    summary: {
      cleanedMembers: updatedMembers.length,
      removedMarriages: removedMarriageIds.length,
      removedTagAssignments: removedTagAssignmentIds.length,
      cleanedMedia: updatedMedia.length,
      cleanedEvents: updatedEvents.length,
      cleanedAlbums: updatedAlbums.length,
    },
  };
}

// ============================================================================
// 4. XUẤT EXCEL CSV (UTF-8 BOM) & XUẤT / NHẬP GEDCOM 5.5.1 (.ged)
// ============================================================================

function escapeCsvCell(val: unknown): string {
  let str = val === undefined || val === null ? '' : String(val);
  // MED-06: Neutralize spreadsheet formula triggers (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportMembersToCsv(
  members: Member[],
  lineageMap?: Record<string, LineageInfo>
): string {
  const active = getActiveMembers(members);
  const headers = [
    'ID',
    'Họ và tên',
    'Tên khác',
    'Giới tính',
    'Đời',
    'Chi nhánh',
    'Năm sinh',
    'Ngày sinh',
    'Trạng thái',
    'Năm mất',
    'Ngày giỗ (ÂL)',
    'Giỗ dòng họ',
    'Tỉnh/Thành',
    'Quê quán',
    'Nơi an táng',
    'Công việc',
    'Cha_ID',
    'Me_ID',
  ];

  const rows = active.map((m) => {
    const doiLabel = lineageMap?.[m.id]?.doiLabel ?? `Đời ${m.generation}`;
    return [
      m.id,
      m.fullName,
      m.otherName ?? '',
      m.gender === 'female' ? 'Nữ' : 'Nam',
      doiLabel,
      m.branch,
      m.birthYear ?? '',
      m.birthDate ?? '',
      m.isLiving ? 'Còn sống' : 'Đã mất',
      m.deathYear ?? '',
      m.lunarMemorialDate ?? '',
      m.isClanMemorial ? 'Có' : 'Không',
      m.province ?? '',
      m.hometown ?? '',
      m.burialPlace ?? '',
      m.occupation ?? '',
      m.fatherId ?? '',
      m.motherId ?? '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  // UTF-8 BOM for Microsoft Excel Vietnamese compatibility
  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

function formatGedcomName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return fullName.trim();
  const surname = parts[0];
  const rest = parts.slice(1).join(' ');
  return `${rest} /${surname}/`;
}

export function exportGenealogyToGedcom(
  members: Member[],
  marriages: Marriage[],
  clanName = 'Đinh Xuân Tộc Phả'
): string {
  const active = getActiveMembers(members);
  const activeSet = new Set(active.map((m) => m.id));
  const lines: string[] = [
    '0 HEAD',
    '1 SOUR DINH_XUAN_TOC_PHA',
    '2 VERS 4.2',
    `2 NAME ${clanName}`,
    '1 GEDC',
    '2 VERS 5.5.1',
    '2 FORM LINEAGE-LINKED',
    '1 CHAR UTF-8',
    `1 DATE ${new Date().toISOString().slice(0, 10)}`,
  ];

  interface FamRecord {
    famId: string;
    husbId?: string;
    wifeId?: string;
    marriageYear?: number;
    childIds: string[];
  }

  const famByPairKey = new Map<string, FamRecord>();
  const famsByMember = new Map<string, string[]>();
  const famcByMember = new Map<string, string>();
  let famCounter = 1;

  const ensureFam = (husbId?: string, wifeId?: string, marriageYear?: number): FamRecord => {
    const h = husbId && activeSet.has(husbId) ? husbId : undefined;
    const w = wifeId && activeSet.has(wifeId) ? wifeId : undefined;
    const key = `${h ?? ''}::${w ?? ''}`;
    let fam = famByPairKey.get(key);
    if (!fam) {
      fam = {
        famId: `F${String(famCounter++).padStart(4, '0')}`,
        husbId: h,
        wifeId: w,
        marriageYear,
        childIds: [],
      };
      famByPairKey.set(key, fam);
      if (h) {
        const list = famsByMember.get(h) ?? [];
        if (!list.includes(fam.famId)) list.push(fam.famId);
        famsByMember.set(h, list);
      }
      if (w) {
        const list = famsByMember.get(w) ?? [];
        if (!list.includes(fam.famId)) list.push(fam.famId);
        famsByMember.set(w, list);
      }
    } else if (!fam.marriageYear && marriageYear) {
      fam.marriageYear = marriageYear;
    }
    return fam;
  };

  for (const mr of marriages) {
    if (activeSet.has(mr.husbandId) && activeSet.has(mr.wifeId)) {
      ensureFam(mr.husbandId, mr.wifeId, mr.marriageYear);
    }
  }

  for (const m of active) {
    if (m.fatherId || m.motherId) {
      const fam = ensureFam(m.fatherId, m.motherId);
      if (!fam.childIds.includes(m.id)) {
        fam.childIds.push(m.id);
      }
      famcByMember.set(m.id, fam.famId);
    }
  }

  for (const m of active) {
    lines.push(`0 @I${m.id}@ INDI`);
    lines.push(`1 NAME ${formatGedcomName(m.fullName)}`);
    lines.push(`1 SEX ${m.gender === 'female' ? 'F' : 'M'}`);
    if (m.otherName) {
      lines.push(`1 NICK ${m.otherName.replace(/[\r\n]+/g, ' ')}`);
    }
    if (m.birthYear || m.birthDate || m.birthPlace) {
      lines.push('1 BIRT');
      if (m.birthDate || m.birthYear) {
        lines.push(`2 DATE ${m.birthDate || m.birthYear}`);
      }
      if (m.birthPlace || m.hometown) {
        lines.push(`2 PLAC ${(m.birthPlace || m.hometown || '').replace(/[\r\n]+/g, ' ')}`);
      }
    }
    if (!m.isLiving) {
      lines.push('1 DEAT Y');
      if (m.deathDateSolar || m.deathYear) {
        lines.push(`2 DATE ${m.deathDateSolar || m.deathYear}`);
      }
      if (m.burialPlace) {
        lines.push('1 BURI');
        lines.push(`2 PLAC ${m.burialPlace.replace(/[\r\n]+/g, ' ')}`);
      }
    }
    if (m.occupation) {
      lines.push(`1 OCCU ${m.occupation.replace(/[\r\n]+/g, ' ')}`);
    }
    const notes: string[] = [];
    if (m.branch) notes.push(`Chi: ${m.branch}`);
    if (m.lunarMemorialDate) notes.push(`Giỗ ÂL: ${m.lunarMemorialDate}`);
    if (m.biography) notes.push(m.biography.replace(/[\r\n]+/g, ' '));
    if (notes.length > 0) {
      lines.push(`1 NOTE ${notes.join(' | ').slice(0, 600)}`);
    }
    for (const famsId of famsByMember.get(m.id) ?? []) {
      lines.push(`1 FAMS @${famsId}@`);
    }
    const famcId = famcByMember.get(m.id);
    if (famcId) {
      lines.push(`1 FAMC @${famcId}@`);
    }
  }

  for (const fam of famByPairKey.values()) {
    lines.push(`0 @${fam.famId}@ FAM`);
    if (fam.husbId) lines.push(`1 HUSB @I${fam.husbId}@`);
    if (fam.wifeId) lines.push(`1 WIFE @I${fam.wifeId}@`);
    if (fam.marriageYear) {
      lines.push('1 MARR');
      lines.push(`2 DATE ${fam.marriageYear}`);
    }
    for (const childId of fam.childIds) {
      lines.push(`1 CHIL @I${childId}@`);
    }
  }

  lines.push('0 TRLR');
  return lines.join('\r\n');
}

export interface GedcomParseResult {
  members: Member[];
  marriages: Marriage[];
  warnings: string[];
}

function extractYearFromGedcomDate(raw?: string): number | undefined {
  if (!raw) return undefined;
  const match = raw.match(/\b(1[5-9]\d{2}|20\d{2}|2100)\b/);
  return match ? Number(match[1]) : undefined;
}

function cleanGedcomName(raw: string): string {
  const slashMatch = raw.match(/^(.*?)\/([^/]+)\/(.*)$/);
  if (slashMatch) {
    const given = slashMatch[1].trim();
    const surname = slashMatch[2].trim();
    const suffix = slashMatch[3].trim();
    return [surname, given, suffix].filter(Boolean).join(' ').trim();
  }
  return raw.replace(/\//g, '').trim();
}

export function parseGedcomToBundle(gedText: string): GedcomParseResult {
  const warnings: string[] = [];
  const rawLines = gedText.replace(/^\uFEFF/, '').split(/\r?\n/);

  interface RawIndi {
    xref: string;
    fullName: string;
    otherName?: string;
    gender: 'male' | 'female';
    birthDate?: string;
    birthYear?: number;
    birthPlace?: string;
    isLiving: boolean;
    deathDateSolar?: string;
    deathYear?: number;
    burialPlace?: string;
    occupation?: string;
    biography?: string;
  }

  interface RawFam {
    xref: string;
    husbXref?: string;
    wifeXref?: string;
    marriageYear?: number;
    childXrefs: string[];
  }

  const indis = new Map<string, RawIndi>();
  const fams = new Map<string, RawFam>();

  let currentType: 'INDI' | 'FAM' | null = null;
  let currentKey = '';
  let currentSubTag = '';

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const m = trimmed.match(/^(\d+)\s+(?:(@[^@]+@)\s+)?([A-Z0-9_]+)(?:\s+(.*))?$/);
    if (!m) continue;
    const level = Number(m[1]);
    const xref = m[2];
    const tag = m[3];
    const value = (m[4] ?? '').trim();

    if (level === 0) {
      currentSubTag = '';
      if (xref && tag === 'INDI') {
        currentType = 'INDI';
        currentKey = xref;
        indis.set(xref, {
          xref,
          fullName: '',
          gender: 'male',
          isLiving: true,
        });
      } else if (xref && tag === 'FAM') {
        currentType = 'FAM';
        currentKey = xref;
        fams.set(xref, { xref, childXrefs: [] });
      } else {
        currentType = null;
        currentKey = '';
      }
      continue;
    }

    if (currentType === 'INDI' && currentKey) {
      const indi = indis.get(currentKey);
      if (!indi) continue;
      if (level === 1) {
        currentSubTag = tag;
        if (tag === 'NAME' && !indi.fullName) {
          indi.fullName = cleanGedcomName(value);
        } else if (tag === 'NICK') {
          indi.otherName = value;
        } else if (tag === 'SEX') {
          indi.gender = value.toUpperCase() === 'F' ? 'female' : 'male';
        } else if (tag === 'DEAT') {
          indi.isLiving = false;
        } else if (tag === 'OCCU') {
          indi.occupation = value;
        } else if (tag === 'NOTE') {
          indi.biography = indi.biography ? `${indi.biography}\n${value}` : value;
        }
      } else if (level === 2) {
        if (currentSubTag === 'BIRT' && tag === 'DATE') {
          indi.birthDate = value;
          indi.birthYear = extractYearFromGedcomDate(value);
        } else if (currentSubTag === 'BIRT' && tag === 'PLAC') {
          indi.birthPlace = value;
        } else if (currentSubTag === 'DEAT' && tag === 'DATE') {
          indi.isLiving = false;
          indi.deathDateSolar = value;
          indi.deathYear = extractYearFromGedcomDate(value);
        } else if (currentSubTag === 'BURI' && tag === 'PLAC') {
          indi.burialPlace = value;
        }
      }
    } else if (currentType === 'FAM' && currentKey) {
      const fam = fams.get(currentKey);
      if (!fam) continue;
      if (level === 1) {
        currentSubTag = tag;
        if (tag === 'HUSB') fam.husbXref = value;
        else if (tag === 'WIFE') fam.wifeXref = value;
        else if (tag === 'CHIL') fam.childXrefs.push(value);
      } else if (level === 2 && currentSubTag === 'MARR' && tag === 'DATE') {
        fam.marriageYear = extractYearFromGedcomDate(value);
      }
    }
  }

  // Map XREFs to clean IDs
  const xrefToMemberId = new Map<string, string>();
  let idx = 1;
  for (const [xref] of indis.entries()) {
    const rawCore = xref.replace(/^@I?/, '').replace(/@$/, '');
    const clean = sanitizeId(rawCore || `GED_${String(idx).padStart(4, '0')}`);
    xrefToMemberId.set(xref, clean);
    idx++;
  }

  const memberMap = new Map<string, Member>();
  for (const [xref, indi] of indis.entries()) {
    const id = xrefToMemberId.get(xref)!;
    const fullName = indi.fullName.trim();
    if (fullName.length < 2) {
      warnings.push(`Bỏ qua bản ghi ${xref} vì thiếu họ tên hợp lệ.`);
      continue;
    }
    memberMap.set(id, {
      id,
      fullName,
      otherName: indi.otherName,
      gender: indi.gender,
      generation: 1,
      branch: 'Đinh Xuân',
      birthDate: indi.birthDate,
      birthYear: indi.birthYear,
      birthPlace: indi.birthPlace,
      isLiving: indi.isLiving,
      deathDateSolar: indi.deathDateSolar,
      deathYear: indi.deathYear,
      burialPlace: indi.burialPlace,
      occupation: indi.occupation,
      biography: indi.biography,
      spouseIds: [],
      visibility: 'public',
      version: 1,
    });
  }

  const marriages: Marriage[] = [];
  let mrIdx = 1;

  for (const fam of fams.values()) {
    const husbId = fam.husbXref ? xrefToMemberId.get(fam.husbXref) : undefined;
    const wifeId = fam.wifeXref ? xrefToMemberId.get(fam.wifeXref) : undefined;
    const husb = husbId ? memberMap.get(husbId) : undefined;
    const wife = wifeId ? memberMap.get(wifeId) : undefined;

    if (husb && wife) {
      if (!husb.spouseIds.includes(wife.id)) husb.spouseIds.push(wife.id);
      if (!wife.spouseIds.includes(husb.id)) wife.spouseIds.push(husb.id);
      marriages.push({
        id: sanitizeId(`HN_GED_${String(mrIdx++).padStart(4, '0')}`),
        husbandId: husb.id,
        wifeId: wife.id,
        status: 'married',
        marriageYear: fam.marriageYear,
        order: 1,
        visibility: 'public',
      });
    }

    for (const childXref of fam.childXrefs) {
      const childId = xrefToMemberId.get(childXref);
      const child = childId ? memberMap.get(childId) : undefined;
      if (!child) continue;
      if (husb && !child.fatherId) child.fatherId = husb.id;
      if (wife && !child.motherId) child.motherId = wife.id;
    }
  }

  // Compute generation via BFS from root ancestors
  const childrenByParent = new Map<string, string[]>();
  const roots: string[] = [];
  for (const m of memberMap.values()) {
    if (!m.fatherId && !m.motherId) {
      roots.push(m.id);
    }
    if (m.fatherId) {
      const list = childrenByParent.get(m.fatherId) ?? [];
      list.push(m.id);
      childrenByParent.set(m.fatherId, list);
    }
    if (m.motherId) {
      const list = childrenByParent.get(m.motherId) ?? [];
      list.push(m.id);
      childrenByParent.set(m.motherId, list);
    }
  }

  const visited = new Set<string>();
  const queue: Array<{ id: string; gen: number }> = roots.map((id) => ({ id, gen: 1 }));
  while (queue.length > 0) {
    const { id, gen } = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const m = memberMap.get(id);
    if (!m) continue;
    m.generation = Math.min(30, Math.max(1, gen));
    for (const childId of childrenByParent.get(id) ?? []) {
      if (!visited.has(childId)) {
        queue.push({ id: childId, gen: gen + 1 });
      }
    }
  }

  return {
    members: [...memberMap.values()],
    marriages,
    warnings,
  };
}

// ============================================================================
// 5. THỐNG KÊ PHÂN NHÁNH GIA ĐÌNH CHUẨN PHỤ HỆ — BẤT BIẾN #14
// ============================================================================

export interface PatrilinealBranchBucket {
  id: string;
  title: string;
  subtitle: string;
  kind: 'ancestor' | 'branch' | 'unconnected';
  founderId?: string;
  members: Member[];
  livingCount: number;
  deceasedCount: number;
}

export interface PatrilinealBranchReport {
  buckets: PatrilinealBranchBucket[];
  totalActive: number;
  accountedTotal: number;
  invariantPassed: boolean;
}

/**
 * Mirrors legacy AdminOps.gs `computePatrilinealBranches_`:
 * Partitions ALL active members into disjoint sets:
 *   1. Deceased founding patriarchs (Đời gốc) + their spouses
 *   2. Each patrilineal sub-branch rooted at the founder's children (descendants + spouses)
 *   3. Chưa nối cây (any remaining disconnected profiles)
 * Strictly satisfies Invariant #14: sum(bucket.members.length) === totalActive.
 */
export function computePatrilinealBranches(
  members: Member[],
  marriages: Marriage[],
  lineageMap: Record<string, LineageInfo>
): PatrilinealBranchReport {
  const active = getActiveMembers(members);
  const byId = new Map(active.map((m) => [m.id, m]));
  const assigned = new Set<string>();

  // Build quick spouse adjacency & children adjacency
  const spouseAdj = new Map<string, Set<string>>();
  const addSpouseEdge = (a?: string, b?: string) => {
    if (!a || !b || a === b || !byId.has(a) || !byId.has(b)) return;
    if (!spouseAdj.has(a)) spouseAdj.set(a, new Set());
    if (!spouseAdj.has(b)) spouseAdj.set(b, new Set());
    spouseAdj.get(a)!.add(b);
    spouseAdj.get(b)!.add(a);
  };
  for (const m of active) {
    for (const sid of m.spouseIds) addSpouseEdge(m.id, sid);
  }
  for (const mr of marriages) {
    addSpouseEdge(mr.husbandId, mr.wifeId);
  }

  const childrenByParent = new Map<string, Member[]>();
  for (const m of active) {
    if (m.fatherId && byId.has(m.fatherId)) {
      const list = childrenByParent.get(m.fatherId) ?? [];
      list.push(m);
      childrenByParent.set(m.fatherId, list);
    }
    if (m.motherId && byId.has(m.motherId)) {
      const list = childrenByParent.get(m.motherId) ?? [];
      list.push(m);
      childrenByParent.set(m.motherId, list);
    }
  }

  // Locate founding patriarch(s): blood Đinh Xuân with earliest generation and no active father
  const bloodRoots = active
    .filter((m) => {
      const info = lineageMap[m.id];
      const isBlood = info ? info.isBloodDinhXuan : true;
      return isBlood && (!m.fatherId || !byId.has(m.fatherId));
    })
    .sort((a, b) => {
      const gA = lineageMap[a.id]?.effectiveDoi ?? a.generation;
      const gB = lineageMap[b.id]?.effectiveDoi ?? b.generation;
      if (gA !== gB) return gA - gB;
      return (a.birthYear ?? 9999) - (b.birthYear ?? 9999);
    });

  const minRootGen =
    bloodRoots.length > 0
      ? Math.min(...bloodRoots.map((r) => lineageMap[r.id]?.effectiveDoi ?? r.generation))
      : 1;
  const primaryFounders = bloodRoots.filter(
    (r) => (lineageMap[r.id]?.effectiveDoi ?? r.generation) === minRootGen
  );

  const buckets: PatrilinealBranchBucket[] = [];

  // Bucket 1: Founding Ancestors (Tổ tiên đời gốc đã khuất + phối ngẫu)
  const ancestorGroup: Member[] = [];
  const branchHeadCandidates: Member[] = [];

  for (const founder of primaryFounders) {
    if (!assigned.has(founder.id)) {
      assigned.add(founder.id);
      ancestorGroup.push(founder);
    }
    for (const spId of spouseAdj.get(founder.id) ?? []) {
      const sp = byId.get(spId);
      if (sp && !assigned.has(sp.id)) {
        assigned.add(sp.id);
        ancestorGroup.push(sp);
      }
    }
    const kids = (childrenByParent.get(founder.id) ?? [])
      .filter((k) => !assigned.has(k.id))
      .sort((a, b) => (a.birthOrder ?? 99) - (b.birthOrder ?? 99) || (a.birthYear ?? 9999) - (b.birthYear ?? 9999));
    for (const k of kids) {
      if (!branchHeadCandidates.some((x) => x.id === k.id)) {
        branchHeadCandidates.push(k);
      }
    }
  }

  if (ancestorGroup.length > 0) {
    buckets.push({
      id: 'ANCESTOR_ROOT',
      title: `Tổ tiên đời gốc (Đời ${minRootGen})`,
      subtitle: ancestorGroup.map((m) => m.fullName).slice(0, 2).join(' & '),
      kind: 'ancestor',
      founderId: primaryFounders[0]?.id,
      members: ancestorGroup,
      livingCount: ancestorGroup.filter((m) => m.isLiving).length,
      deceasedCount: ancestorGroup.filter((m) => !m.isLiving).length,
    });
  }

  // Bucket 2..N: Pass 1 — Patrilineal bloodline descendants ONLY (prevents cross-branch marriage theft)
  const branchEntries: Array<{ head: Member; members: Member[] }> = [];

  for (const head of branchHeadCandidates) {
    if (assigned.has(head.id)) continue;
    const branchMembers: Member[] = [];
    const queue: Member[] = [head];
    assigned.add(head.id);

    while (queue.length > 0) {
      const cur = queue.shift()!;
      branchMembers.push(cur);

      // Prefer patrilineal children (fatherId) first, then maternal children
      const kids = (childrenByParent.get(cur.id) ?? []).sort((a, b) => {
        const aPat = a.fatherId === cur.id ? 0 : 1;
        const bPat = b.fatherId === cur.id ? 0 : 1;
        return aPat - bPat;
      });
      for (const kid of kids) {
        if (!assigned.has(kid.id)) {
          assigned.add(kid.id);
          queue.push(kid);
        }
      }
    }

    branchEntries.push({ head, members: branchMembers });
  }

  // Pass 2 — Attach unassigned spouses (dâu / rể) cleanly to their spouse's branch
  for (const entry of branchEntries) {
    const snapshot = [...entry.members];
    for (const member of snapshot) {
      for (const spId of spouseAdj.get(member.id) ?? []) {
        const sp = byId.get(spId);
        if (sp && !assigned.has(sp.id)) {
          assigned.add(sp.id);
          entry.members.push(sp);
        }
      }
    }

    const head = entry.head;
    buckets.push({
      id: `BRANCH_${head.id}`,
      title:
        head.branch && head.branch !== 'Tổ đường'
          ? `${head.branch} · ${head.fullName}`
          : `Nhánh ${head.fullName}`,
      subtitle: `Đời ${lineageMap[head.id]?.effectiveDoi ?? head.generation} · Khởi nhánh ${head.fullName}`,
      kind: 'branch',
      founderId: head.id,
      members: entry.members,
      livingCount: entry.members.filter((m) => m.isLiving).length,
      deceasedCount: entry.members.filter((m) => !m.isLiving).length,
    });
  }

  // Final Bucket: Unconnected / Chưa nối cây (ensures 100% Invariant #14!)
  const unconnected = active.filter((m) => !assigned.has(m.id));
  if (unconnected.length > 0) {
    buckets.push({
      id: 'UNCONNECTED',
      title: 'Chưa nối cây / Hồ sơ độc lập',
      subtitle: 'Hồ sơ chưa liên kết trực tiếp về Tổ đường',
      kind: 'unconnected',
      members: unconnected,
      livingCount: unconnected.filter((m) => m.isLiving).length,
      deceasedCount: unconnected.filter((m) => !m.isLiving).length,
    });
  }

  const accountedTotal = buckets.reduce((sum, b) => sum + b.members.length, 0);

  return {
    buckets,
    totalActive: active.length,
    accountedTotal,
    invariantPassed: accountedTotal === active.length,
  };
}

// ============================================================================
// 6. SLIDE TIN VUI & SỰ KIỆN SẮP TỚI TRÊN TRANG CHỦ
// ============================================================================

export interface HomeAlertSlide {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  kind: 'clan_memorial' | 'memorial' | 'event' | 'longevity';
  relatedMemberId?: string;
}

export function buildHomeAlertSlides(
  events: ClanEvent[],
  members: Member[],
  referenceYear = new Date().getFullYear()
): HomeAlertSlide[] {
  const slides: HomeAlertSlide[] = [];
  const active = getActiveMembers(members);

  // 1. Clan Memorials & Events
  for (const ev of events) {
    const dateLabel =
      ev.calendarType === 'solar'
        ? ev.solarDate || `${String(ev.day).padStart(2, '0')}/${String(ev.month).padStart(2, '0')} DL`
        : ev.lunarDate || `${String(ev.day).padStart(2, '0')}/${String(ev.month).padStart(2, '0')} ÂL`;

    slides.push({
      id: `EV_${ev.id}`,
      badge:
        ev.category === 'CLAN_MEMORIAL'
          ? 'Lễ Giỗ Tổ'
          : ev.category === 'MEMORIAL'
            ? 'Ngày Giỗ'
            : ev.category === 'BIRTHDAY'
              ? 'Mừng Thọ / Sinh nhật'
              : 'Sự kiện họ',
      title: `${ev.title} (${dateLabel})`,
      subtitle: ev.location || ev.description || 'Sự kiện thường niên dòng họ Đinh Xuân',
      kind:
        ev.category === 'CLAN_MEMORIAL'
          ? 'clan_memorial'
          : ev.category === 'MEMORIAL'
            ? 'memorial'
            : ev.category === 'BIRTHDAY'
              ? 'longevity'
              : 'event',
      relatedMemberId: ev.relatedMemberId,
    });
  }

  // 2. Living Elders 80+ (Tin vui Mừng thọ)
  const elders = active
    .filter((m) => m.isLiving && m.birthYear && referenceYear - m.birthYear >= 75)
    .sort((a, b) => (a.birthYear ?? 9999) - (b.birthYear ?? 9999))
    .slice(0, 3);

  for (const elder of elders) {
    const age = referenceYear - (elder.birthYear ?? referenceYear);
    slides.push({
      id: `ELDER_${elder.id}`,
      badge: 'Mừng Thọ Cao niên',
      title: `Chúc thọ ${elder.fullName} — ${age} tuổi`,
      subtitle: `${elder.branch} · Sinh năm ${elder.birthYear}${elder.province ? ` · ${elder.province}` : ''}`,
      kind: 'longevity',
      relatedMemberId: elder.id,
    });
  }

  return slides.slice(0, 10);
}

// ============================================================================
// 7. ĐỊNH DẠNG VĂN BẢN LỊCH SỬ GIÀU NGỮ NGHĨA ([[ID|Tên]] & **đậm**)
// ============================================================================

export interface ChronicleRichSegment {
  type: 'text' | 'bold' | 'member';
  text: string;
  memberId?: string;
}

/**
 * Safely parses legacy LichSu rich tokens without innerHTML:
 * - `[[DX-01-001|Đinh Xuân Phúc]]` -> clickable member reference
 * - `**in đậm**` -> emphasized text
 */
export function parseChronicleRichSegments(paragraph: string): ChronicleRichSegment[] {
  const segments: ChronicleRichSegment[] = [];
  const regex = /(\[\[([a-zA-Z0-9_-]+)\|([^\]]+)\]\])|(\*\*([^*]+)\*\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(paragraph)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        text: paragraph.slice(lastIndex, match.index),
      });
    }
    if (match[1]) {
      segments.push({
        type: 'member',
        memberId: match[2],
        text: match[3],
      });
    } else if (match[4]) {
      segments.push({
        type: 'bold',
        text: match[5],
      });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < paragraph.length) {
    segments.push({
      type: 'text',
      text: paragraph.slice(lastIndex),
    });
  }

  return segments.length > 0 ? segments : [{ type: 'text', text: paragraph }];
}
