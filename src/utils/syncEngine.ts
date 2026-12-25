import type {
  ClanEvent,
  Marriage,
  MediaItem,
  Member,
  SyncManifest,
  UserRoleTier,
} from '../types/genealogy';

export type SyncCollectionKey = keyof SyncManifest['collections'];

export const ALL_SYNC_COLLECTIONS: SyncCollectionKey[] = [
  'members',
  'marriages',
  'tags',
  'tagAssignments',
  'albums',
  'media',
  'events',
  'chronicles',
  'settings',
];

export const SYNC_MANIFEST_SETTING_KEY = 'sync_manifest';

export function createEmptySyncManifest(): SyncManifest {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    collections: {
      members: 0,
      marriages: 0,
      tags: 0,
      tagAssignments: 0,
      albums: 0,
      media: 0,
      events: 0,
      chronicles: 0,
      settings: 0,
    },
  };
}

export function parseSyncManifest(raw?: string | null): SyncManifest | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SyncManifest>;
    if (!parsed || typeof parsed !== 'object' || !parsed.collections) return null;
    const base = createEmptySyncManifest();
    for (const key of ALL_SYNC_COLLECTIONS) {
      const val = Number((parsed.collections as Record<string, unknown>)[key] ?? 0);
      base.collections[key] = Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
    }
    base.version =
      typeof parsed.version === 'number' && Number.isFinite(parsed.version)
        ? Math.max(1, Math.floor(parsed.version))
        : 1;
    base.updatedAt =
      typeof parsed.updatedAt === 'string' && parsed.updatedAt.trim()
        ? parsed.updatedAt
        : base.updatedAt;
    return base;
  } catch {
    return null;
  }
}

export function bumpManifestCollection(
  current: SyncManifest | null,
  keys: SyncCollectionKey[],
  nowIso = new Date().toISOString()
): SyncManifest {
  const base = current
    ? {
        version: current.version + 1,
        updatedAt: nowIso,
        collections: { ...current.collections },
      }
    : {
        ...createEmptySyncManifest(),
        version: 1,
        updatedAt: nowIso,
      };

  for (const key of keys) {
    base.collections[key] = (base.collections[key] ?? 0) + 1;
  }
  return base;
}

/**
 * Computes which collections actually changed between local cached manifest and remote cloud manifest.
 * If either manifest is absent, returns ALL_SYNC_COLLECTIONS for a safe full initial sync.
 */
export function diffSyncManifests(
  local: SyncManifest | null,
  remote: SyncManifest | null
): SyncCollectionKey[] {
  if (!local || !remote) return [...ALL_SYNC_COLLECTIONS];
  const changed: SyncCollectionKey[] = [];
  for (const key of ALL_SYNC_COLLECTIONS) {
    const localVer = local.collections[key] ?? 0;
    const remoteVer = remote.collections[key] ?? 0;
    if (remoteVer !== localVer) {
      changed.push(key);
    }
  }
  return changed;
}

export function detectVersionConflict(
  expectedVersion: number | undefined,
  remoteVersion: number | undefined
): { conflict: boolean; expected: number; actual: number } {
  const actual = Math.max(1, Math.floor(remoteVersion ?? 1));
  if (typeof expectedVersion !== 'number' || !Number.isFinite(expectedVersion)) {
    return { conflict: false, expected: actual, actual };
  }
  const expected = Math.max(1, Math.floor(expectedVersion));
  return {
    conflict: actual > expected,
    expected,
    actual,
  };
}

export function resolveUserRoleTier(
  user: { uid: string; email?: string | null; emailVerified?: boolean; phoneNumber?: string | null } | null,
  isAdmin: boolean,
  verifiedMemberId?: string,
  isManager = false
): UserRoleTier {
  if (isAdmin) return 'admin';
  if (isManager) return 'manager';
  const isSyntheticPhone = Boolean(
    user?.email && user.email.trim().toLowerCase().endsWith('@phone.tocpha.local')
  );
  const isAuthVerified = Boolean(user && (user.emailVerified || user.phoneNumber || isSyntheticPhone));
  if (isAuthVerified && verifiedMemberId && verifiedMemberId.trim().length > 0) {
    return 'verified_member';
  }
  return 'guest';
}

export function formatRoleTierLabel(tier: UserRoleTier): string {
  switch (tier) {
    case 'admin':
      return 'Quản trị viên (Admin)';
    case 'manager':
      return 'Quản lý (Manager)';
    case 'verified_member':
      return 'Người dùng (Đã xác thực)';
    default:
      return 'Khách (Guest)';
  }
}

export interface RestoreDryRunCollectionDiff {
  label: string;
  currentCount: number;
  incomingCount: number;
  toAdd: number;
  toUpdate: number;
  toRemove: number;
}

export interface RestoreDryRunSummary {
  mode: 'merge' | 'replace';
  collections: RestoreDryRunCollectionDiff[];
  totalAdded: number;
  totalUpdated: number;
  totalRemoved: number;
}

function diffById(
  label: string,
  currentItems: Array<{ id: string }>,
  incomingItems: Array<{ id: string }>,
  mode: 'merge' | 'replace'
): RestoreDryRunCollectionDiff {
  const curIds = new Set(currentItems.map((x) => x.id));
  const incIds = new Set(incomingItems.map((x) => x.id));
  let toAdd = 0;
  let toUpdate = 0;
  for (const id of incIds) {
    if (curIds.has(id)) toUpdate++;
    else toAdd++;
  }
  let toRemove = 0;
  if (mode === 'replace') {
    for (const id of curIds) {
      if (!incIds.has(id)) toRemove++;
    }
  }
  return {
    label,
    currentCount: currentItems.length,
    incomingCount: incomingItems.length,
    toAdd,
    toUpdate,
    toRemove,
  };
}

export function computeRestoreDryRun(
  current: {
    members: Member[];
    marriages: Marriage[];
    media: MediaItem[];
    events: ClanEvent[];
  },
  incoming: {
    members: Member[];
    marriages: Marriage[];
    media: MediaItem[];
    events: ClanEvent[];
  },
  mode: 'merge' | 'replace'
): RestoreDryRunSummary {
  const collections = [
    diffById('Thành viên', current.members, incoming.members, mode),
    diffById('Hôn nhân', current.marriages, incoming.marriages, mode),
    diffById('Tư liệu & Ảnh', current.media, incoming.media, mode),
    diffById('Sự kiện & Lịch giỗ', current.events, incoming.events, mode),
  ];
  return {
    mode,
    collections,
    totalAdded: collections.reduce((s, c) => s + c.toAdd, 0),
    totalUpdated: collections.reduce((s, c) => s + c.toUpdate, 0),
    totalRemoved: collections.reduce((s, c) => s + c.toRemove, 0),
  };
}

export interface DataCompletenessItem {
  id: 'birthYear' | 'lunarMemorial' | 'burialPlace' | 'photoUrl' | 'parentLink';
  label: string;
  eligibleCount: number;
  completeCount: number;
  missingCount: number;
  percentComplete: number;
  missingMemberIds: string[];
}

export interface DataCompletenessReport {
  overallScore: number;
  totalActive: number;
  items: DataCompletenessItem[];
}

export function computeDataCompletenessMetrics(members: Member[]): DataCompletenessReport {
  const active = members.filter((m) => !m.isDeleted);
  const deceased = active.filter((m) => !m.isLiving);
  const nonFounders = active.filter((m) => m.generation > 1);

  const missingBirth = active.filter((m) => !m.birthYear).map((m) => m.id);
  const missingLunar = deceased.filter((m) => !m.lunarMemorialDate?.trim()).map((m) => m.id);
  const missingBurial = deceased.filter((m) => !m.burialPlace?.trim()).map((m) => m.id);
  const missingPhoto = active.filter((m) => !m.photoUrl?.trim()).map((m) => m.id);
  const missingParents = nonFounders
    .filter((m) => !m.fatherId && !m.motherId && m.spouseIds.length === 0)
    .map((m) => m.id);

  const makeItem = (
    id: DataCompletenessItem['id'],
    label: string,
    eligible: number,
    missingIds: string[]
  ): DataCompletenessItem => {
    const complete = Math.max(0, eligible - missingIds.length);
    const pct = eligible === 0 ? 100 : Math.round((complete / eligible) * 100);
    return {
      id,
      label,
      eligibleCount: eligible,
      completeCount: complete,
      missingCount: missingIds.length,
      percentComplete: pct,
      missingMemberIds: missingIds,
    };
  };

  const items: DataCompletenessItem[] = [
    makeItem('birthYear', 'Có năm sinh rõ ràng', active.length, missingBirth),
    makeItem('lunarMemorial', 'Người đã khuất có ngày giỗ Âm lịch', deceased.length, missingLunar),
    makeItem('burialPlace', 'Người đã khuất có nơi an táng', deceased.length, missingBurial),
    makeItem('photoUrl', 'Hồ sơ có ảnh chân dung', active.length, missingPhoto),
    makeItem('parentLink', 'Có liên kết phả hệ (cha/mẹ hoặc hôn phối)', nonFounders.length, missingParents),
  ];

  const avg =
    items.length > 0
      ? Math.round(items.reduce((sum, it) => sum + it.percentComplete, 0) / items.length)
      : 100;

  return {
    overallScore: avg,
    totalActive: active.length,
    items,
  };
}
