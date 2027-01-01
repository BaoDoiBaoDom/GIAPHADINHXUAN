import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  Award,
  Briefcase,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  FolderOpen,
  GitBranch,
  Globe,
  Heart,
  Image as ImageIcon,
  Layers,
  Link2,
  Lock,
  Mail,
  MapPin,
  MessageSquarePlus,
  Pencil,
  Phone,
  Play,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlink,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  Album,
  ClanEvent,
  ClanTag,
  LineageInfo,
  Marriage,
  MarriageStatus,
  MediaItem,
  MediaVisibility,
  Member,
  MemberPrivatePii,
  ParentRelationType,
  UserRoleTier,
} from '../types/genealogy';
import {
  formatMarriageStatusLabel,
  formatParentRelationLabel,
  getChildren,
  getLongevityTierInfo,
  getMemberById,
  getMemberMarriages,
  getSiblings,
  normalizeVietnamese,
} from '../utils/genealogy';
import { getAncestorChain } from '../utils/treeV2';
import {
  buildMaternalChainNodes,
  buildPatrilinealChainNodes,
  getDisplayBranchLabel,
  hasIdentifiedDinhXuanClan,
  type AncestorBadgeTone,
  type AncestorChainNode,
} from '../utils/lineage';
import { analyzeKinshipV6 } from '../utils/kinship';
import { classifyAllMembersKinship } from '../utils/statsAnalytics';
import { buildProfileZaloSummary, splitBurialLocation } from '../utils/x4Tools';
import { formatCleanLocationLabel } from '../utils/clanMapGeo';
import { LivingLocationInput } from './LivingLocationInput';
import { LocationPinPickerModal } from './LocationPinPickerModal';
import {
  autoConvertLunarToSolar,
  autoConvertSolarDeathToLunar,
  autoConvertSolarToLunarText,
  computeRelativeAutoInference,
  packAcademicAndOccupation,
  packBirthDateSolarAndLunar,
  packOtherNameAndCourtesy,
  packZaloAndNotes,
  parseFlexibleDateInput,
  parseFlexibleLunarInput,
  unpackAcademicAndOccupation,
  unpackBirthDateSolarAndLunar,
  unpackOtherNameAndCourtesy,
  unpackZaloAndNotes,
} from '../utils/memberFormTools';
import {
  formatDocCategoryLabel,
  getMediaThumbnailUrl,
  isDocumentMedia,
  isVideoMedia,
  parseFaceTags,
} from '../utils/phase3Tools';
import {
  isAvatarMediaItem,
  isSafeDataImageUrl,
  planAlbumDeduplication,
  planMediaDeduplication,
  sortMediaItems,
  type MediaSortMode,
  type MediaStorageConfig,
} from '../utils/mediaTools';
import {
  validateMarriageYears,
  type RelativeCreationRole,
} from '../utils/relationshipEngine';
import {
  sanitizeExternalUrl,
  sanitizeId,
  validateEditRequestNote,
  validateFlexibleDateText,
  validateLunarDateText,
  validateLunarMemorialDateText,
  validateMemberGraphIntegrity,
  validatePrivatePiiInput,
} from '../utils/validation';
import { VersionConflictError } from '../lib/firebase';
import { MediaCardActionMenu } from './MediaCardActionMenu';
import { MediaLightbox } from './MediaLightbox';
import { MediaUploadModal } from './MediaUploadModal';
import { MemberAvatar } from './MemberAvatar';
import { PhotoPickerModal } from './PhotoPickerModal';
import { SearchableMemberPicker } from './SearchableMemberPicker';
import { inspectLinkCandidateWarning } from '../utils/relationshipCandidates';

type ProfileSectionId = 'about' | 'family' | 'media' | 'origin' | 'timeline';

const VISIBILITY_LABELS: Record<MediaVisibility, string> = {
  public: 'Công khai',
  members: 'Gia đình (5 đời)',
  private: 'Riêng tư',
};

interface ProfileViewProps {
  member: Member;
  members: Member[];
  marriages: Marriage[];
  lineageMap?: Record<string, LineageInfo>;
  memberTags: ClanTag[];
  memberMedia: MediaItem[];
  allMedia?: MediaItem[];
  albums?: Album[];
  storageConfig?: MediaStorageConfig;
  events: ClanEvent[];
  canEditDirectly: boolean;
  canViewPrivatePii?: boolean;
  isSignedIn?: boolean;
  roleTier?: UserRoleTier;
  fiveGenScopeIds?: ReadonlySet<string>;
  privatePii: MemberPrivatePii | null;
  myMemberId?: string;
  viewCount?: number;
  onLoadPrivatePii?: (memberId: string) => Promise<void>;
  onQuickAttachMedia?: (item: MediaItem) => Promise<void>;
  onDeleteMedia?: (mediaId: string) => Promise<void>;
  onSaveAlbum?: (album: Album) => Promise<void>;
  onDeleteAlbum?: (albumId: string) => Promise<void>;
  onDeduplicateAlbums?: () => Promise<{ removedAlbums: number; remappedMedia: number }>;
  onDeduplicateMedia?: () => Promise<{ removedDuplicates: number; mergedGroups: number }>;
  onSaveSetting?: (key: string, value: string) => Promise<void>;
  onQuickChangePhoto?: (
    memberId: string,
    target: 'avatar' | 'cover',
    url: string,
    alsoAddToGallery?: boolean
  ) => Promise<void>;
  onSelfUpdateProfile?: (
    member: Member,
    pii?: MemberPrivatePii,
    options?: { forceOverwrite?: boolean; suppressConflictToast?: boolean }
  ) => Promise<void>;
  onReloadLatestData?: () => Promise<void>;
  onDeleteMember?: (memberId: string) => Promise<void>;
  onAddNewMember?: () => void;
  onCreateRelative?: (anchor: Member, role: RelativeCreationRole) => void;
  onLinkParentChild?: (
    parentId: string,
    childId: string,
    parentRole: 'father' | 'mother',
    relationType?: ParentRelationType,
    options?: { allowReplaceExistingParent?: boolean }
  ) => Promise<{ ok: boolean; message: string }>;
  onUnlinkParentChild?: (
    childId: string,
    parentRole: 'father' | 'mother'
  ) => Promise<{ ok: boolean; message: string }>;
  onLinkSpouse?: (
    memberAId: string,
    memberBId: string,
    details?: {
      status?: MarriageStatus;
      marriageYear?: number;
      divorceYear?: number;
      note?: string;
    }
  ) => Promise<{ ok: boolean; message: string }>;
  onUpdateMarriage?: (
    marriageId: string,
    patch: {
      status: MarriageStatus;
      marriageYear?: number;
      divorceYear?: number;
      order?: number;
      note?: string;
    }
  ) => Promise<{ ok: boolean; message: string }>;
  onUnlinkSpouse?: (
    marriageId: string,
    fallbackPair?: { memberAId: string; memberBId: string }
  ) => Promise<{ ok: boolean; message: string }>;
  onLinkSibling?: (
    anchorMemberId: string,
    siblingMemberId: string
  ) => Promise<{ ok: boolean; message: string }>;
  onUnlinkSibling?: (
    anchorMemberId: string,
    siblingMemberId: string
  ) => Promise<{ ok: boolean; message: string }>;
  onSignIn?: () => Promise<void>;
  onOpenVerification?: () => void;
  onSelectProfile: (memberId: string) => void;
  onOpenTree: (memberId: string) => void;
  onOpenKinshipWith: (memberId: string) => void;
  onOpenGalleryForMember: (memberId: string) => void;
  onEditMember: (member: Member) => void;
  onSubmitSuggestion: (member: Member, note: string) => Promise<void>;
  onBackHome: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  member,
  members,
  marriages,
  lineageMap = {},
  memberTags,
  memberMedia,
  allMedia,
  albums = [],
  storageConfig,
  events,
  canEditDirectly,
  canViewPrivatePii,
  isSignedIn = false,
  roleTier = 'guest',
  fiveGenScopeIds,
  privatePii,
  myMemberId,
  viewCount,
  onLoadPrivatePii,
  onQuickAttachMedia,
  onDeleteMedia,
  onSaveAlbum,
  onDeleteAlbum,
  onDeduplicateAlbums,
  onDeduplicateMedia,
  onSaveSetting,
  onQuickChangePhoto,
  onSelfUpdateProfile,
  onReloadLatestData,
  onDeleteMember,
  onCreateRelative,
  onLinkParentChild,
  onUnlinkParentChild,
  onLinkSpouse,
  onUpdateMarriage,
  onUnlinkSpouse,
  onLinkSibling,
  onUnlinkSibling,
  onOpenVerification,
  onSelectProfile,
  onOpenTree,
  onOpenKinshipWith,
  onSubmitSuggestion,
  onBackHome,
}) => {
  const [activeSection, setActiveSection] = useState<ProfileSectionId>('about');
  const [showFullOriginTiers, setShowFullOriginTiers] = useState(false);
  const [showLegacyOriginGrid, setShowLegacyOriginGrid] = useState(false);
  const [chainPerspective, setChainPerspective] = useState<'profile' | 'me'>('profile');
  const [originMobileSide, setOriginMobileSide] = useState<'noi' | 'ngoai'>('noi');
  const [expandPatMiddle, setExpandPatMiddle] = useState(false);
  const [expandMatMiddle, setExpandMatMiddle] = useState(false);
  const [mobileTimelineOpen, setMobileTimelineOpen] = useState(false);

  const scrollToProfileSection = (sectionId: ProfileSectionId) => {
    setActiveSection(sectionId);
    if (sectionId === 'timeline') {
      setMobileTimelineOpen(true);
    }
    const el = document.getElementById(`profile-sec-${sectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Photo Picker Modal state (avatar | cover)
  const [photoPickerState, setPhotoPickerState] = useState<{
    open: boolean;
    target: 'avatar' | 'cover';
    mode: 'instant' | 'modalDraft';
  }>({ open: false, target: 'avatar', mode: 'instant' });

  // Inline Smart Kinship Analyzer state
  const [showInlineKinship, setShowInlineKinship] = useState(false);
  const [manualKinshipViewerId, setManualKinshipViewerId] = useState('');

  // Inline Family Relationship Workbench state (inside Giới thiệu)
  const [relBusy, setRelBusy] = useState(false);
  const [relNotice, setRelNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmUnlinkKey, setConfirmUnlinkKey] = useState<string | null>(null);
  const [showLinkParentRole, setShowLinkParentRole] = useState<'father' | 'mother' | null>(null);
  const [pickParentId, setPickParentId] = useState('');
  const [pickParentRelType, setPickParentRelType] = useState<ParentRelationType>('ruot');
  const [showLinkSpouseBox, setShowLinkSpouseBox] = useState(false);
  const [pickSpouseId, setPickSpouseId] = useState('');
  const [pickSpouseStatus, setPickSpouseStatus] = useState<MarriageStatus>('married');
  const [pickSpouseYear, setPickSpouseYear] = useState('');
  const [pickSpouseDivorceYear, setPickSpouseDivorceYear] = useState('');
  const [autoLinkSpouseAsMother, setAutoLinkSpouseAsMother] = useState(true);
  const [editingMarriageId, setEditingMarriageId] = useState<string | null>(null);
  const [editMarriageStatus, setEditMarriageStatus] = useState<MarriageStatus>('married');
  const [editMarriageYear, setEditMarriageYear] = useState('');
  const [editDivorceYear, setEditDivorceYear] = useState('');
  const [editMarriageNote, setEditMarriageNote] = useState('');
  const [showLinkSiblingBox, setShowLinkSiblingBox] = useState(false);
  const [pickSiblingId, setPickSiblingId] = useState('');
  const [showLinkChildBox, setShowLinkChildBox] = useState(false);
  const [pickChildId, setPickChildId] = useState('');
  const [pickChildRelType, setPickChildRelType] = useState<ParentRelationType>('ruot');
  const [confirmReplaceChildParent, setConfirmReplaceChildParent] = useState(false);
  const [autoLinkSpouseForChild, setAutoLinkSpouseForChild] = useState(true);

  // Unified Edit Profile Modal state (100% synced with Smart Grouped Add Member form)
  type EditFocusSection = 'core' | 'extended' | 'pii' | 'advanced';
  const [showEditModal, setShowEditModal] = useState(false);
  const [editFocusSection, setEditFocusSection] = useState<EditFocusSection>('core');
  const [editOpenExtended, setEditOpenExtended] = useState(false);
  const [editOpenPii, setEditOpenPii] = useState(false);
  const [editOpenAdvanced, setEditOpenAdvanced] = useState(false);
  const [draftFullName, setDraftFullName] = useState(member.fullName);
  const [draftOtherName, setDraftOtherName] = useState('');
  const [draftCourtesyName, setDraftCourtesyName] = useState('');
  const [draftGender, setDraftGender] = useState<'male' | 'female'>(member.gender);
  const [draftGeneration, setDraftGeneration] = useState(String(member.generation));
  const [draftBranch, setDraftBranch] = useState(member.branch);
  const [manualGenOverride, setManualGenOverride] = useState(false);
  const [manualBranchTouched, setManualBranchTouched] = useState(false);
  const [draftFatherId, setDraftFatherId] = useState(member.fatherId ?? '');
  const [draftMotherId, setDraftMotherId] = useState(member.motherId ?? '');
  const [draftFatherRelation, setDraftFatherRelation] = useState<ParentRelationType>(
    member.fatherRelation ?? 'ruot'
  );
  const [draftMotherRelation, setDraftMotherRelation] = useState<ParentRelationType>(
    member.motherRelation ?? 'ruot'
  );
  const [draftBirthOrder, setDraftBirthOrder] = useState(
    member.birthOrder ? String(member.birthOrder) : ''
  );
  const [draftBirthInput, setDraftBirthInput] = useState(
    () => unpackBirthDateSolarAndLunar(member.birthDate, member.birthYear).solarText
  );
  const [draftBirthLunarInput, setDraftBirthLunarInput] = useState(
    () => unpackBirthDateSolarAndLunar(member.birthDate, member.birthYear).lunarText
  );
  const [draftBirthLunarLeap, setDraftBirthLunarLeap] = useState(
    () => unpackBirthDateSolarAndLunar(member.birthDate, member.birthYear).isLunarLeap
  );
  const [draftBirthLunarHint, setDraftBirthLunarHint] = useState<string | null>(null);
  const [draftIsLiving, setDraftIsLiving] = useState(member.isLiving);
  const [draftDeathInput, setDraftDeathInput] = useState(
    member.deathDateSolar || (member.deathYear ? String(member.deathYear) : '')
  );
  const [draftLunarMemorial, setDraftLunarMemorial] = useState(member.lunarMemorialDate ?? '');
  const [draftIsLunarLeapDeath, setDraftIsLunarLeapDeath] = useState(
    Boolean(member.isLunarLeapDeath)
  );
  const [draftIsClanMemorial, setDraftIsClanMemorial] = useState(Boolean(member.isClanMemorial));
  const [draftAutoLunarHint, setDraftAutoLunarHint] = useState<string | null>(null);
  const [draftBurialPlace, setDraftBurialPlace] = useState(member.burialPlace ?? '');
  const [draftBirthPlace, setDraftBirthPlace] = useState(member.birthPlace ?? '');
  const [draftHometown, setDraftHometown] = useState(member.hometown ?? '');
  const [draftProvince, setDraftProvince] = useState(member.province ?? '');
  const [locationPickerTarget, setLocationPickerTarget] = useState<'living' | 'burial' | null>(null);
  const [draftAcademicTitle, setDraftAcademicTitle] = useState('');
  const [draftOccupation, setDraftOccupation] = useState('');
  const [draftCareer, setDraftCareer] = useState(member.careerHistory ?? '');
  const [draftBio, setDraftBio] = useState(member.biography ?? '');
  const [draftPhotoUrl, setDraftPhotoUrl] = useState(member.photoUrl ?? '');
  const [draftCoverUrl, setDraftCoverUrl] = useState(member.familyCoverUrl ?? '');
  const [draftSurnameOverride, setDraftSurnameOverride] = useState(member.surnameOverride ?? '');
  const [draftVisibility, setDraftVisibility] = useState<'public' | 'private'>(
    member.visibility === 'private' ? 'private' : 'public'
  );
  const [draftPhone, setDraftPhone] = useState(privatePii?.phone ?? '');
  const [draftZalo, setDraftZalo] = useState('');
  const [draftZaloSameAsPhone, setDraftZaloSameAsPhone] = useState(false);
  const [draftEmail, setDraftEmail] = useState(privatePii?.email ?? '');
  const [draftCccd, setDraftCccd] = useState(privatePii?.cccd ?? '');
  const [draftAddress, setDraftAddress] = useState(privatePii?.detailedAddress ?? '');
  const [draftInternalNotes, setDraftInternalNotes] = useState('');
  const [modalSaving, setModalSaving] = useState(false);
  const [modalNotice, setModalNotice] = useState<string | null>(null);
  const [modalFieldErrors, setModalFieldErrors] = useState<Record<string, string>>({});
  const [versionConflict, setVersionConflict] = useState<{
    expectedVersion: number;
    actualVersion: number;
    message: string;
  } | null>(null);
  const [reloadingLatest, setReloadingLatest] = useState(false);
  const [confirmDiscardModal, setConfirmDiscardModal] = useState(false);
  const [confirmSoftDelete, setConfirmSoftDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const piiDirtyRef = useRef(false);
  const editInitialSnapshotRef = useRef('');
  const pendingHydrateVersionRef = useRef<number | null>(null);
  const editFormScrollRef = useRef<HTMLFormElement | null>(null);

  // Suggest edit state (for guests / unverified users)
  const [showSuggestBox, setShowSuggestBox] = useState(false);
  const [suggestNote, setSuggestNote] = useState('');
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [suggestDone, setSuggestDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Private PII visibility (auto-loaded!)
  const [revealPii, setRevealPii] = useState(true);
  const [loadingPii, setLoadingPii] = useState(false);

  // Personal Kho ảnh & Albums + 2-Step Modal + Shared Zoomable Lightbox
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>('all');
  const [mediaFilterType, setMediaFilterType] = useState<
    'all' | 'image' | 'video' | 'document' | 'avatar'
  >('all');
  const [mediaSearch, setMediaSearch] = useState('');
  const [mediaSortMode, setMediaSortMode] = useState<MediaSortMode>('newest');
  const [mediaVisibleLimit, setMediaVisibleLimit] = useState(24);
  const [brokenThumbIds, setBrokenThumbIds] = useState<Set<string>>(() => new Set());
  const [showCreateAlbum, setShowCreateAlbum] = useState(false);
  const [showManageAlbums, setShowManageAlbums] = useState(false);
  const [editingAlbumId, setEditingAlbumId] = useState<string | null>(null);
  const [newAlbumTitle, setNewAlbumTitle] = useState('');
  const [newAlbumDesc, setNewAlbumDesc] = useState('');
  const [newAlbumVis, setNewAlbumVis] = useState<MediaVisibility>('members');
  const [albumFormError, setAlbumFormError] = useState<string | null>(null);
  const [albumSaving, setAlbumSaving] = useState(false);
  const [deletingAlbumBusy, setDeletingAlbumBusy] = useState(false);
  const [confirmDeleteAlbumId, setConfirmDeleteAlbumId] = useState<string | null>(null);
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [editingMedia, setEditingMedia] = useState<MediaItem | null>(null);
  const [mediaFeedback, setMediaFeedback] = useState<string | null>(null);
  const [optimizingMediaBusy, setOptimizingMediaBusy] = useState<'dedupAlbums' | 'dedupMedia' | null>(null);

  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [lightboxStartSlideshow, setLightboxStartSlideshow] = useState(false);

  // Zalo share state
  const [zaloCopied, setZaloCopied] = useState(false);
  const [showZaloPreview, setShowZaloPreview] = useState(false);

  const isOwnVerifiedProfile = Boolean(myMemberId && myMemberId === member.id);
  const canSelfManage = isOwnVerifiedProfile || canEditDirectly;
  const isManagerOrAdmin = roleTier === 'admin' || roleTier === 'manager';
  const allowPiiPanel = canViewPrivatePii ?? canSelfManage;

  // Reset UI states when switching profile
  useEffect(() => {
    setZaloCopied(false);
    setShowZaloPreview(false);
    setShowEditModal(false);
    setModalNotice(null);
    setConfirmSoftDelete(false);
    setShowInlineKinship(false);
    setRelNotice(null);
    setConfirmUnlinkKey(null);
    setShowLinkParentRole(null);
    setShowLinkSpouseBox(false);
    setShowLinkSiblingBox(false);
    setShowLinkChildBox(false);
    setEditingMarriageId(null);
    setSelectedAlbumId('all');
    setMediaFilterType('all');
    setMediaSearch('');
    setMediaSortMode('newest');
    setMediaVisibleLimit(24);
    setBrokenThumbIds(new Set());
    setShowCreateAlbum(false);
    setShowManageAlbums(false);
    setEditingAlbumId(null);
    setNewAlbumTitle('');
    setNewAlbumDesc('');
    setAlbumFormError(null);
    setConfirmDeleteAlbumId(null);
    setLightboxId(null);
    setLightboxStartSlideshow(false);
    setActiveSection('about');
    setShowFullOriginTiers(false);
    setShowLegacyOriginGrid(false);
    setChainPerspective('profile');
    setOriginMobileSide('noi');
    setExpandPatMiddle(false);
    setExpandMatMiddle(false);
    setMobileTimelineOpen(false);
  }, [member.id]);

  // Auto-load GAS Private PII whenever authorized user views this profile!
  useEffect(() => {
    if (!allowPiiPanel || !onLoadPrivatePii) return;
    let cancelled = false;
    setLoadingPii(true);
    void onLoadPrivatePii(member.id).finally(() => {
      if (!cancelled) setLoadingPii(false);
    });
    return () => {
      cancelled = true;
    };
  }, [member.id, allowPiiPanel, onLoadPrivatePii]);

  const buildEditSnapshot = (vals: {
    fullName: string;
    otherName: string;
    courtesyName: string;
    gender: 'male' | 'female';
    generation: string;
    branch: string;
    manualGenOverride: boolean;
    fatherId: string;
    motherId: string;
    fatherRelation: ParentRelationType;
    motherRelation: ParentRelationType;
    birthOrder: string;
    birthInput: string;
    birthLunarInput: string;
    birthLunarLeap: boolean;
    isLiving: boolean;
    deathInput: string;
    lunarMemorial: string;
    isLunarLeapDeath: boolean;
    isClanMemorial: boolean;
    burialPlace: string;
    birthPlace: string;
    hometown: string;
    province: string;
    academicTitle: string;
    occupation: string;
    career: string;
    bio: string;
    photoUrl: string;
    coverUrl: string;
    surnameOverride: string;
    visibility: 'public' | 'private';
    phone: string;
    zalo: string;
    email: string;
    cccd: string;
    address: string;
    internalNotes: string;
  }) => JSON.stringify(vals);

  // Sync modal drafts when opening Edit modal or reloading latest server version
  const hydrateEditModal = (sourceMember: Member = member, sourcePii: MemberPrivatePii | null = privatePii) => {
    const unpackedName = unpackOtherNameAndCourtesy(sourceMember.otherName);
    const unpackedOcc = unpackAcademicAndOccupation(sourceMember.occupation);
    const unpackedPiiNotes = unpackZaloAndNotes(sourcePii?.internalNotes);
    const unpackedBirth = unpackBirthDateSolarAndLunar(sourceMember.birthDate, sourceMember.birthYear);
    const initialGen = String(
      sourceMember.generationOverride && sourceMember.generationOverride > 0
        ? sourceMember.generationOverride
        : sourceMember.generation
    );
    const initialPhone = sourcePii?.phone ?? '';
    const initialZalo = unpackedPiiNotes.zalo;
    const initialSameZalo = Boolean(initialPhone && initialZalo && initialPhone.trim() === initialZalo.trim());
    const initialManualGen = Boolean(
      sourceMember.generationOverride && sourceMember.generationOverride > 0
    );
    const initialBirthInput = unpackedBirth.solarText;
    const initialBirthLunarInput = unpackedBirth.lunarText;
    const initialBirthLunarLeap = unpackedBirth.isLunarLeap;
    const initialDeathInput =
      sourceMember.deathDateSolar || (sourceMember.deathYear ? String(sourceMember.deathYear) : '');
    const initialVisibility: 'public' | 'private' =
      sourceMember.visibility === 'private' ? 'private' : 'public';

    setDraftFullName(sourceMember.fullName);
    setDraftOtherName(unpackedName.otherName);
    setDraftCourtesyName(unpackedName.courtesyName);
    setDraftGender(sourceMember.gender);
    setDraftGeneration(initialGen);
    setDraftBranch(sourceMember.branch);
    setManualGenOverride(initialManualGen);
    setManualBranchTouched(false);
    setDraftFatherId(sourceMember.fatherId ?? '');
    setDraftMotherId(sourceMember.motherId ?? '');
    setDraftFatherRelation(sourceMember.fatherRelation ?? 'ruot');
    setDraftMotherRelation(sourceMember.motherRelation ?? 'ruot');
    setDraftBirthOrder(sourceMember.birthOrder ? String(sourceMember.birthOrder) : '');
    setDraftBirthInput(initialBirthInput);
    setDraftBirthLunarInput(initialBirthLunarInput);
    setDraftBirthLunarLeap(initialBirthLunarLeap);
    setDraftBirthLunarHint(null);
    setDraftIsLiving(sourceMember.isLiving);
    setDraftDeathInput(initialDeathInput);
    setDraftLunarMemorial(sourceMember.lunarMemorialDate ?? '');
    setDraftIsLunarLeapDeath(Boolean(sourceMember.isLunarLeapDeath));
    setDraftIsClanMemorial(Boolean(sourceMember.isClanMemorial));
    setDraftAutoLunarHint(null);
    setDraftBurialPlace(sourceMember.burialPlace ?? '');
    setDraftBirthPlace(sourceMember.birthPlace ?? '');
    setDraftHometown(sourceMember.hometown ?? '');
    setDraftProvince(sourceMember.province ?? '');
    setDraftAcademicTitle(unpackedOcc.academicTitle);
    setDraftOccupation(unpackedOcc.occupation);
    setDraftCareer(sourceMember.careerHistory ?? '');
    setDraftBio(sourceMember.biography ?? '');
    setDraftPhotoUrl(sourceMember.photoUrl ?? '');
    setDraftCoverUrl(sourceMember.familyCoverUrl ?? '');
    setDraftSurnameOverride(sourceMember.surnameOverride ?? '');
    setDraftVisibility(initialVisibility);
    setDraftPhone(initialPhone);
    setDraftZalo(initialZalo);
    setDraftZaloSameAsPhone(initialSameZalo);
    setDraftEmail(sourcePii?.email ?? '');
    setDraftCccd(sourcePii?.cccd ?? '');
    setDraftAddress(sourcePii?.detailedAddress ?? '');
    setDraftInternalNotes(unpackedPiiNotes.notes);
    setModalNotice(null);
    setModalFieldErrors({});
    setVersionConflict(null);
    setConfirmDiscardModal(false);
    setConfirmSoftDelete(false);
    piiDirtyRef.current = false;

    editInitialSnapshotRef.current = buildEditSnapshot({
      fullName: sourceMember.fullName,
      otherName: unpackedName.otherName,
      courtesyName: unpackedName.courtesyName,
      gender: sourceMember.gender,
      generation: initialGen,
      branch: sourceMember.branch,
      manualGenOverride: initialManualGen,
      fatherId: sourceMember.fatherId ?? '',
      motherId: sourceMember.motherId ?? '',
      fatherRelation: sourceMember.fatherRelation ?? 'ruot',
      motherRelation: sourceMember.motherRelation ?? 'ruot',
      birthOrder: sourceMember.birthOrder ? String(sourceMember.birthOrder) : '',
      birthInput: initialBirthInput,
      birthLunarInput: initialBirthLunarInput,
      birthLunarLeap: initialBirthLunarLeap,
      isLiving: sourceMember.isLiving,
      deathInput: initialDeathInput,
      lunarMemorial: sourceMember.lunarMemorialDate ?? '',
      isLunarLeapDeath: Boolean(sourceMember.isLunarLeapDeath),
      isClanMemorial: Boolean(sourceMember.isClanMemorial),
      burialPlace: sourceMember.burialPlace ?? '',
      birthPlace: sourceMember.birthPlace ?? '',
      hometown: sourceMember.hometown ?? '',
      province: sourceMember.province ?? '',
      academicTitle: unpackedOcc.academicTitle,
      occupation: unpackedOcc.occupation,
      career: sourceMember.careerHistory ?? '',
      bio: sourceMember.biography ?? '',
      photoUrl: sourceMember.photoUrl ?? '',
      coverUrl: sourceMember.familyCoverUrl ?? '',
      surnameOverride: sourceMember.surnameOverride ?? '',
      visibility: initialVisibility,
      phone: initialPhone,
      zalo: initialZalo,
      email: sourcePii?.email ?? '',
      cccd: sourcePii?.cccd ?? '',
      address: sourcePii?.detailedAddress ?? '',
      internalNotes: unpackedPiiNotes.notes,
    });
  };

  // Safe async PII hydration: never overwrite fields if the user already started editing PII
  useEffect(() => {
    if (!showEditModal || piiDirtyRef.current) return;
    const unpackedPiiNotes = unpackZaloAndNotes(privatePii?.internalNotes);
    const nextPhone = privatePii?.phone ?? '';
    const nextZalo = unpackedPiiNotes.zalo;
    setDraftPhone(nextPhone);
    setDraftZalo(nextZalo);
    setDraftZaloSameAsPhone(Boolean(nextPhone && nextZalo && nextPhone.trim() === nextZalo.trim()));
    setDraftEmail(privatePii?.email ?? '');
    setDraftCccd(privatePii?.cccd ?? '');
    setDraftAddress(privatePii?.detailedAddress ?? '');
    setDraftInternalNotes(unpackedPiiNotes.notes);
    // Update baseline snapshot PII fields so async PII arrival doesn't trigger false dirty state
    if (editInitialSnapshotRef.current) {
      try {
        const parsedSnap = JSON.parse(editInitialSnapshotRef.current) as Record<string, unknown>;
        parsedSnap.phone = nextPhone;
        parsedSnap.zalo = nextZalo;
        parsedSnap.email = privatePii?.email ?? '';
        parsedSnap.cccd = privatePii?.cccd ?? '';
        parsedSnap.address = privatePii?.detailedAddress ?? '';
        parsedSnap.internalNotes = unpackedPiiNotes.notes;
        editInitialSnapshotRef.current = JSON.stringify(parsedSnap);
      } catch {
        // Ignore parse issues
      }
    }
  }, [privatePii, showEditModal]);

  // If user clicked "Tải lại bản mới nhất" during a version conflict, re-hydrate once the newer member prop arrives
  useEffect(() => {
    if (!showEditModal || pendingHydrateVersionRef.current === null) return;
    if ((member.version ?? 1) >= pendingHydrateVersionRef.current) {
      pendingHydrateVersionRef.current = null;
      hydrateEditModal(member, privatePii);
    }
  }, [member, privatePii, showEditModal]);

  const currentEditSnapshot = useMemo(
    () =>
      showEditModal
        ? buildEditSnapshot({
            fullName: draftFullName,
            otherName: draftOtherName,
            courtesyName: draftCourtesyName,
            gender: draftGender,
            generation: draftGeneration,
            branch: draftBranch,
            manualGenOverride,
            fatherId: draftFatherId,
            motherId: draftMotherId,
            fatherRelation: draftFatherRelation,
            motherRelation: draftMotherRelation,
            birthOrder: draftBirthOrder,
            birthInput: draftBirthInput,
            birthLunarInput: draftBirthLunarInput,
            birthLunarLeap: draftBirthLunarLeap,
            isLiving: draftIsLiving,
            deathInput: draftDeathInput,
            lunarMemorial: draftLunarMemorial,
            isLunarLeapDeath: draftIsLunarLeapDeath,
            isClanMemorial: draftIsClanMemorial,
            burialPlace: draftBurialPlace,
            birthPlace: draftBirthPlace,
            hometown: draftHometown,
            province: draftProvince,
            academicTitle: draftAcademicTitle,
            occupation: draftOccupation,
            career: draftCareer,
            bio: draftBio,
            photoUrl: draftPhotoUrl,
            coverUrl: draftCoverUrl,
            surnameOverride: draftSurnameOverride,
            visibility: draftVisibility,
            phone: draftPhone,
            zalo: draftZalo,
            email: draftEmail,
            cccd: draftCccd,
            address: draftAddress,
            internalNotes: draftInternalNotes,
          })
        : '',
    [
      showEditModal,
      draftFullName,
      draftOtherName,
      draftCourtesyName,
      draftGender,
      draftGeneration,
      draftBranch,
      manualGenOverride,
      draftFatherId,
      draftMotherId,
      draftFatherRelation,
      draftMotherRelation,
      draftBirthOrder,
      draftBirthInput,
      draftBirthLunarInput,
      draftBirthLunarLeap,
      draftIsLiving,
      draftDeathInput,
      draftLunarMemorial,
      draftIsLunarLeapDeath,
      draftIsClanMemorial,
      draftBurialPlace,
      draftBirthPlace,
      draftHometown,
      draftProvince,
      draftAcademicTitle,
      draftOccupation,
      draftCareer,
      draftBio,
      draftPhotoUrl,
      draftCoverUrl,
      draftSurnameOverride,
      draftVisibility,
      draftPhone,
      draftZalo,
      draftEmail,
      draftCccd,
      draftAddress,
      draftInternalNotes,
    ]
  );

  const isEditDirty = Boolean(
    showEditModal &&
      editInitialSnapshotRef.current &&
      currentEditSnapshot !== editInitialSnapshotRef.current
  );

  const requestCloseEditModal = () => {
    if (modalSaving) return;
    if (isEditDirty) {
      setConfirmDiscardModal(true);
      return;
    }
    setShowEditModal(false);
    setConfirmDiscardModal(false);
  };

  useEffect(() => {
    if (!showEditModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (photoPickerState.open || locationPickerTarget) return;
      e.preventDefault();
      if (modalSaving) return;
      if (isEditDirty) {
        setConfirmDiscardModal(true);
      } else {
        setShowEditModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showEditModal, isEditDirty, modalSaving, photoPickerState.open, locationPickerTarget]);

  const openEditProfileModal = (focus: EditFocusSection = 'core') => {
    hydrateEditModal();
    setEditFocusSection(focus);
    const hasExtendedData = Boolean(
      member.otherName ||
        member.occupation ||
        member.birthPlace ||
        member.hometown ||
        member.province ||
        member.biography ||
        member.careerHistory
    );
    setEditOpenExtended(focus === 'extended' || (focus === 'core' && hasExtendedData));
    setEditOpenPii(focus === 'pii');
    setEditOpenAdvanced(focus === 'advanced');
    setShowEditModal(true);
    if (allowPiiPanel && onLoadPrivatePii) {
      void onLoadPrivatePii(member.id);
    }
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        const targetEl = document.getElementById(`profile-edit-sec-${focus}`);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          const firstInput = targetEl.querySelector('input, textarea, select') as HTMLElement | null;
          if (focus === 'pii' && firstInput) firstInput.focus();
        }
      }, 60);
    });
  };

  const lineage = lineageMap[member.id];
  const doiLabel = lineage?.doiLabel ?? `Đời ${member.generation}`;

  const ancestorChain = useMemo(
    () => getAncestorChain(member.id, members, 14),
    [member.id, members]
  );

  const canToggleChainPerspective = Boolean(myMemberId && myMemberId !== member.id);
  const effectiveChainPerspective: 'profile' | 'me' =
    canToggleChainPerspective && chainPerspective === 'me' ? 'me' : 'profile';

  const describeAncestorFromMe = useMemo(() => {
    if (!myMemberId) return undefined;
    return (targetId: string) => {
      const res = analyzeKinshipV6(myMemberId, targetId, members, marriages);
      if (!res?.connected || !res.aCallsB) return null;
      return {
        label: res.aCallsB,
        title: `Bạn gọi: ${res.aCallsB}${res.summary ? ` · ${res.summary}` : ''}`,
      };
    };
  }, [myMemberId, members, marriages]);

  const patrilinealChain = useMemo(
    () =>
      buildPatrilinealChainNodes(member.id, members, lineageMap, {
        myMemberId,
        perspective: effectiveChainPerspective,
        describeFromMe: describeAncestorFromMe,
      }),
    [member.id, members, lineageMap, myMemberId, effectiveChainPerspective, describeAncestorFromMe]
  );

  const maternalChain = useMemo(
    () =>
      buildMaternalChainNodes(member.id, members, lineageMap, {
        myMemberId,
        perspective: effectiveChainPerspective,
        describeFromMe: describeAncestorFromMe,
      }),
    [member.id, members, lineageMap, myMemberId, effectiveChainPerspective, describeAncestorFromMe]
  );

  const father = getMemberById(members, member.fatherId);
  const mother = getMemberById(members, member.motherId);
  const marriageInfos = getMemberMarriages(member, members, marriages);
  const siblings = getSiblings(member, members);
  const children = getChildren(member.id, members);
  const relatedEvents = events.filter((e) => e.relatedMemberId === member.id);

  // Upward Ancestor Tree for "Nguồn gốc" tab (up to Great-Grandparents: 4 tiers)
  const originTree = useMemo(() => {
    const f = member.fatherId ? getMemberById(members, member.fatherId) : undefined;
    const m = member.motherId ? getMemberById(members, member.motherId) : undefined;
    const ff = f?.fatherId ? getMemberById(members, f.fatherId) : undefined;
    const fm = f?.motherId ? getMemberById(members, f.motherId) : undefined;
    const mf = m?.fatherId ? getMemberById(members, m.fatherId) : undefined;
    const mm = m?.motherId ? getMemberById(members, m.motherId) : undefined;
    const fff = ff?.fatherId ? getMemberById(members, ff.fatherId) : undefined;
    const ffm = ff?.motherId ? getMemberById(members, ff.motherId) : undefined;
    const fmf = fm?.fatherId ? getMemberById(members, fm.fatherId) : undefined;
    const fmm = fm?.motherId ? getMemberById(members, fm.motherId) : undefined;
    const mff = mf?.fatherId ? getMemberById(members, mf.fatherId) : undefined;
    const mfm = mf?.motherId ? getMemberById(members, mf.motherId) : undefined;
    const mmf = mm?.fatherId ? getMemberById(members, mm.fatherId) : undefined;
    const mmm = mm?.motherId ? getMemberById(members, mm.motherId) : undefined;
    return {
      father: f,
      mother: m,
      paternalGrandfather: ff,
      paternalGrandmother: fm,
      maternalGrandfather: mf,
      maternalGrandmother: mm,
      greatGrandparents: [
        { label: 'Cụ ông Nội (Nội)', person: fff },
        { label: 'Cụ bà Nội (Nội)', person: ffm },
        { label: 'Cụ ông Ngoại của Cha', person: fmf },
        { label: 'Cụ bà Ngoại của Cha', person: fmm },
        { label: 'Cụ ông Nội của Mẹ', person: mff },
        { label: 'Cụ bà Nội của Mẹ', person: mfm },
        { label: 'Cụ ông Ngoại (Ngoại)', person: mmf },
        { label: 'Cụ bà Ngoại (Ngoại)', person: mmm },
      ],
    };
  }, [member, members]);

  const burialInfo = useMemo(
    () => splitBurialLocation(member.burialPlace),
    [member.burialPlace]
  );

  const currentYear = new Date().getFullYear();
  const currentAge =
    member.isLiving && member.birthYear ? Math.max(0, currentYear - member.birthYear) : undefined;
  const longevityInfo = useMemo(
    () => (currentAge !== undefined ? getLongevityTierInfo(currentAge) : null),
    [currentAge]
  );

  const zaloSummary = useMemo(
    () =>
      buildProfileZaloSummary(member, members, marriages, lineageMap, {
        referenceYear: currentYear,
        includePii: false,
      }),
    [member, members, marriages, lineageMap, currentYear]
  );

  const effectiveKinshipViewerId = useMemo(() => {
    if (manualKinshipViewerId && manualKinshipViewerId !== member.id) {
      return manualKinshipViewerId;
    }
    if (myMemberId && myMemberId !== member.id) {
      return myMemberId;
    }
    return '';
  }, [manualKinshipViewerId, myMemberId, member.id]);

  const effectiveKinshipViewer = useMemo(
    () => (effectiveKinshipViewerId ? getMemberById(members, effectiveKinshipViewerId) : undefined),
    [effectiveKinshipViewerId, members]
  );

  const activeInlineKinship = useMemo(() => {
    if (!effectiveKinshipViewer || effectiveKinshipViewer.id === member.id) return null;
    return analyzeKinshipV6(effectiveKinshipViewer.id, member.id, members, marriages);
  }, [effectiveKinshipViewer, member.id, members, marriages]);

  const sortedActiveMembers = useMemo(
    () =>
      members
        .filter((m) => !m.isDeleted && m.id !== member.id)
        .sort((a, b) => a.generation - b.generation || a.fullName.localeCompare(b.fullName, 'vi')),
    [members, member.id]
  );

  // Smart helper: symmetrically detects unique opposite-gender spouse when linking Father (auto-suggest Mother) or Mother (auto-suggest Father)
  const selectedParentSingleSpouse = useMemo(() => {
    if (!showLinkParentRole || !pickParentId) return null;
    if (showLinkParentRole === 'father' && mother) return null;
    if (showLinkParentRole === 'mother' && father) return null;
    const parentObj = members.find((m) => m.id === pickParentId && !m.isDeleted);
    if (!parentObj) return null;
    const targetGender: 'male' | 'female' = showLinkParentRole === 'father' ? 'female' : 'male';
    const matchingSpouses = getMemberMarriages(parentObj, members, marriages)
      .map((info) => info.spouse)
      .filter((sp) => !sp.isDeleted && sp.id !== member.id && sp.gender === targetGender);
    const unique = Array.from(new Map(matchingSpouses.map((s) => [s.id, s])).values());
    return unique.length === 1 ? unique[0] : null;
  }, [showLinkParentRole, father, mother, pickParentId, members, marriages, member.id]);

  // Smart helper: when attaching an existing Child to `member`, check if `member` has 1 unique opposite-gender spouse and child is missing that parent
  const memberSingleSpouseForChild = useMemo(() => {
    if (!showLinkChildBox || !pickChildId) return null;
    const chosenChild = members.find((m) => m.id === pickChildId && !m.isDeleted);
    if (!chosenChild) return null;
    const otherParentRole: 'father' | 'mother' = member.gender === 'female' ? 'father' : 'mother';
    if (otherParentRole === 'father' && chosenChild.fatherId) return null;
    if (otherParentRole === 'mother' && chosenChild.motherId) return null;
    const targetGender: 'male' | 'female' = otherParentRole === 'father' ? 'male' : 'female';
    const spouses = marriageInfos
      .map((info) => info.spouse)
      .filter((sp) => !sp.isDeleted && sp.id !== chosenChild.id && sp.gender === targetGender);
    const unique = Array.from(new Map(spouses.map((s) => [s.id, s])).values());
    return unique.length === 1 ? { spouse: unique[0], role: otherParentRole } : null;
  }, [showLinkChildBox, pickChildId, members, member.gender, marriageInfos]);

  const baseProfileRelationContext = useMemo(
    () => ({
      subjectId: member.id,
      subjectFullName: member.fullName,
      subjectSurnameOverride: member.surnameOverride,
      subjectGender: member.gender,
      subjectGeneration: member.generation,
      subjectBirthYear: member.birthYear,
      subjectBranch: member.branch,
      subjectFatherId: member.fatherId,
      subjectMotherId: member.motherId,
      subjectSpouseIds: marriageInfos.map((info) => info.spouse.id),
      subjectChildIds: children.map((c) => c.id),
    }),
    [member, marriageInfos, children]
  );

  const pickChildWarning = useMemo(
    () =>
      pickChildId
        ? inspectLinkCandidateWarning(pickChildId, members, marriages, {
            ...baseProfileRelationContext,
            role: 'child',
          })
        : {},
    [pickChildId, members, marriages, baseProfileRelationContext]
  );

  const pickSpouseWarning = useMemo(
    () =>
      pickSpouseId
        ? inspectLinkCandidateWarning(pickSpouseId, members, marriages, {
            ...baseProfileRelationContext,
            role: 'spouse',
          })
        : {},
    [pickSpouseId, members, marriages, baseProfileRelationContext]
  );

  const pickSiblingWarning = useMemo(
    () =>
      pickSiblingId
        ? inspectLinkCandidateWarning(pickSiblingId, members, marriages, {
            ...baseProfileRelationContext,
            role: 'sibling',
          })
        : {},
    [pickSiblingId, members, marriages, baseProfileRelationContext]
  );

  const pickSiblingSyncPreview = useMemo(() => {
    if (!pickSiblingId) return null;
    const sib = members.find((m) => m.id === pickSiblingId && !m.isDeleted);
    if (!sib) return null;
    const anchorHasParents = Boolean(member.fatherId || member.motherId);
    const sourceFatherId = anchorHasParents ? member.fatherId : sib.fatherId;
    const sourceMotherId = anchorHasParents ? member.motherId : sib.motherId;
    const fObj = sourceFatherId ? members.find((m) => m.id === sourceFatherId && !m.isDeleted) : null;
    const mObj = sourceMotherId ? members.find((m) => m.id === sourceMotherId && !m.isDeleted) : null;
    const receiverName = anchorHasParents ? sib.fullName : member.fullName;
    const parentsStr = [fObj ? `Cha: ${fObj.fullName}` : null, mObj ? `Mẹ: ${mObj.fullName}` : null]
      .filter(Boolean)
      .join(' · ');
    return parentsStr ? `Sẽ đồng bộ cho ${receiverName}: ${parentsStr}.` : null;
  }, [pickSiblingId, members, member]);

  // Member's personal albums (Albums belong to personal Kho ảnh!)
  const memberAlbums = useMemo(() => {
    const referencedAlbumIds = new Set(memberMedia.map((m) => m.albumId).filter(Boolean));
    return albums.filter((alb) => alb.memberId === member.id || referencedAlbumIds.has(alb.id));
  }, [albums, member.id, memberMedia]);

  const personalAlbumDedupPlan = useMemo(
    () => planAlbumDeduplication(memberAlbums, memberMedia),
    [memberAlbums, memberMedia]
  );

  const personalMediaDedupPlan = useMemo(
    () => planMediaDeduplication(memberMedia, members, memberAlbums, storageConfig?.r2PublicBaseUrl),
    [memberMedia, members, memberAlbums, storageConfig?.r2PublicBaseUrl]
  );

  const personalAvatarIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const item of memberMedia) {
      if (isAvatarMediaItem(item, members, albums, storageConfig?.r2PublicBaseUrl)) {
        set.add(item.id);
      }
    }
    return set;
  }, [memberMedia, members, albums, storageConfig?.r2PublicBaseUrl]);

  const nonAvatarMemberMediaCount = useMemo(
    () => memberMedia.filter((item) => !personalAvatarIdSet.has(item.id)).length,
    [memberMedia, personalAvatarIdSet]
  );

  const filteredMemberMedia = useMemo(() => {
    const q = normalizeVietnamese(mediaSearch.trim());
    const albumTitleById = new Map(memberAlbums.map((a) => [a.id, a.title]));
    const filtered = memberMedia.filter((item) => {
      if (selectedAlbumId !== 'all' && item.albumId !== selectedAlbumId) return false;
      const isAv = personalAvatarIdSet.has(item.id);
      if (mediaFilterType === 'avatar') {
        if (!isAv) return false;
      } else if (selectedAlbumId === 'all' && !q && isAv) {
        return false;
      }
      const vid = isVideoMedia(item);
      const doc = isDocumentMedia(item);
      if (mediaFilterType === 'image' && (vid || doc)) return false;
      if (mediaFilterType === 'video' && !vid) return false;
      if (mediaFilterType === 'document' && !doc) return false;
      if (q) {
        const hay = normalizeVietnamese(
          `${item.title} ${item.caption ?? ''} ${item.yearTaken ?? ''} ${albumTitleById.get(item.albumId ?? '') ?? ''}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortMediaItems(filtered, mediaSortMode);
  }, [
    memberMedia,
    memberAlbums,
    selectedAlbumId,
    mediaFilterType,
    mediaSearch,
    mediaSortMode,
    personalAvatarIdSet,
  ]);

  const visibleMemberMedia = useMemo(
    () => filteredMemberMedia.slice(0, mediaVisibleLimit),
    [filteredMemberMedia, mediaVisibleLimit]
  );

  useEffect(() => {
    setMediaVisibleLimit(24);
  }, [selectedAlbumId, mediaFilterType, mediaSearch, mediaSortMode]);

  const hasDinhXuanClan = useMemo(
    () => hasIdentifiedDinhXuanClan(lineageMap),
    [lineageMap]
  );

  const kinshipMap = useMemo(
    () => classifyAllMembersKinship(members, marriages, lineageMap),
    [members, marriages, lineageMap]
  );

  const memberKinship = kinshipMap[member.id];

  const displayBranch = useMemo(() => {
    const kBranch = memberKinship?.safeBranchLabel?.trim();
    if (kBranch) return kBranch;
    return getDisplayBranchLabel(member, lineage, hasDinhXuanClan);
  }, [memberKinship, member, lineage, hasDinhXuanClan]);

  const effectiveSafeDoiLabel = memberKinship?.safeDoiLabel || doiLabel;

  const originStatusLabel = useMemo(() => {
    if (memberKinship) {
      if (memberKinship.role === 'blood') {
        return memberKinship.isMarriedOutDaughter
          ? 'Nội tộc (Huyết thống Đinh Xuân · Xuất giá)'
          : 'Nội tộc (Huyết thống Đinh Xuân)';
      }
      return memberKinship.relationNote || memberKinship.badgeLabel;
    }
    if (!lineage) return null;
    if (lineage.isBloodDinhXuan) return 'Nội tộc (Huyết thống Đinh Xuân)';
    if (lineage.isInLawDinhXuan) return lineage.inLawLabel || 'Dâu / Rể dòng họ Đinh Xuân';
    if (lineage.isFormerInLawDinhXuan) return lineage.inLawLabel || 'Cựu Dâu / Cựu Rể';
    if (lineage.isMaternalDinhXuan)
      return `Ngoại tộc (Hậu duệ Đời ${lineage.maternalDoi ?? member.generation} Ngoại)`;
    return 'Hồ sơ liên kết ngoài họ';
  }, [memberKinship, lineage, member.generation]);

  const ageOrSpan = member.birthYear
    ? member.isLiving
      ? `Sinh năm ${member.birthYear} (${Math.max(0, currentYear - member.birthYear)} tuổi)`
      : `${member.birthYear} – ${member.deathYear ?? '?'}${
          member.deathYear
            ? ` (Hưởng ${member.deathYear - member.birthYear >= 60 ? 'thọ' : 'dương'} ${
                member.deathYear - member.birthYear
              } tuổi)`
            : ''
        }`
    : member.isLiving
      ? 'Đang sống'
      : 'Tiên tổ đã khuất';

  const personalTimeline = useMemo(() => {
    const items: Array<{ year: number; label: string; title: string; detail?: string }> = [];
    if (member.birthYear) {
      items.push({
        year: member.birthYear,
        label: 'Khởi sinh',
        title: `Sinh năm ${member.birthYear}`,
        detail: [member.birthDate, member.birthPlace || member.hometown].filter(Boolean).join(' · '),
      });
    }
    for (const { marriage, spouse } of marriageInfos) {
      if (marriage.marriageYear) {
        items.push({
          year: marriage.marriageYear,
          label: 'Thành hôn',
          title: `Kết hôn cùng ${spouse.fullName}`,
          detail: marriage.note || formatMarriageStatusLabel(marriage.status),
        });
      }
    }
    for (const ch of children) {
      if (ch.birthYear) {
        items.push({
          year: ch.birthYear,
          label: 'Sinh hạ',
          title: `Đón ${ch.gender === 'male' ? 'con trai' : 'con gái'} ${ch.fullName}`,
          detail: ch.birthOrder ? `Con thứ ${ch.birthOrder}` : undefined,
        });
      }
    }
    for (const m of memberMedia) {
      if (m.yearTaken) {
        items.push({
          year: m.yearTaken,
          label: 'Kỷ niệm',
          title: m.title,
          detail: m.caption,
        });
      }
    }
    if (!member.isLiving && member.deathYear) {
      items.push({
        year: member.deathYear,
        label: 'Tưởng niệm',
        title: `Tạ thế năm ${member.deathYear}`,
        detail: [
          member.lunarMemorialDate ? `Ngày giỗ Âm lịch: ${member.lunarMemorialDate}` : null,
          burialInfo.placeName || null,
        ]
          .filter(Boolean)
          .join(' · '),
      });
    }
    return items.sort((a, b) => a.year - b.year);
  }, [member, marriageInfos, children, memberMedia, burialInfo.placeName]);

  const handleCopyZalo = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(zaloSummary);
        setZaloCopied(true);
        window.setTimeout(() => setZaloCopied(false), 2600);
        return;
      }
    } catch {
      // Fallback
    }
    setShowZaloPreview(true);
  };

  const handleSubmitSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateEditRequestNote(suggestNote);
    if (!check.valid) {
      setSuggestError(check.errors.note ?? 'Nội dung chưa hợp lệ.');
      return;
    }
    setSubmitting(true);
    setSuggestError(null);
    try {
      await onSubmitSuggestion(member, suggestNote.trim());
      setSuggestNote('');
      setSuggestDone(true);
      setShowSuggestBox(false);
    } catch {
      setSuggestError('Không thể gửi đề xuất lúc này. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePhotoSelectedFromPicker = async (url: string, alsoAddToGallery?: boolean) => {
    if (photoPickerState.mode === 'modalDraft') {
      if (photoPickerState.target === 'avatar') setDraftPhotoUrl(url);
      else setDraftCoverUrl(url);
      return;
    }

    if (onQuickChangePhoto) {
      await onQuickChangePhoto(member.id, photoPickerState.target, url, alsoAddToGallery);
    } else if (onSelfUpdateProfile) {
      const nextMember: Member = {
        ...member,
        ...(photoPickerState.target === 'avatar' ? { photoUrl: url } : { familyCoverUrl: url }),
      };
      await onSelfUpdateProfile(nextMember);
    }
    if (photoPickerState.target === 'avatar') setDraftPhotoUrl(url);
    else setDraftCoverUrl(url);
  };

  const branchSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const m of members) {
      const b = (m.branch ?? '').trim();
      if (b) set.add(b);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [members]);

  const burialPlaceSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const m of members) {
      const bp = (m.burialPlace ?? '').trim();
      if (bp) set.add(bp);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [members]);

  const editLiveInference = useMemo(
    () =>
      computeRelativeAutoInference({
        fatherId: draftFatherId || undefined,
        motherId: draftMotherId || undefined,
        existingSpouseIds: member.spouseIds,
        linkedChildIds: children.map((c) => c.id),
        birthYear: parseFlexibleDateInput(draftBirthInput).year,
        editingMemberId: member.id,
        members,
        marriages,
        lineageMap,
      }),
    [
      draftFatherId,
      draftMotherId,
      member.spouseIds,
      member.id,
      children,
      draftBirthInput,
      members,
      marriages,
      lineageMap,
    ]
  );

  const applyInferenceForParents = (nextFatherId: string, nextMotherId: string) => {
    const nextInf = computeRelativeAutoInference({
      fatherId: nextFatherId || undefined,
      motherId: nextMotherId || undefined,
      existingSpouseIds: member.spouseIds,
      linkedChildIds: children.map((c) => c.id),
      birthYear: parseFlexibleDateInput(draftBirthInput).year,
      editingMemberId: member.id,
      members,
      marriages,
      lineageMap,
    });
    if (!manualGenOverride && nextInf.suggestedGeneration) {
      setDraftGeneration(String(nextInf.suggestedGeneration));
    }
    if (!manualBranchTouched && nextInf.suggestedBranch) {
      setDraftBranch(nextInf.suggestedBranch);
    }
  };

  const handleDraftFatherChange = (nextFatherId: string) => {
    setDraftFatherId(nextFatherId);
    setModalFieldErrors((prev) => {
      if (!prev.fatherId) return prev;
      const copy = { ...prev };
      delete copy.fatherId;
      return copy;
    });
    applyInferenceForParents(nextFatherId, draftMotherId);
  };

  const handleDraftMotherChange = (nextMotherId: string) => {
    setDraftMotherId(nextMotherId);
    setModalFieldErrors((prev) => {
      if (!prev.motherId) return prev;
      const copy = { ...prev };
      delete copy.motherId;
      return copy;
    });
    applyInferenceForParents(draftFatherId, nextMotherId);
  };

  const handleRestoreAutoLineage = () => {
    setManualGenOverride(false);
    setManualBranchTouched(false);
    if (editLiveInference.suggestedGeneration) {
      setDraftGeneration(String(editLiveInference.suggestedGeneration));
    }
    if (editLiveInference.suggestedBranch) {
      setDraftBranch(editLiveInference.suggestedBranch);
    }
  };

  const handleDraftBirthInputChange = (val: string) => {
    setDraftBirthInput(val);
    const parsed = parseFlexibleDateInput(val);
    if (parsed.isFullDate) {
      const lunar = autoConvertSolarToLunarText(val);
      if (lunar) {
        setDraftBirthLunarInput(lunar.lunarFull);
        setDraftBirthLunarLeap(lunar.isLeap);
        setDraftBirthLunarHint(
          `Tự đổi Âm lịch: ${lunar.lunarFull}`
        );
        return;
      }
    }
    setDraftBirthLunarHint(null);
  };

  const handleDraftBirthLunarChange = (val: string, leapOverride?: boolean) => {
    const useLeap = leapOverride ?? draftBirthLunarLeap;
    setDraftBirthLunarInput(val);
    const parsed = parseFlexibleLunarInput(val, useLeap);
    if (parsed.isLeap && leapOverride === undefined) {
      setDraftBirthLunarLeap(true);
    }
    const existingSolarYear = parseFlexibleDateInput(draftBirthInput).year;
    const fallbackYear = parsed.year ?? existingSolarYear;
    if (parsed.day && parsed.month && fallbackYear) {
      const solar = autoConvertLunarToSolar(val, {
        isLeap: parsed.isLeap || useLeap,
        fallbackYear,
      });
      if (solar) {
        setDraftBirthInput(solar.solarDate);
        setDraftBirthLunarHint(`Tự đổi Dương lịch: ${solar.solarDate}`);
        return;
      }
    }
    setDraftBirthLunarHint(null);
  };

  const handleDraftDeathInputChange = (val: string) => {
    setDraftDeathInput(val);
    const conv = autoConvertSolarDeathToLunar(val);
    if (conv) {
      setDraftLunarMemorial(conv.lunarMemorialDate);
      setDraftIsLunarLeapDeath(conv.isLunarLeapDeath);
      setDraftAutoLunarHint(
        `Tự đổi Âm lịch: ${conv.lunarMemorialDate}${
          conv.isLunarLeapDeath ? ' (tháng nhuận)' : ''
        }`
      );
    } else {
      setDraftAutoLunarHint(null);
    }
  };

  const handleDraftDeathLunarChange = (val: string, leapOverride?: boolean) => {
    const useLeap = leapOverride ?? draftIsLunarLeapDeath;
    setDraftLunarMemorial(val);
    const parsed = parseFlexibleLunarInput(val, useLeap);
    if (parsed.isLeap && leapOverride === undefined) {
      setDraftIsLunarLeapDeath(true);
    }
    const existingDeathYear = parseFlexibleDateInput(draftDeathInput).year;
    const fallbackYear = parsed.year ?? existingDeathYear;
    if (parsed.day && parsed.month && fallbackYear) {
      const solar = autoConvertLunarToSolar(val, {
        isLeap: parsed.isLeap || useLeap,
        fallbackYear,
      });
      if (solar) {
        setDraftDeathInput(solar.solarDate);
        setDraftAutoLunarHint(`Tự đổi Dương lịch: ${solar.solarDate}`);
        return;
      }
    }
    setDraftAutoLunarHint(null);
  };

  const handleReloadLatestForConflict = async () => {
    if (!onReloadLatestData) {
      hydrateEditModal(member, privatePii);
      return;
    }
    setReloadingLatest(true);
    setModalNotice(null);
    pendingHydrateVersionRef.current = versionConflict?.actualVersion ?? (member.version ?? 1) + 1;
    try {
      await onReloadLatestData();
      if (allowPiiPanel && onLoadPrivatePii) {
        await onLoadPrivatePii(member.id);
      }
      // If member prop is already updated or didn't bump further, clear conflict and re-hydrate
      window.setTimeout(() => {
        if (pendingHydrateVersionRef.current !== null) {
          pendingHydrateVersionRef.current = null;
          hydrateEditModal(member, privatePii);
        }
      }, 250);
    } catch (err) {
      pendingHydrateVersionRef.current = null;
      setModalNotice(
        err instanceof Error
          ? err.message
          : 'Không thể tải dữ liệu mới nhất từ máy chủ. Vui lòng thử lại.'
      );
    } finally {
      setReloadingLatest(false);
    }
  };

  const submitProfileModal = async (options?: { forceOverwrite?: boolean }) => {
    if (!onSelfUpdateProfile) return;

    const fieldErrors: Record<string, string> = {};
    const cleanFullName = draftFullName.trim();
    if (cleanFullName.length < 2) {
      fieldErrors.fullName = 'Họ và tên phải có ít nhất 2 ký tự.';
    }

    const parsedGen = Number(draftGeneration);
    if (!Number.isInteger(parsedGen) || parsedGen < 1 || parsedGen > 30) {
      fieldErrors.generation = 'Đời thứ phải là số nguyên từ 1 đến 30.';
    }

    const cleanBranch = draftBranch.trim();
    if (!cleanBranch) {
      fieldErrors.branch = 'Vui lòng nhập Chi nhánh (VD: Đinh Xuân, Chi 2, hoặc Hệ bên ngoại).';
    }

    let parsedBirthOrder: number | undefined;
    if (draftBirthOrder.trim()) {
      const bo = Number(draftBirthOrder);
      if (!Number.isInteger(bo) || bo < 1 || bo > 50) {
        fieldErrors.birthOrder = 'Con thứ mấy phải là số nguyên từ 1 đến 50.';
      } else {
        parsedBirthOrder = bo;
      }
    }

    const birthErr = validateFlexibleDateText(draftBirthInput, 'Ngày / Năm sinh (Dương lịch)', {
      disallowFutureYear: true,
      referenceYear: currentYear,
    });
    if (birthErr) fieldErrors.birthDate = birthErr;

    const birthLunarErr = validateLunarDateText(draftBirthLunarInput, 'Ngày sinh (Âm lịch)', {
      allowYearOnly: true,
      disallowFutureYear: true,
      referenceYear: currentYear,
    });
    if (birthLunarErr) fieldErrors.birthLunar = birthLunarErr;

    const packedBirth = packBirthDateSolarAndLunar(
      draftBirthInput,
      draftBirthLunarInput,
      draftBirthLunarLeap
    );
    const parsedDeath = !draftIsLiving ? parseFlexibleDateInput(draftDeathInput) : null;
    const parsedDeathLunar = parseFlexibleLunarInput(
      !draftIsLiving ? draftLunarMemorial : '',
      !draftIsLiving ? draftIsLunarLeapDeath : false
    );
    const normalizedLunarMemorial = !draftIsLiving
      ? parsedDeathLunar.day && parsedDeathLunar.month
        ? `${String(parsedDeathLunar.day).padStart(2, '0')}/${String(parsedDeathLunar.month).padStart(2, '0')} ÂL`
        : draftLunarMemorial.trim()
      : '';
    const resolvedDeathYear = !draftIsLiving
      ? parsedDeath?.year ?? parsedDeathLunar.year
      : undefined;

    if (!draftIsLiving) {
      const deathErr = validateFlexibleDateText(draftDeathInput, 'Ngày / Năm mất (Dương lịch)', {
        disallowFutureYear: true,
        referenceYear: currentYear,
      });
      if (deathErr) fieldErrors.deathDate = deathErr;

      const lunarErr = validateLunarMemorialDateText(draftLunarMemorial);
      if (lunarErr) fieldErrors.lunarMemorialDate = lunarErr;

      if (
        packedBirth.birthYear !== undefined &&
        resolvedDeathYear !== undefined &&
        resolvedDeathYear < packedBirth.birthYear
      ) {
        fieldErrors.deathDate = 'Năm mất không thể nhỏ hơn năm sinh.';
      }
    }

    const packedOtherName = packOtherNameAndCourtesy(draftOtherName, draftCourtesyName);
    const packedOccupation = packAcademicAndOccupation(draftAcademicTitle, draftOccupation);
    const effectiveZalo = draftZaloSameAsPhone ? draftPhone : draftZalo;
    const effectiveNotesForPack = isManagerOrAdmin
      ? draftInternalNotes
      : unpackZaloAndNotes(privatePii?.internalNotes).notes;
    const packedInternalNotes = packZaloAndNotes(effectiveZalo, effectiveNotesForPack);

    const nextGenerationOverride = isManagerOrAdmin
      ? manualGenOverride
        ? parsedGen
        : undefined
      : member.generationOverride;

    const updatedMember: Member = {
      ...member,
      fullName: cleanFullName,
      otherName: packedOtherName || undefined,
      gender: draftGender,
      generation: Number.isInteger(parsedGen) ? Math.min(30, Math.max(1, parsedGen)) : member.generation,
      generationOverride: nextGenerationOverride,
      surnameOverride: isManagerOrAdmin
        ? draftSurnameOverride.trim() || undefined
        : member.surnameOverride,
      branch: cleanBranch,
      fatherId: canEditDirectly ? draftFatherId || undefined : member.fatherId,
      motherId: canEditDirectly ? draftMotherId || undefined : member.motherId,
      fatherRelation:
        canEditDirectly && draftFatherId
          ? draftFatherRelation
          : canEditDirectly
            ? undefined
            : member.fatherRelation,
      motherRelation:
        canEditDirectly && draftMotherId
          ? draftMotherRelation
          : canEditDirectly
            ? undefined
            : member.motherRelation,
      birthOrder: parsedBirthOrder,
      birthDate: packedBirth.birthDate || undefined,
      birthYear: packedBirth.birthYear,
      isLiving: draftIsLiving,
      deathDateSolar: !draftIsLiving ? parsedDeath?.normalizedDate || undefined : undefined,
      deathYear: !draftIsLiving ? resolvedDeathYear : undefined,
      lunarMemorialDate: !draftIsLiving ? normalizedLunarMemorial || undefined : undefined,
      isLunarLeapDeath: !draftIsLiving ? draftIsLunarLeapDeath || parsedDeathLunar.isLeap : false,
      isClanMemorial: !draftIsLiving ? draftIsClanMemorial : false,
      burialPlace: !draftIsLiving ? draftBurialPlace.trim() || undefined : undefined,
      birthPlace: draftBirthPlace.trim() || undefined,
      hometown: draftHometown.trim() || undefined,
      province: draftProvince.trim() || undefined,
      occupation: packedOccupation || undefined,
      careerHistory: draftCareer.trim() || undefined,
      biography: draftBio.trim() || undefined,
      photoUrl: draftPhotoUrl.trim() || undefined,
      familyCoverUrl: draftCoverUrl.trim() || undefined,
      visibility: isManagerOrAdmin ? draftVisibility : member.visibility,
    };

    const graphCheck = validateMemberGraphIntegrity(updatedMember, members, {
      isEdit: true,
      spouseIds: updatedMember.spouseIds,
    });
    for (const [k, v] of Object.entries(graphCheck.errors)) {
      if (!fieldErrors[k]) fieldErrors[k] = v;
    }

    const updatedPii: MemberPrivatePii = {
      memberId: member.id,
      phone: draftPhone.trim() || undefined,
      email: draftEmail.trim() || undefined,
      cccd: draftCccd.trim() || undefined,
      detailedAddress: draftAddress.trim() || undefined,
      internalNotes: packedInternalNotes || undefined,
    };

    if (allowPiiPanel) {
      const piiCheck = validatePrivatePiiInput(updatedPii);
      for (const [k, v] of Object.entries(piiCheck.errors)) {
        if (!fieldErrors[k]) fieldErrors[k] = v;
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      setModalFieldErrors(fieldErrors);
      const firstErr = Object.values(fieldErrors)[0];
      setModalNotice(firstErr);
      if (fieldErrors.careerHistory || fieldErrors.biography) {
        setEditOpenExtended(true);
      }
      if (
        fieldErrors.phone ||
        fieldErrors.email ||
        fieldErrors.cccd ||
        fieldErrors.detailedAddress ||
        fieldErrors.internalNotes
      ) {
        setEditOpenPii(true);
      }
      if (fieldErrors.generation || fieldErrors.branch) {
        setManualGenOverride(true);
      }
      editFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setModalSaving(true);
    setModalNotice(null);
    setModalFieldErrors({});
    setVersionConflict(null);
    try {
      await onSelfUpdateProfile(updatedMember, allowPiiPanel ? updatedPii : undefined, {
        forceOverwrite: options?.forceOverwrite,
        suppressConflictToast: true,
      });
      setShowEditModal(false);
      setConfirmDiscardModal(false);
    } catch (err) {
      if (err instanceof VersionConflictError) {
        setVersionConflict({
          expectedVersion: err.expectedVersion,
          actualVersion: err.actualVersion,
          message: err.message,
        });
        editFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setModalNotice(
          err instanceof Error
            ? err.message
            : 'Không thể lưu hồ sơ lúc này. Kiểm tra kết nối và quyền tài khoản.'
        );
        editFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } finally {
      setModalSaving(false);
    }
  };

  const handleSaveProfileModal = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitProfileModal({ forceOverwrite: false });
  };

  const handleConfirmSoftDelete = async () => {
    if (!onDeleteMember || !canEditDirectly) return;
    setDeleting(true);
    try {
      await onDeleteMember(member.id);
      setShowEditModal(false);
    } finally {
      setDeleting(false);
      setConfirmSoftDelete(false);
    }
  };

  const formatAlbumLabel = (alb: Album): string => {
    if (alb.memberId && alb.memberId !== member.id) {
      const owner = getMemberById(members, alb.memberId);
      if (owner) return `${alb.title} (${owner.fullName})`;
    }
    return alb.title;
  };

  const canManageAlbum = (alb: Album): boolean => {
    if (!canSelfManage) return false;
    if (isManagerOrAdmin) return true;
    return !alb.memberId || alb.memberId === member.id;
  };

  const openCreateAlbumForm = () => {
    setEditingAlbumId(null);
    setNewAlbumTitle('');
    setNewAlbumDesc('');
    setNewAlbumVis('members');
    setAlbumFormError(null);
    setShowCreateAlbum(true);
  };

  const openEditAlbumForm = (alb: Album) => {
    setEditingAlbumId(alb.id);
    setNewAlbumTitle(alb.title);
    setNewAlbumDesc(alb.description ?? '');
    setNewAlbumVis(alb.visibility ?? 'members');
    setAlbumFormError(null);
    setShowCreateAlbum(true);
  };

  const handleSavePersonalAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveAlbum) return;
    const cleanTitle = newAlbumTitle.trim();
    if (!cleanTitle) {
      setAlbumFormError('Vui lòng nhập tên Album.');
      return;
    }

    const existingTarget = editingAlbumId
      ? albums.find((a) => a.id === editingAlbumId)
      : undefined;
    const targetOwnerId = existingTarget?.memberId ?? member.id;
    const normTitle = normalizeVietnamese(cleanTitle);
    const duplicate = albums.find(
      (a) =>
        a.id !== editingAlbumId &&
        (a.memberId ?? '') === (targetOwnerId ?? '') &&
        normalizeVietnamese(a.title) === normTitle
    );
    if (duplicate) {
      setAlbumFormError(
        `Album "${duplicate.title}" đã tồn tại trong hồ sơ này. Vui lòng chọn tên khác hoặc sửa Album có sẵn.`
      );
      return;
    }

    setAlbumFormError(null);
    setAlbumSaving(true);
    try {
      const nextAlbum: Album = existingTarget
        ? {
            ...existingTarget,
            title: cleanTitle,
            description: newAlbumDesc.trim() || undefined,
            visibility: newAlbumVis,
          }
        : {
            id: sanitizeId(`ALB_${member.id}_${Date.now().toString(36)}`),
            memberId: member.id,
            title: cleanTitle,
            description: newAlbumDesc.trim() || undefined,
            visibility: newAlbumVis,
          };
      await onSaveAlbum(nextAlbum);
      setSelectedAlbumId(nextAlbum.id);
      setEditingAlbumId(null);
      setNewAlbumTitle('');
      setNewAlbumDesc('');
      setShowCreateAlbum(false);
      setMediaFeedback(
        existingTarget
          ? `Đã cập nhật Album "${nextAlbum.title}".`
          : `Đã tạo Album cá nhân "${nextAlbum.title}".`
      );
    } catch (err) {
      setAlbumFormError(
        err instanceof Error ? err.message : 'Không thể lưu Album lúc này. Vui lòng thử lại.'
      );
    } finally {
      setAlbumSaving(false);
    }
  };

  const handleConfirmDeleteAlbum = async (alb: Album) => {
    if (!onDeleteAlbum) return;
    setDeletingAlbumBusy(true);
    try {
      const photoCount = memberMedia.filter((m) => m.albumId === alb.id).length;
      await onDeleteAlbum(alb.id);
      if (selectedAlbumId === alb.id) setSelectedAlbumId('all');
      if (editingAlbumId === alb.id) {
        setEditingAlbumId(null);
        setShowCreateAlbum(false);
      }
      setConfirmDeleteAlbumId(null);
      setMediaFeedback(
        photoCount > 0
          ? `Đã xóa Album "${alb.title}". Toàn bộ ${photoCount} tư liệu bên trong vẫn được giữ nguyên trong Kho ảnh.`
          : `Đã xóa Album "${alb.title}".`
      );
    } catch (err) {
      setMediaFeedback(
        err instanceof Error ? err.message : 'Không thể xóa Album lúc này. Kiểm tra quyền tài khoản.'
      );
    } finally {
      setDeletingAlbumBusy(false);
    }
  };

  const getSiblingRelationLabel = (sb: Member): string => {
    const sameFather = Boolean(member.fatherId && sb.fatherId === member.fatherId);
    const sameMother = Boolean(member.motherId && sb.motherId === member.motherId);
    if (sameFather && sameMother) return 'Anh chị em ruột';
    if (sameFather && !sameMother && member.motherId && sb.motherId) return 'Cùng cha khác mẹ';
    if (sameMother && !sameFather && member.fatherId && sb.fatherId) return 'Cùng mẹ khác cha';
    return 'Anh chị em';
  };

  const displayTags = useMemo<
    Array<{ id: string; name: string; color: string; viaSpouse?: boolean }>
  >(() => {
    if (lineage) {
      const list: Array<{ id: string; name: string; color: string; viaSpouse?: boolean }> = [];
      if (lineage.dongHoId && lineage.dongHoName) {
        list.push({
          id: lineage.dongHoId,
          name: lineage.dongHoName,
          color: lineage.dongHoColor || '#065f46',
        });
      }
      for (const ct of lineage.customTags) {
        if (!list.some((x) => x.id === ct.id)) {
          list.push({ id: ct.id, name: ct.name, color: ct.color, viaSpouse: ct.viaSpouse });
        }
      }
      if (list.length > 0) return list;
    }
    return memberTags.map((t) => ({
      id: t.id,
      name: t.name,
      color: t.color || '#065f46',
      viaSpouse: false,
    }));
  }, [lineage, memberTags]);

  const coverImage =
    member.familyCoverUrl &&
    (member.familyCoverUrl.startsWith('https://') ||
      member.familyCoverUrl.startsWith('/') ||
      isSafeDataImageUrl(member.familyCoverUrl))
      ? member.familyCoverUrl
      : '/images/hero_ancestral_hall_1797943271920.jpg';

  const hasAnyPiiData = Boolean(
    privatePii?.phone ||
      privatePii?.email ||
      privatePii?.cccd ||
      privatePii?.detailedAddress ||
      privatePii?.internalNotes
  );

  const renderOriginNode = (
    person: Member | undefined,
    roleLabel: string,
    accent: 'emerald' | 'amber' | 'stone' = 'stone'
  ) => {
    const borderClass =
      accent === 'emerald'
        ? 'border-emerald-900 bg-emerald-50/50'
        : accent === 'amber'
          ? 'border-amber-900/35 bg-amber-50/40'
          : 'border-[#E6E1D6] bg-white';
    if (!person) {
      return (
        <div className="rounded-xl border border-dashed border-[#DFD8CA] bg-[#FAF8F4] px-3 py-2.5 text-center">
          <p className="text-[10px] uppercase tracking-wider text-stone-400 font-semibold">
            {roleLabel}
          </p>
          <p className="text-xs text-stone-400 italic mt-0.5">Chưa ghi nhận</p>
        </div>
      );
    }
    const pDoi = lineageMap[person.id]?.doiLabel ?? `Đời ${person.generation}`;
    return (
      <button
        type="button"
        onClick={() => onSelectProfile(person.id)}
        className={`w-full text-left rounded-xl border ${borderClass} p-2.5 hover:border-emerald-900 hover:shadow-xs transition-all flex items-center gap-2.5 cursor-pointer`}
      >
        <MemberAvatar member={person} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] uppercase tracking-wider text-stone-500 font-semibold truncate">
            {roleLabel} · {pDoi}
          </p>
          <p className="text-xs sm:text-sm font-semibold text-stone-900 truncate">
            {person.fullName}
          </p>
          {person.birthYear && (
            <p className="text-[11px] text-stone-500 tabular-nums">
              {person.isLiving
                ? `Sinh ${person.birthYear}`
                : `${person.birthYear} – ${person.deathYear ?? '?'}`}
            </p>
          )}
        </div>
      </button>
    );
  };

  const getChainBadgeToneClass = (tone: AncestorBadgeTone): string => {
    switch (tone) {
      case 'root':
        return 'bg-amber-100 text-amber-950 border-amber-300/80 font-semibold';
      case 'me':
        return 'bg-emerald-900 text-white border-emerald-900 font-semibold';
      case 'current':
        return 'bg-emerald-950/[0.08] text-emerald-950 border-emerald-900/25 font-semibold';
      case 'near':
        return 'bg-[#F5F2EB] text-stone-800 border-[#DFD8CA] font-medium';
      case 'mid':
        return 'bg-amber-50/70 text-amber-950 border-amber-200/80 font-medium';
      case 'account':
        return 'bg-sky-50 text-sky-900 border-sky-200/80 font-medium';
      case 'far':
        return 'bg-stone-50 text-stone-600 border-stone-200 font-medium';
      default:
        return 'bg-stone-50 text-stone-400 border-stone-200 font-normal';
    }
  };

  const getChainDotClass = (tone: AncestorBadgeTone, isCurrent: boolean): string => {
    if (tone === 'root') return 'bg-amber-600 ring-amber-100';
    if (tone === 'me' || isCurrent) return 'bg-emerald-900 ring-emerald-100';
    if (tone === 'near') return 'bg-emerald-700/75 ring-white';
    if (tone === 'mid') return 'bg-amber-500/80 ring-white';
    if (tone === 'account') return 'bg-sky-600/80 ring-white';
    return 'bg-stone-400 ring-white';
  };

  const renderAncestorChainColumn = (opts: {
    side: 'noi' | 'ngoai';
    title: string;
    subtitle: string;
    nodes: AncestorChainNode[];
    brokenNote: string;
    expanded: boolean;
    onToggleExpand: () => void;
    emptyText: string;
  }) => {
    const { side, title, subtitle, nodes, brokenNote, expanded, onToggleExpand, emptyText } = opts;
    const shouldCollapse = nodes.length > 6 && !expanded;
    const headNodes = shouldCollapse ? nodes.slice(0, 2) : nodes;
    const hiddenCount = shouldCollapse ? nodes.length - 5 : 0;
    const tailNodes = shouldCollapse ? nodes.slice(nodes.length - 3) : [];

    const renderChainRow = (node: AncestorChainNode) => {
      const m = node.member;
      const isTarget = node.isCurrent;
      const badgeTone = node.ancestorBadge.tone;
      return (
        <li key={`${side}-${m.id}`} className="relative pl-6 py-1.5 group">
          <span
            aria-hidden="true"
            className={`absolute left-0 top-3.5 w-2.5 h-2.5 -translate-x-[5px] rounded-full ring-4 ${getChainDotClass(badgeTone, isTarget)}`}
          />
          <div className="flex items-start justify-between gap-2 rounded-lg px-2 sm:px-2.5 py-2 -ml-1 hover:bg-[#FAF8F4] transition-colors min-w-0">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-stone-500 tabular-nums leading-tight">
                <span className="font-medium text-stone-600">{node.doiText}</span>
                {node.years && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{node.years}</span>
                  </>
                )}
              </div>
              {isTarget ? (
                <p className="text-[13.5px] font-semibold text-emerald-950 truncate mt-0.5">
                  {m.fullName}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectProfile(m.id)}
                  className="text-left text-[13.5px] font-semibold text-stone-900 hover:text-emerald-900 hover:underline truncate max-w-full mt-0.5 cursor-pointer block"
                >
                  {m.fullName}
                </button>
              )}
            </div>
            <span
              title={node.ancestorBadge.title}
              className={`shrink-0 max-w-[46%] truncate px-2 py-0.5 rounded-md border text-[11px] leading-tight mt-0.5 ${getChainBadgeToneClass(badgeTone)}`}
            >
              {node.ancestorBadge.text}
            </span>
          </div>
        </li>
      );
    };

    return (
      <div className="rounded-xl border border-[#EAE4D9] bg-[#FDFCFA] p-3.5 sm:p-4 flex flex-col min-w-0 overflow-hidden">
        <div className="flex items-baseline justify-between gap-2 pb-2.5 mb-2 border-b border-[#EFECE4]">
          <div className="min-w-0">
            <h3 className="font-serif text-[15px] font-semibold text-stone-900 truncate">
              {title}
            </h3>
            <p className="text-[11.5px] text-stone-500 truncate mt-0.5">{subtitle}</p>
          </div>
          {nodes.length > 0 && (
            <span className="text-[11.5px] font-medium text-stone-500 tabular-nums shrink-0">
              {nodes.length} đời
            </span>
          )}
        </div>

        {nodes.length === 0 ? (
          <p className="text-[13px] text-stone-400 italic py-4 text-center">{emptyText}</p>
        ) : (
          <ol className="relative border-l border-[#DFD8CA] ml-2">
            {headNodes.map(renderChainRow)}

            {shouldCollapse && hiddenCount > 0 && (
              <li className="relative pl-6 py-1.5">
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 -translate-x-[3px] -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#CFC6B5]"
                />
                <button
                  type="button"
                  onClick={onToggleExpand}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 -ml-1 rounded-md text-[12px] font-medium text-emerald-900 bg-emerald-950/[0.05] hover:bg-emerald-950/[0.1] transition-colors cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Xem thêm {hiddenCount} đời trung gian</span>
                </button>
              </li>
            )}

            {tailNodes.map(renderChainRow)}
          </ol>
        )}

        {nodes.length > 6 && expanded && (
          <button
            type="button"
            onClick={onToggleExpand}
            className="mt-2 self-start inline-flex items-center gap-1 text-[12px] font-medium text-stone-600 hover:text-emerald-900 cursor-pointer"
          >
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Thu gọn đời trung gian</span>
          </button>
        )}

        {brokenNote && (
          <p className="mt-2 pt-2 border-t border-[#F0ECE4] text-[11.5px] text-amber-900/90">
            {brokenNote}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5 w-full min-w-0" data-testid="profile-wall-view">
      {/* Archival Print-Only Header */}
      <div className="print-only border-b-2 border-stone-900 pb-3 mb-4">
        <p className="text-[10pt] uppercase tracking-widest text-stone-600">
          ĐINH XUÂN TỘC PHẢ · BẢN TRÍCH LỤC LÝ LỊCH THÀNH VIÊN
        </p>
        <p className="font-serif text-2xl font-bold text-stone-950 mt-0.5">
          {member.fullName} ({doiLabel}
          {displayBranch ? ` · ${displayBranch}` : ''})
        </p>
        <p className="text-xs text-stone-600 mt-1">
          Mã hồ sơ: {member.id} · Ngày in: {new Date().toLocaleDateString('vi-VN')}
        </p>
      </div>

      {/* Top Back Link */}
      <div className="flex flex-wrap items-center justify-between gap-2 no-print">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-sm font-medium text-stone-600 hover:text-stone-900 transition-colors min-h-[38px] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Quay lại Danh bạ</span>
        </button>

        {isOwnVerifiedProfile && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-950/[0.06] border border-emerald-900/20 text-xs font-semibold text-emerald-950">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-800" aria-hidden="true" />
            <span>Hồ sơ chính chủ của bạn</span>
          </span>
        )}
      </div>

      {/* HERO HEADER: Compact Cover + Avatar + Name + Right-Aligned Icon Actions */}
      <section className="bg-white border border-[#E6E1D6] rounded-2xl overflow-hidden shadow-xs min-w-0">
        <div className="relative h-36 sm:h-48 w-full bg-emerald-950 overflow-hidden">
          <img
            src={coverImage}
            alt={`Ảnh bìa hồ sơ ${member.fullName}`}
            className="w-full h-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950/65 via-stone-950/15 to-transparent" />
          <div className="absolute top-2.5 left-3 right-3 sm:left-5 sm:right-5 flex flex-wrap items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-md bg-stone-950/60 backdrop-blur-xs text-[11px] font-medium text-white/95 tabular-nums max-w-full truncate">
              {member.id} · {effectiveSafeDoiLabel}
              {displayBranch ? ` · ${displayBranch}` : ''}
            </span>
            {memberKinship?.isMarriedOutDaughter && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-900/85 backdrop-blur-xs text-[11px] font-medium text-emerald-50 shrink-0">
                Nội tộc · Xuất giá
              </span>
            )}
            {memberKinship?.role === 'former_in_law' && (
              <span className="px-2 py-0.5 rounded-md bg-stone-800/85 backdrop-blur-xs text-[11px] font-medium text-stone-100 shrink-0">
                Đã ly hôn
              </span>
            )}
            {longevityInfo && memberKinship?.role !== 'former_in_law' && (
              <span
                data-testid="profile-longevity-badge"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/95 text-stone-950 text-[11px] font-semibold max-w-full"
              >
                <Award className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {longevityInfo.title} ({currentAge} tuổi)
                </span>
              </span>
            )}
          </div>

          {canSelfManage && (
            <button
              type="button"
              data-testid="profile-change-cover-btn"
              onClick={() =>
                setPhotoPickerState({ open: true, target: 'cover', mode: 'instant' })
              }
              title="Đổi ảnh bìa (tải từ máy hoặc chọn trong kho ảnh)"
              aria-label="Đổi ảnh bìa"
              className="no-print absolute bottom-2.5 right-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/92 hover:bg-white text-stone-900 text-[11.5px] font-medium shadow-xs cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
              <span className="hidden sm:inline">Đổi ảnh bìa</span>
            </button>
          )}
        </div>

        {/* Identity + Compact Right-Aligned Icon Bar Directly Under Cover + Scrollable Jump Nav */}
        <div className="px-4 sm:px-6 pb-3.5">
          {/* Desktop: Avatar anchored cleanly on cover bottom edge; Name + Icons level right beside it.
              Mobile: Avatar left + responsive wrapping Icons right directly under cover; untruncated Name below. */}
          <div className="flex flex-col sm:flex-row sm:items-end gap-2.5 sm:gap-4 pt-2 sm:pt-3 relative z-10 min-w-0">
            <div className="flex items-start justify-between gap-2 sm:block shrink-0 min-w-0">
              <div className="relative -mt-12 sm:-mt-14 w-20 h-20 sm:w-24 sm:h-24 shrink-0">
                <div className="w-full h-full rounded-full ring-4 ring-white bg-white shadow-sm overflow-hidden flex items-center justify-center">
                  <MemberAvatar member={member} size="fill" />
                </div>
                {canSelfManage && (
                  <button
                    type="button"
                    data-testid="profile-change-avatar-btn"
                    onClick={() =>
                      setPhotoPickerState({ open: true, target: 'avatar', mode: 'instant' })
                    }
                    title="Đổi ảnh đại diện"
                    aria-label="Đổi ảnh đại diện"
                    className="no-print absolute bottom-0 right-0 w-7 h-7 rounded-full bg-white border border-[#D8D1C4] text-emerald-900 hover:bg-emerald-900 hover:text-white shadow-xs flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Mobile-only right-aligned compact icon bar directly under cover beside avatar */}
              <div
                className="flex sm:hidden flex-wrap items-center justify-end gap-1 min-[380px]:gap-1.5 pt-0.5 min-w-0 no-print"
                aria-label="Thao tác nhanh"
              >
                <button
                  type="button"
                  onClick={() => onOpenTree(member.id)}
                  title="Xem trong Cây gia phả"
                  aria-label="Xem trong Cây gia phả"
                  className="w-8 h-8 min-[380px]:w-9 min-[380px]:h-9 rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <GitBranch className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowInlineKinship((prev) => !prev)}
                  title="Phân tích Xưng hô với bạn"
                  aria-label="Phân tích Xưng hô với bạn"
                  aria-expanded={showInlineKinship}
                  className={`w-8 h-8 min-[380px]:w-9 min-[380px]:h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    showInlineKinship
                      ? 'bg-emerald-950 border-emerald-950 text-amber-300'
                      : 'bg-[#FAF8F4] border-[#DCD6CA] text-stone-700 hover:bg-white hover:border-emerald-900/50'
                  }`}
                >
                  <Users className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={handleCopyZalo}
                  title={zaloCopied ? 'Đã sao chép Zalo' : 'Sao chép lý lịch gửi Zalo'}
                  aria-label="Sao chép lý lịch gửi Zalo"
                  className={`w-8 h-8 min-[380px]:w-9 min-[380px]:h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    zaloCopied
                      ? 'bg-emerald-50 border-emerald-800 text-emerald-900'
                      : 'bg-[#FAF8F4] border-[#DCD6CA] text-stone-700 hover:bg-white hover:border-emerald-900/50'
                  }`}
                >
                  {zaloCopied ? (
                    <Check className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  title="In trích lục Lý lịch A4"
                  aria-label="In trích lục Lý lịch A4"
                  className="w-8 h-8 min-[380px]:w-9 min-[380px]:h-9 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-stone-700 hover:bg-white hover:border-emerald-900/50 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <Printer className="w-4 h-4" aria-hidden="true" />
                </button>
                {canSelfManage && (
                  <button
                    type="button"
                    onClick={() => openEditProfileModal('core')}
                    title="Chỉnh sửa hồ sơ"
                    aria-label="Chỉnh sửa hồ sơ"
                    className="w-8 h-8 min-[380px]:w-9 min-[380px]:h-9 rounded-lg border border-emerald-900/30 bg-emerald-50 text-emerald-900 hover:bg-emerald-900 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Name + Core Metadata + Desktop Right-Aligned Icon Bar */}
            <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4 sm:pb-0.5">
              <div className="min-w-0 space-y-0.5">
                <h1 className="font-serif text-xl sm:text-2xl lg:text-[26px] font-semibold text-stone-950 leading-tight break-words sm:truncate">
                  {member.fullName}
                </h1>
                {member.otherName && (
                  <p className="text-[12.5px] text-amber-900 font-medium break-words sm:truncate">
                    Tên húy / Tự: {member.otherName}
                  </p>
                )}
                <p className="text-[12.5px] text-stone-600 tabular-nums leading-snug break-words">
                  {member.gender === 'male' ? 'Nam' : 'Nữ'} · {ageOrSpan}
                  {member.province ? ` · ${formatCleanLocationLabel(member.province)}` : ''}
                  {typeof viewCount === 'number' && viewCount > 0 ? ` · ${viewCount} lượt xem` : ''}
                </p>
              </div>

              {/* Desktop compact icon bar aligned horizontally with profile name directly under cover */}
              <div
                data-testid="profile-action-icons"
                className="hidden sm:flex items-center gap-1.5 shrink-0 no-print"
              >
                <button
                  type="button"
                  onClick={() => onOpenTree(member.id)}
                  title="Xem trong Cây gia phả"
                  aria-label="Xem trong Cây gia phả"
                  data-testid="profile-icon-tree"
                  className="w-9 h-9 rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 flex items-center justify-center shadow-2xs transition-colors cursor-pointer"
                >
                  <GitBranch className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowInlineKinship((prev) => !prev)}
                  title="Phân tích Xưng hô với bạn (tự động)"
                  aria-label="Phân tích Xưng hô với bạn"
                  aria-expanded={showInlineKinship}
                  data-testid="profile-icon-kinship"
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                    showInlineKinship
                      ? 'bg-emerald-950 border-emerald-950 text-amber-300'
                      : 'bg-[#FAF8F4] border-[#DCD6CA] text-stone-700 hover:bg-white hover:border-emerald-900/50 hover:text-emerald-950'
                  }`}
                >
                  <Users className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={handleCopyZalo}
                  title={zaloCopied ? 'Đã sao chép bản tóm tắt Zalo' : 'Sao chép lý lịch gửi Zalo'}
                  aria-label="Sao chép lý lịch gửi Zalo"
                  data-testid="profile-icon-zalo"
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                    zaloCopied
                      ? 'bg-emerald-50 border-emerald-800 text-emerald-900'
                      : 'bg-[#FAF8F4] border-[#DCD6CA] text-stone-700 hover:bg-white hover:border-emerald-900/50 hover:text-emerald-950'
                  }`}
                >
                  {zaloCopied ? (
                    <Check className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  title="In trích lục Lý lịch A4"
                  aria-label="In trích lục Lý lịch A4"
                  data-testid="profile-icon-print"
                  className="w-9 h-9 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-stone-700 hover:bg-white hover:border-emerald-900/50 hover:text-emerald-950 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" aria-hidden="true" />
                </button>
                {canSelfManage && (
                  <button
                    type="button"
                    onClick={() => openEditProfileModal('core')}
                    title="Chỉnh sửa hồ sơ"
                    aria-label="Chỉnh sửa hồ sơ"
                    data-testid="profile-icon-edit"
                    className="w-9 h-9 rounded-lg border border-emerald-900/30 bg-emerald-50 text-emerald-900 hover:bg-emerald-900 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Subtle Metadata & Tags Line (Zero Heavy Pill Soup) */}
          {(originStatusLabel || displayTags.length > 0) && (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-stone-600">
              {originStatusLabel && (
                <span className="font-medium text-emerald-900">{originStatusLabel}</span>
              )}
              {originStatusLabel && displayTags.length > 0 && (
                <span className="text-stone-300" aria-hidden="true">·</span>
              )}
              {displayTags.map((tag, idx) => (
                <React.Fragment key={tag.id}>
                  {idx > 0 && <span className="text-stone-300" aria-hidden="true">·</span>}
                  <span className="inline-flex items-center gap-1.5 text-stone-700">
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: tag.color || '#065f46' }}
                      aria-hidden="true"
                    />
                    <span>{tag.name}</span>
                    {tag.viaSpouse && (
                      <span className="text-[11px] text-stone-400">(qua hôn phối)</span>
                    )}
                  </span>
                </React.Fragment>
              ))}
            </div>
          )}

          {/* Single-Line Scrollable Section Jump Bar */}
          <nav
            aria-label="Chuyển nhanh tới các mục trong hồ sơ"
            className="no-print mt-3 -mx-4 px-4 sm:mx-0 sm:px-0 pt-2 border-t border-[#EFECE4] flex flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar"
          >
            {(
              [
                { id: 'about' as ProfileSectionId, label: 'Lý lịch', icon: FileText },
                { id: 'family' as ProfileSectionId, label: 'Gia đình', icon: Users },
                { id: 'origin' as ProfileSectionId, label: 'Nguồn gốc', icon: GitBranch },
                {
                  id: 'timeline' as ProfileSectionId,
                  label: `Thời gian (${personalTimeline.length})`,
                  icon: Clock,
                },
                {
                  id: 'media' as ProfileSectionId,
                  label: `Kho ảnh (${memberMedia.length})`,
                  icon: ImageIcon,
                },
              ]
            ).map((sec) => {
              const Icon = sec.icon;
              const isSelected = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  data-testid={`profile-tab-${sec.id}`}
                  onClick={() => scrollToProfileSection(sec.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-900 text-white'
                      : 'text-stone-600 hover:bg-[#F5F2EB] hover:text-stone-950'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{sec.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </section>

      {/* Inline Zalo Preview */}
      {(zaloCopied || showZaloPreview) && (
        <div
          role="status"
          className="rounded-xl border border-emerald-900/25 bg-white px-4 py-3 space-y-2 no-print"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-emerald-950">
              {zaloCopied
                ? 'Đã sao chép bản tóm tắt hồ sơ gửi Zalo (không kèm thông tin cá nhân riêng tư).'
                : 'Bản tóm tắt hồ sơ gửi Zalo:'}
            </span>
            <button
              type="button"
              onClick={() => setShowZaloPreview((s) => !s)}
              className="text-emerald-900 font-semibold hover:underline cursor-pointer"
            >
              {showZaloPreview ? 'Ẩn nội dung' : 'Xem nội dung'}
            </button>
          </div>
          {showZaloPreview && (
            <pre className="text-xs font-sans whitespace-pre-wrap text-stone-700 bg-[#FAF8F4] border border-[#E6E1D6] rounded-lg p-3 leading-relaxed">
              {zaloSummary}
            </pre>
          )}
        </div>
      )}

      {/* Smart Auto-Kinship Drawer */}
      {showInlineKinship && (
        <section
          aria-label="Phân tích xưng hô với hồ sơ đang xem"
          data-testid="profile-inline-kinship"
          className="bg-emerald-950 text-white rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm no-print"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-emerald-300 font-semibold">
                Phân tích quan hệ &amp; xưng hô tự động
              </p>
              <h2 className="font-serif text-lg font-semibold text-white mt-0.5">
                {effectiveKinshipViewer
                  ? `Quan hệ giữa ${effectiveKinshipViewer.fullName} và ${member.fullName}`
                  : `Tra cứu cách xưng hô với ${member.fullName}`}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowInlineKinship(false)}
              aria-label="Đóng bảng xưng hô nhanh"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {activeInlineKinship && effectiveKinshipViewer ? (
            activeInlineKinship.connected ? (
              <div className="rounded-xl bg-white/10 border border-white/15 p-3.5 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="bg-emerald-900/60 rounded-lg px-3 py-2">
                    <p className="text-[11px] text-emerald-200">
                      {effectiveKinshipViewer.id === myMemberId
                        ? 'Bạn gọi người này là:'
                        : `${effectiveKinshipViewer.fullName} gọi là:`}
                    </p>
                    <p className="text-base font-bold text-amber-300 mt-0.5">
                      {activeInlineKinship.aCallsB}
                    </p>
                  </div>
                  <div className="bg-emerald-900/60 rounded-lg px-3 py-2">
                    <p className="text-[11px] text-emerald-200">
                      {member.fullName} gọi{' '}
                      {effectiveKinshipViewer.id === myMemberId
                        ? 'bạn là:'
                        : `${effectiveKinshipViewer.fullName} là:`}
                    </p>
                    <p className="text-base font-bold text-emerald-200 mt-0.5">
                      {activeInlineKinship.bCallsA}
                    </p>
                  </div>
                </div>
                {activeInlineKinship.summary && (
                  <p className="text-xs text-emerald-100/90 leading-relaxed">
                    {activeInlineKinship.summary}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-emerald-100/90">
                Chưa tìm thấy đường nối quan hệ trực tiếp giữa hai hồ sơ này.
              </p>
            )
          ) : (
            <p className="text-xs text-emerald-100/90">
              Chọn hồ sơ của bạn bên dưới (hoặc định danh tài khoản) để hệ thống tự động tính cách xưng hô.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1 min-w-0">
            <select
              aria-label="Chọn người đối chiếu xưng hô"
              value={effectiveKinshipViewerId}
              onChange={(e) => setManualKinshipViewerId(e.target.value)}
              className="min-h-[36px] w-full sm:w-auto sm:flex-1 sm:min-w-[200px] min-w-0 px-3 rounded-lg bg-white text-stone-900 text-xs"
            >
              <option value="">-- Chọn người so sánh (mặc định là bạn) --</option>
              {sortedActiveMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  Đời {m.generation} · {m.fullName}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onOpenKinshipWith(member.id)}
              className="px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium cursor-pointer shrink-0"
            >
              Mở công cụ Xưng hô đầy đủ
            </button>
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* MỤC 1: LÝ LỊCH & GIA ĐÌNH TRỰC HỆ (GỘP 1 TRANG CÂN ĐỐI)           */}
      {/* ================================================================= */}
      <div id="profile-sec-about" className="scroll-mt-20 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Biography, Archival Facts & Private PII */}
          <div className="lg:col-span-5 space-y-5 min-w-0">
            {/* Archival Facts + Biography */}
            <section className="bg-white border border-[#E6E1D6] rounded-2xl p-4 sm:p-5 space-y-3.5 min-w-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE4] pb-2.5">
                <h2 className="font-serif text-base sm:text-lg font-semibold text-stone-900 min-w-0">
                  Thông tin lý lịch
                </h2>
                <div className="flex items-center gap-1.5 shrink-0 no-print">
                  {canSelfManage ? (
                    <button
                      type="button"
                      onClick={() => openEditProfileModal('extended')}
                      title="Chỉnh sửa thông tin lý lịch & mở rộng"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-900/25 bg-emerald-50 text-emerald-900 hover:bg-emerald-900 hover:text-white text-[12px] font-medium transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sửa lý lịch</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowSuggestBox((p) => !p)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-stone-700 hover:bg-white text-[12px] font-medium cursor-pointer"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                      <span>Đề xuất sửa</span>
                    </button>
                  )}
                </div>
              </div>

              <dl className="divide-y divide-[#F3EFE6]">
                <div className="grid grid-cols-[minmax(96px,38%)_minmax(0,1fr)] sm:grid-cols-[136px_minmax(0,1fr)] items-start gap-x-3 py-2.5 text-[13px] leading-snug">
                  <dt className="text-stone-500 font-normal min-w-0 break-words">
                    {memberKinship && memberKinship.role !== 'blood'
                      ? 'Vai trò / Họ gốc'
                      : 'Đời / Chi nhánh'}
                  </dt>
                  <dd className="text-stone-900 font-medium text-right break-words tabular-nums min-w-0">
                    {effectiveSafeDoiLabel}
                    {displayBranch ? ` · ${displayBranch}` : ''}
                    {member.birthOrder ? ` · Con thứ ${member.birthOrder}` : ''}
                  </dd>
                </div>
                {memberKinship && (
                  <div className="grid grid-cols-[minmax(96px,38%)_minmax(0,1fr)] sm:grid-cols-[136px_minmax(0,1fr)] items-start gap-x-3 py-2.5 text-[13px] leading-snug">
                    <dt className="text-stone-500 font-normal min-w-0 break-words">Phân loại gia phả</dt>
                    <dd className="text-stone-800 font-medium text-right break-words min-w-0">
                      <span>{memberKinship.bloodlineLabel}</span>
                      {memberKinship.familyStatus !== 'single' && (
                        <span className="text-stone-500 font-normal">
                          {' '}
                          · {memberKinship.familyStatusLabel}
                        </span>
                      )}
                    </dd>
                  </div>
                )}
                {(member.birthDate || member.birthYear) && (
                  <div className="grid grid-cols-[minmax(96px,38%)_minmax(0,1fr)] sm:grid-cols-[136px_minmax(0,1fr)] items-start gap-x-3 py-2.5 text-[13px] leading-snug">
                    <dt className="text-stone-500 font-normal min-w-0 break-words">Ngày / Năm sinh</dt>
                    <dd className="text-stone-900 font-medium text-right break-words tabular-nums min-w-0">
                      {member.birthDate || member.birthYear}
                    </dd>
                  </div>
                )}
                {!member.isLiving && (member.deathYear || member.lunarMemorialDate) && (
                  <div className="grid grid-cols-[minmax(96px,38%)_minmax(0,1fr)] sm:grid-cols-[136px_minmax(0,1fr)] items-start gap-x-3 py-2.5 text-[13px] leading-snug">
                    <dt className="text-stone-500 font-normal min-w-0 break-words">Ngày giỗ / Mất</dt>
                    <dd className="text-amber-950 font-medium text-right break-words tabular-nums min-w-0">
                      {[
                        member.lunarMemorialDate ? `${member.lunarMemorialDate} (ÂL)` : null,
                        member.deathYear ? `Năm ${member.deathYear}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </dd>
                  </div>
                )}
                {!member.isLiving && member.burialPlace && (
                  <div className="grid grid-cols-[minmax(96px,38%)_minmax(0,1fr)] sm:grid-cols-[136px_minmax(0,1fr)] items-start gap-x-3 py-2.5 text-[13px] leading-snug">
                    <dt className="text-stone-500 font-normal min-w-0 break-words">An táng</dt>
                    <dd className="text-stone-900 font-medium text-right break-words min-w-0">
                      <span>{burialInfo.placeName || member.burialPlace}</span>
                      {burialInfo.mapsUrl && (
                        <a
                          href={burialInfo.mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-2 inline-flex items-center gap-0.5 text-[12px] font-medium text-emerald-900 hover:underline whitespace-nowrap"
                        >
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          Bản đồ
                        </a>
                      )}
                    </dd>
                  </div>
                )}
                {(member.birthPlace || member.hometown || member.province) && (() => {
                  const cleanProv = formatCleanLocationLabel(member.province);
                  const locParts: string[] = [];
                  for (const rawPart of [member.birthPlace, member.hometown, cleanProv]) {
                    const trimmed = (rawPart || '').trim();
                    if (!trimmed) continue;
                    const lower = trimmed.toLowerCase();
                    if (locParts.some((existing) => existing.toLowerCase() === lower)) continue;
                    locParts.push(trimmed);
                  }
                  if (locParts.length === 0) return null;
                  return (
                    <div className="grid grid-cols-[minmax(96px,38%)_minmax(0,1fr)] sm:grid-cols-[136px_minmax(0,1fr)] items-start gap-x-3 py-2.5 text-[13px] leading-snug">
                      <dt className="text-stone-500 font-normal min-w-0 break-words">Quê quán / Nơi ở</dt>
                      <dd className="text-stone-900 font-medium text-right break-words min-w-0">
                        {locParts.map((part, idx) => (
                          <React.Fragment key={`${part}-${idx}`}>
                            {idx > 0 && (
                              <span className="mx-1.5 text-stone-400 font-normal" aria-hidden="true">
                                /
                              </span>
                            )}
                            <span>{part}</span>
                          </React.Fragment>
                        ))}
                      </dd>
                    </div>
                  );
                })()}
                {member.occupation && (() => {
                  const occUnpacked = unpackAcademicAndOccupation(member.occupation);
                  return (
                    <>
                      {occUnpacked.academicTitle && (
                        <div className="grid grid-cols-[minmax(96px,38%)_minmax(0,1fr)] sm:grid-cols-[136px_minmax(0,1fr)] items-start gap-x-3 py-2.5 text-[13px] leading-snug">
                          <dt className="text-stone-500 font-normal min-w-0 break-words">Học vị / Chức danh</dt>
                          <dd className="text-stone-900 font-medium text-right break-words min-w-0">
                            {occUnpacked.academicTitle}
                          </dd>
                        </div>
                      )}
                      {occUnpacked.occupation && (
                        <div className="grid grid-cols-[minmax(96px,38%)_minmax(0,1fr)] sm:grid-cols-[136px_minmax(0,1fr)] items-start gap-x-3 py-2.5 text-[13px] leading-snug">
                          <dt className="text-stone-500 font-normal min-w-0 break-words">Nghề nghiệp</dt>
                          <dd className="text-stone-900 font-medium text-right break-words min-w-0">
                            {occUnpacked.occupation}
                          </dd>
                        </div>
                      )}
                    </>
                  );
                })()}
              </dl>

              {(member.biography || member.careerHistory) && (
                <div className="pt-3 border-t border-[#EFECE4] space-y-2.5 text-[13px] text-stone-700 leading-relaxed">
                  {member.biography && <p className="whitespace-pre-line">{member.biography}</p>}
                  {member.careerHistory && (
                    <div className="rounded-xl bg-[#FAF8F4] border border-[#EFECE4] p-3 space-y-1 text-[13px] leading-relaxed">
                      <p className="font-semibold text-stone-900">Quá trình công tác &amp; Ghi nhận</p>
                      <p className="text-stone-700 whitespace-pre-line">{member.careerHistory}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Suggest Edit Box (for unverified users) */}
              {showSuggestBox && !canSelfManage && (
                <form
                  onSubmit={handleSubmitSuggestion}
                  className="pt-3 border-t border-[#EFECE4] space-y-2 no-print"
                >
                  <label htmlFor="suggest-note" className="block text-[12.5px] font-medium text-stone-700">
                    Đề xuất bổ sung / đính chính gửi Ban Quản trị:
                  </label>
                  <textarea
                    id="suggest-note"
                    rows={3}
                    value={suggestNote}
                    onChange={(e) => setSuggestNote(e.target.value)}
                    placeholder="Ghi rõ thông tin cần cập nhật (năm sinh, nơi ở, vợ/chồng, con cái...)"
                    className="w-full p-2.5 rounded-lg border border-[#D8D1C4] text-[13px]"
                  />
                  {suggestError && <p className="text-[12px] text-rose-700">{suggestError}</p>}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSuggestBox(false)}
                      className="px-3 py-1.5 rounded-lg border border-[#D8D1C4] text-[12px] cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-900 text-white text-[12px] font-semibold cursor-pointer"
                    >
                      {submitting ? 'Đang gửi...' : 'Gửi đề xuất'}
                    </button>
                  </div>
                </form>
              )}
              {suggestDone && (
                <p className="text-[12.5px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-900/20 rounded-lg px-3 py-2">
                  Đã gửi đề xuất bổ sung tới Ban Quản trị dòng họ.
                </p>
              )}
            </section>

            {/* Private Contact & GAS PII Section (Unified Typography!) */}
            <section className="bg-white border border-[#E6E1D6] rounded-2xl p-4 sm:p-5 space-y-3 min-w-0 overflow-hidden no-print">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE4] pb-2.5">
                <h2 className="font-serif text-base sm:text-lg font-semibold text-stone-900 flex items-center gap-1.5 min-w-0">
                  <Lock className="w-4 h-4 text-emerald-900 shrink-0" aria-hidden="true" />
                  <span className="break-words">Thông tin liên hệ riêng tư</span>
                </h2>
                {allowPiiPanel && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setRevealPii((p) => !p)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DFD8CA] bg-[#FAF8F4] text-[12px] font-medium text-stone-700 hover:bg-white cursor-pointer"
                    >
                      {revealPii ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Ẩn</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Hiện</span>
                        </>
                      )}
                    </button>
                    {canSelfManage && (
                      <button
                        type="button"
                        onClick={() => openEditProfileModal('pii')}
                        aria-label="Cập nhật liên hệ riêng tư (SĐT, Zalo, Email, CCCD)"
                        title="Cập nhật liên hệ riêng tư (SĐT, Zalo, Email, CCCD)"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-900/20 bg-emerald-50 text-emerald-900 hover:bg-emerald-900 hover:text-white text-[12px] font-medium cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" aria-hidden="true" />
                        <span>Sửa liên hệ</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {!allowPiiPanel ? (
                <div className="rounded-xl bg-[#FAF8F4] border border-[#EFECE4] p-3.5 space-y-2 text-[13px] text-stone-600 leading-relaxed">
                  <p>
                    Số điện thoại, Email, CCCD và địa chỉ chi tiết được bảo mật chỉ dành cho chủ hồ sơ đã định danh và Ban Quản trị.
                  </p>
                  {isSignedIn && onOpenVerification && (
                    <button
                      type="button"
                      onClick={onOpenVerification}
                      className="inline-flex items-center gap-1.5 text-emerald-900 font-semibold hover:underline cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Gửi yêu cầu định danh thành viên</span>
                    </button>
                  )}
                </div>
              ) : loadingPii && !hasAnyPiiData ? (
                <p className="text-[13px] text-stone-500">Đang tải thông tin liên hệ từ kho bảo mật...</p>
              ) : !hasAnyPiiData ? (
                <p className="text-[13px] text-stone-500 italic">
                  Chưa cập nhật số điện thoại / địa chỉ riêng tư. Nhấn biểu tượng bút chì để bổ sung.
                </p>
              ) : !revealPii ? (
                <p className="text-[13px] text-stone-500">
                  Thông tin liên hệ đang được che tạm thời. Nhấn <strong>Hiện</strong> để xem.
                </p>
              ) : (
                <dl className="divide-y divide-[#F3EFE6]">
                  {privatePii?.phone && (
                    <div className="grid grid-cols-[minmax(96px,38%)_minmax(0,1fr)] sm:grid-cols-[136px_minmax(0,1fr)] items-start gap-x-3 py-2.5 text-[13px] leading-snug">
                      <dt className="text-stone-500 font-normal min-w-0 break-words">Điện thoại / Zalo</dt>
                      <dd className="text-stone-900 font-medium text-right break-words tabular-nums min-w-0">
                        <a href={`tel:${privatePii.phone}`} className="text-emerald-900 hover:underline">
                          {privatePii.phone}
                        </a>
                      </dd>
                    </div>
                  )}
                  {privatePii?.email && (
                    <div className="grid grid-cols-[minmax(96px,38%)_minmax(0,1fr)] sm:grid-cols-[136px_minmax(0,1fr)] items-start gap-x-3 py-2.5 text-[13px] leading-snug">
                      <dt className="text-stone-500 font-normal min-w-0 break-words">Email</dt>
                      <dd className="text-stone-900 font-medium text-right break-all min-w-0">
                        {privatePii.email}
                      </dd>
                    </div>
                  )}
                  {privatePii?.cccd && (
                    <div className="grid grid-cols-[minmax(96px,38%)_minmax(0,1fr)] sm:grid-cols-[136px_minmax(0,1fr)] items-start gap-x-3 py-2.5 text-[13px] leading-snug">
                      <dt className="text-stone-500 font-normal min-w-0 break-words">CCCD / CMND</dt>
                      <dd className="text-stone-900 font-medium text-right break-words tabular-nums min-w-0">
                        {privatePii.cccd}
                      </dd>
                    </div>
                  )}
                  {privatePii?.detailedAddress && (
                    <div className="grid grid-cols-[minmax(96px,38%)_minmax(0,1fr)] sm:grid-cols-[136px_minmax(0,1fr)] items-start gap-x-3 py-2.5 text-[13px] leading-snug">
                      <dt className="text-stone-500 font-normal min-w-0 break-words">Địa chỉ chi tiết</dt>
                      <dd className="text-stone-900 font-medium text-right break-words min-w-0">
                        {privatePii.detailedAddress}
                      </dd>
                    </div>
                  )}
                  {privatePii?.internalNotes && (() => {
                    const unpackedZalo = unpackZaloAndNotes(privatePii.internalNotes);
                    return (
                      <>
                        {unpackedZalo.zalo && (
                          <div className="grid grid-cols-[minmax(96px,38%)_minmax(0,1fr)] sm:grid-cols-[136px_minmax(0,1fr)] items-start gap-x-3 py-2.5 text-[13px] leading-snug">
                            <dt className="text-stone-500 font-normal min-w-0 break-words">Số Zalo</dt>
                            <dd className="text-stone-900 font-medium text-right break-words tabular-nums min-w-0">
                              {unpackedZalo.zalo}
                            </dd>
                          </div>
                        )}
                        {unpackedZalo.notes && (
                          <div className="pt-2.5 space-y-1 text-[13px] leading-relaxed">
                            <dt className="text-stone-500 font-normal">Ghi chú nội bộ</dt>
                            <dd className="text-stone-800 whitespace-pre-line break-words">
                              {unpackedZalo.notes}
                            </dd>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </dl>
              )}
            </section>

            {/* Compact Life Timeline (Collapsible Dropdown on Mobile, Always Open on Desktop) */}
            <section
              id="profile-sec-timeline"
              className="scroll-mt-20 bg-white border border-[#E6E1D6] rounded-2xl overflow-hidden"
            >
              {/* Mobile Dropdown Toggle Header */}
              <button
                type="button"
                onClick={() => setMobileTimelineOpen((prev) => !prev)}
                aria-expanded={mobileTimelineOpen}
                className="sm:hidden w-full flex items-center justify-between gap-2 px-5 py-3.5 text-left cursor-pointer hover:bg-[#FAF8F4] transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Clock className="w-4 h-4 text-emerald-900 shrink-0" aria-hidden="true" />
                  <h2 className="font-serif text-base font-semibold text-stone-900 truncate">
                    Dòng thời gian
                  </h2>
                  <span className="text-[12px] text-stone-500 tabular-nums shrink-0">
                    ({personalTimeline.length})
                  </span>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-stone-500 shrink-0 transition-transform ${
                    mobileTimelineOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {/* Desktop Static Header */}
              <div className="hidden sm:flex items-center justify-between gap-2 px-5 pt-4 pb-2.5 border-b border-[#EFECE4]">
                <h2 className="font-serif text-base sm:text-lg font-semibold text-stone-900">
                  Dòng thời gian
                </h2>
                {personalTimeline.length > 0 && (
                  <span className="text-[12px] font-medium text-stone-500 tabular-nums">
                    {personalTimeline.length} cột mốc
                  </span>
                )}
              </div>

              <div
                className={`${
                  mobileTimelineOpen ? 'block border-t border-[#EFECE4] sm:border-t-0' : 'hidden sm:block'
                } px-5 py-4`}
              >
                {personalTimeline.length === 0 && relatedEvents.length === 0 ? (
                  <p className="text-[13px] text-stone-500 italic py-2 text-center">
                    Chưa có cột mốc năm cụ thể cho hồ sơ này.
                  </p>
                ) : (
                  <ol className="relative border-l border-[#DFD8CA] ml-2 space-y-3">
                    {personalTimeline.map((item, idx) => (
                      <li key={idx} className="relative pl-5">
                        <span
                          aria-hidden="true"
                          className="absolute -left-[4.5px] top-1.5 w-2 h-2 rounded-full bg-emerald-900/80 ring-4 ring-white"
                        />
                        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-[12px] leading-tight">
                          <span className="font-semibold text-emerald-900 tabular-nums">
                            {item.year}
                          </span>
                          <span className="text-stone-300" aria-hidden="true">·</span>
                          <span className="text-stone-500">{item.label}</span>
                        </div>
                        <p className="text-[13px] font-semibold text-stone-900 mt-0.5 leading-snug">
                          {item.title}
                        </p>
                        {item.detail && (
                          <p className="text-[12px] text-stone-600 mt-0.5 leading-relaxed">
                            {item.detail}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </section>
          </div>

          {/* Right Column: Integrated Family Relationships Workbench (GAS Parity: Link / Unlink / Add inline!) */}
          <div id="profile-sec-family" className="scroll-mt-20 lg:col-span-7 space-y-4 min-w-0">
            <section className="bg-white border border-[#E6E1D6] rounded-2xl p-4 sm:p-5 space-y-5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE4] pb-3">
                <div>
                  <h2 className="font-serif text-lg font-semibold text-stone-900">
                    Gia đình &amp; Liên kết thân nhân
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Cha mẹ, hôn phối, anh chị em và con cái trực hệ
                  </p>
                </div>
              </div>

              {relNotice && (
                <div
                  role="status"
                  className={`rounded-xl border px-3.5 py-2 text-xs font-medium flex items-center justify-between gap-2 ${
                    relNotice.type === 'ok'
                      ? 'border-emerald-900/25 bg-emerald-50 text-emerald-950'
                      : 'border-rose-200 bg-rose-50 text-rose-900'
                  }`}
                >
                  <span>{relNotice.text}</span>
                  <button
                    type="button"
                    onClick={() => setRelNotice(null)}
                    className="underline cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              )}

              {/* 1. CHA & MẸ */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Cha &amp; Mẹ
                  </h3>
                  {canEditDirectly && (
                    <div className="flex flex-wrap items-center gap-1.5 no-print">
                      {!father && onLinkParentChild && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowLinkParentRole((p) => (p === 'father' ? null : 'father'));
                            setPickParentId('');
                            setAutoLinkSpouseAsMother(true);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D8D1C4] bg-[#FAF8F4] text-[11px] font-medium text-stone-700 hover:bg-white cursor-pointer"
                        >
                          <Link2 className="w-3 h-3 text-emerald-900" aria-hidden="true" />
                          <span>Gắn Cha</span>
                        </button>
                      )}
                      {!father && onCreateRelative && (
                        <button
                          type="button"
                          onClick={() => onCreateRelative(member, 'father')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-900/25 bg-emerald-50 text-[11px] font-medium text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                        >
                          <UserPlus className="w-3 h-3" aria-hidden="true" />
                          <span>Thêm Cha</span>
                        </button>
                      )}
                      {!mother && onLinkParentChild && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowLinkParentRole((p) => (p === 'mother' ? null : 'mother'));
                            setPickParentId('');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D8D1C4] bg-[#FAF8F4] text-[11px] font-medium text-stone-700 hover:bg-white cursor-pointer"
                        >
                          <Link2 className="w-3 h-3 text-emerald-900" aria-hidden="true" />
                          <span>Gắn Mẹ</span>
                        </button>
                      )}
                      {!mother && onCreateRelative && (
                        <button
                          type="button"
                          onClick={() => onCreateRelative(member, 'mother')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-900/25 bg-emerald-50 text-[11px] font-medium text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                        >
                          <UserPlus className="w-3 h-3" aria-hidden="true" />
                          <span>Thêm Mẹ</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {showLinkParentRole && canEditDirectly && onLinkParentChild && (
                  <div className="rounded-xl border border-emerald-900/25 bg-[#FAF8F4] p-3 space-y-2.5 text-xs no-print">
                    <SearchableMemberPicker
                      id="profile-link-parent"
                      label={`Gắn ${showLinkParentRole === 'father' ? 'Cha' : 'Mẹ'} đã có trong gia phả`}
                      placeholder={`Chọn hoặc gõ tên ${showLinkParentRole === 'father' ? 'Cha' : 'Mẹ'}, năm sinh...`}
                      members={members}
                      marriages={marriages}
                      selectedId={pickParentId}
                      onSelect={setPickParentId}
                      gender={showLinkParentRole === 'father' ? 'male' : 'female'}
                      excludeIds={[member.id]}
                      relationContext={{
                        ...baseProfileRelationContext,
                        role: showLinkParentRole,
                      }}
                    />
                    {selectedParentSingleSpouse && (
                      <label className="flex items-center gap-2 rounded-lg border border-emerald-900/20 bg-emerald-50/70 px-2.5 py-2 text-emerald-950 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoLinkSpouseAsMother}
                          onChange={(e) => setAutoLinkSpouseAsMother(e.target.checked)}
                          className="rounded border-emerald-700 text-emerald-900"
                        />
                        <span>
                          Tự động gắn luôn {showLinkParentRole === 'father' ? 'Mẹ' : 'Cha'} là{' '}
                          <strong>{selectedParentSingleSpouse.fullName}</strong> (
                          {showLinkParentRole === 'father' ? 'vợ của Cha' : 'chồng của Mẹ'})
                        </span>
                      </label>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <select
                        value={pickParentRelType}
                        onChange={(e) => setPickParentRelType(e.target.value as ParentRelationType)}
                        className="min-h-[38px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white"
                      >
                        <option value="ruot">Ruột thịt</option>
                        <option value="nuoi">Nhận nuôi</option>
                        <option value="ke">Cha dượng / Mẹ kế</option>
                        <option value="rieng">Con riêng</option>
                      </select>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowLinkParentRole(null)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#D8D1C4] bg-white cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          disabled={relBusy || !pickParentId}
                          onClick={async () => {
                            setRelBusy(true);
                            try {
                              const res = await onLinkParentChild(
                                pickParentId,
                                member.id,
                                showLinkParentRole,
                                pickParentRelType
                              );
                              if (
                                res.ok &&
                                autoLinkSpouseAsMother &&
                                selectedParentSingleSpouse
                              ) {
                                const otherRole: 'father' | 'mother' =
                                  showLinkParentRole === 'father' ? 'mother' : 'father';
                                const otherRes = await onLinkParentChild(
                                  selectedParentSingleSpouse.id,
                                  member.id,
                                  otherRole,
                                  pickParentRelType
                                );
                                const mainLabel = showLinkParentRole === 'father' ? 'Cha' : 'Mẹ';
                                const otherLabel = otherRole === 'father' ? 'Cha' : 'Mẹ';
                                setRelNotice({
                                  type: 'ok',
                                  text: otherRes.ok
                                    ? `Đã gắn ${mainLabel} và tự động gắn luôn ${otherLabel} (${selectedParentSingleSpouse.fullName}).`
                                    : `${res.message} (Chưa tự gắn ${otherLabel}: ${otherRes.message})`,
                                });
                              } else {
                                setRelNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
                              }
                              if (res.ok) setShowLinkParentRole(null);
                            } finally {
                              setRelBusy(false);
                            }
                          }}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-900 text-white font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Xác nhận gắn
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    {
                      role: 'father' as const,
                      person: father,
                      label: formatParentRelationLabel('father', member.fatherRelation),
                    },
                    {
                      role: 'mother' as const,
                      person: mother,
                      label: formatParentRelationLabel('mother', member.motherRelation),
                    },
                  ].map(({ role, person, label }) => {
                    if (!person) {
                      return (
                        <div
                          key={role}
                          className="rounded-xl border border-dashed border-[#DFD8CA] bg-[#FAF8F4]/70 px-3.5 py-3 text-xs text-stone-400 italic"
                        >
                          Chưa gắn thông tin {role === 'father' ? 'Cha' : 'Mẹ'}
                        </div>
                      );
                    }
                    const unlinkKey = `parent_${role}`;
                    return (
                      <div
                        key={role}
                        className="flex items-center gap-2 p-2.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] min-w-0 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectProfile(person.id)}
                          className="flex-1 flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
                        >
                          <MemberAvatar member={person} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-stone-900 group-hover:text-emerald-900 truncate">
                              {person.fullName}
                            </p>
                            <p className="text-[11px] text-stone-500 truncate">{label}</p>
                          </div>
                        </button>
                        {canEditDirectly && onUnlinkParentChild && (
                          confirmUnlinkKey === unlinkKey ? (
                            <div className="flex items-center gap-1 shrink-0 no-print">
                              <button
                                type="button"
                                disabled={relBusy}
                                onClick={() => setConfirmUnlinkKey(null)}
                                className="min-h-[30px] px-2 py-1 rounded border border-[#D8D1C4] bg-white text-stone-700 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                              >
                                Hủy
                              </button>
                              <button
                                type="button"
                                disabled={relBusy}
                                onClick={async () => {
                                  setRelBusy(true);
                                  try {
                                    const res = await onUnlinkParentChild(member.id, role);
                                    setRelNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
                                    setConfirmUnlinkKey(null);
                                  } finally {
                                    setRelBusy(false);
                                  }
                                }}
                                className="min-h-[30px] px-2.5 py-1 rounded bg-rose-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                              >
                                Xác nhận gỡ
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              title={`Gỡ liên kết ${role === 'father' ? 'Cha' : 'Mẹ'} (không xóa hồ sơ)`}
                              aria-label={`Gỡ liên kết ${person.fullName}`}
                              onClick={() => setConfirmUnlinkKey(unlinkKey)}
                              className="p-2 rounded text-stone-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0 no-print"
                            >
                              <Unlink className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2. VỢ / CHỒNG */}
              <div className="space-y-2.5 pt-3 border-t border-[#F0ECE4]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 text-rose-700" aria-hidden="true" />
                    <span>Vợ / Chồng ({marriageInfos.length})</span>
                  </h3>
                  {canEditDirectly && (
                    <div className="flex flex-wrap items-center gap-1.5 no-print">
                      {onLinkSpouse && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowLinkSpouseBox((p) => !p);
                            setPickSpouseId('');
                            setPickSpouseStatus('married');
                            setPickSpouseYear('');
                            setPickSpouseDivorceYear('');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D8D1C4] bg-[#FAF8F4] text-[11px] font-medium text-stone-700 hover:bg-white cursor-pointer"
                        >
                          <Link2 className="w-3 h-3 text-emerald-900" aria-hidden="true" />
                          <span>Gắn có sẵn</span>
                        </button>
                      )}
                      {onCreateRelative && (
                        <button
                          type="button"
                          onClick={() => onCreateRelative(member, 'spouse')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-900/25 bg-emerald-50 text-[11px] font-medium text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                        >
                          <UserPlus className="w-3 h-3" aria-hidden="true" />
                          <span>Thêm mới</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {showLinkSpouseBox && canEditDirectly && onLinkSpouse && (
                  <div className="rounded-xl border border-emerald-900/25 bg-[#FAF8F4] p-3 space-y-2.5 text-xs no-print">
                    <SearchableMemberPicker
                      id="profile-link-spouse"
                      label="Gắn hôn phối đã có trong gia phả"
                      placeholder="Chọn hoặc gõ tên Vợ / Chồng, cha/mẹ, năm sinh..."
                      members={members}
                      marriages={marriages}
                      selectedId={pickSpouseId}
                      onSelect={setPickSpouseId}
                      excludeIds={[member.id, ...marriageInfos.map((m) => m.spouse.id)]}
                      relationContext={{
                        ...baseProfileRelationContext,
                        role: 'spouse',
                      }}
                    />
                    {pickSpouseWarning.warning && (
                      <p className="rounded-lg border border-amber-700/25 bg-amber-50 px-2.5 py-1.5 text-[11.5px] text-amber-950">
                        {pickSpouseWarning.warning}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={pickSpouseStatus}
                          onChange={(e) => setPickSpouseStatus(e.target.value as MarriageStatus)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white"
                        >
                          <option value="married">Đang kết hôn</option>
                          <option value="first_wife">Chính thất (Vợ cả)</option>
                          <option value="concubine">Kế thất / Thứ thất</option>
                          <option value="remarried">Tái hôn</option>
                          <option value="widowed">Góa (Một bên đã mất)</option>
                          <option value="divorced">Đã ly hôn</option>
                          <option value="separated">Ly thân</option>
                        </select>
                        <input
                          type="number"
                          min={1700}
                          max={currentYear + 1}
                          value={pickSpouseYear}
                          onChange={(e) => setPickSpouseYear(e.target.value)}
                          placeholder="Năm cưới"
                          className="min-h-[34px] w-28 px-2.5 rounded-lg border border-[#D8D1C4] bg-white"
                        />
                        {(pickSpouseStatus === 'divorced' || pickSpouseDivorceYear.trim() !== '') && (
                          <input
                            type="number"
                            min={1700}
                            max={currentYear + 1}
                            value={pickSpouseDivorceYear}
                            onChange={(e) => setPickSpouseDivorceYear(e.target.value)}
                            placeholder="Năm ly hôn"
                            className="min-h-[34px] w-28 px-2.5 rounded-lg border border-[#D8D1C4] bg-white"
                          />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowLinkSpouseBox(false)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#D8D1C4] bg-white cursor-pointer"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          disabled={relBusy || !pickSpouseId}
                          onClick={async () => {
                            const mYear = pickSpouseYear.trim()
                              ? Number(pickSpouseYear.trim())
                              : undefined;
                            const dYear = pickSpouseDivorceYear.trim()
                              ? Number(pickSpouseDivorceYear.trim())
                              : undefined;
                            const yearErr = validateMarriageYears(mYear, dYear, currentYear);
                            if (yearErr) {
                              setRelNotice({ type: 'err', text: yearErr });
                              return;
                            }
                            setRelBusy(true);
                            try {
                              const res = await onLinkSpouse(member.id, pickSpouseId, {
                                status: pickSpouseStatus,
                                marriageYear: mYear,
                                divorceYear: dYear,
                              });
                              setRelNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
                              if (res.ok) setShowLinkSpouseBox(false);
                            } finally {
                              setRelBusy(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-900 text-white font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          Gắn hôn phối
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {marriageInfos.length === 0 ? (
                  <p className="text-xs text-stone-400 italic">Chưa ghi nhận thông tin hôn phối.</p>
                ) : (
                  <div className="space-y-2">
                    {marriageInfos.map(({ marriage, spouse }) => {
                      const unlinkKey = `spouse_${marriage.id}`;
                      const isEditingThis = editingMarriageId === marriage.id;
                      const marriageYearIssue = validateMarriageYears(
                        marriage.marriageYear,
                        marriage.divorceYear,
                        currentYear
                      );
                      return (
                        <div
                          key={marriage.id}
                          className={`rounded-xl border p-2.5 space-y-2 min-w-0 overflow-hidden ${
                            marriageYearIssue
                              ? 'border-amber-300 bg-amber-50/40'
                              : 'border-[#E6E1D6] bg-[#FAF8F4]'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectProfile(spouse.id)}
                              className="flex-1 flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
                            >
                              <MemberAvatar member={spouse} size="sm" />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-stone-900 group-hover:text-emerald-900 truncate">
                                  {spouse.fullName}
                                </p>
                                <p className="text-[11px] text-stone-500 truncate">
                                  {formatMarriageStatusLabel(marriage.status)}
                                  {marriage.marriageYear ? ` · Cưới ${marriage.marriageYear}` : ''}
                                  {marriage.divorceYear ? ` · Ly hôn ${marriage.divorceYear}` : ''}
                                  {marriage.note ? ` · ${marriage.note}` : ''}
                                </p>
                                {marriageYearIssue && (
                                  <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
                                    <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>
                                      Năm hôn nhân bất thường
                                      {canEditDirectly && onUpdateMarriage
                                        ? ' — bấm bút chì để sửa lại'
                                        : ''}
                                    </span>
                                  </p>
                                )}
                              </div>
                            </button>
                            {canEditDirectly && (
                              <div className="flex items-center gap-1 shrink-0 no-print">
                                {onUpdateMarriage && (
                                  <button
                                    type="button"
                                    title="Sửa chi tiết hôn nhân"
                                    aria-label={`Sửa chi tiết hôn nhân với ${spouse.fullName}`}
                                    onClick={() => {
                                      if (isEditingThis) {
                                        setEditingMarriageId(null);
                                      } else {
                                        setEditingMarriageId(marriage.id);
                                        setEditMarriageStatus(marriage.status);
                                        setEditMarriageYear(
                                          marriage.marriageYear ? String(marriage.marriageYear) : ''
                                        );
                                        setEditDivorceYear(
                                          marriage.divorceYear ? String(marriage.divorceYear) : ''
                                        );
                                        setEditMarriageNote(marriage.note ?? '');
                                      }
                                    }}
                                    className={`p-1.5 rounded cursor-pointer ${
                                      marriageYearIssue
                                        ? 'text-amber-800 bg-amber-100/80 hover:bg-amber-200/80'
                                        : 'text-stone-400 hover:text-emerald-900 hover:bg-white'
                                    }`}
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {onUnlinkSpouse && (
                                  confirmUnlinkKey === unlinkKey ? (
                                    <div className="flex items-center gap-1 shrink-0 no-print">
                                      <button
                                        type="button"
                                        disabled={relBusy}
                                        onClick={() => setConfirmUnlinkKey(null)}
                                        className="min-h-[30px] px-2 py-1 rounded border border-[#D8D1C4] bg-white text-stone-700 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                                      >
                                        Hủy
                                      </button>
                                      <button
                                        type="button"
                                        disabled={relBusy}
                                        onClick={async () => {
                                          setRelBusy(true);
                                          try {
                                            const res = await onUnlinkSpouse(marriage.id, {
                                              memberAId: member.id,
                                              memberBId: spouse.id,
                                            });
                                            setRelNotice({
                                              type: res.ok ? 'ok' : 'err',
                                              text: res.message,
                                            });
                                            setConfirmUnlinkKey(null);
                                          } finally {
                                            setRelBusy(false);
                                          }
                                        }}
                                        className="min-h-[30px] px-2.5 py-1 rounded bg-rose-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                      >
                                        Xác nhận gỡ
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      title="Gỡ liên kết hôn phối (không xóa hồ sơ và giữ nguyên con cái)"
                                      onClick={() => setConfirmUnlinkKey(unlinkKey)}
                                      className="p-2 rounded text-stone-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                    >
                                      <Unlink className="w-3.5 h-3.5" />
                                    </button>
                                  )
                                )}
                              </div>
                            )}
                          </div>

                          {isEditingThis && onUpdateMarriage && (
                            <div className="pt-2 border-t border-[#E6E1D6] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                              <select
                                value={editMarriageStatus}
                                onChange={(e) =>
                                  setEditMarriageStatus(e.target.value as MarriageStatus)
                                }
                                className="min-h-[34px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white"
                              >
                                <option value="married">Đang kết hôn</option>
                                <option value="first_wife">Chính thất (Vợ cả)</option>
                                <option value="concubine">Kế thất / Thứ thất</option>
                                <option value="remarried">Tái hôn</option>
                                <option value="widowed">Góa (Một bên đã mất)</option>
                                <option value="divorced">Đã ly hôn</option>
                                <option value="separated">Ly thân</option>
                              </select>
                              <input
                                type="number"
                                min={1700}
                                max={currentYear + 1}
                                value={editMarriageYear}
                                onChange={(e) => setEditMarriageYear(e.target.value)}
                                placeholder="Năm cưới (vd: 2010)"
                                className="min-h-[34px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white"
                              />
                              {(editMarriageStatus === 'divorced' ||
                                editDivorceYear.trim() !== '') && (
                                <input
                                  type="number"
                                  min={1700}
                                  max={currentYear + 1}
                                  value={editDivorceYear}
                                  onChange={(e) => setEditDivorceYear(e.target.value)}
                                  placeholder="Năm ly hôn"
                                  className="min-h-[34px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white"
                                />
                              )}
                              <input
                                type="text"
                                value={editMarriageNote}
                                onChange={(e) => setEditMarriageNote(e.target.value)}
                                placeholder="Ghi chú hôn nhân"
                                className={`min-h-[34px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white ${
                                  editMarriageStatus === 'divorced' || editDivorceYear.trim() !== ''
                                    ? ''
                                    : 'lg:col-span-2'
                                }`}
                              />
                              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] text-stone-500">
                                  Để trống ô Năm cưới nếu chưa rõ năm kết hôn.
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEditingMarriageId(null)}
                                    className="px-2.5 py-1 rounded border border-[#D8D1C4] bg-white cursor-pointer"
                                  >
                                    Hủy
                                  </button>
                                  <button
                                    type="button"
                                    disabled={relBusy}
                                    onClick={async () => {
                                      const mYear = editMarriageYear.trim()
                                        ? Number(editMarriageYear.trim())
                                        : undefined;
                                      const dYear = editDivorceYear.trim()
                                        ? Number(editDivorceYear.trim())
                                        : undefined;
                                      const yearErr = validateMarriageYears(
                                        mYear,
                                        dYear,
                                        currentYear
                                      );
                                      if (yearErr) {
                                        setRelNotice({ type: 'err', text: yearErr });
                                        return;
                                      }
                                      setRelBusy(true);
                                      try {
                                        const res = await onUpdateMarriage(marriage.id, {
                                          status: editMarriageStatus,
                                          marriageYear: mYear,
                                          divorceYear: dYear,
                                          note: editMarriageNote.trim() || undefined,
                                        });
                                        setRelNotice({
                                          type: res.ok ? 'ok' : 'err',
                                          text: res.message,
                                        });
                                        if (res.ok) setEditingMarriageId(null);
                                      } finally {
                                        setRelBusy(false);
                                      }
                                    }}
                                    className="px-3 py-1 rounded bg-emerald-900 text-white font-semibold cursor-pointer"
                                  >
                                    Lưu
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 3. ANH / CHỊ / EM (NEW: Gắn có sẵn + Gỡ liên kết + Thêm mới!) */}
              <div className="space-y-2.5 pt-3 border-t border-[#F0ECE4]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Anh / Chị / Em ({siblings.length})
                  </h3>
                  {canEditDirectly && (
                    <div className="flex flex-wrap items-center gap-1.5 no-print">
                      {onLinkSibling && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowLinkSiblingBox((p) => !p);
                            setPickSiblingId('');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D8D1C4] bg-[#FAF8F4] text-[11px] font-medium text-stone-700 hover:bg-white cursor-pointer"
                        >
                          <Link2 className="w-3 h-3 text-emerald-900" aria-hidden="true" />
                          <span>Gắn có sẵn</span>
                        </button>
                      )}
                      {onCreateRelative && (
                        <button
                          type="button"
                          onClick={() => onCreateRelative(member, 'sibling')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-900/25 bg-emerald-50 text-[11px] font-medium text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                        >
                          <UserPlus className="w-3 h-3" aria-hidden="true" />
                          <span>Thêm mới</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {showLinkSiblingBox && canEditDirectly && onLinkSibling && (
                  <div className="rounded-xl border border-emerald-900/25 bg-[#FAF8F4] p-3 space-y-2.5 text-xs no-print">
                    <SearchableMemberPicker
                      id="profile-link-sibling"
                      label="Gắn Anh / Chị / Em đã có (tự đồng bộ Cha/Mẹ chung)"
                      placeholder="Chọn hoặc gõ tên Anh / Chị / Em, năm sinh..."
                      members={members}
                      marriages={marriages}
                      selectedId={pickSiblingId}
                      onSelect={setPickSiblingId}
                      excludeIds={[member.id, ...siblings.map((sb) => sb.id)]}
                      relationContext={{
                        ...baseProfileRelationContext,
                        role: 'sibling',
                      }}
                      quickCreateLabel={onCreateRelative ? 'Thêm mới Anh/Chị/Em' : undefined}
                      onQuickCreateClick={
                        onCreateRelative
                          ? () => {
                              setShowLinkSiblingBox(false);
                              onCreateRelative(member, 'sibling');
                            }
                          : undefined
                      }
                      emptyHint={
                        !member.fatherId && !member.motherId
                          ? 'Chưa tìm thấy anh/chị/em cùng họ cùng đời đã có Cha/Mẹ. Hãy gắn Cha hoặc Mẹ trước nếu muốn ghép hồ sơ mồ côi.'
                          : 'Không có hồ sơ mồ côi cùng họ nào chưa gắn Cha Mẹ để ghép anh/chị/em.'
                      }
                    />
                    {pickSiblingWarning.warning && (
                      <p className="rounded-lg border border-amber-700/35 bg-amber-50 px-2.5 py-1.5 text-[11.5px] text-amber-950">
                        {pickSiblingWarning.warning}
                      </p>
                    )}
                    {pickSiblingSyncPreview && (
                      <p className="rounded-lg border border-emerald-900/20 bg-emerald-50/70 px-2.5 py-1.5 text-[11.5px] text-emerald-950">
                        {pickSiblingSyncPreview}
                      </p>
                    )}
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowLinkSiblingBox(false)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#D8D1C4] bg-white cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={relBusy || !pickSiblingId}
                        onClick={async () => {
                          setRelBusy(true);
                          try {
                            const res = await onLinkSibling(member.id, pickSiblingId);
                            setRelNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
                            if (res.ok) setShowLinkSiblingBox(false);
                          } finally {
                            setRelBusy(false);
                          }
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-900 text-white font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Gắn Anh/Chị/Em
                      </button>
                    </div>
                  </div>
                )}

                {siblings.length === 0 ? (
                  <p className="text-xs text-stone-400 italic">
                    Chưa có Anh / Chị / Em liên kết cùng Cha hoặc Mẹ.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {siblings.map((sb) => {
                      const unlinkKey = `sibling_${sb.id}`;
                      return (
                        <div
                          key={sb.id}
                          className="flex items-center gap-2 p-2.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] min-w-0 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectProfile(sb.id)}
                            className="flex-1 flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
                          >
                            <MemberAvatar member={sb} size="sm" />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-stone-900 group-hover:text-emerald-900 truncate">
                                {sb.fullName}
                              </p>
                              <p className="text-[11px] text-stone-500 truncate">
                                {getSiblingRelationLabel(sb)}
                                {sb.birthYear ? ` · ${sb.birthYear}` : ''}
                              </p>
                            </div>
                          </button>
                          {canEditDirectly && onUnlinkSibling && (
                            confirmUnlinkKey === unlinkKey ? (
                              <div className="flex items-center gap-1 shrink-0 no-print">
                                <button
                                  type="button"
                                  disabled={relBusy}
                                  onClick={() => setConfirmUnlinkKey(null)}
                                  className="min-h-[30px] px-2 py-1 rounded border border-[#D8D1C4] bg-white text-stone-700 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                                >
                                  Hủy
                                </button>
                                <button
                                  type="button"
                                  disabled={relBusy}
                                  onClick={async () => {
                                    setRelBusy(true);
                                    try {
                                      const res = await onUnlinkSibling(member.id, sb.id);
                                      setRelNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
                                      setConfirmUnlinkKey(null);
                                    } finally {
                                      setRelBusy(false);
                                    }
                                  }}
                                  className="min-h-[30px] px-2.5 py-1 rounded bg-rose-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Xác nhận gỡ
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                title="Gỡ liên kết Anh/Chị/Em (tách khỏi Cha/Mẹ chung, không xóa hồ sơ)"
                                aria-label={`Gỡ liên kết ${sb.fullName}`}
                                onClick={() => setConfirmUnlinkKey(unlinkKey)}
                                className="p-2 rounded text-stone-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0 no-print"
                              >
                                <Unlink className="w-3.5 h-3.5" />
                              </button>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 4. CON CÁI */}
              <div className="space-y-2.5 pt-3 border-t border-[#F0ECE4]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Con cái ({children.length})
                  </h3>
                  {canEditDirectly && (
                    <div className="flex flex-wrap items-center gap-1.5 no-print">
                      {onLinkParentChild && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowLinkChildBox((p) => !p);
                            setPickChildId('');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D8D1C4] bg-[#FAF8F4] text-[11px] font-medium text-stone-700 hover:bg-white cursor-pointer"
                        >
                          <Link2 className="w-3 h-3 text-emerald-900" aria-hidden="true" />
                          <span>Gắn con</span>
                        </button>
                      )}
                      {onCreateRelative && (
                        <button
                          type="button"
                          onClick={() => onCreateRelative(member, 'child')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-900/25 bg-emerald-50 text-[11px] font-medium text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                        >
                          <UserPlus className="w-3 h-3" aria-hidden="true" />
                          <span>Thêm con</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {showLinkChildBox && canEditDirectly && onLinkParentChild && (
                  <div className="rounded-xl border border-emerald-900/25 bg-[#FAF8F4] p-3 space-y-2.5 text-xs no-print">
                    <SearchableMemberPicker
                      id="profile-link-child"
                      label="Gắn Con đã có trong gia phả"
                      placeholder="Chọn hoặc gõ tên Con, năm sinh..."
                      members={members}
                      marriages={marriages}
                      selectedId={pickChildId}
                      onSelect={(cid) => {
                        setPickChildId(cid);
                        setConfirmReplaceChildParent(false);
                        setAutoLinkSpouseForChild(true);
                      }}
                      excludeIds={[member.id, ...children.map((c) => c.id)]}
                      relationContext={{
                        ...baseProfileRelationContext,
                        role: 'child',
                      }}
                      quickCreateLabel={onCreateRelative ? 'Thêm mới Con' : undefined}
                      onQuickCreateClick={
                        onCreateRelative
                          ? () => {
                              setShowLinkChildBox(false);
                              onCreateRelative(member, 'child');
                            }
                          : undefined
                      }
                      emptyHint={`Không có hồ sơ con của vợ/chồng hoặc hồ sơ mồ côi chưa gắn ${member.gender === 'female' ? 'Mẹ' : 'Cha'} nào phù hợp.`}
                    />
                    {pickChildWarning.wouldReplaceParent ? (
                      <label className="flex items-start gap-2 rounded-lg border border-amber-700/35 bg-amber-50 px-2.5 py-2 text-amber-950 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={confirmReplaceChildParent}
                          onChange={(e) => setConfirmReplaceChildParent(e.target.checked)}
                          className="mt-0.5 rounded border-amber-700 text-amber-900"
                        />
                        <span>
                          {pickChildWarning.warning}{' '}
                          <strong>Tôi xác nhận muốn thay thế.</strong>
                        </span>
                      </label>
                    ) : pickChildWarning.warning ? (
                      <p className="rounded-lg border border-amber-700/35 bg-amber-50 px-2.5 py-1.5 text-[11.5px] text-amber-950">
                        {pickChildWarning.warning}
                      </p>
                    ) : null}
                    {memberSingleSpouseForChild && (
                      <label className="flex items-center gap-2 rounded-lg border border-emerald-900/20 bg-emerald-50/70 px-2.5 py-2 text-emerald-950 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoLinkSpouseForChild}
                          onChange={(e) => setAutoLinkSpouseForChild(e.target.checked)}
                          className="rounded border-emerald-700 text-emerald-900"
                        />
                        <span>
                          Tự động gắn luôn{' '}
                          {memberSingleSpouseForChild.role === 'mother' ? 'Mẹ' : 'Cha'} cho con là{' '}
                          <strong>{memberSingleSpouseForChild.spouse.fullName}</strong>
                        </span>
                      </label>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <select
                        value={pickChildRelType}
                        onChange={(e) => setPickChildRelType(e.target.value as ParentRelationType)}
                        className="min-h-[38px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white"
                      >
                        <option value="ruot">Con ruột</option>
                        <option value="nuoi">Con nuôi</option>
                        <option value="ke">Con kế / dượng</option>
                        <option value="rieng">Con riêng</option>
                      </select>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setShowLinkChildBox(false);
                            setConfirmReplaceChildParent(false);
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#D8D1C4] bg-white cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          disabled={
                            relBusy ||
                            !pickChildId ||
                            (Boolean(pickChildWarning.wouldReplaceParent) && !confirmReplaceChildParent)
                          }
                          onClick={async () => {
                            setRelBusy(true);
                            try {
                              const parentRole = member.gender === 'female' ? 'mother' : 'father';
                              const res = await onLinkParentChild(
                                member.id,
                                pickChildId,
                                parentRole,
                                pickChildRelType,
                                { allowReplaceExistingParent: confirmReplaceChildParent }
                              );
                              if (
                                res.ok &&
                                autoLinkSpouseForChild &&
                                memberSingleSpouseForChild
                              ) {
                                const otherRes = await onLinkParentChild(
                                  memberSingleSpouseForChild.spouse.id,
                                  pickChildId,
                                  memberSingleSpouseForChild.role,
                                  pickChildRelType
                                );
                                const otherLabel =
                                  memberSingleSpouseForChild.role === 'mother' ? 'Mẹ' : 'Cha';
                                setRelNotice({
                                  type: 'ok',
                                  text: otherRes.ok
                                    ? `Đã gắn con và tự động gắn luôn ${otherLabel} (${memberSingleSpouseForChild.spouse.fullName}).`
                                    : res.message,
                                });
                              } else {
                                setRelNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
                              }
                              if (res.ok) {
                                setShowLinkChildBox(false);
                                setConfirmReplaceChildParent(false);
                              }
                            } finally {
                              setRelBusy(false);
                            }
                          }}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-900 text-white font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Gắn con
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {children.length === 0 ? (
                  <p className="text-xs text-stone-400 italic">Chưa ghi nhận con cái.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {children.map((ch) => {
                      const unlinkKey = `child_${ch.id}`;
                      const roleToUnlink: 'father' | 'mother' =
                        ch.fatherId === member.id ? 'father' : 'mother';
                      return (
                        <div
                          key={ch.id}
                          className="flex items-center gap-2 p-2.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] min-w-0 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectProfile(ch.id)}
                            className="flex-1 flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
                          >
                            <MemberAvatar member={ch} size="sm" />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-stone-900 group-hover:text-emerald-900 truncate">
                                {ch.fullName}
                              </p>
                              <p className="text-[11px] text-stone-500 truncate">
                                {ch.gender === 'male' ? 'Con trai' : 'Con gái'}
                                {ch.birthOrder ? ` thứ ${ch.birthOrder}` : ''}
                                {ch.birthYear ? ` · ${ch.birthYear}` : ''}
                              </p>
                            </div>
                          </button>
                          {canEditDirectly && onUnlinkParentChild && (
                            confirmUnlinkKey === unlinkKey ? (
                              <div className="flex items-center gap-1 shrink-0 no-print">
                                <button
                                  type="button"
                                  disabled={relBusy}
                                  onClick={() => setConfirmUnlinkKey(null)}
                                  className="min-h-[30px] px-2 py-1 rounded border border-[#D8D1C4] bg-white text-stone-700 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                                >
                                  Hủy
                                </button>
                                <button
                                  type="button"
                                  disabled={relBusy}
                                  onClick={async () => {
                                    setRelBusy(true);
                                    try {
                                      const res = await onUnlinkParentChild(ch.id, roleToUnlink);
                                      setRelNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
                                      setConfirmUnlinkKey(null);
                                    } finally {
                                      setRelBusy(false);
                                    }
                                  }}
                                  className="min-h-[30px] px-2.5 py-1 rounded bg-rose-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Xác nhận gỡ
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                title="Gỡ liên kết con (không xóa hồ sơ)"
                                aria-label={`Gỡ liên kết ${ch.fullName}`}
                                onClick={() => setConfirmUnlinkKey(unlinkKey)}
                                className="p-2 rounded text-stone-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0 no-print"
                              >
                                <Unlink className="w-3.5 h-3.5" />
                              </button>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>

      {/* ================================================================= */}
      {/* MỤC 2: NGUỒN GỐC & HUYẾT THỐNG (THAM KHẢO GAS: PHỤ HỆ & NGOẠI)    */}
      {/* ================================================================= */}
      {(() => {
        const hasGreatGrandparents = originTree.greatGrandparents.some((s) => Boolean(s.person));
        const hasGrandparents = Boolean(
          originTree.paternalGrandfather ||
            originTree.paternalGrandmother ||
            originTree.maternalGrandfather ||
            originTree.maternalGrandmother
        );
        const patSubtitle = patrilinealChain.clanName
          ? `Theo thân phụ · ${patrilinealChain.clanName}`
          : 'Truy ngược theo thân phụ đến Thủy tổ';
        const matSubtitle = maternalChain.motherName
          ? `Qua Mẹ (${maternalChain.motherName})`
          : 'Truy ngược dòng ngoại qua Mẹ';

        return (
          <section
            id="profile-sec-origin"
            className="scroll-mt-20 bg-white border border-[#E6E1D6] rounded-2xl p-4 sm:p-5 space-y-4 min-w-0 overflow-hidden"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFECE4] pb-3">
              <div className="min-w-0">
                <h2 className="font-serif text-base sm:text-lg font-semibold text-stone-900">
                  Nguồn gốc &amp; Huyết thống trực hệ
                </h2>
                <p className="text-[12.5px] text-stone-500 mt-0.5">
                  {effectiveChainPerspective === 'me'
                    ? 'Cách gọi tổ tiên theo vai vế tài khoản của bạn'
                    : `Phân tích bậc tổ tiên (Thủy tổ, Tiên tổ, Cao tổ, Cụ, Kỵ, Ông/Bà) theo ${member.fullName}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 no-print">
                {canToggleChainPerspective && (
                  <div
                    role="group"
                    aria-label="Góc nhìn xưng hô tổ tiên"
                    className="inline-flex rounded-lg border border-[#DCD6CA] bg-[#F5F2EB] p-0.5 text-[12px]"
                  >
                    <button
                      type="button"
                      onClick={() => setChainPerspective('profile')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        effectiveChainPerspective === 'profile'
                          ? 'bg-white text-emerald-950 shadow-2xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Hồ sơ này
                    </button>
                    <button
                      type="button"
                      onClick={() => setChainPerspective('me')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        effectiveChainPerspective === 'me'
                          ? 'bg-white text-emerald-950 shadow-2xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Tài khoản tôi
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setShowLegacyOriginGrid((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-stone-700 hover:bg-white text-[12px] font-medium whitespace-nowrap cursor-pointer"
                >
                  <span>{showLegacyOriginGrid ? 'Ẩn sơ đồ 4 bậc' : 'Sơ đồ 4 bậc'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenTree(member.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-[12px] font-medium hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
                >
                  <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Phả đồ</span>
                </button>
              </div>
            </div>

            {/* Mobile Side Switch: Bên nội | Bên ngoại */}
            <div className="flex lg:hidden rounded-lg border border-[#E6E1D6] bg-[#F5F2EB] p-0.5 text-[12.5px] no-print min-w-0">
              <button
                type="button"
                onClick={() => setOriginMobileSide('noi')}
                className={`flex-1 min-w-0 truncate py-1.5 px-2.5 rounded-md font-medium transition-colors cursor-pointer ${
                  originMobileSide === 'noi'
                    ? 'bg-white text-emerald-950 shadow-2xs'
                    : 'text-stone-600'
                }`}
              >
                Bên nội · Phụ hệ ({patrilinealChain.nodes.length})
              </button>
              <button
                type="button"
                onClick={() => setOriginMobileSide('ngoai')}
                className={`flex-1 min-w-0 truncate py-1.5 px-2.5 rounded-md font-medium transition-colors cursor-pointer ${
                  originMobileSide === 'ngoai'
                    ? 'bg-white text-emerald-950 shadow-2xs'
                    : 'text-stone-600'
                }`}
              >
                Bên ngoại ({maternalChain.nodes.length})
              </button>
            </div>

            {/* GAS-Parity 2-Column Compact Ancestry Chains */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className={`min-w-0 ${originMobileSide === 'noi' ? 'block' : 'hidden lg:block'}`}>
                {renderAncestorChainColumn({
                  side: 'noi',
                  title: 'Bên nội · Tuyến Phụ hệ',
                  subtitle: patSubtitle,
                  nodes: patrilinealChain.nodes,
                  brokenNote: patrilinealChain.brokenNote,
                  expanded: expandPatMiddle,
                  onToggleExpand: () => setExpandPatMiddle((p) => !p),
                  emptyText: 'Chưa có dữ liệu liên kết thân phụ.',
                })}
              </div>
              <div className={`min-w-0 ${originMobileSide === 'ngoai' ? 'block' : 'hidden lg:block'}`}>
                {renderAncestorChainColumn({
                  side: 'ngoai',
                  title: 'Bên ngoại · Qua Mẹ',
                  subtitle: matSubtitle,
                  nodes: maternalChain.nodes,
                  brokenNote: maternalChain.brokenNote,
                  expanded: expandMatMiddle,
                  onToggleExpand: () => setExpandMatMiddle((p) => !p),
                  emptyText: 'Chưa ghi nhận thân mẫu để truy ngược bên ngoại.',
                })}
              </div>
            </div>

            {/* Optional Classic 4-Tier Grid (collapsed by default to keep section compact) */}
            {showLegacyOriginGrid && (
              <div className="pt-4 border-t border-[#EFECE4] space-y-4">
                {(hasGreatGrandparents || showFullOriginTiers) && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                        Bậc 3 · Tứ đường Cụ Nội / Ngoại
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowFullOriginTiers((v) => !v)}
                        className="text-[11.5px] text-emerald-900 font-medium hover:underline cursor-pointer"
                      >
                        {showFullOriginTiers ? 'Ẩn ô trống' : 'Hiện cả ô trống'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {originTree.greatGrandparents.map((slot, idx) => (
                        <React.Fragment key={idx}>
                          {renderOriginNode(slot.person, slot.label, idx < 4 ? 'amber' : 'stone')}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                )}

                {(hasGrandparents || showFullOriginTiers) && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                      Bậc 2 · Ông Bà Nội &amp; Ông Bà Ngoại
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {renderOriginNode(originTree.paternalGrandfather, 'Ông Nội', 'amber')}
                      {renderOriginNode(originTree.paternalGrandmother, 'Bà Nội', 'amber')}
                      {renderOriginNode(originTree.maternalGrandfather, 'Ông Ngoại', 'stone')}
                      {renderOriginNode(originTree.maternalGrandmother, 'Bà Ngoại', 'stone')}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                      Bậc 1 · Song thân (Cha &amp; Mẹ)
                    </p>
                    {!hasGreatGrandparents && !showFullOriginTiers && (
                      <button
                        type="button"
                        onClick={() => setShowFullOriginTiers(true)}
                        className="text-[11.5px] text-emerald-900 font-medium hover:underline cursor-pointer"
                      >
                        Hiện đủ ô trống 4 bậc
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {renderOriginNode(originTree.father, 'Cha', 'emerald')}
                    {renderOriginNode(originTree.mother, 'Mẹ', 'emerald')}
                  </div>
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {/* ================================================================= */}
      {/* MỤC 4: KHO ẢNH, VIDEO & TƯ LIỆU CÁ NHÂN (CÓ ALBUM RIÊNG + 2-STEP) */}
      {/* ================================================================= */}
      <section
        id="profile-sec-media"
        className="scroll-mt-20 bg-white border border-[#E6E1D6] rounded-2xl p-4 sm:p-6 space-y-3.5 sm:space-y-4 min-w-0"
      >
          {/* Compact 1-row Action Header (optimized for Mobile & Desktop) */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-b border-[#EFECE4] pb-3 min-w-0">
            <div className="min-w-0">
              <h2 className="font-serif text-lg sm:text-xl font-semibold text-stone-900 truncate">
                Kho ảnh của {member.fullName}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                {nonAvatarMemberMediaCount} tư liệu
                {personalAvatarIdSet.size > 0 ? ` · ${personalAvatarIdSet.size} ảnh đại diện` : ''} ·{' '}
                {memberAlbums.length} Album cá nhân
              </p>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar no-print">
              {filteredMemberMedia.length > 1 && (
                <button
                  type="button"
                  title="Trình chiếu Liveshow"
                  onClick={() => {
                    setLightboxStartSlideshow(true);
                    setLightboxId(filteredMemberMedia[0].id);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-medium text-stone-800 hover:bg-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                  <span>Liveshow</span>
                </button>
              )}
              {canSelfManage && onSaveAlbum && (
                <button
                  type="button"
                  onClick={() => {
                    if (showManageAlbums) {
                      setShowManageAlbums(false);
                      setShowCreateAlbum(false);
                      setEditingAlbumId(null);
                    } else {
                      setShowManageAlbums(true);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    showManageAlbums || showCreateAlbum
                      ? 'border-emerald-900 bg-emerald-50 text-emerald-950'
                      : 'border-[#D8D1C4] bg-white text-stone-800 hover:bg-stone-50'
                  }`}
                >
                  <FolderOpen className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                  <span className="sm:hidden">Album</span>
                  <span className="hidden sm:inline">Quản lý Album</span>
                </button>
              )}
              {canSelfManage && onQuickAttachMedia && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingMedia(null);
                    setMediaModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 whitespace-nowrap shrink-0 ml-auto sm:ml-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="sm:hidden">Thêm ảnh</span>
                  <span className="hidden sm:inline">Thêm ảnh / Video</span>
                </button>
              )}
            </div>
          </div>

          {mediaFeedback && (
            <div
              role="status"
              className="rounded-xl border border-emerald-900/25 bg-emerald-50/80 px-3.5 py-2 text-xs font-medium text-emerald-950 flex items-center justify-between gap-2"
            >
              <span>{mediaFeedback}</span>
              <button
                type="button"
                onClick={() => setMediaFeedback(null)}
                className="underline shrink-0 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          )}

          {/* GAS-Parity Optimization Banner for duplicate photos / duplicate albums in this profile */}
          {isManagerOrAdmin &&
            (personalMediaDedupPlan.duplicateMediaIds.length > 0 ||
              personalAlbumDedupPlan.removedAlbumIds.length > 0) && (
              <div className="rounded-xl border border-amber-900/25 bg-amber-50/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 no-print">
                <div className="space-y-0.5 text-xs text-amber-950">
                  <p className="font-semibold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-800 shrink-0" aria-hidden="true" />
                    <span>Phát hiện dữ liệu trùng lặp trong Kho ảnh</span>
                  </p>
                  <p className="text-amber-900/90">
                    {personalMediaDedupPlan.duplicateMediaIds.length > 0 && (
                      <span>
                        Có <strong>{personalMediaDedupPlan.duplicateMediaIds.length}</strong> bản ảnh trùng (cùng ảnh ở Riêng tư &amp; Công khai).{' '}
                      </span>
                    )}
                    {personalAlbumDedupPlan.removedAlbumIds.length > 0 && (
                      <span>
                        Có <strong>{personalAlbumDedupPlan.removedAlbumIds.length}</strong> Album trùng tên.
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {personalMediaDedupPlan.duplicateMediaIds.length > 0 && onDeduplicateMedia && (
                    <button
                      type="button"
                      disabled={optimizingMediaBusy !== null}
                      onClick={async () => {
                        setOptimizingMediaBusy('dedupMedia');
                        try {
                          const res = await onDeduplicateMedia();
                          setMediaFeedback(
                            res.removedDuplicates > 0
                              ? `Đã gộp ${res.removedDuplicates} ảnh trùng và giữ đầy đủ nhãn gắn người.`
                              : 'Không còn ảnh trùng lặp.'
                          );
                        } finally {
                          setOptimizingMediaBusy(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-900 text-white text-xs font-semibold hover:bg-amber-800 disabled:opacity-60 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {optimizingMediaBusy === 'dedupMedia'
                          ? 'Đang gộp...'
                          : `Gộp ${personalMediaDedupPlan.duplicateMediaIds.length} ảnh trùng`}
                      </span>
                    </button>
                  )}
                  {personalAlbumDedupPlan.removedAlbumIds.length > 0 && onDeduplicateAlbums && (
                    <button
                      type="button"
                      disabled={optimizingMediaBusy !== null}
                      onClick={async () => {
                        setOptimizingMediaBusy('dedupAlbums');
                        try {
                          const res = await onDeduplicateAlbums();
                          setSelectedAlbumId('all');
                          setMediaFeedback(
                            res.removedAlbums > 0
                              ? `Đã gộp ${res.removedAlbums} Album trùng tên và chuyển ${res.remappedMedia} tư liệu về Album chuẩn.`
                              : 'Không còn Album trùng tên.'
                          );
                        } finally {
                          setOptimizingMediaBusy(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-900/35 bg-white text-amber-950 text-xs font-semibold hover:bg-amber-100/60 disabled:opacity-60 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {optimizingMediaBusy === 'dedupAlbums'
                          ? 'Đang gộp...'
                          : `Gộp ${personalAlbumDedupPlan.removedAlbumIds.length} Album trùng`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}

          {/* Album Manager Drawer (Add / Edit / Delete Albums cleanly on Mobile & Desktop) */}
          {canSelfManage && showManageAlbums && onSaveAlbum && (
            <div className="rounded-xl border border-emerald-900/20 bg-[#FAF8F4] p-3.5 sm:p-4 space-y-3 no-print">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-semibold text-stone-900 flex items-center gap-1.5">
                    <FolderOpen className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                    <span>Quản lý Album cá nhân ({memberAlbums.length})</span>
                  </h3>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    Thêm mới, đổi tên, chỉnh quyền xem hoặc xóa Album (ảnh bên trong luôn được giữ nguyên).
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={openCreateAlbumForm}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Tạo Album mới</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowManageAlbums(false);
                      setShowCreateAlbum(false);
                      setEditingAlbumId(null);
                      setConfirmDeleteAlbumId(null);
                    }}
                    aria-label="Đóng bảng quản lý Album"
                    className="p-1.5 rounded-lg border border-[#D8D1C4] bg-white text-stone-600 hover:bg-stone-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {memberAlbums.length === 0 ? (
                <p className="text-xs text-stone-500 italic bg-white border border-dashed border-[#DFD8CA] rounded-lg px-3 py-3">
                  Chưa có Album nào. Nhấn &ldquo;Tạo Album mới&rdquo; để phân nhóm ảnh kỷ niệm.
                </p>
              ) : (
                <div className="divide-y divide-[#EFECE4] rounded-lg border border-[#E6E1D6] bg-white overflow-hidden">
                  {memberAlbums.map((alb) => {
                    const cnt = memberMedia.filter((m) => m.albumId === alb.id).length;
                    const manageable = canManageAlbum(alb);
                    const isForeign = Boolean(alb.memberId && alb.memberId !== member.id);
                    const visText =
                      alb.visibility === 'public'
                        ? 'Công khai'
                        : alb.visibility === 'private'
                          ? 'Riêng tư'
                          : 'Gia đình (5 đời)';
                    return (
                      <div
                        key={alb.id}
                        className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedAlbumId(alb.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer group"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-stone-900 group-hover:text-emerald-900 truncate">
                              {formatAlbumLabel(alb)}
                            </span>
                            <span className="text-[11px] text-stone-500 tabular-nums">({cnt} ảnh)</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                alb.visibility === 'private'
                                  ? 'bg-rose-50 text-rose-800 border border-rose-200/70'
                                  : alb.visibility === 'public'
                                    ? 'bg-emerald-50 text-emerald-900 border border-emerald-200/70'
                                    : 'bg-sky-50 text-sky-900 border border-sky-200/70'
                              }`}
                            >
                              {visText}
                            </span>
                            {isForeign && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] bg-stone-100 text-stone-600">
                                Ảnh được gắn tên
                              </span>
                            )}
                          </div>
                          {alb.description && (
                            <p className="text-[11px] text-stone-500 mt-0.5 line-clamp-1">
                              {alb.description}
                            </p>
                          )}
                        </button>

                        {manageable && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditAlbumForm(alb)}
                              aria-label={`Sửa Album ${alb.title}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-stone-700 hover:bg-white text-[11px] font-medium cursor-pointer"
                            >
                              <Pencil className="w-3 h-3 text-emerald-900" aria-hidden="true" />
                              <span>Sửa</span>
                            </button>
                            {onDeleteAlbum &&
                              (confirmDeleteAlbumId === alb.id ? (
                                <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-2 py-0.5">
                                  <button
                                    type="button"
                                    disabled={deletingAlbumBusy}
                                    onClick={() => void handleConfirmDeleteAlbum(alb)}
                                    className="px-2 py-0.5 rounded bg-rose-700 text-white text-[11px] font-semibold hover:bg-rose-800 disabled:opacity-60 cursor-pointer"
                                  >
                                    {deletingAlbumBusy ? '...' : 'Xóa'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteAlbumId(null)}
                                    className="text-[11px] text-stone-600 hover:underline px-1 cursor-pointer"
                                  >
                                    Hủy
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  aria-label={`Xóa Album ${alb.title}`}
                                  onClick={() => setConfirmDeleteAlbumId(alb.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-medium cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                                  <span>Xóa</span>
                                </button>
                              ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Create / Edit Personal Album Form */}
          {canSelfManage && showCreateAlbum && onSaveAlbum && (
            <form
              onSubmit={handleSavePersonalAlbum}
              className="rounded-xl border border-emerald-900/25 bg-[#FAF8F4] p-3.5 sm:p-4 space-y-3 no-print"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-emerald-950">
                  {editingAlbumId ? 'Chỉnh sửa Album' : 'Tạo Album cá nhân mới'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateAlbum(false);
                    setEditingAlbumId(null);
                    setAlbumFormError(null);
                  }}
                  className="text-xs text-stone-500 hover:text-stone-800 cursor-pointer"
                >
                  Đóng
                </button>
              </div>
              {albumFormError && (
                <p className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {albumFormError}
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-5 space-y-1">
                  <label htmlFor="personal-album-title" className="block text-xs font-medium text-stone-700">
                    Tên Album *
                  </label>
                  <input
                    id="personal-album-title"
                    type="text"
                    required
                    value={newAlbumTitle}
                    onChange={(e) => {
                      setNewAlbumTitle(e.target.value);
                      if (albumFormError) setAlbumFormError(null);
                    }}
                    placeholder="VD: Ảnh gia đình 2026, Kỷ niệm thời trẻ..."
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm"
                  />
                </div>
                <div className="sm:col-span-4 space-y-1">
                  <label htmlFor="personal-album-desc" className="block text-xs font-medium text-stone-700">
                    Mô tả ngắn (tùy chọn)
                  </label>
                  <input
                    id="personal-album-desc"
                    type="text"
                    value={newAlbumDesc}
                    onChange={(e) => setNewAlbumDesc(e.target.value)}
                    placeholder="Ghi chú dịp chụp, địa điểm..."
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm"
                  />
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <label htmlFor="personal-album-vis" className="block text-xs font-medium text-stone-700">
                    Quyền xem Album
                  </label>
                  <select
                    id="personal-album-vis"
                    value={newAlbumVis}
                    onChange={(e) => setNewAlbumVis(e.target.value as MediaVisibility)}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                  >
                    <option value="public">Công khai</option>
                    <option value="members">Gia đình (5 đời)</option>
                    <option value="private">Riêng tư</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateAlbum(false);
                    setEditingAlbumId(null);
                    setAlbumFormError(null);
                  }}
                  className="min-h-[36px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={albumSaving}
                  className="min-h-[36px] px-4 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  {albumSaving
                    ? 'Đang lưu...'
                    : editingAlbumId
                      ? 'Lưu thay đổi'
                      : 'Tạo Album'}
                </button>
              </div>
            </form>
          )}

          {/* Compact Filter Strip: Mobile Selects + Quick Edit/Delete on selected Album; Chips + Segmented on Desktop */}
          {(() => {
            const activeAlbumObj =
              selectedAlbumId !== 'all'
                ? memberAlbums.find((a) => a.id === selectedAlbumId)
                : undefined;
            const canEditActiveAlbum = Boolean(activeAlbumObj && canManageAlbum(activeAlbumObj));
            return (
              <div className="sm:hidden space-y-2 no-print">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Lọc theo Album cá nhân"
                    value={selectedAlbumId}
                    onChange={(e) => {
                      setSelectedAlbumId(e.target.value);
                      setConfirmDeleteAlbumId(null);
                    }}
                    className="min-h-[36px] px-2.5 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-medium text-stone-800 truncate"
                  >
                    <option value="all">Album: Tất cả ({nonAvatarMemberMediaCount})</option>
                    {memberAlbums.map((alb) => {
                      const cnt = memberMedia.filter((m) => m.albumId === alb.id).length;
                      return (
                        <option key={alb.id} value={alb.id}>
                          {formatAlbumLabel(alb)} ({cnt})
                        </option>
                      );
                    })}
                  </select>
                  <select
                    aria-label="Lọc theo loại tư liệu"
                    value={mediaFilterType}
                    onChange={(e) =>
                      setMediaFilterType(
                        e.target.value as 'all' | 'image' | 'video' | 'document' | 'avatar'
                      )
                    }
                    className="min-h-[36px] px-2.5 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-medium text-stone-800"
                  >
                    <option value="all">Loại: Tất cả</option>
                    <option value="image">Chỉ xem Ảnh</option>
                    <option value="video">Chỉ xem Video</option>
                    <option value="document">Chỉ xem Tài liệu</option>
                    {personalAvatarIdSet.size > 0 && (
                      <option value="avatar">Ảnh đại diện ({personalAvatarIdSet.size})</option>
                    )}
                  </select>
                </div>

                {activeAlbumObj && canEditActiveAlbum && onSaveAlbum && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] px-2.5 py-1.5 text-xs">
                    <span className="truncate font-medium text-stone-700">
                      Album: <strong>{activeAlbumObj.title}</strong>
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditAlbumForm(activeAlbumObj)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D8D1C4] bg-white text-[11px] font-medium text-stone-800 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3 text-emerald-900" aria-hidden="true" />
                        <span>Sửa</span>
                      </button>
                      {onDeleteAlbum &&
                        (confirmDeleteAlbumId === activeAlbumObj.id ? (
                          <>
                            <button
                              type="button"
                              disabled={deletingAlbumBusy}
                              onClick={() => void handleConfirmDeleteAlbum(activeAlbumObj)}
                              className="px-2 py-1 rounded bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Xác nhận xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAlbumId(null)}
                              className="px-1.5 py-1 text-[11px] text-stone-600 cursor-pointer"
                            >
                              Hủy
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAlbumId(activeAlbumObj.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-200 bg-white text-[11px] font-medium text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                            <span>Xóa</span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          <div className="hidden sm:flex flex-wrap items-center justify-between gap-2.5 no-print">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 max-w-full">
              <button
                type="button"
                onClick={() => setSelectedAlbumId('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                  selectedAlbumId === 'all'
                    ? 'bg-emerald-900 text-white'
                    : 'bg-[#FAF8F4] border border-[#E6E1D6] text-stone-700 hover:bg-stone-100'
                }`}
              >
                Tất cả ({nonAvatarMemberMediaCount})
              </button>
              {memberAlbums.map((alb) => {
                const cnt = memberMedia.filter((m) => m.albumId === alb.id).length;
                const active = selectedAlbumId === alb.id;
                const manageable = canManageAlbum(alb);
                return (
                  <div key={alb.id} className="inline-flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAlbumId(alb.id);
                        setConfirmDeleteAlbumId(null);
                      }}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-emerald-900 text-white'
                          : 'bg-[#FAF8F4] border border-[#E6E1D6] text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      <FolderOpen className="w-3 h-3 opacity-80" aria-hidden="true" />
                      <span>
                        {formatAlbumLabel(alb)} ({cnt})
                      </span>
                    </button>
                    {manageable && active && onSaveAlbum && (
                      <button
                        type="button"
                        aria-label={`Sửa album ${alb.title}`}
                        title="Đổi tên / Chỉnh quyền xem Album"
                        onClick={() => openEditAlbumForm(alb)}
                        className="p-1.5 rounded border border-[#D8D1C4] bg-white text-emerald-900 hover:bg-emerald-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {manageable && onDeleteAlbum && active && (
                      confirmDeleteAlbumId === alb.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingAlbumBusy}
                            onClick={() => void handleConfirmDeleteAlbum(alb)}
                            className="px-2 py-1 rounded bg-rose-700 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            Xóa
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAlbumId(null)}
                            className="px-1.5 py-1 rounded border border-[#D8D1C4] bg-white text-stone-600 text-[10px] cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Xóa album ${alb.title}`}
                          title="Xóa Album (giữ nguyên ảnh)"
                          onClick={() => setConfirmDeleteAlbumId(alb.id)}
                          className="p-1.5 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                );
              })}
            </div>

            <div className="inline-flex flex-wrap rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] p-0.5 text-xs font-medium shrink-0">
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'image', label: 'Ảnh' },
                  { id: 'video', label: 'Video' },
                  { id: 'document', label: 'Tài liệu' },
                  ...(personalAvatarIdSet.size > 0
                    ? [
                        {
                          id: 'avatar' as const,
                          label: `Ảnh đại diện (${personalAvatarIdSet.size})`,
                        },
                      ]
                    : []),
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMediaFilterType(t.id)}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    mediaFilterType === t.id ? 'bg-white text-emerald-900 shadow-xs' : 'text-stone-600'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Search & Sort bar for personal Kho ảnh */}
          {memberMedia.length > 0 && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 no-print">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={mediaSearch}
                  onChange={(e) => setMediaSearch(e.target.value)}
                  placeholder="Tìm nhanh theo tiêu đề, chú thích, năm chụp..."
                  aria-label="Tìm tư liệu trong kho ảnh cá nhân"
                  className="w-full min-h-[36px] pl-8 pr-3 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-emerald-900 focus:bg-white"
                />
              </div>
              <div className="inline-flex items-center gap-1.5 shrink-0">
                <ArrowUpDown className="w-3.5 h-3.5 text-stone-500 shrink-0" aria-hidden="true" />
                <select
                  aria-label="Sắp xếp tư liệu"
                  value={mediaSortMode}
                  onChange={(e) => setMediaSortMode(e.target.value as MediaSortMode)}
                  className="min-h-[36px] flex-1 sm:flex-none px-2.5 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-medium text-stone-800"
                >
                  <option value="newest">Mới thêm gần đây</option>
                  <option value="year_desc">Năm chụp: Mới → Cũ</option>
                  <option value="year_asc">Năm chụp: Cũ → Mới</option>
                  <option value="people">Nhiều người gắn nhất</option>
                  <option value="oldest">Cũ nhất trước</option>
                </select>
              </div>
            </div>
          )}

          {/* Personal Media Grid */}
          {filteredMemberMedia.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DFD8CA] bg-[#FAF8F4] p-8 sm:p-10 text-center space-y-2">
              <ImageIcon className="w-8 h-8 text-stone-400 mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-stone-700">
                {mediaSearch.trim()
                  ? `Không tìm thấy tư liệu khớp "${mediaSearch.trim()}".`
                  : 'Chưa có tư liệu nào trong mục này.'}
              </p>
              {mediaSearch.trim() ? (
                <button
                  type="button"
                  onClick={() => setMediaSearch('')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Xóa từ khóa tìm kiếm
                </button>
              ) : (
                canSelfManage &&
                onQuickAttachMedia && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMedia(null);
                      setMediaModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Tải ảnh / Thêm tư liệu đầu tiên</span>
                  </button>
                )
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleMemberMedia.map((item) => {
                  const doc = isDocumentMedia(item);
                  const video = isVideoMedia(item);
                  const thumb = getMediaThumbnailUrl(item, storageConfig?.r2PublicBaseUrl);
                  const isBroken = brokenThumbIds.has(item.id);
                  const pinCount = parseFaceTags(item.faceTagsJson).length;
                  const alb = memberAlbums.find((a) => a.id === item.albumId);
                  const isAvItem = personalAvatarIdSet.has(item.id);

                  return (
                    <article
                      key={item.id}
                      className="bg-white border border-[#E6E1D6] rounded-xl overflow-visible flex flex-col hover:border-emerald-900/50 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setLightboxStartSlideshow(false);
                          setLightboxId(item.id);
                        }}
                        className="relative aspect-4/3 rounded-t-xl bg-stone-900 overflow-hidden group cursor-pointer"
                      >
                        {doc ? (
                          <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-[#FAF6ED] text-amber-900">
                            <FileText className="w-8 h-8 mb-1.5" aria-hidden="true" />
                            <span className="text-xs font-semibold">
                              {formatDocCategoryLabel(item.docCategory)}
                            </span>
                          </div>
                        ) : thumb && !isBroken ? (
                          <img
                            src={thumb}
                            alt={item.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() => {
                              setBrokenThumbIds((prev) => {
                                if (prev.has(item.id)) return prev;
                                const next = new Set(prev);
                                next.add(item.id);
                                return next;
                              });
                            }}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : isBroken ? (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-stone-800 text-stone-300 px-4 text-center">
                            <AlertTriangle className="w-6 h-6 text-amber-400" aria-hidden="true" />
                            <span className="text-[11px] font-medium">
                              Chạm để xem hoặc kiểm tra nguồn ảnh
                            </span>
                          </div>
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-stone-900 text-amber-300">
                            <Film className="w-8 h-8" aria-hidden="true" />
                          </div>
                        )}

                        {video && (
                          <span className="absolute inset-0 flex items-center justify-center bg-stone-950/25">
                            <span className="w-11 h-11 rounded-full bg-amber-900/95 text-white flex items-center justify-center shadow-lg">
                              <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
                            </span>
                          </span>
                        )}

                        {!video && !doc && pinCount > 0 && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-stone-950/75 text-white text-[11px] font-medium inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-amber-300" aria-hidden="true" />
                            <span>{pinCount} người</span>
                          </span>
                        )}

                        {item.yearTaken && (
                          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-stone-950/75 text-white text-[11px] font-mono">
                            {item.yearTaken}
                          </span>
                        )}
                      </button>

                      <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 ${
                                  item.visibility === 'private'
                                    ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                    : item.visibility === 'members'
                                      ? 'bg-sky-50 text-sky-900 border border-sky-200'
                                      : 'bg-stone-100 text-stone-600'
                                }`}
                              >
                                {item.visibility === 'private' ? (
                                  <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                                ) : item.visibility === 'members' ? (
                                  <Users className="w-2.5 h-2.5" aria-hidden="true" />
                                ) : (
                                  <Globe className="w-2.5 h-2.5" aria-hidden="true" />
                                )}
                                <span>{VISIBILITY_LABELS[item.visibility ?? 'public']}</span>
                              </span>
                              {alb && (
                                <span className="text-[11px] font-medium text-amber-900 truncate">
                                  {alb.title}
                                </span>
                              )}
                            </div>

                            <MediaCardActionMenu
                              item={item}
                              canEdit={canSelfManage}
                              isAvatar={isAvItem}
                              r2PublicBaseUrl={storageConfig?.r2PublicBaseUrl}
                              onEdit={
                                onQuickAttachMedia
                                  ? (it) => {
                                      setEditingMedia(it);
                                      setMediaModalOpen(true);
                                    }
                                  : undefined
                              }
                              onDelete={onDeleteMedia}
                              onChangeVisibility={
                                onQuickAttachMedia
                                  ? async (it, vis) => {
                                      await onQuickAttachMedia({ ...it, visibility: vis });
                                    }
                                  : undefined
                              }
                              onToggleAvatarType={
                                onQuickAttachMedia
                                  ? async (it, markAsAvatar) => {
                                      await onQuickAttachMedia({
                                        ...it,
                                        photoType: markAsAvatar ? 'DaiDien' : 'GiaDinh',
                                        visibility: markAsAvatar
                                          ? 'private'
                                          : it.visibility === 'private'
                                            ? 'members'
                                            : it.visibility,
                                      });
                                      setMediaFeedback(
                                        markAsAvatar
                                          ? `Đã chuyển "${it.title}" vào nhóm Ảnh đại diện (Riêng tư).`
                                          : `Đã đưa "${it.title}" về ảnh kỷ niệm.`
                                      );
                                    }
                                  : undefined
                              }
                              onSetAsAvatar={
                                onQuickChangePhoto
                                  ? async (it) => {
                                      await onQuickChangePhoto(member.id, 'avatar', it.url, false);
                                      setMediaFeedback(`Đã đặt "${it.title}" làm ảnh đại diện.`);
                                    }
                                  : undefined
                              }
                              onSetAsCover={
                                onQuickChangePhoto
                                  ? async (it) => {
                                      await onQuickChangePhoto(member.id, 'cover', it.url, false);
                                      setMediaFeedback(`Đã đặt "${it.title}" làm ảnh bìa hồ sơ.`);
                                    }
                                  : undefined
                              }
                              onFeedback={(msg) => setMediaFeedback(msg)}
                            />
                          </div>
                          <p className="font-serif text-sm font-semibold text-stone-900 line-clamp-1">
                            {item.title}
                          </p>
                          {item.caption && (
                            <p className="text-xs text-stone-600 line-clamp-2">{item.caption}</p>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {filteredMemberMedia.length > visibleMemberMedia.length && (
                <div className="flex justify-center pt-1 no-print">
                  <button
                    type="button"
                    onClick={() => setMediaVisibleLimit((n) => n + 24)}
                    className="min-h-[38px] px-5 py-2 rounded-xl border border-[#D8D1C4] bg-[#FAF8F4] hover:bg-white text-xs font-semibold text-stone-800 cursor-pointer"
                  >
                    Xem thêm tư liệu (còn {filteredMemberMedia.length - visibleMemberMedia.length})
                  </button>
                </div>
              )}
            </div>
          )}
      </section>

      {/* ================================================================= */}
      {/* UNIFIED 4-TIER EDIT PROFILE MODAL (SYNCED WITH ADD MEMBER SCHEMA) */}
      {/* ================================================================= */}
      {showEditModal && canSelfManage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Chỉnh sửa hồ sơ ${member.fullName}`}
          className="fixed inset-0 mt-0! z-70 bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5 no-print"
        >
          <div className="bg-white border border-[#DFD8CA] rounded-2xl w-full max-w-[740px] max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3 border-b border-[#EFECE4] bg-[#FAF8F4] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="font-serif text-lg sm:text-xl font-semibold text-stone-900 truncate">
                    Chỉnh sửa hồ sơ · {member.fullName}
                  </h3>
                  <span className="text-[11px] font-mono text-stone-500 shrink-0 hidden sm:inline">
                    {member.id} · v{member.version ?? 1}
                  </span>
                </div>
                <p className="text-xs text-stone-500 truncate mt-0.5">
                  {editFocusSection === 'pii'
                    ? 'Đang mở phân khu Liên hệ riêng tư (SĐT, Zalo, Email, CCCD)'
                    : editFocusSection === 'extended'
                      ? 'Đang mở Thông tin lý lịch & mở rộng'
                      : 'Hỗ trợ nhập song song Dương lịch & Âm lịch · Tự động đồng bộ gia phả'}
                  {isEditDirty ? ' · Có thay đổi chưa lưu' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={requestCloseEditModal}
                aria-label="Đóng cửa sổ sửa hồ sơ"
                className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-stone-600 hover:bg-stone-200/70 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              ref={editFormScrollRef}
              id="profile-comprehensive-edit-form"
              onSubmit={handleSaveProfileModal}
              noValidate
              className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3.5"
            >
              {/* Smart Version Conflict Resolution Banner */}
              {versionConflict && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2.5 text-xs text-amber-950"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-1 min-w-0">
                      <p className="font-semibold text-amber-950">
                        Hồ sơ vừa được cập nhật trên máy chủ (v{versionConflict.actualVersion} so với bản bạn mở v{versionConflict.expectedVersion})
                      </p>
                      <p className="text-amber-900/90 leading-relaxed">
                        Bạn có thể tải lại phiên bản mới nhất để tránh mất chỉnh sửa từ người khác, hoặc chọn ghi đè bằng nội dung bạn đang nhập.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-6">
                    <button
                      type="button"
                      disabled={reloadingLatest || modalSaving}
                      onClick={() => void handleReloadLatestForConflict()}
                      className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-lg bg-amber-900 text-white text-xs font-semibold hover:bg-amber-800 disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${reloadingLatest ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{reloadingLatest ? 'Đang tải bản mới nhất...' : 'Tải lại bản mới nhất'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={reloadingLatest || modalSaving}
                      onClick={() => void submitProfileModal({ forceOverwrite: true })}
                      className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-lg border border-amber-900/35 bg-white text-amber-950 text-xs font-semibold hover:bg-amber-100/60 disabled:opacity-60 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Vẫn lưu bản của tôi (Ghi đè)</span>
                    </button>
                  </div>
                </div>
              )}

              {modalNotice && !versionConflict && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-900 flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{modalNotice}</span>
                </div>
              )}

              {/* Avatar & Cover Picker (with Clear buttons) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[#EFECE4] bg-[#FAF8F4] p-3">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MemberAvatar
                      member={{ ...member, photoUrl: draftPhotoUrl || undefined }}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-900">Ảnh đại diện</p>
                      <p className="text-[11px] text-stone-500 truncate">
                        {draftPhotoUrl ? 'Đã gắn ảnh đại diện' : 'Chưa có ảnh đại diện'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoPickerState({ open: true, target: 'avatar', mode: 'modalDraft' })
                      }
                      className="min-h-[34px] px-2.5 py-1.5 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-800 hover:bg-stone-50 cursor-pointer"
                    >
                      Đổi ảnh
                    </button>
                    {draftPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setDraftPhotoUrl('')}
                        title="Gỡ ảnh đại diện"
                        className="min-h-[34px] px-2 py-1.5 rounded-lg border border-rose-200 bg-white text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        Gỡ
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={draftCoverUrl || coverImage}
                      alt="Ảnh bìa"
                      className="w-14 h-10 rounded-lg object-cover border border-[#D8D1C4] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-900">Ảnh bìa</p>
                      <p className="text-[11px] text-stone-500 truncate">
                        {draftCoverUrl ? 'Ảnh bìa tùy chỉnh' : 'Đang dùng ảnh bìa mặc định'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoPickerState({ open: true, target: 'cover', mode: 'modalDraft' })
                      }
                      className="min-h-[34px] px-2.5 py-1.5 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-800 hover:bg-stone-50 cursor-pointer"
                    >
                      Đổi bìa
                    </button>
                    {draftCoverUrl && (
                      <button
                        type="button"
                        onClick={() => setDraftCoverUrl('')}
                        title="Gỡ ảnh bìa tùy chỉnh"
                        className="min-h-[34px] px-2 py-1.5 rounded-lg border border-rose-200 bg-white text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        Gỡ
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* TIER 1: THÔNG TIN CHÍNH */}
              <div
                id="profile-edit-sec-core"
                className="rounded-xl border border-[#E6E1D6] bg-white p-4 space-y-3.5 text-xs"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-950">
                  1. Thông tin chính
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                  <label className="sm:col-span-4 space-y-1">
                    <span className="font-medium text-stone-700">Họ và tên *</span>
                    <input
                      type="text"
                      required
                      value={draftFullName}
                      onChange={(e) => {
                        setDraftFullName(e.target.value);
                        if (modalFieldErrors.fullName) {
                          setModalFieldErrors((prev) => {
                            const next = { ...prev };
                            delete next.fullName;
                            return next;
                          });
                        }
                      }}
                      className={`w-full min-h-[38px] px-3 rounded-lg border text-sm ${
                        modalFieldErrors.fullName ? 'border-rose-400 bg-rose-50/40' : 'border-[#D8D1C4]'
                      }`}
                    />
                    {modalFieldErrors.fullName && (
                      <p className="text-[11px] text-rose-700">{modalFieldErrors.fullName}</p>
                    )}
                  </label>

                  <label className="sm:col-span-2 space-y-1">
                    <span className="font-medium text-stone-700">Giới tính</span>
                    <select
                      value={draftGender}
                      onChange={(e) => setDraftGender(e.target.value as 'male' | 'female')}
                      className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm"
                    >
                      <option value="male">Nam</option>
                      <option value="female">Nữ</option>
                    </select>
                  </label>
                </div>

                {/* Unified Smart Thế hệ & Chi nhánh (synchronized with AdminPortalModal, no conflicting Đời ghi đè) */}
                <div className="rounded-xl border border-emerald-900/15 bg-[#FAF8F4] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-semibold text-emerald-950">Thế hệ &amp; Chi nhánh</span>
                      {editLiveInference.hasLinkedSource && !manualGenOverride ? (
                        <span className="text-[11px] text-emerald-800">
                          · Tự nhận diện {editLiveInference.sourceDescription}
                        </span>
                      ) : manualGenOverride ? (
                        <span className="text-[11px] text-amber-800 font-medium">
                          · Đang chỉnh tay{isManagerOrAdmin ? ' (ghi đè Đời)' : ''}
                        </span>
                      ) : (
                        <span className="text-[11px] text-stone-500">· Chưa có liên kết Cha/Mẹ/Con</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {editLiveInference.hasLinkedSource &&
                        !manualGenOverride &&
                        ((editLiveInference.suggestedGeneration &&
                          Number(draftGeneration) !== editLiveInference.suggestedGeneration) ||
                          (editLiveInference.suggestedBranch &&
                            draftBranch.trim() !== editLiveInference.suggestedBranch)) && (
                          <button
                            type="button"
                            onClick={handleRestoreAutoLineage}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-emerald-900/25 bg-emerald-50 text-emerald-900 text-[11px] font-medium hover:bg-emerald-100 cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3" aria-hidden="true" />
                            <span>
                              Đồng bộ gợi ý (Đời {editLiveInference.suggestedGeneration}
                              {editLiveInference.suggestedBranch
                                ? ` · ${editLiveInference.suggestedBranch}`
                                : ''}
                              )
                            </span>
                          </button>
                        )}
                      {editLiveInference.hasLinkedSource && !manualGenOverride ? (
                        <button
                          type="button"
                          onClick={() => setManualGenOverride(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#D8D1C4] bg-white text-stone-700 text-[11px] font-medium hover:bg-stone-50 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" aria-hidden="true" />
                          <span>Chỉnh tay</span>
                        </button>
                      ) : editLiveInference.hasLinkedSource && manualGenOverride ? (
                        <button
                          type="button"
                          onClick={handleRestoreAutoLineage}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-900/25 bg-white text-emerald-900 text-[11px] font-medium hover:bg-emerald-50 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Khôi phục tự động</span>
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {!manualGenOverride && editLiveInference.hasLinkedSource ? (
                    <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
                      <div className="sm:col-span-4 rounded-lg border border-[#E6E1D6] bg-white px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        <div>
                          <span className="text-stone-500">Đời thứ: </span>
                          <span className="font-semibold text-stone-900 tabular-nums">
                            Đời {draftGeneration || editLiveInference.suggestedGeneration || member.generation}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-stone-500">Chi nhánh: </span>
                          <span className="font-semibold text-stone-900">
                            {draftBranch.trim() || editLiveInference.suggestedBranch || 'Đinh Xuân'}
                          </span>
                        </div>
                      </div>
                      <label className="sm:col-span-2 space-y-1">
                        <span className="font-medium text-stone-700">Con thứ mấy</span>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={draftBirthOrder}
                          onChange={(e) => setDraftBirthOrder(e.target.value)}
                          placeholder="VD: 1, 2..."
                          className={`w-full min-h-[38px] px-3 rounded-lg border bg-white text-sm tabular-nums ${
                            modalFieldErrors.birthOrder ? 'border-rose-400 bg-rose-50/40' : 'border-[#D8D1C4]'
                          }`}
                        />
                        {modalFieldErrors.birthOrder && (
                          <p className="text-[11px] text-rose-700">{modalFieldErrors.birthOrder}</p>
                        )}
                      </label>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                      <label className="sm:col-span-2 space-y-1">
                        <span className="font-medium text-stone-700">Đời thứ (1–30) *</span>
                        <input
                          type="number"
                          min={1}
                          max={30}
                          value={draftGeneration}
                          onChange={(e) => {
                            setDraftGeneration(e.target.value);
                            if (modalFieldErrors.generation) {
                              setModalFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next.generation;
                                return next;
                              });
                            }
                          }}
                          className={`w-full min-h-[38px] px-3 rounded-lg border bg-white text-sm tabular-nums ${
                            modalFieldErrors.generation ? 'border-rose-400 bg-rose-50/40' : 'border-[#D8D1C4]'
                          }`}
                        />
                        {modalFieldErrors.generation && (
                          <p className="text-[11px] text-rose-700">{modalFieldErrors.generation}</p>
                        )}
                      </label>
                      <label className="sm:col-span-2 space-y-1">
                        <span className="font-medium text-stone-700">Chi nhánh *</span>
                        <input
                          type="text"
                          list="profile-branch-suggestions"
                          value={draftBranch}
                          onChange={(e) => {
                            setDraftBranch(e.target.value);
                            setManualBranchTouched(true);
                            if (modalFieldErrors.branch) {
                              setModalFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next.branch;
                                return next;
                              });
                            }
                          }}
                          placeholder="VD: Đinh Xuân, Chi 2..."
                          className={`w-full min-h-[38px] px-3 rounded-lg border bg-white text-sm ${
                            modalFieldErrors.branch ? 'border-rose-400 bg-rose-50/40' : 'border-[#D8D1C4]'
                          }`}
                        />
                        <datalist id="profile-branch-suggestions">
                          {branchSuggestions.map((b) => (
                            <option key={b} value={b} />
                          ))}
                        </datalist>
                        {modalFieldErrors.branch && (
                          <p className="text-[11px] text-rose-700">{modalFieldErrors.branch}</p>
                        )}
                      </label>
                      <label className="sm:col-span-2 space-y-1">
                        <span className="font-medium text-stone-700">Con thứ mấy</span>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={draftBirthOrder}
                          onChange={(e) => setDraftBirthOrder(e.target.value)}
                          placeholder="VD: 1, 2..."
                          className={`w-full min-h-[38px] px-3 rounded-lg border bg-white text-sm tabular-nums ${
                            modalFieldErrors.birthOrder ? 'border-rose-400 bg-rose-50/40' : 'border-[#D8D1C4]'
                          }`}
                        />
                        {modalFieldErrors.birthOrder && (
                          <p className="text-[11px] text-rose-700">{modalFieldErrors.birthOrder}</p>
                        )}
                      </label>
                    </div>
                  )}
                </div>

                {/* Quick Parent Links (Cha / Mẹ) directly in Edit Modal for authorized editors */}
                {canEditDirectly && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1.5">
                      <SearchableMemberPicker
                        id="profile-edit-father"
                        label="Cha (Liên kết nhanh)"
                        placeholder="Chọn hoặc tìm Cha theo tên, năm sinh..."
                        members={members}
                        marriages={marriages}
                        selectedId={draftFatherId}
                        onSelect={handleDraftFatherChange}
                        gender="male"
                        excludeIds={[member.id, ...(draftMotherId ? [draftMotherId] : [])]}
                        relationContext={{
                          role: 'father',
                          subjectId: member.id,
                          subjectFullName: draftFullName || member.fullName,
                          subjectSurnameOverride: member.surnameOverride,
                          subjectGender: draftGender,
                          subjectGeneration: Number(draftGeneration) || member.generation,
                          subjectBirthYear:
                            parseFlexibleDateInput(draftBirthInput).year ?? member.birthYear,
                          subjectBranch: draftBranch || member.branch,
                          subjectFatherId: draftFatherId || undefined,
                          subjectMotherId: draftMotherId || undefined,
                          subjectSpouseIds: marriageInfos.map((info) => info.spouse.id),
                          subjectChildIds: children.map((c) => c.id),
                        }}
                      />
                      {draftFatherId && (
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-stone-500">Quan hệ:</span>
                          <select
                            aria-label="Loại quan hệ với Cha"
                            value={draftFatherRelation}
                            onChange={(e) =>
                              setDraftFatherRelation(e.target.value as ParentRelationType)
                            }
                            className="min-h-[30px] px-2 rounded-md border border-[#D8D1C4] bg-white text-[11.5px] text-stone-800"
                          >
                            <option value="ruot">Cha ruột</option>
                            <option value="nuoi">Cha nuôi</option>
                            <option value="ke">Cha dượng / kế</option>
                            <option value="rieng">Con riêng</option>
                          </select>
                        </div>
                      )}
                      {!draftFatherId &&
                        editLiveInference.suggestedFatherId &&
                        editLiveInference.suggestedFatherName && (
                          <button
                            type="button"
                            onClick={() =>
                              handleDraftFatherChange(editLiveInference.suggestedFatherId!)
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-emerald-900 font-medium hover:underline cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3" aria-hidden="true" />
                            <span>Gợi ý Cha (chồng của Mẹ): {editLiveInference.suggestedFatherName}</span>
                          </button>
                        )}
                      {modalFieldErrors.fatherId && (
                        <p className="text-[11px] text-rose-700">{modalFieldErrors.fatherId}</p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <SearchableMemberPicker
                        id="profile-edit-mother"
                        label="Mẹ (Liên kết nhanh)"
                        placeholder="Chọn hoặc tìm Mẹ theo tên, năm sinh..."
                        members={members}
                        marriages={marriages}
                        selectedId={draftMotherId}
                        onSelect={handleDraftMotherChange}
                        gender="female"
                        excludeIds={[member.id, ...(draftFatherId ? [draftFatherId] : [])]}
                        relationContext={{
                          role: 'mother',
                          subjectId: member.id,
                          subjectFullName: draftFullName || member.fullName,
                          subjectSurnameOverride: member.surnameOverride,
                          subjectGender: draftGender,
                          subjectGeneration: Number(draftGeneration) || member.generation,
                          subjectBirthYear:
                            parseFlexibleDateInput(draftBirthInput).year ?? member.birthYear,
                          subjectBranch: draftBranch || member.branch,
                          subjectFatherId: draftFatherId || undefined,
                          subjectMotherId: draftMotherId || undefined,
                          subjectSpouseIds: marriageInfos.map((info) => info.spouse.id),
                          subjectChildIds: children.map((c) => c.id),
                        }}
                      />
                      {draftMotherId && (
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-stone-500">Quan hệ:</span>
                          <select
                            aria-label="Loại quan hệ với Mẹ"
                            value={draftMotherRelation}
                            onChange={(e) =>
                              setDraftMotherRelation(e.target.value as ParentRelationType)
                            }
                            className="min-h-[30px] px-2 rounded-md border border-[#D8D1C4] bg-white text-[11.5px] text-stone-800"
                          >
                            <option value="ruot">Mẹ ruột</option>
                            <option value="nuoi">Mẹ nuôi</option>
                            <option value="ke">Mẹ kế</option>
                            <option value="rieng">Con riêng</option>
                          </select>
                        </div>
                      )}
                      {!draftMotherId &&
                        editLiveInference.suggestedMotherId &&
                        editLiveInference.suggestedMotherName && (
                          <button
                            type="button"
                            onClick={() =>
                              handleDraftMotherChange(editLiveInference.suggestedMotherId!)
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-emerald-900 font-medium hover:underline cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3" aria-hidden="true" />
                            <span>Gợi ý Mẹ (vợ của Cha): {editLiveInference.suggestedMotherName}</span>
                          </button>
                        )}
                      {modalFieldErrors.motherId && (
                        <p className="text-[11px] text-rose-700">{modalFieldErrors.motherId}</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Bidirectional Birth Solar & Lunar + Living Status */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3">
                  <label className="sm:col-span-4 space-y-1">
                    <span className="font-medium text-stone-700">
                      Ngày / Năm sinh (Dương)
                    </span>
                    <input
                      type="text"
                      value={draftBirthInput}
                      onChange={(e) => {
                        handleDraftBirthInputChange(e.target.value);
                        if (modalFieldErrors.birthDate || modalFieldErrors.birthYear) {
                          setModalFieldErrors((prev) => {
                            const next = { ...prev };
                            delete next.birthDate;
                            delete next.birthYear;
                            return next;
                          });
                        }
                      }}
                      placeholder="DD/MM/YYYY hoặc 1986"
                      className={`w-full min-h-[38px] px-3 rounded-lg border text-sm ${
                        modalFieldErrors.birthDate || modalFieldErrors.birthYear
                          ? 'border-rose-400 bg-rose-50/40'
                          : 'border-[#D8D1C4]'
                      }`}
                    />
                    {(modalFieldErrors.birthDate || modalFieldErrors.birthYear) && (
                      <p className="text-[11px] text-rose-700">
                        {modalFieldErrors.birthDate || modalFieldErrors.birthYear}
                      </p>
                    )}
                  </label>

                  <div className="sm:col-span-4 space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <label htmlFor="profile-edit-birth-lunar" className="font-medium text-stone-700">
                        Ngày sinh (Âm lịch)
                      </label>
                      <label className="inline-flex items-center gap-1 text-[11px] text-stone-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftBirthLunarLeap}
                          onChange={(e) => {
                            const nextLeap = e.target.checked;
                            setDraftBirthLunarLeap(nextLeap);
                            if (draftBirthLunarInput.trim()) {
                              handleDraftBirthLunarChange(draftBirthLunarInput, nextLeap);
                            }
                          }}
                          className="w-3.5 h-3.5 accent-emerald-900"
                        />
                        <span>Nhuận</span>
                      </label>
                    </div>
                    <input
                      id="profile-edit-birth-lunar"
                      type="text"
                      value={draftBirthLunarInput}
                      onChange={(e) => {
                        handleDraftBirthLunarChange(e.target.value);
                        if (modalFieldErrors.birthLunar) {
                          setModalFieldErrors((prev) => {
                            const next = { ...prev };
                            delete next.birthLunar;
                            return next;
                          });
                        }
                      }}
                      placeholder="VD: 15/08/1940 ÂL"
                      className={`w-full min-h-[38px] px-3 rounded-lg border text-sm ${
                        modalFieldErrors.birthLunar
                          ? 'border-rose-400 bg-rose-50/40'
                          : 'border-[#D8D1C4]'
                      }`}
                    />
                    {modalFieldErrors.birthLunar && (
                      <p className="text-[11px] text-rose-700">{modalFieldErrors.birthLunar}</p>
                    )}
                  </div>

                  <div className="sm:col-span-4 flex flex-col justify-end">
                    <span className="font-medium text-stone-700 mb-1">Tình trạng</span>
                    <div className="w-full grid grid-cols-2 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] p-0.5 text-xs font-medium">
                      <button
                        type="button"
                        onClick={() => setDraftIsLiving(true)}
                        className={`min-h-[34px] rounded-md transition-colors cursor-pointer ${
                          draftIsLiving
                            ? 'bg-emerald-900 text-white font-semibold'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        Còn sống
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftIsLiving(false)}
                        className={`min-h-[34px] rounded-md transition-colors cursor-pointer ${
                          !draftIsLiving
                            ? 'bg-amber-900 text-white font-semibold'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        Đã khuất
                      </button>
                    </div>
                  </div>
                </div>

                {draftBirthLunarHint && (
                  <p className="text-[11px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-900/20 rounded-lg px-2.5 py-1 inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{draftBirthLunarHint}</span>
                  </p>
                )}

                {!draftIsLiving && (
                  <div className="pt-3 border-t border-[#F0ECE4] space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                      <label className="space-y-1">
                        <span className="font-medium text-stone-700">
                          Ngày / Năm mất (Dương lịch)
                        </span>
                        <input
                          type="text"
                          value={draftDeathInput}
                          onChange={(e) => {
                            handleDraftDeathInputChange(e.target.value);
                            if (modalFieldErrors.deathDate || modalFieldErrors.deathYear) {
                              setModalFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next.deathDate;
                                delete next.deathYear;
                                return next;
                              });
                            }
                          }}
                          placeholder="DD/MM/YYYY (tự đổi ÂL) hoặc 2018"
                          className={`w-full min-h-[38px] px-3 rounded-lg border text-sm ${
                            modalFieldErrors.deathDate || modalFieldErrors.deathYear
                              ? 'border-rose-400 bg-rose-50/40'
                              : 'border-[#D8D1C4]'
                          }`}
                        />
                        {(modalFieldErrors.deathDate || modalFieldErrors.deathYear) && (
                          <p className="text-[11px] text-rose-700">
                            {modalFieldErrors.deathDate || modalFieldErrors.deathYear}
                          </p>
                        )}
                      </label>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="profile-edit-death-lunar" className="font-medium text-stone-700">
                            Ngày mất / Giỗ (Âm lịch)
                          </label>
                          <label className="inline-flex items-center gap-1 text-[11px] text-stone-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draftIsLunarLeapDeath}
                              onChange={(e) => {
                                const nextLeap = e.target.checked;
                                setDraftIsLunarLeapDeath(nextLeap);
                                if (draftLunarMemorial.trim()) {
                                  handleDraftDeathLunarChange(draftLunarMemorial, nextLeap);
                                }
                              }}
                              className="w-3.5 h-3.5 accent-emerald-900"
                            />
                            <span>Nhuận</span>
                          </label>
                        </div>
                        <input
                          id="profile-edit-death-lunar"
                          type="text"
                          value={draftLunarMemorial}
                          onChange={(e) => {
                            handleDraftDeathLunarChange(e.target.value);
                            if (modalFieldErrors.lunarMemorialDate) {
                              setModalFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next.lunarMemorialDate;
                                return next;
                              });
                            }
                          }}
                          placeholder="VD: 10/07 ÂL hoặc 10/07/2018 ÂL"
                          className={`w-full min-h-[38px] px-3 rounded-lg border text-sm ${
                            modalFieldErrors.lunarMemorialDate
                              ? 'border-rose-400 bg-rose-50/40'
                              : 'border-[#D8D1C4]'
                          }`}
                        />
                        {modalFieldErrors.lunarMemorialDate && (
                          <p className="text-[11px] text-rose-700">
                            {modalFieldErrors.lunarMemorialDate}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Full-width row for Burial Place + GPS Satellite Pin button */}
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor="profile-edit-burial" className="font-medium text-stone-700">
                          Nơi an táng / Mộ phần
                        </label>
                        <button
                          type="button"
                          onClick={() => setLocationPickerTarget('burial')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-amber-800/30 bg-amber-50 text-amber-950 text-[11px] font-medium hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                        >
                          <MapPin className="w-3 h-3" aria-hidden="true" />
                          <span>Ghim GPS / Vệ tinh</span>
                        </button>
                      </div>
                      <input
                        id="profile-edit-burial"
                        type="text"
                        list="profile-burial-suggestions"
                        value={draftBurialPlace}
                        onChange={(e) => setDraftBurialPlace(e.target.value)}
                        placeholder="Tên nghĩa trang, khu mộ hoặc dán liên kết Google Maps..."
                        className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                      <datalist id="profile-burial-suggestions">
                        {burialPlaceSuggestions.map((bp) => (
                          <option key={bp} value={bp} />
                        ))}
                      </datalist>
                    </div>

                    {draftAutoLunarHint && (
                      <p className="text-[11.5px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-900/20 rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{draftAutoLunarHint}</span>
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-stone-700">
                        <input
                          type="checkbox"
                          checked={draftIsClanMemorial}
                          onChange={(e) => setDraftIsClanMemorial(e.target.checked)}
                          className="rounded border-[#D8D1C4]"
                        />
                        <span>Đưa vào Lịch Giỗ Họ chung</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* TIER 2: THÔNG TIN MỞ RỘNG (Tên tự, Học vị, Nơi ở, Tiểu sử) */}
              <div
                id="profile-edit-sec-extended"
                className="rounded-xl border border-[#E6E1D6] bg-white overflow-hidden text-xs"
              >
                <button
                  type="button"
                  onClick={() => setEditOpenExtended((p) => !p)}
                  aria-expanded={editOpenExtended}
                  className="w-full px-4 py-3 bg-[#FAF8F4] flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#F3EFE6]"
                >
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-stone-800">
                      2. Thông tin lý lịch mở rộng
                    </p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Tên húy, Tên tự/Pháp danh, Học vị, Nghề nghiệp,{' '}
                      {draftIsLiving ? 'Nơi ở hiện nay' : 'Nơi cư trú lúc sinh thời'} &amp; Tiểu sử
                    </p>
                  </div>
                  {editOpenExtended ? (
                    <ChevronUp className="w-4 h-4 text-stone-500 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
                  )}
                </button>
                {editOpenExtended && (
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#EFECE4]">
                    <label className="space-y-1">
                      <span className="font-medium text-stone-700">Tên húy / Tên gọi khác</span>
                      <input
                        type="text"
                        value={draftOtherName}
                        onChange={(e) => setDraftOtherName(e.target.value)}
                        placeholder="VD: Tên thường gọi, tên húy..."
                        className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-medium text-stone-700">Tên tự / Pháp danh</span>
                      <input
                        type="text"
                        value={draftCourtesyName}
                        onChange={(e) => setDraftCourtesyName(e.target.value)}
                        placeholder="VD: Tự Phúc An, Pháp danh Diệu Hạnh..."
                        className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-medium text-stone-700">Học vị / Chức danh</span>
                      <input
                        type="text"
                        value={draftAcademicTitle}
                        onChange={(e) => setDraftAcademicTitle(e.target.value)}
                        placeholder="VD: Kỹ sư, Thạc sĩ, Bác sĩ, Đại tá..."
                        className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-medium text-stone-700">Nghề nghiệp / Công việc</span>
                      <input
                        type="text"
                        value={draftOccupation}
                        onChange={(e) => setDraftOccupation(e.target.value)}
                        placeholder="VD: Giáo viên, Công an, Kinh doanh..."
                        className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                    </label>
                    <div className="sm:col-span-2">
                      <LivingLocationInput
                        id="profile-draft-province"
                        label={
                          draftIsLiving
                            ? 'Nơi ở hiện nay (2 cấp chuẩn 2025)'
                            : 'Nơi cư trú lúc sinh thời (tùy chọn)'
                        }
                        value={draftProvince}
                        onChange={setDraftProvince}
                        onOpenMapPicker={() => setLocationPickerTarget('living')}
                      />
                    </div>
                    <label className="space-y-1">
                      <span className="font-medium text-stone-700">Quê quán</span>
                      <input
                        type="text"
                        value={draftHometown}
                        onChange={(e) => setDraftHometown(e.target.value)}
                        placeholder="VD: Đông Kết, Khoái Châu, Hưng Yên"
                        className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-medium text-stone-700">Nơi sinh</span>
                      <input
                        type="text"
                        value={draftBirthPlace}
                        onChange={(e) => setDraftBirthPlace(e.target.value)}
                        placeholder="VD: Hưng Yên, Hà Nội..."
                        className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                    </label>
                    <label className="sm:col-span-2 space-y-1">
                      <span className="font-medium text-stone-700">Tiểu sử / Ghi chú công khai</span>
                      <textarea
                        rows={3}
                        value={draftBio}
                        onChange={(e) => setDraftBio(e.target.value)}
                        className={`w-full p-2.5 rounded-lg border text-sm ${
                          modalFieldErrors.biography ? 'border-rose-400 bg-rose-50/40' : 'border-[#D8D1C4]'
                        }`}
                      />
                      {modalFieldErrors.biography && (
                        <p className="text-[11px] text-rose-700">{modalFieldErrors.biography}</p>
                      )}
                    </label>
                    <label className="sm:col-span-2 space-y-1">
                      <span className="font-medium text-stone-700">
                        Quá trình công tác / Thành tích
                      </span>
                      <textarea
                        rows={2}
                        value={draftCareer}
                        onChange={(e) => setDraftCareer(e.target.value)}
                        className={`w-full p-2.5 rounded-lg border text-sm ${
                          modalFieldErrors.careerHistory
                            ? 'border-rose-400 bg-rose-50/40'
                            : 'border-[#D8D1C4]'
                        }`}
                      />
                      {modalFieldErrors.careerHistory && (
                        <p className="text-[11px] text-rose-700">{modalFieldErrors.careerHistory}</p>
                      )}
                    </label>
                  </div>
                )}
              </div>

              {/* TIER 3: LIÊN HỆ RIÊNG TƯ (PII BẢO MẬT) */}
              {allowPiiPanel && (
                <div
                  id="profile-edit-sec-pii"
                  className={`rounded-xl border overflow-hidden text-xs ${
                    editFocusSection === 'pii'
                      ? 'border-emerald-800/50 ring-2 ring-emerald-900/15'
                      : 'border-emerald-900/20'
                  } bg-emerald-50/35`}
                >
                  <button
                    type="button"
                    onClick={() => setEditOpenPii((p) => !p)}
                    aria-expanded={editOpenPii}
                    className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-emerald-50/70"
                  >
                    <div className="flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="font-semibold text-emerald-950 uppercase tracking-wider">
                          3. Thông tin liên hệ riêng tư (Bảo mật nội bộ)
                        </p>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          SĐT, Zalo, Email, CCCD, địa chỉ chi tiết — chỉ chủ hồ sơ &amp; BQT thấy
                        </p>
                      </div>
                    </div>
                    {editOpenPii ? (
                      <ChevronUp className="w-4 h-4 text-emerald-900 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-emerald-900 shrink-0" />
                    )}
                  </button>
                  {editOpenPii && (
                    <div className="p-4 pt-3 border-t border-emerald-900/15 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="font-medium text-stone-700">Số điện thoại</span>
                        <input
                          type="tel"
                          value={draftPhone}
                          onChange={(e) => {
                            piiDirtyRef.current = true;
                            const val = e.target.value;
                            setDraftPhone(val);
                            if (draftZaloSameAsPhone) setDraftZalo(val);
                          }}
                          placeholder="VD: 0912345678"
                          className={`w-full min-h-[38px] px-3 rounded-lg border bg-white text-sm ${
                            modalFieldErrors.phone ? 'border-rose-400' : 'border-[#D8D1C4]'
                          }`}
                        />
                        {modalFieldErrors.phone && (
                          <p className="text-[11px] text-rose-700">{modalFieldErrors.phone}</p>
                        )}
                      </label>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="profile-edit-zalo" className="font-medium text-stone-700">
                            Số Zalo
                          </label>
                          <label className="inline-flex items-center gap-1 text-[11px] text-emerald-900 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draftZaloSameAsPhone}
                              onChange={(e) => {
                                piiDirtyRef.current = true;
                                const checked = e.target.checked;
                                setDraftZaloSameAsPhone(checked);
                                if (checked) setDraftZalo(draftPhone);
                              }}
                              className="rounded border-[#D8D1C4]"
                            />
                            <span>Dùng chung SĐT</span>
                          </label>
                        </div>
                        <input
                          id="profile-edit-zalo"
                          type="tel"
                          value={draftZaloSameAsPhone ? draftPhone : draftZalo}
                          disabled={draftZaloSameAsPhone}
                          onChange={(e) => {
                            piiDirtyRef.current = true;
                            setDraftZalo(e.target.value);
                          }}
                          placeholder="Để trống nếu dùng chung SĐT"
                          className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white disabled:bg-stone-100 disabled:text-stone-500 text-sm"
                        />
                      </div>
                      <label className="space-y-1">
                        <span className="font-medium text-stone-700">Email</span>
                        <input
                          type="email"
                          value={draftEmail}
                          onChange={(e) => {
                            piiDirtyRef.current = true;
                            setDraftEmail(e.target.value);
                            if (modalFieldErrors.email) {
                              setModalFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next.email;
                                return next;
                              });
                            }
                          }}
                          placeholder="VD: ten@gmail.com"
                          className={`w-full min-h-[38px] px-3 rounded-lg border bg-white text-sm ${
                            modalFieldErrors.email ? 'border-rose-400' : 'border-[#D8D1C4]'
                          }`}
                        />
                        {modalFieldErrors.email && (
                          <p className="text-[11px] text-rose-700">{modalFieldErrors.email}</p>
                        )}
                      </label>
                      <label className="space-y-1">
                        <span className="font-medium text-stone-700">Số CCCD / CMND</span>
                        <input
                          type="text"
                          value={draftCccd}
                          onChange={(e) => {
                            piiDirtyRef.current = true;
                            setDraftCccd(e.target.value);
                          }}
                          className={`w-full min-h-[38px] px-3 rounded-lg border bg-white text-sm ${
                            modalFieldErrors.cccd ? 'border-rose-400' : 'border-[#D8D1C4]'
                          }`}
                        />
                        {modalFieldErrors.cccd && (
                          <p className="text-[11px] text-rose-700">{modalFieldErrors.cccd}</p>
                        )}
                      </label>
                      <label className="sm:col-span-2 space-y-1">
                        <span className="font-medium text-stone-700">Địa chỉ nhà chi tiết</span>
                        <input
                          type="text"
                          value={draftAddress}
                          onChange={(e) => {
                            piiDirtyRef.current = true;
                            setDraftAddress(e.target.value);
                          }}
                          className={`w-full min-h-[38px] px-3 rounded-lg border bg-white text-sm ${
                            modalFieldErrors.detailedAddress ? 'border-rose-400' : 'border-[#D8D1C4]'
                          }`}
                        />
                        {modalFieldErrors.detailedAddress && (
                          <p className="text-[11px] text-rose-700">
                            {modalFieldErrors.detailedAddress}
                          </p>
                        )}
                      </label>
                      <label className="sm:col-span-2 space-y-1">
                        <span className="font-medium text-stone-700">
                          Ghi chú nội bộ {!isManagerOrAdmin && '(Chỉ BQT chỉnh sửa)'}
                        </span>
                        <input
                          type="text"
                          disabled={!isManagerOrAdmin}
                          value={draftInternalNotes}
                          onChange={(e) => {
                            piiDirtyRef.current = true;
                            setDraftInternalNotes(e.target.value);
                          }}
                          placeholder={
                            isManagerOrAdmin
                              ? 'Ghi chú riêng dành cho Ban Quản Trị...'
                              : 'Chỉ Ban Quản Trị có quyền cập nhật ghi chú nội bộ'
                          }
                          className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white disabled:bg-stone-100 disabled:text-stone-500 text-sm"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* TIER 4: TÙY CHỌN NÂNG CAO (CHỈ QUẢN TRỊ / BQT) */}
              {isManagerOrAdmin && (
                <div
                  id="profile-edit-sec-advanced"
                  className="rounded-xl border border-[#E6E1D6] bg-white overflow-hidden text-xs"
                >
                  <button
                    type="button"
                    onClick={() => setEditOpenAdvanced((p) => !p)}
                    aria-expanded={editOpenAdvanced}
                    className="w-full px-4 py-3 bg-[#FAF8F4] flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#F3EFE6]"
                  >
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-stone-600 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="font-semibold text-stone-800 uppercase tracking-wider">
                          4. Tùy chọn nâng cao &amp; Quản trị
                        </p>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          Mã hồ sơ ({member.id}), Họ ghi đè, Quyền hiển thị &amp; Xóa mềm
                        </p>
                      </div>
                    </div>
                    {editOpenAdvanced ? (
                      <ChevronUp className="w-4 h-4 text-stone-500 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
                    )}
                  </button>
                  {editOpenAdvanced && (
                    <div className="p-4 border-t border-[#EFECE4] space-y-3.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="space-y-1">
                          <span className="font-medium text-stone-700">Dòng họ ghi đè</span>
                          <input
                            type="text"
                            value={draftSurnameOverride}
                            onChange={(e) => setDraftSurnameOverride(e.target.value)}
                            placeholder="Để trống = tự nhận diện"
                            className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="font-medium text-stone-700">Chế độ hiển thị</span>
                          <select
                            value={draftVisibility}
                            onChange={(e) =>
                              setDraftVisibility(e.target.value as 'public' | 'private')
                            }
                            className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm"
                          >
                            <option value="public">Công khai trong Gia phả</option>
                            <option value="private">Ẩn riêng tư (chỉ BQT)</option>
                          </select>
                        </label>
                      </div>

                      {onDeleteMember && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-rose-900">
                            Xóa mềm hồ sơ khỏi danh sách hiển thị (vẫn khôi phục được trong Thùng rác Admin).
                          </span>
                          {!confirmSoftDelete ? (
                            <button
                              type="button"
                              onClick={() => setConfirmSoftDelete(true)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-300 bg-white text-rose-700 font-semibold hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Xóa hồ sơ</span>
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deleting}
                                onClick={() => void handleConfirmSoftDelete()}
                                className="px-3 py-1.5 rounded-lg bg-rose-700 text-white font-semibold cursor-pointer"
                              >
                                {deleting ? 'Đang xóa...' : 'Xác nhận xóa mềm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmSoftDelete(false)}
                                className="px-2 py-1 text-stone-600 hover:underline cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </form>

            {/* Footer with inline Unsaved-Changes Guard */}
            <div className="px-4 sm:px-5 py-3 border-t border-[#EFECE4] bg-[#FAF8F4] flex flex-wrap items-center justify-between gap-2">
              {confirmDiscardModal ? (
                <div className="w-full flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-amber-950">
                    Bạn có thay đổi chưa lưu. Đóng mà không lưu?
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDiscardModal(false)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#D8D1C4] bg-white font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                    >
                      Tiếp tục sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDiscardModal(false);
                        setShowEditModal(false);
                      }}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-rose-700 text-white font-semibold hover:bg-rose-800 cursor-pointer"
                    >
                      Bỏ thay đổi
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={requestCloseEditModal}
                    className="min-h-[38px] px-4 py-2 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    form="profile-comprehensive-edit-form"
                    disabled={modalSaving}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-5 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{modalSaving ? 'Đang lưu...' : 'Lưu thay đổi hồ sơ'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Map Pin Picker for ProfileView (Living 2-tier & Burial GPS/Satellite) */}
      <LocationPinPickerModal
        open={Boolean(locationPickerTarget)}
        mode={locationPickerTarget ?? 'living'}
        title={
          locationPickerTarget === 'burial'
            ? `Ghim GPS / Vệ tinh mộ phần — ${draftFullName || member.fullName}`
            : `Chấm vị trí Phường/Xã — ${draftFullName || member.fullName}`
        }
        initialValue={locationPickerTarget === 'burial' ? draftBurialPlace : draftProvince}
        fallbackLocationHint={draftHometown || draftBirthPlace}
        onClose={() => setLocationPickerTarget(null)}
        onConfirm={(res) => {
          if (locationPickerTarget === 'burial') {
            setDraftBurialPlace(res.formattedValue);
          } else {
            setDraftProvince(res.formattedValue);
          }
          setLocationPickerTarget(null);
        }}
      />

      {/* 2-Step Personal Media Add/Edit Modal (WITH Personal Albums!) */}
      {mediaModalOpen && onQuickAttachMedia && (
        <MediaUploadModal
          editingItem={editingMedia}
          ownerMemberId={member.id}
          showAlbumField={true}
          albums={memberAlbums}
          defaultAlbumId={selectedAlbumId !== 'all' ? selectedAlbumId : ''}
          allMedia={allMedia ?? memberMedia}
          members={members}
          storageConfig={storageConfig}
          canManage={isManagerOrAdmin}
          roleTier={roleTier}
          isSignedIn={isSignedIn}
          verifiedMemberId={myMemberId}
          fiveGenScopeIds={fiveGenScopeIds}
          onSaveMedia={onQuickAttachMedia}
          onClose={() => {
            setMediaModalOpen(false);
            setEditingMedia(null);
          }}
          onSavedFeedback={(msg) => setMediaFeedback(msg)}
        />
      )}

      {/* Personal Kho ảnh Full-Viewport High-Resolution Zoomable Lightbox */}
      {lightboxId && (
        <MediaLightbox
          items={filteredMemberMedia}
          activeId={lightboxId}
          members={members}
          r2PublicBaseUrl={storageConfig?.r2PublicBaseUrl}
          initialSlideshow={lightboxStartSlideshow}
          canEditItem={() => canSelfManage && Boolean(onQuickAttachMedia)}
          targetPhotoMemberId={member.id}
          onChangeActiveId={(nextId) => setLightboxId(nextId)}
          onClose={() => {
            setLightboxId(null);
            setLightboxStartSlideshow(false);
          }}
          onSelectProfile={(memberId) => {
            setLightboxId(null);
            setLightboxStartSlideshow(false);
            onSelectProfile(memberId);
          }}
          onSaveMedia={onQuickAttachMedia ?? (async () => {})}
          onEditItem={
            canSelfManage && onQuickAttachMedia
              ? (it) => {
                  setLightboxId(null);
                  setLightboxStartSlideshow(false);
                  setEditingMedia(it);
                  setMediaModalOpen(true);
                }
              : undefined
          }
          onSetMemberPhoto={
            canSelfManage && onQuickChangePhoto
              ? async (mId, target, url) => {
                  await onQuickChangePhoto(
                    mId,
                    target === 'familyCover' ? 'cover' : 'avatar',
                    url,
                    false
                  );
                }
              : undefined
          }
          onFeedback={(msg) => setMediaFeedback(msg)}
        />
      )}

      {/* Photo Picker Modal for Avatar & Cover (Upload / Kho ảnh only) */}
      {photoPickerState.open && (
        <PhotoPickerModal
          open={photoPickerState.open}
          target={photoPickerState.target}
          memberId={member.id}
          memberName={member.fullName}
          currentUrl={
            photoPickerState.target === 'avatar' ? member.photoUrl : member.familyCoverUrl
          }
          allMedia={allMedia ?? memberMedia}
          members={members}
          albums={albums}
          storageConfig={storageConfig}
          canManage={isManagerOrAdmin}
          roleTier={roleTier}
          isSignedIn={isSignedIn}
          verifiedMemberId={myMemberId}
          fiveGenScopeIds={fiveGenScopeIds}
          onSelectUrl={handlePhotoSelectedFromPicker}
          onClose={() => setPhotoPickerState((prev) => ({ ...prev, open: false }))}
        />
      )}
    </div>
  );
};
