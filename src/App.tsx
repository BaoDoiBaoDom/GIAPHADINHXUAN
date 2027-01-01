import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { SEED_CHRONICLES, SEED_EVENTS, SEED_MEMBERS } from './data/seedData';
import {
  SEED_ALBUMS,
  SEED_MARRIAGES,
  SEED_MEDIA,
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
  ClanFundTransaction,
  ClanMessage,
  ClanMessageStatus,
  ClanSetting,
  ClanTag,
  EditRequest,
  FullMigrationReport,
  HomeCustomizationConfig,
  InboxReplyItem,
  InboxThread,
  InboxThreadStatus,
  ManagerRegistryRecord,
  Marriage,
  MediaItem,
  Member,
  MemberFilter,
  MemberPrivatePii,
  OcrMemberCandidate,
  RoleBindingRecord,
  ScholarshipAward,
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
import { detectMediaSource } from './utils/phase3Tools';
import {
  createAuditEntry,
  planMemberPurge,
  planMemberRollback,
  type MergePlanResult,
} from './utils/phase4Tools';
import type { MemberFormFamilyOps } from './utils/memberFormTools';
import {
  bumpManifestCollection,
  diffSyncManifests,
  resolveUserRoleTier,
  type SyncCollectionKey,
} from './utils/syncEngine';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  BOOTSTRAP_ADMIN_EMAILS,
  VersionConflictError,
  auth,
  formatFriendlyCloudError,
  googleProvider,
} from './lib/firebase';
import {
  adminUpdateUserVerifiedMember,
  batchImportFullBundleToFirestore,
  batchImportMembersToFirestore,
  batchImportRoleBindingsToFirestore,
  batchSaveMediaItemsToFirestore,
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
  fetchMyRoleBindingByPhone,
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
  updateOwnUserPhone,
} from './lib/genealogyService';
import {
  DEFAULT_HOME_CUSTOMIZATION,
  HOME_CUSTOMIZATION_SETTING_KEY,
  HOME_CUSTOMIZATION_STORAGE_KEY,
  LEGACY_GAS_URL_SETTING_KEY,
  PUBLIC_CHAT_DIRECTORY_SETTING_KEY,
  buildAuthorizedMemberEmailMap,
  buildRegisteredChatContacts,
  buildUnifiedAccountDirectory,
  canEditMemberRecord,
  canViewMediaItem,
  computeFiveGenScopeIds,
  getUserAuthPhone,
  isBootstrapAdminEmail,
  isUserAuthVerified,
  normalizeEmail,
  normalizeRoleTo4Tier,
  parseHomeCustomization,
  parsePublicChatDirectory,
  phonesMatch,
  planGasAccountSync,
  resolveCurrentUserIdentity,
  sanitizeLegacyGasUrl,
  serializePublicChatDirectory,
} from './utils/rbacTools';
import { AppShell } from './components/AppShell';
import { AuthSignInModal } from './components/AuthSignInModal';
import { SearchHomeView } from './components/SearchHomeView';
import { AlertsDrawer } from './components/AlertsDrawer';
import { QuickProfileDrawer } from './components/QuickProfileDrawer';
import { HomeDirectoryView } from './components/HomeDirectoryView';
import { ProfileView } from './components/ProfileView';
import { PedigreeTreeView } from './components/PedigreeTreeView';
import { KinshipView } from './components/KinshipView';
import { StatsView } from './components/StatsView';
import { EventsModal, type EventsModalTab } from './components/EventsModal';
import { ChronicleModal, type TimelineHubView } from './components/ChronicleModal';
import { MediaGalleryModal } from './components/MediaGalleryModal';
import { AdminPortalModal, type AdminModalTab } from './components/AdminPortalModal';
import { UserAccountModal } from './components/UserAccountModal';
import {
  AccessibilityModal,
  DEFAULT_A11Y_CONFIG,
  normalizeA11yConfig,
  type A11yConfig,
} from './components/AccessibilityModal';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { CommunityHubView } from './components/CommunityHubView';
import { ClanFundsView } from './components/ClanFundsView';
import { ClanMapView } from './components/ClanMapView';
import { HeritageStudioView } from './components/HeritageStudioView';
import { OfflineBanner, PWAUpdateBanner } from './components/PWAControls';
import {
  SEED_CLAN_MESSAGES,
  SEED_FUND_TRANSACTIONS,
  SEED_INBOX_THREADS,
  SEED_SCHOLARSHIP_AWARDS,
} from './data/seedV54';
import {
  createInboxThreadInFirestore,
  deleteClanMessageFromFirestore,
  deleteFundTransactionFromFirestore,
  deleteInboxThreadFromFirestore,
  deleteScholarshipAwardFromFirestore,
  fetchGuestInboxThreadByCode,
  fetchPublicFundTransactions,
  fetchPublicScholarshipAwards,
  generateGuestTicketId,
  isGuestTicketId,
  moderateClanMessageInFirestore,
  postClanMessageToFirestore,
  saveFundTransactionToFirestore,
  saveScholarshipAwardToFirestore,
  subscribeClanMessages,
  subscribeGuestInboxThreads,
  subscribeInboxThreads,
  subscribeUserPresence,
  updateInboxThreadInFirestore,
  upsertUserPresenceToFirestore,
  V54RulesPendingError,
} from './lib/v54Service';
import {
  COMMUNITY_SETTINGS_KEY,
  GUEST_AUTO_APPROVE_SETTING_KEY,
  PRESENCE_HEARTBEAT_INTERVAL_MS,
  getThreadLatestActivityIso,
  isDmThreadParticipant,
  isInboxThreadUnreadForUser,
  loadInboxReadMap,
  parseCommunitySettings,
  parseDmThreadMeta,
  sanitizeMessageText,
  saveInboxReadMap,
  serializeCommunitySettings,
  type CommunityInboxSettings,
  type ThreadReadStateMap,
  type UserPresenceRecord,
} from './utils/v54Tools';
import { buildAlertsBundle, type AlertScope } from './utils/alerts';
import {
  canonicalUrlFingerprint,
  getMediaStorageConfig,
  planAlbumDeduplication,
  planMediaDeduplication,
  planPrivatizeAvatarMedia,
} from './utils/mediaTools';
import {
  buildNewRelativeDraft,
  planLinkParentChild,
  planLinkSibling,
  planLinkSpouseMarriage,
  planUnlinkParentChild,
  planUnlinkSibling,
  planUnlinkSpouseMarriage,
  planUpdateSpouseMarriage,
  type RelationPlanResult,
  type RelativeCreationDraft,
  type RelativeCreationRole,
} from './utils/relationshipEngine';
import { sanitizeId } from './utils/validation';
import {
  loadSavedFocusMemberId,
  resolveActiveFocusMemberId,
  saveFocusMemberId,
} from './utils/focusResolver';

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
const STORAGE_CLAN_MESSAGES_KEY = 'dx_tocpha_clan_messages_v54';
const STORAGE_INBOX_THREADS_KEY = 'dx_tocpha_inbox_threads_v54';
const STORAGE_FUND_TX_KEY = 'dx_tocpha_fund_tx_v54';
const STORAGE_SCHOLARSHIPS_KEY = 'dx_tocpha_scholarships_v54';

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
  const [privatePiiMap, setPrivatePiiMap] = useState<Record<string, MemberPrivatePii>>({});
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [roleBindings, setRoleBindings] = useState<RoleBindingRecord[]>([]);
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

  // v5.4 Community, Funds & Scholarships state (localStorage cached + Firestore synced)
  const [clanMessages, setClanMessages] = useState<ClanMessage[]>(() =>
    loadLocal<ClanMessage[]>(STORAGE_CLAN_MESSAGES_KEY, SEED_CLAN_MESSAGES)
  );
  const [inboxThreads, setInboxThreads] = useState<InboxThread[]>(() =>
    loadLocal<InboxThread[]>(STORAGE_INBOX_THREADS_KEY, SEED_INBOX_THREADS)
  );
  const [guestTicketIds, setGuestTicketIds] = useState<string[]>(() =>
    loadLocal<string[]>('dinhxuan_guest_inbox_tickets_v1', []).filter(isGuestTicketId).slice(0, 5)
  );
  const [fundTransactions, setFundTransactions] = useState<ClanFundTransaction[]>(() =>
    loadLocal<ClanFundTransaction[]>(STORAGE_FUND_TX_KEY, SEED_FUND_TRANSACTIONS)
  );
  const [scholarshipAwards, setScholarshipAwards] = useState<ScholarshipAward[]>(() =>
    loadLocal<ScholarshipAward[]>(STORAGE_SCHOLARSHIPS_KEY, SEED_SCHOLARSHIP_AWARDS)
  );

  const [initialSavedFocusId] = useState<string | null>(() => loadSavedFocusMemberId());
  const hasManualFocusRef = useRef<boolean>(Boolean(initialSavedFocusId));
  const [selectedProfileId, setSelectedProfileId] = useState<string>(() => initialSavedFocusId ?? '');
  const [treeFocusId, setTreeFocusId] = useState<string>(() => initialSavedFocusId ?? '');
  const [kinshipAId, setKinshipAId] = useState<string>(() => initialSavedFocusId ?? '');
  const [kinshipBId, setKinshipBId] = useState<string>('');

  const syncObservedFocus = useCallback(
    (memberId: string, options?: { syncProfile?: boolean }) => {
      if (!memberId) return;
      hasManualFocusRef.current = true;
      setTreeFocusId(memberId);
      if (options?.syncProfile !== false) {
        setSelectedProfileId(memberId);
      }
      saveFocusMemberId(memberId);
    },
    []
  );

  const [filter, setFilter] = useState<MemberFilter>({
    search: '',
    subTab: 'dinhxuan',
    includeInLaws: true,
    generation: 'all',
    branch: 'all',
    tagId: 'all',
    gender: 'all',
    status: 'living',
    province: 'all',
    onlyClanMemorial: false,
    drillGenerationKey: null,
    drillStatus: 'all',
    drillGender: 'all',
  });

  // Workspace Drawers, Pickers & Full-Page Sub-State
  const [quickProfileId, setQuickProfileId] = useState<string | null>(null);
  const [alertsDrawerOpen, setAlertsDrawerOpen] = useState(false);
  const [alertScope, setAlertScope] = useState<AlertScope>('five_gen');
  const [seenAlertIds, setSeenAlertIds] = useState<string[]>(() =>
    loadLocal<string[]>(STORAGE_ALERTS_SEEN_KEY, [])
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    loadLocal<boolean>(STORAGE_SIDEBAR_KEY, false)
  );
  const [eventsPageTab, setEventsPageTab] = useState<EventsModalTab>('yearly');
  const [chronicleInitialView, setChronicleInitialView] = useState<TimelineHubView>('timeline');
  const [galleryMemberFilterId, setGalleryMemberFilterId] = useState<string | undefined>(
    undefined
  );
  const [showA11yModal, setShowA11yModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [pendingRelativeDraft, setPendingRelativeDraft] = useState<RelativeCreationDraft | null>(
    null
  );
  const [adminModalState, setAdminModalState] = useState<{
    open: boolean;
    tab: AdminModalTab;
    editingMember: Member | null;
  }>({ open: false, tab: 'account', editingMember: null });
  const [showUserAccountModal, setShowUserAccountModal] = useState(false);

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

  // Accessibility preferences (auto-migrates older v4.5 saved objects)
  const [a11y, setA11y] = useState<A11yConfig>(() =>
    normalizeA11yConfig(loadLocal<Partial<A11yConfig>>(STORAGE_A11Y_KEY, DEFAULT_A11Y_CONFIG))
  );

  // Firebase auth, 4-tier RBAC (guest / verified_member / manager / admin) & delta sync state
  const [user, setUser] = useState<User | null>(null);
  const [showSignInModal, setShowSignInModal] = useState(false);
  const [firestoreIsAdmin, setFirestoreIsAdmin] = useState(false);
  const [firestoreIsManager, setFirestoreIsManager] = useState(false);
  const [verifiedMemberId, setVerifiedMemberId] = useState<string | undefined>(undefined);
  const [ownPhone, setOwnPhone] = useState<string>('');
  const [verificationRequests, setVerificationRequests] = useState<VerificationRequest[]>([]);
  const [presenceRecords, setPresenceRecords] = useState<UserPresenceRecord[]>([]);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [syncManifest, setSyncManifest] = useState<SyncManifest | null>(() =>
    loadLocal<SyncManifest | null>(STORAGE_SYNC_MANIFEST_KEY, null)
  );

  // Unified account directory (merges Email + Phone accounts belonging to the same identity)
  const unifiedAccounts = useMemo(
    () =>
      buildUnifiedAccountDirectory({
        userAccounts,
        adminRecords,
        managerRecords,
        roleBindings,
        members,
        privatePiiMap,
        bootstrapAdminEmail: BOOTSTRAP_ADMIN_EMAIL,
        bootstrapAdminEmails: BOOTSTRAP_ADMIN_EMAILS,
      }),
    [userAccounts, adminRecords, managerRecords, roleBindings, members, privatePiiMap]
  );

  const currentUserIdentity = useMemo(
    () =>
      resolveCurrentUserIdentity({
        user,
        userAccounts,
        adminRecords,
        managerRecords,
        roleBindings,
        members,
        privatePiiMap,
        bootstrapAdminEmail: BOOTSTRAP_ADMIN_EMAIL,
        bootstrapAdminEmails: BOOTSTRAP_ADMIN_EMAILS,
        firestoreIsAdmin,
        firestoreIsManager,
        firestoreVerifiedMemberId: verifiedMemberId,
        myRoleBinding,
        ownPhone,
      }),
    [
      user,
      userAccounts,
      adminRecords,
      managerRecords,
      roleBindings,
      members,
      privatePiiMap,
      firestoreIsAdmin,
      firestoreIsManager,
      verifiedMemberId,
      myRoleBinding,
      ownPhone,
    ]
  );

  const isAdmin = Boolean(currentUserIdentity?.isAdmin ?? firestoreIsAdmin);
  const isManager = Boolean(!isAdmin && (currentUserIdentity?.isManager ?? firestoreIsManager));
  const canManage = isAdmin || isManager;

  const effectiveVerifiedMemberId = useMemo(
    () =>
      currentUserIdentity?.verifiedMemberId ||
      verifiedMemberId ||
      (myRoleBinding?.status === 'active' ? myRoleBinding.memberId : undefined),
    [currentUserIdentity, verifiedMemberId, myRoleBinding]
  );

  const roleTier = useMemo(
    () =>
      currentUserIdentity?.role4Tier ??
      resolveUserRoleTier(user, isAdmin, effectiveVerifiedMemberId, isManager),
    [currentUserIdentity, user, isAdmin, effectiveVerifiedMemberId, isManager]
  );

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    setSystemPrefersDark(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  // Apply full A11y preferences to <html> (4 font sizes, 4 themes + auto browser dark mode, bold, spacing, font-family, motion)
  useEffect(() => {
    const norm = normalizeA11yConfig(a11y);
    const root = document.documentElement;
    if (norm.fontSize === 'normal') {
      root.removeAttribute('data-a11y-font');
    } else {
      root.setAttribute('data-a11y-font', norm.fontSize);
    }

    const effectiveContrast =
      norm.contrastMode === 'paper' && norm.autoDarkMode !== false && systemPrefersDark
        ? 'dark'
        : norm.contrastMode ?? 'paper';

    if (effectiveContrast === 'high' || effectiveContrast === 'warm' || effectiveContrast === 'dark') {
      root.setAttribute('data-a11y-contrast', effectiveContrast);
    } else {
      root.removeAttribute('data-a11y-contrast');
    }

    // Explicitly declare light-only vs dark color-scheme so PC/mobile browser Auto-Dark never force-inverts paper surfaces
    const resolvedScheme = effectiveContrast === 'dark' ? 'dark' : 'light only';
    root.style.colorScheme = resolvedScheme;
    const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (colorSchemeMeta) {
      colorSchemeMeta.setAttribute('content', resolvedScheme);
    }
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute(
        'content',
        effectiveContrast === 'dark'
          ? '#151412'
          : effectiveContrast === 'high'
            ? '#FFFFFF'
            : effectiveContrast === 'warm'
              ? '#F4EBDA'
              : '#FAF8F4'
      );
    }

    if (norm.boldText) {
      root.setAttribute('data-a11y-bold', 'on');
    } else {
      root.removeAttribute('data-a11y-bold');
    }

    if (norm.relaxedSpacing) {
      root.setAttribute('data-a11y-spacing', 'relaxed');
    } else {
      root.removeAttribute('data-a11y-spacing');
    }

    if (norm.readableFont) {
      root.setAttribute('data-a11y-font-family', 'sans');
    } else {
      root.removeAttribute('data-a11y-font-family');
    }

    if (norm.reducedMotion) {
      root.setAttribute('data-a11y-motion', 'reduce');
    } else {
      root.removeAttribute('data-a11y-motion');
    }

    try {
      localStorage.setItem(STORAGE_A11Y_KEY, JSON.stringify(norm));
    } catch {
      // ignore storage quota errors
    }
  }, [a11y, systemPrefersDark]);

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
      localStorage.setItem(STORAGE_VIEWS_KEY, JSON.stringify(profileViews));
      localStorage.setItem(STORAGE_ALERTS_SEEN_KEY, JSON.stringify(seenAlertIds.slice(-200)));
      localStorage.setItem(STORAGE_SIDEBAR_KEY, JSON.stringify(sidebarCollapsed));
      localStorage.setItem(STORAGE_CLAN_MESSAGES_KEY, JSON.stringify(clanMessages.slice(0, 150)));
      localStorage.setItem(STORAGE_INBOX_THREADS_KEY, JSON.stringify(inboxThreads.slice(0, 100)));
      localStorage.setItem(STORAGE_FUND_TX_KEY, JSON.stringify(fundTransactions.slice(0, 500)));
      localStorage.setItem(STORAGE_SCHOLARSHIPS_KEY, JSON.stringify(scholarshipAwards.slice(0, 300)));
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
    clanMessages,
    inboxThreads,
    fundTransactions,
    scholarshipAwards,
  ]);

  // Always mirror cloud Home Customization saved by Manager/Admin across Web & Mobile PWA
  useEffect(() => {
    const cloudHomeSetting = settings.find((s) => s.key === HOME_CUSTOMIZATION_SETTING_KEY)?.value;
    if (!cloudHomeSetting) return;
    const parsed = parseHomeCustomization(cloudHomeSetting);
    setHomeConfig(parsed);
    try {
      localStorage.setItem(HOME_CUSTOMIZATION_STORAGE_KEY, JSON.stringify(parsed));
    } catch {
      // ignore storage quota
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

      // Always refresh lightweight `settings` so Web Home Customization & Clan Identity stay synced on Mobile PWA
      const need = new Set<string>([...changedKeys, 'settings']);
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

      // Refresh v5.4 Funds & Scholarships (silently fallback to local cache if rules not yet published)
      const [cloudFunds, cloudAwards] = await Promise.all([
        fetchPublicFundTransactions().catch(() => null),
        fetchPublicScholarshipAwards().catch(() => null),
      ]);
      if (cloudFunds && cloudFunds.length > 0) setFundTransactions(cloudFunds);
      if (cloudAwards && cloudAwards.length > 0) setScholarshipAwards(cloudAwards);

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
    let lastCheckedAt = Date.now();
    const handleResume = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastCheckedAt < 45_000) return;
      lastCheckedAt = now;
      void refreshCloudData();
    };
    document.addEventListener('visibilitychange', handleResume);
    return () => document.removeEventListener('visibilitychange', handleResume);
  }, [refreshCloudData]);

  // Auth state observer (4-Tier RBAC: guest / verified_member / manager / admin)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setFirestoreIsAdmin(false);
        setFirestoreIsManager(false);
        setVerifiedMemberId(undefined);
        setOwnPhone('');
        setMyRoleBinding(null);
        setUserAccounts([]);
        setAdminRecords([]);
        setManagerRecords([]);
        setVerificationRequests([]);
        setEditRequests([]);
        setAuditLogs([]);
        setRoleBindings([]);
        setPrivatePiiMap({});
        setAdminModalState({ open: false, tab: 'account', editingMember: null });
        setShowUserAccountModal(false);
        try {
          localStorage.removeItem(STORAGE_AUDIT_KEY);
          localStorage.removeItem(STORAGE_ROLE_BINDINGS_KEY);
        } catch {
          // ignore storage errors
        }
        return;
      }
      try {
        const authPhone = getUserAuthPhone(nextUser);
        const [adminFlag, managerFlag, emailBinding, phoneBinding] = await Promise.all([
          checkIsAdmin(nextUser),
          checkIsManager(nextUser),
          nextUser.email ? fetchMyRoleBindingByEmail(nextUser.email) : Promise.resolve(null),
          authPhone ? fetchMyRoleBindingByPhone(authPhone) : Promise.resolve(null),
        ]);
        const cachedBindings: RoleBindingRecord[] = [];
        const localPhoneBinding = authPhone
          ? cachedBindings.find(
              (rb) => rb.status === 'active' && phonesMatch(rb.phone, authPhone)
            ) ?? null
          : null;
        const localEmailBinding = nextUser.email
          ? cachedBindings.find(
              (rb) =>
                rb.status === 'active' &&
                normalizeEmail(rb.email) === normalizeEmail(nextUser.email)
            ) ?? null
          : null;
        const binding = emailBinding ?? phoneBinding ?? localEmailBinding ?? localPhoneBinding;
        const bindingTier =
          binding && binding.status === 'active' ? normalizeRoleTo4Tier(binding.role) : 'guest';
        const resolvedAdminFlag = adminFlag || bindingTier === 'admin';
        const resolvedManagerFlag = !resolvedAdminFlag && (managerFlag || bindingTier === 'manager');
        const canManageFlag = resolvedAdminFlag || resolvedManagerFlag;
        setFirestoreIsAdmin(resolvedAdminFlag);
        setFirestoreIsManager(resolvedManagerFlag);
        setMyRoleBinding(binding);
        await syncUserProfile(nextUser, {
          phone:
            (binding?.status === 'active' ? binding.phone : undefined) ||
            authPhone ||
            undefined,
          linkedMemberId: binding?.status === 'active' ? binding.memberId : undefined,
        }).catch(() => {});
        const [reqs, accountProfile, verifReqs] = await Promise.all([
          fetchEditRequests(nextUser, canManageFlag).catch(() => []),
          fetchUserAccountProfile(nextUser.uid).catch(() => ({
            verifiedMemberId: undefined,
            phone: undefined,
          })),
          fetchVerificationRequests(nextUser, canManageFlag).catch(() => []),
        ]);
        setEditRequests(reqs);
        setVerificationRequests(verifReqs);
        const resolvedVerifiedId =
          accountProfile.verifiedMemberId ||
          (binding?.status === 'active' ? binding.memberId : undefined) ||
          undefined;
        setVerifiedMemberId(resolvedVerifiedId);
        setOwnPhone(accountProfile.phone || binding?.phone || authPhone || '');
        if (resolvedVerifiedId) {
          fetchMemberPrivatePii(resolvedVerifiedId)
            .then((ownPii) => {
              if (ownPii) {
                setPrivatePiiMap((prev) => ({ ...prev, [resolvedVerifiedId]: ownPii }));
              }
            })
            .catch(() => {});
        }

        // Fetch media & albums according to 4-tier RBAC scope (includes internal/own media for signed-in users)
        const [scopedAlbums, scopedMedia] = await Promise.all([
          fetchPublicAlbums({
            includeAll: canManageFlag,
            includeMembers: true,
            ownMemberId: resolvedVerifiedId,
          }).catch(() => null),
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

  // Persist guest's saved 2-way BQT ticket IDs on this device (max 5 for quota hygiene)
  useEffect(() => {
    try {
      localStorage.setItem('dinhxuan_guest_inbox_tickets_v1', JSON.stringify(guestTicketIds.slice(0, 5)));
    } catch {
      // Ignore storage quota errors
    }
  }, [guestTicketIds]);

  // v5.4 Real-time subscriptions for Community Chat & Private Inbox (graceful fallback if rules pending)
  useEffect(() => {
    const unsubMessages = subscribeClanMessages(
      canManage,
      (cloudMsgs) => {
        setClanMessages((prev) => {
          const cloudIds = new Set(cloudMsgs.map((m) => m.id));
          // Preserve guest's own pending messages from this session until BQT approves them
          const localPendingGuestMsgs = canManage
            ? []
            : prev.filter(
                (m) =>
                  m.status === 'pending' &&
                  m.senderType === 'guest' &&
                  !cloudIds.has(m.id)
              );
          if (cloudMsgs.length === 0 && localPendingGuestMsgs.length === 0) {
            return prev.length > 0 ? prev : SEED_CLAN_MESSAGES;
          }
          return [...localPendingGuestMsgs, ...cloudMsgs].sort((a, b) =>
            (b.createdAt || '').localeCompare(a.createdAt || '')
          );
        });
      },
      () => {
        // Keep local cache silently if offline or Firestore rules not yet updated
      }
    );
    return () => unsubMessages();
  }, [canManage]);

  useEffect(() => {
    if (!user) {
      if (guestTicketIds.length === 0) {
        setInboxThreads([]);
        return;
      }
      const unsubGuest = subscribeGuestInboxThreads(
        guestTicketIds,
        (cloudGuestThreads) => {
          setInboxThreads(cloudGuestThreads);
        },
        () => {
          // Keep current state silently on transient network blip
        }
      );
      return () => unsubGuest();
    }
    const unsubInbox = subscribeInboxThreads(
      user,
      canManage,
      (cloudThreads) => {
        setInboxThreads((prev) => {
          const cloudMap = new Map(cloudThreads.map((t) => [t.id, t]));
          // Keep any local-only DM threads (e.g. created offline or via Phone+PIN before cloud sync)
          const localOnlyDms = prev.filter(
            (t) => t.contactInfo?.startsWith('dm|') && !cloudMap.has(t.id)
          );
          return [...cloudThreads, ...localOnlyDms].sort((a, b) =>
            (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
          );
        });
      },
      () => {
        // Keep local cache silently if offline or Firestore rules not yet updated
      }
    );
    return () => unsubInbox();
  }, [user, canManage, guestTicketIds]);

  // Real-time User Presence: subscribe for signed-in accounts + quota-friendly 3-min heartbeat
  useEffect(() => {
    if (!user) {
      setPresenceRecords([]);
      return;
    }

    const unsubPresence = subscribeUserPresence(
      (records) => {
        setPresenceRecords(records);
      },
      () => {
        // Silent fallback if offline or presence rules not yet deployed
      }
    );

    const markOnline = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void upsertUserPresenceToFirestore(user.uid, 'online', effectiveVerifiedMemberId);
    };

    const markOffline = () => {
      void upsertUserPresenceToFirestore(user.uid, 'offline', effectiveVerifiedMemberId);
    };

    markOnline();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void upsertUserPresenceToFirestore(user.uid, 'online', effectiveVerifiedMemberId);
      }
    }, PRESENCE_HEARTBEAT_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        markOnline();
      } else {
        markOffline();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', markOffline);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', markOffline);
      unsubPresence();
    };
  }, [user, effectiveVerifiedMemberId]);

  const activeMembers = useMemo(() => getActiveMembers(members), [members]);
  const activeMedia = useMemo(() => media.filter((m) => !m.isDeleted), [media]);

  const fiveGenScopeIds = useMemo(
    () => computeFiveGenScopeIds(effectiveVerifiedMemberId, activeMembers, marriages),
    [effectiveVerifiedMemberId, activeMembers, marriages]
  );

  // Auto-sync focus & profile IDs whenever dataset or verified identity resolves (never traps user on a hardcoded default)
  useEffect(() => {
    if (activeMembers.length === 0) return;
    const idSet = new Set(activeMembers.map((m) => m.id));
    const savedId = loadSavedFocusMemberId();
    const resolvedFocus = resolveActiveFocusMemberId({
      activeMembers,
      currentFocusId: treeFocusId,
      hasManualFocus: hasManualFocusRef.current,
      savedFocusId: savedId,
      verifiedMemberId: effectiveVerifiedMemberId,
      selectedProfileId,
    });

    if (resolvedFocus && resolvedFocus !== treeFocusId) {
      setTreeFocusId(resolvedFocus);
    }

    const hasVerifiedInDataset = Boolean(
      effectiveVerifiedMemberId && idSet.has(effectiveVerifiedMemberId)
    );
    const shouldAdoptProfile =
      !idSet.has(selectedProfileId) ||
      (!hasManualFocusRef.current &&
        !savedId &&
        hasVerifiedInDataset &&
        selectedProfileId !== effectiveVerifiedMemberId);
    if (shouldAdoptProfile && resolvedFocus && resolvedFocus !== selectedProfileId) {
      setSelectedProfileId(resolvedFocus);
    }

    const preferredKinshipA =
      effectiveVerifiedMemberId && hasVerifiedInDataset
        ? effectiveVerifiedMemberId
        : resolvedFocus || activeMembers[0].id;
    const shouldUpdateKinshipA =
      !idSet.has(kinshipAId) ||
      (!hasManualFocusRef.current &&
        !savedId &&
        hasVerifiedInDataset &&
        kinshipAId !== effectiveVerifiedMemberId);
    const effectiveKinshipA = shouldUpdateKinshipA ? preferredKinshipA : kinshipAId;
    if (shouldUpdateKinshipA && preferredKinshipA !== kinshipAId) {
      setKinshipAId(preferredKinshipA);
    }

    if (!idSet.has(kinshipBId) || kinshipBId === effectiveKinshipA) {
      const alt = activeMembers.find((m) => m.id !== effectiveKinshipA)?.id ?? effectiveKinshipA;
      if (alt && alt !== kinshipBId) {
        setKinshipBId(alt);
      }
    }
  }, [activeMembers, effectiveVerifiedMemberId, selectedProfileId, treeFocusId, kinshipAId, kinshipBId]);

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
  const [cloudSuccessToast, setCloudSuccessToast] = useState<string | null>(null);
  const successToastTimerRef = useRef<number | null>(null);
  const showSuccessToast = useCallback((msg: string) => {
    setCloudSuccessToast(msg);
    if (successToastTimerRef.current) {
      window.clearTimeout(successToastTimerRef.current);
    }
    successToastTimerRef.current = window.setTimeout(() => {
      setCloudSuccessToast(null);
      successToastTimerRef.current = null;
    }, 4500);
  }, []);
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

  // Chỉ tài khoản đã đăng nhập (Google đã xác minh hoặc Số điện thoại Mã PIN) & định danh hồ sơ (hoặc Quản lý/Admin) mới dùng Chuông cảnh báo
  const canAccessAlerts = Boolean(
    isUserAuthVerified(user) && (Boolean(effectiveVerifiedMemberId) || canManage)
  );

  // Thành viên xác minh luôn tập trung trong phạm vi 5 đời; Quản lý/Admin mặc định 5 đời và có thể bật Toàn họ khi cần rà soát
  const effectiveAlertScope: AlertScope = canManage
    ? effectiveVerifiedMemberId
      ? alertScope
      : 'all'
    : 'five_gen';

  const alertsBundle = useMemo(
    () =>
      buildAlertsBundle({
        members: activeMembers,
        marriages,
        events,
        lineageMap,
        isolatedIds,
        myMemberId: effectiveVerifiedMemberId,
        scope: canAccessAlerts ? effectiveAlertScope : 'all',
        seenIds: seenAlertSet,
      }),
    [
      activeMembers,
      marriages,
      events,
      lineageMap,
      isolatedIds,
      effectiveVerifiedMemberId,
      canAccessAlerts,
      effectiveAlertScope,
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

  const communitySettings = useMemo<CommunityInboxSettings>(
    () =>
      parseCommunitySettings(
        settings.find((s) => s.key === COMMUNITY_SETTINGS_KEY)?.value,
        settings.find((s) => s.key === 'ChoPhepKhachNhanTin')?.value,
        settings.find((s) => s.key === GUEST_AUTO_APPROVE_SETTING_KEY)?.value
      ),
    [settings]
  );

  // Privacy-safe list of registered accounts available for 1-on-1 direct messaging in Hộp thư
  const publicChatDirectory = useMemo(
    () =>
      parsePublicChatDirectory(
        settings.find((s) => s.key === PUBLIC_CHAT_DIRECTORY_SETTING_KEY)?.value
      ),
    [settings]
  );

  const registeredChatContacts = useMemo(() => {
    const signedInMessageAuthors = clanMessages
      .filter((m): m is typeof m & { senderUid: string } => m.senderType === 'member' && Boolean(m.senderUid))
      .map((m) => ({
        uid: m.senderUid,
        name: m.senderName,
        memberId: m.senderMemberId,
      }));
    return buildRegisteredChatContacts({
      unifiedRows: unifiedAccounts,
      publicDirectory: publicChatDirectory,
      signedInMessageAuthors,
      currentIdentity: currentUserIdentity,
      includeAdminHints: canManage,
    });
  }, [unifiedAccounts, publicChatDirectory, clanMessages, currentUserIdentity, canManage]);

  // Keep privacy-safe public chat directory synced to Clan Settings whenever Managers/Admins load accounts
  useEffect(() => {
    if (!user || !canManage || unifiedAccounts.length === 0) return;
    const serialized = serializePublicChatDirectory(unifiedAccounts);
    const existing = settings.find((s) => s.key === PUBLIC_CHAT_DIRECTORY_SETTING_KEY)?.value;
    if (existing === serialized) return;
    const nextSetting: ClanSetting = {
      key: PUBLIC_CHAT_DIRECTORY_SETTING_KEY,
      value: serialized,
      visibility: 'public',
    };
    setSettings((prev) => {
      const idx = prev.findIndex((s) => s.key === PUBLIC_CHAT_DIRECTORY_SETTING_KEY);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = nextSetting;
        return next;
      }
      return [...prev, nextSetting];
    });
    saveClanSettingToFirestore(nextSetting, user.uid).catch(() => {});
  }, [user, canManage, unifiedAccounts, settings]);

  const ancestralHallAddress = useMemo(
    () => settings.find((s) => s.key === 'DiaChiNhaTho')?.value?.trim() || undefined,
    [settings]
  );

  // Per-account (and guest-local) persistent read receipts for Hộp thư
  const inboxReadIdentityKey = currentUserIdentity?.canonicalKey || user?.uid || 'guest_local';
  const [inboxReadMap, setInboxReadMap] = useState<ThreadReadStateMap>(() =>
    loadInboxReadMap(inboxReadIdentityKey)
  );

  useEffect(() => {
    setInboxReadMap(loadInboxReadMap(inboxReadIdentityKey));
  }, [inboxReadIdentityKey]);

  const markInboxThreadReadLocal = useCallback(
    (threadId: string, activityIso?: string) => {
      if (!inboxReadIdentityKey) return;
      const nowIso = new Date().toISOString();
      const seenIso = activityIso && activityIso > nowIso ? activityIso : nowIso;
      setInboxReadMap((prev) => {
        if (prev[threadId] && prev[threadId] >= seenIso) return prev;
        const next = { ...prev, [threadId]: seenIso };
        saveInboxReadMap(inboxReadIdentityKey, next);
        return next;
      });
    },
    [inboxReadIdentityKey]
  );

  const selfUidSet = useMemo(() => {
    const s = new Set<string>();
    if (user?.uid) s.add(user.uid);
    for (const u of currentUserIdentity?.linkedUids ?? []) {
      if (u) s.add(u);
    }
    return s;
  }, [user, currentUserIdentity]);

  const selfNameSet = useMemo(() => {
    const s = new Set<string>();
    const vm = effectiveVerifiedMemberId
      ? getMemberById(activeMembers, effectiveVerifiedMemberId)
      : undefined;
    for (const candidate of [
      vm?.fullName,
      currentUserIdentity?.displayName,
      user?.displayName,
      user?.email?.split('@')[0],
    ]) {
      const clean = (candidate ?? '').trim().toLowerCase();
      if (clean) s.add(clean);
    }
    return s;
  }, [activeMembers, effectiveVerifiedMemberId, currentUserIdentity, user]);

  const communityBadgeCount = useMemo(() => {
    if (!isUserAuthVerified(user)) return 0;
    const pendingMsgs = canManage ? clanMessages.filter((m) => m.status === 'pending').length : 0;
    const selfKey =
      currentUserIdentity?.canonicalKey ||
      (effectiveVerifiedMemberId ? `member:${effectiveVerifiedMemberId}` : user?.uid ? `uid:${user.uid}` : '');
    const unreadThreads = inboxThreads.filter((t) => {
      const dmMeta = parseDmThreadMeta(t.contactInfo);
      if (dmMeta) {
        if (!isDmThreadParticipant(t, currentUserIdentity)) return false;
      } else if (!canManage && !(t.senderUid && selfUidSet.has(t.senderUid))) {
        return false;
      }
      return isInboxThreadUnreadForUser({
        thread: t,
        readMap: inboxReadMap,
        selfUids: selfUidSet,
        selfCanonicalKey: selfKey,
        selfNames: selfNameSet,
        canManage,
      });
    }).length;
    return pendingMsgs + unreadThreads;
  }, [
    user,
    canManage,
    clanMessages,
    inboxThreads,
    currentUserIdentity,
    effectiveVerifiedMemberId,
    inboxReadMap,
    selfUidSet,
    selfNameSet,
  ]);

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
          itemTaggedMemberIds: item.taggedMemberIds,
          roleTier,
          isSignedIn: Boolean(user),
          verifiedMemberId: effectiveVerifiedMemberId,
          fiveGenScopeIds,
        })
    );
  }, [media, activeProfile, roleTier, user, effectiveVerifiedMemberId, fiveGenScopeIds]);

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

  // Legacy RBAC & Identified Account Management handlers (update React state strictly AFTER Firestore succeeds)
  const handleSaveRoleBinding = useCallback(
    async (binding: RoleBindingRecord, linkedUid?: string) => {
      const normalized: RoleBindingRecord = {
        ...binding,
        email: normalizeEmail(binding.email),
        updatedAt: new Date().toISOString(),
        updatedBy: user?.email ?? user?.phoneNumber ?? 'Quản trị cục bộ',
      };

      let nextAdminChange: 'add' | 'remove' | null = null;
      let nextManagerChange: 'add' | 'remove' | null = null;

      if (user && isAdmin) {
        try {
          await saveRoleBindingToFirestore(normalized, user.uid);
          if (linkedUid) {
            await adminUpdateUserVerifiedMember(
              linkedUid,
              normalized.status === 'active' ? normalized.memberId ?? '' : '',
              normalized.phone
            );
            const targetTier =
              normalized.status === 'active' ? normalizeRoleTo4Tier(normalized.role) : 'guest';
            const isBoot = isBootstrapAdminEmail(normalized.email);
            const hadAdminDoc = adminRecords.some((a) => a.uid === linkedUid);
            const hadManagerDoc = managerRecords.some((m) => m.uid === linkedUid);

            if (targetTier === 'admin') {
              if (!hadAdminDoc && !isBoot) {
                await grantAdminRoleToFirestore(linkedUid, normalized.email);
                nextAdminChange = 'add';
              }
              if (hadManagerDoc) {
                await revokeManagerRoleFromFirestore(linkedUid).catch(() => {});
                nextManagerChange = 'remove';
              }
            } else if (targetTier === 'manager') {
              if (!hadManagerDoc) {
                await grantManagerRoleToFirestore(linkedUid, normalized.email, user.uid);
                nextManagerChange = 'add';
              }
              if (hadAdminDoc && !isBoot) {
                await revokeAdminRoleFromFirestore(linkedUid).catch(() => {});
                nextAdminChange = 'remove';
              }
            } else {
              // Downgraded to verified_member / guest or revoked -> cleanly remove elevated role docs
              if (hadAdminDoc && !isBoot) {
                await revokeAdminRoleFromFirestore(linkedUid).catch(() => {});
                nextAdminChange = 'remove';
              }
              if (hadManagerDoc) {
                await revokeManagerRoleFromFirestore(linkedUid).catch(() => {});
                nextManagerChange = 'remove';
              }
            }
          }
        } catch (err) {
          reportCloudError('Lưu phân quyền tài khoản thất bại', err);
          throw err;
        }
      }

      // Commit React state only after Firestore write has succeeded
      setRoleBindings((prev) => {
        const idx = prev.findIndex((b) => b.id === normalized.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = normalized;
          return next;
        }
        return [normalized, ...prev];
      });

      if (linkedUid) {
        setUserAccounts((prev) =>
          prev.map((u) =>
            u.uid === linkedUid
              ? {
                  ...u,
                  verifiedMemberId:
                    normalized.status === 'active' ? normalized.memberId ?? u.verifiedMemberId : '',
                  phone: normalized.phone ?? u.phone,
                }
              : u
          )
        );
        if (nextAdminChange === 'add') {
          setAdminRecords((prev) =>
            prev.some((a) => a.uid === linkedUid)
              ? prev
              : [...prev, { uid: linkedUid, email: normalized.email, grantedAt: new Date().toISOString() }]
          );
        } else if (nextAdminChange === 'remove') {
          setAdminRecords((prev) => prev.filter((a) => a.uid !== linkedUid));
        }
        if (nextManagerChange === 'add') {
          setManagerRecords((prev) =>
            prev.some((m) => m.uid === linkedUid)
              ? prev
              : [...prev, { uid: linkedUid, email: normalized.email, grantedAt: new Date().toISOString() }]
          );
        } else if (nextManagerChange === 'remove') {
          setManagerRecords((prev) => prev.filter((m) => m.uid !== linkedUid));
        }
      }

      await recordAudit({
        action: 'CHINH_SUA',
        table: 'HeThong',
        targetId: normalized.id,
        targetLabel: normalized.phone || normalized.email,
        newValue: normalized,
        note: `Cập nhật phân quyền ${normalized.email} → ${normalized.role} (${normalized.status})`,
      });
    },
    [user, isAdmin, adminRecords, managerRecords, recordAudit, reportCloudError]
  );

  const handleUpdateOwnPhone = useCallback(
    async (phone: string) => {
      setOwnPhone(phone);
      if (!user) return;
      try {
        await updateOwnUserPhone(user, phone);
        setUserAccounts((prev) =>
          prev.map((u) => (u.uid === user.uid ? { ...u, phone: phone || undefined } : u))
        );
      } catch (err) {
        reportCloudError('Cập nhật số điện thoại thất bại', err);
        throw err;
      }
    },
    [user, reportCloudError]
  );

  const handleSyncGasAccounts = useCallback(async () => {
    const plan = planGasAccountSync({
      members: activeMembers,
      privatePiiMap,
      roleBindings,
      userAccounts,
      adminRecords,
      managerRecords,
    });

    if (plan.bindingsToSave.length > 0) {
      setRoleBindings((prev) => {
        const map = new Map(prev.map((b) => [b.id, b]));
        for (const b of plan.bindingsToSave) map.set(b.id, b);
        return [...map.values()];
      });
    }

    if (plan.usersToUpdate.length > 0) {
      const updateMap = new Map(plan.usersToUpdate.map((u) => [u.uid, u]));
      setUserAccounts((prev) =>
        prev.map((u) => {
          const patch = updateMap.get(u.uid);
          if (!patch) return u;
          return {
            ...u,
            verifiedMemberId: patch.verifiedMemberId ?? u.verifiedMemberId,
            phone: patch.phone ?? u.phone,
          };
        })
      );
    }

    let grantedRoles = 0;
    if (user && isAdmin) {
      for (const b of plan.bindingsToSave) {
        await saveRoleBindingToFirestore(b, user.uid);
      }
      for (const u of plan.usersToUpdate) {
        await adminUpdateUserVerifiedMember(u.uid, u.verifiedMemberId ?? '', u.phone);
      }
      for (const m of plan.managersToGrant) {
        await grantManagerRoleToFirestore(m.uid, m.email, user.uid);
        setManagerRecords((prev) =>
          prev.some((x) => x.uid === m.uid)
            ? prev
            : [...prev, { uid: m.uid, email: m.email, grantedAt: new Date().toISOString() }]
        );
        grantedRoles++;
      }
      for (const a of plan.adminsToGrant) {
        await grantAdminRoleToFirestore(a.uid, a.email).catch(() => {});
        grantedRoles++;
      }
    }

    return {
      syncedBindings: plan.bindingsToSave.length,
      updatedUsers: plan.usersToUpdate.length,
      grantedRoles,
    };
  }, [activeMembers, privatePiiMap, roleBindings, userAccounts, adminRecords, managerRecords, user, isAdmin]);

  const handleDeleteRoleBinding = useCallback(
    async (bindingId: string) => {
      const target = roleBindings.find((b) => b.id === bindingId);
      if (user && isAdmin) {
        try {
          await deleteRoleBindingFromFirestore(bindingId);
        } catch (err) {
          reportCloudError('Xóa bản ghi phân quyền thất bại', err);
          throw err;
        }
      }
      setRoleBindings((prev) => prev.filter((b) => b.id !== bindingId));
      if (target) {
        await recordAudit({
          action: 'CHINH_SUA',
          table: 'HeThong',
          targetId: bindingId,
          targetLabel: target.phone || target.email,
          oldValue: target,
          note: `Xóa phân quyền ${target.email}`,
        });
      }
    },
    [roleBindings, user, isAdmin, recordAudit, reportCloudError]
  );

  const handleToggleAdminGrant = useCallback(
    async (uid: string, email: string, grant: boolean) => {
      const normEmail = normalizeEmail(email);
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
      if (grant) {
        setAdminRecords((prev) =>
          prev.some((a) => a.uid === uid)
            ? prev
            : [...prev, { uid, email: normEmail, grantedAt: new Date().toISOString() }]
        );
      } else {
        setAdminRecords((prev) => prev.filter((a) => a.uid !== uid));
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
      if (grant) {
        setManagerRecords((prev) =>
          prev.some((m) => m.uid === uid)
            ? prev
            : [...prev, { uid, email: normEmail, grantedAt: new Date().toISOString() }]
        );
      } else {
        setManagerRecords((prev) => prev.filter((m) => m.uid !== uid));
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

  // Navigation helpers (preserve active observed member across Profile, Quick Drawer, Phả đồ & Cây 5 đời)
  const openQuickProfile = (memberId: string) => {
    setQuickProfileId(memberId);
    setSelectedProfileId(memberId);
    if (activeTab !== 'tree') {
      syncObservedFocus(memberId, { syncProfile: false });
    }
    setProfileViews((prev) => ({ ...prev, [memberId]: (prev[memberId] ?? 0) + 1 }));
  };

  const openProfile = (memberId: string) => {
    setQuickProfileId(null);
    syncObservedFocus(memberId);
    setProfileViews((prev) => ({ ...prev, [memberId]: (prev[memberId] ?? 0) + 1 }));
    setActiveTab('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openTree = (memberId: string) => {
    setQuickProfileId(null);
    syncObservedFocus(memberId);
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

  // Auth handlers: open unified Phone OTP + Google modal, with graceful Vietnamese error handling
  const handleSignInGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = String((err as { code?: string } | null)?.code ?? '').toLowerCase();
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      reportCloudError('Đăng nhập Google không thành công', err);
      throw err;
    }
  };

  const handleSignIn = async () => {
    setShowSignInModal(true);
  };

  const handleSignOut = async () => {
    try {
      if (user) {
        await upsertUserPresenceToFirestore(user.uid, 'offline', effectiveVerifiedMemberId);
      }
      await signOut(auth);
    } catch (err) {
      reportCloudError('Đăng xuất thất bại', err);
    }
  };

  // Mutation handlers
  const handleSaveMember = async (
    member: Member,
    pii?: MemberPrivatePii,
    newMarriage?: Marriage,
    removedMarriageIds?: string[],
    familyOps?: MemberFormFamilyOps,
    options?: { forceOverwrite?: boolean; suppressConflictToast?: boolean }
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

    const optimisticNextVersion = previous
      ? Math.min(10000, Math.max((previous.version ?? 1) + 1, Math.round(member.version ?? 1)))
      : Math.min(10000, Math.max(1, Math.round(member.version ?? 1)));

    const normalizedMember: Member = {
      ...member,
      spouseIds: mergedSpouseIds,
      version: optimisticNextVersion,
    };

    // Quick-created relatives from the smart Member Form
    const rawQuickRelatives = familyOps?.quickCreatedRelatives ?? [];
    const quickFatherItem = rawQuickRelatives.find((q) => q.role === 'father');
    const quickMotherItem = rawQuickRelatives.find((q) => q.role === 'mother');
    let quickParentMarriage: Marriage | undefined = undefined;
    if (quickFatherItem && quickMotherItem) {
      const fId = quickFatherItem.member.id;
      const mId = quickMotherItem.member.id;
      const alreadyMarried = marriages.some(
        (mr) =>
          (mr.husbandId === fId && mr.wifeId === mId) ||
          (mr.husbandId === mId && mr.wifeId === fId)
      );
      if (!alreadyMarried) {
        quickParentMarriage = {
          id: `HN_${fId}_${mId}`,
          husbandId: fId,
          wifeId: mId,
          status: 'married',
          order: 1,
          visibility: 'public',
        };
      }
    }

    const quickCreatedMembers: Member[] = rawQuickRelatives.map((q) => {
      if (q.role === 'father' && quickMotherItem) {
        return {
          ...q.member,
          spouseIds: [...new Set([...(q.member.spouseIds ?? []), quickMotherItem.member.id])],
        };
      }
      if (q.role === 'mother' && quickFatherItem) {
        return {
          ...q.member,
          spouseIds: [...new Set([...(q.member.spouseIds ?? []), quickFatherItem.member.id])],
        };
      }
      return q.member;
    });
    const quickCreatedIds = new Set(quickCreatedMembers.map((q) => q.id));
    const linkedExistingChildSet = new Set(familyOps?.linkedExistingChildIds ?? []);
    const unlinkedChildSet = new Set(familyOps?.unlinkedChildIds ?? []);

    // Sync symmetric spouseIds on affected partners + optional auto-attach when creating Father/Mother relative + linked/unlinked children
    const activeAttachDraft =
      !previous &&
      pendingRelativeDraft &&
      pendingRelativeDraft.attachAsParentOfId &&
      pendingRelativeDraft.attachAsParentRole
        ? pendingRelativeDraft
        : null;

    const changedPartners: Member[] = [];
    const nextMembers = (() => {
      const existsIdx = prevMembers.findIndex((m) => m.id === normalizedMember.id);
      const baseWithoutQuickDup = prevMembers.filter((m) => !quickCreatedIds.has(m.id));
      const base =
        existsIdx >= 0
          ? baseWithoutQuickDup.map((m) => (m.id === normalizedMember.id ? normalizedMember : m))
          : [...baseWithoutQuickDup, normalizedMember];

      const updatedBase = base.map((m) => {
        if (m.id === normalizedMember.id) return m;
        let updated = m;
        let modified = false;

        if (addedPartnerId && m.id === addedPartnerId && !updated.spouseIds.includes(normalizedMember.id)) {
          updated = {
            ...updated,
            spouseIds: [...new Set([...updated.spouseIds, normalizedMember.id])],
          };
          modified = true;
        }
        if (removedSpouseIds.has(m.id) && updated.spouseIds.includes(normalizedMember.id)) {
          updated = {
            ...updated,
            spouseIds: updated.spouseIds.filter((sid) => sid !== normalizedMember.id),
          };
          modified = true;
        }
        if (activeAttachDraft && m.id === activeAttachDraft.attachAsParentOfId) {
          updated = {
            ...updated,
            ...(activeAttachDraft.attachAsParentRole === 'father'
              ? { fatherId: normalizedMember.id, fatherRelation: 'ruot' as const }
              : { motherId: normalizedMember.id, motherRelation: 'ruot' as const }),
          };
          modified = true;
        }
        if (linkedExistingChildSet.has(m.id)) {
          if (normalizedMember.gender === 'male' && updated.fatherId !== normalizedMember.id) {
            updated = {
              ...updated,
              fatherId: normalizedMember.id,
              fatherRelation: updated.fatherRelation ?? 'ruot',
            };
            modified = true;
          } else if (normalizedMember.gender === 'female' && updated.motherId !== normalizedMember.id) {
            updated = {
              ...updated,
              motherId: normalizedMember.id,
              motherRelation: updated.motherRelation ?? 'ruot',
            };
            modified = true;
          }
        }
        if (unlinkedChildSet.has(m.id)) {
          if (updated.fatherId === normalizedMember.id) {
            updated = { ...updated, fatherId: undefined, fatherRelation: undefined };
            modified = true;
          }
          if (updated.motherId === normalizedMember.id) {
            updated = { ...updated, motherId: undefined, motherRelation: undefined };
            modified = true;
          }
        }
        if (modified) {
          const versioned: Member = {
            ...updated,
            version: (m.version ?? 1) + 1,
          };
          changedPartners.push(versioned);
          return versioned;
        }
        return m;
      });

      return [...updatedBase, ...quickCreatedMembers];
    })();

    const hasPiiValues = Boolean(
      pii &&
        (pii.phone?.trim() ||
          pii.email?.trim() ||
          pii.cccd?.trim() ||
          pii.detailedAddress?.trim() ||
          pii.internalNotes?.trim())
    );
    const canWritePiiForTarget =
      canManage || (roleTier === 'verified_member' && effectiveVerifiedMemberId === normalizedMember.id);
    const effectivePiiToWrite =
      pii && canWritePiiForTarget && (hasPiiValues || normalizedMember.id in prevPiiMap)
        ? pii
        : undefined;

    const canCloudWriteMember =
      canManage ||
      (roleTier === 'verified_member' &&
        (canEditMemberRecord({
          roleTier,
          verifiedMemberId: effectiveVerifiedMemberId,
          targetMemberId: normalizedMember.id,
          fiveGenScopeIds,
        }) ||
          Boolean(
            activeAttachDraft?.attachAsParentOfId &&
              fiveGenScopeIds.has(activeAttachDraft.attachAsParentOfId)
          ) ||
          Boolean(normalizedMember.fatherId && fiveGenScopeIds.has(normalizedMember.fatherId)) ||
          Boolean(normalizedMember.motherId && fiveGenScopeIds.has(normalizedMember.motherId)) ||
          normalizedMember.spouseIds.some((sid) => fiveGenScopeIds.has(sid))));

    if (!user || !canCloudWriteMember) {
      const err = new Error(
        'Tài khoản chưa đăng nhập hoặc không đủ quyền chỉnh sửa hồ sơ ngoài phạm vi 5 đời.'
      );
      reportCloudError('Không đủ quyền lưu hồ sơ', err);
      throw err;
    }

    setMembers(nextMembers);
    if (effectivePiiToWrite) {
      setPrivatePiiMap((prev) => ({ ...prev, [normalizedMember.id]: effectivePiiToWrite }));
    }
    if (effectiveNewMarriage || quickParentMarriage || removeSet.size > 0) {
      setMarriages((prev) => {
        const filtered = removeSet.size > 0 ? prev.filter((mr) => !removeSet.has(mr.id)) : prev;
        const addedList = [effectiveNewMarriage, quickParentMarriage].filter(
          (mr): mr is Marriage => Boolean(mr)
        );
        return addedList.length > 0 ? [...filtered, ...addedList] : filtered;
      });
    }
    syncObservedFocus(normalizedMember.id);

    let finalSavedMember = normalizedMember;

    if (user && canCloudWriteMember) {
      try {
        const reconciledVersions = new Map<string, number>();
        for (const quickRel of quickCreatedMembers) {
          const qVer = await saveMemberToFirestore(quickRel, user.uid, undefined, {
            forceOverwrite: true,
            restrictToVerifiedClanFields: !canManage,
          });
          reconciledVersions.set(quickRel.id, qVer);
        }
        const savedMainVersion = await saveMemberToFirestore(
          normalizedMember,
          user.uid,
          effectivePiiToWrite,
          {
            expectedVersion: previous?.version,
            forceOverwrite: options?.forceOverwrite,
            restrictToVerifiedClanFields: !canManage,
            isOwnerSelfEdit: !canManage && effectiveVerifiedMemberId === normalizedMember.id,
          }
        );
        reconciledVersions.set(normalizedMember.id, savedMainVersion);
        finalSavedMember = { ...normalizedMember, version: savedMainVersion };

        for (const partner of changedPartners) {
          const pVer = await saveMemberToFirestore(partner, user.uid, undefined, {
            forceOverwrite: true,
            restrictToVerifiedClanFields: !canManage,
          });
          reconciledVersions.set(partner.id, pVer);
        }

        if (reconciledVersions.size > 0) {
          setMembers((prev) =>
            prev.map((m) => {
              const v = reconciledVersions.get(m.id);
              return v !== undefined && m.version !== v ? { ...m, version: v } : m;
            })
          );
        }

        if (effectiveNewMarriage) {
          await saveMarriageToFirestore(effectiveNewMarriage, user.uid);
        }
        if (quickParentMarriage) {
          await saveMarriageToFirestore(quickParentMarriage, user.uid);
        }
        for (const remId of removeSet) {
          await deleteMarriageFromFirestore(remId);
        }
        await bumpLocalAndCloudManifest(
          effectiveNewMarriage || quickParentMarriage || removeSet.size > 0
            ? ['members', 'marriages']
            : ['members']
        );
        setCloudSynced(true);
        const createdNote =
          quickCreatedMembers.length > 0
            ? ` (kèm ${quickCreatedMembers.length} người thân tạo nhanh)`
            : '';
        showSuccessToast(
          previous
            ? `Đã lưu cập nhật hồ sơ ${finalSavedMember.fullName}${createdNote}.`
            : `Đã thêm thành viên ${finalSavedMember.fullName}${createdNote}.`
        );
      } catch (err) {
        // Rollback optimistic state on cloud failure (including optimistic concurrency conflict)
        setMembers(prevMembers);
        setMarriages(prevMarriages);
        setPrivatePiiMap(prevPiiMap);
        const isConflict = err instanceof VersionConflictError;
        if (!(isConflict && options?.suppressConflictToast)) {
          reportCloudError('Lưu hồ sơ thất bại', err);
        }
        if (isConflict) {
          void refreshCloudData(true);
        }
        throw err;
      }
    }

    await recordAudit({
      action: previous ? 'CHINH_SUA' : 'THEM_MOI',
      table: 'ThanhVien',
      targetId: finalSavedMember.id,
      targetLabel: finalSavedMember.fullName,
      oldValue: previous,
      newValue: finalSavedMember,
    });
  };

  // Soft-delete member -> moves to 30-day Trash (Manager / Admin only per 1A)
  const handleDeleteMember = async (memberId: string) => {
    if (!user || !canManage) return;
    const existing = members.find((m) => m.id === memberId);
    if (!existing) return;
    const trashed: Member = {
      ...existing,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      deletedBy: user.email ?? 'Quản trị viên',
      version: (existing.version ?? 1) + 1,
    };
    setMembers((prev) => prev.map((m) => (m.id === memberId ? trashed : m)));
    if (selectedProfileId === memberId || treeFocusId === memberId) {
      const remaining =
        (effectiveVerifiedMemberId &&
        effectiveVerifiedMemberId !== memberId
          ? activeMembers.find((m) => m.id === effectiveVerifiedMemberId)
          : undefined) ?? activeMembers.find((m) => m.id !== memberId);
      if (remaining) {
        syncObservedFocus(remaining.id);
      }
    }
    const savedTrashVersion = await saveMemberToFirestore(trashed, user.uid, undefined, {
      forceOverwrite: true,
    });
    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, version: savedTrashVersion } : m))
    );
    await recordAudit({
      action: 'XOA_MEM',
      table: 'ThanhVien',
      targetId: existing.id,
      targetLabel: existing.fullName,
      oldValue: existing,
      newValue: { ...trashed, version: savedTrashVersion },
      note: 'Chuyển hồ sơ vào Thùng rác 30 ngày',
    });
  };

  // Self-service profile update for verified members (own profile + 5-generation family scope) & Managers/Admins
  const handleSelfUpdateProfile = async (
    updated: Member,
    pii?: MemberPrivatePii,
    options?: { forceOverwrite?: boolean; suppressConflictToast?: boolean }
  ) => {
    if (canManage) {
      await handleSaveMember(updated, pii, undefined, undefined, undefined, options);
      return;
    }
    const canEditFiveGen = canEditMemberRecord({
      roleTier,
      verifiedMemberId: effectiveVerifiedMemberId,
      targetMemberId: updated.id,
      fiveGenScopeIds,
    });
    if (!canEditFiveGen) return;

    const prevMembers = members;
    const prevPiiMap = privatePiiMap;
    const previous = members.find((m) => m.id === updated.id);
    const isSelf = effectiveVerifiedMemberId === updated.id;
    const hasPiiValues = Boolean(
      pii &&
        (pii.phone?.trim() ||
          pii.email?.trim() ||
          pii.cccd?.trim() ||
          pii.detailedAddress?.trim() ||
          pii.internalNotes?.trim())
    );
    const effectiveOwnPii =
      isSelf && pii && (hasPiiValues || updated.id in prevPiiMap) ? pii : undefined;

    const optimisticUpdated: Member = {
      ...updated,
      version: Math.min(
        10000,
        Math.max((previous?.version ?? 1) + 1, Math.round(updated.version ?? 1))
      ),
    };

    setMembers((prev) => prev.map((m) => (m.id === updated.id ? optimisticUpdated : m)));
    if (effectiveOwnPii) {
      setPrivatePiiMap((prev) => ({ ...prev, [updated.id]: effectiveOwnPii }));
    }
    if (user) {
      try {
        let savedVersion: number;
        try {
          savedVersion = await saveMemberToFirestore(
            optimisticUpdated,
            user.uid,
            effectiveOwnPii,
            {
              expectedVersion: previous?.version,
              forceOverwrite: options?.forceOverwrite,
              restrictToVerifiedClanFields: true,
              isOwnerSelfEdit: isSelf,
            }
          );
        } catch (primaryErr) {
          if (primaryErr instanceof VersionConflictError || !isSelf) {
            throw primaryErr;
          }
          // Fallback to minimal self-owner rule only if verified-clan update was denied by older account claims
          const msg = primaryErr instanceof Error ? primaryErr.message.toLowerCase() : '';
          if (msg.includes('permission') || msg.includes('quyền')) {
            savedVersion = await saveOwnProfileToFirestore(
              optimisticUpdated,
              user.uid,
              effectiveOwnPii,
              {
                expectedVersion: previous?.version,
                forceOverwrite: options?.forceOverwrite,
              }
            );
          } else {
            throw primaryErr;
          }
        }
        setMembers((prev) =>
          prev.map((m) => (m.id === updated.id ? { ...m, version: savedVersion } : m))
        );
        await bumpLocalAndCloudManifest(['members']);
        setCloudSynced(true);
      } catch (err) {
        setMembers(prevMembers);
        setPrivatePiiMap(prevPiiMap);
        const isConflict = err instanceof VersionConflictError;
        if (!(isConflict && options?.suppressConflictToast)) {
          reportCloudError('Lưu hồ sơ thất bại', err);
        }
        if (isConflict) {
          void refreshCloudData(true);
        }
        throw err;
      }
    }
  };

  const handleRestoreMember = async (memberId: string) => {
    if (!user || !canManage) return;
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
    const savedRestoreVersion = await saveMemberToFirestore(restored, user.uid, undefined, {
      forceOverwrite: true,
    });
    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, version: savedRestoreVersion } : m))
    );
    await recordAudit({
      action: 'KHOI_PHUC',
      table: 'ThanhVien',
      targetId: restored.id,
      targetLabel: restored.fullName,
      oldValue: existing,
      newValue: { ...restored, version: savedRestoreVersion },
      note: 'Khôi phục hồ sơ từ Thùng rác',
    });
  };

  const handlePurgeMember = async (memberId: string) => {
    if (!user || !isAdmin) return;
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
    if (!user || !canManage) {
      return { ok: false, message: 'Cần quyền Quản lý hoặc Quản trị viên để hoàn tác.' };
    }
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
    let finalRestored = restored;
    if (user && canManage) {
      const savedRollbackVer = await saveMemberToFirestore(restored, user.uid, undefined, {
        forceOverwrite: true,
      });
      finalRestored = { ...restored, version: savedRollbackVer };
      setMembers((prev) =>
        prev.map((m) => (m.id === restored.id ? { ...m, version: savedRollbackVer } : m))
      );
    }
    await recordAudit({
      action: 'ROLLBACK',
      table: 'ThanhVien',
      targetId: finalRestored.id,
      targetLabel: finalRestored.fullName,
      oldValue: previous,
      newValue: finalRestored,
      note: `Hoàn tác từ nhật ký ${entry.id}`,
    });
    return {
      ok: true,
      message: `Đã hoàn tác hồ sơ ${restored.fullName} (v${restored.version}) thành công.`,
    };
  };

  const handleExecuteMerge = async (plan: MergePlanResult) => {
    if (!user || !canManage) return;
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

    if (selectedProfileId === duplicate.id || treeFocusId === duplicate.id) {
      syncObservedFocus(primary.id);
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
    if (!user || !canManage) return;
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
    if (!user || !isAdmin) return;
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
    if (bundle.albums.length > 0 || bundle.media.length > 0 || mode === 'replace') {
      const mergedAlbums = mergeById(albums, bundle.albums);
      const mergedMedia = mergeById(media, bundle.media);
      const dedupPlan = planAlbumDeduplication(mergedAlbums, mergedMedia);
      setAlbums(dedupPlan.keptAlbums);
      setMedia(dedupPlan.remappedMedia);
    }
    if (bundle.events.length > 0 || mode === 'replace') {
      setEvents((prev) => mergeById(prev, bundle.events));
    }
    if (bundle.chronicles.length > 0 || mode === 'replace') {
      setChronicles((prev) => mergeById(prev, bundle.chronicles));
    }
    if (bundle.settings.length > 0) {
      setSettings((prev) => {
        const map = new Map(prev.map((s) => [s.key, s]));
        for (const s of bundle.settings) map.set(s.key, s);
        return [...map.values()];
      });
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
    if (bundle.auditLogs && bundle.auditLogs.length > 0) {
      setAuditLogs((prev) => {
        const map = new Map(prev.map((a) => [a.id, a]));
        for (const entry of bundle.auditLogs ?? []) map.set(entry.id, entry);
        return [...map.values()].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 200);
      });
    }

    if (bundle.members.length > 0 && mode === 'replace') {
      const nextActive = getActiveMembers(bundle.members);
      const nextFocus = resolveActiveFocusMemberId({
        activeMembers: nextActive,
        currentFocusId: treeFocusId,
        hasManualFocus: hasManualFocusRef.current,
        savedFocusId: loadSavedFocusMemberId(),
        verifiedMemberId: effectiveVerifiedMemberId,
        selectedProfileId,
      });
      if (nextFocus) {
        setSelectedProfileId(nextFocus);
        setTreeFocusId(nextFocus);
      }
    }

    if (user && canManage) {
      try {
        const isStandaloneRoleBindingsOnly =
          bundle.members.length === 0 &&
          bundle.marriages.length === 0 &&
          bundle.media.length === 0 &&
          bundle.events.length === 0 &&
          bundle.chronicles.length === 0 &&
          bundle.settings.length === 0 &&
          (bundle.roleBindings?.length ?? 0) > 0;

        if (isStandaloneRoleBindingsOnly && isAdmin) {
          await batchImportRoleBindingsToFirestore(bundle.roleBindings ?? [], user.uid);
        } else {
          await batchImportFullBundleToFirestore(bundle, user.uid, { mode });
        }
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
      note: `Nạp ${bundle.members.length} thành viên, ${bundle.marriages.length} hôn nhân, ${bundle.media.length} ảnh/video, ${bundle.settings.length} cấu hình, ${bundle.roleBindings?.length ?? 0} phân quyền`,
    });
  };

  const handleSeedCloud = async () => {
    if (!user || !isAdmin) return;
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
    const isOwnAlbum = Boolean(effectiveVerifiedMemberId && album.memberId === effectiveVerifiedMemberId);
    if (!user || !(canManage || isOwnAlbum)) return;
    const isUpdate = albums.some((a) => a.id === album.id);
    setAlbums((prev) => {
      const idx = prev.findIndex((a) => a.id === album.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = album;
        return next;
      }
      return [...prev, album];
    });
    if (user && (canManage || isOwnAlbum)) {
      try {
        await saveAlbumToFirestore(album, user.uid);
        await bumpLocalAndCloudManifest(['albums']);
      } catch (err) {
        reportCloudError('Lưu Album lên Firestore thất bại', err);
        throw err;
      }
    }
    await recordAudit({
      action: isUpdate ? 'CHINH_SUA' : 'THEM_MOI',
      table: 'Album',
      targetId: album.id,
      targetLabel: album.title,
      note: isUpdate
        ? `Cập nhật thông tin Album "${album.title}" (${album.visibility})`
        : `Tạo mới Album "${album.title}" (${album.visibility})`,
    });
  };

  const handleDeleteAlbum = async (albumId: string) => {
    const existing = albums.find((a) => a.id === albumId);
    const isOwnAlbumCheck = Boolean(
      effectiveVerifiedMemberId && existing?.memberId === effectiveVerifiedMemberId
    );
    if (!user || !(canManage || isOwnAlbumCheck)) return;
    setAlbums((prev) => prev.filter((a) => a.id !== albumId));

    // Safely detach photos from the deleted album so no media is ever lost or orphaned
    const affectedMedia = media
      .filter((item) => item.albumId === albumId)
      .map((item) => ({ ...item, albumId: undefined }));
    if (affectedMedia.length > 0) {
      const affectedMap = new Map(affectedMedia.map((m) => [m.id, m]));
      setMedia((prev) => prev.map((item) => affectedMap.get(item.id) ?? item));
    }

    const isOwnAlbum = Boolean(
      effectiveVerifiedMemberId && existing?.memberId === effectiveVerifiedMemberId
    );
    if (user && (canManage || isOwnAlbum)) {
      try {
        if (affectedMedia.length > 0) {
          if (canManage) {
            await batchSaveMediaItemsToFirestore(affectedMedia, user.uid);
          } else {
            for (const item of affectedMedia) {
              if (item.memberId === effectiveVerifiedMemberId) {
                await saveMediaItemToFirestore(item, user.uid);
              }
            }
          }
        }
        await deleteAlbumFromFirestore(albumId);
        await bumpLocalAndCloudManifest(affectedMedia.length > 0 ? ['albums', 'media'] : ['albums']);
      } catch (err) {
        reportCloudError('Xóa Album trên Firestore thất bại', err);
        throw err;
      }
    }
    if (existing) {
      await recordAudit({
        action: 'XOA_VINH_VIEN',
        table: 'Album',
        targetId: existing.id,
        targetLabel: existing.title,
        note:
          affectedMedia.length > 0
            ? `Xóa Album "${existing.title}" và giữ nguyên ${affectedMedia.length} tư liệu trong Kho ảnh`
            : `Xóa Album "${existing.title}"`,
      });
    }
  };

  const handleSaveMedia = async (item: MediaItem) => {
    const isSelfOwner = Boolean(effectiveVerifiedMemberId && item.memberId === effectiveVerifiedMemberId);
    if (!user || !(canManage || isSelfOwner)) {
      throw new Error('Bạn chỉ có thể lưu tư liệu vào kho ảnh thuộc hồ sơ của chính mình.');
    }
    const prevSnapshot = media;
    setMedia((prev) => {
      const idx = prev.findIndex((x) => x.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = item;
        return next;
      }
      return [...prev, item];
    });
    try {
      await saveMediaItemToFirestore(item, user.uid);
      await bumpLocalAndCloudManifest(['media']);
    } catch (err) {
      setMedia(prevSnapshot);
      reportCloudError('Lưu tư liệu lên Firestore thất bại', err);
      throw err;
    }
  };

  // Soft-delete media -> moves to 30-day Trash
  const handleDeleteMedia = async (mediaId: string) => {
    const existing = media.find((x) => x.id === mediaId);
    if (!existing) return;
    const isSelfOwner = Boolean(
      effectiveVerifiedMemberId && existing.memberId === effectiveVerifiedMemberId
    );
    if (!user || !(canManage || isSelfOwner)) return;
    const prevSnapshot = media;
    const trashed: MediaItem = {
      ...existing,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      deletedBy: user.email ?? 'Quản trị viên',
    };
    setMedia((prev) => prev.map((x) => (x.id === mediaId ? trashed : x)));
    try {
      await saveMediaItemToFirestore(trashed, user.uid);
      await bumpLocalAndCloudManifest(['media']);
    } catch (err) {
      setMedia(prevSnapshot);
      reportCloudError('Chuyển tư liệu vào Thùng rác thất bại', err);
      throw err;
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
    if (!user || !canManage) return;
    const existing = media.find((x) => x.id === mediaId);
    if (!existing) return;
    const prevSnapshot = media;
    const restored: MediaItem = {
      ...existing,
      isDeleted: false,
      deletedAt: undefined,
      deletedBy: undefined,
    };
    setMedia((prev) => prev.map((x) => (x.id === mediaId ? restored : x)));
    try {
      await saveMediaItemToFirestore(restored, user.uid);
      await bumpLocalAndCloudManifest(['media']);
    } catch (err) {
      setMedia(prevSnapshot);
      reportCloudError('Khôi phục tư liệu từ Thùng rác thất bại', err);
      throw err;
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
    if (!user || !isAdmin) return;
    const existing = media.find((x) => x.id === mediaId);
    const prevSnapshot = media;
    setMedia((prev) => prev.filter((x) => x.id !== mediaId));
    try {
      await deleteMediaItemFromFirestore(mediaId);
      await bumpLocalAndCloudManifest(['media']);
    } catch (err) {
      setMedia(prevSnapshot);
      reportCloudError('Xóa vĩnh viễn tư liệu khỏi Firestore thất bại', err);
      throw err;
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

  const mediaStorageConfig = useMemo(() => {
    const base = getMediaStorageConfig(settings);
    return {
      ...base,
      getAuthToken: user ? () => user.getIdToken() : undefined,
    };
  }, [settings, user]);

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
    await handleSelfUpdateProfile(updated);

    // When setting an existing single-person portrait from the gallery as avatar,
    // automatically classify it as DaiDien + private so it never lingers as an orphan in Global Gallery
    if (target === 'avatar' && photoUrl) {
      const targetFp = canonicalUrlFingerprint(photoUrl, mediaStorageConfig.r2PublicBaseUrl);
      if (targetFp) {
        const matchedItems = media.filter((it) => {
          if (it.isDeleted) return false;
          if ((it.taggedMemberIds?.length ?? 0) > 1) return false;
          if (it.photoType === 'DaiDien' && it.visibility === 'private') return false;
          const canUpdateThis =
            canManage || Boolean(effectiveVerifiedMemberId && it.memberId === effectiveVerifiedMemberId);
          if (!canUpdateThis) return false;
          return canonicalUrlFingerprint(it.url, mediaStorageConfig.r2PublicBaseUrl) === targetFp;
        });
        for (const item of matchedItems) {
          await handleSaveMedia({
            ...item,
            photoType: 'DaiDien',
            visibility: 'private',
          });
        }
      }
    }
  };

  const handleQuickChangePhoto = async (
    memberId: string,
    target: 'avatar' | 'cover',
    url: string,
    alsoAddToGallery = false
  ) => {
    await handleSetMemberPhoto(memberId, target === 'avatar' ? 'avatar' : 'familyCover', url);
    const canAlsoSaveToGallery =
      canManage || Boolean(effectiveVerifiedMemberId && memberId === effectiveVerifiedMemberId);
    if (alsoAddToGallery && canAlsoSaveToGallery) {
      const targetMember = members.find((m) => m.id === memberId);
      const inferredSource = detectMediaSource(url, 'image', mediaStorageConfig.r2PublicBaseUrl);
      const mediaItem: MediaItem = {
        id: sanitizeId(`MED_${Date.now().toString(36).toUpperCase()}`),
        memberId,
        url,
        thumbUrl: url.startsWith('data:image/') ? '' : url,
        title:
          target === 'avatar'
            ? `Ảnh đại diện — ${targetMember?.fullName ?? memberId}`
            : `Ảnh bìa gia đình — ${targetMember?.fullName ?? memberId}`,
        photoType: target === 'avatar' ? 'DaiDien' : 'GiaDinh',
        mediaType: 'image',
        source: inferredSource,
        order: media.length + 1,
        taggedMemberIds: [memberId],
        visibility: target === 'avatar' ? 'private' : 'members',
      };
      await handleSaveMedia(mediaItem);
    }
  };

  const handleDeduplicateAlbums = async () => {
    if (!user || !canManage) return { removedAlbums: 0, remappedMedia: 0 };
    const plan = planAlbumDeduplication(albums, media);
    if (plan.removedAlbumIds.length === 0) {
      return { removedAlbums: 0, remappedMedia: 0 };
    }
    setAlbums(plan.keptAlbums);
    setMedia(plan.remappedMedia);

    const changedSet = new Set(plan.changedMediaIds);
    const changedMediaItems = plan.remappedMedia.filter((m) => changedSet.has(m.id));
    if (user && canManage) {
      try {
        if (changedMediaItems.length > 0) {
          await batchSaveMediaItemsToFirestore(changedMediaItems, user.uid);
        }
        await deleteDocsByIdsFromFirestore('albums', plan.removedAlbumIds);
        await bumpLocalAndCloudManifest(['albums', 'media']);
      } catch (err) {
        reportCloudError('Gộp album trùng lặp lên Firestore thất bại', err);
        throw err;
      }
    }
    await recordAudit({
      action: 'CHINH_SUA',
      table: 'Album',
      targetId: 'DEDUP_ALBUMS',
      targetLabel: `Gộp ${plan.removedAlbumIds.length} album trùng lặp`,
      note: `Đã gộp ${plan.duplicateGroupCount} nhóm album trùng tên và cập nhật lại ${changedMediaItems.length} tư liệu`,
    });
    return {
      removedAlbums: plan.removedAlbumIds.length,
      remappedMedia: changedMediaItems.length,
    };
  };

  const handleDeduplicateMedia = async () => {
    if (!user || !canManage) return { removedDuplicates: 0, mergedGroups: 0 };
    const plan = planMediaDeduplication(
      media,
      activeMembers,
      albums,
      mediaStorageConfig.r2PublicBaseUrl
    );
    if (plan.duplicateMediaIds.length === 0) {
      return { removedDuplicates: 0, mergedGroups: 0 };
    }
    setMedia(plan.mergedMedia);

    const dupSet = new Set(plan.duplicateMediaIds);
    const softDeletedDups = plan.mergedMedia.filter((m) => dupSet.has(m.id));
    const itemsToPersist = [...plan.updatedPrimaryItems, ...softDeletedDups];

    if (user && canManage) {
      try {
        if (itemsToPersist.length > 0) {
          await batchSaveMediaItemsToFirestore(itemsToPersist, user.uid);
        }
        await bumpLocalAndCloudManifest(['media']);
      } catch (err) {
        reportCloudError('Gộp ảnh trùng lặp lên Firestore thất bại', err);
        throw err;
      }
    }
    await recordAudit({
      action: 'CHINH_SUA',
      table: 'KhoAnh',
      targetId: 'DEDUP_MEDIA',
      targetLabel: `Gộp ${plan.duplicateMediaIds.length} ảnh trùng lặp`,
      note: `Đã gộp ${plan.duplicateGroupCount} nhóm ảnh trùng lặp, giữ trọn nhãn gắn người & ẩn ${plan.duplicateMediaIds.length} bản thừa`,
    });
    return {
      removedDuplicates: plan.duplicateMediaIds.length,
      mergedGroups: plan.duplicateGroupCount,
    };
  };

  const handlePrivatizeAvatars = async () => {
    if (!user || !canManage) return { privatizedMedia: 0, privatizedAlbums: 0 };
    const plan = planPrivatizeAvatarMedia(
      media,
      activeMembers,
      albums,
      mediaStorageConfig.r2PublicBaseUrl
    );
    if (plan.changedItems.length === 0 && plan.avatarAlbumsToPrivatize.length === 0) {
      return { privatizedMedia: 0, privatizedAlbums: 0 };
    }
    setMedia(plan.updatedMedia);
    if (plan.avatarAlbumsToPrivatize.length > 0) {
      const privAlbumMap = new Map(plan.avatarAlbumsToPrivatize.map((a) => [a.id, a]));
      setAlbums((prev) => prev.map((a) => privAlbumMap.get(a.id) ?? a));
    }

    if (user && canManage) {
      try {
        if (plan.changedItems.length > 0) {
          await batchSaveMediaItemsToFirestore(plan.changedItems, user.uid);
        }
        for (const alb of plan.avatarAlbumsToPrivatize) {
          await saveAlbumToFirestore(alb, user.uid);
        }
        await bumpLocalAndCloudManifest(['albums', 'media']);
      } catch (err) {
        reportCloudError('Chuyển ảnh đại diện sang Riêng tư thất bại', err);
        throw err;
      }
    }
    await recordAudit({
      action: 'CHINH_SUA',
      table: 'KhoAnh',
      targetId: 'PRIVATIZE_AVATARS',
      targetLabel: `Ẩn ${plan.changedItems.length} ảnh đại diện`,
      note: `Chuyển ${plan.changedItems.length} ảnh đại diện và ${plan.avatarAlbumsToPrivatize.length} album đại diện sang chế độ Riêng tư`,
    });
    return {
      privatizedMedia: plan.changedItems.length,
      privatizedAlbums: plan.avatarAlbumsToPrivatize.length,
    };
  };

  const handleBatchUpdateMedia = async (updatedItems: MediaItem[]) => {
    if (!user || !canManage || updatedItems.length === 0) return;
    const byId = new Map(updatedItems.map((it) => [it.id, it]));
    setMedia((prev) => prev.map((it) => byId.get(it.id) ?? it));
    if (user && canManage) {
      try {
        for (const item of updatedItems) {
          await saveMediaItemToFirestore(item, user.uid);
        }
        await bumpLocalAndCloudManifest(['media']);
      } catch (err) {
        reportCloudError('Cập nhật hàng loạt tư liệu thất bại', err);
        throw err;
      }
    }
    await recordAudit({
      action: 'CHINH_SUA',
      table: 'KhoAnh',
      targetId: 'BATCH_MEDIA',
      targetLabel: `Cập nhật ${updatedItems.length} tư liệu`,
      note: `Cập nhật hàng loạt album/quyền xem cho ${updatedItems.length} tư liệu`,
    });
  };

  const handleBatchDeleteMedia = async (mediaIds: string[]) => {
    if (!user || !canManage || mediaIds.length === 0) return;
    const idSet = new Set(mediaIds);
    const nowIso = new Date().toISOString();
    const actorLabel = user?.email ?? 'Quản trị cục bộ';
    const trashedItems: MediaItem[] = [];
    setMedia((prev) =>
      prev.map((it) => {
        if (!idSet.has(it.id)) return it;
        const trashed: MediaItem = {
          ...it,
          isDeleted: true,
          deletedAt: nowIso,
          deletedBy: actorLabel,
        };
        trashedItems.push(trashed);
        return trashed;
      })
    );
    if (user && canManage) {
      try {
        for (const item of trashedItems) {
          await saveMediaItemToFirestore(item, user.uid);
        }
        await bumpLocalAndCloudManifest(['media']);
      } catch (err) {
        reportCloudError('Xóa mềm hàng loạt tư liệu thất bại', err);
        throw err;
      }
    }
    await recordAudit({
      action: 'XOA_MEM',
      table: 'KhoAnh',
      targetId: 'BATCH_MEDIA_TRASH',
      targetLabel: `Chuyển ${trashedItems.length} tư liệu vào Thùng rác`,
      note: `Chuyển hàng loạt ${trashedItems.length} tư liệu ảnh/video vào Thùng rác 30 ngày`,
    });
  };

  // Unified bidirectional relationship engine executor (Parent↔Child & Spouse↔Spouse)
  const applyRelationPlan = async (
    plan: RelationPlanResult
  ): Promise<{ ok: boolean; message: string }> => {
    if (!plan.ok) {
      return { ok: false, message: plan.error || 'Không thể cập nhật mối quan hệ.' };
    }
    const prevMembers = members;
    const prevMarriages = marriages;

    const canCloudWriteRelation =
      canManage ||
      (roleTier === 'verified_member' &&
        (plan.updatedMembers.length === 0 ||
          plan.updatedMembers.some((m) => fiveGenScopeIds.has(m.id))));

    if (!user || !canCloudWriteRelation) {
      return {
        ok: false,
        message: 'Tài khoản chưa đăng nhập hoặc ngoài phạm vi gia đình 5 đời được phép chỉnh sửa.',
      };
    }

    const updatedMemberMap = new Map(plan.updatedMembers.map((m) => [m.id, m]));
    const upsertedMarriageMap = new Map(plan.upsertedMarriages.map((mr) => [mr.id, mr]));
    const removedMarriageSet = new Set(plan.removedMarriageIds);

    if (updatedMemberMap.size > 0) {
      setMembers((prev) => prev.map((m) => updatedMemberMap.get(m.id) ?? m));
    }
    if (upsertedMarriageMap.size > 0 || removedMarriageSet.size > 0) {
      setMarriages((prev) => {
        const kept = prev
          .filter((mr) => !removedMarriageSet.has(mr.id))
          .map((mr) => upsertedMarriageMap.get(mr.id) ?? mr);
        const existingIds = new Set(kept.map((mr) => mr.id));
        const newlyAdded = plan.upsertedMarriages.filter((mr) => !existingIds.has(mr.id));
        return [...kept, ...newlyAdded];
      });
    }

    if (user && canCloudWriteRelation) {
      try {
        const syncedVersions = new Map<string, number>();
        for (const m of plan.updatedMembers) {
          const savedVer = await saveMemberToFirestore(m, user.uid, undefined, {
            forceOverwrite: true,
            restrictToVerifiedClanFields: !canManage,
          });
          syncedVersions.set(m.id, savedVer);
        }
        if (syncedVersions.size > 0) {
          setMembers((prev) =>
            prev.map((m) => {
              const v = syncedVersions.get(m.id);
              return v !== undefined && m.version !== v ? { ...m, version: v } : m;
            })
          );
        }
        for (const mr of plan.upsertedMarriages) {
          await saveMarriageToFirestore(mr, user.uid);
        }
        for (const remId of plan.removedMarriageIds) {
          await deleteMarriageFromFirestore(remId);
        }
        const touched: SyncCollectionKey[] = [];
        if (plan.updatedMembers.length > 0) touched.push('members');
        if (plan.upsertedMarriages.length > 0 || plan.removedMarriageIds.length > 0) {
          touched.push('marriages');
        }
        if (touched.length > 0) await bumpLocalAndCloudManifest(touched);
        setCloudSynced(true);
      } catch (err) {
        setMembers(prevMembers);
        setMarriages(prevMarriages);
        reportCloudError('Cập nhật liên kết quan hệ lên Cloud thất bại', err);
        return {
          ok: false,
          message: 'Không thể đồng bộ quan hệ lên Cloud Firestore. Đã hoàn tác an toàn.',
        };
      }
    }

    await recordAudit({
      action: 'CHINH_SUA',
      table: 'ThanhVien',
      targetId: plan.updatedMembers[0]?.id ?? plan.upsertedMarriages[0]?.id ?? 'RELATION',
      targetLabel: plan.summaryNote,
      note: plan.summaryNote,
    });

    return { ok: true, message: plan.summaryNote };
  };

  const handleCreateRelative = (anchor: Member, role: RelativeCreationRole) => {
    const draft = buildNewRelativeDraft(anchor, role, members, marriages, lineageMap);
    setPendingRelativeDraft(draft);
    setAdminModalState({ open: true, tab: 'member', editingMember: null });
  };

  const handleLinkParentChild = async (
    parentId: string,
    childId: string,
    parentRole: 'father' | 'mother',
    relationType: Member['fatherRelation'] = 'ruot',
    options?: { allowReplaceExistingParent?: boolean }
  ) => {
    const plan = planLinkParentChild(
      parentId,
      childId,
      parentRole,
      members,
      marriages,
      relationType,
      options
    );
    return applyRelationPlan(plan);
  };

  const handleUnlinkParentChild = async (childId: string, parentRole: 'father' | 'mother') => {
    const plan = planUnlinkParentChild(childId, parentRole, members);
    return applyRelationPlan(plan);
  };

  const handleLinkSpouse = async (
    memberAId: string,
    memberBId: string,
    details?: {
      status?: Marriage['status'];
      marriageYear?: number;
      divorceYear?: number;
      note?: string;
    }
  ) => {
    const plan = planLinkSpouseMarriage(memberAId, memberBId, members, marriages, details);
    return applyRelationPlan(plan);
  };

  const handleUpdateMarriage = async (
    marriageId: string,
    patch: {
      status: Marriage['status'];
      marriageYear?: number;
      divorceYear?: number;
      order?: number;
      note?: string;
    }
  ) => {
    const plan = planUpdateSpouseMarriage(marriageId, marriages, patch);
    return applyRelationPlan(plan);
  };

  const handleUnlinkSpouse = async (
    marriageId: string,
    fallbackPair?: { memberAId: string; memberBId: string }
  ) => {
    const plan = planUnlinkSpouseMarriage(marriageId, members, marriages, fallbackPair);
    return applyRelationPlan(plan);
  };

  const handleLinkSibling = async (anchorMemberId: string, siblingMemberId: string) => {
    const plan = planLinkSibling(anchorMemberId, siblingMemberId, members);
    return applyRelationPlan(plan);
  };

  const handleUnlinkSibling = async (anchorMemberId: string, siblingMemberId: string) => {
    const plan = planUnlinkSibling(anchorMemberId, siblingMemberId, members);
    return applyRelationPlan(plan);
  };

  const handleSaveChapter = async (chapter: ChronicleChapter) => {
    if (!user || !canManage) return;
    setChronicles((prev) => {
      const idx = prev.findIndex((c) => c.id === chapter.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = chapter;
        return next.sort((a, b) => a.order - b.order);
      }
      return [...prev, chapter].sort((a, b) => a.order - b.order);
    });
    await saveChronicleToFirestore(chapter, user.uid);
  };

  const handleDeleteChapter = async (chapterId: string) => {
    if (!user || !canManage) return;
    setChronicles((prev) => prev.filter((c) => c.id !== chapterId));
    await deleteChronicleFromFirestore(chapterId);
  };

  const handleSaveTag = async (tag: ClanTag) => {
    if (!user || !canManage) return;
    setTags((prev) => {
      const idx = prev.findIndex((t) => t.id === tag.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = tag;
        return next.sort((a, b) => a.order - b.order);
      }
      return [...prev, tag].sort((a, b) => a.order - b.order);
    });
    await saveTagToFirestore(tag, user.uid);
  };

  const handleDeleteTag = async (tagId: string) => {
    if (!user || !canManage) return;
    const removedAssignmentIds = tagAssignments
      .filter((a) => a.tagId === tagId)
      .map((a) => a.id);
    setTags((prev) => prev.filter((t) => t.id !== tagId));
    setTagAssignments((prev) => prev.filter((a) => a.tagId !== tagId));
    try {
      await deleteTagFromFirestore(tagId);
      if (removedAssignmentIds.length > 0) {
        await deleteDocsByIdsFromFirestore('tagAssignments', removedAssignmentIds);
      }
    } catch (err) {
      reportCloudError('Xóa thẻ phân loại thất bại', err);
    }
  };

  const handleSaveTagAssignment = async (assignment: TagAssignment) => {
    if (!user || !canManage) return;
    setTagAssignments((prev) => {
      const idx = prev.findIndex((a) => a.id === assignment.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = assignment;
        return next;
      }
      return [...prev, assignment];
    });
    await saveTagAssignmentToFirestore(assignment, user.uid);
  };

  const handleDeleteTagAssignment = async (assignmentId: string) => {
    if (!user || !canManage) return;
    setTagAssignments((prev) => prev.filter((a) => a.id !== assignmentId));
    await deleteTagAssignmentFromFirestore(assignmentId);
  };

  const handleSaveSetting = async (setting: ClanSetting) => {
    const allowed = isAdmin || (canManage && setting.key === 'DefaultTreeMode');
    if (!user || !allowed) return;
    setSettings((prev) => {
      const idx = prev.findIndex((s) => s.key === setting.key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = setting;
        return next;
      }
      return [...prev, setting];
    });
    await saveClanSettingToFirestore(setting, user.uid);
    await bumpLocalAndCloudManifest(['settings']);
  };

  const handleSaveEvent = async (event: ClanEvent) => {
    if (!user || !canManage) return;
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
    try {
      await saveEventToFirestore(event, user.uid);
      await bumpLocalAndCloudManifest(['events']);
    } catch (err) {
      reportCloudError('Lưu sự kiện thất bại', err);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    if (!user || !canManage) return;
    setEvents((prev) => prev.filter((e) => e.id !== eventId));
    await deleteEventFromFirestore(eventId);
  };

  const handleBatchUpdateMembers = async (
    updatedMembers: Member[],
    changedMembers: Member[]
  ) => {
    if (!user || !canManage) return;
    setMembers(updatedMembers);
    if (changedMembers.length > 0) {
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

  // v5.4 Handlers: Community Chat, Private Inbox, Funds, Scholarships & AI OCR Import
  const handleSaveCommunitySettings = async (next: CommunityInboxSettings) => {
    await handleSaveSetting({
      key: COMMUNITY_SETTINGS_KEY,
      value: serializeCommunitySettings(next),
      visibility: 'public',
    });
    await handleSaveSetting({
      key: 'ChoPhepKhachNhanTin',
      value: next.allowGuestChat ? 'true' : 'false',
      visibility: 'public',
    });
    await handleSaveSetting({
      key: GUEST_AUTO_APPROVE_SETTING_KEY,
      value: next.guestAutoApprove ? 'true' : 'false',
      visibility: 'public',
    });
  };

  const handlePostClanMessage = async (payload: {
    senderName: string;
    content: string;
    isPinned?: boolean;
  }) => {
    const cleanId = sanitizeId(`MSG_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
    const isVerifiedUser = isUserAuthVerified(user);
    const shouldAutoApprove = isVerifiedUser || communitySettings.guestAutoApprove;
    const nowIso = new Date().toISOString();
    const localMsg: ClanMessage = {
      id: cleanId,
      senderType: isVerifiedUser ? 'member' : 'guest',
      senderUid: isVerifiedUser ? user!.uid : '',
      senderMemberId: verifiedIdentityMember?.id,
      senderName: payload.senderName.trim() || 'Khách thăm',
      senderGeneration: verifiedIdentityMember?.generation,
      senderBranch: verifiedIdentityMember?.branch,
      content: sanitizeMessageText(payload.content, communitySettings.maxMessageLength),
      status: shouldAutoApprove ? 'approved' : 'pending',
      isPinned: Boolean(payload.isPinned && canManage && isVerifiedUser),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setClanMessages((prev) => [localMsg, ...prev]);

    try {
      await postClanMessageToFirestore({
        id: cleanId,
        user,
        senderName: localMsg.senderName,
        senderMemberId: localMsg.senderMemberId,
        senderGeneration: localMsg.senderGeneration,
        senderBranch: localMsg.senderBranch,
        content: localMsg.content,
        isPinned: localMsg.isPinned,
        canManage,
        guestAutoApprove: communitySettings.guestAutoApprove,
      });
    } catch (err) {
      // Roll back optimistic bubble and surface real failure to caller (never fake green success!)
      setClanMessages((prev) => prev.filter((m) => m.id !== cleanId));
      const msg =
        err instanceof V54RulesPendingError
          ? 'Máy chủ chưa cho phép gửi tin nhắn lúc này (quyền hoặc chế độ duyệt chưa đồng bộ). Vui lòng thử lại sau.'
          : 'Không thể gửi lời nhắn lên máy chủ lúc này. Vui lòng kiểm tra kết nối mạng và thử lại.';
      setCloudErrorToast(msg);
      throw new Error(msg);
    }
  };

  const handleModerateClanMessage = async (
    messageId: string,
    patch: { status?: ClanMessageStatus; isPinned?: boolean }
  ) => {
    setClanMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              ...(patch.status ? { status: patch.status } : {}),
              ...(typeof patch.isPinned === 'boolean' ? { isPinned: patch.isPinned } : {}),
              updatedAt: new Date().toISOString(),
            }
          : m
      )
    );
    if (user && canManage) {
      try {
        await moderateClanMessageInFirestore(messageId, patch);
      } catch (err) {
        if (!(err instanceof V54RulesPendingError)) {
          reportCloudError('Cập nhật kiểm duyệt tin nhắn trên Cloud chưa hoàn tất', err);
        }
      }
    }
  };

  const handleDeleteClanMessage = async (messageId: string) => {
    setClanMessages((prev) => prev.filter((m) => m.id !== messageId));
    if (user) {
      try {
        await deleteClanMessageFromFirestore(messageId);
      } catch (err) {
        if (!(err instanceof V54RulesPendingError)) {
          reportCloudError('Xóa tin nhắn trên Cloud chưa hoàn tất', err);
        }
      }
    }
  };

  const handleCreateInboxThread = async (payload: {
    senderName: string;
    contactInfo?: string;
    subject: string;
    message: string;
  }) => {
    const isVerifiedUser = isUserAuthVerified(user);
    const cleanId = isVerifiedUser
      ? sanitizeId(`INBOX_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`)
      : generateGuestTicketId();
    const nowIso = new Date().toISOString();
    const localThread: InboxThread = {
      id: cleanId,
      senderType: isVerifiedUser ? 'member' : 'guest',
      senderUid: isVerifiedUser ? user!.uid : '',
      senderName: payload.senderName.trim() || 'Khách thăm',
      contactInfo: payload.contactInfo?.trim() || undefined,
      subject: sanitizeMessageText(payload.subject, 120) || 'Lời nhắn tới Ban Quản trị',
      message: sanitizeMessageText(payload.message, 1000),
      status: 'new',
      replies: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      await createInboxThreadInFirestore({
        id: cleanId,
        user,
        senderName: localThread.senderName,
        contactInfo: localThread.contactInfo,
        subject: localThread.subject,
        message: localThread.message,
      });
    } catch (err) {
      const msg =
        err instanceof V54RulesPendingError
          ? 'Hộp thư riêng tới Ban Quản trị hiện tạm khóa hoặc máy chủ chưa đồng bộ quyền gửi.'
          : 'Không thể gửi tin nhắn tới Ban Quản trị lúc này. Vui lòng kiểm tra kết nối mạng và thử lại.';
      if (!localThread.contactInfo?.startsWith('dm|')) {
        setCloudErrorToast(msg);
      }
      throw new Error(msg);
    }

    setInboxThreads((prev) => [localThread, ...prev.filter((t) => t.id !== cleanId)]);
    markInboxThreadReadLocal(cleanId, nowIso);
    if (!isVerifiedUser && isGuestTicketId(cleanId)) {
      setGuestTicketIds((prev) => [cleanId, ...prev.filter((id) => id !== cleanId)].slice(0, 5));
    }
    return cleanId;
  };

  const handleLookupGuestTicket = async (code: string): Promise<InboxThread | null> => {
    const cleanCode = code.trim();
    if (!isGuestTicketId(cleanCode)) {
      throw new Error('Mã tra cứu không đúng định dạng (mã bắt đầu bằng GT_...).');
    }
    const found = await fetchGuestInboxThreadByCode(cleanCode);
    if (!found) {
      return null;
    }
    setGuestTicketIds((prev) => [found.id, ...prev.filter((id) => id !== found.id)].slice(0, 5));
    setInboxThreads((prev) => [found, ...prev.filter((t) => t.id !== found.id)]);
    return found;
  };

  const handleReplyInboxThread = async (threadId: string, replyText: string) => {
    const target = inboxThreads.find((t) => t.id === threadId);
    if (!target) return;
    const isGuestTicketReply = !user && target.senderType === 'guest' && isGuestTicketId(threadId);
    const senderRole: InboxReplyItem['senderRole'] = isGuestTicketReply
      ? 'member'
      : isAdmin
      ? 'admin'
      : isManager
      ? 'manager'
      : 'member';
    const senderName = isGuestTicketReply
      ? target.senderName || 'Khách thăm'
      : verifiedIdentityMember?.fullName ||
        user?.displayName ||
        (canManage ? 'Ban Quản trị' : 'Thành viên');
    const newReply: InboxReplyItem = {
      senderName,
      senderRole,
      text: sanitizeMessageText(replyText, 500),
      createdAtIso: new Date().toISOString(),
    };
    const nextReplies = [...target.replies, newReply].slice(-25);
    const nextStatus: InboxThreadStatus =
      canManage && target.status === 'new' ? 'in_progress' : target.status;

    const replyNowIso = newReply.createdAtIso;
    setInboxThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? {
              ...t,
              replies: nextReplies,
              status: nextStatus,
              updatedAt: replyNowIso,
            }
          : t
      )
    );
    markInboxThreadReadLocal(threadId, replyNowIso);

    if (user || isGuestTicketReply) {
      try {
        await updateInboxThreadInFirestore(threadId, {
          replies: nextReplies,
          ...(canManage && nextStatus !== target.status ? { status: nextStatus } : {}),
        });
      } catch (err) {
        // Roll back optimistic reply so user sees truthful state
        setInboxThreads((prev) => prev.map((t) => (t.id === threadId ? target : t)));
        if (!(err instanceof V54RulesPendingError)) {
          reportCloudError('Gửi phản hồi hộp thư lên Cloud chưa hoàn tất', err);
        }
        throw new Error('Không thể gửi phản hồi lúc này. Vui lòng thử lại.');
      }
    }
  };

  const handleUpdateInboxStatus = async (threadId: string, status: InboxThreadStatus) => {
    setInboxThreads((prev) =>
      prev.map((t) =>
        t.id === threadId ? { ...t, status, updatedAt: new Date().toISOString() } : t
      )
    );
    if (user && canManage) {
      try {
        await updateInboxThreadInFirestore(threadId, { status });
      } catch (err) {
        if (!(err instanceof V54RulesPendingError)) {
          reportCloudError('Cập nhật trạng thái hộp thư thất bại', err);
        }
      }
    }
  };

  const handleMarkInboxThreadRead = useCallback(
    (threadId: string, activityIso?: string) => {
      const target = inboxThreads.find((t) => t.id === threadId);
      const effectiveIso = activityIso || (target ? getThreadLatestActivityIso(target) : undefined);
      markInboxThreadReadLocal(threadId, effectiveIso);
      // If Manager/Admin opens a new incoming BQT ticket (not 1-on-1 DM), also advance status to 'in_progress'
      if (canManage && target && target.status === 'new' && !parseDmThreadMeta(target.contactInfo)) {
        const isFromSelf = Boolean(target.senderUid && selfUidSet.has(target.senderUid));
        if (!isFromSelf) {
          void handleUpdateInboxStatus(threadId, 'in_progress');
        }
      }
    },
    [inboxThreads, markInboxThreadReadLocal, canManage, selfUidSet]
  );

  const handleDeleteInboxThread = async (threadId: string) => {
    setInboxThreads((prev) => prev.filter((t) => t.id !== threadId));
    if (user && canManage) {
      try {
        await deleteInboxThreadFromFirestore(threadId);
      } catch (err) {
        if (!(err instanceof V54RulesPendingError)) {
          reportCloudError('Xóa hộp thư trên Cloud thất bại', err);
        }
      }
    }
  };

  const handleSaveFundTransaction = async (tx: ClanFundTransaction) => {
    setFundTransactions((prev) => {
      const idx = prev.findIndex((item) => item.id === tx.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = tx;
        return next.sort((a, b) => b.date.localeCompare(a.date));
      }
      return [tx, ...prev].sort((a, b) => b.date.localeCompare(a.date));
    });
    if (user && canManage) {
      try {
        await saveFundTransactionToFirestore(tx, user.uid);
      } catch {
        setCloudErrorToast(
          'Đã lưu khoản thu/chi trên máy. Hãy cập nhật Firestore Rules (v5.4) để đồng bộ Quỹ dòng họ lên Cloud.'
        );
      }
    }
    await recordAudit({
      action: 'CHINH_SUA',
      table: 'HeThong',
      targetId: tx.id,
      targetLabel: tx.title,
      newValue: tx,
      note: `${tx.type === 'income' ? 'Thu' : 'Chi'} quỹ: ${tx.title} (${tx.amount.toLocaleString('vi-VN')} đ)`,
    });
  };

  const handleDeleteFundTransaction = async (txId: string) => {
    setFundTransactions((prev) => prev.filter((item) => item.id !== txId));
    if (user && canManage) {
      try {
        await deleteFundTransactionFromFirestore(txId);
      } catch (err) {
        if (!(err instanceof V54RulesPendingError)) {
          reportCloudError('Xóa khoản thu/chi trên Cloud thất bại', err);
        }
      }
    }
  };

  const handleSaveScholarshipAward = async (award: ScholarshipAward) => {
    setScholarshipAwards((prev) => {
      const idx = prev.findIndex((item) => item.id === award.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = award;
        return next.sort((a, b) => b.year - a.year || b.rewardAmount - a.rewardAmount);
      }
      return [award, ...prev].sort((a, b) => b.year - a.year || b.rewardAmount - a.rewardAmount);
    });
    if (user && canManage) {
      try {
        await saveScholarshipAwardToFirestore(award, user.uid);
      } catch {
        setCloudErrorToast(
          'Đã lưu gương hiếu học trên máy. Hãy cập nhật Firestore Rules (v5.4) để đồng bộ lên Cloud.'
        );
      }
    }
    await recordAudit({
      action: 'CHINH_SUA',
      table: 'HeThong',
      targetId: award.id,
      targetLabel: award.studentName,
      newValue: award,
      note: `Bảng vàng Khuyến học ${award.year}: ${award.studentName} — ${award.achievement}`,
    });
  };

  const handleDeleteScholarshipAward = async (awardId: string) => {
    setScholarshipAwards((prev) => prev.filter((item) => item.id !== awardId));
    if (user && canManage) {
      try {
        await deleteScholarshipAwardFromFirestore(awardId);
      } catch (err) {
        if (!(err instanceof V54RulesPendingError)) {
          reportCloudError('Xóa mục Bảng vàng trên Cloud thất bại', err);
        }
      }
    }
  };

  const handleImportOcrCandidates = async (candidates: OcrMemberCandidate[]): Promise<number> => {
    if (!canManage || candidates.length === 0) return 0;

    const existingByLowerName = new Map<string, Member[]>();
    for (const m of activeMembers) {
      const key = m.fullName.trim().toLowerCase();
      const arr = existingByLowerName.get(key) ?? [];
      arr.push(m);
      existingByLowerName.set(key, arr);
    }

    const baseStamp = Date.now().toString(36).toUpperCase();
    const created: Member[] = [];

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const fullName = c.fullName.trim();
      if (!fullName) continue;

      const gen = Math.max(1, Math.min(30, Number(c.generation) || 1));
      const id = sanitizeId(`DX-OCR-${gen}-${baseStamp}-${i + 1}`);

      const matchUniqueParent = (name?: string): string | undefined => {
        if (!name?.trim()) return undefined;
        const key = name.trim().toLowerCase();
        const foundInExisting = existingByLowerName.get(key);
        if (foundInExisting && foundInExisting.length === 1) return foundInExisting[0].id;
        const foundInBatch = created.filter((x) => x.fullName.trim().toLowerCase() === key);
        if (foundInBatch.length === 1) return foundInBatch[0].id;
        return undefined;
      };

      const fatherId = matchUniqueParent(c.fatherName);
      const motherId = matchUniqueParent(c.motherName);

      const nextMember: Member = {
        id,
        fullName,
        otherName: c.otherName?.trim() || undefined,
        gender: c.gender === 'female' ? 'female' : 'male',
        generation: gen,
        branch: c.branch?.trim() || 'Chi chính',
        birthYear: c.birthYear,
        deathYear: c.deathYear,
        lunarMemorialDate: c.lunarMemorialDate?.trim() || undefined,
        isLiving: Boolean(c.isLiving && !c.deathYear && !c.lunarMemorialDate),
        fatherId,
        motherId,
        spouseIds: [],
        burialPlace: c.burialPlace?.trim() || undefined,
        hometown: c.hometown?.trim() || undefined,
        biography: c.notes?.trim() || 'Nhập từ công cụ Số hóa Gia phả AI (v5.4).',
        visibility: 'public',
        version: 1,
      };
      created.push(nextMember);
    }

    if (created.length === 0) return 0;

    setMembers((prev) => [...prev, ...created]);
    if (user && canManage) {
      try {
        await batchImportMembersToFirestore(created, user.uid);
        await bumpLocalAndCloudManifest(['members']);
        setCloudSynced(true);
      } catch (err) {
        reportCloudError('Đồng bộ hồ sơ số hóa AI lên Cloud chưa hoàn tất', err);
      }
    }

    await recordAudit({
      action: 'NHAP_DU_LIEU',
      table: 'ThanhVien',
      targetId: `OCR_${baseStamp}`,
      targetLabel: `Số hóa AI (${created.length} hồ sơ)`,
      note: `Đã duyệt nhập ${created.length} thành viên từ công cụ Số hóa Gia phả giấy & Danh sách AI.`,
    });

    return created.length;
  };

  const handleNavigateWorkspaceTab = (tab: ActiveTab) => {
    if (tab !== 'gallery') setGalleryMemberFilterId(undefined);
    if (tab === 'events') setEventsPageTab('yearly');
    if (tab === 'tree' && activeTab === 'profile' && activeProfile && activeProfile.id !== treeFocusId) {
      syncObservedFocus(activeProfile.id, { syncProfile: false });
    }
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
          chronicles={chronicles}
          allMedia={activeMedia}
          storageConfig={mediaStorageConfig}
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
          onOpenAlerts={() => {
            if (canAccessAlerts) {
              setAlertsDrawerOpen(true);
            } else {
              setEventsPageTab('yearly');
              setActiveTab('events');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
        />
      )}

      {activeTab === 'directory' && (
        <HomeDirectoryView
          members={activeMembers}
          marriages={marriages}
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
          allMedia={activeMedia}
          albums={albums}
          storageConfig={mediaStorageConfig}
          events={events}
          canEditDirectly={canEditMemberRecord({
            roleTier,
            verifiedMemberId: effectiveVerifiedMemberId,
            targetMemberId: activeProfile.id,
            fiveGenScopeIds,
          })}
          canViewPrivatePii={
            canManage ||
            (roleTier === 'verified_member' && effectiveVerifiedMemberId === activeProfile.id)
          }
          isSignedIn={Boolean(user)}
          roleTier={roleTier}
          fiveGenScopeIds={fiveGenScopeIds}
          privatePii={privatePiiMap[activeProfile.id] ?? null}
          myMemberId={effectiveVerifiedMemberId}
          viewCount={profileViews[activeProfile.id] ?? 1}
          onLoadPrivatePii={handleLoadPrivatePii}
          onQuickAttachMedia={handleSaveMedia}
          onDeleteMedia={handleDeleteMedia}
          onSaveAlbum={handleSaveAlbum}
          onDeleteAlbum={handleDeleteAlbum}
          onDeduplicateAlbums={handleDeduplicateAlbums}
          onDeduplicateMedia={handleDeduplicateMedia}
          onSaveSetting={(key, value) =>
            handleSaveSetting({ key, value, visibility: 'public' })
          }
          onQuickChangePhoto={handleQuickChangePhoto}
          onSelfUpdateProfile={handleSelfUpdateProfile}
          onReloadLatestData={() => refreshCloudData(true)}
          onDeleteMember={handleDeleteMember}
          onAddNewMember={() => {
            setPendingRelativeDraft(null);
            setAdminModalState({ open: true, tab: 'member', editingMember: null });
          }}
          onCreateRelative={handleCreateRelative}
          onLinkParentChild={handleLinkParentChild}
          onUnlinkParentChild={handleUnlinkParentChild}
          onLinkSpouse={handleLinkSpouse}
          onUpdateMarriage={handleUpdateMarriage}
          onUnlinkSpouse={handleUnlinkSpouse}
          onLinkSibling={handleLinkSibling}
          onUnlinkSibling={handleUnlinkSibling}
          onSignIn={handleSignIn}
          onOpenVerification={() => {
            if (!user) {
              setShowSignInModal(true);
            } else if (canManage) {
              setAdminModalState({ open: true, tab: 'account', editingMember: null });
            } else {
              setShowUserAccountModal(true);
            }
          }}
          onSelectProfile={openProfile}
          onOpenTree={openTree}
          onOpenKinshipWith={openKinshipWith}
          onOpenGalleryForMember={(mid) => {
            setGalleryMemberFilterId(mid);
            setActiveTab('gallery');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onEditMember={(m) => {
            void handleLoadPrivatePii(m.id);
            setPendingRelativeDraft(null);
            setAdminModalState({ open: true, tab: 'member', editingMember: m });
          }}
          onSubmitSuggestion={handleSubmitSuggestion}
          onBackHome={() => setActiveTab('directory')}
        />
      )}

      {activeTab === 'tree' && (
        <PedigreeTreeView
          focusId={treeFocusId}
          homeFocusId={effectiveVerifiedMemberId}
          members={activeMembers}
          marriages={marriages}
          lineageMap={lineageMap}
          initialMode={
            settings.find((s) => s.key === 'DefaultTreeMode')?.value === 'v1' ? 'v1' : 'v2'
          }
          defaultTreeMode={
            settings.find((s) => s.key === 'DefaultTreeMode')?.value === 'v1' ? 'v1' : 'v2'
          }
          canManageDefaultMode={canManage}
          onSaveDefaultTreeMode={async (nextDefault) => {
            await handleSaveSetting({
              key: 'DefaultTreeMode',
              value: nextDefault,
              visibility: 'public',
            });
          }}
          onChangeFocus={(memberId) => syncObservedFocus(memberId)}
          onSelectProfile={openQuickProfile}
          onOpenKinshipWith={openKinshipWith}
        />
      )}

      {activeTab === 'relationship' && (
        <KinshipView
          members={activeMembers}
          marriages={marriages}
          lineageMap={lineageMap}
          myMemberId={effectiveVerifiedMemberId}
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
          marriages={marriages}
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
          fiveGenScopeIds={fiveGenScopeIds}
          storageConfig={mediaStorageConfig}
          onSelectProfile={openQuickProfile}
          onSaveAlbum={handleSaveAlbum}
          onDeleteAlbum={handleDeleteAlbum}
          onSaveMedia={handleSaveMedia}
          onBatchUpdateMedia={handleBatchUpdateMedia}
          onBatchDeleteMedia={handleBatchDeleteMedia}
          onDeleteMedia={handleDeleteMedia}
          onSaveSetting={(key, value) =>
            handleSaveSetting({ key, value, visibility: 'public' })
          }
          onSetMemberPhoto={handleSetMemberPhoto}
          onDeduplicateAlbums={handleDeduplicateAlbums}
          onDeduplicateMedia={handleDeduplicateMedia}
          onPrivatizeAvatars={handlePrivatizeAvatars}
        />
      )}

      {activeTab === 'chronicle' && (
        <ChronicleModal
          key="chronicle-only"
          asPage
          mode="chronicle"
          initialView="chronicle"
          chapters={chronicles}
          members={activeMembers}
          marriages={marriages}
          events={events}
          lineageMap={lineageMap}
          allMedia={activeMedia}
          storageConfig={mediaStorageConfig}
          onQuickSaveMedia={handleSaveMedia}
          canManage={canManage}
          onSelectProfile={openQuickProfile}
          onSaveChapter={handleSaveChapter}
          onDeleteChapter={handleDeleteChapter}
        />
      )}

      {activeTab === 'timeline' && (
        <ChronicleModal
          key={`timeline-only-${chronicleInitialView}`}
          asPage
          mode="timeline"
          initialView={chronicleInitialView === 'yearly' ? 'yearly' : 'timeline'}
          chapters={chronicles}
          members={activeMembers}
          marriages={marriages}
          events={events}
          lineageMap={lineageMap}
          allMedia={activeMedia}
          storageConfig={mediaStorageConfig}
          canManage={canManage}
          onSelectProfile={openQuickProfile}
          onSaveChapter={handleSaveChapter}
          onDeleteChapter={handleDeleteChapter}
        />
      )}

      {activeTab === 'community' && (
        <CommunityHubView
          messages={clanMessages}
          inboxThreads={inboxThreads}
          members={activeMembers}
          registeredContacts={registeredChatContacts}
          presenceRecords={presenceRecords}
          currentIdentity={currentUserIdentity}
          user={user}
          roleTier={roleTier}
          verifiedMember={verifiedIdentityMember}
          canManage={canManage}
          communitySettings={communitySettings}
          onSaveCommunitySettings={handleSaveCommunitySettings}
          onPostMessage={handlePostClanMessage}
          onModerateMessage={handleModerateClanMessage}
          onDeleteMessage={handleDeleteClanMessage}
          onCreateInboxThread={handleCreateInboxThread}
          onLookupGuestTicket={handleLookupGuestTicket}
          onReplyInboxThread={handleReplyInboxThread}
          onUpdateInboxStatus={handleUpdateInboxStatus}
          onDeleteInboxThread={handleDeleteInboxThread}
          inboxReadMap={inboxReadMap}
          onMarkThreadRead={handleMarkInboxThreadRead}
          onSelectProfile={openQuickProfile}
          onSignIn={handleSignIn}
        />
      )}

      {activeTab === 'funds' && (
        <ClanFundsView
          transactions={fundTransactions}
          awards={scholarshipAwards}
          members={activeMembers}
          canManage={canManage}
          onSaveTransaction={handleSaveFundTransaction}
          onDeleteTransaction={handleDeleteFundTransaction}
          onSaveAward={handleSaveScholarshipAward}
          onDeleteAward={handleDeleteScholarshipAward}
          onSelectProfile={openQuickProfile}
        />
      )}

      {activeTab === 'map' && (
        <ClanMapView
          members={activeMembers}
          marriages={marriages}
          lineageMap={lineageMap}
          clanName={clanName}
          ancestralHallAddress={ancestralHallAddress}
          onSelectProfile={openQuickProfile}
          canEditMember={(memberId) =>
            canManage ||
            canEditMemberRecord({
              roleTier,
              verifiedMemberId: effectiveVerifiedMemberId,
              targetMemberId: memberId,
              fiveGenScopeIds,
            })
          }
          onUpdateMember={handleSelfUpdateProfile}
        />
      )}

      {activeTab === 'studio' && (
        <HeritageStudioView
          clanName={clanName}
          clanMotto={clanMotto}
          members={activeMembers}
          marriages={marriages}
          lineageMap={lineageMap}
          events={events}
          chronicles={chronicles}
          awards={scholarshipAwards}
          canManage={canManage}
          onImportOcrCandidates={handleImportOcrCandidates}
        />
      )}
    </>
  );

  return (
    <>
      <AppShell
        activeTab={activeTab}
        clanName={clanName}
        showAlertsBell={canAccessAlerts}
        unreadAlertsCount={canAccessAlerts ? alertsBundle.unreadCount : 0}
        communityBadgeCount={communityBadgeCount}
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
        onOpenAlerts={() => {
          if (canAccessAlerts) setAlertsDrawerOpen(true);
        }}
        onOpenA11y={() => setShowA11yModal(true)}
        onOpenAdmin={() => {
          if (!user) {
            setShowSignInModal(true);
          } else if (canManage) {
            setAdminModalState({ open: true, tab: 'account', editingMember: null });
          } else {
            setShowUserAccountModal(true);
          }
        }}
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
          setChronicleInitialView('timeline');
          setActiveTab('timeline');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenYearlyCalendar={() => {
          setChronicleInitialView('yearly');
          setActiveTab('timeline');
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

      {canAccessAlerts && (
        <AlertsDrawer
          open={alertsDrawerOpen}
          bundle={alertsBundle}
          scope={effectiveAlertScope}
          hasIdentity={Boolean(effectiveVerifiedMemberId)}
          identityName={verifiedIdentityMember?.fullName}
          canToggleAllScope={canManage && Boolean(effectiveVerifiedMemberId)}
          onChangeScope={setAlertScope}
          onMarkAllSeen={handleMarkAlertsSeen}
          onMarkOneSeen={(id) => handleMarkAlertsSeen([id])}
          onSelectMember={openQuickProfile}
          onOpenEventsPage={() => {
            setEventsPageTab('yearly');
            setActiveTab('events');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onClose={() => setAlertsDrawerOpen(false)}
        />
      )}

      {/* Focused Utility Modals */}
      {showA11yModal && (
        <AccessibilityModal
          config={a11y}
          onChange={setA11y}
          onClose={() => setShowA11yModal(false)}
        />
      )}

      <UserAccountModal
        open={showUserAccountModal && Boolean(user) && !canManage}
        user={user}
        roleTier={roleTier}
        verifiedMemberId={effectiveVerifiedMemberId}
        ownPhone={ownPhone}
        members={members}
        verificationRequests={verificationRequests}
        editRequests={editRequests}
        onClose={() => setShowUserAccountModal(false)}
        onSignOut={handleSignOut}
        onUpdateOwnPhone={handleUpdateOwnPhone}
        onSubmitVerificationRequest={handleSubmitVerificationRequest}
      />

      {adminModalState.open && user && (canManage || adminModalState.tab === 'member') && (
        <AdminPortalModal
          initialTab={adminModalState.tab}
          editingMember={adminModalState.editingMember}
          editingPrivatePii={
            adminModalState.editingMember
              ? privatePiiMap[adminModalState.editingMember.id] ?? null
              : null
          }
          initialRelativeDraft={pendingRelativeDraft}
          storageConfig={mediaStorageConfig}
          onClearRelativeDraft={() => setPendingRelativeDraft(null)}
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
          ownPhone={ownPhone}
          verificationRequests={verificationRequests}
          userAccounts={userAccounts}
          adminRecords={adminRecords}
          managerRecords={managerRecords}
          roleBindings={roleBindings}
          editRequests={editRequests}
          cloudSynced={cloudSynced}
          onClose={() => {
            setPendingRelativeDraft(null);
            setAdminModalState({ open: false, tab: 'account', editingMember: null });
          }}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onSeedCloud={handleSeedCloud}
          onUpdateOwnPhone={handleUpdateOwnPhone}
          onSaveRoleBinding={handleSaveRoleBinding}
          onDeleteRoleBinding={handleDeleteRoleBinding}
          onToggleAdminGrant={handleToggleAdminGrant}
          onToggleManagerGrant={handleToggleManagerGrant}
          onSyncGasAccounts={handleSyncGasAccounts}
          onSubmitVerificationRequest={handleSubmitVerificationRequest}
          onReviewVerificationRequest={handleReviewVerificationRequest}
          onSaveMember={handleSaveMember}
          onReloadLatestData={() => refreshCloudData(true)}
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
          marriages={marriages}
          events={events}
          chronicles={chronicles}
          lineageMap={lineageMap}
          memberEmailsMap={memberEmailsMap}
          privatePiiMap={canManage ? privatePiiMap : undefined}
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

      <AuthSignInModal
        open={showSignInModal}
        clanName={clanName}
        onClose={() => setShowSignInModal(false)}
        onSignInGoogle={handleSignInGoogle}
      />

      {cloudSuccessToast && !cloudErrorToast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-[90] max-w-md rounded-xl border border-emerald-900/25 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 shadow-lg flex items-start gap-3"
        >
          <span className="flex-1 leading-relaxed font-medium">{cloudSuccessToast}</span>
          <button
            type="button"
            onClick={() => setCloudSuccessToast(null)}
            className="shrink-0 rounded-lg px-2 py-0.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
          >
            Đóng
          </button>
        </div>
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
            className="shrink-0 rounded-lg px-2 py-0.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      <PWAUpdateBanner />
      <OfflineBanner />
    </>
  );
}
