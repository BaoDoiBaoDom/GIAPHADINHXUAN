import type { Member } from '../types/genealogy';

export const STORAGE_LAST_FOCUS_KEY = 'dx_tocpha_last_focus_member_v1';

export function loadSavedFocusMemberId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_LAST_FOCUS_KEY);
    if (!raw) return null;
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  } catch {
    return null;
  }
}

export function saveFocusMemberId(memberId: string): void {
  if (typeof window === 'undefined') return;
  const trimmed = memberId.trim();
  if (!trimmed) return;
  try {
    window.localStorage.setItem(STORAGE_LAST_FOCUS_KEY, trimmed);
  } catch {
    // ignore storage quota errors
  }
}

export function clearSavedFocusMemberId(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_LAST_FOCUS_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Picks a sensible representative member ONLY when there is no manual focus,
 * no persisted last-observed focus, and no signed-in verified member profile.
 * Prefers a connected living member with parents/children so both Phả đồ & Cây 5 đời
 * immediately showcase a meaningful family hub instead of an arbitrary first row.
 */
export function pickGuestFallbackMemberId(activeMembers: Member[]): string {
  if (activeMembers.length === 0) return '';
  if (activeMembers.length === 1) return activeMembers[0].id;

  const childCountMap = new Map<string, number>();
  for (const m of activeMembers) {
    if (m.fatherId) childCountMap.set(m.fatherId, (childCountMap.get(m.fatherId) ?? 0) + 1);
    if (m.motherId) childCountMap.set(m.motherId, (childCountMap.get(m.motherId) ?? 0) + 1);
  }

  let best = activeMembers[0];
  let bestScore = -1;

  for (const m of activeMembers) {
    const hasParent = Boolean(m.fatherId || m.motherId);
    const hasChildren = (childCountMap.get(m.id) ?? 0) > 0;
    const hasSpouse = (m.spouseIds?.length ?? 0) > 0;
    const score =
      (m.isLiving ? 4 : 0) +
      (hasParent ? 3 : 0) +
      (hasChildren ? 3 : 0) +
      (hasSpouse ? 1 : 0);

    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }

  return best.id;
}

export interface ResolveFocusParams {
  activeMembers: Member[];
  currentFocusId?: string | null;
  hasManualFocus: boolean;
  savedFocusId?: string | null;
  verifiedMemberId?: string | null;
  selectedProfileId?: string | null;
}

/**
 * Resolves which member should be the active central focus across Phả đồ & Cây 5 đời.
 *
 * Priority order:
 * 1. Explicit manual observation in the current session (`hasManualFocus` + valid `currentFocusId`)
 * 2. Last observed member persisted in `localStorage` (`savedFocusId`)
 * 3. Signed-in user's verified/linked profile (`verifiedMemberId`) — automatically adopted even when Auth resolves asynchronously after mount
 * 4. Currently selected valid profile (`selectedProfileId`) if already valid
 * 5. Smart guest fallback (`pickGuestFallbackMemberId`)
 */
export function resolveActiveFocusMemberId(params: ResolveFocusParams): string {
  const {
    activeMembers,
    currentFocusId,
    hasManualFocus,
    savedFocusId,
    verifiedMemberId,
    selectedProfileId,
  } = params;

  if (activeMembers.length === 0) return '';
  const idSet = new Set(activeMembers.map((m) => m.id));

  if (hasManualFocus && currentFocusId && idSet.has(currentFocusId)) {
    return currentFocusId;
  }

  if (savedFocusId && idSet.has(savedFocusId)) {
    return savedFocusId;
  }

  if (verifiedMemberId && idSet.has(verifiedMemberId)) {
    return verifiedMemberId;
  }

  if (selectedProfileId && idSet.has(selectedProfileId)) {
    return selectedProfileId;
  }

  if (currentFocusId && idSet.has(currentFocusId)) {
    return currentFocusId;
  }

  return pickGuestFallbackMemberId(activeMembers);
}

/**
 * Resolves which member should become the central focus when switching from
 * Phả đồ toàn họ (V2) to Cây 5 đời (V1), so the user never loses track of
 * the person they just clicked, searched, or highlighted in V2.
 */
export function resolveV2ToV1TransferFocusId(params: {
  focusId: string;
  selectedV2NodeId?: string | null;
  highlightTargetId?: string | null;
  v2RootId?: string | null;
  validMemberIds: Set<string>;
}): string {
  const { focusId, selectedV2NodeId, highlightTargetId, v2RootId, validMemberIds } = params;

  if (selectedV2NodeId && validMemberIds.has(selectedV2NodeId)) {
    return selectedV2NodeId;
  }

  if (highlightTargetId && validMemberIds.has(highlightTargetId)) {
    return highlightTargetId;
  }

  if (focusId && validMemberIds.has(focusId)) {
    return focusId;
  }

  if (v2RootId && validMemberIds.has(v2RootId)) {
    return v2RootId;
  }

  return focusId;
}
