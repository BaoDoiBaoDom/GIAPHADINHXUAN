import type { ClanEvent, Member, MemberPrivatePii } from '../types/genealogy';

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const LIMITS = {
  idMax: 64,
  fullNameMin: 2,
  fullNameMax: 120,
  otherNameMax: 120,
  surnameMax: 80,
  branchMax: 80,
  dateStrMax: 40,
  lunarDateMax: 40,
  provinceMax: 80,
  placeMax: 160,
  burialPlaceMax: 160,
  occupationMax: 120,
  careerHistoryMax: 2000,
  biographyMax: 2000,
  photoUrlMax: 220000,
  maxSpouses: 6,
  phoneMax: 40,
  emailMax: 160,
  cccdMax: 40,
  addressMax: 240,
  internalNotesMax: 2000,
  tagNameMax: 80,
  tagColorMax: 24,
  tagDescMax: 400,
  albumTitleMax: 120,
  albumDescMax: 500,
  mediaTitleMax: 160,
  mediaCaptionMax: 1000,
  mediaFaceTagsMax: 4000,
  eventTitleMax: 160,
  eventDescMax: 1000,
  noteMin: 5,
  noteMax: 1000,
} as const;

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function sanitizeId(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, LIMITS.idMax);
  return cleaned || `DX_${Date.now().toString(36).toUpperCase()}`;
}

export function clampString(value: string | undefined, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

/**
 * Allows only safe http(s) URLs (and optionally r2://, local /images/ assets, or bounded data:image/ base64).
 * Blocks javascript:, data:text/html, vbscript:, and malformed protocols.
 */
export function sanitizeExternalUrl(
  raw: string | undefined,
  options?: { allowR2?: boolean; allowLocalAsset?: boolean; allowDataImage?: boolean }
): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (
    options?.allowDataImage &&
    trimmed.length <= LIMITS.photoUrlMax &&
    /^data:image\/(webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)
  ) {
    return trimmed;
  }
  if (options?.allowR2 && /^r2:\/\/[a-zA-Z0-9._/-]+$/.test(trimmed)) {
    return trimmed;
  }
  if (
    options?.allowLocalAsset &&
    !trimmed.includes('..') &&
    /^\/(?:images|assets|src\/assets\/images)\/[a-zA-Z0-9._/-]+\.(?:jpg|jpeg|png|webp|gif|svg)$/i.test(
      trimmed
    )
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

export function isValidOptionalUrl(raw?: string): boolean {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return true;
  return sanitizeExternalUrl(trimmed, { allowLocalAsset: true, allowDataImage: true }) !== '';
}

/**
 * Checks whether `potentialAncestorId` is an ancestor of `nodeId`
 * by traversing upward through both `fatherId` and `motherId` with cycle protection.
 */
export function isAncestorOf(
  potentialAncestorId: string,
  nodeId: string,
  members: Member[]
): boolean {
  if (!potentialAncestorId || !nodeId || potentialAncestorId === nodeId) {
    return false;
  }
  const byId = new Map<string, Member>();
  for (const m of members) {
    if (!m.isDeleted) byId.set(m.id, m);
  }
  const start = byId.get(nodeId);
  if (!start) return false;

  const visited = new Set<string>([nodeId]);
  const queue: string[] = [];
  if (start.fatherId) queue.push(start.fatherId);
  if (start.motherId) queue.push(start.motherId);

  while (queue.length > 0) {
    const curId = queue.shift()!;
    if (curId === potentialAncestorId) return true;
    if (visited.has(curId)) continue;
    visited.add(curId);
    const cur = byId.get(curId);
    if (!cur) continue;
    if (cur.fatherId && !visited.has(cur.fatherId)) queue.push(cur.fatherId);
    if (cur.motherId && !visited.has(cur.motherId)) queue.push(cur.motherId);
  }
  return false;
}

export function areDirectlyRelatedByBlood(
  idA: string,
  idB: string,
  members: Member[]
): boolean {
  if (!idA || !idB) return false;
  if (idA === idB) return true;
  return isAncestorOf(idA, idB, members) || isAncestorOf(idB, idA, members);
}

export function validateMemberInput(input: Partial<Member>): ValidationResult {
  const errors: Record<string, string> = {};

  const fullName = (input.fullName ?? '').trim();
  if (fullName.length < LIMITS.fullNameMin) {
    errors.fullName = 'Họ và tên phải có ít nhất 2 ký tự.';
  } else if (fullName.length > LIMITS.fullNameMax) {
    errors.fullName = `Họ và tên tối đa ${LIMITS.fullNameMax} ký tự.`;
  }

  if (input.id !== undefined && input.id.trim().length > 0) {
    if (!ID_PATTERN.test(input.id.trim()) || input.id.trim().length > LIMITS.idMax) {
      errors.id = 'Mã thành viên chỉ gồm chữ không dấu, số, gạch dưới hoặc gạch nối (tối đa 64 ký tự).';
    }
  }

  if (input.gender !== 'male' && input.gender !== 'female') {
    errors.gender = 'Vui lòng chọn giới tính hợp lệ.';
  }

  const gen = Number(input.generation);
  if (!Number.isInteger(gen) || gen < 1 || gen > 30) {
    errors.generation = 'Đời thứ phải là số nguyên từ 1 đến 30.';
  }

  const branch = (input.branch ?? '').trim();
  if (!branch) {
    errors.branch = 'Vui lòng nhập hoặc chọn chi nhánh.';
  } else if (branch.length > LIMITS.branchMax) {
    errors.branch = `Chi nhánh tối đa ${LIMITS.branchMax} ký tự.`;
  }

  if (input.birthYear !== undefined && input.birthYear !== null) {
    const by = Number(input.birthYear);
    if (!Number.isInteger(by) || by < 1500 || by > 2100) {
      errors.birthYear = 'Năm sinh phải nằm trong khoảng 1500 – 2100.';
    }
  }

  if (!input.isLiving && input.deathYear !== undefined && input.deathYear !== null) {
    const dy = Number(input.deathYear);
    if (!Number.isInteger(dy) || dy < 1500 || dy > 2100) {
      errors.deathYear = 'Năm mất phải nằm trong khoảng 1500 – 2100.';
    } else if (input.birthYear && dy < Number(input.birthYear)) {
      errors.deathYear = 'Năm mất không được nhỏ hơn năm sinh.';
    }
  }

  if (!isValidOptionalUrl(input.photoUrl)) {
    errors.photoUrl = 'Đường dẫn ảnh đại diện phải bắt đầu bằng http:// hoặc https://.';
  }

  if (!isValidOptionalUrl(input.familyCoverUrl)) {
    errors.familyCoverUrl = 'Đường dẫn ảnh bìa gia đình phải bắt đầu bằng http:// hoặc https://.';
  }

  if ((input.careerHistory ?? '').trim().length > LIMITS.careerHistoryMax) {
    errors.careerHistory = `Quá trình công tác tối đa ${LIMITS.careerHistoryMax} ký tự.`;
  }

  if ((input.biography ?? '').trim().length > LIMITS.biographyMax) {
    errors.biography = `Tiểu sử tối đa ${LIMITS.biographyMax} ký tự.`;
  }

  if ((input.spouseIds ?? []).length > LIMITS.maxSpouses) {
    errors.spouseIds = `Tối đa ${LIMITS.maxSpouses} phối ngẫu liên kết.`;
  }

  const trimmedId = (input.id ?? '').trim();
  if (trimmedId && input.fatherId && input.fatherId.trim() === trimmedId) {
    errors.fatherId = 'Một thành viên không thể là Cha của chính mình.';
  }
  if (trimmedId && input.motherId && input.motherId.trim() === trimmedId) {
    errors.motherId = 'Một thành viên không thể là Mẹ của chính mình.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Full genealogy graph integrity check before saving a member (CRIT-05):
 * - Blocks duplicate member ID on create (including soft-deleted IDs in Trash)
 * - Blocks self-parent, identical father/mother, parent gender mismatch
 * - Blocks multi-hop ancestor-descendant cycles
 * - Blocks biologically impossible parent-child birth years (< 12 years gap)
 * - Blocks self-marriage or direct ancestor-descendant marriage
 */
export function validateMemberGraphIntegrity(
  candidate: Member,
  existingMembers: Member[],
  options: { isEdit: boolean; spouseIds?: string[] }
): ValidationResult {
  const base = validateMemberInput(candidate);
  const errors: Record<string, string> = { ...base.errors };

  const activeById = new Map<string, Member>();
  for (const m of existingMembers) {
    if (!m.isDeleted) activeById.set(m.id, m);
  }

  // 1. Duplicate ID guard on creation (checks ALL members including trash)
  if (!options.isEdit && existingMembers.some((m) => m.id === candidate.id)) {
    errors.id = `Mã thành viên "${candidate.id}" đã tồn tại trong hệ thống (kể cả thùng rác). Vui lòng dùng mã khác.`;
  }

  // 2. Self-parent & same father/mother guard
  if (candidate.fatherId && candidate.fatherId === candidate.id) {
    errors.fatherId = 'Một thành viên không thể là Cha của chính mình.';
  }
  if (candidate.motherId && candidate.motherId === candidate.id) {
    errors.motherId = 'Một thành viên không thể là Mẹ của chính mình.';
  }
  if (candidate.fatherId && candidate.motherId && candidate.fatherId === candidate.motherId) {
    errors.motherId = 'Cha và Mẹ không thể là cùng một người.';
  }

  // Build virtual graph with candidate replaced
  const virtualMembers: Member[] = [
    ...existingMembers.filter((m) => m.id !== candidate.id && !m.isDeleted),
    { ...candidate, isDeleted: false },
  ];

  // 3. Father checks: existence, gender, cycle, birth-year chronology
  if (candidate.fatherId && !errors.fatherId) {
    const father = activeById.get(candidate.fatherId);
    if (!father) {
      errors.fatherId = 'Không tìm thấy hồ sơ Cha đang hoạt động.';
    } else {
      if (father.gender === 'female') {
        errors.fatherId = `Hồ sơ "${father.fullName}" đang có giới tính Nữ, không thể gán làm Cha.`;
      } else if (isAncestorOf(candidate.id, father.id, existingMembers)) {
        errors.fatherId = `Vòng lặp phả hệ: "${father.fullName}" hiện là hậu duệ của thành viên này, không thể làm Cha.`;
      } else if (
        father.birthYear &&
        candidate.birthYear &&
        father.birthYear > candidate.birthYear - 12
      ) {
        errors.fatherId = `Năm sinh của Cha (${father.birthYear}) không hợp lý so với năm sinh con (${candidate.birthYear}).`;
      }
    }
  }

  // 4. Mother checks: existence, gender, cycle, birth-year chronology
  if (candidate.motherId && !errors.motherId) {
    const mother = activeById.get(candidate.motherId);
    if (!mother) {
      errors.motherId = 'Không tìm thấy hồ sơ Mẹ đang hoạt động.';
    } else {
      if (mother.gender === 'male') {
        errors.motherId = `Hồ sơ "${mother.fullName}" đang có giới tính Nam, không thể gán làm Mẹ.`;
      } else if (isAncestorOf(candidate.id, mother.id, existingMembers)) {
        errors.motherId = `Vòng lặp phả hệ: "${mother.fullName}" hiện là hậu duệ của thành viên này, không thể làm Mẹ.`;
      } else if (
        mother.birthYear &&
        candidate.birthYear &&
        mother.birthYear > candidate.birthYear - 12
      ) {
        errors.motherId = `Năm sinh của Mẹ (${mother.birthYear}) không hợp lý so với năm sinh con (${candidate.birthYear}).`;
      }
    }
  }

  // 5. Check birth year consistency with existing children when editing
  if (candidate.birthYear && !errors.birthYear) {
    for (const child of activeById.values()) {
      if (child.id === candidate.id) continue;
      if (child.fatherId === candidate.id || child.motherId === candidate.id) {
        if (child.birthYear && candidate.birthYear > child.birthYear - 12) {
          errors.birthYear = `Năm sinh (${candidate.birthYear}) không hợp lý so với con "${child.fullName}" (sinh ${child.birthYear}).`;
          break;
        }
      }
    }
  }

  // 6. Spouse integrity checks (no self-marriage, no direct ancestor/descendant marriage)
  const spouseList = options.spouseIds ?? candidate.spouseIds ?? [];
  for (const spId of spouseList) {
    if (!spId) continue;
    if (spId === candidate.id) {
      errors.spouseIds = 'Không thể gắn quan hệ hôn nhân với chính mình.';
      break;
    }
    if (areDirectlyRelatedByBlood(candidate.id, spId, virtualMembers)) {
      const sp = activeById.get(spId);
      errors.spouseIds = `Không thể gắn quan hệ hôn nhân trực hệ giữa tổ tiên và hậu duệ (${sp?.fullName ?? spId}).`;
      break;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validatePrivatePiiInput(input: Partial<MemberPrivatePii>): ValidationResult {
  const errors: Record<string, string> = {};
  if ((input.phone ?? '').trim().length > LIMITS.phoneMax) {
    errors.phone = `Số điện thoại tối đa ${LIMITS.phoneMax} ký tự.`;
  }
  const trimmedEmail = (input.email ?? '').trim();
  if (trimmedEmail.length > LIMITS.emailMax) {
    errors.email = `Email tối đa ${LIMITS.emailMax} ký tự.`;
  } else if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    errors.email = 'Định dạng Email / Gmail chưa hợp lệ.';
  }
  if ((input.cccd ?? '').trim().length > LIMITS.cccdMax) {
    errors.cccd = `Số CCCD tối đa ${LIMITS.cccdMax} ký tự.`;
  }
  if ((input.detailedAddress ?? '').trim().length > LIMITS.addressMax) {
    errors.detailedAddress = `Địa chỉ chi tiết tối đa ${LIMITS.addressMax} ký tự.`;
  }
  if ((input.internalNotes ?? '').trim().length > LIMITS.internalNotesMax) {
    errors.internalNotes = `Ghi chú nội bộ tối đa ${LIMITS.internalNotesMax} ký tự.`;
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateEventInput(input: Partial<ClanEvent>): ValidationResult {
  const errors: Record<string, string> = {};
  const title = (input.title ?? '').trim();
  if (title.length < 2 || title.length > LIMITS.eventTitleMax) {
    errors.title = `Tên sự kiện từ 2 đến ${LIMITS.eventTitleMax} ký tự.`;
  }
  const month = Number(input.month);
  const day = Number(input.day);
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    errors.month = 'Tháng phải từ 1 đến 12.';
  }
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    errors.day = 'Ngày phải từ 1 đến 31.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateEditRequestNote(note: string): ValidationResult {
  const trimmed = note.trim();
  const errors: Record<string, string> = {};
  if (trimmed.length < LIMITS.noteMin) {
    errors.note = `Nội dung đề xuất cần ít nhất ${LIMITS.noteMin} ký tự.`;
  } else if (trimmed.length > LIMITS.noteMax) {
    errors.note = `Nội dung đề xuất tối đa ${LIMITS.noteMax} ký tự.`;
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Validates flexible solar date input ("YYYY", "DD/MM/YYYY", "YYYY-MM-DD", "MM/YYYY").
 * Catches nonexistent calendar dates (e.g. 31/02/1990) and future years.
 */
export function validateFlexibleDateText(
  raw: string,
  fieldLabel: string,
  options?: { disallowFutureYear?: boolean; referenceYear?: number }
): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  if (trimmed.length > LIMITS.dateStrMax) {
    return `${fieldLabel} tối đa ${LIMITS.dateStrMax} ký tự.`;
  }

  const refYear = options?.referenceYear ?? new Date().getFullYear();
  const disallowFuture = options?.disallowFutureYear ?? true;

  const checkCalendar = (day: number, month: number, year: number): string | null => {
    if (year < 1500 || year > 2100) {
      return `${fieldLabel}: năm phải nằm trong khoảng 1500 – 2100.`;
    }
    if (month < 1 || month > 12 || day < 1 || day > 31) {
      return `${fieldLabel} không hợp lệ (ngày 1–31, tháng 1–12).`;
    }
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
      return `${fieldLabel} (${trimmed}) không tồn tại trên lịch Dương.`;
    }
    if (disallowFuture && year > refYear) {
      return `${fieldLabel} (${year}) không thể lớn hơn năm hiện tại (${refYear}).`;
    }
    return null;
  };

  const pureYear = trimmed.match(/^(\d{4})$/);
  if (pureYear) {
    const year = Number(pureYear[1]);
    if (year < 1500 || year > 2100) {
      return `${fieldLabel}: năm phải nằm trong khoảng 1500 – 2100.`;
    }
    if (disallowFuture && year > refYear) {
      return `${fieldLabel} (${year}) không thể lớn hơn năm hiện tại (${refYear}).`;
    }
    return null;
  }

  const isoMatch = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    return checkCalendar(Number(isoMatch[3]), Number(isoMatch[2]), Number(isoMatch[1]));
  }

  const vnMatch = trimmed.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (vnMatch) {
    return checkCalendar(Number(vnMatch[1]), Number(vnMatch[2]), Number(vnMatch[3]));
  }

  const monthYearMatch = trimmed.match(/^(\d{1,2})[/.-](\d{4})$/);
  if (monthYearMatch) {
    const month = Number(monthYearMatch[1]);
    const year = Number(monthYearMatch[2]);
    if (month < 1 || month > 12) {
      return `${fieldLabel}: tháng phải từ 1 đến 12.`;
    }
    if (year < 1500 || year > 2100) {
      return `${fieldLabel}: năm phải nằm trong khoảng 1500 – 2100.`;
    }
    if (disallowFuture && year > refYear) {
      return `${fieldLabel} (${year}) không thể lớn hơn năm hiện tại (${refYear}).`;
    }
    return null;
  }

  // Reject malformed purely numeric/slash date strings that failed above
  if (/^[\d/.\-\s]+$/.test(trimmed)) {
    return `${fieldLabel} chưa đúng định dạng (nhập YYYY hoặc DD/MM/YYYY, VD: 15/08/1986).`;
  }

  const embeddedYear = trimmed.match(/\b(1[5-9]\d{2}|20\d{2}|2100)\b/);
  if (embeddedYear) {
    const year = Number(embeddedYear[1]);
    if (disallowFuture && year > refYear) {
      return `${fieldLabel} (${year}) không thể lớn hơn năm hiện tại (${refYear}).`;
    }
  }
  return null;
}

/**
 * Validates flexible lunar date input for birth or death dates.
 * Accepts "DD/MM", "DD/MM ÂL", "DD/MM/YYYY", "DD/MM/YYYY ÂL", "DD/MM/YYYY ÂL (nhuận)", or "YYYY ÂL".
 */
export function validateLunarDateText(
  raw: string,
  fieldLabel = 'Ngày Âm lịch',
  options?: { disallowFutureYear?: boolean; referenceYear?: number; allowYearOnly?: boolean }
): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  if (trimmed.length > LIMITS.lunarDateMax) {
    return `${fieldLabel} tối đa ${LIMITS.lunarDateMax} ký tự.`;
  }

  const refYear = options?.referenceYear ?? new Date().getFullYear();
  const disallowFuture = options?.disallowFutureYear ?? true;

  // Strip trailing ÂL / AL / âm lịch / (nhuận) markers safely (JS \b fails on Vietnamese Unicode like Â)
  const stripped = trimmed
    .replace(/\((?:nhuận|nhuan|âm\s*lịch|am\s*lich|âl|al)\)/gi, ' ')
    .replace(/(?:^|[\s,()\-–]|(?<=\d))(?:âm\s*lịch|am\s*lich|nhuận|nhuan|âl|al)(?=$|[\s,()\-–.])/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (options?.allowYearOnly) {
    const pureYear = stripped.match(/^(\d{4})$/);
    if (pureYear) {
      const year = Number(pureYear[1]);
      if (year < 1500 || year > 2100) {
        return `${fieldLabel}: năm phải nằm trong khoảng 1500 – 2100.`;
      }
      if (disallowFuture && year > refYear) {
        return `${fieldLabel} (${year}) không thể lớn hơn năm hiện tại (${refYear}).`;
      }
      return null;
    }
  }

  const fullMatch = stripped.match(/^(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})$/);
  if (fullMatch) {
    const day = Number(fullMatch[1]);
    const month = Number(fullMatch[2]);
    const year = Number(fullMatch[3]);
    if (day < 1 || day > 30 || month < 1 || month > 12) {
      return `${fieldLabel} không hợp lệ (ngày 1–30, tháng 1–12).`;
    }
    if (year < 1500 || year > 2100) {
      return `${fieldLabel}: năm phải nằm trong khoảng 1500 – 2100.`;
    }
    if (disallowFuture && year > refYear) {
      return `${fieldLabel} (${year}) không thể lớn hơn năm hiện tại (${refYear}).`;
    }
    return null;
  }

  const dmMatch = stripped.match(/^(\d{1,2})\s*[/.-]\s*(\d{1,2})$/);
  if (dmMatch) {
    const day = Number(dmMatch[1]);
    const month = Number(dmMatch[2]);
    if (day < 1 || day > 30 || month < 1 || month > 12) {
      return `${fieldLabel} không hợp lệ (ngày 1–30, tháng 1–12).`;
    }
    return null;
  }

  return `${fieldLabel} chưa đúng định dạng (VD: 15/08 ÂL hoặc 15/08/1940 ÂL).`;
}

/**
 * Validates lunar memorial date input (e.g. "10/07 ÂL", "15/08", "10/07/1995 ÂL", "20/4 ÂL (nhuận)").
 */
export function validateLunarMemorialDateText(raw: string): string | null {
  return validateLunarDateText(raw, 'Ngày giỗ Âm lịch', {
    disallowFutureYear: true,
    allowYearOnly: false,
  });
}


