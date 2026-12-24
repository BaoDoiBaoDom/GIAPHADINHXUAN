import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { SEED_CHRONICLES, SEED_EVENTS, SEED_MEMBERS } from './data/seedData';
import {
  SEED_ALBUMS,
  SEED_MARRIAGES,
  SEED_MEDIA,
  SEED_PRIVATE_PII,
  SEED_ROLE_BINDINGS,
  SEED_TAGS,
  SEED_TAG_ASSIGNMENTS,
} from './data/seedV42';
import type {
  ActiveTab,
  AdminRegistryRecord,
  Album,
  AuditAction,
  AuditLogEntry,
  AuditTable,
  ChronicleChapter,
  ClanEvent,
  ClanSetting,
  ClanTag,
  EditRequest,
  FullMigrationReport,
  HomeCustomizationConfig,
  ManagerRegistryRecord,
  Marriage,
  MediaItem,
  Member,
  MemberFilter,
  MemberPrivatePii,
  RoleBindingRecord,
  SyncManifest,
  TagAssignment,
  UserAccountRecord,
  VerificationRequest,
} from './types/genealogy';
import {
  buildEffectiveTagMap,
  computeClanStats,
  getActiveMembers,
  getMemberById,
} from './utils/genealogy';
import {
  computeClanStatsSummary,
  computeIsolatedMemberIds,
  computeLineageAndTagsMap,
} from './utils/lineage';
import {
  createAuditEntry,
  planMemberPurge,
  planMemberRollback,
  type MergePlanResult,
} from './utils/phase4Tools';
import {
  bumpManifestCollection,
  diffSyncManifests,
  resolveUserRoleTier,
  type SyncCollectionKey,
} from './utils/syncEngine';
import {
  VersionConflictError,
  auth,
  formatFriendlyCloudError,
  googleProvider,
} from './lib/firebase';
import {
  adminUpdateUserVerifiedMember,
  batchImportFullBundleToFirestore,
  batchImportMembersToFirestore,
  bumpSyncManifestInFirestore,
  checkIsAdmin,
  checkIsManager,
  deleteAlbumFromFirestore,
  deleteChronicleFromFirestore,
  deleteDocsByIdsFromFirestore,
  deleteEventFromFirestore,
  deleteMarriageFromFirestore,
  deleteMediaItemFromFirestore,
  deleteMemberFromFirestore,
  deleteRoleBindingFromFirestore,
  deleteTagAssignmentFromFirestore,
  deleteTagFromFirestore,
  fetchAdminAuditLogs,
  fetchAllAdminRecords,
  fetchAllManagerRecords,
  fetchAllRoleBindings,
  fetchAllUserAccounts,
  fetchEditRequests,
  fetchMemberPrivatePii,
  fetchMyRoleBindingByEmail,
  fetchPublicAlbums,
  fetchPublicChronicles,
  fetchPublicEvents,
  fetchPublicMarriages,
  fetchPublicMedia,
  fetchPublicMembers,
  fetchPublicSettings,
  fetchPublicTagAssignments,
  fetchPublicTags,
  fetchSyncManifestFromFirestore,
  fetchUserAccountProfile,
  fetchVerificationRequests,
  grantAdminRoleToFirestore,
  grantManagerRoleToFirestore,
  reviewVerificationRequestInFirestore,
  revokeAdminRoleFromFirestore,
  revokeManagerRoleFromFirestore,
  saveAlbumToFirestore,
  saveAuditLogToFirestore,
  saveChronicleToFirestore,
  saveClanSettingToFirestore,
  saveEventToFirestore,
  saveMarriageToFirestore,
  saveMediaItemToFirestore,
  saveMemberToFirestore,
  saveOwnProfileToFirestore,
  saveRoleBindingToFirestore,
  saveTagAssignmentToFirestore,
  saveTagToFirestore,
  submitEditRequestToFirestore,
  submitVerificationRequestToFirestore,
  syncUserProfile,
  updateEditRequestStatus,
} from './lib/genealogyService';
import {
  DEFAULT_HOME_CUSTOMIZATION,
  HOME_CUSTOMIZATION_SETTING_KEY,
  HOME_CUSTOMIZATION_STORAGE_KEY,
  LEGACY_GAS_URL_SETTING_KEY,
  buildAuthorizedMemberEmailMap,
  canViewMediaItem,
  normalizeEmail,
  parseHomeCustomization,
  sanitizeLegacyGasUrl,
} from './utils/rbacTools';
import { AppShell } from './components/AppShell';
import { SearchHomeView } from './components/SearchHomeView';
import { AlertsDrawer } from './components/AlertsDrawer';
import { QuickProfileDrawer } from './components/QuickProfileDrawer';
import { HomeDirectoryView } from './components/HomeDirectoryView';
import { ProfileView } from './components/ProfileView';
import { PedigreeTreeView } from './components/PedigreeTreeView';
import { KinshipView } from './components/KinshipView';
import { StatsView } from './components/StatsView';
import { EventsModal, type EventsModalTab } from './components/EventsModal';
import { ChronicleModal } from './components/ChronicleModal';
import { MediaGalleryModal } from './components/MediaGalleryModal';
import { AdminPortalModal, type AdminModalTab } from './components/AdminPortalModal';
import { AccessibilityModal, type A11yConfig } from './components/AccessibilityModal';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { OfflineBanner } from './components/PWAControls';
import { buildAlertsBundle, type AlertScope } from './utils/alerts';
import { sanitizeId } from './utils/validation';

const STORAGE_MEMBERS_KEY = 'dx_tocpha_members_v42';
const STORAGE_MARRIAGES_KEY = 'dx_tocpha_marriages_v42';
const STORAGE_TAGS_KEY = 'dx_tocpha_tags_v42';
const STORAGE_TAG_ASSIGN_KEY = 'dx_tocpha_tag_assign_v42';
const STORAGE_ALBUMS_KEY = 'dx_tocpha_albums_v42';
const STORAGE_MEDIA_KEY = 'dx_tocpha_media_v42';
const STORAGE_EVENTS_KEY = 'dx_tocpha_events_v42';
const STORAGE_CHRONICLES_KEY = 'dx_tocpha_chronicles_v42';
const STORAGE_SETTINGS_KEY = 'dx_tocpha_settings_v42';
const STORAGE_AUDIT_KEY = 'dx_tocpha_audit_v42';
const STORAGE_ROLE_BINDINGS_KEY = 'dx_tocpha_role_bindings_v5';
const STORAGE_VIEWS_KEY = 'dx_tocpha_views_v42';
const STORAGE_A11Y_KEY = 'gp_dinhxuan_a11y_v45';
const STORAGE_ALERTS_SEEN_KEY = 'dx_tocpha_alerts_seen_v1';
const STORAGE_SIDEBAR_KEY = 'dx_tocpha_sidebar_collapsed_v1';
const STORAGE_SYNC_MANIFEST_KEY = 'dx_tocpha_sync_manifest_v5';

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [members, setMembers] = useState<Member[]>(() =>
    loadLocal<Member[]>(STORAGE_MEMBERS_KEY, SEED_MEMBERS)
  );
  const [marriages, setMarriages] = useState<Marriage[]>(() =>
    loadLocal<Marriage[]>(STORAGE_MARRIAGES_KEY, SEED_MARRIAGES)
  );
  const [tags, setTags] = useState<ClanTag[]>(() =>
    loadLocal<ClanTag[]>(STORAGE_TAGS_KEY, SEED_TAGS)
  );
  const [tagAssignments, setTagAssignments] = useState<TagAssignment[]>(() =>
    loadLocal<TagAssignment[]>(STORAGE_TAG_ASSIGN_KEY, SEED_TAG_ASSIGNMENTS)
  );
  const [albums, setAlbums] = useState<Album[]>(() =>
    loadLocal<Album[]>(STORAGE_ALBUMS_KEY, SEED_ALBUMS)
  );
  const [media, setMedia] = useState<MediaItem[]>(() =>
    loadLocal<MediaItem[]>(STORAGE_MEDIA_KEY, SEED_MEDIA)
  );
  const [events, setEvents] = useState<ClanEvent[]>(() =>
    loadLocal<ClanEvent[]>(STORAGE_EVENTS_KEY, SEED_EVENTS)
  );
  const [chronicles, setChronicles] = useState<ChronicleChapter[]>(() =>
    loadLocal<ChronicleChapter[]>(STORAGE_CHRONICLES_KEY, SEED_CHRONICLES)
  );
  const [settings, setSettings] = useState<ClanSetting[]>(() =>
    loadLocal<ClanSetting[]>(STORAGE_SETTINGS_KEY, [
      { key: 'SchemaVersion', value: '4.2', visibility: 'public' },
      { key: 'TenDongHo', value: 'Dòng họ Đinh Xuân', visibility: 'public' },
      {
        key: 'KhauHieu',
        value: 'Cây có gốc, nước có nguồn — Lưu truyền thế thứ muôn đời',
        visibility: 'public',
      },
    ])
  );
  const [privatePiiMap, setPrivatePiiMap] = useState<Record<string, MemberPrivatePii>>(
    SEED_PRIVATE_PII
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() =>
    loadLocal<AuditLogEntry[]>(STORAGE_AUDIT_KEY, [])
  );
  const [roleBindings, setRoleBindings] = useState<RoleBindingRecord[]>(() =>
    loadLocal<RoleBindingRecord[]>(STORAGE_ROLE_BINDINGS_KEY, SEED_ROLE_BINDINGS)
  );
  const [userAccounts, setUserAccounts] = useState<UserAccountRecord[]>([]);
  const [adminRecords, setAdminRecords] = useState<AdminRegistryRecord[]>([]);
  const [managerRecords, setManagerRecords] = useState<ManagerRegistryRecord[]>([]);
  const [myRoleBinding, setMyRoleBinding] = useState<RoleBindingRecord | null>(null);
  const [homeConfig, setHomeConfig] = useState<HomeCustomizationConfig>(() => {
    try {
      const saved = localStorage.getItem(HOME_CUSTOMIZATION_STORAGE_KEY);
      if (saved) return parseHomeCustomization(saved);
    } catch {
      // fallback to defaults
    }
    return DEFAULT_HOME_CUSTOMIZATION;
  });
  const [profileViews, setProfileViews] = useState<Record<string, number>>(() =>
    loadLocal<Record<string, number>>(STORAGE_VIEWS_KEY, {})
  );
  const [editRequests, setEditRequests] = useState<EditRequest[]>([]);

  const [selectedProfileId, setSelectedProfileId] = useState<string>('DX-03-001');
  const [treeFocusId, setTreeFocusId] = useState<string>('DX-03-001');
  const [kinshipAId, setKinshipAId] = useState<string>('DX-05-001');
  const [kinshipBId, setKinshipBId] = useState<string>('DX-03-001');

  const [filter, setFilter] = useState<MemberFilter>({
    search: '',
    subTab: 'dinhxuan',
    includeInLaws: false,
    generation: 'all',
    branch: 'all',
    tagId: 'all',
    gender: 'all',
    status: 'all',
    province: 'all',
    onlyClanMemorial: false,
    drillGenerationKey: null,
    drillStatus: 'all',
  });

  // Workspace Drawers, Pickers & Full-Page Sub-State
  const [quickProfileId, setQuickProfileId] = useState<string | null>(null);
  const [alertsDrawerOpen, setAlertsDrawerOpen] = useState(false);
  const [alertScope, setAlertScope] = useState<AlertScope>('all');
  const [seenAlertIds, setSeenAlertIds] = useState<string[]>(() =>
    loadLocal<string[]>(STORAGE_ALERTS_SEEN_KEY, [])
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    loadLocal<boolean>(STORAGE_SIDEBAR_KEY, false)
  );
  const [eventsPageTab, setEventsPageTab] = useState<EventsModalTab>('yearly');
  const [galleryMemberFilterId, setGalleryMemberFilterId] = useState<string | undefined>(
    undefined
  );
  const [showA11yModal, setShowA11yModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [adminModalState, setAdminModalState] = useState<{
    open: boolean;
    tab: AdminModalTab;
    editingMember: Member | null;
  }>({ open: false, tab: 'account', editingMember: null });

  // Global Ctrl+K / Cmd+K quick lookup shortcut
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((open) => !open);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  // Accessibility preferences
  const [a11y, setA11y] = useState<A11yConfig>(() =>
    loadLocal<A11yConfig>(STORAGE_A11Y_KEY, { fontSize: 'normal', highContrast: false })
  );

  // Firebase auth, 4-tier RBAC (guest / verified_member / manager / admin) & delta sync state
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isManager, setIsManager] = useState(false);
  const [verifiedMemberId, setVerifiedMemberId] = useState<string | undefined>(undefined);
  const [verificationRequests, setVerificationRequests] = useState<VerificationRequest[]>([]);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [syncManifest, setSyncManifest] = useState<SyncManifest | null>(() =>
    loadLocal<SyncManifest | null>(STORAGE_SYNC_MANIFEST_KEY, null)
  );

  const canManage = isAdmin || isManager;

  const effectiveVerifiedMemberId = useMemo(
    () =>
      verifiedMemberId ||
      (myRoleBinding?.status === 'active' ? myRoleBinding.memberId : undefined),
    [verifiedMemberId, myRoleBinding]
  );

  const roleTier = useMemo(
    () => resolveUserRoleTier(user, isAdmin, effectiveVerifiedMemberId, isManager),
    [user, isAdmin, effectiveVerifiedMemberId, isManager]
  );

  // Apply a11y preferences to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (a11y.fontSize === 'normal') {
      root.removeAttribute('data-a11y-font');
    } else {
      root.setAttribute('data-a11y-font', a11y.fontSize);
    }
    if (a11y.highContrast) {
      root.setAttribute('data-a11y-contrast', 'high');
    } else {
      root.removeAttribute('data-a11y-contrast');
    }
    try {
      localStorage.setItem(STORAGE_A11Y_KEY, JSON.stringify(a11y));
    } catch {
      // ignore storage quota errors
    }
  }, [a11y]);

  // Persist public offline caches (NOTE: privatePiiMap is NEVER persisted to localStorage!)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MEMBERS_KEY, JSON.stringify(members));
      localStorage.setItem(STORAGE_MARRIAGES_KEY, JSON.stringify(marriages));
      localStorage.setItem(STORAGE_TAGS_KEY, JSON.stringify(tags));
      localStorage.setItem(STORAGE_TAG_ASSIGN_KEY, JSON.stringify(tagAssignments));
      localStorage.setItem(STORAGE_ALBUMS_KEY, JSON.stringify(albums));
      localStorage.setItem(STORAGE_MEDIA_KEY, JSON.stringify(media));
      localStorage.setItem(STORAGE_EVENTS_KEY, JSON.stringify(events));
      localStorage.setItem(STORAGE_CHRONICLES_KEY, JSON.stringify(chronicles));
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
      localStorage.setItem(STORAGE_AUDIT_KEY, JSON.stringify(auditLogs.slice(0, 120)));
      localStorage.setItem(STORAGE_ROLE_BINDINGS_KEY, JSON.stringify(roleBindings));
      localStorage.setItem(STORAGE_VIEWS_KEY, JSON.stringify(profileViews));
      localStorage.setItem(STORAGE_ALERTS_SEEN_KEY, JSON.stringify(seenAlertIds.slice(-200)));
      localStorage.setItem(STORAGE_SIDEBAR_KEY, JSON.stringify(sidebarCollapsed));
    } catch {
      // ignore storage quota errors
    }
  }, [
    members,
    marriages,
    tags,
    tagAssignments,
    albums,
    media,
    events,
    chronicles,
    settings,
    auditLogs,
    roleBindings,
    profileViews,
    seenAlertIds,
    sidebarCollapsed,
  ]);

  // Apply cloud default Home Customization when user has no local override
  useEffect(() => {
    try {
      if (localStorage.getItem(HOME_CUSTOMIZATION_STORAGE_KEY)) return;
    } catch {
      // ignore
    }
    const cloudHomeSetting = settings.find((s) => s.key === HOME_CUSTOMIZATION_SETTING_KEY)?.value;
    if (cloudHomeSetting) {
      setHomeConfig(parseHomeCustomization(cloudHomeSetting));
    }
  }, [settings]);

  // Load public Firestore archive with v5.0 Versioned Delta Sync
  const refreshCloudData = useCallback(async (forceFull = false) => {
    try {
      const remoteManifest = await fetchSyncManifestFromFirestore();
      const localManifest = forceFull
        ? null
        : loadLocal<SyncManifest | null>(STORAGE_SYNC_MANIFEST_KEY, null);
      const hasLocalCache = Boolean(localStorage.getItem(STORAGE_MEMBERS_KEY));

      const changedKeys =
        remoteManifest && localManifest && hasLocalCache
          ? diffSyncManifests(localManifest, remoteManifest)
          : ([
              'members',
              'marriages',
              'tags',
              'tagAssignments',
              'albums',
              'media',
              'events',
              'chronicles',
              'settings',
            ] as const);

      if (changedKeys.length === 0) {
        setCloudSynced(true);
        return;
      }

      const need = new Set<string>(changedKeys);
      const [
        cloudMembers,
        cloudMarriages,
        cloudTags,
        cloudTagAssign,
        cloudAlbums,
        cloudMedia,
        cloudEvents,
        cloudChronicles,
        cloudSettings,
      ] = await Promise.all([
        need.has('members') ? fetchPublicMembers() : Promise.resolve(null),
        need.has('marriages') ? fetchPublicMarriages() : Promise.resolve(null),
        need.has('tags') ? fetchPublicTags() : Promise.resolve(null),
        need.has('tagAssignments') ? fetchPublicTagAssignments() : Promise.resolve(null),
        need.has('albums') ? fetchPublicAlbums() : Promise.resolve(null),
        need.has('media') ? fetchPublicMedia() : Promise.resolve(null),
        need.has('events') ? fetchPublicEvents() : Promise.resolve(null),
        need.has('chronicles') ? fetchPublicChronicles() : Promise.resolve(null),
        need.has('settings') ? fetchPublicSettings() : Promise.resolve(null),
      ]);

      if (cloudMembers && cloudMembers.length > 0) {
        setMembers(cloudMembers);
        setCloudSynced(true);
      }
      if (cloudMarriages && cloudMarriages.length > 0) setMarriages(cloudMarriages);
      if (cloudTags && cloudTags.length > 0) setTags(cloudTags);
      if (cloudTagAssign && cloudTagAssign.length > 0) setTagAssignments(cloudTagAssign);
      if (cloudAlbums && cloudAlbums.length > 0) setAlbums(cloudAlbums);
      if (cloudMedia && cloudMedia.length > 0) setMedia(cloudMedia);
      if (cloudEvents && cloudEvents.length > 0) setEvents(cloudEvents);
      if (cloudChronicles && cloudChronicles.length > 0) setChronicles(cloudChronicles);
      if (cloudSettings && cloudSettings.length > 0) setSettings(cloudSettings);

      if (remoteManifest) {
        setSyncManifest(remoteManifest);
        try {
          localStorage.setItem(STORAGE_SYNC_MANIFEST_KEY, JSON.stringify(remoteManifest));
        } catch {
          // ignore quota errors
        }
      }
    } catch {
      // Keep seed/offline cache silently when offline or unseeded
    }
  }, []);

  useEffect(() => {
    refreshCloudData();
  }, [refreshCloudData]);

  // Auth state observer (4-Tier RBAC: guest / verified_member / manager / admin)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setIsManager(false);
        setVerifiedMemberId(undefined);
        setMyRoleBinding(null);
        setUserAccounts([]);
        setAdminRecords([]);
        setManagerRecords([]);
        setVerificationRequests([]);
        setEditRequests([]);
        return;
      }
      try {
        const [adminFlag, managerFlag] = await Promise.all([
          checkIsAdmin(nextUser),
          checkIsManager(nextUser),
        ]);
        const canManageFlag = adminFlag || managerFlag;
        setIsAdmin(adminFlag);
        setIsManager(managerFlag);
        await syncUserProfile(nextUser);
        const [reqs, accountProfile, verifReqs, binding] = await Promise.all([
          fetchEditRequests(nextUser, canManageFlag),
          fetchUserAccountProfile(nextUser.uid),
          fetchVerificationRequests(nextUser, canManageFlag),
          fetchMyRoleBindingByEmail(nextUser.email ?? ''),
        ]);
        setEditRequests(reqs);
        setVerificationRequests(verifReqs);
        setMyRoleBinding(binding);
        const resolvedVerifiedId =
          accountProfile.verifiedMemberId ||
          (binding?.status === 'active' ? binding.memberId : undefined) ||
          undefined;
        setVerifiedMemberId(resolvedVerifiedId);

        // Fetch media & albums according to 4-tier RBAC scope (includes internal/own media for signed-in users)
        const [scopedAlbums, scopedMedia] = await Promise.all([
          fetchPublicAlbums({ includeAll: canManageFlag, includeMembers: true }).catch(() => null),
          fetchPublicMedia({
            includeAll: canManageFlag,
            includeMembers: true,
            ownMemberId: resolvedVerifiedId,
          }).catch(() => null),
        ]);
        if (scopedAlbums && scopedAlbums.length > 0) setAlbums(scopedAlbums);
        if (scopedMedia && scopedMedia.length > 0) setMedia(scopedMedia);

        if (canManageFlag) {
          const [cloudLogs, cloudUsers, cloudAdmins, cloudManagers, cloudBindings] =
            await Promise.all([
              fetchAdminAuditLogs(),
              fetchAllUserAccounts(),
              fetchAllAdminRecords(),
              fetchAllManagerRecords(),
              fetchAllRoleBindings(),
            ]);
          if (cloudLogs.length > 0) setAuditLogs(cloudLogs);
          setUserAccounts(cloudUsers);
          setAdminRecords(cloudAdmins);
          setManagerRecords(cloudManagers);
          if (cloudBindings.length > 0) setRoleBindings(cloudBindings);
        }
      } catch {
        // Non-fatal during unverified/offline states
      }
    });
    return unsubscribe;
  }, []);

  const activeMembers = useMemo(() => getActiveMembers(members), [members]);
  const activeMedia = useMemo(() => media.filter((m) => !m.isDeleted), [media]);

  const effectiveTagMap = useMemo(
    () => buildEffectiveTagMap(activeMembers, tags, tagAssignments, marriages),
    [activeMembers, tags, tagAssignments, marriages]
  );

  const lineageMap = useMemo(
    () => computeLineageAndTagsMap(activeMembers, marriages, tags, tagAssignments),
    [activeMembers, marriages, tags, tagAssignments]
  );

  const currentYear = new Date().getFullYear();

  const clanStatsSummary = useMemo(
    () => computeClanStatsSummary(activeMembers, lineageMap, currentYear),
    [activeMembers, lineageMap, currentYear]
  );

  const isolatedIds = useMemo(
    () => computeIsolatedMemberIds(activeMembers, marriages),
    [activeMembers, marriages]
  );

  const stats = useMemo(() => computeClanStats(activeMembers, currentYear), [activeMembers, currentYear]);

  const [cloudErrorToast, setCloudErrorToast] = useState<string | null>(null);
  const reportCloudError = useCallback((context: string, err: unknown) => {
    setCloudErrorToast(formatFriendlyCloudError(err, context));
  }, []);

  const bumpLocalAndCloudManifest = useCallback(
    async (keys: SyncCollectionKey[]) => {
      const next = bumpManifestCollection(syncManifest, keys);
      setSyncManifest(next);
      try {
        localStorage.setItem(STORAGE_SYNC_MANIFEST_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      if (user && canManage) {
        await bumpSyncManifestInFirestore(keys, user.uid).catch(() => {});
      }
    },
    [syncManifest, user, canManage]
  );

  const seenAlertSet = useMemo(() => new Set(seenAlertIds), [seenAlertIds]);

  const alertsBundle = useMemo(
    () =>
      buildAlertsBundle({
        members: activeMembers,
        marriages,
        events,
        lineageMap,
        isolatedIds,
        myMemberId: effectiveVerifiedMemberId,
        scope: alertScope,
        seenIds: seenAlertSet,
      }),
    [
      activeMembers,
      marriages,
      events,
      lineageMap,
      isolatedIds,
      effectiveVerifiedMemberId,
      alertScope,
      seenAlertSet,
    ]
  );

  const clanName = useMemo(
    () => settings.find((s) => s.key === 'TenDongHo')?.value?.trim() || 'Đinh Xuân Tộc Phả',
    [settings]
  );

  const clanMotto = useMemo(
    () =>
      settings.find((s) => s.key === 'KhauHieu')?.value ??
      'Cây có gốc, nước có nguồn — Lưu truyền thế thứ muôn đời',
    [settings]
  );

  const legacyGasUrl = useMemo(
    () =>
      sanitizeLegacyGasUrl(
        settings.find((s) => s.key === LEGACY_GAS_URL_SETTING_KEY)?.value
      ),
    [settings]
  );

  const chronicleQuote = useMemo(() => {
    const first = [...chronicles].sort((a, b) => a.order - b.order)[0];
    return first?.summary || clanMotto;
  }, [chronicles, clanMotto]);

  const verifiedIdentityMember = useMemo(
    () =>
      effectiveVerifiedMemberId
        ? getMemberById(activeMembers, effectiveVerifiedMemberId)
        : undefined,
    [activeMembers, effectiveVerifiedMemberId]
  );

  // Authorized Gmail index for member search (empty for unauthenticated guests -> zero PII leak)
  const memberEmailsMap = useMemo(
    () =>
      buildAuthorizedMemberEmailMap({
        isAdmin,
        isManager,
        verifiedMemberId: effectiveVerifiedMemberId,
        currentUserEmail: user?.email,
        privatePiiMap,
        userAccounts,
        roleBindings,
      }),
    [
      isAdmin,
      isManager,
      effectiveVerifiedMemberId,
      user?.email,
      privatePiiMap,
      userAccounts,
      roleBindings,
    ]
  );

  const activeProfile = useMemo(
    () => getMemberById(activeMembers, selectedProfileId) ?? activeMembers[0],
    [activeMembers, selectedProfileId]
  );

  const activeProfileMedia = useMemo(() => {
    if (!activeProfile) return [];
    return media.filter(
      (item) =>
        !item.isDeleted &&
        (item.memberId === activeProfile.id || item.taggedMemberIds.includes(activeProfile.id)) &&
        canViewMediaItem({
          visibility: item.visibility,
          itemMemberId: item.memberId,
          roleTier,
          isSignedIn: Boolean(user),
          verifiedMemberId: effectiveVerifiedMemberId,
        })
    );
  }, [media, activeProfile, roleTier, user, effectiveVerifiedMemberId]);

  const handleLoadPrivatePii = useCallback(
    async (memberId: string) => {
      const canAccess =
        Boolean(user) &&
        (canManage || (roleTier === 'verified_member' && effectiveVerifiedMemberId === memberId));
      if (!canAccess) return;
      const fetched = await fetchMemberPrivatePii(memberId);
      if (fetched) {
        setPrivatePiiMap((prev) => ({ ...prev, [memberId]: fetched }));
      }
    },
    [user, canManage, roleTier, effectiveVerifiedMemberId]
  );

  const recordAudit = useCallback(
    async (params: {
      action: AuditAction;
      table: AuditTable;
      targetId: string;
      targetLabel?: string;
      oldValue?: unknown;
      newValue?: unknown;
      note?: string;
    }) => {
      const entry = createAuditEntry({
        actorUid: user?.uid ?? 'local',
        actorEmail: user?.email ?? 'Quản trị cục bộ',
        ...params,
      });
      setAuditLogs((prev) => [entry, ...prev].slice(0, 120));
      if (user && canManage) {
        try {
          await saveAuditLogToFirestore(entry, user.uid);
        } catch {
          // Non-fatal if offline
        }
      }
    },
    [user, canManage]
  );

  // Home Customization Studio handlers
  const handleChangeHomeConfig = useCallback((next: HomeCustomizationConfig) => {
    setHomeConfig(next);
    try {
      localStorage.setItem(HOME_CUSTOMIZATION_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
  }, []);

  const handleResetHomeConfig = useCallback(() => {
    try {
      localStorage.removeItem(HOME_CUSTOMIZATION_STORAGE_KEY);
    } catch {
      // ignore
    }
    const cloudHomeSetting = settings.find((s) => s.key === HOME_CUSTOMIZATION_SETTING_KEY)?.value;
    setHomeConfig(
      cloudHomeSetting ? parseHomeCustomization(cloudHomeSetting) : DEFAULT_HOME_CUSTOMIZATION
    );
  }, [settings]);

  // Legacy RBAC & Identified Account Management handlers
  const handleSaveRoleBinding = useCallback(
    async (binding: RoleBindingRecord, linkedUid?: string) => {
      const normalized: RoleBindingRecord = {
        ...binding,
        email: normalizeEmail(binding.email),
        updatedAt: new Date().toISOString(),
        updatedBy: user?.email ?? 'Quản trị cục bộ',
      };
      setRoleBindings((prev) => {
        const idx = prev.findIndex((b) => b.id === normalized.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = normalized;
          return next;
        }
        return [normalized, ...prev];
      });

      if (linkedUid && normalized.memberId) {
        setUserAccounts((prev) =>
          prev.map((u) =>
            u.uid === linkedUid ? { ...u, verifiedMemberId: normalized.memberId } : u
          )
        );
      }

      if (user && isAdmin) {
        try {
          await saveRoleBindingToFirestore(normalized, user.uid);
          if (linkedUid && normalized.memberId) {
            await adminUpdateUserVerifiedMember(linkedUid, normalized.memberId);
          }
          if (linkedUid && normalized.role === 'admin' && normalized.status === 'active') {
            await grantAdminRoleToFirestore(linkedUid, normalized.email);
            setAdminRecords((prev) =>
              prev.some((a) => a.uid === linkedUid)
                ? prev
                : [...prev, { uid: linkedUid, email: normalized.email, grantedAt: new Date().toISOString() }]
            );
          } else if (
            linkedUid &&
            (normalized.role === 'manager' || normalized.role === 'editor') &&
            normalized.status === 'active'
          ) {
            await grantManagerRoleToFirestore(linkedUid, normalized.email, user.uid);
            setManagerRecords((prev) =>
              prev.some((m) => m.uid === linkedUid)
                ? prev
                : [...prev, { uid: linkedUid, email: normalized.email, grantedAt: new Date().toISOString() }]
            );
          }
        } catch (err) {
          reportCloudError('Lưu phân quyền tài khoản thất bại', err);
          throw err;
        }
      }

      await recordAudit({
        action: 'CHINH_SUA',
        table: 'HeThong',
        targetId: normalized.id,
        targetLabel: normalized.email,
        newValue: normalized,
        note: `Cập nhật phân quyền Gmail ${normalized.email} → ${normalized.role} (${normalized.status})`,
      });
    },
    [user, isAdmin, recordAudit, reportCloudError]
  );

  const handleDeleteRoleBinding = useCallback(
    async (bindingId: string) => {
      const target = roleBindings.find((b) => b.id === bindingId);
      setRoleBindings((prev) => prev.filter((b) => b.id !== bindingId));
      if (user && isAdmin) {
        try {
          await deleteRoleBindingFromFirestore(bindingId);
        } catch (err) {
          reportCloudError('Xóa bản ghi phân quyền thất bại', err);
          throw err;
        }
      }
      if (target) {
        await recordAudit({
          action: 'CHINH_SUA',
          table: 'HeThong',
          targetId: bindingId,
          targetLabel: target.email,
          oldValue: target,
          note: `Xóa phân quyền Gmail ${target.email}`,
        });
      }
    },
    [roleBindings, user, isAdmin, recordAudit, reportCloudError]
  );

  const handleToggleAdminGrant = useCallback(
    async (uid: string, email: string, grant: boolean) => {
      const normEmail = normalizeEmail(email);
      if (grant) {
        setAdminRecords((prev) =>
          prev.some((a) => a.uid === uid)
            ? prev
            : [...prev, { uid, email: normEmail, grantedAt: new Date().toISOString() }]
        );
      } else {
        setAdminRecords((prev) => prev.filter((a) => a.uid !== uid));
      }
      if (user && isAdmin) {
        try {
          if (grant) {
            await grantAdminRoleToFirestore(uid, normEmail);
          } else {
            await revokeAdminRoleFromFirestore(uid);
          }
        } catch (err) {
          reportCloudError(grant ? 'Cấp quyền Admin thất bại' : 'Thu hồi quyền Admin thất bại', err);
          throw err;
        }
      }
      await recordAudit({
        action: 'CHINH_SUA',
        table: 'HeThong',
        targetId: uid,
        targetLabel: normEmail,
        note: grant
          ? `Cấp quyền Quản trị viên (Admin) cho ${normEmail}`
          : `Thu hồi quyền Quản trị viên (Admin) của ${normEmail}`,
      });
    },
    [user, isAdmin, recordAudit, reportCloudError]
  );

  const handleToggleManagerGrant = useCallback(
    async (uid: string, email: string, grant: boolean) => {
      const normEmail = normalizeEmail(email);
      if (grant) {
        setManagerRecords((prev) =>
          prev.some((m) => m.uid === uid)
            ? prev
            : [...prev, { uid, email: normEmail, grantedAt: new Date().toISOString() }]
        );
      } else {
        setManagerRecords((prev) => prev.filter((m) => m.uid !== uid));
      }
      if (user && isAdmin) {
        try {
          if (grant) {
            await grantManagerRoleToFirestore(uid, normEmail, user.uid);
          } else {
            await revokeManagerRoleFromFirestore(uid);
          }
        } catch (err) {
          reportCloudError(
            grant ? 'Cấp quyền Quản lý thất bại' : 'Thu hồi quyền Quản lý thất bại',
            err
          );
          throw err;
        }
      }
      await recordAudit({
        action: 'CHINH_SUA',
        table: 'HeThong',
        targetId: uid,
        targetLabel: normEmail,
        note: grant
          ? `Cấp quyền Quản lý (Manager) cho ${normEmail}`
          : `Thu hồi quyền Quản lý (Manager) của ${normEmail}`,
      });
    },
    [user, isAdmin, recordAudit, reportCloudError]
  );

  // Navigation helpers
  const openQuickProfile = (memberId: string) => {
    setQuickProfileId(memberId);
    setProfileViews((prev) => ({ ...prev, [memberId]: (prev[memberId] ?? 0) + 1 }));
  };

  const openProfile = (memberId: string) => {
    setQuickProfileId(null);
    setSelectedProfileId(memberId);
    setProfileViews((prev) => ({ ...prev, [memberId]: (prev[memberId] ?? 0) + 1 }));
    setActiveTab('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openTree = (memberId: string) => {
    setQuickProfileId(null);
    setTreeFocusId(memberId);
    setActiveTab('tree');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openKinshipWith = (memberId: string) => {
    setQuickProfileId(null);
    setKinshipAId(
      effectiveVerifiedMemberId && effectiveVerifiedMemberId !== memberId
        ? effectiveVerifiedMemberId
        : memberId
    );
    if (effectiveVerifiedMemberId && effectiveVerifiedMemberId !== memberId) {
      setKinshipBId(memberId);
    } else if (kinshipBId === memberId) {
      const other = activeMembers.find((m) => m.id !== memberId);
      if (other) setKinshipBId(other.id);
    }
    setActiveTab('relationship');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMarkAlertsSeen = (ids: string[]) => {
    setSeenAlertIds((prev) => [...new Set([...prev, ...ids])]);
  };

  // Auth handlers
  const handleSignIn = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  // Mutation handlers
  const handleSaveMember = async (
    member: Member,
    pii?: MemberPrivatePii,
    newMarriage?: Marriage,
    removedMarriageIds?: string[]
  ) => {
    const prevMembers = members;
    const prevMarriages = marriages;
    const prevPiiMap = privatePiiMap;
    const previous = members.find((m) => m.id === member.id);

    // HIGH-02: Deduplicate newMarriage before adding or writing to Firestore
    let effectiveNewMarriage: Marriage | undefined = undefined;
    if (newMarriage) {
      const existsAlready = marriages.some(
        (mr) =>
          (mr.husbandId === newMarriage.husbandId && mr.wifeId === newMarriage.wifeId) ||
          (mr.husbandId === newMarriage.wifeId && mr.wifeId === newMarriage.husbandId)
      );
      if (!existsAlready) {
        effectiveNewMarriage = newMarriage;
      }
    }

    const removeSet = new Set(removedMarriageIds ?? []);
    const removedMarriages = marriages.filter((mr) => removeSet.has(mr.id));
    const removedSpouseIds = new Set<string>(
      removedMarriages.map((mr) => (mr.husbandId === member.id ? mr.wifeId : mr.husbandId))
    );

    const addedPartnerId = newMarriage
      ? newMarriage.husbandId === member.id
        ? newMarriage.wifeId
        : newMarriage.husbandId
      : undefined;

    // Preserve all existing spouses + add new partner - remove deleted spouses
    const mergedSpouseIds = [
      ...new Set([
        ...(member.spouseIds ?? []),
        ...(addedPartnerId ? [addedPartnerId] : []),
      ]),
    ].filter((sid) => sid !== member.id && !removedSpouseIds.has(sid));

    const normalizedMember: Member = {
      ...member,
      spouseIds: mergedSpouseIds,
    };

    // Sync symmetric spouseIds on affected partners
    const changedPartners: Member[] = [];
    const nextMembers = (() => {
      const existsIdx = prevMembers.findIndex((m) => m.id === normalizedMember.id);
      const base =
        existsIdx >= 0
          ? prevMembers.map((m, i) => (i === existsIdx ? normalizedMember : m))
          : [...prevMembers, normalizedMember];

      return base.map((m) => {
        if (m.id === normalizedMember.id) return m;
        if (addedPartnerId && m.id === addedPartnerId && !m.spouseIds.includes(normalizedMember.id)) {
          const updatedPartner: Member = {
            ...m,
            spouseIds: [...new Set([...m.spouseIds, normalizedMember.id])],
            version: (m.version ?? 1) + 1,
          };
          changedPartners.push(updatedPartner);
          return updatedPartner;
        }
        if (removedSpouseIds.has(m.id) && m.spouseIds.includes(normalizedMember.id)) {
          const updatedPartner: Member = {
            ...m,
            spouseIds: m.spouseIds.filter((sid) => sid !== normalizedMember.id),
            version: (m.version ?? 1) + 1,
          };
          changedPartners.push(updatedPartner);
          return updatedPartner;
        }
        return m;
      });
    })();

    setMembers(nextMembers);
    if (pii) {
      setPrivatePiiMap((prev) => ({ ...prev, [normalizedMember.id]: pii }));
    }
    if (effectiveNewMarriage || removeSet.size > 0) {
      setMarriages((prev) => {
        const filtered = removeSet.size > 0 ? prev.filter((mr) => !removeSet.has(mr.id)) : prev;
        return effectiveNewMarriage ? [...filtered, effectiveNewMarriage] : filtered;
      });
    }
    setSelectedProfileId(normalizedMember.id);

    if (user && canManage) {
      try {
        await saveMemberToFirestore(normalizedMember, user.uid, pii, {
          expectedVersion: previous?.version,
        });
        for (const partner of changedPartners) {
          await saveMemberToFirestore(partner, user.uid, undefined, { forceOverwrite: true });
        }
        if (effectiveNewMarriage) {
          await saveMarriageToFirestore(effectiveNewMarriage, user.uid);
        }
        for (const remId of removeSet) {
          await deleteMarriageFromFirestore(remId);
        }
        await bumpLocalAndCloudManifest(
          effectiveNewMarriage || removeSet.size > 0 ? ['members', 'marriages'] : ['members']
        );
        setCloudSynced(true);
      } catch (err) {
        // Rollback optimistic state on cloud failure (including optimistic concurrency conflict)
        setMembers(prevMembers);
        setMarriages(prevMarriages);
        setPrivatePiiMap(prevPiiMap);
        reportCloudError('Lưu hồ sơ thất bại', err);
        if (err instanceof VersionConflictError) {
          refreshCloudData(true);
        }
        throw err;
      }
    }

    await recordAudit({
      action: previous ? 'CHINH_SUA' : 'THEM_MOI',
      table: 'ThanhVien',
      targetId: normalizedMember.id,
      targetLabel: normalizedMember.fullName,
      oldValue: previous,
      newValue: normalizedMember,
    });
  };

  // Soft-delete member -> moves to 30-day Trash instead of immediate hard delete
  const handleDeleteMember = async (memberId: string) => {
    const existing = members.find((m) => m.id === memberId);
    if (!existing) return;
    const trashed: Member = {
      ...existing,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      deletedBy: user?.email ?? 'Quản trị cục bộ',
      version: (existing.version ?? 1) + 1,
    };
    setMembers((prev) => prev.map((m) => (m.id === memberId ? trashed : m)));
    if (selectedProfileId === memberId) {
      const remaining = activeMembers.find((m) => m.id !== memberId);
      if (remaining) setSelectedProfileId(remaining.id);
    }
    if (user && canManage) {
      await saveMemberToFirestore(trashed, user.uid);
    }
    await recordAudit({
      action: 'XOA_MEM',
      table: 'ThanhVien',
      targetId: existing.id,
      targetLabel: existing.fullName,
      oldValue: existing,
      newValue: trashed,
      note: 'Chuyển hồ sơ vào Thùng rác 30 ngày',
    });
  };

  // Self-service profile update for verified members (and inline wall edits for Managers/Admins)
  const handleSelfUpdateProfile = async (updated: Member, pii?: MemberPrivatePii) => {
    if (canManage) {
      await handleSaveMember(updated, pii);
      return;
    }
    const prevMembers = members;
    const prevPiiMap = privatePiiMap;
    setMembers((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    if (pii) {
      setPrivatePiiMap((prev) => ({ ...prev, [updated.id]: pii }));
    }
    if (user && effectiveVerifiedMemberId === updated.id) {
      try {
        await saveOwnProfileToFirestore(updated, user.uid, pii);
      } catch (err) {
        setMembers(prevMembers);
        setPrivatePiiMap(prevPiiMap);
        reportCloudError('Lưu hồ sơ cá nhân thất bại', err);
        throw err;
      }
    }
  };

  const handleRestoreMember = async (memberId: string) => {
    const existing = members.find((m) => m.id === memberId);
    if (!existing) return;
    const restored: Member = {
      ...existing,
      isDeleted: false,
      deletedAt: undefined,
      deletedBy: undefined,
      version: (existing.version ?? 1) + 1,
    };
    setMembers((prev) => prev.map((m) => (m.id === memberId ? restored : m)));
    if (user && canManage) {
      await saveMemberToFirestore(restored, user.uid);
    }
    await recordAudit({
      action: 'KHOI_PHUC',
      table: 'ThanhVien',
      targetId: restored.id,
      targetLabel: restored.fullName,
      oldValue: existing,
      newValue: restored,
      note: 'Khôi phục hồ sơ từ Thùng rác',
    });
  };

  const handlePurgeMember = async (memberId: string) => {
    const existing = members.find((m) => m.id === memberId);
    const prevMembers = members;
    const prevMarriages = marriages;
    const prevTagAssignments = tagAssignments;
    const prevMedia = media;
    const prevEvents = events;
    const prevAlbums = albums;
    const prevPii = privatePiiMap;

    // CRIT-03: Cascade clean all orphan references across every collection
    const purgePlan = planMemberPurge({
      memberId,
      members,
      marriages,
      tagAssignments,
      media,
      events,
      albums,
    });

    const updatedMemberMap = new Map(purgePlan.updatedMembers.map((m) => [m.id, m]));
    const removedMarriageSet = new Set(purgePlan.removedMarriageIds);
    const removedTagSet = new Set(purgePlan.removedTagAssignmentIds);
    const updatedMediaMap = new Map(purgePlan.updatedMedia.map((m) => [m.id, m]));
    const updatedEventMap = new Map(purgePlan.updatedEvents.map((e) => [e.id, e]));
    const updatedAlbumMap = new Map(purgePlan.updatedAlbums.map((a) => [a.id, a]));

    setMembers((prev) =>
      prev.filter((m) => m.id !== memberId).map((m) => updatedMemberMap.get(m.id) ?? m)
    );
    if (removedMarriageSet.size > 0) {
      setMarriages((prev) => prev.filter((mr) => !removedMarriageSet.has(mr.id)));
    }
    if (removedTagSet.size > 0) {
      setTagAssignments((prev) => prev.filter((ta) => !removedTagSet.has(ta.id)));
    }
    if (updatedMediaMap.size > 0) {
      setMedia((prev) => prev.map((item) => updatedMediaMap.get(item.id) ?? item));
    }
    if (updatedEventMap.size > 0) {
      setEvents((prev) => prev.map((ev) => updatedEventMap.get(ev.id) ?? ev));
    }
    if (updatedAlbumMap.size > 0) {
      setAlbums((prev) => prev.map((alb) => updatedAlbumMap.get(alb.id) ?? alb));
    }
    setPrivatePiiMap((prev) => {
      if (!(memberId in prev)) return prev;
      const next = { ...prev };
      delete next[memberId];
      return next;
    });

    if (user && canManage) {
      try {
        await deleteMemberFromFirestore(memberId);
        if (purgePlan.updatedMembers.length > 0) {
          await batchImportMembersToFirestore(purgePlan.updatedMembers, user.uid);
        }
        if (purgePlan.removedMarriageIds.length > 0) {
          await deleteDocsByIdsFromFirestore('marriages', purgePlan.removedMarriageIds);
        }
        if (purgePlan.removedTagAssignmentIds.length > 0) {
          await deleteDocsByIdsFromFirestore('tagAssignments', purgePlan.removedTagAssignmentIds);
        }
        for (const med of purgePlan.updatedMedia) await saveMediaItemToFirestore(med, user.uid);
        for (const ev of purgePlan.updatedEvents) await saveEventToFirestore(ev, user.uid);
        for (const alb of purgePlan.updatedAlbums) await saveAlbumToFirestore(alb, user.uid);
      } catch (err) {
        setMembers(prevMembers);
        setMarriages(prevMarriages);
        setTagAssignments(prevTagAssignments);
        setMedia(prevMedia);
        setEvents(prevEvents);
        setAlbums(prevAlbums);
        setPrivatePiiMap(prevPii);
        reportCloudError('Xóa vĩnh viễn hồ sơ thất bại', err);
        return;
      }
    }
    if (existing) {
      await recordAudit({
        action: 'XOA_VINH_VIEN',
        table: 'ThanhVien',
        targetId: existing.id,
        targetLabel: existing.fullName,
        oldValue: existing,
        note: `Xóa vĩnh viễn & dọn sạch ${purgePlan.summary.cleanedMembers} liên kết gia đình, ${purgePlan.summary.removedMarriages} hôn nhân, ${purgePlan.summary.removedTagAssignments} thẻ`,
      });
    }
  };

  const handleRollbackMember = async (
    entry: AuditLogEntry,
    force = false
  ): Promise<{ ok: boolean; conflict?: boolean; message: string }> => {
    const plan = planMemberRollback(entry, members, { force });
    if (!plan.ok || !plan.restoredMember) {
      return {
        ok: false,
        conflict: plan.conflict,
        message: plan.reason ?? 'Không thể hoàn tác bản ghi này.',
      };
    }
    const previous = members.find((m) => m.id === plan.restoredMember!.id);
    const restored = plan.restoredMember;
    setMembers((prev) => {
      const idx = prev.findIndex((m) => m.id === restored.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = restored;
        return next;
      }
      return [...prev, restored];
    });
    if (user && canManage) {
      await saveMemberToFirestore(restored, user.uid);
    }
    await recordAudit({
      action: 'ROLLBACK',
      table: 'ThanhVien',
      targetId: restored.id,
      targetLabel: restored.fullName,
      oldValue: previous,
      newValue: restored,
      note: `Hoàn tác từ nhật ký ${entry.id}`,
    });
    return {
      ok: true,
      message: `Đã hoàn tác hồ sơ ${restored.fullName} (v${restored.version}) thành công.`,
    };
  };

  const handleExecuteMerge = async (plan: MergePlanResult) => {
    if (!plan.ok || !plan.mergedPrimary || !plan.softDeletedDuplicate) return;
    const primary = plan.mergedPrimary;
    const duplicate = plan.softDeletedDuplicate;
    const oldPrimary = members.find((m) => m.id === primary.id);
    const updatedMemberMap = new Map<string, Member>([
      [primary.id, primary],
      [duplicate.id, duplicate],
      ...plan.updatedChildren.map((c) => [c.id, c] as [string, Member]),
    ]);

    setMembers((prev) => prev.map((m) => updatedMemberMap.get(m.id) ?? m));

    if (plan.updatedMarriages.length > 0 || plan.removedMarriageIds.length > 0) {
      const updMap = new Map(plan.updatedMarriages.map((mr) => [mr.id, mr]));
      const remSet = new Set(plan.removedMarriageIds);
      setMarriages((prev) =>
        prev.filter((mr) => !remSet.has(mr.id)).map((mr) => updMap.get(mr.id) ?? mr)
      );
    }
    if (plan.updatedTagAssignments.length > 0 || plan.removedTagAssignmentIds.length > 0) {
      const updMap = new Map(plan.updatedTagAssignments.map((t) => [t.id, t]));
      const remSet = new Set(plan.removedTagAssignmentIds);
      setTagAssignments((prev) =>
        prev.filter((t) => !remSet.has(t.id)).map((t) => updMap.get(t.id) ?? t)
      );
    }
    if (plan.updatedMedia.length > 0) {
      const updMap = new Map(plan.updatedMedia.map((m) => [m.id, m]));
      setMedia((prev) => prev.map((m) => updMap.get(m.id) ?? m));
    }
    if (plan.updatedEvents.length > 0) {
      const updMap = new Map(plan.updatedEvents.map((e) => [e.id, e]));
      setEvents((prev) => prev.map((e) => updMap.get(e.id) ?? e));
    }
    if (plan.updatedAlbums.length > 0) {
      const updMap = new Map(plan.updatedAlbums.map((a) => [a.id, a]));
      setAlbums((prev) => prev.map((a) => updMap.get(a.id) ?? a));
    }

    if (selectedProfileId === duplicate.id) {
      setSelectedProfileId(primary.id);
    }

    if (user && canManage) {
      await batchImportMembersToFirestore([...updatedMemberMap.values()], user.uid);
      for (const mr of plan.updatedMarriages) await saveMarriageToFirestore(mr, user.uid);
      for (const id of plan.removedMarriageIds) await deleteMarriageFromFirestore(id);
      for (const ta of plan.updatedTagAssignments) await saveTagAssignmentToFirestore(ta, user.uid);
      for (const id of plan.removedTagAssignmentIds) await deleteTagAssignmentFromFirestore(id);
      for (const med of plan.updatedMedia) await saveMediaItemToFirestore(med, user.uid);
      for (const ev of plan.updatedEvents) await saveEventToFirestore(ev, user.uid);
      for (const alb of plan.updatedAlbums) await saveAlbumToFirestore(alb, user.uid);
      setCloudSynced(true);
    }

    await recordAudit({
      action: 'GOP_HO_SO',
      table: 'ThanhVien',
      targetId: primary.id,
      targetLabel: primary.fullName,
      oldValue: oldPrimary,
      newValue: primary,
      note: `Gộp hồ sơ ${duplicate.fullName} (${duplicate.id}) vào ${primary.id}`,
    });
  };

  const handleImportGedcom = async (parsed: { members: Member[]; marriages: Marriage[] }) => {
    setMembers((prev) => {
      const map = new Map(prev.map((m) => [m.id, m]));
      for (const item of parsed.members) map.set(item.id, item);
      return [...map.values()];
    });
    if (parsed.marriages.length > 0) {
      setMarriages((prev) => {
        const map = new Map(prev.map((mr) => [mr.id, mr]));
        for (const item of parsed.marriages) map.set(item.id, item);
        return [...map.values()];
      });
    }
    if (user && canManage) {
      await batchImportMembersToFirestore(parsed.members, user.uid);
      for (const mr of parsed.marriages) {
        await saveMarriageToFirestore(mr, user.uid);
      }
      setCloudSynced(true);
    }
    await recordAudit({
      action: 'NHAP_DU_LIEU',
      table: 'HeThong',
      targetId: 'GEDCOM_551',
      targetLabel: 'Nhập GEDCOM 5.5.1',
      note: `Nhập ${parsed.members.length} thành viên và ${parsed.marriages.length} hôn nhân từ tệp GEDCOM`,
    });
  };

  const handleImportBundle = async (
    bundle: FullMigrationReport,
    mode: 'merge' | 'replace'
  ) => {
    const mergeById = <T extends { id: string }>(prev: T[], next: T[]) => {
      if (mode === 'replace') return next;
      const map = new Map(prev.map((x) => [x.id, x]));
      for (const item of next) map.set(item.id, item);
      return [...map.values()];
    };

    setMembers((prev) => mergeById(prev, bundle.members));
    if (bundle.marriages.length > 0 || mode === 'replace') {
      setMarriages((prev) => mergeById(prev, bundle.marriages));
    }
    if (bundle.tags.length > 0 || mode === 'replace') {
      setTags((prev) => mergeById(prev, bundle.tags));
    }
    if (bundle.tagAssignments.length > 0 || mode === 'replace') {
      setTagAssignments((prev) => mergeById(prev, bundle.tagAssignments));
    }
    if (bundle.albums.length > 0 || mode === 'replace') {
      setAlbums((prev) => mergeById(prev, bundle.albums));
    }
    if (bundle.media.length > 0 || mode === 'replace') {
      setMedia((prev) => mergeById(prev, bundle.media));
    }
    if (bundle.events.length > 0 || mode === 'replace') {
      setEvents((prev) => mergeById(prev, bundle.events));
    }
    if (bundle.chronicles.length > 0 || mode === 'replace') {
      setChronicles((prev) => mergeById(prev, bundle.chronicles));
    }
    if (bundle.privatePii.length > 0) {
      setPrivatePiiMap((prev) => {
        const next = mode === 'replace' ? {} : { ...prev };
        for (const p of bundle.privatePii) {
          next[p.memberId] = p;
        }
        return next;
      });
    }
    if (bundle.roleBindings && (bundle.roleBindings.length > 0 || mode === 'replace')) {
      setRoleBindings((prev) => mergeById(prev, bundle.roleBindings ?? []));
    }

    if (bundle.members.length > 0 && mode === 'replace') {
      setSelectedProfileId(bundle.members[0].id);
      setTreeFocusId(bundle.members[0].id);
    }

    if (user && canManage) {
      try {
        await batchImportFullBundleToFirestore(bundle, user.uid, { mode });
        setCloudSynced(true);
      } catch (err) {
        reportCloudError('Đồng bộ nhập dữ liệu lên Firestore thất bại', err);
        throw err;
      }
    }

    await recordAudit({
      action: 'NHAP_DU_LIEU',
      table: 'HeThong',
      targetId: `IMPORT_V${bundle.schemaVersion}`,
      targetLabel: mode === 'replace' ? 'Thay thế CSDL v4.2' : 'Gộp CSDL v4.2',
      note: `Nạp ${bundle.members.length} thành viên, ${bundle.marriages.length} hôn nhân, ${bundle.media.length} ảnh/video, ${bundle.roleBindings?.length ?? 0} phân quyền`,
    });
  };

  const handleSeedCloud = async () => {
    if (!user || !canManage) return;
    await batchImportFullBundleToFirestore(
      {
        schemaVersion: '4.2',
        isMultiSheetBundle: true,
        members,
        privatePii: Object.values(privatePiiMap),
        marriages,
        tags,
        tagAssignments,
        albums,
        media,
        events,
        chronicles,
        settings: [{ key: 'SchemaVersion', value: '4.2', visibility: 'public' }],
        roleBindings,
        skipped: 0,
        warnings: [],
        orphanParentRefs: 0,
        burialLocationsCount: 0,
      },
      user.uid
    );
    setCloudSynced(true);
  };

  const handleSaveAlbum = async (album: Album) => {
    setAlbums((prev) => {
      const idx = prev.findIndex((a) => a.id === album.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = album;
        return next;
      }
      return [...prev, album];
    });
    if (user && canManage) {
      await saveAlbumToFirestore(album, user.uid);
    }
  };

  const handleDeleteAlbum = async (albumId: string) => {
    setAlbums((prev) => prev.filter((a) => a.id !== albumId));
    if (user && canManage) {
      await deleteAlbumFromFirestore(albumId);
    }
  };

  const handleSaveMedia = async (item: MediaItem) => {
    setMedia((prev) => {
      const idx = prev.findIndex((x) => x.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = item;
        return next;
      }
      return [...prev, item];
    });
    const isSelfOwner = Boolean(effectiveVerifiedMemberId && item.memberId === effectiveVerifiedMemberId);
    if (user && (canManage || isSelfOwner)) {
      await saveMediaItemToFirestore(item, user.uid);
    }
  };

  // Soft-delete media -> moves to 30-day Trash
  const handleDeleteMedia = async (mediaId: string) => {
    const existing = media.find((x) => x.id === mediaId);
    if (!existing) return;
    const trashed: MediaItem = {
      ...existing,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      deletedBy: user?.email ?? 'Quản trị cục bộ',
    };
    setMedia((prev) => prev.map((x) => (x.id === mediaId ? trashed : x)));
    const isSelfOwner = Boolean(
      effectiveVerifiedMemberId && existing.memberId === effectiveVerifiedMemberId
    );
    if (user && (canManage || isSelfOwner)) {
      await saveMediaItemToFirestore(trashed, user.uid);
    }
    await recordAudit({
      action: 'XOA_MEM',
      table: 'KhoAnh',
      targetId: existing.id,
      targetLabel: existing.title,
      note: 'Chuyển tư liệu ảnh/video vào Thùng rác 30 ngày',
    });
  };

  const handleRestoreMedia = async (mediaId: string) => {
    const existing = media.find((x) => x.id === mediaId);
    if (!existing) return;
    const restored: MediaItem = {
      ...existing,
      isDeleted: false,
      deletedAt: undefined,
      deletedBy: undefined,
    };
    setMedia((prev) => prev.map((x) => (x.id === mediaId ? restored : x)));
    if (user && canManage) {
      await saveMediaItemToFirestore(restored, user.uid);
    }
    await recordAudit({
      action: 'KHOI_PHUC',
      table: 'KhoAnh',
      targetId: restored.id,
      targetLabel: restored.title,
      note: 'Khôi phục tư liệu từ Thùng rác',
    });
  };

  const handlePurgeMedia = async (mediaId: string) => {
    const existing = media.find((x) => x.id === mediaId);
    setMedia((prev) => prev.filter((x) => x.id !== mediaId));
    if (user && canManage) {
      await deleteMediaItemFromFirestore(mediaId);
    }
    if (existing) {
      await recordAudit({
        action: 'XOA_VINH_VIEN',
        table: 'KhoAnh',
        targetId: existing.id,
        targetLabel: existing.title,
        note: 'Xóa vĩnh viễn tư liệu khỏi Thùng rác',
      });
    }
  };

  const handleSetMemberPhoto = async (
    memberId: string,
    target: 'avatar' | 'familyCover',
    photoUrl: string
  ) => {
    const existing = members.find((m) => m.id === memberId);
    if (!existing) return;
    const updated: Member = {
      ...existing,
      photoUrl: target === 'avatar' ? photoUrl : existing.photoUrl,
      familyCoverUrl: target === 'familyCover' ? photoUrl : existing.familyCoverUrl,
      version: (existing.version ?? 1) + 1,
    };
    await handleSaveMember(updated);
  };

  const handleSaveChapter = async (chapter: ChronicleChapter) => {
    setChronicles((prev) => {
      const idx = prev.findIndex((c) => c.id === chapter.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = chapter;
        return next.sort((a, b) => a.order - b.order);
      }
      return [...prev, chapter].sort((a, b) => a.order - b.order);
    });
    if (user && canManage) {
      await saveChronicleToFirestore(chapter, user.uid);
    }
  };

  const handleDeleteChapter = async (chapterId: string) => {
    setChronicles((prev) => prev.filter((c) => c.id !== chapterId));
    if (user && canManage) {
      await deleteChronicleFromFirestore(chapterId);
    }
  };

  const handleSaveTag = async (tag: ClanTag) => {
    setTags((prev) => {
      const idx = prev.findIndex((t) => t.id === tag.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = tag;
        return next.sort((a, b) => a.order - b.order);
      }
      return [...prev, tag].sort((a, b) => a.order - b.order);
    });
    if (user && canManage) {
      await saveTagToFirestore(tag, user.uid);
    }
  };

  const handleDeleteTag = async (tagId: string) => {
    const removedAssignmentIds = tagAssignments
      .filter((a) => a.tagId === tagId)
      .map((a) => a.id);
    setTags((prev) => prev.filter((t) => t.id !== tagId));
    setTagAssignments((prev) => prev.filter((a) => a.tagId !== tagId));
    if (user && canManage) {
      try {
        await deleteTagFromFirestore(tagId);
        if (removedAssignmentIds.length > 0) {
          await deleteDocsByIdsFromFirestore('tagAssignments', removedAssignmentIds);
        }
      } catch (err) {
        reportCloudError('Xóa thẻ phân loại thất bại', err);
      }
    }
  };

  const handleSaveTagAssignment = async (assignment: TagAssignment) => {
    setTagAssignments((prev) => {
      const idx = prev.findIndex((a) => a.id === assignment.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = assignment;
        return next;
      }
      return [...prev, assignment];
    });
    if (user && canManage) {
      await saveTagAssignmentToFirestore(assignment, user.uid);
    }
  };

  const handleDeleteTagAssignment = async (assignmentId: string) => {
    setTagAssignments((prev) => prev.filter((a) => a.id !== assignmentId));
    if (user && canManage) {
      await deleteTagAssignmentFromFirestore(assignmentId);
    }
  };

  const handleSaveSetting = async (setting: ClanSetting) => {
    setSettings((prev) => {
      const idx = prev.findIndex((s) => s.key === setting.key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = setting;
        return next;
      }
      return [...prev, setting];
    });
    if (user && canManage) {
      await saveClanSettingToFirestore(setting, user.uid);
    }
  };

  const handleSaveEvent = async (event: ClanEvent) => {
    // MED-02: Upsert by event.id instead of blindly appending duplicates
    setEvents((prev) => {
      const idx = prev.findIndex((e) => e.id === event.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = event;
        return next;
      }
      return [...prev, event];
    });
    if (user && canManage) {
      try {
        await saveEventToFirestore(event, user.uid);
      } catch (err) {
        reportCloudError('Lưu sự kiện thất bại', err);
      }
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    setEvents((prev) => prev.filter((e) => e.id !== eventId));
    if (user && canManage) {
      await deleteEventFromFirestore(eventId);
    }
  };

  const handleBatchUpdateMembers = async (
    updatedMembers: Member[],
    changedMembers: Member[]
  ) => {
    setMembers(updatedMembers);
    if (user && canManage && changedMembers.length > 0) {
      await batchImportMembersToFirestore(changedMembers, user.uid);
      setCloudSynced(true);
    }
    if (changedMembers.length > 0) {
      await recordAudit({
        action: 'CHUAN_HOA_MO_PHAN',
        table: 'ThanhVien',
        targetId: 'BATCH_BURIAL',
        targetLabel: `Chuẩn hóa ${changedMembers.length} hồ sơ`,
        note: `Đã chuẩn hóa đồng loạt địa điểm an táng cho ${changedMembers.length} hồ sơ`,
      });
    }
  };

  const handleFilterHomeByTag = (tagId: string) => {
    setFilter((prev) => ({
      ...prev,
      subTab: 'all',
      tagId,
      drillGenerationKey: null,
      drillStatus: 'all',
    }));
    setActiveTab('directory');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitSuggestion = async (member: Member, note: string) => {
    const newReq: EditRequest = {
      id: sanitizeId(`REQ_${Date.now().toString(36)}`),
      requesterId: user?.uid ?? 'local_guest',
      requesterName: user?.displayName || user?.email || 'Thành viên dòng họ',
      memberId: member.id,
      memberName: member.fullName,
      note,
      status: 'pending',
    };
    setEditRequests((prev) => [newReq, ...prev]);
    if (user && user.emailVerified) {
      await submitEditRequestToFirestore({
        id: newReq.id,
        requesterId: user.uid,
        requesterName: newReq.requesterName,
        memberId: member.id,
        memberName: member.fullName,
        note,
      });
    }
  };

  const handleReviewEditRequest = async (
    requestId: string,
    status: 'approved' | 'rejected'
  ) => {
    setEditRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, status } : r))
    );
    if (user && canManage) {
      await updateEditRequestStatus(requestId, status);
    }
  };

  const handleSubmitVerificationRequest = async (member: Member, note: string) => {
    if (!user) return;
    try {
      const created = await submitVerificationRequestToFirestore(user, member, note);
      setVerificationRequests((prev) => [created, ...prev]);
    } catch (err) {
      reportCloudError('Gửi yêu cầu xác thực thất bại', err);
      throw err;
    }
  };

  const handleReviewVerificationRequest = async (
    req: VerificationRequest,
    decision: 'approved' | 'rejected' | 'revoked'
  ) => {
    if (!user || !canManage) return;
    setVerificationRequests((prev) =>
      prev.map((r) =>
        r.id === req.id
          ? {
              ...r,
              status: decision,
              reviewedBy: user.uid,
              updatedAt: new Date().toISOString(),
            }
          : r
      )
    );
    try {
      await reviewVerificationRequestInFirestore(req, decision, user);
    } catch (err) {
      reportCloudError('Cập nhật xác thực thành viên thất bại', err);
      throw err;
    }
  };

  const handleSaveHomeConfigToCloud = async (next: HomeCustomizationConfig) => {
    await handleSaveSetting({
      key: HOME_CUSTOMIZATION_SETTING_KEY,
      value: JSON.stringify(next),
      visibility: 'public',
    });
  };

  const handleSaveClanIdentity = async (nextName: string, nextMotto: string) => {
    await handleSaveSetting({ key: 'TenDongHo', value: nextName, visibility: 'public' });
    await handleSaveSetting({ key: 'KhauHieu', value: nextMotto, visibility: 'public' });
  };

  const handleNavigateWorkspaceTab = (tab: ActiveTab) => {
    if (tab !== 'gallery') setGalleryMemberFilterId(undefined);
    if (tab === 'events') setEventsPageTab('yearly');
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const workspaceContent = (
    <>
      {activeTab === 'home' && (
        <SearchHomeView
          members={activeMembers}
          marriages={marriages}
          events={events}
          lineageMap={lineageMap}
          clanStatsSummary={clanStatsSummary}
          verifiedMemberId={effectiveVerifiedMemberId}
          privatePiiMap={canManage ? privatePiiMap : undefined}
          memberEmailsMap={memberEmailsMap}
          clanName={clanName}
          motto={clanMotto}
          chronicleQuote={chronicleQuote}
          upcomingAlerts={alertsBundle.upcoming}
          homeConfig={homeConfig}
          isAdmin={isAdmin}
          canManage={canManage}
          onChangeHomeConfig={handleChangeHomeConfig}
          onResetHomeConfig={handleResetHomeConfig}
          onSaveHomeConfigToCloud={handleSaveHomeConfigToCloud}
          onSaveClanIdentity={handleSaveClanIdentity}
          onQuickViewProfile={openQuickProfile}
          onOpenTree={openTree}
          onNavigateTab={handleNavigateWorkspaceTab}
          onOpenAlerts={() => setAlertsDrawerOpen(true)}
        />
      )}

      {activeTab === 'directory' && (
        <HomeDirectoryView
          members={activeMembers}
          tags={tags}
          effectiveTagMap={effectiveTagMap}
          lineageMap={lineageMap}
          isolatedIds={isolatedIds}
          myMemberId={effectiveVerifiedMemberId}
          privatePiiMap={canManage ? privatePiiMap : undefined}
          memberEmailsMap={memberEmailsMap}
          filter={filter}
          onFilterChange={setFilter}
          onSelectProfile={openQuickProfile}
          onOpenTree={openTree}
        />
      )}

      {activeTab === 'profile' && activeProfile && (
        <ProfileView
          member={activeProfile}
          members={activeMembers}
          marriages={marriages}
          lineageMap={lineageMap}
          memberTags={effectiveTagMap.get(activeProfile.id) ?? []}
          memberMedia={activeProfileMedia}
          events={events}
          canEditDirectly={canManage}
          canViewPrivatePii={
            canManage ||
            (roleTier === 'verified_member' && effectiveVerifiedMemberId === activeProfile.id)
          }
          isSignedIn={Boolean(user)}
          roleTier={roleTier}
          privatePii={privatePiiMap[activeProfile.id] ?? null}
          myMemberId={effectiveVerifiedMemberId}
          viewCount={profileViews[activeProfile.id] ?? 1}
          onLoadPrivatePii={handleLoadPrivatePii}
          onQuickAttachMedia={handleSaveMedia}
          onSelfUpdateProfile={handleSelfUpdateProfile}
          onDeleteMember={handleDeleteMember}
          onAddNewMember={() =>
            setAdminModalState({ open: true, tab: 'member', editingMember: null })
          }
          onSignIn={handleSignIn}
          onOpenVerification={() =>
            setAdminModalState({ open: true, tab: 'account', editingMember: null })
          }
          onSelectProfile={openProfile}
          onOpenTree={openTree}
          onOpenKinshipWith={openKinshipWith}
          onOpenGalleryForMember={(mid) => {
            setGalleryMemberFilterId(mid);
            setActiveTab('gallery');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onEditMember={(m) =>
            setAdminModalState({ open: true, tab: 'member', editingMember: m })
          }
          onSubmitSuggestion={handleSubmitSuggestion}
          onBackHome={() => setActiveTab('directory')}
        />
      )}

      {activeTab === 'tree' && (
        <PedigreeTreeView
          focusId={treeFocusId}
          members={activeMembers}
          marriages={marriages}
          lineageMap={lineageMap}
          initialMode="v2"
          onChangeFocus={setTreeFocusId}
          onSelectProfile={openQuickProfile}
          onOpenKinshipWith={openKinshipWith}
        />
      )}

      {activeTab === 'relationship' && (
        <KinshipView
          members={activeMembers}
          marriages={marriages}
          lineageMap={lineageMap}
          personAId={kinshipAId}
          personBId={kinshipBId}
          onChangeA={setKinshipAId}
          onChangeB={setKinshipBId}
          onSelectProfile={openQuickProfile}
          onOpenTree={openTree}
        />
      )}

      {activeTab === 'stats' && (
        <StatsView
          stats={stats}
          members={activeMembers}
          marriages={marriages}
          tags={tags}
          chronicles={chronicles}
          lineageMap={lineageMap}
          clanStatsSummary={clanStatsSummary}
          onSelectProfile={openQuickProfile}
          onFilterHomeByTag={handleFilterHomeByTag}
          onOpenBurialDirectory={() => {
            setEventsPageTab('burial');
            setActiveTab('events');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {activeTab === 'events' && (
        <EventsModal
          key={`events-page-${eventsPageTab}`}
          asPage
          events={events}
          members={activeMembers}
          lineageMap={lineageMap}
          initialTab={eventsPageTab}
          isAdmin={canManage}
          onSelectProfile={openQuickProfile}
          onSaveEvent={handleSaveEvent}
          onDeleteEvent={handleDeleteEvent}
          onBatchUpdateMembers={handleBatchUpdateMembers}
        />
      )}

      {activeTab === 'gallery' && (
        <MediaGalleryModal
          key={`gallery-page-${galleryMemberFilterId ?? 'all'}`}
          asPage
          albums={albums}
          media={activeMedia}
          members={activeMembers}
          initialMemberId={galleryMemberFilterId}
          canManage={canManage}
          roleTier={roleTier}
          isSignedIn={Boolean(user)}
          verifiedMemberId={effectiveVerifiedMemberId}
          onSelectProfile={openQuickProfile}
          onSaveAlbum={handleSaveAlbum}
          onDeleteAlbum={handleDeleteAlbum}
          onSaveMedia={handleSaveMedia}
          onDeleteMedia={handleDeleteMedia}
          onSetMemberPhoto={handleSetMemberPhoto}
        />
      )}

      {activeTab === 'chronicle' && (
        <ChronicleModal
          asPage
          chapters={chronicles}
          canManage={canManage}
          onSelectProfile={openQuickProfile}
          onSaveChapter={handleSaveChapter}
          onDeleteChapter={handleDeleteChapter}
        />
      )}
    </>
  );

  return (
    <>
      <AppShell
        activeTab={activeTab}
        clanName={clanName}
        unreadAlertsCount={alertsBundle.unreadCount}
        a11y={a11y}
        user={user}
        roleTier={roleTier}
        verifiedMember={verifiedIdentityMember}
        isSignedIn={Boolean(user)}
        canManage={canManage}
        hiddenFeatures={homeConfig.hiddenFeatures}
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
        onNavigateTab={handleNavigateWorkspaceTab}
        onOpenCommandPalette={() => setShowCommandPalette(true)}
        onOpenAlerts={() => setAlertsDrawerOpen(true)}
        onOpenA11y={() => setShowA11yModal(true)}
        onOpenAdmin={() =>
          setAdminModalState({ open: true, tab: 'account', editingMember: null })
        }
        onOpenMyProfile={() => {
          if (effectiveVerifiedMemberId) {
            openProfile(effectiveVerifiedMemberId);
          } else if (activeProfile) {
            openProfile(activeProfile.id);
          } else {
            setActiveTab('profile');
          }
        }}
        onOpenTimeline={() => {
          setActiveTab('chronicle');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenYearlyCalendar={() => {
          setEventsPageTab('yearly');
          setActiveTab('events');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenBurials={() => {
          setEventsPageTab('burial');
          setActiveTab('events');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        legacyGasUrl={legacyGasUrl}
      >
        {workspaceContent}
      </AppShell>

      {/* Right Slide-Over Drawers: Quick Profile & 3-Tab Alerts */}
      <QuickProfileDrawer
        memberId={quickProfileId}
        members={activeMembers}
        marriages={marriages}
        lineageMap={lineageMap}
        myMemberId={effectiveVerifiedMemberId}
        onSelectQuickMember={openQuickProfile}
        onOpenFullProfile={openProfile}
        onOpenTree={openTree}
        onOpenKinshipWith={openKinshipWith}
        onClose={() => setQuickProfileId(null)}
      />

      <AlertsDrawer
        open={alertsDrawerOpen}
        bundle={alertsBundle}
        scope={alertScope}
        hasIdentity={Boolean(effectiveVerifiedMemberId)}
        identityName={verifiedIdentityMember?.fullName}
        onChangeScope={setAlertScope}
        onMarkAllSeen={handleMarkAlertsSeen}
        onSelectMember={openQuickProfile}
        onOpenEventsPage={() => {
          setEventsPageTab('yearly');
          setActiveTab('events');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onClose={() => setAlertsDrawerOpen(false)}
      />

      {/* Focused Utility Modals */}
      {showA11yModal && (
        <AccessibilityModal
          config={a11y}
          onChange={setA11y}
          onClose={() => setShowA11yModal(false)}
        />
      )}

      {adminModalState.open && (
        <AdminPortalModal
          initialTab={adminModalState.tab}
          editingMember={adminModalState.editingMember}
          editingPrivatePii={
            adminModalState.editingMember
              ? privatePiiMap[adminModalState.editingMember.id] ?? null
              : null
          }
          members={members}
          marriages={marriages}
          tags={tags}
          tagAssignments={tagAssignments}
          albums={albums}
          media={media}
          events={events}
          chronicles={chronicles}
          settings={settings}
          auditLogs={auditLogs}
          privatePiiMap={privatePiiMap}
          lineageMap={lineageMap}
          user={user}
          isAdmin={isAdmin}
          isManager={isManager}
          roleTier={roleTier}
          verifiedMemberId={effectiveVerifiedMemberId}
          verificationRequests={verificationRequests}
          userAccounts={userAccounts}
          adminRecords={adminRecords}
          managerRecords={managerRecords}
          roleBindings={roleBindings}
          editRequests={editRequests}
          cloudSynced={cloudSynced}
          onClose={() =>
            setAdminModalState({ open: false, tab: 'account', editingMember: null })
          }
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onSeedCloud={handleSeedCloud}
          onSaveRoleBinding={handleSaveRoleBinding}
          onDeleteRoleBinding={handleDeleteRoleBinding}
          onToggleAdminGrant={handleToggleAdminGrant}
          onToggleManagerGrant={handleToggleManagerGrant}
          onSubmitVerificationRequest={handleSubmitVerificationRequest}
          onReviewVerificationRequest={handleReviewVerificationRequest}
          onSaveMember={handleSaveMember}
          onDeleteMember={handleDeleteMember}
          onRestoreMember={handleRestoreMember}
          onPurgeMember={handlePurgeMember}
          onRestoreMedia={handleRestoreMedia}
          onPurgeMedia={handlePurgeMedia}
          onRollbackMember={handleRollbackMember}
          onExecuteMerge={handleExecuteMerge}
          onSaveTag={handleSaveTag}
          onDeleteTag={handleDeleteTag}
          onSaveTagAssignment={handleSaveTagAssignment}
          onDeleteTagAssignment={handleDeleteTagAssignment}
          onSaveSetting={handleSaveSetting}
          onImportBundle={handleImportBundle}
          onImportGedcom={handleImportGedcom}
          onReviewEditRequest={handleReviewEditRequest}
        />
      )}

      {showCommandPalette && (
        <CommandPaletteModal
          members={activeMembers}
          events={events}
          chronicles={chronicles}
          lineageMap={lineageMap}
          memberEmailsMap={memberEmailsMap}
          onSelectMember={openQuickProfile}
          onOpenMemberTree={openTree}
          onOpenEvents={() => {
            setEventsPageTab('yearly');
            setActiveTab('events');
          }}
          onOpenChronicle={() => setActiveTab('chronicle')}
          onClose={() => setShowCommandPalette(false)}
        />
      )}

      {cloudErrorToast && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-[90] max-w-md rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 shadow-lg flex items-start gap-3"
        >
          <span className="flex-1 leading-relaxed">{cloudErrorToast}</span>
          <button
            type="button"
            onClick={() => setCloudErrorToast(null)}
            className="shrink-0 rounded-lg px-2 py-0.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            Đóng
          </button>
        </div>
      )}

      <OfflineBanner />
    </>
  );
}
