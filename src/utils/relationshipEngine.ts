import type {
  Gender,
  LineageInfo,
  Marriage,
  MarriageStatus,
  Member,
  ParentRelationType,
} from '../types/genealogy';
import { getChildren, getMemberById, getMemberMarriages } from './genealogy';
import {
  resolveEffectiveMemberBranch,
  resolveEffectiveMemberGeneration,
} from './memberFormTools';
import { sanitizeId, validateMemberGraphIntegrity } from './validation';

// ============================================================================
// Unified GAS-Parity Relationship Linking, Unlinking & Prefilled Relative Engine
// ============================================================================

export type RelativeCreationRole = 'child' | 'father' | 'mother' | 'spouse' | 'sibling';

export interface RelativeCreationDraft {
  role: RelativeCreationRole;
  anchorMemberId: string;
  anchorMemberName: string;
  suggestedGender: Gender;
  suggestedGeneration: number;
  suggestedBranch: string;
  suggestedBirthOrder?: number;
  suggestedFatherId?: string;
  suggestedMotherId?: string;
  suggestedSpouseId?: string;
  /** When creating a father/mother for anchor, links anchor after creation */
  attachAsParentOfId?: string;
  attachAsParentRole?: 'father' | 'mother';
}

/**
 * Computes an accurate, GAS-style prefilled draft when adding a new relative
 * directly from an existing member's profile (Child, Father, Mother, Spouse, Sibling).
 */
export function buildNewRelativeDraft(
  anchor: Member,
  role: RelativeCreationRole,
  members: Member[],
  marriages: Marriage[],
  lineageMap?: Record<string, LineageInfo>
): RelativeCreationDraft {
  const activeMembers = members.filter((m) => !m.isDeleted);
  const existingChildren = getChildren(anchor.id, activeMembers);
  const anchorMarriages = getMemberMarriages(anchor, activeMembers, marriages);
  const anchorGen = resolveEffectiveMemberGeneration(anchor, lineageMap);
  const anchorBranch =
    resolveEffectiveMemberBranch(anchor, lineageMap) || 'Đinh Xuân';

  if (role === 'child') {
    // Auto-fill the other parent if anchor has an active marriage
    const primaryInfo =
      anchorMarriages.find(
        (info) => info.marriage.status === 'married' || info.marriage.status === 'first_wife'
      ) ?? anchorMarriages[0];
    const otherParent = primaryInfo?.spouse;

    const maxBirthOrder = existingChildren.reduce(
      (max, c) => Math.max(max, c.birthOrder ?? 0),
      0
    );

    const fatherRef =
      anchor.gender === 'male'
        ? anchor
        : otherParent?.gender === 'male'
          ? otherParent
          : undefined;
    const childBranch =
      (fatherRef ? resolveEffectiveMemberBranch(fatherRef, lineageMap) : '') ||
      anchorBranch;
    const childBaseGen = fatherRef
      ? resolveEffectiveMemberGeneration(fatherRef, lineageMap)
      : anchorGen;

    return {
      role,
      anchorMemberId: anchor.id,
      anchorMemberName: anchor.fullName,
      suggestedGender: 'male',
      suggestedGeneration: Math.min(30, childBaseGen + 1),
      suggestedBranch: childBranch,
      suggestedBirthOrder: Math.max(existingChildren.length, maxBirthOrder) + 1,
      suggestedFatherId:
        anchor.gender === 'male'
          ? anchor.id
          : otherParent?.gender === 'male'
            ? otherParent.id
            : undefined,
      suggestedMotherId:
        anchor.gender === 'female'
          ? anchor.id
          : otherParent?.gender === 'female'
            ? otherParent.id
            : undefined,
    };
  }

  if (role === 'father') {
    return {
      role,
      anchorMemberId: anchor.id,
      anchorMemberName: anchor.fullName,
      suggestedGender: 'male',
      suggestedGeneration: Math.max(1, anchorGen - 1),
      suggestedBranch: anchorBranch,
      suggestedSpouseId: anchor.motherId || undefined,
      attachAsParentOfId: anchor.id,
      attachAsParentRole: 'father',
    };
  }

  if (role === 'mother') {
    return {
      role,
      anchorMemberId: anchor.id,
      anchorMemberName: anchor.fullName,
      suggestedGender: 'female',
      suggestedGeneration: Math.max(1, anchorGen - 1),
      suggestedBranch: anchorBranch,
      suggestedSpouseId: anchor.fatherId || undefined,
      attachAsParentOfId: anchor.id,
      attachAsParentRole: 'mother',
    };
  }

  if (role === 'spouse') {
    return {
      role,
      anchorMemberId: anchor.id,
      anchorMemberName: anchor.fullName,
      suggestedGender: anchor.gender === 'male' ? 'female' : 'male',
      suggestedGeneration: anchorGen,
      suggestedBranch: anchorBranch,
      suggestedSpouseId: anchor.id,
    };
  }

  // Sibling: share father & mother, increment birthOrder
  const siblings = activeMembers.filter(
    (m) =>
      m.id !== anchor.id &&
      ((anchor.fatherId && m.fatherId === anchor.fatherId) ||
        (anchor.motherId && m.motherId === anchor.motherId))
  );
  const allSiblings = [anchor, ...siblings];
  const maxOrder = allSiblings.reduce(
    (max, m) => Math.max(max, m.birthOrder ?? 0),
    0
  );
  return {
    role: 'sibling',
    anchorMemberId: anchor.id,
    anchorMemberName: anchor.fullName,
    suggestedGender: 'male',
    suggestedGeneration: anchorGen,
    suggestedBranch: anchorBranch,
    suggestedBirthOrder: Math.max(allSiblings.length, maxOrder) + 1,
    suggestedFatherId: anchor.fatherId || undefined,
    suggestedMotherId: anchor.motherId || undefined,
  };
}

export interface RelationPlanResult {
  ok: boolean;
  error?: string;
  updatedMembers: Member[];
  upsertedMarriages: Marriage[];
  removedMarriageIds: string[];
  summaryNote: string;
}

/**
 * Atomically links an existing parent (father or mother) to an existing child,
 * enforcing gender correctness, cycle prevention, and age gap sanity via
 * `validateMemberGraphIntegrity`.
 */
export function planLinkParentChild(
  parentId: string,
  childId: string,
  parentRole: 'father' | 'mother',
  members: Member[],
  marriages: Marriage[],
  relationType: ParentRelationType = 'ruot',
  options?: { allowReplaceExistingParent?: boolean }
): RelationPlanResult {
  const parent = members.find((m) => m.id === parentId && !m.isDeleted);
  const child = members.find((m) => m.id === childId && !m.isDeleted);

  if (!parent || !child) {
    return {
      ok: false,
      error: 'Không tìm thấy hồ sơ Cha/Mẹ hoặc Con hợp lệ để liên kết.',
      updatedMembers: [],
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: '',
    };
  }

  if (parent.id === child.id) {
    return {
      ok: false,
      error: 'Không thể liên kết một thành viên làm Cha/Mẹ của chính mình.',
      updatedMembers: [],
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: '',
    };
  }

  // Prevent accidentally overwriting an already-assigned different father/mother
  const existingParentId = parentRole === 'father' ? child.fatherId : child.motherId;
  if (
    existingParentId &&
    existingParentId !== parent.id &&
    !options?.allowReplaceExistingParent
  ) {
    const existingParent = members.find((m) => m.id === existingParentId && !m.isDeleted);
    if (existingParent) {
      const roleLabel = parentRole === 'father' ? 'Cha' : 'Mẹ';
      return {
        ok: false,
        error: `"${child.fullName}" hiện đã gắn ${roleLabel} là "${existingParent.fullName}". Hãy gỡ ${roleLabel} cũ trước hoặc xác nhận thay thế nếu muốn đổi.`,
        updatedMembers: [],
        upsertedMarriages: [],
        removedMarriageIds: [],
        summaryNote: '',
      };
    }
  }

  const nextChild: Member = {
    ...child,
    ...(parentRole === 'father'
      ? { fatherId: parent.id, fatherRelation: relationType }
      : { motherId: parent.id, motherRelation: relationType }),
    version: (child.version ?? 1) + 1,
  };

  const check = validateMemberGraphIntegrity(nextChild, members, {
    isEdit: true,
    spouseIds: nextChild.spouseIds,
  });
  if (!check.valid) {
    const firstErr = Object.values(check.errors)[0] || 'Quan hệ vi phạm toàn vẹn đồ thị gia phả.';
    return {
      ok: false,
      error: firstErr,
      updatedMembers: [],
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: '',
    };
  }

  return {
    ok: true,
    updatedMembers: [nextChild],
    upsertedMarriages: [],
    removedMarriageIds: [],
    summaryNote: `Liên kết ${parentRole === 'father' ? 'Cha' : 'Mẹ'} (${parent.fullName}) ↔ Con (${child.fullName})`,
  };
}

/**
 * Cleanly unlinks a parent↔child relation without deleting either member.
 */
export function planUnlinkParentChild(
  childId: string,
  parentRole: 'father' | 'mother',
  members: Member[]
): RelationPlanResult {
  const child = members.find((m) => m.id === childId && !m.isDeleted);
  if (!child) {
    return {
      ok: false,
      error: 'Không tìm thấy hồ sơ thành viên cần gỡ liên kết.',
      updatedMembers: [],
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: '',
    };
  }

  const prevParentId = parentRole === 'father' ? child.fatherId : child.motherId;
  if (!prevParentId) {
    return {
      ok: false,
      error: `Hồ sơ này hiện chưa liên kết ${parentRole === 'father' ? 'Cha' : 'Mẹ'}.`,
      updatedMembers: [],
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: '',
    };
  }

  const prevParent = members.find((m) => m.id === prevParentId);
  const nextChild: Member = {
    ...child,
    ...(parentRole === 'father'
      ? { fatherId: undefined, fatherRelation: undefined }
      : { motherId: undefined, motherRelation: undefined }),
    version: (child.version ?? 1) + 1,
  };

  return {
    ok: true,
    updatedMembers: [nextChild],
    upsertedMarriages: [],
    removedMarriageIds: [],
    summaryNote: `Gỡ liên kết ${parentRole === 'father' ? 'Cha' : 'Mẹ'} (${prevParent?.fullName ?? prevParentId}) khỏi ${child.fullName}`,
  };
}

export function validateMarriageYears(
  marriageYear?: number,
  divorceYear?: number,
  nowYear: number = new Date().getFullYear()
): string | null {
  const maxYear = nowYear + 1;
  if (marriageYear !== undefined) {
    if (!Number.isInteger(marriageYear) || marriageYear < 1700 || marriageYear > maxYear) {
      return `Năm kết hôn (${marriageYear}) không hợp lệ — chỉ chấp nhận từ 1700 đến ${maxYear}.`;
    }
  }
  if (divorceYear !== undefined) {
    if (!Number.isInteger(divorceYear) || divorceYear < 1700 || divorceYear > maxYear) {
      return `Năm ly hôn (${divorceYear}) không hợp lệ — chỉ chấp nhận từ 1700 đến ${maxYear}.`;
    }
  }
  if (marriageYear !== undefined && divorceYear !== undefined && divorceYear < marriageYear) {
    return 'Năm ly hôn không được nhỏ hơn năm kết hôn.';
  }
  return null;
}

/**
 * Atomically links two existing members in a Marriage record and updates BOTH
 * members' `spouseIds` arrays bidirectionally (with direct-bloodline & duplicate checks).
 */
export function planLinkSpouseMarriage(
  memberAId: string,
  memberBId: string,
  members: Member[],
  marriages: Marriage[],
  details?: {
    status?: MarriageStatus;
    marriageYear?: number;
    divorceYear?: number;
    order?: number;
    note?: string;
  }
): RelationPlanResult {
  const yearErr = validateMarriageYears(details?.marriageYear, details?.divorceYear);
  if (yearErr) {
    return {
      ok: false,
      error: yearErr,
      updatedMembers: [],
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: '',
    };
  }
  const a = members.find((m) => m.id === memberAId && !m.isDeleted);
  const b = members.find((m) => m.id === memberBId && !m.isDeleted);

  if (!a || !b) {
    return {
      ok: false,
      error: 'Không tìm thấy đủ hai hồ sơ để tạo liên kết hôn nhân.',
      updatedMembers: [],
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: '',
    };
  }

  if (a.id === b.id) {
    return {
      ok: false,
      error: 'Không thể kết hôn với chính mình.',
      updatedMembers: [],
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: '',
    };
  }

  // Prevent direct parent-child marriage
  if (
    a.fatherId === b.id ||
    a.motherId === b.id ||
    b.fatherId === a.id ||
    b.motherId === a.id
  ) {
    return {
      ok: false,
      error: 'Không thể tạo quan hệ hôn nhân giữa Cha/Mẹ và Con.',
      updatedMembers: [],
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: '',
    };
  }

  // Prevent sibling-to-sibling marriage (sharing fatherId or motherId)
  if (
    (a.fatherId && a.fatherId === b.fatherId) ||
    (a.motherId && a.motherId === b.motherId)
  ) {
    return {
      ok: false,
      error: `Không thể tạo quan hệ hôn nhân giữa anh/chị/em cùng Cha/Mẹ (${a.fullName} và ${b.fullName}).`,
      updatedMembers: [],
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: '',
    };
  }

  // Prevent duplicate marriage between the same pair
  const existingPair = marriages.find(
    (mr) =>
      (mr.husbandId === a.id && mr.wifeId === b.id) ||
      (mr.husbandId === b.id && mr.wifeId === a.id)
  );
  if (existingPair) {
    return {
      ok: false,
      error: `Hai thành viên ${a.fullName} và ${b.fullName} đã có liên kết hôn nhân (${existingPair.id}).`,
      updatedMembers: [],
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: '',
    };
  }

  const husbandId = a.gender === 'male' ? a.id : b.gender === 'male' ? b.id : a.id;
  const wifeId = husbandId === a.id ? b.id : a.id;
  const existingForA = getMemberMarriages(a, members, marriages);

  const newMarriage: Marriage = {
    id: sanitizeId(`HN_${Date.now().toString(36).toUpperCase()}`),
    husbandId,
    wifeId,
    status: details?.status ?? 'married',
    marriageYear: details?.marriageYear,
    divorceYear: details?.divorceYear,
    order: details?.order ?? existingForA.length + 1,
    note: details?.note?.trim() || undefined,
    visibility: 'public',
  };

  const nextA: Member = {
    ...a,
    spouseIds: Array.from(new Set([...(a.spouseIds ?? []), b.id])),
    version: (a.version ?? 1) + 1,
  };
  const nextB: Member = {
    ...b,
    spouseIds: Array.from(new Set([...(b.spouseIds ?? []), a.id])),
    version: (b.version ?? 1) + 1,
  };

  // Validate graph integrity on updated spouseIds
  const checkA = validateMemberGraphIntegrity(nextA, members, {
    isEdit: true,
    spouseIds: nextA.spouseIds,
  });
  if (!checkA.valid) {
    return {
      ok: false,
      error: Object.values(checkA.errors)[0] || 'Liên kết hôn nhân không hợp lệ.',
      updatedMembers: [],
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: '',
    };
  }

  return {
    ok: true,
    updatedMembers: [nextA, nextB],
    upsertedMarriages: [newMarriage],
    removedMarriageIds: [],
    summaryNote: `Liên kết hôn nhân ${a.fullName} ↔ ${b.fullName}`,
  };
}

/**
 * Updates metadata of an existing Marriage record (status, marriageYear, divorceYear, order, note).
 */
export function planUpdateSpouseMarriage(
  marriageId: string,
  marriages: Marriage[],
  patch: {
    status: MarriageStatus;
    marriageYear?: number;
    divorceYear?: number;
    order?: number;
    note?: string;
  }
): RelationPlanResult {
  const existing = marriages.find((mr) => mr.id === marriageId);
  if (!existing) {
    return {
      ok: false,
      error: 'Không tìm thấy bản ghi hôn nhân cần cập nhật.',
      updatedMembers: [],
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: '',
    };
  }

  const yearErr = validateMarriageYears(patch.marriageYear, patch.divorceYear);
  if (yearErr) {
    return {
      ok: false,
      error: yearErr,
      updatedMembers: [],
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: '',
    };
  }

  const updated: Marriage = {
    ...existing,
    status: patch.status,
    marriageYear: patch.marriageYear,
    divorceYear: patch.divorceYear,
    order: patch.order && patch.order >= 1 ? patch.order : existing.order,
    note: patch.note?.trim() || undefined,
  };

  return {
    ok: true,
    updatedMembers: [],
    upsertedMarriages: [updated],
    removedMarriageIds: [],
    summaryNote: `Cập nhật thông tin hôn nhân (${existing.id})`,
  };
}

/**
 * Cleanly unlinks a Marriage record and removes each partner from the other's
 * `spouseIds` array bidirectionally (only when no other marriage record connects them).
 */
export function planUnlinkSpouseMarriage(
  marriageId: string,
  members: Member[],
  marriages: Marriage[],
  fallbackPair?: { memberAId: string; memberBId: string }
): RelationPlanResult {
  const target = marriages.find((mr) => mr.id === marriageId);

  // Support unlinking legacy spouseIds-only synthetic marriage records (SYN_A_B)
  if (!target && fallbackPair) {
    const a = members.find((m) => m.id === fallbackPair.memberAId);
    const b = members.find((m) => m.id === fallbackPair.memberBId);
    if (!a || !b) {
      return {
        ok: false,
        error: 'Không tìm thấy hồ sơ để gỡ liên kết hôn phối.',
        updatedMembers: [],
        upsertedMarriages: [],
        removedMarriageIds: [],
        summaryNote: '',
      };
    }
    const updatedMembers: Member[] = [];
    if ((a.spouseIds ?? []).includes(b.id)) {
      updatedMembers.push({
        ...a,
        spouseIds: (a.spouseIds ?? []).filter((id) => id !== b.id),
        version: (a.version ?? 1) + 1,
      });
    }
    if ((b.spouseIds ?? []).includes(a.id)) {
      updatedMembers.push({
        ...b,
        spouseIds: (b.spouseIds ?? []).filter((id) => id !== a.id),
        version: (b.version ?? 1) + 1,
      });
    }
    return {
      ok: true,
      updatedMembers,
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: `Gỡ liên kết hôn phối ${a.fullName} ↔ ${b.fullName}`,
    };
  }

  if (!target) {
    return {
      ok: false,
      error: 'Không tìm thấy liên kết hôn nhân cần gỡ.',
      updatedMembers: [],
      upsertedMarriages: [],
      removedMarriageIds: [],
      summaryNote: '',
    };
  }

  const remainingForPair = marriages.filter(
    (mr) =>
      mr.id !== marriageId &&
      ((mr.husbandId === target.husbandId && mr.wifeId === target.wifeId) ||
        (mr.husbandId === target.wifeId && mr.wifeId === target.husbandId))
  );

  const updatedMembers: Member[] = [];
  if (remainingForPair.length === 0) {
    const husband = members.find((m) => m.id === target.husbandId);
    const wife = members.find((m) => m.id === target.wifeId);
    if (husband && (husband.spouseIds ?? []).includes(target.wifeId)) {
      updatedMembers.push({
        ...husband,
        spouseIds: (husband.spouseIds ?? []).filter((id) => id !== target.wifeId),
        version: (husband.version ?? 1) + 1,
      });
    }
    if (wife && (wife.spouseIds ?? []).includes(target.husbandId)) {
      updatedMembers.push({
        ...wife,
        spouseIds: (wife.spouseIds ?? []).filter((id) => id !== target.husbandId),
        version: (wife.version ?? 1) + 1,
      });
    }
  }

  const hName = members.find((m) => m.id === target.husbandId)?.fullName ?? target.husbandId;
  const wName = members.find((m) => m.id === target.wifeId)?.fullName ?? target.wifeId;

  return {
    ok: true,
    updatedMembers,
    upsertedMarriages: [],
    removedMarriageIds: [marriageId],
    summaryNote: `Gỡ liên kết hôn nhân ${hName} ↔ ${wName}`,
  };
}

/**
 * Atomically links an existing member as a sibling of `anchorId` by aligning shared
 * parent references (`fatherId` / `motherId`), with full cycle & graph integrity validation.
 */
export function planLinkSibling(
  anchorId: string,
  targetSiblingId: string,
  members: Member[]
): RelationPlanResult {
  const emptyFail = (error: string): RelationPlanResult => ({
    ok: false,
    error,
    updatedMembers: [],
    upsertedMarriages: [],
    removedMarriageIds: [],
    summaryNote: '',
  });

  if (!anchorId || !targetSiblingId) {
    return emptyFail('Vui lòng chọn hồ sơ thành viên cần gắn làm anh/chị/em.');
  }
  if (anchorId === targetSiblingId) {
    return emptyFail('Không thể tự gắn bản thân làm anh/chị/em của chính mình.');
  }

  const active = members.filter((m) => !m.isDeleted);
  const anchor = active.find((m) => m.id === anchorId);
  const sibling = active.find((m) => m.id === targetSiblingId);
  if (!anchor || !sibling) {
    return emptyFail('Không tìm thấy hồ sơ thành viên cần liên kết anh/chị/em.');
  }

  // Prevent linking direct parent/child or spouses as siblings
  if (
    anchor.fatherId === sibling.id ||
    anchor.motherId === sibling.id ||
    sibling.fatherId === anchor.id ||
    sibling.motherId === anchor.id
  ) {
    return emptyFail(
      `Không thể gắn anh/chị/em vì "${sibling.fullName}" và "${anchor.fullName}" đang có quan hệ Cha/Mẹ – Con.`
    );
  }
  if (
    (anchor.spouseIds ?? []).includes(sibling.id) ||
    (sibling.spouseIds ?? []).includes(anchor.id)
  ) {
    return emptyFail(
      `Không thể gắn anh/chị/em vì "${sibling.fullName}" và "${anchor.fullName}" đang là vợ/chồng.`
    );
  }

  const alreadySharesFather = Boolean(anchor.fatherId && anchor.fatherId === sibling.fatherId);
  const alreadySharesMother = Boolean(anchor.motherId && anchor.motherId === sibling.motherId);
  if (
    (alreadySharesFather || !anchor.fatherId) &&
    (alreadySharesMother || !anchor.motherId) &&
    (alreadySharesFather || alreadySharesMother)
  ) {
    return emptyFail(`"${sibling.fullName}" đã là anh/chị/em cùng cha/mẹ với "${anchor.fullName}".`);
  }

  const anchorHasParents = Boolean(anchor.fatherId || anchor.motherId);
  const siblingHasParents = Boolean(sibling.fatherId || sibling.motherId);
  if (!anchorHasParents && !siblingHasParents) {
    return emptyFail(
      `Cả "${anchor.fullName}" và "${sibling.fullName}" đều chưa có hồ sơ Cha hoặc Mẹ. Hãy gắn Cha hoặc Mẹ cho một trong hai người trước rồi gắn anh/chị/em.`
    );
  }

  // Prevent silently overwriting conflicting existing parents on either member
  const fatherConflict = Boolean(
    anchor.fatherId && sibling.fatherId && anchor.fatherId !== sibling.fatherId
  );
  const motherConflict = Boolean(
    anchor.motherId && sibling.motherId && anchor.motherId !== sibling.motherId
  );
  if (fatherConflict || motherConflict) {
    const conflictFather = sibling.fatherId
      ? active.find((m) => m.id === sibling.fatherId)?.fullName
      : undefined;
    const conflictMother = sibling.motherId
      ? active.find((m) => m.id === sibling.motherId)?.fullName
      : undefined;
    const existingLabel = [
      conflictFather ? `Cha: ${conflictFather}` : null,
      conflictMother ? `Mẹ: ${conflictMother}` : null,
    ]
      .filter(Boolean)
      .join(', ');
    return emptyFail(
      `Không thể gắn anh/chị/em vì "${sibling.fullName}" đã gắn cha/mẹ khác (${existingLabel}). Nếu nhập nhầm trước đó, hãy gỡ cha/mẹ cũ trên hồ sơ "${sibling.fullName}" trước.`
    );
  }

  const receiver = anchorHasParents ? sibling : anchor;
  const source = anchorHasParents ? anchor : sibling;

  const nextFatherId = source.fatherId || receiver.fatherId;
  const nextMotherId = source.motherId || receiver.motherId;

  const updatedReceiver: Member = {
    ...receiver,
    fatherId: nextFatherId,
    fatherRelation: nextFatherId ? receiver.fatherRelation ?? 'ruot' : receiver.fatherRelation,
    motherId: nextMotherId,
    motherRelation: nextMotherId ? receiver.motherRelation ?? 'ruot' : receiver.motherRelation,
    generation:
      !receiver.generationOverride && source.generation
        ? source.generation
        : receiver.generation,
    version: (receiver.version ?? 1) + 1,
  };

  const graphCheck = validateMemberGraphIntegrity(updatedReceiver, active, { isEdit: true });
  if (!graphCheck.valid) {
    const firstErr = Object.values(graphCheck.errors)[0];
    return emptyFail(
      firstErr ?? 'Liên kết anh/chị/em sẽ tạo vòng lặp phả hệ không hợp lệ.'
    );
  }

  return {
    ok: true,
    updatedMembers: [updatedReceiver],
    upsertedMarriages: [],
    removedMarriageIds: [],
    summaryNote: `Gắn "${sibling.fullName}" làm anh/chị/em cùng cha/mẹ với "${anchor.fullName}"`,
  };
}

/**
 * Unlinks a sibling from the shared parent group of `anchorId` by clearing the shared
 * `fatherId` and/or `motherId` on `siblingId`.
 */
export function planUnlinkSibling(
  anchorId: string,
  siblingId: string,
  members: Member[]
): RelationPlanResult {
  const emptyFail = (error: string): RelationPlanResult => ({
    ok: false,
    error,
    updatedMembers: [],
    upsertedMarriages: [],
    removedMarriageIds: [],
    summaryNote: '',
  });

  const active = members.filter((m) => !m.isDeleted);
  const anchor = active.find((m) => m.id === anchorId);
  const sibling = active.find((m) => m.id === siblingId);
  if (!anchor || !sibling) {
    return emptyFail('Không tìm thấy hồ sơ anh/chị/em cần gỡ liên kết.');
  }

  const sharesFather = Boolean(anchor.fatherId && anchor.fatherId === sibling.fatherId);
  const sharesMother = Boolean(anchor.motherId && anchor.motherId === sibling.motherId);
  if (!sharesFather && !sharesMother) {
    return emptyFail(
      `"${sibling.fullName}" hiện không dùng chung Cha hoặc Mẹ với "${anchor.fullName}".`
    );
  }

  const updatedSibling: Member = {
    ...sibling,
    fatherId: sharesFather ? undefined : sibling.fatherId,
    fatherRelation: sharesFather ? undefined : sibling.fatherRelation,
    motherId: sharesMother ? undefined : sibling.motherId,
    motherRelation: sharesMother ? undefined : sibling.motherRelation,
    version: (sibling.version ?? 1) + 1,
  };

  return {
    ok: true,
    updatedMembers: [updatedSibling],
    upsertedMarriages: [],
    removedMarriageIds: [],
    summaryNote: `Gỡ liên kết anh/chị/em "${sibling.fullName}" khỏi cha/mẹ chung với "${anchor.fullName}"`,
  };
}

